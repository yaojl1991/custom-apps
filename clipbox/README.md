# ClipBox - 简贴

**轻量、离线优先的 Windows 剪贴板管理器：自动记录文本与图片历史，快捷键一键呼出，数据只存本机。**

[![Latest Release](https://img.shields.io/github/v/release/yaojl1991/lite-apps?label=最新版)](https://github.com/yaojl1991/lite-apps/releases/latest)
![Platform](https://img.shields.io/badge/平台-Windows-blue)
![Tauri](https://img.shields.io/badge/构建-Tauri-orange)

👉 **[前往 Releases 下载最新版](https://github.com/yaojl1991/lite-apps/releases)**（免安装，双击运行；首次打开若被 Windows 拦截，点「更多信息 → 仍要运行」）

---

## 功能一览

- ⚡ **实时监听**：采用 Windows 原生剪贴板事件监听（`WM_CLIPBOARDUPDATE`），零轮询空转，自动去重并记录复制的文本与图片（单张图片上限 4MB）
- ⌨️ **全局快捷键**：默认 `Alt+C` 一键呼出 / 隐藏窗口；设置中可选 `Alt+C`、`Alt+V`、`Ctrl+Shift+V`、`Win+V` 或自定义组合键
- 🖱️ **点选复制 & 右键直贴**：
  - 左键点击条目或右侧「复制」按钮，将内容写回剪贴板
  - 右键条目弹出菜单：支持 **复制并粘贴**（写回剪贴板、隐藏窗口并自动粘贴）、**查看图片**（大图预览）、**复制**、**删除**
- ➕ **手动添加**：点击顶栏「添加」弹窗，可输入常用文字、直接 `Ctrl+V` 粘贴图片（立即收录）或选择/拖入图片文件；手动添加的条目不参与上限淘汰
- 🌗 **轻量离线**：Tauri 单文件可执行程序，免安装、可缩入系统托盘常驻；支持深浅模式切换，历史上限可选 100 / 300 / 500 / 1000 条
- 🔒 **纯本地存储**：所有记录仅保存在本机 `%APPDATA%\ClipboardManager`（`data.json` 与 `images/`），不联网、不上传任何数据

---

## 快速上手

1. **直接运行**：双击 `ClipBox.exe` 即可使用，无需安装。
2. **呼出与隐藏**：默认按 `Alt+C` 显示或隐藏主窗口；点击右上角 `×` 会安静缩回系统托盘，后台继续记录剪贴板历史。
3. **键盘操作**：
   - `↑` / `↓`：上下选择历史条目
   - `Enter`：复制选中条目到剪贴板
   - `Shift+Enter`：复制选中条目并自动隐藏窗口
   - `Esc`：关闭当前打开的弹窗或右键菜单
4. **使用 `Win+V`**：Windows 自带剪贴板历史默认占用 `Win+V`。若在设置中选择 `Win+V`，应用会提示确认关闭系统剪贴板历史（可在设置中随时点「恢复系统历史」还原）。

---

## 开发与构建

- **Tauri（当前主包）**：
  - 进入 `src-tauri/` 运行 `cargo build --release` 生成单文件 `clipbox.exe`
- **Electron 兼容测试**：
  - 运行 `npm test` 执行 `node test/smoke.js` 离线冒烟测试
