use crate::oauth::refresh_google_access_token;
use crate::presets::{get_preset, FolderMap};
use crate::proxy::{connect_tcp_or_proxy, ProxyConfig};
use crate::store::Account;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use chrono::{DateTime, Utc};
use futures::TryStreamExt;
use mail_parser::{Address, MessageParser, MimeHeaders};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{ClientConfig, DigitallySignedStruct, Error as RustlsError, RootCertStore, SignatureScheme};
use serde::{Deserialize, Serialize};
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::net::TcpStream;
use tokio_rustls::client::TlsStream;
use tokio_rustls::TlsConnector;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MailSummary {
    pub account_id: String,
    pub account_name: String,
    pub uid: u32,
    pub from: String,
    pub to: String,
    pub subject: String,
    pub date: String,
    pub seen: bool,
    pub flagged: bool,
    pub flags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MailAttachment {
    pub index: usize,
    pub filename: String,
    pub content_type: String,
    pub size: usize,
    pub base64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MailFull {
    pub account_id: String,
    pub account_name: String,
    pub uid: u32,
    pub from: String,
    pub to: String,
    pub cc: String,
    pub subject: String,
    pub date: String,
    pub text: String,
    pub html: String,
    pub attachments: Vec<MailAttachment>,
}

#[derive(Debug)]
pub enum ImapStream {
    Plain(TcpStream),
    Tls(TlsStream<TcpStream>),
}

impl AsyncRead for ImapStream {
    fn poll_read(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        match self.get_mut() {
            ImapStream::Plain(s) => Pin::new(s).poll_read(cx, buf),
            ImapStream::Tls(s) => Pin::new(s).poll_read(cx, buf),
        }
    }
}

impl AsyncWrite for ImapStream {
    fn poll_write(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<std::io::Result<usize>> {
        match self.get_mut() {
            ImapStream::Plain(s) => Pin::new(s).poll_write(cx, buf),
            ImapStream::Tls(s) => Pin::new(s).poll_write(cx, buf),
        }
    }

    fn poll_flush(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        match self.get_mut() {
            ImapStream::Plain(s) => Pin::new(s).poll_flush(cx),
            ImapStream::Tls(s) => Pin::new(s).poll_flush(cx),
        }
    }

    fn poll_shutdown(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        match self.get_mut() {
            ImapStream::Plain(s) => Pin::new(s).poll_shutdown(cx),
            ImapStream::Tls(s) => Pin::new(s).poll_shutdown(cx),
        }
    }
}

pub type ImapSession = async_imap::Session<ImapStream>;

#[derive(Debug)]
struct NoCertificateVerification;

impl ServerCertVerifier for NoCertificateVerification {
    fn verify_server_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, RustlsError> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        _message: &[u8],
        _cert: &CertificateDer<'_>,
        _dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, RustlsError> {
        Ok(HandshakeSignatureValid::assertion())
    }

    fn verify_tls13_signature(
        &self,
        _message: &[u8],
        _cert: &CertificateDer<'_>,
        _dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, RustlsError> {
        Ok(HandshakeSignatureValid::assertion())
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        vec![
            SignatureScheme::RSA_PKCS1_SHA256,
            SignatureScheme::ECDSA_NISTP256_SHA256,
            SignatureScheme::RSA_PSS_SHA256,
            SignatureScheme::ED25519,
            SignatureScheme::RSA_PKCS1_SHA384,
            SignatureScheme::RSA_PKCS1_SHA512,
        ]
    }
}

struct XOAuth2 {
    user: String,
    access_token: String,
}

impl async_imap::Authenticator for XOAuth2 {
    type Response = String;
    fn process(&mut self, _challenge: &[u8]) -> Self::Response {
        format!("user={}\x01auth=Bearer {}\x01\x01", self.user, self.access_token)
    }
}

pub fn build_tls_config(tls_insecure: bool) -> ClientConfig {
    if tls_insecure {
        return ClientConfig::builder()
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(NoCertificateVerification))
            .with_no_client_auth();
    }
    let mut roots = RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth()
}

pub async fn ensure_fresh_token(account: &mut Account, proxy: Option<&ProxyConfig>) -> Result<(Option<String>, bool), String> {
    if account.auth_type != "oauth2" {
        return Ok((None, false));
    }
    let now = Utc::now().timestamp_millis();
    if !account.oauth.access_token.is_empty() && account.oauth.expires_at > now + 60_000 {
        return Ok((Some(account.oauth.access_token.clone()), false));
    }
    if account.oauth.refresh_token.is_empty() {
        return Ok((
            if account.oauth.access_token.is_empty() {
                None
            } else {
                Some(account.oauth.access_token.clone())
            },
            false,
        ));
    }
    let token = refresh_google_access_token(
        &account.oauth.client_id,
        &account.oauth.client_secret,
        &account.oauth.refresh_token,
        proxy,
    )
    .await?;
    account.oauth.access_token = token.clone();
    account.oauth.expires_at = now + 3500 * 1000;
    Ok((Some(token), true))
}

pub async fn connect_imap(account: &mut Account, proxy: Option<&ProxyConfig>) -> Result<(ImapSession, bool), String> {
    let (fresh_tok, token_refreshed) = ensure_fresh_token(account, proxy).await?;
    let host = account.imap.host.clone();
    let port = account.imap.port;
    let use_tls = account.imap.tls;

    let tcp: TcpStream = connect_tcp_or_proxy(&host, port, proxy, Duration::from_secs(20)).await?;
    let stream = if use_tls {
        let cfg = Arc::new(build_tls_config(account.tls_insecure));
        let connector = TlsConnector::from(cfg);
        let server_name = ServerName::try_from(host.clone()).map_err(|_| format!("无效服务器域名: {host}"))?;
        let tls_stream = tokio::time::timeout(Duration::from_secs(20), connector.connect(server_name, tcp))
            .await
            .map_err(|_| format!("TLS 握手超时 {host}:{port}"))?
            .map_err(|e| format!("TLS 握手失败 (certificate): {e}"))?;
        ImapStream::Tls(tls_stream)
    } else {
        ImapStream::Plain(tcp)
    };

    let mut client = async_imap::Client::new(stream);
    client
        .read_response()
        .await
        .ok_or_else(|| "服务器提前断开连接".to_string())?
        .map_err(|e| format!("读取 IMAP 欢迎信息失败: {e}"))?;

    let mut session = if account.auth_type == "oauth2" {
        let token = fresh_tok.unwrap_or_else(|| account.oauth.access_token.clone());
        let auth = XOAuth2 {
            user: account.email.clone(),
            access_token: token,
        };
        client
            .authenticate("XOAUTH2", auth)
            .await
            .map_err(|(e, _)| format!("AUTHENTICATIONFAILED: {e}"))?
    } else {
        client
            .login(&account.email, &account.password)
            .await
            .map_err(|(e, _)| format!("AUTHENTICATIONFAILED: {e}"))?
    };

    // 网易系邮箱（163 / 126 / yeah / 188）要求登录后先上报 IMAP ID，否则 SELECT 会报 Unsafe Login
    let host_lower = host.to_lowercase();
    if matches!(account.provider.as_str(), "163" | "126")
        || host_lower.contains("163.com")
        || host_lower.contains("126.com")
        || host_lower.contains("yeah.net")
        || host_lower.contains("188.com")
    {
        let _ = session
            .id([
                ("name", Some("PostBox")),
                ("version", Some("0.0.1")),
                ("vendor", Some("PostBox")),
                ("contact", Some("support@mailclient.local")),
            ])
            .await;
    }

    Ok((session, token_refreshed))
}

pub async fn resolve_folders(session: &mut ImapSession, provider: &str) -> FolderMap {
    let mut map = get_preset(provider).folders;
    if let Ok(mut list_stream) = session.list(None, Some("*")).await {
        let mut names = Vec::new();
        let mut attr_sent: Option<String> = None;
        let mut attr_drafts: Option<String> = None;
        let mut attr_trash: Option<String> = None;
        while let Ok(Some(name_item)) = list_stream.try_next().await {
            let box_name = name_item.name().to_string();
            // 优先识别 IMAP SPECIAL-USE 属性（\Sent / \Drafts / \Trash），兼容中文/多语言及 modified-UTF7 文件夹名
            for attr in name_item.attributes() {
                let lower = format!("{attr:?}").to_ascii_lowercase();
                if attr_sent.is_none() && (lower == "sent" || lower.contains("\\sent")) {
                    attr_sent = Some(box_name.clone());
                } else if attr_drafts.is_none() && (lower == "drafts" || lower.contains("\\drafts")) {
                    attr_drafts = Some(box_name.clone());
                } else if attr_trash.is_none() && (lower == "trash" || lower.contains("\\trash")) {
                    attr_trash = Some(box_name.clone());
                }
            }
            names.push(box_name);
        }
        let find_match = |cands: &[&str]| -> Option<String> {
            for &c in cands {
                if names.iter().any(|n| n == c) {
                    return Some(c.to_string());
                }
            }
            None
        };
        if let Some(s) = attr_sent.or_else(|| find_match(&["[Gmail]/Sent Mail", "[Gmail]/已发送邮件", "Sent Messages", "Sent", "已发送"])) {
            map.sent = s;
        }
        if let Some(d) = attr_drafts.or_else(|| find_match(&["[Gmail]/Drafts", "[Gmail]/草稿", "Drafts", "草稿"])) {
            map.drafts = d;
        }
        if let Some(t) = attr_trash.or_else(|| find_match(&["[Gmail]/Trash", "[Gmail]/已删除邮件", "Deleted Messages", "Trash", "已删除"])) {
            map.trash = t;
        }
    }
    map
}

fn folder_box_name(map: &FolderMap, folder_key: &str) -> String {
    match folder_key {
        "INBOX" => map.inbox.clone(),
        "Sent" => map.sent.clone(),
        "Drafts" => map.drafts.clone(),
        "Trash" => map.trash.clone(),
        other => other.to_string(),
    }
}

fn format_address(addr: Option<&Address<'_>>) -> String {
    let Some(a) = addr else { return String::new() };
    let list: Vec<String> = a
        .iter()
        .map(|item| {
            let email = item.address().unwrap_or("");
            if let Some(name) = item.name() {
                if !name.is_empty() && !email.is_empty() {
                    return format!("{name} <{email}>");
                }
                if !name.is_empty() {
                    return name.to_string();
                }
            }
            email.to_string()
        })
        .filter(|s| !s.is_empty())
        .collect();
    list.join(", ")
}

fn format_date_iso(dt: Option<&mail_parser::DateTime>) -> String {
    if let Some(d) = dt {
        if let Some(parsed) = DateTime::from_timestamp(d.to_timestamp(), 0) {
            return parsed.to_rfc3339();
        }
    }
    Utc::now().to_rfc3339()
}

fn flag_to_str(f: &async_imap::types::Flag<'_>) -> String {
    match f {
        async_imap::types::Flag::Seen => "\\Seen".into(),
        async_imap::types::Flag::Answered => "\\Answered".into(),
        async_imap::types::Flag::Flagged => "\\Flagged".into(),
        async_imap::types::Flag::Deleted => "\\Deleted".into(),
        async_imap::types::Flag::Draft => "\\Draft".into(),
        async_imap::types::Flag::Recent => "\\Recent".into(),
        async_imap::types::Flag::MayCreate => "\\*".into(),
        async_imap::types::Flag::Custom(s) => s.to_string(),
    }
}

async fn fetch_summaries_by_uids(
    session: &mut ImapSession,
    account_id: &str,
    account_name: &str,
    uids: &[u32],
) -> Result<Vec<MailSummary>, String> {
    if uids.is_empty() {
        return Ok(Vec::new());
    }
    let uid_seq: String = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    let mut fetches = session
        .uid_fetch(&uid_seq, "(UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE)])")
        .await
        .map_err(|e| format!("拉取邮件头失败: {e}"))?;

    let parser = MessageParser::default();
    let mut out = Vec::new();
    while let Some(msg) = fetches.try_next().await.map_err(|e| format!("读取邮件列表失败: {e}"))? {
        let uid = msg.uid.unwrap_or(0);
        let flags: Vec<String> = msg.flags().map(|f| flag_to_str(&f)).collect();
        let seen = flags.iter().any(|f| f == "\\Seen");
        let flagged = flags.iter().any(|f| f == "\\Flagged");

        let (from, to, subject, date) = if let Some(hdr) = msg.header() {
            if let Some(parsed) = parser.parse(hdr) {
                (
                    format_address(parsed.from()),
                    format_address(parsed.to()),
                    parsed.subject().unwrap_or("(无主题)").to_string(),
                    format_date_iso(parsed.date()),
                )
            } else {
                (String::new(), String::new(), "(无主题)".into(), Utc::now().to_rfc3339())
            }
        } else {
            (String::new(), String::new(), "(无主题)".into(), Utc::now().to_rfc3339())
        };

        out.push(MailSummary {
            account_id: account_id.to_string(),
            account_name: account_name.to_string(),
            uid,
            from,
            to,
            subject: if subject.is_empty() { "(无主题)".into() } else { subject },
            date,
            seen,
            flagged,
            flags,
        });
    }
    out.sort_by(|a, b| b.date.cmp(&a.date));
    Ok(out)
}

pub async fn list_folder(
    session: &mut ImapSession,
    account: &Account,
    folder_key: &str,
    limit: usize,
) -> Result<(Vec<MailSummary>, FolderMap), String> {
    let map = resolve_folders(session, &account.provider).await;
    let box_name = folder_box_name(&map, folder_key);
    session
        .select(&box_name)
        .await
        .map_err(|e| format!("打开文件夹 {box_name} 失败: {e}"))?;

    let uids_set = session
        .uid_search("ALL")
        .await
        .map_err(|e| format!("搜索邮件失败: {e}"))?;
    let mut uids: Vec<u32> = uids_set.into_iter().collect();
    uids.sort_unstable();
    let start = uids.len().saturating_sub(limit);
    let slice = &uids[start..];

    let acct_name = if account.name.is_empty() {
        &account.email
    } else {
        &account.name
    };
    let summaries = fetch_summaries_by_uids(session, &account.id, acct_name, slice).await?;
    Ok((summaries, map))
}

pub async fn get_full_mail(
    session: &mut ImapSession,
    account: &Account,
    folder_key: &str,
    uid: u32,
) -> Result<MailFull, String> {
    let map = resolve_folders(session, &account.provider).await;
    let box_name = folder_box_name(&map, folder_key);
    session
        .select(&box_name)
        .await
        .map_err(|e| format!("打开文件夹 {box_name} 失败: {e}"))?;

    let mut fetches = session
        .uid_fetch(uid.to_string(), "(UID RFC822)")
        .await
        .map_err(|e| format!("获取邮件内容失败: {e}"))?;

    let Some(msg) = fetches.try_next().await.map_err(|e| format!("读取邮件失败: {e}"))? else {
        return Err("未取到该邮件".into());
    };
    let raw = msg.body().ok_or_else(|| "邮件正文为空".to_string())?;
    let parsed = MessageParser::default()
        .parse(raw)
        .ok_or_else(|| "解析邮件内容失败".to_string())?;

    let acct_name = if account.name.is_empty() {
        account.email.clone()
    } else {
        account.name.clone()
    };

    let attachments = parsed
        .attachments()
        .enumerate()
        .map(|(i, att)| {
            let data = att.contents();
            let ct = att
                .content_type()
                .map(|c| match c.subtype() {
                    Some(sub) => format!("{}/{}", c.ctype(), sub),
                    None => c.ctype().to_string(),
                })
                .unwrap_or_else(|| "application/octet-stream".into());
            let filename = att
                .attachment_name()
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("附件{}", i + 1));
            MailAttachment {
                index: i,
                filename,
                content_type: ct,
                size: data.len(),
                base64: B64.encode(data),
            }
        })
        .collect();

    let raw_html = parsed.body_html(0).map(|s| s.into_owned()).unwrap_or_default();
    let html = resolve_inline_cid_images(&parsed, raw_html);

    Ok(MailFull {
        account_id: account.id.clone(),
        account_name: acct_name,
        uid,
        from: format_address(parsed.from()),
        to: format_address(parsed.to()),
        cc: format_address(parsed.cc()),
        subject: parsed.subject().unwrap_or("(无主题)").to_string(),
        date: format_date_iso(parsed.date()),
        text: parsed.body_text(0).map(|s| s.into_owned()).unwrap_or_default(),
        html,
        attachments,
    })
}

/// 将 HTML 正文中的 `cid:...` 内联图片引用替换为 `data:...;base64,...`，确保 WebView2 能直接显示内嵌图片。
fn resolve_inline_cid_images(parsed: &mail_parser::Message<'_>, mut html: String) -> String {
    if html.is_empty() || (!html.contains("cid:") && !html.contains("CID:")) {
        return html;
    }
    for part in &parsed.parts {
        let data = part.contents();
        if data.is_empty() {
            continue;
        }
        let ct = part
            .content_type()
            .map(|c| match c.subtype() {
                Some(sub) => format!("{}/{}", c.ctype(), sub),
                None => c.ctype().to_string(),
            })
            .unwrap_or_else(|| "image/png".into());
        let mut keys: Vec<String> = Vec::new();
        if let Some(raw_cid) = part.content_id() {
            let cid = raw_cid.trim().trim_start_matches('<').trim_end_matches('>');
            if !cid.is_empty() {
                keys.push(cid.to_string());
                let encoded = cid.replace('@', "%40");
                if encoded != cid {
                    keys.push(encoded);
                }
            }
        }
        if let Some(name) = part.attachment_name() {
            let name = name.trim();
            if !name.is_empty() {
                keys.push(name.to_string());
            }
        }
        if keys.is_empty() {
            continue;
        }
        let data_uri = format!("data:{};base64,{}", ct, B64.encode(data));
        for k in keys {
            for prefix in ["cid:", "CID:"] {
                html = html.replace(&format!("{prefix}{k}"), &data_uri);
            }
        }
    }
    html
}

pub async fn set_flag(
    session: &mut ImapSession,
    provider: &str,
    folder_key: &str,
    uid: u32,
    flag_name: &str,
    add: bool,
) -> Result<(), String> {
    let map = resolve_folders(session, provider).await;
    let box_name = folder_box_name(&map, folder_key);
    session
        .select(&box_name)
        .await
        .map_err(|e| format!("打开文件夹失败: {e}"))?;
    let query = if add {
        format!("+FLAGS.SILENT ({flag_name})")
    } else {
        format!("-FLAGS.SILENT ({flag_name})")
    };
    let mut st = session
        .uid_store(uid.to_string(), &query)
        .await
        .map_err(|e| format!("更新标记失败: {e}"))?;
    while let Ok(Some(_)) = st.try_next().await {}
    Ok(())
}

pub async fn remove_mail(
    session: &mut ImapSession,
    provider: &str,
    folder_key: &str,
    uid: u32,
) -> Result<(), String> {
    let map = resolve_folders(session, provider).await;
    let box_name = folder_box_name(&map, folder_key);
    session
        .select(&box_name)
        .await
        .map_err(|e| format!("打开文件夹失败: {e}"))?;
    if folder_key != "Trash" {
        if session.uid_mv(uid.to_string(), &map.trash).await.is_ok() {
            return Ok(());
        }
    }
    {
        let mut st = session
            .uid_store(uid.to_string(), "+FLAGS.SILENT (\\Deleted)")
            .await
            .map_err(|e| format!("删除标记失败: {e}"))?;
        while let Ok(Some(_)) = st.try_next().await {}
    }
    let ex = session.expunge().await.map_err(|e| format!("清理删除邮件失败: {e}"))?;
    futures::pin_mut!(ex);
    while let Ok(Some(_)) = ex.try_next().await {}
    Ok(())
}

pub async fn search_folder(
    session: &mut ImapSession,
    account: &Account,
    folder_key: &str,
    keyword: &str,
) -> Result<Vec<MailSummary>, String> {
    let map = resolve_folders(session, &account.provider).await;
    let box_name = folder_box_name(&map, folder_key);
    session
        .select(&box_name)
        .await
        .map_err(|e| format!("打开文件夹失败: {e}"))?;

    let escaped = keyword.replace('"', "");
    let query = format!("OR SUBJECT \"{escaped}\" FROM \"{escaped}\"");
    let uids_set = session
        .uid_search(&query)
        .await
        .map_err(|e| format!("IMAP 搜索失败: {e}"))?;
    let mut uids: Vec<u32> = uids_set.into_iter().collect();
    uids.sort_unstable();
    let start = uids.len().saturating_sub(50);
    let acct_name = if account.name.is_empty() {
        &account.email
    } else {
        &account.name
    };
    fetch_summaries_by_uids(session, &account.id, acct_name, &uids[start..]).await
}

pub async fn append_sent_message(
    session: &mut ImapSession,
    provider: &str,
    raw_bytes: &[u8],
) -> Result<(), String> {
    let map = resolve_folders(session, provider).await;
    session
        .append(&map.sent, Some("(\\Seen)"), None, raw_bytes)
        .await
        .map_err(|e| format!("保存已发送邮件失败: {e}"))
}
