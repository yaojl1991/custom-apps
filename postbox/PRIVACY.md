# 轻邮 PostBox 隐私政策 / Privacy Policy

最后更新：2026-12-14

轻邮 PostBox 是一款本地运行的桌面邮件客户端。

## 数据收集

- 本应用不设服务器，不收集、不上传、不出售任何用户数据。
- 邮箱账号、密码/授权码、OAuth 令牌、邮件缓存与设置仅保存在用户自己的电脑上（`%APPDATA%\PostBox\`），凭据经 Windows DPAPI 加密存储。
- 应用仅在用户操作时直接连接用户所配置的邮件服务商（如 Gmail、QQ 邮箱、网易邮箱或自建 IMAP/SMTP 服务器）收发邮件，不经过任何第三方中转。

## Google 账号数据

- 当用户选择用 Google 账号授权登录 Gmail 时，应用通过 OAuth 取得访问令牌，仅用于在本地通过 IMAP/SMTP 收发该账号的邮件。
- 令牌只保存在用户本地电脑，不发送给开发者或任何第三方。
- 用户可随时在 Google 账号的「第三方访问权限」中撤销授权，撤销后应用即无法再访问该邮箱。

## 联系

如有疑问，请通过 GitHub 仓库提交 Issue：https://github.com/yaojl1991/lite-apps/issues

---

PostBox is a local desktop email client. It has no server and does not collect, upload, or sell any user data. Account credentials, OAuth tokens, mail cache, and settings are stored only on the user's own computer, with credentials encrypted via Windows DPAPI. The app connects directly to the mail providers the user configures. Google OAuth tokens are used solely to send and receive mail for that account via IMAP/SMTP on the local machine, are never sent to the developer or any third party, and can be revoked anytime in the user's Google Account third-party access settings. Questions: https://github.com/yaojl1991/lite-apps/issues
