mod errors;
mod imap_client;
mod mailer;
mod oauth;
mod presets;
mod proxy;
mod store;
mod updater;

use errors::{friendly_account_error, is_timeout_error};
use imap_client::{
    append_sent_message, connect_imap, get_full_mail, list_folder, remove_mail, resolve_folders,
    search_folder, set_flag, ImapSession, MailSummary,
};
use mailer::{send_mail, OutgoingMail};
use oauth::start_google_oauth;
use presets::{all_presets, get_preset, ImapConfig, SmtpConfig};
use proxy::{detect_proxy, ProxyState};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use store::{Account, AccountStore, OAuthInfo};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tokio::sync::Mutex;
use tokio::task::JoinHandle;
use uuid::Uuid;

struct InnerState {
    store: AccountStore,
    data_dir: PathBuf,
    accounts: Vec<Account>,
    statuses: HashMap<String, (String, String)>,
    cache: HashMap<(String, String), Vec<MailSummary>>,
    sessions: HashMap<String, Arc<Mutex<Option<ImapSession>>>>,
    poll_tasks: HashMap<String, JoinHandle<()>>,
    proxy_state: ProxyState,
    proxy_detecting: bool,
}

#[derive(Clone)]
struct AppState {
    inner: Arc<Mutex<InnerState>>,
}

fn resolve_user_data_dir(app: &AppHandle) -> PathBuf {
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let p = PathBuf::from(appdata).join("MailClient");
        if fs::create_dir_all(&p).is_ok() {
            return p;
        }
    }
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn open_dir_in_explorer(dir: &PathBuf) -> Result<(), String> {
    let _ = fs::create_dir_all(dir);
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .arg(dir)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = dir;
        Err("unsupported".into())
    }
}

fn open_url_in_browser(url: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        Err("unsupported".into())
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

async fn ensure_proxy_ready(state: &AppState, app: &AppHandle) -> ProxyState {
    {
        let mut g = state.inner.lock().await;
        if g.proxy_state.status == "ready" {
            return g.proxy_state.clone();
        }
        if g.proxy_detecting {
            drop(g);
            tokio::time::sleep(Duration::from_millis(600)).await;
            return state.inner.lock().await.proxy_state.clone();
        }
        g.proxy_detecting = true;
    }
    let detected = detect_proxy().await;
    {
        let mut g = state.inner.lock().await;
        g.proxy_state = detected.clone();
        g.proxy_detecting = false;
    }
    let _ = app.emit("proxy-status", &detected);
    detected
}

async fn redetect_proxy(state: &AppState, app: &AppHandle) -> ProxyState {
    let detected = detect_proxy().await;
    {
        let mut g = state.inner.lock().await;
        g.proxy_state = detected.clone();
    }
    let _ = app.emit("proxy-status", &detected);
    detected
}

async fn emit_account_status(state: &AppState, app: &AppHandle, account_id: &str, status: &str, error: &str) {
    {
        let mut g = state.inner.lock().await;
        g.statuses
            .insert(account_id.to_string(), (status.to_string(), error.to_string()));
    }
    let _ = app.emit(
        "account-status",
        json!({ "accountId": account_id, "status": status, "error": error }),
    );
}

async fn get_session_lock(state: &AppState, account_id: &str) -> Arc<Mutex<Option<ImapSession>>> {
    let mut g = state.inner.lock().await;
    g.sessions
        .entry(account_id.to_string())
        .or_insert_with(|| Arc::new(Mutex::new(None)))
        .clone()
}

async fn with_account_session<F, T>(
    state: &AppState,
    app: &AppHandle,
    account_id: &str,
    mut op: F,
) -> Result<T, String>
where
    F: for<'a> FnMut(
        &'a mut ImapSession,
        Account,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<T, String>> + Send + 'a>>,
{
    let sess_lock = get_session_lock(state, account_id).await;
    let mut sess_guard = sess_lock.lock().await;

    let (mut account, proxy) = {
        let g = state.inner.lock().await;
        let acct = g
            .accounts
            .iter()
            .find(|a| a.id == account_id)
            .cloned()
            .ok_or_else(|| format!("账号不存在: {account_id}"))?;
        (acct, g.proxy_state.proxy.clone())
    };

    if sess_guard.is_none() {
        emit_account_status(state, app, account_id, "connecting", "").await;
        match connect_imap(&mut account, proxy.as_ref()).await {
            Ok((session, refreshed)) => {
                if refreshed {
                    let mut g = state.inner.lock().await;
                    if let Some(a) = g.accounts.iter_mut().find(|x| x.id == account_id) {
                        a.oauth = account.oauth.clone();
                        let snapshot = g.accounts.clone();
                        g.store.save_accounts(&snapshot);
                    }
                }
                *sess_guard = Some(session);
                emit_account_status(state, app, account_id, "online", "").await;
            }
            Err(e) => {
                let p_label = proxy.as_ref().map(|p| p.label()).unwrap_or_else(|| "直连".into());
                let friendly = friendly_account_error(&e, &p_label);
                emit_account_status(state, app, account_id, "error", &friendly).await;
                return Err(friendly);
            }
        }
    }

    let session = sess_guard.as_mut().unwrap();
    match op(session, account.clone()).await {
        Ok(val) => Ok(val),
        Err(first_err) => {
            // 连接可能已断开：清理会话并重连一次
            *sess_guard = None;
            let current_proxy = if is_timeout_error(&first_err) {
                redetect_proxy(state, app).await.proxy
            } else {
                proxy
            };
            match connect_imap(&mut account, current_proxy.as_ref()).await {
                Ok((new_sess, _)) => {
                    *sess_guard = Some(new_sess);
                    emit_account_status(state, app, account_id, "online", "").await;
                    let session2 = sess_guard.as_mut().unwrap();
                    match op(session2, account).await {
                        Ok(val2) => Ok(val2),
                        Err(e2) => {
                            *sess_guard = None;
                            let p_label = current_proxy.as_ref().map(|p| p.label()).unwrap_or_else(|| "直连".into());
                            let friendly = friendly_account_error(&e2, &p_label);
                            emit_account_status(state, app, account_id, "error", &friendly).await;
                            Err(friendly)
                        }
                    }
                }
                Err(e_reconn) => {
                    let p_label = current_proxy.as_ref().map(|p| p.label()).unwrap_or_else(|| "直连".into());
                    let friendly = friendly_account_error(&e_reconn, &p_label);
                    emit_account_status(state, app, account_id, "error", &friendly).await;
                    Err(friendly)
                }
            }
        }
    }
}

async fn fetch_and_cache_folder(
    state: &AppState,
    app: &AppHandle,
    account_id: &str,
    folder: &str,
) -> Result<Vec<MailSummary>, String> {
    let list = with_account_session(state, app, account_id, |session, acct| {
        let f = folder.to_string();
        Box::pin(async move {
            let (summaries, _) = list_folder(session, &acct, &f, 50).await?;
            Ok(summaries)
        })
    })
    .await?;

    {
        let mut g = state.inner.lock().await;
        g.cache
            .insert((account_id.to_string(), folder.to_string()), list.clone());
    }
    let _ = app.emit(
        "mail-updated",
        json!({ "accountId": account_id, "folder": folder, "list": list }),
    );
    Ok(list)
}

async fn stop_account_internal(state: &AppState, app: &AppHandle, account_id: &str) {
    let task_opt = {
        let mut g = state.inner.lock().await;
        g.poll_tasks.remove(account_id)
    };
    if let Some(h) = task_opt {
        h.abort();
    }
    let sess_lock = get_session_lock(state, account_id).await;
    {
        let mut sg = sess_lock.lock().await;
        *sg = None;
    }
    emit_account_status(state, app, account_id, "offline", "").await;
}

async fn start_account_internal(state: &AppState, app: &AppHandle, account_id: &str) -> Result<Value, String> {
    stop_account_internal(state, app, account_id).await;
    let poll_seconds = {
        let g = state.inner.lock().await;
        let acct = g
            .accounts
            .iter()
            .find(|a| a.id == account_id)
            .ok_or_else(|| format!("账号不存在: {account_id}"))?;
        acct.poll_seconds
    };

    let st = state.clone();
    let app_c = app.clone();
    let aid = account_id.to_string();

    let handle = tokio::spawn(async move {
        let _ = ensure_proxy_ready(&st, &app_c).await;
        let mut retry_delay = 5u64;
        loop {
            match fetch_and_cache_folder(&st, &app_c, &aid, "INBOX").await {
                Ok(_) => {
                    retry_delay = 5;
                    if poll_seconds == 0 {
                        break;
                    }
                    let wait = poll_seconds.max(15) as u64;
                    tokio::time::sleep(Duration::from_secs(wait)).await;
                }
                Err(_) => {
                    tokio::time::sleep(Duration::from_secs(retry_delay)).await;
                    retry_delay = (retry_delay * 2).min(30);
                }
            }
        }
    });

    let pub_json = {
        let mut g = state.inner.lock().await;
        g.poll_tasks.insert(account_id.to_string(), handle);
        g.accounts
            .iter()
            .find(|a| a.id == account_id)
            .map(|a| a.to_public_json())
            .unwrap_or(Value::Null)
    };
    Ok(pub_json)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AddAccountPayload {
    name: Option<String>,
    email: String,
    provider: String,
    auth_type: Option<String>,
    password: Option<String>,
    oauth: Option<OAuthInfo>,
    poll_seconds: Option<i64>,
    tls_insecure: Option<bool>,
    imap: Option<ImapConfig>,
    smtp: Option<SmtpConfig>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateAccountPayload {
    name: Option<String>,
    email: Option<String>,
    password: Option<String>,
    poll_seconds: Option<i64>,
    tls_insecure: Option<bool>,
    oauth: Option<Map<String, Value>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OAuthStartPayload {
    account_id: Option<String>,
    client_id: Option<String>,
    client_secret: Option<String>,
    login_hint: Option<String>,
}

#[tauri::command]
async fn accounts_list(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    let g = state.inner.lock().await;
    Ok(g.accounts.iter().map(|a| a.to_public_json()).collect())
}

#[tauri::command]
fn accounts_presets() -> Vec<Value> {
    all_presets()
        .into_iter()
        .map(|p| {
            json!({
                "id": p.id,
                "name": p.name,
                "authHint": p.auth_hint,
                "authTypes": p.auth_types,
            })
        })
        .collect()
}

#[tauri::command]
async fn accounts_add(
    state: State<'_, AppState>,
    app: AppHandle,
    data: AddAccountPayload,
) -> Result<Value, String> {
    let preset = get_preset(&data.provider);
    let id = Uuid::new_v4().to_string();
    let order = state.inner.lock().await.accounts.len();
    let account = Account {
        id: id.clone(),
        name: data.name.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| data.email.clone()),
        email: data.email,
        provider: data.provider,
        auth_type: data.auth_type.unwrap_or_else(|| "password".into()),
        password: data.password.unwrap_or_default(),
        password_store: None,
        oauth: data.oauth.unwrap_or_default(),
        oauth_store: None,
        oauth_access_store: None,
        poll_seconds: data.poll_seconds.unwrap_or(60),
        tls_insecure: data.tls_insecure.unwrap_or(false),
        imap: data.imap.unwrap_or(preset.imap),
        smtp: data.smtp.unwrap_or(preset.smtp),
        order,
        password_method: if cfg!(windows) { "dpapi".into() } else { "base64-obfuscated".into() },
    };
    let pub_val = account.to_public_json();
    {
        let mut g = state.inner.lock().await;
        g.accounts.push(account);
        let snap = g.accounts.clone();
        g.store.save_accounts(&snap);
    }
    let _ = start_account_internal(&state, &app, &id).await;
    Ok(pub_val)
}

#[tauri::command]
async fn accounts_remove(state: State<'_, AppState>, app: AppHandle, id: String) -> Result<bool, String> {
    stop_account_internal(&state, &app, &id).await;
    let mut g = state.inner.lock().await;
    g.accounts.retain(|a| a.id != id);
    g.cache.retain(|(aid, _), _| aid != &id);
    g.statuses.remove(&id);
    let snap = g.accounts.clone();
    g.store.save_accounts(&snap);
    Ok(true)
}

#[tauri::command]
async fn accounts_update(
    state: State<'_, AppState>,
    app: AppHandle,
    id: String,
    patch: UpdateAccountPayload,
) -> Result<Value, String> {
    let mut need_reconnect = false;
    let mut poll_changed = false;
    let pub_val;
    {
        let mut g = state.inner.lock().await;
        let a = g
            .accounts
            .iter_mut()
            .find(|x| x.id == id)
            .ok_or_else(|| format!("账号不存在：{id}"))?;

        if let Some(ref oauth_patch) = patch.oauth {
            if let Some(cid) = oauth_patch.get("clientId").and_then(|v| v.as_str()) {
                if !cid.is_empty() && cid != a.oauth.client_id {
                    let has_rt = oauth_patch
                        .get("refreshToken")
                        .and_then(|v| v.as_str())
                        .map(|s| !s.is_empty())
                        .unwrap_or(false);
                    if !has_rt {
                        return Err("Google 未返回新客户端的续期令牌，请重新授权。".into());
                    }
                    a.oauth.client_id = cid.to_string();
                    a.oauth.refresh_token.clear();
                    a.oauth.access_token.clear();
                }
            }
            if let Some(cs) = oauth_patch.get("clientSecret").and_then(|v| v.as_str()) {
                if !cs.is_empty() {
                    a.oauth.client_secret = cs.to_string();
                }
            }
            if let Some(rt) = oauth_patch.get("refreshToken").and_then(|v| v.as_str()) {
                if !rt.is_empty() {
                    a.oauth.refresh_token = rt.to_string();
                }
            }
            if let Some(at) = oauth_patch.get("accessToken").and_then(|v| v.as_str()) {
                if !at.is_empty() {
                    a.oauth.access_token = at.to_string();
                }
            }
            if let Some(exp) = oauth_patch.get("expiresAt").and_then(|v| v.as_i64()) {
                if exp > 0 {
                    a.oauth.expires_at = exp;
                }
            }
            need_reconnect = true;
        }
        if let Some(name) = patch.name {
            a.name = name;
        }
        if let Some(email) = patch.email {
            if email != a.email {
                a.email = email;
                need_reconnect = true;
            }
        }
        if let Some(pwd) = patch.password {
            if !pwd.is_empty() {
                a.password = pwd;
                need_reconnect = true;
            }
        }
        if let Some(ins) = patch.tls_insecure {
            if ins != a.tls_insecure {
                a.tls_insecure = ins;
                need_reconnect = true;
            }
        }
        if let Some(ps) = patch.poll_seconds {
            if ps != a.poll_seconds {
                a.poll_seconds = ps;
                poll_changed = true;
            }
        }
        pub_val = a.to_public_json();
        let snap = g.accounts.clone();
        g.store.save_accounts(&snap);
    }

    if need_reconnect || poll_changed {
        let _ = start_account_internal(&state, &app, &id).await;
    }
    Ok(pub_val)
}

#[tauri::command]
async fn accounts_reorder(state: State<'_, AppState>, ids: Vec<String>) -> Result<bool, String> {
    let mut g = state.inner.lock().await;
    let mut ordered = Vec::with_capacity(g.accounts.len());
    for id in &ids {
        if let Some(pos) = g.accounts.iter().position(|a| &a.id == id) {
            ordered.push(g.accounts.remove(pos));
        }
    }
    ordered.append(&mut g.accounts);
    for (i, a) in ordered.iter_mut().enumerate() {
        a.order = i;
    }
    g.accounts = ordered;
    let snap = g.accounts.clone();
    g.store.save_accounts(&snap);
    Ok(true)
}

#[tauri::command]
async fn prefs_get(state: State<'_, AppState>) -> Result<Map<String, Value>, String> {
    Ok(state.inner.lock().await.store.load_prefs())
}

#[tauri::command]
async fn prefs_set(state: State<'_, AppState>, patch: Map<String, Value>) -> Result<Map<String, Value>, String> {
    Ok(state.inner.lock().await.store.save_prefs(patch))
}

#[tauri::command]
async fn accounts_start(state: State<'_, AppState>, app: AppHandle, id: String) -> Result<Value, String> {
    start_account_internal(&state, &app, &id).await
}

#[tauri::command]
async fn accounts_stop(state: State<'_, AppState>, app: AppHandle, id: String) -> Result<Value, String> {
    stop_account_internal(&state, &app, &id).await;
    let g = state.inner.lock().await;
    Ok(g.accounts
        .iter()
        .find(|a| a.id == id)
        .map(|a| a.to_public_json())
        .unwrap_or(Value::Null))
}

#[tauri::command]
async fn accounts_start_all(state: State<'_, AppState>, app: AppHandle) -> Result<bool, String> {
    let ids: Vec<String> = state
        .inner
        .lock()
        .await
        .accounts
        .iter()
        .map(|a| a.id.clone())
        .collect();
    for id in ids {
        let _ = start_account_internal(&state, &app, &id).await;
    }
    Ok(true)
}

#[tauri::command]
async fn accounts_stop_all(state: State<'_, AppState>, app: AppHandle) -> Result<bool, String> {
    let ids: Vec<String> = state
        .inner
        .lock()
        .await
        .accounts
        .iter()
        .map(|a| a.id.clone())
        .collect();
    for id in ids {
        stop_account_internal(&state, &app, &id).await;
    }
    Ok(true)
}

#[tauri::command]
async fn proxy_status(state: State<'_, AppState>) -> Result<ProxyState, String> {
    Ok(state.inner.lock().await.proxy_state.clone())
}

#[tauri::command]
async fn oauth_google_start(
    state: State<'_, AppState>,
    app: AppHandle,
    data: OAuthStartPayload,
) -> Result<Value, String> {
    let client_id = data.client_id.unwrap_or_default().trim().to_string();
    let mut client_secret = data.client_secret.unwrap_or_default().trim().to_string();
    if client_secret.is_empty() {
        if let Some(ref aid) = data.account_id {
            let g = state.inner.lock().await;
            if let Some(acct) = g.accounts.iter().find(|a| &a.id == aid) {
                if acct.oauth.client_id == client_id {
                    client_secret = acct.oauth.client_secret.clone();
                }
            }
        }
    }
    let proxy = ensure_proxy_ready(&state, &app).await.proxy;
    let app_for_win = app.clone();
    let tokens = start_google_oauth(
        client_id,
        client_secret,
        data.login_hint,
        proxy,
        |url| open_url_in_browser(url),
        move || show_main_window(&app_for_win),
    )
    .await?;
    Ok(serde_json::to_value(tokens).unwrap_or(Value::Null))
}

#[tauri::command]
async fn mail_list(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    folder: Option<String>,
) -> Result<Vec<MailSummary>, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    fetch_and_cache_folder(&state, &app, &account_id, &folder_key).await
}

#[tauri::command]
async fn mail_unified_inbox(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    let g = state.inner.lock().await;
    let mut all = Vec::new();
    for acct in &g.accounts {
        let status = g
            .statuses
            .get(&acct.id)
            .map(|(s, _)| s.as_str())
            .unwrap_or("offline");
        if let Some(list) = g.cache.get(&(acct.id.clone(), "INBOX".into())) {
            for m in list {
                let mut val = serde_json::to_value(m).unwrap_or(Value::Null);
                if let Some(obj) = val.as_object_mut() {
                    obj.insert("accountStatus".into(), json!(status));
                }
                all.push(val);
            }
        }
    }
    all.truncate(200);
    Ok(all)
}

#[tauri::command]
async fn mail_get(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    uid: u32,
    folder: Option<String>,
) -> Result<Value, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    let full = with_account_session(&state, &app, &account_id, |session, acct| {
        let f = folder_key.clone();
        Box::pin(async move { get_full_mail(session, &acct, &f, uid).await })
    })
    .await?;
    Ok(serde_json::to_value(full).unwrap_or(Value::Null))
}

#[tauri::command]
async fn mail_mark(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    uid: u32,
    seen: bool,
    folder: Option<String>,
) -> Result<bool, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    with_account_session(&state, &app, &account_id, |session, acct| {
        let f = folder_key.clone();
        Box::pin(async move { set_flag(session, &acct.provider, &f, uid, "\\Seen", seen).await })
    })
    .await?;
    let mut g = state.inner.lock().await;
    if let Some(list) = g.cache.get_mut(&(account_id, folder_key)) {
        if let Some(m) = list.iter_mut().find(|x| x.uid == uid) {
            m.seen = seen;
        }
    }
    Ok(true)
}

#[tauri::command]
async fn mail_flag(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    uid: u32,
    flagged: bool,
    folder: Option<String>,
) -> Result<bool, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    with_account_session(&state, &app, &account_id, |session, acct| {
        let f = folder_key.clone();
        Box::pin(async move { set_flag(session, &acct.provider, &f, uid, "\\Flagged", flagged).await })
    })
    .await?;
    let mut g = state.inner.lock().await;
    if let Some(list) = g.cache.get_mut(&(account_id, folder_key)) {
        if let Some(m) = list.iter_mut().find(|x| x.uid == uid) {
            m.flagged = flagged;
        }
    }
    Ok(true)
}

#[tauri::command]
async fn mail_delete(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    uid: u32,
    folder: Option<String>,
) -> Result<bool, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    with_account_session(&state, &app, &account_id, |session, acct| {
        let f = folder_key.clone();
        Box::pin(async move { remove_mail(session, &acct.provider, &f, uid).await })
    })
    .await?;
    let mut g = state.inner.lock().await;
    if let Some(list) = g.cache.get_mut(&(account_id, folder_key)) {
        list.retain(|x| x.uid != uid);
    }
    Ok(true)
}

#[tauri::command]
async fn mail_search(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    keyword: String,
    folder: Option<String>,
) -> Result<Vec<MailSummary>, String> {
    let folder_key = folder.unwrap_or_else(|| "INBOX".into());
    let kw = keyword.trim().to_string();
    if kw.is_empty() {
        return fetch_and_cache_folder(&state, &app, &account_id, &folder_key).await;
    }
    match with_account_session(&state, &app, &account_id, |session, acct| {
        let f = folder_key.clone();
        let k = kw.clone();
        Box::pin(async move { search_folder(session, &acct, &f, &k).await })
    })
    .await
    {
        Ok(list) => Ok(list),
        Err(_) => {
            let g = state.inner.lock().await;
            let lower = kw.to_lowercase();
            let list = g
                .cache
                .get(&(account_id, folder_key))
                .cloned()
                .unwrap_or_default()
                .into_iter()
                .filter(|m| {
                    m.subject.to_lowercase().contains(&lower)
                        || m.from.to_lowercase().contains(&lower)
                })
                .collect();
            Ok(list)
        }
    }
}

#[tauri::command]
async fn mail_folders(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
) -> Result<Vec<Value>, String> {
    let map = with_account_session(&state, &app, &account_id, |session, acct| {
        Box::pin(async move { Ok(resolve_folders(session, &acct.provider).await) })
    })
    .await?;
    Ok(vec![
        json!({ "key": "INBOX", "name": "收件箱", "box": map.inbox }),
        json!({ "key": "Sent", "name": "已发送", "box": map.sent }),
        json!({ "key": "Drafts", "name": "草稿箱", "box": map.drafts }),
        json!({ "key": "Trash", "name": "已删除", "box": map.trash }),
    ])
}

#[tauri::command]
async fn mail_send(
    state: State<'_, AppState>,
    app: AppHandle,
    account_id: String,
    mail: OutgoingMail,
) -> Result<Value, String> {
    let (mut account, proxy) = {
        let g = state.inner.lock().await;
        let acct = g
            .accounts
            .iter()
            .find(|a| a.id == account_id)
            .cloned()
            .ok_or_else(|| "账号不存在".to_string())?;
        (acct, g.proxy_state.proxy.clone())
    };
    let (result, raw_bytes, refreshed) = send_mail(&mut account, mail, proxy.as_ref()).await?;
    if refreshed {
        let mut g = state.inner.lock().await;
        if let Some(a) = g.accounts.iter_mut().find(|x| x.id == account_id) {
            a.oauth = account.oauth.clone();
            let snap = g.accounts.clone();
            g.store.save_accounts(&snap);
        }
    }
    let _ = with_account_session(&state, &app, &account_id, |session, acct| {
        let raw = raw_bytes.clone();
        Box::pin(async move { append_sent_message(session, &acct.provider, &raw).await })
    })
    .await;
    Ok(result)
}

#[tauri::command]
fn mail_save_attachment(filename: String, base64: String) -> Value {
    use base64::engine::general_purpose::STANDARD as B64;
    use base64::Engine;
    let picked = rfd::FileDialog::new()
        .set_file_name(&filename)
        .save_file();
    let Some(path) = picked else {
        return json!({ "saved": false });
    };
    let Ok(bytes) = B64.decode(&base64) else {
        return json!({ "saved": false, "error": "invalid-base64" });
    };
    match fs::write(&path, bytes) {
        Ok(()) => json!({ "saved": true, "path": path.to_string_lossy() }),
        Err(_) => json!({ "saved": false, "error": "save-failed" }),
    }
}

#[tauri::command]
fn mail_open_external(url: String) -> bool {
    open_url_in_browser(&url).is_ok()
}

#[tauri::command]
async fn drafts_list(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    Ok(state.inner.lock().await.store.load_drafts())
}

#[tauri::command]
async fn drafts_save(state: State<'_, AppState>, mut draft: Map<String, Value>) -> Result<Value, String> {
    let g = state.inner.lock().await;
    let mut list = g.store.load_drafts();
    let id = draft
        .get("id")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    draft.insert("id".into(), json!(id));
    draft.insert("updatedAt".into(), json!(chrono::Utc::now().to_rfc3339()));
    let val = Value::Object(draft);
    if let Some(pos) = list.iter().position(|x| x.get("id").and_then(|v| v.as_str()) == Some(&id)) {
        list[pos] = val.clone();
    } else {
        list.push(val.clone());
    }
    g.store.save_drafts(&list);
    Ok(val)
}

#[tauri::command]
async fn drafts_delete(state: State<'_, AppState>, id: String) -> Result<bool, String> {
    let g = state.inner.lock().await;
    let list: Vec<Value> = g
        .store
        .load_drafts()
        .into_iter()
        .filter(|x| x.get("id").and_then(|v| v.as_str()) != Some(&id))
        .collect();
    g.store.save_drafts(&list);
    Ok(true)
}

#[tauri::command]
fn app_version() -> &'static str {
    updater::CURRENT_VERSION
}

#[tauri::command]
async fn update_check(state: State<'_, AppState>, app: AppHandle) -> Result<updater::UpdateInfo, String> {
    let proxy = ensure_proxy_ready(&state, &app).await.proxy;
    updater::check_for_update(proxy.as_ref()).await
}

#[tauri::command]
async fn update_install(state: State<'_, AppState>, app: AppHandle, download_url: String) -> Result<(), String> {
    let proxy = state.inner.lock().await.proxy_state.proxy.clone();
    updater::download_and_apply_update(&download_url, proxy.as_ref()).await?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn open_data_dir(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.inner.lock().await.data_dir.clone();
    match open_dir_in_explorer(&dir) {
        Ok(()) => Ok(json!({ "ok": true, "path": dir.to_string_lossy() })),
        Err(_) => Ok(json!({ "ok": false, "error": "open-failed" })),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .setup(|app| {
            let user_dir = resolve_user_data_dir(app.handle());
            let store = AccountStore::new(&user_dir);
            let accounts = store.load_accounts();
            let app_state = AppState {
                inner: Arc::new(Mutex::new(InnerState {
                    store,
                    data_dir: user_dir,
                    accounts,
                    statuses: HashMap::new(),
                    cache: HashMap::new(),
                    sessions: HashMap::new(),
                    poll_tasks: HashMap::new(),
                    proxy_state: ProxyState::detecting(),
                    proxy_detecting: false,
                })),
            };
            app.manage(app_state.clone());

            let show_item = MenuItem::with_id(app, "show", "打开 / 显示", true, None::<&str>)?;
            let open_dir_item = MenuItem::with_id(app, "open_dir", "打开数据目录", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &open_dir_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("MailClient - 邮件客户端")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "open_dir" => {
                        let st = app.state::<AppState>().inner().clone();
                        tauri::async_runtime::spawn(async move {
                            let dir = st.inner.lock().await.data_dir.clone();
                            let _ = open_dir_in_explorer(&dir);
                        });
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app);

            // 启动后异步探测代理并启动所有账号
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let _ = ensure_proxy_ready(&app_state, &app_handle).await;
                let ids: Vec<String> = app_state
                    .inner
                    .lock()
                    .await
                    .accounts
                    .iter()
                    .map(|a| a.id.clone())
                    .collect();
                for id in ids {
                    let _ = start_account_internal(&app_state, &app_handle, &id).await;
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            accounts_list,
            accounts_presets,
            accounts_add,
            accounts_remove,
            accounts_update,
            accounts_reorder,
            prefs_get,
            prefs_set,
            accounts_start,
            accounts_stop,
            accounts_start_all,
            accounts_stop_all,
            proxy_status,
            oauth_google_start,
            mail_list,
            mail_unified_inbox,
            mail_get,
            mail_mark,
            mail_flag,
            mail_delete,
            mail_search,
            mail_folders,
            mail_send,
            mail_save_attachment,
            mail_open_external,
            drafts_list,
            drafts_save,
            drafts_delete,
            open_data_dir,
            app_version,
            update_check,
            update_install,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MailClient");
}
