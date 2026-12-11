use crate::crypto::{CryptoProvider, ENVELOPE_AES, ENVELOPE_DPAPI};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub system: bool,
    #[serde(default)]
    pub locked: bool,
    #[serde(default, rename = "parentId", skip_serializing_if = "Option::is_none")]
    pub parent_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Entry {
    pub id: String,
    #[serde(rename = "folderId")]
    pub folder_id: String,
    pub title: String,
    pub content: String,
    pub updated: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrashFolder {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub system: bool,
    #[serde(default)]
    pub locked: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent_id: Option<String>,
    #[serde(default)]
    pub deleted_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrashEntry {
    pub id: String,
    #[serde(default)]
    pub folder_id: String,
    #[serde(default)]
    pub origin_folder_name: String,
    pub title: String,
    pub content: String,
    #[serde(default)]
    pub updated: String,
    #[serde(default)]
    pub deleted_at: String,
    #[serde(default)]
    pub was_locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TrashData {
    #[serde(default)]
    pub folders: Vec<TrashFolder>,
    #[serde(default)]
    pub entries: Vec<TrashEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TodoItem {
    pub id: String,
    pub text: String,
    #[serde(default)]
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreData {
    pub folders: Vec<Folder>,
    pub entries: Vec<Entry>,
    #[serde(default, rename = "lockHash")]
    pub lock_hash: Option<String>,
    #[serde(default)]
    pub trash: TrashData,
    #[serde(default)]
    pub todos: Vec<TodoItem>,
}

pub fn seed_data() -> StoreData {
    StoreData {
        folders: vec![
            Folder { id: "f-config".into(), name: "配置".into(), system: false, locked: false, parent_id: None, order: None },
            Folder { id: "f-domain".into(), name: "域名".into(), system: false, locked: false, parent_id: None, order: None },
            Folder { id: "f-account".into(), name: "账号密码".into(), system: false, locked: false, parent_id: None, order: None },
            Folder { id: "f-uncat".into(), name: "未分类".into(), system: true, locked: false, parent_id: None, order: None },
        ],
        lock_hash: None,
        trash: TrashData::default(),
        todos: Vec::new(),
        entries: vec![
            Entry {
                id: "e1".into(),
                folder_id: "f-config".into(),
                title: "示例配置 · 服务参数".into(),
                content: "server.port=8080\nserver.host=0.0.0.0\napp.name=demo\napp.debug=false".into(),
                updated: "12月9日".into(),
                order: None,
            },
            Entry {
                id: "e2".into(),
                folder_id: "f-domain".into(),
                title: "example.com".into(),
                content: "域名：example.com\n账号：demo_user\n密码：demo-password\n注册商：示例注册商\n到期：2027-01-01\nDNS：ns1.example.com / ns2.example.com".into(),
                updated: "12月8日".into(),
                order: None,
            },
            Entry {
                id: "e3".into(),
                folder_id: "f-account".into(),
                title: "示例账号".into(),
                content: "地址：https://example.com/login\n账号：demo@example.com\n密码：demo-password\n备注：这是示例文件，点开即可改成你自己的账号。".into(),
                updated: "12月9日".into(),
                order: None,
            },
            Entry {
                id: "e4".into(),
                folder_id: "f-config".into(),
                title: "示例配置 · 数据库连接".into(),
                content: "地址：localhost:3306\n账号：demo_user\n密码：demo-password\ndb.url=jdbc:mysql://localhost:3306/demo\ndb.pool.max=20".into(),
                updated: "12月7日".into(),
                order: None,
            },
            Entry {
                id: "e5".into(),
                folder_id: "f-domain".into(),
                title: "api.example.com".into(),
                content: "域名：api.example.com\n解析：A 记录指向示例服务器\nHTTPS：已开启".into(),
                updated: "12月6日".into(),
                order: None,
            },
        ],
    }
}

pub struct DataStore {
    data_file: PathBuf,
    prefs_file: PathBuf,
    pub crypto: CryptoProvider,
}

impl DataStore {
    pub fn new(dir: &Path) -> Self {
        let _ = fs::create_dir_all(dir);
        Self {
            data_file: dir.join("data.json"),
            prefs_file: dir.join("prefs.json"),
            crypto: CryptoProvider::new(dir),
        }
    }

    pub fn load_prefs(&self) -> Map<String, Value> {
        match fs::read_to_string(&self.prefs_file) {
            Ok(text) => serde_json::from_str::<Map<String, Value>>(&text).unwrap_or_default(),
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

    pub fn load_data(&self) -> Result<StoreData, String> {
        if let Ok(raw_text) = fs::read_to_string(&self.data_file) {
            if !raw_text.is_empty() {
                if raw_text.starts_with(ENVELOPE_DPAPI) || raw_text.starts_with(ENVELOPE_AES) {
                    let plain = self.crypto.decrypt(&raw_text)?;
                    let data: StoreData =
                        serde_json::from_str(&plain).map_err(|_| "decrypt-failed".to_string())?;
                    if CryptoProvider::backend_of(&raw_text) != Some(self.crypto.mode) {
                        let _ = self.save_data(&data);
                    }
                    return Ok(data);
                }
                // 旧版明文 JSON 自动迁移为密文
                if let Ok(legacy) = serde_json::from_str::<StoreData>(&raw_text) {
                    let _ = self.save_data(&legacy);
                    return Ok(legacy);
                }
            }
        }
        let seed = seed_data();
        self.save_data(&seed)?;
        Ok(seed)
    }

    pub fn save_data(&self, data: &StoreData) -> Result<(), String> {
        let json = serde_json::to_string_pretty(data).map_err(|_| "save-failed".to_string())?;
        let cipher = self.crypto.encrypt(&json)?;
        let tmp = self.data_file.with_extension("json.tmp");
        fs::write(&tmp, cipher).map_err(|_| "save-failed".to_string())?;
        fs::rename(&tmp, &self.data_file).map_err(|_| "save-failed".to_string())?;
        Ok(())
    }
}
