// tauri-bridge.js
// Tauri 环境下的 window.clipboardManager 桥接层：
// 让 renderer.js 无需修改业务代码即可在 Tauri WebView2 中调用 Rust 后端命令。
(function () {
  'use strict';
  if (window.clipboardManager || !window.__TAURI_INTERNALS__) return;

  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args || {});
  const listen = (event, cb) => {
    if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
      return window.__TAURI__.event.listen(event, (ev) => cb(ev.payload));
    }
    return Promise.resolve(() => {});
  };

  window.clipboardManager = {
    getData: () => invoke('data_get'),
    copyEntry: (id) => invoke('history_copy', { id }),
    copyAndPasteEntry: (id) => invoke('history_copy_and_paste', { id }),
    addLibraryText: (data) => invoke('library_add_text', data || {}),
    addLibraryImageFile: (data) => invoke('library_add_image_file', data || {}),
    addLibraryImageFromClipboard: (data) => invoke('library_add_image_from_clipboard', data || {}),
    addLibraryImageData: (data) => invoke('library_add_image_data', data || {}),
    updateLibrary: (data) => invoke('library_update', data || {}),
    deleteLibrary: (id) => invoke('library_delete', { id }),
    pinLibrary: (id, pinned) => invoke('library_pin', { id, pinned }),
    reorderLibrary: (id, toIndex) => invoke('library_reorder', { id, toIndex }),
    copyLibrary: (id) => invoke('library_copy', { id }),
    pinEntry: (id, pinned) => invoke('history_pin', { id, pinned }),
    deleteEntry: (id) => invoke('history_delete', { id }),
    clearAll: (deletePinned) => invoke('history_clear', { deletePinned: !!deletePinned }),
    addHistoryText: (data) => invoke('history_add_text', data || {}),
    addHistoryImageFile: () => invoke('history_add_image_file'),
    addHistoryImageData: (data) => invoke('history_add_image_data', data || {}),
    readClipboardImagePreview: () => invoke('clipboard_read_image_preview'),
    setPrefs: (patch) => invoke('prefs_set', { patch: patch || {} }),
    setHotkey: (accel) => invoke('hotkey_set', { accel }),
    restoreSystemHistory: () => invoke('system_history_restore'),
    getSystemHistoryStatus: () => invoke('system_history_status'),
    getImageData: (imageFile, thumb) => invoke('image_data', { imageFile, thumb: !!thumb }),
    hideWindow: () => invoke('win_hide'),
    minimizeWindow: () => invoke('win_minimize'),
    getVersion: () => invoke('app_version'),
    getAutoStart: () => invoke('autostart_get'),
    setAutoStart: (enable) => invoke('autostart_set', { enable: Boolean(enable) }),
    checkUpdate: () => invoke('update_check'),
    installUpdate: (downloadUrl) => invoke('update_install', { downloadUrl }),
    onUpdateProgress: (cb) => listen('update:progress', cb),
    onHistoryUpdated: (cb) => listen('history:updated', cb),
    onLibraryUpdated: (cb) => listen('library:updated', cb),
    onHotkeyChanged: (cb) => listen('hotkey:changed', cb),
  };

  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.getElementById('winTitlebar');
    if (bar) {
      bar.hidden = false;
      bar.addEventListener('mousedown', (e) => {
        if (e.button === 0 && e.detail === 1 && !e.target.closest('button, a, input, select')) {
          invoke('win_start_dragging').catch(() => {});
        }
      });
      bar.addEventListener('dblclick', (e) => {
        if (!e.target.closest('button, a, input, select')) {
          invoke('win_toggle_maximize').catch(() => {});
        }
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
