use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_IMAGE_BYTES: usize = 4 * 1024 * 1024;
pub const DEFAULT_MAX_ENTRIES: usize = 500;

static SEQ: AtomicU64 = AtomicU64::new(0);

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn new_id() -> String {
    let s = SEQ.fetch_add(1, Ordering::Relaxed) + 1;
    let ms = now_ms() as u64;
    format!("e{:x}-{}", ms, s)
}

fn preview_text(s: &str) -> String {
    s.chars().take(200).collect()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub preview: String,
    #[serde(default)]
    pub image_file: Option<String>,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
    #[serde(default)]
    pub bytes: usize,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub created_at: i64,
    #[serde(skip_serializing, default)]
    pub hash: Option<String>,
}

impl Entry {
    pub fn new_text(text: String) -> Self {
        Self {
            id: new_id(),
            kind: "text".to_string(),
            preview: preview_text(&text),
            text,
            image_file: None,
            width: 0,
            height: 0,
            bytes: 0,
            source: String::new(),
            pinned: false,
            created_at: now_ms(),
            hash: None,
        }
    }

    pub fn new_image(width: u32, height: u32, bytes: usize, image_file: Option<String>) -> Self {
        Self {
            id: new_id(),
            kind: "image".to_string(),
            text: String::new(),
            preview: "图片".to_string(),
            image_file,
            width,
            height,
            bytes,
            source: String::new(),
            pinned: false,
            created_at: now_ms(),
            hash: None,
        }
    }
}

pub fn should_skip_image(bytes: usize) -> bool {
    bytes > MAX_IMAGE_BYTES
}

pub fn enforce_cap(entries: Vec<Entry>, max_entries: usize) -> Vec<Entry> {
    let max = if max_entries > 0 {
        max_entries
    } else {
        DEFAULT_MAX_ENTRIES
    };
    let mut pinned = Vec::new();
    let mut unpinned = Vec::new();
    for e in entries {
        if e.pinned {
            pinned.push(e);
        } else if unpinned.len() < max {
            unpinned.push(e);
        }
    }
    let mut out = pinned;
    out.extend(unpinned);
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    out
}

pub fn add_entry(
    entries: &[Entry],
    mut entry: Entry,
    max_entries: usize,
    hash: Option<String>,
) -> (Vec<Entry>, bool) {
    if let (Some(h), Some(first)) = (hash.as_ref(), entries.first()) {
        if first.hash.as_deref() == Some(h.as_str()) {
            return (entries.to_vec(), false);
        }
    }
    entry.hash = hash;
    let mut list = Vec::with_capacity(entries.len() + 1);
    list.push(entry);
    list.extend(entries.iter().cloned());
    (enforce_cap(list, max_entries), true)
}

pub fn dropped_image_files(before: &[Entry], after: &[Entry]) -> Vec<String> {
    let keep: HashSet<&str> = after.iter().map(|e| e.id.as_str()).collect();
    before
        .iter()
        .filter(|e| !keep.contains(e.id.as_str()))
        .filter_map(|e| e.image_file.clone())
        .collect()
}

pub fn clear_entries(entries: &[Entry], delete_pinned: bool) -> (Vec<Entry>, Vec<String>) {
    let mut kept = Vec::new();
    let mut removed_images = Vec::new();
    for e in entries {
        if !delete_pinned && e.pinned {
            kept.push(e.clone());
        } else if let Some(img) = &e.image_file {
            removed_images.push(img.clone());
        }
    }
    (kept, removed_images)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryEntry {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub preview: String,
    #[serde(default)]
    pub image_file: Option<String>,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
    #[serde(default)]
    pub bytes: usize,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub created_at: i64,
}

fn default_lib_name(kind: &str, text: &str) -> String {
    if kind == "image" {
        return "图片".to_string();
    }
    let first = text
        .lines()
        .next()
        .unwrap_or("")
        .trim();
    if first.is_empty() {
        return "未命名".to_string();
    }
    let mut chars = first.chars();
    let head: String = chars.by_ref().take(20).collect();
    if chars.next().is_some() {
        format!("{}…", head)
    } else {
        head
    }
}

impl LibraryEntry {
    pub fn new_text(name: Option<&str>, note: Option<&str>, text: String) -> Self {
        let trimmed_name = name.unwrap_or("").trim();
        let final_name = if trimmed_name.is_empty() {
            default_lib_name("text", &text)
        } else {
            trimmed_name.to_string()
        };
        Self {
            id: format!("lib-{}", new_id()),
            kind: "text".to_string(),
            name: final_name,
            note: note.unwrap_or("").trim().to_string(),
            preview: preview_text(&text),
            text,
            image_file: None,
            width: 0,
            height: 0,
            bytes: 0,
            pinned: false,
            created_at: now_ms(),
        }
    }

    pub fn new_image(
        name: Option<&str>,
        note: Option<&str>,
        width: u32,
        height: u32,
        bytes: usize,
        image_file: Option<String>,
    ) -> Self {
        let trimmed_name = name.unwrap_or("").trim();
        let final_name = if trimmed_name.is_empty() {
            "图片".to_string()
        } else {
            trimmed_name.to_string()
        };
        Self {
            id: format!("lib-{}", new_id()),
            kind: "image".to_string(),
            name: final_name,
            note: note.unwrap_or("").trim().to_string(),
            text: String::new(),
            preview: "图片".to_string(),
            image_file,
            width,
            height,
            bytes,
            pinned: false,
            created_at: now_ms(),
        }
    }
}

pub fn update_library_entry(
    list: &mut [LibraryEntry],
    id: &str,
    name: Option<&str>,
    note: Option<&str>,
    text: Option<&str>,
) -> bool {
    let Some(e) = list.iter_mut().find(|x| x.id == id) else {
        return false;
    };
    if let Some(n) = name {
        let trimmed = n.trim();
        if !trimmed.is_empty() {
            e.name = trimmed.to_string();
        }
    }
    if let Some(nt) = note {
        e.note = nt.trim().to_string();
    }
    if let Some(tx) = text {
        if e.kind == "text" {
            e.text = tx.to_string();
            e.preview = preview_text(tx);
        }
    }
    true
}

pub fn move_library_entry(list: &mut Vec<LibraryEntry>, id: &str, to_index: usize) -> bool {
    let Some(from) = list.iter().position(|x| x.id == id) else {
        return false;
    };
    let item = list.remove(from);
    let to = to_index.min(list.len());
    list.insert(to, item);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cap_keeps_pinned_and_drops_oldest_unpinned() {
        let mut entries = Vec::new();
        for i in 1..=5 {
            let mut e = Entry::new_text(format!("第{}条", i));
            e.pinned = i == 2;
            e.created_at = 1000 + i;
            let (next, added) = add_entry(&entries, e, 3, Some(format!("h-{}", i)));
            assert!(added);
            entries = next;
        }
        assert_eq!(entries.len(), 4);
        assert!(entries.iter().any(|e| e.text == "第2条" && e.pinned));
        assert!(!entries.iter().any(|e| e.text == "第1条"));
        assert_eq!(entries[0].text, "第5条");
    }

    #[test]
    fn consecutive_duplicate_is_skipped() {
        let e = Entry::new_text("hello".to_string());
        let (entries, added) = add_entry(&[], e.clone(), 10, Some("h1".to_string()));
        assert!(added);
        let (entries2, added2) = add_entry(&entries, e, 10, Some("h1".to_string()));
        assert!(!added2);
        assert_eq!(entries2.len(), 1);
    }

    #[test]
    fn clear_preserves_pinned_unless_forced() {
        let mut e1 = Entry::new_text("a".into());
        e1.pinned = true;
        let mut e2 = Entry::new_text("b".into());
        e2.image_file = Some("b.png".into());
        let (kept, imgs) = clear_entries(&[e1.clone(), e2.clone()], false);
        assert_eq!(kept.len(), 1);
        assert_eq!(imgs, vec!["b.png".to_string()]);
        let (kept_all, _) = clear_entries(&[e1, e2], true);
        assert!(kept_all.is_empty());
    }
}
