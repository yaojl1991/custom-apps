use crate::proxy::ProxyConfig;
use chrono::Utc;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use url::Url;

const GOOGLE_AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SCOPE: &str = "https://mail.google.com/";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthTokens {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
    pub client_id: String,
    pub client_secret: String,
}

#[derive(Debug, Deserialize)]
struct TokenResp {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
    error: Option<String>,
    error_description: Option<String>,
}

fn build_http_client(proxy: Option<&ProxyConfig>) -> Result<reqwest::Client, String> {
    let mut builder = reqwest::Client::builder().timeout(Duration::from_secs(20));
    if let Some(p) = proxy {
        let req_proxy = reqwest::Proxy::all(p.as_url()).map_err(|e| e.to_string())?;
        builder = builder.proxy(req_proxy);
    }
    builder.build().map_err(|e| e.to_string())
}

pub async fn refresh_google_access_token(
    client_id: &str,
    client_secret: &str,
    refresh_token: &str,
    proxy: Option<&ProxyConfig>,
) -> Result<String, String> {
    if refresh_token.is_empty() || client_id.is_empty() || client_secret.is_empty() {
        return Err("OAuth2 缺少 refreshToken / clientId / clientSecret，请先在账号设置里填好".into());
    }
    let client = build_http_client(proxy)?;
    let resp = client
        .post(GOOGLE_TOKEN_URL)
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("refresh_token", refresh_token),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(|e| format!("刷新 token 请求失败: {e}"))?;
    let body = resp.text().await.map_err(|e| e.to_string())?;
    let parsed: TokenResp = serde_json::from_str(&body)
        .map_err(|_| format!("刷新 token 返回非 JSON: {}", &body[..body.len().min(200)]))?;
    if let Some(token) = parsed.access_token {
        return Ok(token);
    }
    Err(format!("刷新 token 失败: {}", &body[..body.len().min(200)]))
}

async fn exchange_code(
    code: &str,
    client_id: &str,
    client_secret: &str,
    redirect_uri: &str,
    proxy: Option<&ProxyConfig>,
) -> Result<OAuthTokens, String> {
    let client = build_http_client(proxy)?;
    let resp = client
        .post(GOOGLE_TOKEN_URL)
        .form(&[
            ("code", code),
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("redirect_uri", redirect_uri),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(|e| format!("换取令牌请求失败: {e}"))?;
    let body = resp.text().await.map_err(|e| e.to_string())?;
    let parsed: TokenResp = serde_json::from_str(&body)
        .map_err(|_| format!("Google 返回的不是 JSON: {}", &body[..body.len().min(200)]))?;
    if parsed.error.as_deref() == Some("invalid_client") {
        return Err("Google 拒绝了 OAuth 客户端凭据（invalid_client）。请在高级设置中填写同一个 Google 桌面应用的 Client ID 和 Client Secret，再重新授权。".into());
    }
    let Some(access_token) = parsed.access_token else {
        return Err(format!("换取令牌失败：{}", &body[..body.len().min(200)]));
    };
    let expires_in = parsed.expires_in.unwrap_or(3600);
    let expires_at = Utc::now().timestamp_millis() + (expires_in - 100) * 1000;
    Ok(OAuthTokens {
        access_token,
        refresh_token: parsed.refresh_token.unwrap_or_default(),
        expires_at,
        client_id: client_id.to_string(),
        client_secret: client_secret.to_string(),
    })
}

fn render_oauth_html(title: &str, message: &str, mode: &str) -> String {
    let badge = if mode == "error" {
        "授权失败"
    } else if mode == "done" {
        "授权成功"
    } else {
        "正在完成授权"
    };
    let poll_js = if mode == "pending" {
        r#"<script>
        setInterval(async () => {
          try {
            const r = await fetch('/oauth-status');
            const j = await r.json();
            if (j.status !== 'pending') {
              document.getElementById('msg').textContent = j.message || '';
              document.getElementById('badge').textContent = j.status === 'done' ? '授权成功' : '授权失败';
              if (j.status === 'done') setTimeout(() => window.close(), 1200);
            }
          } catch (_) {}
        }, 700);
        </script>"#
    } else {
        ""
    };
    format!(
        r#"<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>{title}</title>
        <style>body{{font-family:system-ui,-apple-system,sans-serif;background:#f4f4f1;color:#1c1c1a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}}
        .card{{background:#fff;border-radius:16px;padding:32px;max-width:420px;box-shadow:0 8px 30px rgba(0,0,0,.08);text-align:center}}
        .badge{{display:inline-block;padding:4px 12px;border-radius:999px;background:#eceee8;font-size:13px;margin-bottom:12px}}
        h2{{margin:0 0 10px;font-size:20px}}p{{color:#555;line-height:1.6;margin:0}}</style></head>
        <body><div class="card"><div class="badge" id="badge">{badge}</div><h2>{title}</h2><p id="msg">{message}</p></div>{poll_js}</body></html>"#
    )
}

async fn write_http_response(stream: &mut tokio::net::TcpStream, status: &str, content_type: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes()).await;
}

pub async fn start_google_oauth<FOpen, FWin>(
    client_id: String,
    client_secret: String,
    login_hint: Option<String>,
    proxy: Option<ProxyConfig>,
    open_url: FOpen,
    on_window: FWin,
) -> Result<OAuthTokens, String>
where
    FOpen: FnOnce(&str) -> Result<(), String>,
    FWin: FnOnce() + Send + 'static,
{
    if client_id.is_empty() || client_secret.is_empty() {
        return Err("请填写同一个 Google 桌面应用的 Client ID 和 Client Secret。".into());
    }
    let mut rnd = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut rnd);
    let state: String = rnd.iter().map(|b| format!("{b:02x}")).collect();

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("启动 OAuth 本地回调服务失败: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}");

    let mut auth_url = Url::parse(GOOGLE_AUTH_URL).map_err(|e| e.to_string())?;
    {
        let mut q = auth_url.query_pairs_mut();
        q.append_pair("client_id", &client_id)
            .append_pair("redirect_uri", &redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", SCOPE)
            .append_pair("access_type", "offline")
            .append_pair("prompt", "consent")
            .append_pair("state", &state);
        if let Some(ref hint) = login_hint {
            if !hint.trim().is_empty() {
                q.append_pair("login_hint", hint.trim());
            }
        }
    }
    open_url(auth_url.as_str())?;

    let status_state = Arc::new(Mutex::new((
        "pending".to_string(),
        "已拿到授权，正在换取令牌…".to_string(),
    )));
    let (res_tx, res_rx) = tokio::sync::oneshot::channel::<Result<OAuthTokens, String>>();
    let res_tx = Arc::new(Mutex::new(Some(res_tx)));
    let exchanging = Arc::new(Mutex::new(false));

    let st_clone = status_state.clone();
    let tx_clone = res_tx.clone();
    tokio::spawn(async move {
        let deadline = tokio::time::Instant::now() + Duration::from_secs(300);
        loop {
            let accept_res = tokio::time::timeout_at(deadline, listener.accept()).await;
            let Ok(Ok((mut stream, _))) = accept_res else {
                let mut st = st_clone.lock().await;
                if st.0 == "pending" {
                    st.0 = "error".into();
                    st.1 = "授权超时，请返回邮件客户端重新发起授权。".into();
                    if let Some(tx) = tx_clone.lock().await.take() {
                        let _ = tx.send(Err(st.1.clone()));
                    }
                }
                break;
            };
            let mut buf = [0u8; 4096];
            let Ok(n) = stream.read(&mut buf).await else { continue };
            if n == 0 {
                continue;
            }
            let req_text = String::from_utf8_lossy(&buf[..n]);
            let first_line = req_text.lines().next().unwrap_or("");
            let mut parts = first_line.split_whitespace();
            let method = parts.next().unwrap_or("");
            let path = parts.next().unwrap_or("/");
            if method != "GET" {
                write_http_response(&mut stream, "405 Method Not Allowed", "text/plain", "").await;
                continue;
            }
            let Ok(u) = Url::parse(&format!("http://127.0.0.1{path}")) else {
                write_http_response(&mut stream, "400 Bad Request", "text/plain", "").await;
                continue;
            };
            if u.path() == "/oauth-status" {
                let st = st_clone.lock().await;
                let j = json!({ "status": st.0, "message": st.1 }).to_string();
                write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", &j).await;
                continue;
            }
            if u.path() != "/" {
                write_http_response(&mut stream, "404 Not Found", "text/plain", "").await;
                continue;
            }
            let mut got_state = None;
            let mut got_code = None;
            let mut got_err = None;
            for (k, v) in u.query_pairs() {
                match k.as_ref() {
                    "state" => got_state = Some(v.into_owned()),
                    "code" => got_code = Some(v.into_owned()),
                    "error" => got_err = Some(v.into_owned()),
                    _ => {}
                }
            }
            if got_state.as_deref() != Some(state.as_str()) {
                let html = render_oauth_html("此页面已失效", "请在刚打开的 Google 页面继续当前授权。", "error");
                write_http_response(&mut stream, "400 Bad Request", "text/html; charset=utf-8", &html).await;
                continue;
            }
            if got_err.is_some() {
                let msg = "你在 Google 页面拒绝或取消了授权。".to_string();
                let html = render_oauth_html("授权已取消", &msg, "error");
                write_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &html).await;
                let mut st = st_clone.lock().await;
                st.0 = "error".into();
                st.1 = msg.clone();
                if let Some(tx) = tx_clone.lock().await.take() {
                    let _ = tx.send(Err(msg));
                }
                continue;
            }
            let Some(code) = got_code else {
                let msg = "没有收到授权码，请返回邮件客户端重新授权。".to_string();
                let html = render_oauth_html("授权失败", &msg, "error");
                write_http_response(&mut stream, "400 Bad Request", "text/html; charset=utf-8", &html).await;
                let mut st = st_clone.lock().await;
                st.0 = "error".into();
                st.1 = msg.clone();
                if let Some(tx) = tx_clone.lock().await.take() {
                    let _ = tx.send(Err(msg));
                }
                continue;
            };
            {
                let mut ex = exchanging.lock().await;
                if *ex {
                    let st = st_clone.lock().await;
                    let html = render_oauth_html("正在完成授权", &st.1, &st.0);
                    write_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &html).await;
                    continue;
                }
                *ex = true;
            }
            let html = render_oauth_html("正在完成授权", "已拿到授权，正在换取令牌…", "pending");
            write_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &html).await;

            let cid = client_id.clone();
            let csec = client_secret.clone();
            let ruri = redirect_uri.clone();
            let px = proxy.clone();
            let st_inner = st_clone.clone();
            let tx_inner = tx_clone.clone();
            tokio::spawn(async move {
                let r = exchange_code(&code, &cid, &csec, &ruri, px.as_ref()).await;
                let mut st = st_inner.lock().await;
                match &r {
                    Ok(_) => {
                        st.0 = "done".into();
                        st.1 = "令牌已拿到，正在返回邮件客户端…可以关闭此页面。".into();
                    }
                    Err(e) => {
                        st.0 = "error".into();
                        st.1 = e.clone();
                    }
                }
                if let Some(tx) = tx_inner.lock().await.take() {
                    let _ = tx.send(r);
                }
            });
        }
    });

    let result = res_rx
        .await
        .map_err(|_| "授权流程意外中断".to_string())?;
    on_window();
    result
}
