# lite-apps

**三个轻量、离线优先的 Windows 桌面小工具：秘记 LockNote、轻邮 PostBox 与简贴 ClipBox。免安装、单文件、双击即用。**

![Platform](https://img.shields.io/badge/平台-Windows-blue)
![Tauri](https://img.shields.io/badge/构建-Tauri-orange)

👉 **[前往 Releases 下载最新版](https://github.com/yaojl1991/lite-apps/releases)**（首次打开若被 Windows 拦截，点「更多信息 → 仍要运行」）

---

## 秘记 LockNote

**离线加密的本地文本管理工具，把 txt 配置、域名、服务器信息和账号密码收进一个随身小匣子。**

- 两栏布局：左目录树 + 待办事项，右整文件内容，默认只读、点编辑才改
- 全文搜索高亮、隐私目录密码、回收站、拖拽排序
- 数据本地 AES-256-GCM 加密，支持口令加密备份与便携模式
- 中英文切换、深浅模式、自动更新

![秘记 LockNote 主界面](locknote/docs/screenshots/main-light.png)

📖 [使用说明](locknote/README.md) · ⬇️ [下载 LockNote.exe](https://github.com/yaojl1991/lite-apps/releases?q=fm-v)

## 轻邮 PostBox

**把常用邮箱集中到一个轻量、安静、不折腾的桌面窗口里：多账号同时在线收发，本地加密保存凭据。**

- Gmail、QQ 邮箱、网易 163 / 126 及自定义 IMAP/SMTP 多账号同时在线
- 全部收件箱 / 星标 / 单账号文件夹三种视图，搜索、附件、本地草稿
- 凭据经 Windows DPAPI 本地加密，自动代理适配
- 托盘常驻、新邮件通知、中英文切换、自动更新

![轻邮 PostBox 主界面](postbox/docs/screenshots/main-light.png)

📖 [使用说明](postbox/README.md) · ⬇️ [下载 PostBox.exe](https://github.com/yaojl1991/lite-apps/releases?q=mc-v)

## 简贴 ClipBox

**轻量、离线优先的 Windows 剪贴板管理器：自动记录文本与图片历史，快捷键一键呼出，数据只存本机。**

- Windows 原生事件监听（零轮询），自动记录文本与图片，右键大图预览
- 默认 `Alt+C` 全局呼出，支持 `Alt+V`、`Ctrl+Shift+V`、`Win+V` 与自定义快捷键
- 左键点击即复制，右键支持「复制并粘贴」「查看图片」「删除」
- 手动添加常用文字/图片（不参与上限淘汰）、深浅模式、托盘常驻，历史上限 100~1000 条

![简贴 ClipBox 主界面](clipbox/docs/screenshots/main-light.png)

📖 [使用说明](clipbox/README.md) · ⬇️ [下载 ClipBox.exe / ClipBox-macOS.zip](https://github.com/yaojl1991/lite-apps/releases?q=cb-v)

---

## 说明

- 三个应用均为便携版，免安装；秘记与简贴另有 macOS 通用包。数据只存本地，不上传第三方服务器。
- Release 按应用分开打 tag：秘记为 `fm-v*`，轻邮为 `mc-v*`，简贴为 `cb-v*`，下载时认准对应应用的最新版。
- 秘记与轻邮支持应用内一键检查更新，装好后不用再回来手动下载。
