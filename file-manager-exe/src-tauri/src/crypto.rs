use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand::RngCore;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const ENVELOPE_DPAPI: &str = "FMDPAPI1\n";
pub const ENVELOPE_AES: &str = "FMAES1\n";
pub const ENVELOPE_PWD: &str = "FMPWD1\n";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CryptoBackend {
    Dpapi,
    LocalKey,
}

impl CryptoBackend {
    pub fn as_str(self) -> &'static str {
        match self {
            CryptoBackend::Dpapi => "dpapi",
            CryptoBackend::LocalKey => "local-key",
        }
    }
}

pub struct CryptoProvider {
    pub mode: CryptoBackend,
    dir: PathBuf,
    local_key: Mutex<Option<[u8; 32]>>,
}

impl CryptoProvider {
    pub fn new(dir: &Path) -> Self {
        // 统一使用可移植的本地随机密钥（AES-256-GCM + key.bin）：
        // 落盘仍是密文，同时整目录拷到新电脑也能直接打开（旧 FMDPAPI1 会自动迁移）。
        Self {
            mode: CryptoBackend::LocalKey,
            dir: dir.to_path_buf(),
            local_key: Mutex::new(None),
        }
    }

    pub fn backend_of(cipher: &str) -> Option<CryptoBackend> {
        if cipher.starts_with(ENVELOPE_DPAPI) {
            Some(CryptoBackend::Dpapi)
        } else if cipher.starts_with(ENVELOPE_AES) {
            Some(CryptoBackend::LocalKey)
        } else {
            None
        }
    }

    fn get_local_key(&self) -> Result<[u8; 32], String> {
        let mut guard = self.local_key.lock().map_err(|_| "lock-failed".to_string())?;
        if let Some(k) = *guard {
            return Ok(k);
        }
        let key_path = self.dir.join("key.bin");
        if let Ok(bytes) = fs::read(&key_path) {
            if bytes.len() == 32 {
                let mut arr = [0u8; 32];
                arr.copy_from_slice(&bytes);
                *guard = Some(arr);
                return Ok(arr);
            }
        }
        let mut arr = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut arr);
        fs::create_dir_all(&self.dir).map_err(|_| "key-save-failed".to_string())?;
        fs::write(&key_path, &arr).map_err(|_| "key-save-failed".to_string())?;
        *guard = Some(arr);
        Ok(arr)
    }

    pub fn encrypt(&self, plain: &str) -> Result<String, String> {
        let key = self.get_local_key()?;
        aes_encrypt(&key, plain)
    }

    pub fn decrypt(&self, cipher: &str) -> Result<String, String> {
        if let Some(rest) = cipher.strip_prefix(ENVELOPE_DPAPI) {
            if !dpapi_available() {
                return Err("encryption-unavailable".to_string());
            }
            let raw = B64.decode(rest.trim()).map_err(|_| "decrypt-failed".to_string())?;
            let plain = dpapi_decrypt(&raw)?;
            let text = String::from_utf8(plain).map_err(|_| "decrypt-failed".to_string())?;
            if text.is_empty() {
                return Err("decrypt-failed".to_string());
            }
            return Ok(text);
        }
        if let Some(rest) = cipher.strip_prefix(ENVELOPE_AES) {
            let key = self.get_local_key()?;
            return aes_decrypt(&key, rest.trim());
        }
        Ok(cipher.to_string())
    }
}

fn derive_key_from_password(password: &str, salt: &[u8; 16]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(salt);
    hasher.update(password.as_bytes());
    let mut state: [u8; 32] = hasher.finalize().into();
    for _ in 0..50_000 {
        let mut h = Sha256::new();
        h.update(&state);
        h.update(salt);
        state = h.finalize().into();
    }
    state
}

/// 口令加密备份：FMPWD1\n + base64(salt[16] || iv[12] || tag[16] || ciphertext)
pub fn encrypt_with_password(plain: &str, password: &str) -> Result<String, String> {
    let mut salt = [0u8; 16];
    let mut iv = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut salt);
    rand::thread_rng().fill_bytes(&mut iv);
    let key = derive_key_from_password(password, &salt);

    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| "encrypt-failed".to_string())?;
    let mut enc_with_tag = cipher
        .encrypt(Nonce::from_slice(&iv), plain.as_bytes())
        .map_err(|_| "encrypt-failed".to_string())?;
    if enc_with_tag.len() < 16 {
        return Err("encrypt-failed".to_string());
    }
    let tag_offset = enc_with_tag.len() - 16;
    let tag = enc_with_tag.split_off(tag_offset);
    let mut out = Vec::with_capacity(16 + 12 + 16 + enc_with_tag.len());
    out.extend_from_slice(&salt);
    out.extend_from_slice(&iv);
    out.extend_from_slice(&tag);
    out.extend_from_slice(&enc_with_tag);
    Ok(format!("{ENVELOPE_PWD}{}", B64.encode(out)))
}

pub fn decrypt_with_password(cipher_text: &str, password: &str) -> Result<String, String> {
    let Some(rest) = cipher_text.strip_prefix(ENVELOPE_PWD) else {
        return Err("decrypt-failed".to_string());
    };
    let buf = B64.decode(rest.trim()).map_err(|_| "decrypt-failed".to_string())?;
    if buf.len() < 44 {
        return Err("decrypt-failed".to_string());
    }
    let mut salt = [0u8; 16];
    salt.copy_from_slice(&buf[0..16]);
    let iv = &buf[16..28];
    let tag = &buf[28..44];
    let ciphertext = &buf[44..];
    let key = derive_key_from_password(password, &salt);

    let mut combined = Vec::with_capacity(ciphertext.len() + 16);
    combined.extend_from_slice(ciphertext);
    combined.extend_from_slice(tag);

    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| "wrong-password".to_string())?;
    let plain = cipher
        .decrypt(Nonce::from_slice(iv), combined.as_ref())
        .map_err(|_| "wrong-password".to_string())?;
    String::from_utf8(plain).map_err(|_| "decrypt-failed".to_string())
}

/// 与原 Node.js main.js 中 aesEncrypt/aesDecrypt 保持字节级兼容：
/// 格式为 base64(iv[12] || tag[16] || ciphertext[...])
fn aes_encrypt(key: &[u8; 32], plain: &str) -> Result<String, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "encrypt-failed".to_string())?;
    let mut iv = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut iv);
    let nonce = Nonce::from_slice(&iv);
    let mut enc_with_tag = cipher
        .encrypt(nonce, plain.as_bytes())
        .map_err(|_| "encrypt-failed".to_string())?;
    if enc_with_tag.len() < 16 {
        return Err("encrypt-failed".to_string());
    }
    let tag_offset = enc_with_tag.len() - 16;
    let tag = enc_with_tag.split_off(tag_offset);
    let mut out = Vec::with_capacity(12 + 16 + enc_with_tag.len());
    out.extend_from_slice(&iv);
    out.extend_from_slice(&tag);
    out.extend_from_slice(&enc_with_tag);
    Ok(format!("{ENVELOPE_AES}{}", B64.encode(out)))
}

fn aes_decrypt(key: &[u8; 32], b64_body: &str) -> Result<String, String> {
    let buf = B64.decode(b64_body).map_err(|_| "decrypt-failed".to_string())?;
    if buf.len() < 28 {
        return Err("decrypt-failed".to_string());
    }
    let iv = &buf[0..12];
    let tag = &buf[12..28];
    let ciphertext = &buf[28..];
    let mut combined = Vec::with_capacity(ciphertext.len() + 16);
    combined.extend_from_slice(ciphertext);
    combined.extend_from_slice(tag);

    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "decrypt-failed".to_string())?;
    let plain = cipher
        .decrypt(Nonce::from_slice(iv), combined.as_ref())
        .map_err(|_| "decrypt-failed".to_string())?;
    let text = String::from_utf8(plain).map_err(|_| "decrypt-failed".to_string())?;
    if text.is_empty() {
        return Err("decrypt-failed".to_string());
    }
    Ok(text)
}

#[cfg(windows)]
fn dpapi_available() -> bool {
    true
}

#[cfg(not(windows))]
fn dpapi_available() -> bool {
    false
}

#[cfg(windows)]
fn dpapi_decrypt(data: &[u8]) -> Result<Vec<u8>, String> {
    use std::ptr;
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptUnprotectData, CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN,
    };

    let input = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).map_err(|_| "decrypt-failed".to_string())?,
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
        return Err("decrypt-failed".to_string());
    }
    let out = unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe { LocalFree(output.pbData as *mut _) };
    Ok(out)
}

#[cfg(not(windows))]
fn dpapi_decrypt(_data: &[u8]) -> Result<Vec<u8>, String> {
    Err("encryption-unavailable".to_string())
}
