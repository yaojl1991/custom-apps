mod crypto;
mod store;
mod updater;

use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::RwLock;
use store::{DataStore, StoreData};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WindowEvent};

const PORTABLE_MARKER: &str = ".locknote-portable";
const STORE_FILES: [&str; 3] = ["data.json", "key.bin", "prefs.json"];

struct StoreRuntime {
    store: DataStore,
    data_dir: PathBuf,
    portable: bool,
}

struct AppState {
    runtime: RwLock<StoreRuntime>,
}

fn resolve_appdata_dir(app: &tauri::AppHandle) -> PathBuf {
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let base = PathBuf::from(appdata);
        let p = base.join("LockNote");
        if fs::create_dir_all(&p).is_ok() {
            // 首次切到 LockNote 目录时，自动从旧版 FileManager 目录迁入数据与密钥（保留旧目录作备份）
            let legacy = base.join("FileManager");
            if !p.join("data.json").exists() && legacy.join("data.json").exists() {
                for name in STORE_FILES {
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

fn resolve_portable_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let parent = exe.parent()?;
    Some(parent.join("LockNoteData"))
}

fn resolve_initial_data_dir(app: &tauri::AppHandle) -> (PathBuf, bool) {
    if let Some(portable_dir) = resolve_portable_dir() {
        if portable_dir.join(PORTABLE_MARKER).exists() {
            return (portable_dir, true);
        }
    }
    (resolve_appdata_dir(app), false)
}

fn copy_store_files(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|e| e.to_string())?;
    for name in STORE_FILES {
        let src = from.join(name);
        let dst = to.join(name);
        if src.exists() {
            fs::copy(&src, &dst).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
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
    updater::download_and_apply_update(&app, &download_url).await?;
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

#[cfg(windows)]
fn to_wide_z(s: &str) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn autostart_is_enabled() -> bool {
    use std::ptr;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };
    let subkey = to_wide_z(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let val_name = to_wide_z("LockNote");
    let mut hkey: HKEY = ptr::null_mut();
    let st = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut hkey) };
    if st != 0 || hkey.is_null() {
        return false;
    }
    let mut size: u32 = 0;
    let st = unsafe {
        RegQueryValueExW(
            hkey,
            val_name.as_ptr(),
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null_mut(),
            &mut size,
        )
    };
    unsafe { RegCloseKey(hkey) };
    st == 0 && size > 2
}

#[cfg(not(windows))]
fn autostart_is_enabled() -> bool {
    false
}

#[cfg(windows)]
fn autostart_set_enabled(enable: bool) -> Result<(), String> {
    use std::ptr;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ,
    };
    let subkey = to_wide_z(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let val_name = to_wide_z("LockNote");
    let mut hkey: HKEY = ptr::null_mut();
    let st = unsafe {
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            ptr::null(),
            REG_OPTION_NON_VOLATILE,
            KEY_SET_VALUE,
            ptr::null(),
            &mut hkey,
            ptr::null_mut(),
        )
    };
    if st != 0 || hkey.is_null() {
        return Err(format!("无法打开启动项注册表（错误码 {st}）"));
    }
    let res = if enable {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let cmd = format!("\"{}\" --autostart", exe.display());
        let wide = to_wide_z(&cmd);
        let bytes_len = (wide.len() * 2) as u32;
        let st = unsafe {
            RegSetValueExW(
                hkey,
                val_name.as_ptr(),
                0,
                REG_SZ,
                wide.as_ptr() as *const u8,
                bytes_len,
            )
        };
        if st == 0 { Ok(()) } else { Err(format!("写入启动项失败（错误码 {st}）")) }
    } else {
        let st = unsafe { RegDeleteValueW(hkey, val_name.as_ptr()) };
        if st == 0 || st == 2 { Ok(()) } else { Err(format!("移除启动项失败（错误码 {st}）")) }
    };
    unsafe { RegCloseKey(hkey) };
    res
}

#[cfg(not(windows))]
fn autostart_set_enabled(_enable: bool) -> Result<(), String> {
    Err("仅支持 Windows 开机启动".to_string())
}

#[tauri::command]
fn autostart_get() -> bool {
    autostart_is_enabled()
}

#[tauri::command]
fn autostart_set(enable: bool) -> Result<bool, String> {
    autostart_set_enabled(enable)?;
    Ok(autostart_is_enabled())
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
    let dir = state.runtime.read().map(|rt| rt.data_dir.clone()).unwrap_or_else(|_| PathBuf::from("."));
    match open_dir_in_explorer(&dir) {
        Ok(()) => json!({ "ok": true, "path": dir.to_string_lossy() }),
        Err(_) => json!({ "ok": false, "error": "open-failed" }),
    }
}

#[tauri::command]
fn portable_status(state: State<'_, AppState>) -> Value {
    let rt = state.runtime.read().expect("runtime lock poisoned");
    json!({
        "portable": rt.portable,
        "dataDir": rt.data_dir.to_string_lossy(),
        "portableDir": resolve_portable_dir().map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
    })
}

#[tauri::command]
fn portable_set(app: tauri::AppHandle, state: State<'_, AppState>, enable: bool) -> Value {
    let mut rt = match state.runtime.write() {
        Ok(guard) => guard,
        Err(_) => return json!({ "ok": false, "error": "lock-failed" }),
    };
    if enable == rt.portable {
        return json!({
            "ok": true,
            "portable": rt.portable,
            "dataDir": rt.data_dir.to_string_lossy()
        });
    }
    if enable {
        let Some(portable_dir) = resolve_portable_dir() else {
            return json!({ "ok": false, "error": "no-exe-dir" });
        };
        if fs::create_dir_all(&portable_dir).is_err() {
            return json!({ "ok": false, "error": "write-denied" });
        }
        if fs::write(portable_dir.join(PORTABLE_MARKER), "LockNote Portable Mode\n").is_err() {
            return json!({ "ok": false, "error": "write-denied" });
        }
        if copy_store_files(&rt.data_dir, &portable_dir).is_err() {
            let _ = fs::remove_file(portable_dir.join(PORTABLE_MARKER));
            return json!({ "ok": false, "error": "copy-failed" });
        }
        rt.store = DataStore::new(&portable_dir);
        rt.data_dir = portable_dir;
        rt.portable = true;
    } else {
        let appdata_dir = resolve_appdata_dir(&app);
        if copy_store_files(&rt.data_dir, &appdata_dir).is_err() {
            return json!({ "ok": false, "error": "copy-failed" });
        }
        let _ = fs::remove_file(rt.data_dir.join(PORTABLE_MARKER));
        rt.store = DataStore::new(&appdata_dir);
        rt.data_dir = appdata_dir;
        rt.portable = false;
    }
    json!({
        "ok": true,
        "portable": rt.portable,
        "dataDir": rt.data_dir.to_string_lossy()
    })
}

#[tauri::command]
fn prefs_get(state: State<'_, AppState>) -> Map<String, Value> {
    state.runtime.read().map(|rt| rt.store.load_prefs()).unwrap_or_default()
}

#[tauri::command]
fn prefs_set(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    patch: Map<String, Value>,
) -> Map<String, Value> {
    let lang_changed = patch.contains_key("language");
    let (saved, en) = match state.runtime.read() {
        Ok(rt) => {
            let saved = rt.store.save_prefs(patch);
            let en = if lang_changed {
                Some(tray_is_english(&rt.data_dir))
            } else {
                None
            };
            (saved, en)
        }
        Err(_) => (Map::new(), None),
    };
    if let Some(en) = en {
        apply_window_and_tray_locale(&app, en);
    }
    saved
}

#[tauri::command]
fn crypto_status(state: State<'_, AppState>) -> Value {
    let mode = state.runtime.read().map(|rt| rt.store.crypto.mode.as_str()).unwrap_or("unknown");
    json!({ "mode": mode })
}

#[tauri::command]
fn data_get(state: State<'_, AppState>) -> Value {
    let rt = match state.runtime.read() {
        Ok(guard) => guard,
        Err(_) => return json!({ "error": "lock-failed" }),
    };
    match rt.store.load_data() {
        Ok(data) => json!({
            "folders": data.folders,
            "entries": data.entries,
            "lockHash": data.lock_hash,
            "trash": data.trash,
            "todos": data.todos,
            "cryptoMode": rt.store.crypto.mode.as_str()
        }),
        Err(e) => json!({
            "error": if e == "encryption-unavailable" { "encryption-unavailable" } else { "decrypt-failed" }
        }),
    }
}

#[tauri::command]
fn data_save(state: State<'_, AppState>, data: StoreData) -> Value {
    let rt = match state.runtime.read() {
        Ok(guard) => guard,
        Err(_) => return json!({ "ok": false, "error": "lock-failed" }),
    };
    match rt.store.save_data(&data) {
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
    let rt = match state.runtime.read() {
        Ok(guard) => guard,
        Err(_) => return json!({ "ok": false, "error": "lock-failed" }),
    };
    match rt.store.crypto.decrypt(&text) {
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
        .unwrap_or_else(|| "file.txt".to_string());
    save_with_dialog(&name, &out)
}

#[tauri::command]
fn file_export_backup(data: Value, password: Option<String>, filename: Option<String>) -> Value {
    let pretty = serde_json::to_string_pretty(&data).unwrap_or_else(|_| "{}".to_string());
    let out = if let Some(pwd) = password.filter(|s| !s.is_empty()) {
        match crypto::encrypt_with_password(&pretty, &pwd) {
            Ok(c) => c,
            Err(_) => return json!({ "saved": false, "error": "encrypt-failed" }),
        }
    } else {
        pretty
    };
    let name = filename
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "LockNote-backup.json".to_string());
    save_with_dialog(&name, &out)
}

/// Tray menu language: explicit prefs choice wins, otherwise follow the OS locale
/// (zh* -> Chinese, anything else -> English), mirroring the frontend default.
fn tray_is_english(user_dir: &Path) -> bool {
    let prefs = DataStore::new(user_dir).load_prefs();
    match prefs.get("language").and_then(|v| v.as_str()) {
        Some("en") => return true,
        Some("zh") => return false,
        _ => {}
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::Globalization::GetUserDefaultLocaleName;
        let mut buf = [0u16; 85];
        let len = unsafe { GetUserDefaultLocaleName(buf.as_mut_ptr(), buf.len() as i32) };
        if len > 1 {
            let locale = String::from_utf16_lossy(&buf[..(len as usize - 1)]);
            return !locale.to_lowercase().starts_with("zh");
        }
    }
    false
}

fn build_tray_menu(app: &tauri::AppHandle, en: bool) -> tauri::Result<Menu<tauri::Wry>> {
    let show_item = MenuItem::with_id(app, "show", if en { "Open / Show" } else { "打开 / 显示" }, true, None::<&str>)?;
    let open_dir_item = MenuItem::with_id(app, "open_dir", if en { "Open Data Folder" } else { "打开数据目录" }, true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", if en { "Quit" } else { "退出" }, true, None::<&str>)?;
    Menu::with_items(app, &[&show_item, &open_dir_item, &sep, &quit_item])
}

/// Sync native window title, tray tooltip, and tray menu to the active language.
fn apply_window_and_tray_locale(app: &tauri::AppHandle, en: bool) {
    let title = if en { "LockNote" } else { "秘记" };
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_title(title);
    }
    if let Some(tray) = app.tray_by_id("main-tray") {
        let _ = tray.set_tooltip(Some(title));
        if let Ok(menu) = build_tray_menu(app, en) {
            let _ = tray.set_menu(Some(menu));
        }
    }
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
            let (user_dir, is_portable) = resolve_initial_data_dir(app.handle());
            let en = tray_is_english(&user_dir);
            app.manage(AppState {
                runtime: RwLock::new(StoreRuntime {
                    store: DataStore::new(&user_dir),
                    data_dir: user_dir,
                    portable: is_portable,
                }),
            });

            let tray_menu = build_tray_menu(app.handle(), en)?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&tray_menu)
                .tooltip(if en { "LockNote" } else { "秘记" })
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "open_dir" => {
                        let state = app.state::<AppState>();
                        if let Ok(rt) = state.runtime.read() {
                            let _ = open_dir_in_explorer(&rt.data_dir);
                        };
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
            apply_window_and_tray_locale(app.handle(), en);
            // 开机自启（带 --autostart 参数）时静默缩到托盘
            if std::env::args().any(|a| a == "--autostart") {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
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
            portable_status,
            portable_set,
            autostart_get,
            autostart_set,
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
