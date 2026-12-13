use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImapConfig {
    pub host: String,
    pub port: u16,
    pub tls: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub secure: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FolderMap {
    #[serde(rename = "INBOX")]
    pub inbox: String,
    #[serde(rename = "Sent")]
    pub sent: String,
    #[serde(rename = "Drafts")]
    pub drafts: String,
    #[serde(rename = "Trash")]
    pub trash: String,
}

#[derive(Debug, Clone)]
pub struct ProviderPreset {
    pub id: &'static str,
    pub name: &'static str,
    pub imap: ImapConfig,
    pub smtp: SmtpConfig,
    pub folders: FolderMap,
    pub auth_hint: &'static str,
    pub auth_types: &'static [&'static str],
}

pub fn all_presets() -> Vec<ProviderPreset> {
    vec![
        ProviderPreset {
            id: "gmail",
            name: "Gmail",
            imap: ImapConfig { host: "imap.gmail.com".into(), port: 993, tls: true },
            smtp: SmtpConfig { host: "smtp.gmail.com".into(), port: 465, secure: true },
            folders: FolderMap {
                inbox: "INBOX".into(),
                sent: "[Gmail]/Sent Mail".into(),
                drafts: "[Gmail]/Drafts".into(),
                trash: "[Gmail]/Trash".into(),
            },
            auth_hint: "在浏览器同意授权后，客户端会自动添加账号并收信。",
            auth_types: &["oauth2", "password"],
        },
        ProviderPreset {
            id: "qq",
            name: "QQ 邮箱",
            imap: ImapConfig { host: "imap.qq.com".into(), port: 993, tls: true },
            smtp: SmtpConfig { host: "smtp.qq.com".into(), port: 465, secure: true },
            folders: FolderMap {
                inbox: "INBOX".into(),
                sent: "Sent Messages".into(),
                drafts: "Drafts".into(),
                trash: "Deleted Messages".into(),
            },
            auth_hint: "QQ 邮箱要先在网页版“设置 → 账户 → POP3/IMAP/SMTP/Exchange/CardDAV 服务”里开启 IMAP，然后用短信验证生成“授权码”，密码栏填授权码（不是 QQ 登录密码）。",
            auth_types: &["password"],
        },
        ProviderPreset {
            id: "163",
            name: "网易 163 邮箱",
            imap: ImapConfig { host: "imap.163.com".into(), port: 993, tls: true },
            smtp: SmtpConfig { host: "smtp.163.com".into(), port: 465, secure: true },
            folders: FolderMap {
                inbox: "INBOX".into(),
                sent: "Sent Messages".into(),
                drafts: "Drafts".into(),
                trash: "Deleted Messages".into(),
            },
            auth_hint: "网易 163 要先在网页版“设置 → POP3/SMTP/IMAP”里开启 IMAP，然后生成“客户端授权密码”，密码栏填授权密码（不是邮箱登录密码）。",
            auth_types: &["password"],
        },
        ProviderPreset {
            id: "126",
            name: "网易 126 邮箱",
            imap: ImapConfig { host: "imap.126.com".into(), port: 993, tls: true },
            smtp: SmtpConfig { host: "smtp.126.com".into(), port: 465, secure: true },
            folders: FolderMap {
                inbox: "INBOX".into(),
                sent: "Sent Messages".into(),
                drafts: "Drafts".into(),
                trash: "Deleted Messages".into(),
            },
            auth_hint: "网易 126 同 163：在网页版设置里开启 IMAP，生成“客户端授权密码”，密码栏填授权密码。",
            auth_types: &["password"],
        },
        ProviderPreset {
            id: "custom",
            name: "自定义（其他 IMAP 邮箱）",
            imap: ImapConfig { host: String::new(), port: 993, tls: true },
            smtp: SmtpConfig { host: String::new(), port: 465, secure: true },
            folders: FolderMap {
                inbox: "INBOX".into(),
                sent: "Sent Messages".into(),
                drafts: "Drafts".into(),
                trash: "Deleted Messages".into(),
            },
            auth_hint: "自定义邮箱请按服务商文档填写 IMAP/SMTP 地址和端口。",
            auth_types: &["password", "oauth2"],
        },
    ]
}

pub fn get_preset(id: &str) -> ProviderPreset {
    let map: HashMap<&str, ProviderPreset> = all_presets().into_iter().map(|p| (p.id, p)).collect();
    map.get(id).cloned().unwrap_or_else(|| map["custom"].clone())
}
