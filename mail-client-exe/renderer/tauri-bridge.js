// tauri-bridge.js
// Tauri 环境下的 window.mailAPI 桥接层：
// 让 renderer.js 无需修改业务代码即可在 Tauri WebView2 中调用 Rust 后端与接收事件。
(function () {
  'use strict';
  if (window.mailAPI || !window.__TAURI_INTERNALS__) return;

  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args || {});
  const listen = (eventName, cb) => {
    if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
      return window.__TAURI__.event.listen(eventName, (ev) => cb(ev.payload));
    }
    return Promise.resolve(() => {});
  };

  window.mailAPI = {
    // 账号
    listAccounts: () => invoke('accounts_list'),
    listPresets: () => invoke('accounts_presets'),
    addAccount: (data) => invoke('accounts_add', { data }),
    removeAccount: (id) => invoke('accounts_remove', { id }),
    updateAccount: (id, patch) => invoke('accounts_update', { id, patch }),
    reorderAccounts: (ids) => invoke('accounts_reorder', { ids }),
    getPrefs: () => invoke('prefs_get'),
    setPrefs: (patch) => invoke('prefs_set', { patch }),
    // OAuth2
    startGoogleOAuth: (data) => invoke('oauth_google_start', { data }),
    startAccount: (id) => invoke('accounts_start', { id }),
    stopAccount: (id) => invoke('accounts_stop', { id }),
    startAll: () => invoke('accounts_start_all'),
    stopAll: () => invoke('accounts_stop_all'),
    onAccountStatus: (cb) => listen('account-status', cb),
    // 代理状态
    getProxyStatus: () => invoke('proxy_status'),
    onProxyStatus: (cb) => listen('proxy-status', cb),
    // 邮件
    listMail: (accountId, folder) => invoke('mail_list', { accountId, folder }),
    unifiedInbox: () => invoke('mail_unified_inbox'),
    getMail: (accountId, uid, folder) => invoke('mail_get', { accountId, uid, folder }),
    markMail: (accountId, uid, seen, folder) => invoke('mail_mark', { accountId, uid, seen, folder }),
    flagMail: (accountId, uid, flagged, folder) => invoke('mail_flag', { accountId, uid, flagged, folder }),
    deleteMail: (accountId, uid, folder) => invoke('mail_delete', { accountId, uid, folder }),
    searchMail: (accountId, keyword, folder) => invoke('mail_search', { accountId, keyword, folder }),
    listFolders: (accountId) => invoke('mail_folders', { accountId }),
    sendMail: (accountId, mail) => invoke('mail_send', { accountId, mail }),
    saveAttachment: (filename, base64) => invoke('mail_save_attachment', { filename, base64 }),
    openExternal: (url) => invoke('mail_open_external', { url }),
    onMailUpdated: (cb) => listen('mail-updated', cb),
    onNotificationClick: (cb) => listen('notification-click', cb),
    // 草稿
    listDrafts: () => invoke('drafts_list'),
    saveDraft: (draft) => invoke('drafts_save', { draft }),
    deleteDraft: (id) => invoke('drafts_delete', { id }),
    // 数据目录 & 自动更新
    openDataDir: () => invoke('open_data_dir'),
    getVersion: () => invoke('app_version'),
    checkUpdate: () => invoke('update_check'),
    installUpdate: (downloadUrl) => invoke('update_install', { downloadUrl }),
  };

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btnOpenDataDir');
    if (btn && window.mailAPI && window.mailAPI.openDataDir) {
      btn.addEventListener('click', () => {
        window.mailAPI.openDataDir().catch(() => {});
      });
    }
    const updBtn = document.getElementById('btnCheckUpdate');
    if (updBtn && window.mailAPI && window.mailAPI.checkUpdate) {
      if (window.mailAPI.getVersion) {
        window.mailAPI.getVersion().then((v) => { if (v) updBtn.textContent = 'v' + v; }).catch(() => {});
      }
      updBtn.addEventListener('click', async () => {
        const oldText = updBtn.textContent;
        updBtn.textContent = '检查中…';
        updBtn.disabled = true;
        try {
          const info = await window.mailAPI.checkUpdate();
          updBtn.textContent = oldText;
          updBtn.disabled = false;
          if (!info || !info.hasUpdate) {
            alert('当前已是最新版本（v' + ((info && info.currentVersion) || '1.0.0') + '）');
            return;
          }
          const ok = confirm('发现新版本 v' + info.latestVersion + '（当前 v' + info.currentVersion + '），是否立即下载并重启更新？');
          if (ok) {
            updBtn.textContent = '更新中…';
            updBtn.disabled = true;
            await window.mailAPI.installUpdate(info.downloadUrl);
          }
        } catch (err) {
          updBtn.textContent = oldText;
          updBtn.disabled = false;
          alert('检查更新失败：' + (err && err.message ? err.message : err));
        }
      });
    }
  });
})();
