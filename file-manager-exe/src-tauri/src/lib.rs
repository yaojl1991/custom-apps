mod crypto;
mod store;
mod updater;

use serde_json::{json, Map, Value};
use std::fs;
use std::path::PathBuf;
use store::{DataStore, StoreData};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WindowEvent};

struct AppState {
    store: DataStore,
    data_dir: PathBuf,
}

fn resolve_user_data_dir(app: &tauri::AppHandle) -> PathBuf {
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let base = PathBuf::from(appdata);
        let p = base.join("LockNote");
        if fs::create_dir_all(&p).is_ok() {
            // 首次切到 LockNote 目录时，自动从旧版 FileManager 目录迁入数据与密钥（保留旧目录作备份）
            let legacy = base.join("FileManager");
            if !p.join("data.json").exists() && legacy.join("data.json").exists() {
                for name in ["data.json", "key.bin", "prefs.json"] {
                    let src = legacy.join(name);
                    let dst = p.join(name);
                    if src.exists() && !dst.exists() {
                        let _ = fs::copy(&src, &dst);
                    }
                }
            }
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
        Err("unsupported".to_string())
    }
}

#[tauri::command]
fn app_version() -> &'static str {
    updater::CURRENT_VERSION
}

#[tauri::command]
async fn update_check() -> Result<updater::UpdateInfo, String> {
    updater::check_for_update().await
}

#[tauri::command]
async fn update_install(app: tauri::AppHandle, download_url: String) -> Result<(), String> {
    updater::download_and_apply_update(&download_url).await?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn win_minimize(win: tauri::WebviewWindow) {
    let _ = win.minimize();
}

#[tauri::command]
fn win_toggle_maximize(win: tauri::WebviewWindow) {
    if win.is_maximized().unwrap_or(false) {
        let _ = win.unmaximize();
    } else {
        let _ = win.maximize();
    }
}

#[tauri::command]
fn win_close(win: tauri::WebviewWindow) {
    let _ = win.close();
}

#[tauri::command]
fn win_start_dragging(win: tauri::WebviewWindow) {
    let _ = win.start_dragging();
}

#[tauri::command]
fn window_hide_to_tray(app: tauri::AppHandle) {
    let _ = app.emit("window-hidden", ());
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn app_quit(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn open_data_dir(state: State<'_, AppState>) -> Value {
    match open_dir_in_explorer(&state.data_dir) {
        Ok(()) => json!({ "ok": true, "path": state.data_dir.to_string_lossy() }),
        Err(_) => json!({ "ok": false, "error": "open-failed" }),
    }
}

#[tauri::command]
fn prefs_get(state: State<'_, AppState>) -> Map<String, Value> {
    state.store.load_prefs()
}

#[tauri::command]
fn prefs_set(state: State<'_, AppState>, patch: Map<String, Value>) -> Map<String, Value> {
    state.store.save_prefs(patch)
}

#[tauri::command]
fn crypto_status(state: State<'_, AppState>) -> Value {
    json!({ "mode": state.store.crypto.mode.as_str() })
}

#[tauri::command]
fn data_get(state: State<'_, AppState>) -> Value {
    match state.store.load_data() {
        Ok(data) => json!({
            "folders": data.folders,
            "entries": data.entries,
            "lockHash": data.lock_hash,
            "trash": data.trash,
            "todos": data.todos,
            "cryptoMode": state.store.crypto.mode.as_str()
        }),
        Err(e) => json!({
            "error": if e == "encryption-unavailable" { "encryption-unavailable" } else { "decrypt-failed" }
        }),
    }
}

#[tauri::command]
fn data_save(state: State<'_, AppState>, data: StoreData) -> Value {
    match state.store.save_data(&data) {
        Ok(()) => json!({ "ok": true }),
        Err(e) => json!({
            "ok": false,
            "error": if e == "encryption-unavailable" { "encryption-unavailable" } else { "save-failed" }
        }),
    }
}

#[tauri::command]
fn file_decrypt_text(state: State<'_, AppState>, text: String, password: Option<String>) -> Value {
    if text.starts_with(crypto::ENVELOPE_PWD) {
        let pwd = password.unwrap_or_default();
        if pwd.is_empty() {
            return json!({ "ok": false, "error": "password-required" });
        }
        return match crypto::decrypt_with_password(&text, &pwd) {
            Ok(out) => json!({ "ok": true, "text": out }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
    }
    match state.store.crypto.decrypt(&text) {
        Ok(out) => json!({ "ok": true, "text": out }),
        Err(_) => json!({ "ok": false, "error": "decrypt-failed" }),
    }
}

fn save_with_dialog(default_name: &str, content: &str) -> Value {
    let picked = rfd::FileDialog::new()
        .set_file_name(default_name)
        .save_file();
    let Some(path) = picked else {
        return json!({ "saved": false });
    };
    match fs::write(&path, content) {
        Ok(()) => json!({ "saved": true, "path": path.to_string_lossy() }),
        Err(_) => json!({ "saved": false, "error": "save-failed" }),
    }
}

#[tauri::command]
fn file_export_txt(
    filename: Option<String>,
    content: Option<String>,
    password: Option<String>,
) -> Value {
    let plain = content.unwrap_or_default();
    let out = if let Some(pwd) = password.filter(|s| !s.is_empty()) {
        match crypto::encrypt_with_password(&plain, &pwd) {
            Ok(c) => c,
            Err(_) => return json!({ "saved": false, "error": "encrypt-failed" }),
        }
    } else {
        plain
    };
    let name = filename
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "文件.txt".to_string());
    save_with_dialog(&name, &out)
}

#[tauri::command]
fn file_export_backup(data: Value, password: Option<String>) -> Value {
    let pretty = serde_json::to_string_pretty(&data).unwrap_or_else(|_| "{}".to_string());
    let out = if let Some(pwd) = password.filter(|s| !s.is_empty()) {
        match crypto::encrypt_with_password(&pretty, &pwd) {
            Ok(c) => c,
            Err(_) => return json!({ "saved": false, "error": "encrypt-failed" }),
        }
    } else {
        pretty
    };
    save_with_dialog("秘记备份.json", &out)
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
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
            app.manage(AppState {
                store: DataStore::new(&user_dir),
                data_dir: user_dir.clone(),
            });

            let show_item = MenuItem::with_id(app, "show", "打开 / 显示", true, None::<&str>)?;
            let open_dir_item = MenuItem::with_id(app, "open_dir", "打开数据目录", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &open_dir_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("LockNote - 秘记")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "open_dir" => {
                        let state = app.state::<AppState>();
                        let _ = open_dir_in_explorer(&state.data_dir);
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

            if let Ok(tray_icon) = tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png")) {
                tray_builder = tray_builder.icon(tray_icon);
            } else if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.app_handle().emit("close-requested", ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            prefs_get,
            prefs_set,
            crypto_status,
            data_get,
            data_save,
            file_decrypt_text,
            file_export_txt,
            file_export_backup,
            open_data_dir,
            app_version,
            update_check,
            update_install,
            window_hide_to_tray,
            app_quit,
            win_minimize,
            win_toggle_maximize,
            win_close,
            win_start_dragging
        ])
        .run(tauri::generate_context!())
        .expect("error while running FileManager");
}
