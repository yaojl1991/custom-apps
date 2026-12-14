use crate::history::{Entry, LibraryEntry, DEFAULT_MAX_ENTRIES};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Prefs {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_max_entries")]
    pub max_entries: usize,
    #[serde(default = "default_hotkey")]
    pub hotkey: String,
    #[serde(default)]
    pub system_history_disabled_by_app: bool,
}

fn default_theme() -> String {
    "light".to_string()
}

fn default_max_entries() -> usize {
    DEFAULT_MAX_ENTRIES
}

fn default_hotkey() -> String {
    "Alt+C".to_string()
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            max_entries: default_max_entries(),
            hotkey: default_hotkey(),
            system_history_disabled_by_app: false,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct DataFile {
    entries: Vec<Entry>,
}

#[derive(Debug, Serialize, Deserialize)]
struct LibraryFile {
    library: Vec<LibraryEntry>,
}

pub struct DataStore {
    #[allow(dead_code)]
    pub dir: PathBuf,
    pub file: PathBuf,
    pub library_file: PathBuf,
    pub prefs_file: PathBuf,
    pub images_dir: PathBuf,
}

impl DataStore {
    pub fn new(dir: &Path) -> Self {
        let images_dir = dir.join("images");
        let _ = fs::create_dir_all(&images_dir);
        Self {
            dir: dir.to_path_buf(),
            file: dir.join("data.json"),
            library_file: dir.join("library.json"),
            prefs_file: dir.join("prefs.json"),
            images_dir,
        }
    }

    pub fn load_prefs(&self) -> Prefs {
        let Ok(raw) = fs::read_to_string(&self.prefs_file) else {
            return Prefs::default();
        };
        serde_json::from_str(&raw).unwrap_or_default()
    }

    pub fn save_prefs_patch(&self, patch: &Map<String, Value>) -> Prefs {
        let cur = self.load_prefs();
        let mut obj = match serde_json::to_value(&cur) {
            Ok(Value::Object(m)) => m,
            _ => Map::new(),
        };
        for (k, v) in patch {
            obj.insert(k.clone(), v.clone());
        }
        let merged: Prefs = serde_json::from_value(Value::Object(obj)).unwrap_or(cur);
        if let Ok(json) = serde_json::to_string_pretty(&merged) {
            let _ = self.write_atomic(&self.prefs_file, json.as_bytes());
        }
        merged
    }

    pub fn save_prefs(&self, prefs: &Prefs) {
        if let Ok(json) = serde_json::to_string_pretty(prefs) {
            let _ = self.write_atomic(&self.prefs_file, json.as_bytes());
        }
    }

    pub fn load_data(&self) -> Vec<Entry> {
        let Ok(raw) = fs::read_to_string(&self.file) else {
            return Vec::new();
        };
        serde_json::from_str::<DataFile>(&raw)
            .map(|d| d.entries)
            .unwrap_or_default()
    }

    pub fn save_data(&self, entries: &[Entry]) {
        if let Ok(json) = serde_json::to_string(&DataFile {
            entries: entries.to_vec(),
        }) {
            let _ = self.write_atomic(&self.file, json.as_bytes());
        }
    }

    pub fn load_library(&self) -> Vec<LibraryEntry> {
        let Ok(raw) = fs::read_to_string(&self.library_file) else {
            return Vec::new();
        };
        serde_json::from_str::<LibraryFile>(&raw)
            .map(|d| d.library)
            .unwrap_or_default()
    }

    pub fn save_library(&self, library: &[LibraryEntry]) {
        if let Ok(json) = serde_json::to_string(&LibraryFile {
            library: library.to_vec(),
        }) {
            let _ = self.write_atomic(&self.library_file, json.as_bytes());
        }
    }

    pub fn save_image(&self, id: &str, bytes: &[u8]) -> Result<String, String> {
        let name = format!("{}.png", id);
        fs::write(self.images_dir.join(&name), bytes).map_err(|e| e.to_string())?;
        Ok(name)
    }

    pub fn read_image(&self, name: &str) -> Option<Vec<u8>> {
        fs::read(self.images_dir.join(name)).ok()
    }

    pub fn delete_image(&self, name: &str) {
        let _ = fs::remove_file(self.images_dir.join(name));
    }

    pub fn delete_images(&self, names: &[String]) {
        for n in names {
            self.delete_image(n);
        }
    }

    fn write_atomic(&self, target: &Path, bytes: &[u8]) -> Result<(), String> {
        if let Some(parent) = target.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let tmp = target.with_extension("json.tmp");
        fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
        fs::rename(&tmp, target).map_err(|e| e.to_string())
    }
}
