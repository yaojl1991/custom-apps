// tauri-bridge.js
// Tauri 环境下的 window.fileManager 桥接层：
// 让 renderer.js 无需修改业务代码即可在 Tauri WebView2 中调用 Rust 后端命令。
(function () {
  'use strict';
  if (window.fileManager || !window.__TAURI_INTERNALS__) return;

  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args || {});

  window.fileManager = {
    getData: () => invoke('data_get'),
    saveData: (data) => invoke('data_save', { data }),
    getPrefs: () => invoke('prefs_get'),
    setPrefs: (patch) => invoke('prefs_set', { patch }),
    exportTxt: (filename, content, password) => invoke('file_export_txt', { filename, content, password }),
    exportBackup: (data, password, filename) => invoke('file_export_backup', { data, password, filename }),
    decryptText: (text, password) => invoke('file_decrypt_text', { text, password }),
    getCryptoStatus: () => invoke('crypto_status'),
    openDataDir: () => invoke('open_data_dir'),
    getPortableStatus: () => invoke('portable_status'),
    setPortableMode: (enable) => invoke('portable_set', { enable: Boolean(enable) }),
    getAutoStart: () => invoke('autostart_get'),
    setAutoStart: (enable) => invoke('autostart_set', { enable: Boolean(enable) }),
    onWindowHidden: (cb) => {
      if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
        return window.__TAURI__.event.listen('window-hidden', () => cb());
      }
      return Promise.resolve(() => {});
    },
    getVersion: () => invoke('app_version'),
    checkUpdate: () => invoke('update_check'),
    installUpdate: (downloadUrl) => invoke('update_install', { downloadUrl }),
    onUpdateProgress: (cb) => {
      if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
        return window.__TAURI__.event.listen('update:progress', (ev) => cb(ev.payload));
      }
      return Promise.resolve(() => {});
    },
    onCloseRequested: (cb) => {
      if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
        return window.__TAURI__.event.listen('close-requested', () => cb());
      }
      return Promise.resolve(() => {});
    },
    hideToTray: () => invoke('window_hide_to_tray'),
    quitApp: () => invoke('app_quit'),
  };

  document.addEventListener('DOMContentLoaded', () => {
    const drag = document.getElementById('winTitlebar') || document.getElementById('winDragArea');
    if (drag) {
      const isInteractive = (el) => Boolean(el && el.closest('button, input, select, a, label, .search, .lang-wrap'));
      drag.addEventListener('mousedown', (e) => {
        if (e.button === 0 && e.detail === 1 && !isInteractive(e.target)) invoke('win_start_dragging').catch(() => {});
      });
      drag.addEventListener('dblclick', (e) => {
        if (!isInteractive(e.target)) invoke('win_toggle_maximize').catch(() => {});
      });
    }
    const minBtn = document.getElementById('winMin');
    const maxBtn = document.getElementById('winMax');
    const closeBtn = document.getElementById('winClose');
    if (minBtn) minBtn.addEventListener('click', () => invoke('win_minimize').catch(() => {}));
    if (maxBtn) maxBtn.addEventListener('click', () => invoke('win_toggle_maximize').catch(() => {}));
    if (closeBtn) closeBtn.addEventListener('click', () => invoke('win_close').catch(() => {}));
  });
})();
