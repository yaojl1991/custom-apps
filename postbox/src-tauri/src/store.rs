use crate::presets::{ImapConfig, SmtpConfig};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use crate::imap_client::{MailFull, MailSummary};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct StoredSecret {
    #[serde(default)]
    pub enc: String,
    #[serde(default = "default_method")]
    pub method: String,
}

fn default_method() -> String {
    "none".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct OAuthInfo {
    #[serde(default)]
    pub client_id: String,
    #[serde(default)]
    pub client_secret: String,
    #[serde(default)]
    pub refresh_token: String,
    #[serde(default)]
    pub access_token: String,
    #[serde(default)]
    pub expires_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub name: String,
    pub email: String,
    pub provider: String,
    #[serde(default = "default_auth_type")]
    pub auth_type: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub password_store: Option<StoredSecret>,
    #[serde(default)]
    pub oauth: OAuthInfo,
    #[serde(default)]
    pub oauth_store: Option<StoredSecret>,
    #[serde(default)]
    pub oauth_access_store: Option<StoredSecret>,
    #[serde(default = "default_poll")]
    pub poll_seconds: i64,
    #[serde(default)]
    pub tls_insecure: bool,
    pub imap: ImapConfig,
    pub smtp: SmtpConfig,
    #[serde(default)]
    pub order: usize,
    #[serde(skip)]
    pub password_method: String,
}

fn default_auth_type() -> String {
    "password".to_string()
}
fn default_poll() -> i64 {
    60
}

impl Account {
    pub fn to_public_json(&self) -> Value {
        json!({
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "provider": self.provider,
            "authType": self.auth_type,
            "pollSeconds": self.poll_seconds,
            "tlsInsecure": self.tls_insecure,
            "imap": self.imap,
            "smtp": self.smtp,
            "order": self.order,
            "passwordMethod": if self.password_method.is_empty() { "none" } else { &self.password_method },
            "hasPassword": !self.password.is_empty(),
            "hasOAuth": !self.oauth.refresh_token.is_empty() || !self.oauth.access_token.is_empty(),
            "oauth": { "clientId": self.oauth.client_id },
        })
    }
}

pub fn encrypt_secret(plain: &str) -> StoredSecret {
    if plain.is_empty() {
        return StoredSecret {
            enc: String::new(),
            method: "none".into(),
        };
    }
    #[cfg(windows)]
    {
        if let Ok(enc) = dpapi_encrypt(plain.as_bytes()) {
            return StoredSecret {
                enc: B64.encode(enc),
                method: "dpapi".into(),
            };
        }
    }
    StoredSecret {
        enc: B64.encode(plain.as_bytes()),
        method: "base64-obfuscated".into(),
    }
}

pub fn decrypt_secret(stored: &StoredSecret) -> String {
    if stored.enc.is_empty() {
        return String::new();
    }
    if stored.method == "dpapi" {
        if let Ok(raw) = B64.decode(&stored.enc) {
            if let Ok(plain) = dpapi_decrypt(&raw) {
                return String::from_utf8(plain).unwrap_or_default();
            }
        }
        return String::new();
    }
    if stored.method == "base64-obfuscated" {
        if let Ok(raw) = B64.decode(&stored.enc) {
            return String::from_utf8(raw).unwrap_or_default();
        }
    }
    String::new()
}

pub struct AccountStore {
    accounts_file: PathBuf,
    drafts_file: PathBuf,
    prefs_file: PathBuf,
    list_cache_dir: PathBuf,
    body_cache_dir: PathBuf,
}

fn safe_cache_seg(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect()
}

impl AccountStore {
    pub fn new(dir: &Path) -> Self {
        let _ = fs::create_dir_all(dir);
        let cache_dir = dir.join("cache");
        let list_cache_dir = cache_dir.join("lists");
        let body_cache_dir = cache_dir.join("bodies");
        let _ = fs::create_dir_all(&list_cache_dir);
        let _ = fs::create_dir_all(&body_cache_dir);
        Self {
            accounts_file: dir.join("accounts.json"),
            drafts_file: dir.join("drafts.json"),
            prefs_file: dir.join("prefs.json"),
            list_cache_dir,
            body_cache_dir,
        }
    }

    pub fn load_prefs(&self) -> Map<String, Value> {
        match fs::read_to_string(&self.prefs_file) {
            Ok(s) => serde_json::from_str::<Map<String, Value>>(&s).unwrap_or_default(),
            Err(_) => Map::new(),
        }
    }

    pub fn save_prefs(&self, patch: Map<String, Value>) -> Map<String, Value> {
        let mut merged = self.load_prefs();
        for (k, v) in patch {
            merged.insert(k, v);
        }
        if let Ok(json) = serde_json::to_string_pretty(&merged) {
            let _ = fs::write(&self.prefs_file, json);
        }
        merged
    }

    pub fn load_accounts(&self) -> Vec<Account> {
        let Ok(raw) = fs::read_to_string(&self.accounts_file) else {
            return Vec::new();
        };
        let Ok(mut list) = serde_json::from_str::<Vec<Account>>(&raw) else {
            return Vec::new();
        };
        for a in &mut list {
            if let Some(ref ps) = a.password_store {
                a.password = decrypt_secret(ps);
                a.password_method = ps.method.clone();
            } else {
                a.password_method = "none".into();
            }
            if let Some(ref os) = a.oauth_store {
                a.oauth.refresh_token = decrypt_secret(os);
            }
            if let Some(ref oas) = a.oauth_access_store {
                a.oauth.access_token = decrypt_secret(oas);
            }
        }
        list
    }

    pub fn save_accounts(&self, accounts: &[Account]) {
        let mut to_save = Vec::with_capacity(accounts.len());
        for a in accounts {
            let mut copy = a.clone();
            if !copy.password.is_empty() {
                copy.password_store = Some(encrypt_secret(&copy.password));
                copy.password.clear();
            }
            if !copy.oauth.refresh_token.is_empty() {
                copy.oauth_store = Some(encrypt_secret(&copy.oauth.refresh_token));
                copy.oauth.refresh_token.clear();
            }
            if !copy.oauth.access_token.is_empty() {
                copy.oauth_access_store = Some(encrypt_secret(&copy.oauth.access_token));
                copy.oauth.access_token.clear();
            }
            to_save.push(copy);
        }
        if let Ok(json) = serde_json::to_string_pretty(&to_save) {
            let tmp = self.accounts_file.with_extension("json.tmp");
            if fs::write(&tmp, &json).is_ok() {
                let _ = fs::rename(&tmp, &self.accounts_file);
            }
        }
    }

    pub fn load_drafts(&self) -> Vec<Value> {
        match fs::read_to_string(&self.drafts_file) {
            Ok(s) => serde_json::from_str::<Vec<Value>>(&s).unwrap_or_default(),
            Err(_) => Vec::new(),
        }
    }

    pub fn save_drafts(&self, drafts: &[Value]) {
        if let Ok(json) = serde_json::to_string_pretty(drafts) {
            let _ = fs::write(&self.drafts_file, json);
        }
    }

    pub fn load_all_list_caches(&self) -> std::collections::HashMap<(String, String), Vec<MailSummary>> {
        let mut out = std::collections::HashMap::new();
        let Ok(entries) = fs::read_dir(&self.list_cache_dir) else {
            return out;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            let Ok(raw) = fs::read_to_string(&path) else { continue };
            if let Ok((aid, folder, list)) = serde_json::from_str::<(String, String, Vec<MailSummary>)>(&raw) {
                out.insert((aid, folder), list);
            }
        }
        out
    }

    pub fn save_list_cache(&self, account_id: &str, folder: &str, list: &[MailSummary]) {
        let file = self.list_cache_dir.join(format!("{}__{}.json", safe_cache_seg(account_id), safe_cache_seg(folder)));
        if let Ok(json) = serde_json::to_string(&(account_id, folder, list)) {
            let tmp = file.with_extension("json.tmp");
            if fs::write(&tmp, &json).is_ok() {
                let _ = fs::rename(&tmp, &file);
            }
        }
    }

    pub fn load_mail_body(&self, account_id: &str, folder: &str, uid: u32) -> Option<MailFull> {
        let file = self
            .body_cache_dir
            .join(safe_cache_seg(account_id))
            .join(format!("{}_{}.json", safe_cache_seg(folder), uid));
        let raw = fs::read_to_string(&file).ok()?;
        serde_json::from_str::<MailFull>(&raw).ok()
    }

    pub fn save_mail_body(&self, account_id: &str, folder: &str, uid: u32, mail: &MailFull) {
        let dir = self.body_cache_dir.join(safe_cache_seg(account_id));
        let _ = fs::create_dir_all(&dir);
        let file = dir.join(format!("{}_{}.json", safe_cache_seg(folder), uid));
        if let Ok(json) = serde_json::to_string(mail) {
            let tmp = file.with_extension("json.tmp");
            if fs::write(&tmp, &json).is_ok() {
                let _ = fs::rename(&tmp, &file);
            }
        }
    }

    pub fn remove_mail_body(&self, account_id: &str, folder: &str, uid: u32) {
        let file = self
            .body_cache_dir
            .join(safe_cache_seg(account_id))
            .join(format!("{}_{}.json", safe_cache_seg(folder), uid));
        let _ = fs::remove_file(file);
    }

    pub fn remove_account_cache(&self, account_id: &str) {
        let prefix = format!("{}__", safe_cache_seg(account_id));
        if let Ok(entries) = fs::read_dir(&self.list_cache_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                    if name.starts_with(&prefix) {
                        let _ = fs::remove_file(p);
                    }
                }
            }
        }
        let _ = fs::remove_dir_all(self.body_cache_dir.join(safe_cache_seg(account_id)));
    }
}

#[cfg(windows)]
fn dpapi_encrypt(data: &[u8]) -> Result<Vec<u8>, ()> {
    use std::ptr;
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptProtectData, CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN,
    };

    let input = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).map_err(|_| ())?,
        pbData: data.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: ptr::null_mut(),
    };
    let ok = unsafe {
        CryptProtectData(
            &input,
            ptr::null(),
            ptr::null(),
            ptr::null_mut(),
            ptr::null(),
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
    };
    if ok == 0 || output.pbData.is_null() {
        return Err(());
    }
    let out = unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe { LocalFree(output.pbData as *mut _) };
    Ok(out)
}

#[cfg(windows)]
fn dpapi_decrypt(data: &[u8]) -> Result<Vec<u8>, ()> {
    use std::ptr;
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptUnprotectData, CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN,
    };

    let input = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).map_err(|_| ())?,
        pbData: data.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: ptr::null_mut(),
    };
    let ok = unsafe {
        CryptUnprotectData(
            &input,
            ptr::null_mut(),
            ptr::null(),
            ptr::null_mut(),
            ptr::null(),
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
    };
    if ok == 0 || output.pbData.is_null() {
        return Err(());
    }
    let out = unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe { LocalFree(output.pbData as *mut _) };
    Ok(out)
}

#[cfg(not(windows))]
fn dpapi_encrypt(_data: &[u8]) -> Result<Vec<u8>, ()> {
    Err(())
}
#[cfg(not(windows))]
fn dpapi_decrypt(_data: &[u8]) -> Result<Vec<u8>, ()> {
    Err(())
}
