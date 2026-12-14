use serde::{Deserialize, Serialize};

#[cfg(windows)]
pub const PREFERRED_ACCEL: &str = "Super+V";
// macOS 上 Super 是 Cmd，Super+V 就是系统粘贴，绝不能抢；默认与设置页一致用 Alt+C
#[cfg(not(windows))]
pub const PREFERRED_ACCEL: &str = "Alt+C";
pub const FALLBACK_ACCEL: &str = "CommandOrControl+Shift+V";

pub const WINV_TIP: &str = "Win+V 注册失败：Windows 系统已占用（系统剪贴板历史）。已自动改用 Ctrl+Shift+V。想用 Win+V：可在设置里选 Win+V 并确认关闭 Windows 剪贴板历史，再重启应用试试，不保证一定能抢到（Windows 可能仍保留 Win+V）。";

pub const WINV_DISABLE_CONFIRM: &str = "选 Win+V 会关闭 Windows 自带的“剪贴板历史记录”（系统设置 → 系统 → 剪贴板），之后按 Win+V 将不再弹出系统剪贴板历史，只呼出本应用。\n\n确定要关闭吗？可以在设置里随时点“恢复 Windows 剪贴板历史”重新打开。";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyState {
    pub ok: bool,
    pub requested: String,
    pub active: Option<String>,
    pub fallback_used: bool,
    pub message: String,
}

impl Default for HotkeyState {
    fn default() -> Self {
        Self {
            ok: false,
            requested: PREFERRED_ACCEL.to_string(),
            active: None,
            fallback_used: false,
            message: String::new(),
        }
    }
}

pub fn display_name(accel: &str) -> String {
    if accel.is_empty() {
        return "未设置".to_string();
    }
    #[cfg(target_os = "macos")]
    {
        // CommandOrControl / Super / Command 在 macOS 上都是 Cmd
        return accel
            .replace("CommandOrControl", "Cmd")
            .replace("Super", "Cmd")
            .replace("Command", "Cmd");
    }
    #[cfg(not(target_os = "macos"))]
    {
        return accel
            .replace("Super", "Win")
            .replace("CommandOrControl", "Ctrl")
            .replace("Command", "Cmd");
    }
}

pub fn is_valid_accel(accel: &str) -> bool {
    let parts: Vec<&str> = accel
        .split('+')
        .map(|p| p.trim())
        .filter(|p| !p.is_empty())
        .collect();
    if parts.len() < 2 {
        return false;
    }
    let mods = &parts[..parts.len() - 1];
    let key = parts[parts.len() - 1];
    let valid_mod = |m: &str| {
        matches!(
            m,
            "CommandOrControl" | "Control" | "Ctrl" | "Alt" | "Shift" | "Super" | "Command" | "Meta"
        )
    };
    if !mods.iter().all(|m| valid_mod(m)) {
        return false;
    }
    is_valid_key(key)
}

fn is_valid_key(key: &str) -> bool {
    if key.len() == 1 {
        let b = key.as_bytes()[0];
        return b.is_ascii_uppercase() || b.is_ascii_digit();
    }
    if let Some(rest) = key.strip_prefix('F') {
        if let Ok(n) = rest.parse::<u8>() {
            return (1..=24).contains(&n);
        }
    }
    matches!(
        key,
        "Up" | "Down"
            | "Left"
            | "Right"
            | "Space"
            | "Tab"
            | "Escape"
            | "Delete"
            | "Backspace"
            | "Insert"
            | "Home"
            | "End"
            | "PageUp"
            | "PageDown"
    )
}

pub fn resolve_hotkey<F>(requested: &str, mut try_register: F) -> HotkeyState
where
    F: FnMut(&str) -> bool,
{
    let want = if is_valid_accel(requested) {
        requested.to_string()
    } else {
        PREFERRED_ACCEL.to_string()
    };
    if try_register(&want) {
        return HotkeyState {
            ok: true,
            requested: want.clone(),
            active: Some(want),
            fallback_used: false,
            message: String::new(),
        };
    }
    if want != FALLBACK_ACCEL && try_register(FALLBACK_ACCEL) {
        let message = if cfg!(windows) && want == PREFERRED_ACCEL {
            WINV_TIP.to_string()
        } else {
            format!(
                "“{}”注册失败：已被其他程序占用。已自动改用 {}。",
                display_name(&want),
                display_name(FALLBACK_ACCEL)
            )
        };
        return HotkeyState {
            ok: true,
            requested: want,
            active: Some(FALLBACK_ACCEL.to_string()),
            fallback_used: true,
            message,
        };
    }
    HotkeyState {
        ok: false,
        requested: want.clone(),
        active: None,
        fallback_used: false,
        message: format!(
            "快捷键注册失败：{} 和 {} 都被占用。请换一个组合键，或点托盘图标打开窗口。",
            display_name(&want),
            display_name(FALLBACK_ACCEL)
        ),
    }
}

pub fn set_clipboard_history_enabled(enabled: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let val = if enabled { "1" } else { "0" };
        let output = std::process::Command::new("reg")
            .args([
                "add",
                r"HKCU\Software\Microsoft\Clipboard",
                "/v",
                "EnableClipboardHistory",
                "/t",
                "REG_DWORD",
                "/d",
                val,
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if output.status.success() {
            Ok(())
        } else {
            let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
            Err(if err.is_empty() {
                "reg 命令执行失败".to_string()
            } else {
                err
            })
        }
    }
    #[cfg(not(windows))]
    {
        let _ = enabled;
        Err("仅支持 Windows".to_string())
    }
}
