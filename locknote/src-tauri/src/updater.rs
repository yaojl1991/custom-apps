use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::time::Duration;

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
const GITHUB_RELEASES_API: &str = "https://api.github.com/repos/yaojl1991/custom-apps/releases?per_page=15";
const TAG_PREFIX: &str = "fm-v";
const ASSET_PREFIX: &str = "file-manager-";

#[derive(Debug, Clone, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub has_update: bool,
    pub current_version: String,
    pub latest_version: String,
    pub notes: String,
    pub published_at: String,
    pub download_url: String,
    pub asset_name: String,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|s| s.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("FileManager-Updater/1.0")
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())
}

pub async fn check_for_update() -> Result<UpdateInfo, String> {
    let client = build_client()?;
    let resp = client
        .get(GITHUB_RELEASES_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("检查更新失败 / Failed to check for updates (make sure GitHub is reachable): {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub 返回状态码 / GitHub returned status {}", resp.status()));
    }

    let releases: Vec<GhRelease> = resp
        .json()
        .await
        .map_err(|e| format!("解析更新信息失败 / Failed to parse update info: {e}"))?;

    let matched = releases
        .into_iter()
        .filter(|r| !r.draft && !r.prerelease && r.tag_name.starts_with(TAG_PREFIX))
        .max_by_key(|r| parse_semver(r.tag_name.trim_start_matches(TAG_PREFIX)));

    let Some(rel) = matched else {
        return Ok(UpdateInfo {
            has_update: false,
            current_version: CURRENT_VERSION.into(),
            latest_version: CURRENT_VERSION.into(),
            notes: String::new(),
            published_at: String::new(),
            download_url: String::new(),
            asset_name: String::new(),
        });
    };

    let latest = rel.tag_name.trim_start_matches(TAG_PREFIX).to_string();
    let has_update = parse_semver(&latest) > parse_semver(CURRENT_VERSION);
    let published_at = rel
        .published_at
        .as_deref()
        .and_then(|s| s.get(..10))
        .unwrap_or("")
        .to_string();
    let asset = rel
        .assets
        .iter()
        .find(|a| {
            a.name.eq_ignore_ascii_case("LockNote.exe")
                || (a.name.starts_with("LockNote-") && a.name.ends_with(".exe"))
        })
        .or_else(|| {
            rel.assets.iter().find(|a| {
                a.name == "file-manager.exe"
                    || (a.name.starts_with(ASSET_PREFIX) && a.name.ends_with(".exe"))
            })
        })
        .cloned();

    let (download_url, asset_name) = match asset {
        Some(a) => (a.browser_download_url, a.name),
        None => (String::new(), String::new()),
    };

    Ok(UpdateInfo {
        has_update: has_update && !download_url.is_empty(),
        current_version: CURRENT_VERSION.into(),
        latest_version: latest,
        notes: rel.body.unwrap_or_default(),
        published_at,
        download_url,
        asset_name,
    })
}

pub async fn download_and_apply_update(download_url: &str) -> Result<(), String> {
    if download_url.is_empty() {
        return Err("缺少更新包下载地址 / Missing update download URL".into());
    }
    let current_exe = std::env::current_exe().map_err(|e| format!("定位当前程序失败 / Failed to locate the current program: {e}"))?;
    let exe_dir = current_exe
        .parent()
        .ok_or_else(|| "无法定位程序目录 / Cannot locate the program folder".to_string())?;
    let new_exe_path: PathBuf = exe_dir.join("file-manager.update.exe");
    let bat_path: PathBuf = std::env::temp_dir().join("fm_self_update.bat");

    let client = reqwest::Client::builder()
        .user_agent("FileManager-Updater/1.0")
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| format!("下载更新包失败 / Failed to download the update: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("下载失败 / Download failed, status {}", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("读取更新包失败 / Failed to read the update package: {e}"))?;
    if bytes.len() < 100_000 {
        return Err("下载的更新包异常过小，已取消替换 / Downloaded update is suspiciously small; replacement cancelled".into());
    }
    fs::write(&new_exe_path, &bytes).map_err(|e| format!("写入更新包失败 / Failed to write the update package: {e}"))?;

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let cur_str = current_exe.to_string_lossy();
        let new_str = new_exe_path.to_string_lossy();
        let script = format!(
            "@echo off\r\n\
             chcp 65001 >nul\r\n\
             :retry\r\n\
             timeout /t 1 /nobreak >nul\r\n\
             move /y \"{new_str}\" \"{cur_str}\" >nul 2>&1\r\n\
             if errorlevel 1 goto retry\r\n\
             start \"\" \"{cur_str}\"\r\n\
             del \"%~f0\"\r\n"
        );
        fs::write(&bat_path, script.as_bytes()).map_err(|e| format!("创建更新脚本失败 / Failed to create the update script: {e}"))?;
        std::process::Command::new("cmd")
            .args(["/C", &bat_path.to_string_lossy()])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("启动更新脚本失败 / Failed to start the update script: {e}"))?;
    }

    Ok(())
}
