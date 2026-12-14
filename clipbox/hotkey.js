// hotkey.js
// 呼出快捷键的纯逻辑（不依赖 Electron，可在 node 测试里直接跑）：
//   - 首选 Win+V（Electron 里写作 Super+V），注册失败自动降级 Ctrl+Shift+V；
//   - 失败原因和解决办法写进返回结果，由设置界面原样显示，绝不静默失败。
'use strict';

const PREFERRED_ACCEL = 'Super+V';              // Win+V
const ALT_ACCEL = 'Alt+V';                     // Alt+V：不被系统占用，直接可用
const FALLBACK_ACCEL = 'CommandOrControl+Shift+V'; // Ctrl+Shift+V

// Win+V 注册失败时给用户的完整说明：原因 + 自己动手恢复的办法。
const WINV_TIP =
  'Win+V 注册失败：Windows 系统已占用（系统剪贴板历史）。已自动改用 Ctrl+Shift+V。' +
  '想用 Win+V：可在设置里选 Win+V 并确认关闭 Windows 剪贴板历史，再重启应用试试，不保证一定能抢到（Windows 可能仍保留 Win+V）。';

// 选 Win+V 时、改系统设置之前，先弹一次确认给用户看的文案。
const WINV_DISABLE_CONFIRM =
  '选 Win+V 会关闭 Windows 自带的“剪贴板历史记录”（系统设置 → 系统 → 剪贴板），' +
  '之后按 Win+V 将不再弹出系统剪贴板历史，只呼出本应用。\n\n' +
  '确定要关闭吗？可以在设置里随时点“恢复 Windows 剪贴板历史”重新打开。';

// 把 Electron 快捷键写法转成给用户看的写法：Super+V → Win+V，CommandOrControl → Ctrl。
function displayName(accel) {
  if (!accel) return '未设置';
  return accel
    .replace(/Super/g, 'Win')
    .replace(/CommandOrControl/g, 'Ctrl')
    .replace(/Command/g, 'Cmd');
}

// 校验一个快捷键字符串是不是合法的 Electron accelerator（组合键 + 一个主键）。
// 规则：至少含一个修饰键（Ctrl/Alt/Shift/Super/CommandOrControl/Command），
// 主键是单个字符或 F1~F24、方向键等常见键名；Win 单独一个键不接受。
function isValidAccel(accel) {
  if (typeof accel !== 'string') return false;
  const parts = accel.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return false;
  const MODS = new Set(['CommandOrControl', 'Control', 'Ctrl', 'Alt', 'Shift', 'Super', 'Command', 'Meta']);
  const KEY_RE = /^[A-Z0-9]$|^F([1-9]|1[0-9]|2[0-4])$|^(Up|Down|Left|Right|Space|Tab|Escape|Delete|Backspace|Insert|Home|End|PageUp|PageDown)$/;
  const mods = parts.slice(0, -1);
  const key = parts[parts.length - 1];
  if (!mods.length || !mods.every((m) => MODS.has(m))) return false;
  return KEY_RE.test(key);
}

// 把按键捕获到的按键名拼成 accelerator：修饰键在前、主键在后。
// key 来自 KeyboardEvent.key（已统一成大写单字符 / F1.. / Up 等）。
function buildAccel({ ctrl, alt, shift, meta, key }) {
  const parts = [];
  if (ctrl) parts.push('CommandOrControl');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  if (meta) parts.push('Super');
  if (key) parts.push(key.length === 1 ? key.toUpperCase() : key);
  return parts.join('+');
}

// 注册快捷键：先试用户要的，失败则降级到 Ctrl+Shift+V，再失败就如实返回。
// tryRegister(accel) 由主进程传入，内部就是 globalShortcut.register。
// 返回 { ok, requested, active, fallbackUsed, message }，message 为空表示一次成功。
function resolveHotkey(requested, tryRegister) {
  const want = isValidAccel(requested) ? requested : PREFERRED_ACCEL;
  if (tryRegister(want)) {
    return { ok: true, requested: want, active: want, fallbackUsed: false, message: '' };
  }
  if (want !== FALLBACK_ACCEL && tryRegister(FALLBACK_ACCEL)) {
    const message = want === PREFERRED_ACCEL
      ? WINV_TIP
      : '“' + displayName(want) + '”注册失败：已被其他程序占用。已自动改用 Ctrl+Shift+V。';
    return { ok: true, requested: want, active: FALLBACK_ACCEL, fallbackUsed: true, message };
  }
  return {
    ok: false, requested: want, active: null, fallbackUsed: false,
    message: '快捷键注册失败：' + displayName(want) + ' 和 Ctrl+Shift+V 都被占用。请换一个组合键，或点托盘图标打开窗口。',
  };
}

module.exports = {
  PREFERRED_ACCEL, ALT_ACCEL, FALLBACK_ACCEL, WINV_TIP, WINV_DISABLE_CONFIRM,
  displayName, isValidAccel, buildAccel, resolveHotkey,
};
