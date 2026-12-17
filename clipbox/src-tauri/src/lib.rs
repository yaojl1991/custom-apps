mod history;
mod hotkey;
mod store;
mod updater;

use arboard::{Clipboard, ImageData};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use history::{
    add_entry, clear_entries, dropped_image_files, enforce_cap, should_skip_image, Entry,
    LibraryEntry,
};
use hotkey::{
    display_name, resolve_hotkey, set_clipboard_history_enabled, HotkeyState, PREFERRED_ACCEL,
    WINV_DISABLE_CONFIRM,
};
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, RgbaImage};
use serde_json::{json, Map, Value};
use sha1::{Digest, Sha1};
use std::borrow::Cow;
use std::collections::HashMap;
use std::fs;
use std::io::Cursor;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use store::{DataStore, Prefs};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const POLL_MS: u64 = 500;
const MAX_THUMB_CACHE: usize = 120;

struct InnerState {
    entries: Vec<Entry>,
    library: Vec<LibraryEntry>,
    prefs: Prefs,
    hotkey_state: HotkeyState,
    last_hash: Option<String>,
    copy_back_hash: Option<String>,
    thumb_cache: HashMap<String, String>,
    tray: Option<TrayIcon>,
}

struct AppState {
    store: DataStore,
    data_dir: PathBuf,
    inner: Mutex<InnerState>,
}

fn resolve_user_data_dir(app: &tauri::AppHandle) -> PathBuf {
    // Windows 沿用 %APPDATA%\ClipboardManager（与旧版数据兼容）；
    // macOS 走 app_data_dir，即 ~/Library/Application Support/com.clipboard.manager
    #[cfg(windows)]
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let p = PathBuf::from(appdata).join("ClipboardManager");
        if fs::create_dir_all(&p).is_ok() {
            return p;
        }
    }
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn sha1_text(text: &str) -> String {
    let mut h = Sha1::new();
    h.update(b"text:");
    h.update(text.as_bytes());
    hex::encode(h.finalize())
}

fn sha1_rgba(width: usize, height: usize, rgba: &[u8]) -> String {
    let mut h = Sha1::new();
    h.update(b"rgba:");
    h.update((width as u64).to_le_bytes());
    h.update((height as u64).to_le_bytes());
    h.update(rgba);
    hex::encode(h.finalize())
}

fn encode_rgba_to_png(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, String> {
    let img = RgbaImage::from_raw(width, height, rgba.to_vec())
        .ok_or_else(|| "invalid rgba buffer".to_string())?;
    let mut out = Vec::new();
    DynamicImage::ImageRgba8(img)
        .write_to(&mut Cursor::new(&mut out), ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn toggle_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = win.hide();
        } else {
            show_main_window(app);
        }
    }
}

fn update_tray_tooltip(tray: Option<&TrayIcon>, hotkey_state: &HotkeyState) {
    if let Some(t) = tray {
        let hot = hotkey_state
            .active
            .as_deref()
            .map(display_name)
            .unwrap_or_else(|| "托盘图标".to_string());
        let _ = t.set_tooltip(Some(format!("简贴（{} 呼出）", hot)));
    }
}

fn prune_thumb_cache(cache: &mut HashMap<String, String>, files: &[String]) {
    for f in files {
        cache.remove(f);
        cache.remove(&format!("{}:thumb", f));
    }
}

fn apply_hotkey(app: &tauri::AppHandle, requested: &str) -> HotkeyState {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let hk_state = resolve_hotkey(requested, |accel| gs.register(accel).is_ok());

    let state = app.state::<AppState>();
    {
        let mut inner = state.inner.lock().unwrap();
        inner.hotkey_state = hk_state.clone();
        update_tray_tooltip(inner.tray.as_ref(), &hk_state);
    }
    let _ = app.emit("hotkey:changed", &hk_state);
    hk_state
}

fn write_entry_to_clipboard(
    store: &DataStore,
    inner: &mut InnerState,
    kind: &str,
    text: &str,
    image_file: Option<&str>,
) -> Value {
    let Ok(mut cb) = Clipboard::new() else {
        return json!({ "ok": false, "error": "clipboard-unavailable" });
    };
    if kind == "image" {
        let Some(file) = image_file else {
            return json!({ "ok": false, "error": "image-missing" });
        };
        let Some(buf) = store.read_image(file) else {
            return json!({ "ok": false, "error": "image-missing" });
        };
        let Ok(dyn_img) = image::load_from_memory(&buf) else {
            return json!({ "ok": false, "error": "image-decode-failed" });
        };
        let rgba = dyn_img.to_rgba8();
        let (w, h) = rgba.dimensions();
        let raw = rgba.into_raw();
        let hash = sha1_rgba(w as usize, h as usize, &raw);
        let img_data = ImageData {
            width: w as usize,
            height: h as usize,
            bytes: Cow::Owned(raw),
        };
        if let Err(e) = cb.set_image(img_data) {
            return json!({ "ok": false, "error": e.to_string() });
        }
        inner.copy_back_hash = Some(hash.clone());
        inner.last_hash = Some(hash);
        json!({ "ok": true })
    } else {
        if let Err(e) = cb.set_text(text.to_string()) {
            return json!({ "ok": false, "error": e.to_string() });
        }
        let hash = sha1_text(text);
        inner.copy_back_hash = Some(hash.clone());
        inner.last_hash = Some(hash);
        json!({ "ok": true })
    }
}

fn init_last_hash(app: &tauri::AppHandle) {
    let Ok(mut cb) = Clipboard::new() else {
        return;
    };
    let mut hash = None;
    if let Ok(t) = cb.get_text() {
        if !t.trim().is_empty() {
            hash = Some(sha1_text(&t));
        }
    }
    if hash.is_none() {
        if let Ok(img) = cb.get_image() {
            if !img.bytes.is_empty() {
                hash = Some(sha1_rgba(img.width, img.height, &img.bytes));
            }
        }
    }
    if let Some(h) = hash {
        let state = app.state::<AppState>();
        let mut inner = state.inner.lock().unwrap();
        inner.last_hash = Some(h);
    }
}

fn poll_clipboard_once(app: &tauri::AppHandle) {
    let Ok(mut cb) = Clipboard::new() else {
        return;
    };
    let state = app.state::<AppState>();

    // 1) 文本优先
    if let Ok(text) = cb.get_text() {
        if !text.trim().is_empty() {
            let hash = sha1_text(&text);
            let updated_entries = {
                let mut inner = state.inner.lock().unwrap();
                if inner.last_hash.as_deref() == Some(hash.as_str())
                    || inner.copy_back_hash.as_deref() == Some(hash.as_str())
                {
                    inner.last_hash = Some(hash);
                    inner.copy_back_hash = None;
                    return;
                }
                inner.last_hash = Some(hash.clone());
                let max_entries = inner.prefs.max_entries;
                let before = inner.entries.clone();
                let (next, added) = add_entry(&before, Entry::new_text(text), max_entries, Some(hash));
                if !added {
                    return;
                }
                let dropped = dropped_image_files(&before, &next);
                prune_thumb_cache(&mut inner.thumb_cache, &dropped);
                state.store.delete_images(&dropped);
                inner.entries = next.clone();
                state.store.save_data(&inner.entries);
                next
            };
            let _ = app.emit("history:updated", &updated_entries);
            return;
        }
    }

    // 2) 图片：先对 RGBA 计算哈希，去重命中则跳过昂贵的 PNG 编码
    let Ok(img) = cb.get_image() else {
        return;
    };
    if img.bytes.is_empty() || img.width == 0 || img.height == 0 {
        return;
    }
    let hash = sha1_rgba(img.width, img.height, &img.bytes);
    let max_entries = {
        let mut inner = state.inner.lock().unwrap();
        if inner.last_hash.as_deref() == Some(hash.as_str())
            || inner.copy_back_hash.as_deref() == Some(hash.as_str())
        {
            inner.last_hash = Some(hash);
            inner.copy_back_hash = None;
            return;
        }
        inner.last_hash = Some(hash.clone());
        inner.prefs.max_entries
    };

    let Ok(png_buf) = encode_rgba_to_png(img.width as u32, img.height as u32, &img.bytes) else {
        return;
    };
    if should_skip_image(png_buf.len()) {
        return;
    }

    let mut entry = Entry::new_image(img.width as u32, img.height as u32, png_buf.len(), None);
    let Ok(file_name) = state.store.save_image(&entry.id, &png_buf) else {
        return;
    };
    entry.image_file = Some(file_name.clone());

    let updated_entries = {
        let mut inner = state.inner.lock().unwrap();
        let before = inner.entries.clone();
        let (next, added) = add_entry(&before, entry, max_entries, Some(hash));
        if !added {
            state.store.delete_image(&file_name);
            return;
        }
        let dropped = dropped_image_files(&before, &next);
        prune_thumb_cache(&mut inner.thumb_cache, &dropped);
        state.store.delete_images(&dropped);
        inner.entries = next.clone();
        state.store.save_data(&inner.entries);
        next
    };
    let _ = app.emit("history:updated", &updated_entries);
}

fn request_quit(app: &tauri::AppHandle) {
    let state = app.state::<AppState>();
    let disabled_by_app = {
        let inner = state.inner.lock().unwrap();
        inner.prefs.system_history_disabled_by_app
    };
    if cfg!(windows) && disabled_by_app {
        let res = rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Info)
            .set_title("退出简贴")
            .set_description(
                "本应用之前帮你关闭了 Windows 自带的“剪贴板历史记录”。退出时要把它恢复打开吗？\n\n点“是”恢复并退出，点“否”直接退出（以后可在设置里恢复），点“取消”不退出。",
            )
            .set_buttons(rfd::MessageButtons::YesNoCancel)
            .show();
        match res {
            rfd::MessageDialogResult::Cancel => return,
            rfd::MessageDialogResult::Yes => {
                if set_clipboard_history_enabled(true).is_ok() {
                    let mut inner = state.inner.lock().unwrap();
                    inner.prefs.system_history_disabled_by_app = false;
                    state.store.save_prefs(&inner.prefs);
                }
            }
            _ => {}
        }
    }
    let _ = app.global_shortcut().unregister_all();
    app.exit(0);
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
    let val_name = to_wide_z("ClipBox");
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
    let val_name = to_wide_z("ClipBox");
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
fn win_hide(win: tauri::WebviewWindow) {
    let _ = win.hide();
}

#[tauri::command]
fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
async fn update_check() -> Result<updater::UpdateInfo, String> {
    updater::check_for_update().await
}

#[tauri::command]
async fn update_install(app: tauri::AppHandle, download_url: String) -> Result<(), String> {
    updater::download_and_apply_update(&app, &download_url).await?;
    let _ = app.global_shortcut().unregister_all();
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn win_start_dragging(win: tauri::WebviewWindow) {
    let _ = win.start_dragging();
}

#[tauri::command]
fn data_get(state: State<'_, AppState>) -> Value {
    let inner = state.inner.lock().unwrap();
    json!({
        "entries": inner.entries,
        "library": inner.library,
        "prefs": inner.prefs,
        "hotkeyState": inner.hotkey_state,
        "userDataDir": state.data_dir.to_string_lossy(),
    })
}

#[tauri::command]
fn history_copy(state: State<'_, AppState>, id: String) -> Value {
    let mut inner = state.inner.lock().unwrap();
    let Some(entry) = inner.entries.iter().find(|x| x.id == id).cloned() else {
        return json!({ "ok": false, "error": "not-found" });
    };
    write_entry_to_clipboard(
        &state.store,
        &mut inner,
        &entry.kind,
        &entry.text,
        entry.image_file.as_deref(),
    )
}

#[cfg(windows)]
fn send_paste_after_hide() {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_CONTROL,
    };
    std::thread::spawn(|| {
        // 等待目标窗口重新获得焦点
        std::thread::sleep(Duration::from_millis(90));
        let make_key = |vk: u16, flags: u32| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_CONTROL, 0),
            make_key(0x56, 0), // 'V'
            make_key(0x56, KEYEVENTF_KEYUP),
            make_key(VK_CONTROL, KEYEVENTF_KEYUP),
        ];
        unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            );
        }
    });
}

/// macOS 模拟粘贴走 CGEvent 发 Cmd+V，需要「辅助功能」权限；
/// 没授权时系统会静默丢弃事件，所以先用 AXIsProcessTrusted 检查，
/// 没权限就只复制、不隐藏窗口，并把原因回给前端提示。
#[cfg(target_os = "macos")]
mod mac_paste {
    use std::ffi::c_void;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventCreateKeyboardEvent(
            source: *const c_void,
            virtual_key: u16,
            key_down: bool,
        ) -> *mut c_void;
        fn CGEventSetFlags(event: *mut c_void, flags: u64);
        fn CGEventPost(tap: u32, event: *mut c_void);
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(cf: *const c_void);
    }

    const K_CG_HID_EVENT_TAP: u32 = 0;
    const K_CG_EVENT_FLAG_MASK_COMMAND: u64 = 0x0010_0000;
    const KEYCODE_V: u16 = 9; // kVK_ANSI_V

    pub fn accessibility_trusted() -> bool {
        unsafe { AXIsProcessTrusted() }
    }

    pub fn send_cmd_v() {
        unsafe {
            for key_down in [true, false] {
                let event = CGEventCreateKeyboardEvent(std::ptr::null(), KEYCODE_V, key_down);
                if event.is_null() {
                    continue;
                }
                CGEventSetFlags(event, K_CG_EVENT_FLAG_MASK_COMMAND);
                CGEventPost(K_CG_HID_EVENT_TAP, event);
                CFRelease(event);
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn send_paste_after_hide() {
    std::thread::spawn(|| {
        // 等待目标窗口重新获得焦点（mac 切换焦点比 Windows 慢一点）
        std::thread::sleep(Duration::from_millis(150));
        mac_paste::send_cmd_v();
    });
}

#[cfg(not(any(windows, target_os = "macos")))]
fn send_paste_after_hide() {}

/// 当前平台能不能模拟粘贴（macOS 需辅助功能权限，其余平台默认可以/不支持时为 false）
fn paste_simulation_available() -> bool {
    #[cfg(windows)]
    {
        return true;
    }
    #[cfg(target_os = "macos")]
    {
        return mac_paste::accessibility_trusted();
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        return false;
    }
}

#[tauri::command]
fn history_copy_and_paste(
    win: tauri::WebviewWindow,
    state: State<'_, AppState>,
    id: String,
) -> Value {
    let mut res = {
        let mut inner = state.inner.lock().unwrap();
        let Some(entry) = inner.entries.iter().find(|x| x.id == id).cloned() else {
            return json!({ "ok": false, "error": "not-found" });
        };
        write_entry_to_clipboard(
            &state.store,
            &mut inner,
            &entry.kind,
            &entry.text,
            entry.image_file.as_deref(),
        )
    };
    if res.get("ok").and_then(|v| v.as_bool()) == Some(true) {
        if paste_simulation_available() {
            let _ = win.hide();
            send_paste_after_hide();
            if let Some(obj) = res.as_object_mut() {
                obj.insert("pasteSimulated".to_string(), json!(true));
            }
        } else if let Some(obj) = res.as_object_mut() {
            // 已复制但没能自动粘贴（macOS 未给辅助功能权限）：不隐藏窗口，前端提示用户手动粘贴
            obj.insert("pasteSimulated".to_string(), json!(false));
            #[cfg(target_os = "macos")]
            let msg = "已复制。自动粘贴需要辅助功能权限：系统设置 → 隐私与安全性 → 辅助功能，勾选简贴后再试；现在可手动按 Cmd+V 粘贴。";
            #[cfg(not(target_os = "macos"))]
            let msg = "已复制，请手动粘贴。";
            obj.insert("message".to_string(), json!(msg));
        }
    }
    res
}

#[tauri::command]
fn history_pin(app: tauri::AppHandle, state: State<'_, AppState>, id: String, pinned: bool) -> Value {
    let entries_out = {
        let mut inner = state.inner.lock().unwrap();
        let Some(entry) = inner.entries.iter_mut().find(|x| x.id == id) else {
            return json!({ "ok": false });
        };
        entry.pinned = pinned;
        state.store.save_data(&inner.entries);
        inner.entries.clone()
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true })
}

#[tauri::command]
fn history_delete(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> Value {
    let entries_out = {
        let mut inner = state.inner.lock().unwrap();
        let Some(idx) = inner.entries.iter().position(|x| x.id == id) else {
            return json!({ "ok": false });
        };
        let removed = inner.entries.remove(idx);
        if let Some(img) = removed.image_file {
            prune_thumb_cache(&mut inner.thumb_cache, std::slice::from_ref(&img));
            state.store.delete_image(&img);
        }
        state.store.save_data(&inner.entries);
        inner.entries.clone()
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true })
}

#[tauri::command]
fn history_clear(app: tauri::AppHandle, state: State<'_, AppState>, delete_pinned: bool) -> Value {
    let (entries_out, kept_len) = {
        let mut inner = state.inner.lock().unwrap();
        let (kept, removed_images) = clear_entries(&inner.entries, delete_pinned);
        prune_thumb_cache(&mut inner.thumb_cache, &removed_images);
        state.store.delete_images(&removed_images);
        inner.entries = kept.clone();
        state.store.save_data(&inner.entries);
        (kept, inner.entries.len())
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true, "kept": kept_len })
}

#[tauri::command]
fn history_add_text(app: tauri::AppHandle, state: State<'_, AppState>, text: String) -> Value {
    if text.trim().is_empty() {
        return json!({ "ok": false, "error": "empty" });
    }
    let hash = sha1_text(&text);
    let mut entry = Entry::new_text(text);
    entry.pinned = true;
    let id = entry.id.clone();
    let entries_out = {
        let mut inner = state.inner.lock().unwrap();
        let max_entries = inner.prefs.max_entries;
        let before = inner.entries.clone();
        let (next, _) = add_entry(&before, entry, max_entries, Some(hash));
        let dropped = dropped_image_files(&before, &next);
        prune_thumb_cache(&mut inner.thumb_cache, &dropped);
        state.store.delete_images(&dropped);
        inner.entries = next.clone();
        state.store.save_data(&inner.entries);
        next
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn history_add_image_file(app: tauri::AppHandle, state: State<'_, AppState>) -> Value {
    let picked = rfd::FileDialog::new()
        .set_title("选择一张图片加到剪贴板历史")
        .add_filter("图片", &["png", "jpg", "jpeg", "gif", "bmp", "webp"])
        .pick_file();
    let Some(path) = picked else {
        return json!({ "ok": false, "cancelled": true });
    };
    let buf = match fs::read(&path) {
        Ok(b) => b,
        Err(e) => return json!({ "ok": false, "error": e.to_string() }),
    };
    if should_skip_image(buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    let (w, h) = match image::load_from_memory(&buf) {
        Ok(img) => (img.width(), img.height()),
        Err(_) => return json!({ "ok": false, "error": "invalid-image" }),
    };
    let mut entry = Entry::new_image(w, h, buf.len(), None);
    entry.pinned = true;
    let file_name = match state.store.save_image(&entry.id, &buf) {
        Ok(n) => n,
        Err(e) => return json!({ "ok": false, "error": e }),
    };
    entry.image_file = Some(file_name);
    let id = entry.id.clone();
    let entries_out = {
        let mut inner = state.inner.lock().unwrap();
        let max_entries = inner.prefs.max_entries;
        let before = inner.entries.clone();
        let (next, _) = add_entry(&before, entry, max_entries, None);
        let dropped = dropped_image_files(&before, &next);
        prune_thumb_cache(&mut inner.thumb_cache, &dropped);
        state.store.delete_images(&dropped);
        inner.entries = next.clone();
        state.store.save_data(&inner.entries);
        next
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn clipboard_read_image_preview() -> Value {
    let Ok(mut cb) = Clipboard::new() else {
        return json!({ "ok": false });
    };
    let Ok(img) = cb.get_image() else {
        return json!({ "ok": false });
    };
    if img.bytes.is_empty() || img.width == 0 || img.height == 0 {
        return json!({ "ok": false });
    }
    let Ok(png_buf) = encode_rgba_to_png(img.width as u32, img.height as u32, &img.bytes) else {
        return json!({ "ok": false });
    };
    if should_skip_image(png_buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    json!({
        "ok": true,
        "dataUrl": format!("data:image/png;base64,{}", BASE64.encode(&png_buf)),
        "bytes": png_buf.len(),
        "width": img.width,
        "height": img.height,
    })
}

#[tauri::command]
fn history_add_image_data(app: tauri::AppHandle, state: State<'_, AppState>, data_url: String) -> Value {
    let b64 = data_url
        .split_once(',')
        .map(|(_, right)| right)
        .unwrap_or(data_url.as_str());
    let Ok(buf) = BASE64.decode(b64) else {
        return json!({ "ok": false, "error": "invalid-image" });
    };
    if buf.is_empty() {
        return json!({ "ok": false, "error": "empty" });
    }
    if should_skip_image(buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    let (w, h) = match image::load_from_memory(&buf) {
        Ok(img) => (img.width(), img.height()),
        Err(_) => return json!({ "ok": false, "error": "invalid-image" }),
    };
    let mut entry = Entry::new_image(w, h, buf.len(), None);
    entry.pinned = true;
    let file_name = match state.store.save_image(&entry.id, &buf) {
        Ok(n) => n,
        Err(e) => return json!({ "ok": false, "error": e }),
    };
    entry.image_file = Some(file_name);
    let id = entry.id.clone();
    let entries_out = {
        let mut inner = state.inner.lock().unwrap();
        let max_entries = inner.prefs.max_entries;
        let before = inner.entries.clone();
        let (next, _) = add_entry(&before, entry, max_entries, None);
        let dropped = dropped_image_files(&before, &next);
        prune_thumb_cache(&mut inner.thumb_cache, &dropped);
        state.store.delete_images(&dropped);
        inner.entries = next.clone();
        state.store.save_data(&inner.entries);
        next
    };
    let _ = app.emit("history:updated", &entries_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn library_add_text(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    name: Option<String>,
    note: Option<String>,
    text: String,
) -> Value {
    if text.trim().is_empty() {
        return json!({ "ok": false, "error": "empty" });
    }
    let entry = LibraryEntry::new_text(name.as_deref(), note.as_deref(), text);
    let id = entry.id.clone();
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        inner.library.insert(0, entry);
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn library_add_image_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    name: Option<String>,
    note: Option<String>,
) -> Value {
    let picked = rfd::FileDialog::new()
        .set_title("选择一张图片加到粘贴框")
        .add_filter("图片", &["png", "jpg", "jpeg", "gif", "bmp", "webp"])
        .pick_file();
    let Some(path) = picked else {
        return json!({ "ok": false, "cancelled": true });
    };
    let buf = match fs::read(&path) {
        Ok(b) => b,
        Err(e) => return json!({ "ok": false, "error": e.to_string() }),
    };
    if should_skip_image(buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    let (w, h) = match image::load_from_memory(&buf) {
        Ok(img) => (img.width(), img.height()),
        Err(_) => (0, 0),
    };
    let mut entry = LibraryEntry::new_image(name.as_deref(), note.as_deref(), w, h, buf.len(), None);
    let file_name = match state.store.save_image(&entry.id, &buf) {
        Ok(n) => n,
        Err(e) => return json!({ "ok": false, "error": e }),
    };
    entry.image_file = Some(file_name);
    let id = entry.id.clone();
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        inner.library.insert(0, entry);
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn library_add_image_from_clipboard(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    name: Option<String>,
    note: Option<String>,
) -> Value {
    let Ok(mut cb) = Clipboard::new() else {
        return json!({ "ok": false, "error": "clipboard-empty" });
    };
    let Ok(img) = cb.get_image() else {
        return json!({ "ok": false, "error": "clipboard-empty" });
    };
    if img.bytes.is_empty() || img.width == 0 || img.height == 0 {
        return json!({ "ok": false, "error": "clipboard-empty" });
    }
    let Ok(png_buf) = encode_rgba_to_png(img.width as u32, img.height as u32, &img.bytes) else {
        return json!({ "ok": false, "error": "clipboard-empty" });
    };
    if should_skip_image(png_buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    let mut entry = LibraryEntry::new_image(
        name.as_deref(),
        note.as_deref(),
        img.width as u32,
        img.height as u32,
        png_buf.len(),
        None,
    );
    let file_name = match state.store.save_image(&entry.id, &png_buf) {
        Ok(n) => n,
        Err(e) => return json!({ "ok": false, "error": e }),
    };
    entry.image_file = Some(file_name);
    let id = entry.id.clone();
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        inner.library.insert(0, entry);
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn library_add_image_data(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    name: Option<String>,
    note: Option<String>,
    data_url: String,
) -> Value {
    let b64 = data_url
        .split_once(',')
        .map(|(_, right)| right)
        .unwrap_or(data_url.as_str());
    let Ok(buf) = BASE64.decode(b64) else {
        return json!({ "ok": false, "error": "invalid-image" });
    };
    if buf.is_empty() {
        return json!({ "ok": false, "error": "empty" });
    }
    if should_skip_image(buf.len()) {
        return json!({ "ok": false, "error": "too-large" });
    }
    let (w, h) = match image::load_from_memory(&buf) {
        Ok(img) => (img.width(), img.height()),
        Err(_) => return json!({ "ok": false, "error": "invalid-image" }),
    };
    let mut entry = LibraryEntry::new_image(name.as_deref(), note.as_deref(), w, h, buf.len(), None);
    let file_name = match state.store.save_image(&entry.id, &buf) {
        Ok(n) => n,
        Err(e) => return json!({ "ok": false, "error": e }),
    };
    entry.image_file = Some(file_name);
    let id = entry.id.clone();
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        inner.library.insert(0, entry);
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true, "id": id })
}

#[tauri::command]
fn library_update(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    name: Option<String>,
    note: Option<String>,
    text: Option<String>,
) -> Value {
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        if !history::update_library_entry(
            &mut inner.library,
            &id,
            name.as_deref(),
            note.as_deref(),
            text.as_deref(),
        ) {
            return json!({ "ok": false, "error": "not-found" });
        }
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true })
}

#[tauri::command]
fn library_delete(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> Value {
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        let Some(idx) = inner.library.iter().position(|x| x.id == id) else {
            return json!({ "ok": false });
        };
        let removed = inner.library.remove(idx);
        if let Some(img) = removed.image_file {
            prune_thumb_cache(&mut inner.thumb_cache, std::slice::from_ref(&img));
            state.store.delete_image(&img);
        }
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true })
}

#[tauri::command]
fn library_pin(app: tauri::AppHandle, state: State<'_, AppState>, id: String, pinned: bool) -> Value {
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        let Some(entry) = inner.library.iter_mut().find(|x| x.id == id) else {
            return json!({ "ok": false });
        };
        entry.pinned = pinned;
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true })
}

#[tauri::command]
fn library_reorder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    to_index: usize,
) -> Value {
    let lib_out = {
        let mut inner = state.inner.lock().unwrap();
        history::move_library_entry(&mut inner.library, &id, to_index);
        state.store.save_library(&inner.library);
        inner.library.clone()
    };
    let _ = app.emit("library:updated", &lib_out);
    json!({ "ok": true })
}

#[tauri::command]
fn library_copy(state: State<'_, AppState>, id: String) -> Value {
    let mut inner = state.inner.lock().unwrap();
    let Some(entry) = inner.library.iter().find(|x| x.id == id).cloned() else {
        return json!({ "ok": false, "error": "not-found" });
    };
    write_entry_to_clipboard(
        &state.store,
        &mut inner,
        &entry.kind,
        &entry.text,
        entry.image_file.as_deref(),
    )
}

#[tauri::command]
fn prefs_set(app: tauri::AppHandle, state: State<'_, AppState>, patch: Map<String, Value>) -> Prefs {
    let has_max = patch.contains_key("maxEntries");
    let new_prefs = state.store.save_prefs_patch(&patch);
    let mut entries_to_emit = None;
    {
        let mut inner = state.inner.lock().unwrap();
        inner.prefs = new_prefs.clone();
        if has_max {
            let before = inner.entries.clone();
            let next = enforce_cap(before.clone(), new_prefs.max_entries);
            let dropped = dropped_image_files(&before, &next);
            prune_thumb_cache(&mut inner.thumb_cache, &dropped);
            state.store.delete_images(&dropped);
            inner.entries = next.clone();
            state.store.save_data(&inner.entries);
            entries_to_emit = Some(next);
        }
    }
    if let Some(entries) = entries_to_emit {
        let _ = app.emit("history:updated", &entries);
    }
    new_prefs
}

#[tauri::command]
fn hotkey_set(app: tauri::AppHandle, state: State<'_, AppState>, accel: String) -> Value {
    let (disabled_by_app, cur_hotkey_state) = {
        let inner = state.inner.lock().unwrap();
        (
            inner.prefs.system_history_disabled_by_app,
            inner.hotkey_state.clone(),
        )
    };
    if accel == PREFERRED_ACCEL && cfg!(windows) && !disabled_by_app {
        let confirmed = rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Info)
            .set_title("呼出快捷键")
            .set_description(WINV_DISABLE_CONFIRM)
            .set_buttons(rfd::MessageButtons::OkCancel)
            .show();
        if confirmed != rfd::MessageDialogResult::Ok && confirmed != rfd::MessageDialogResult::Yes {
            return json!({ "ok": false, "cancelled": true, "state": cur_hotkey_state });
        }
        if let Err(err) = set_clipboard_history_enabled(false) {
            return json!({
                "ok": false,
                "state": cur_hotkey_state,
                "message": format!("关闭 Windows 剪贴板历史失败：{}。已保持原来的快捷键。", err)
            });
        }
        let mut inner = state.inner.lock().unwrap();
        inner.prefs.system_history_disabled_by_app = true;
        state.store.save_prefs(&inner.prefs);
    }

    let hk_state = apply_hotkey(&app, &accel);
    {
        let mut inner = state.inner.lock().unwrap();
        inner.prefs.hotkey = accel;
        state.store.save_prefs(&inner.prefs);
    }
    json!({ "ok": hk_state.ok, "state": hk_state })
}

#[tauri::command]
fn system_history_restore(state: State<'_, AppState>) -> Value {
    match set_clipboard_history_enabled(true) {
        Ok(()) => {
            let mut inner = state.inner.lock().unwrap();
            inner.prefs.system_history_disabled_by_app = false;
            state.store.save_prefs(&inner.prefs);
            json!({ "ok": true })
        }
        Err(e) => json!({ "ok": false, "error": e }),
    }
}

#[tauri::command]
fn system_history_status(state: State<'_, AppState>) -> Value {
    let inner = state.inner.lock().unwrap();
    json!({
        "supported": cfg!(windows),
        "disabledByApp": inner.prefs.system_history_disabled_by_app,
    })
}

#[tauri::command]
fn image_data(state: State<'_, AppState>, image_file: Option<String>, thumb: Option<bool>) -> Value {
    let Some(file) = image_file else {
        return json!({ "ok": false });
    };
    let is_thumb = thumb.unwrap_or(false);
    let cache_key = if is_thumb {
        format!("{}:thumb", file)
    } else {
        file.clone()
    };
    {
        let inner = state.inner.lock().unwrap();
        if let Some(cached) = inner.thumb_cache.get(&cache_key) {
            return json!({ "ok": true, "dataUrl": cached });
        }
    }

    let Some(buf) = state.store.read_image(&file) else {
        return json!({ "ok": false });
    };

    let data_url = if is_thumb {
        let Ok(img) = image::load_from_memory(&buf) else {
            return json!({ "ok": false });
        };
        let out_bytes = if img.width() > 320 {
            let new_h = ((320u64 * img.height() as u64) / img.width() as u64).max(1) as u32;
            let resized = img.resize_exact(320, new_h, FilterType::Triangle);
            let mut out = Vec::new();
            if resized
                .write_to(&mut Cursor::new(&mut out), ImageFormat::Png)
                .is_err()
            {
                return json!({ "ok": false });
            }
            out
        } else {
            buf
        };
        format!("data:image/png;base64,{}", BASE64.encode(&out_bytes))
    } else {
        format!("data:image/png;base64,{}", BASE64.encode(&buf))
    };

    if is_thumb {
        let mut inner = state.inner.lock().unwrap();
        if inner.thumb_cache.len() >= MAX_THUMB_CACHE {
            inner.thumb_cache.clear();
        }
        inner.thumb_cache.insert(cache_key, data_url.clone());
    }
    json!({ "ok": true, "dataUrl": data_url })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_window(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            let user_dir = resolve_user_data_dir(app.handle());
            let store = DataStore::new(&user_dir);
            let mut entries = store.load_data();
            let mut library = store.load_library();
            if !library.is_empty() {
                for item in library.drain(..) {
                    entries.push(Entry {
                        id: item.id,
                        kind: item.kind,
                        text: item.text,
                        preview: item.preview,
                        image_file: item.image_file,
                        width: item.width,
                        height: item.height,
                        bytes: item.bytes,
                        source: String::new(),
                        pinned: true,
                        created_at: item.created_at,
                        hash: None,
                    });
                }
                entries.sort_by(|a, b| b.created_at.cmp(&a.created_at));
                store.save_data(&entries);
                store.save_library(&[]);
            }
            let prefs = store.load_prefs();
            let wanted_hotkey = prefs.hotkey.clone();

            app.manage(AppState {
                store,
                data_dir: user_dir,
                inner: Mutex::new(InnerState {
                    entries,
                    library,
                    prefs,
                    hotkey_state: HotkeyState::default(),
                    last_hash: None,
                    copy_back_hash: None,
                    thumb_cache: HashMap::new(),
                    tray: None,
                }),
            });

            let show_item = MenuItem::with_id(app, "show", "打开 / 显示", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("简贴")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => {
                        let handle = app.clone();
                        std::thread::spawn(move || request_quit(&handle));
                    }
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

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            if let Ok(tray) = tray_builder.build(app) {
                let state = app.state::<AppState>();
                let mut inner = state.inner.lock().unwrap();
                inner.tray = Some(tray);
            }

            let handle = app.handle().clone();
            apply_hotkey(&handle, &wanted_hotkey);
            init_last_hash(&handle);

            spawn_clipboard_listener(handle);

            // 开机自启（带 --autostart 参数）时静默缩到托盘，后台照常监听剪贴板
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
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            data_get,
            history_copy,
            history_copy_and_paste,
            history_pin,
            history_delete,
            history_clear,
            history_add_text,
            history_add_image_file,
            history_add_image_data,
            clipboard_read_image_preview,
            library_add_text,
            library_add_image_file,
            library_add_image_from_clipboard,
            library_add_image_data,
            library_update,
            library_delete,
            library_pin,
            library_reorder,
            library_copy,
            prefs_set,
            hotkey_set,
            system_history_restore,
            system_history_status,
            image_data,
            win_minimize,
            win_toggle_maximize,
            win_close,
            win_hide,
            win_start_dragging,
            autostart_get,
            autostart_set,
            app_version,
            update_check,
            update_install,
        ])
        .build(tauri::generate_context!())
        .expect("error while building 简贴")
        .run(|app_handle, event| {
            // macOS 点 Dock 图标时把隐藏到托盘的窗口叫回来
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                show_main_window(app_handle);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}

#[cfg(windows)]
fn spawn_clipboard_listener(app: tauri::AppHandle) {
    use std::ptr::null_mut;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::DataExchange::{
        AddClipboardFormatListener, RemoveClipboardFormatListener,
    };
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        GetWindowLongPtrW, RegisterClassW, SetWindowLongPtrW, TranslateMessage, GWLP_USERDATA,
        HWND_MESSAGE, MSG, WM_CLIPBOARDUPDATE, WM_DESTROY, WNDCLASSW,
    };

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_CLIPBOARDUPDATE {
            let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const tauri::AppHandle;
            if !ptr.is_null() {
                let handle = &*ptr;
                std::thread::sleep(Duration::from_millis(25));
                poll_clipboard_once(handle);
            }
            return 0;
        }
        if msg == WM_DESTROY {
            let _ = RemoveClipboardFormatListener(hwnd);
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    std::thread::spawn(move || {
        let class_name: Vec<u16> = "JianTieClipboardListener\0".encode_utf16().collect();
        let hinstance = unsafe { GetModuleHandleW(null_mut()) };
        let wc = WNDCLASSW {
            style: 0,
            lpfnWndProc: Some(wnd_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: hinstance,
            hIcon: null_mut(),
            hCursor: null_mut(),
            hbrBackground: null_mut(),
            lpszMenuName: null_mut(),
            lpszClassName: class_name.as_ptr(),
        };
        unsafe {
            RegisterClassW(&wc);
            let hwnd = CreateWindowExW(
                0,
                class_name.as_ptr(),
                class_name.as_ptr(),
                0,
                0,
                0,
                0,
                0,
                HWND_MESSAGE,
                null_mut(),
                hinstance,
                null_mut(),
            );
            if hwnd.is_null() || AddClipboardFormatListener(hwnd) == 0 {
                if !hwnd.is_null() {
                    DestroyWindow(hwnd);
                }
                // 回退轮询，确保任何环境下都不漏监听
                loop {
                    std::thread::sleep(Duration::from_millis(POLL_MS));
                    poll_clipboard_once(&app);
                }
            }
            let boxed = Box::into_raw(Box::new(app));
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, boxed as isize);
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            drop(Box::from_raw(boxed));
        }
    });
}

/// macOS 没有剪贴板变化事件，轮询 NSPasteboard 的 changeCount（只读计数、
/// 不读内容），变化时才走与 Windows 相同的 poll_clipboard_once 入历史逻辑，
/// 避免每 500ms 把图片整张读出来算哈希。用 objc_msgSend 直调，避免加依赖。
#[cfg(target_os = "macos")]
fn pasteboard_change_count() -> Option<i64> {
    use std::ffi::{c_char, c_void};

    #[link(name = "AppKit", kind = "framework")]
    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend(receiver: *mut c_void, selector: *mut c_void, ...) -> *mut c_void;
    }

    unsafe {
        let cls = objc_getClass(b"NSPasteboard\0".as_ptr() as *const c_char);
        if cls.is_null() {
            return None;
        }
        let general_sel = sel_registerName(b"generalPasteboard\0".as_ptr() as *const c_char);
        let pasteboard = objc_msgSend(cls, general_sel);
        if pasteboard.is_null() {
            return None;
        }
        let count_sel = sel_registerName(b"changeCount\0".as_ptr() as *const c_char);
        // changeCount 返回 NSInteger，按指针宽整数读回
        let count = objc_msgSend(pasteboard, count_sel) as isize;
        Some(count as i64)
    }
}

#[cfg(target_os = "macos")]
fn spawn_clipboard_listener(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let mut last_count = pasteboard_change_count();
        loop {
            std::thread::sleep(Duration::from_millis(POLL_MS));
            let count = pasteboard_change_count();
            match (count, last_count) {
                (Some(c), Some(prev)) if c == prev => continue,
                (Some(c), _) => {
                    last_count = Some(c);
                    // 等复制方把内容写完再读
                    std::thread::sleep(Duration::from_millis(25));
                    poll_clipboard_once(&app);
                }
                // 读不到计数时退回无条件轮询，保证不漏监听
                (None, _) => poll_clipboard_once(&app),
            }
        }
    });
}

#[cfg(not(any(windows, target_os = "macos")))]
fn spawn_clipboard_listener(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(POLL_MS));
        poll_clipboard_once(&app);
    });
}
