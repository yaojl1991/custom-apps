// preload.js
// 渲染进程与主进程之间的安全桥：只暴露白名单里的 mail API，
// 渲染进程拿不到 Node、拿不到密码明文、也打不开任意系统能力。
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mailAPI', {
  // 账号
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  listPresets: () => ipcRenderer.invoke('accounts:presets'),
  addAccount: (data) => ipcRenderer.invoke('accounts:add', data),
  removeAccount: (id) => ipcRenderer.invoke('accounts:remove', id),
  updateAccount: (id, patch) => ipcRenderer.invoke('accounts:update', id, patch),
  reorderAccounts: (ids) => ipcRenderer.invoke('accounts:reorder', ids),
  getPrefs: () => ipcRenderer.invoke('prefs:get'),
  setPrefs: (patch) => ipcRenderer.invoke('prefs:set', patch),
  onCloseRequested: (cb) => ipcRenderer.on('close-requested', () => cb()),
  hideToTray: () => ipcRenderer.invoke('window:hide-to-tray'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  // Gmail 浏览器授权：主进程弹系统浏览器走 Google OAuth，令牌自动回填
  startGoogleOAuth: (data) => ipcRenderer.invoke('oauth:google-start', data),
  startAccount: (id) => ipcRenderer.invoke('accounts:start', id),
  stopAccount: (id) => ipcRenderer.invoke('accounts:stop', id),
  startAll: () => ipcRenderer.invoke('accounts:start-all'),
  stopAll: () => ipcRenderer.invoke('accounts:stop-all'),
  onAccountStatus: (cb) => ipcRenderer.on('account-status', (_e, p) => cb(p)),
  // 代理状态（只读显示用，无手动配置入口）：主进程自动探测系统代理/本机常用端口
  getProxyStatus: () => ipcRenderer.invoke('proxy:status'),
  onProxyStatus: (cb) => ipcRenderer.on('proxy-status', (_e, p) => cb(p)),
  // 邮件
  listMail: (accountId, folder) => ipcRenderer.invoke('mail:list', { accountId, folder }),
  unifiedInbox: () => ipcRenderer.invoke('mail:unified-inbox'),
  getMail: (accountId, uid, folder) => ipcRenderer.invoke('mail:get', { accountId, uid, folder }),
  markMail: (accountId, uid, seen, folder) => ipcRenderer.invoke('mail:mark', { accountId, uid, seen, folder }),
  flagMail: (accountId, uid, flagged, folder) => ipcRenderer.invoke('mail:flag', { accountId, uid, flagged, folder }),
  deleteMail: (accountId, uid, folder) => ipcRenderer.invoke('mail:delete', { accountId, uid, folder }),
  searchMail: (accountId, keyword, folder) => ipcRenderer.invoke('mail:search', { accountId, keyword, folder }),
  listFolders: (accountId) => ipcRenderer.invoke('mail:folders', accountId),
  sendMail: (accountId, mail) => ipcRenderer.invoke('mail:send', { accountId, mail }),
  saveAttachment: (filename, base64) => ipcRenderer.invoke('mail:save-attachment', { filename, base64 }),
  openExternal: (url) => ipcRenderer.invoke('mail:open-external', url),
  onMailUpdated: (cb) => ipcRenderer.on('mail-updated', (_e, p) => cb(p)),
  // 点系统通知：主进程已把窗口显示出来，这里负责打开对应的那封邮件
  onNotificationClick: (cb) => ipcRenderer.on('notification-click', (_e, p) => cb(p)),
  // 草稿
  listDrafts: () => ipcRenderer.invoke('drafts:list'),
  saveDraft: (draft) => ipcRenderer.invoke('drafts:save', draft),
  deleteDraft: (id) => ipcRenderer.invoke('drafts:delete', id),
});
