// preload.js
// 渲染进程与主进程之间的安全桥：只暴露白名单里的 clipboardManager API，
// 渲染进程拿不到 Node，也打不开任意系统能力。
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clipboardManager', {
  getData: () => ipcRenderer.invoke('data:get'),
  copyEntry: (id) => ipcRenderer.invoke('history:copy', id),
  addLibraryText: (data) => ipcRenderer.invoke('library:addText', data),
  addLibraryImageFile: (data) => ipcRenderer.invoke('library:addImageFile', data),
  addLibraryImageFromClipboard: (data) => ipcRenderer.invoke('library:addImageFromClipboard', data),
  addLibraryImageData: (data) => ipcRenderer.invoke('library:addImageData', data),
  updateLibrary: (data) => ipcRenderer.invoke('library:update', data),
  deleteLibrary: (id) => ipcRenderer.invoke('library:delete', id),
  pinLibrary: (id, pinned) => ipcRenderer.invoke('library:pin', id, pinned),
  reorderLibrary: (id, toIndex) => ipcRenderer.invoke('library:reorder', { id, toIndex }),
  copyLibrary: (id) => ipcRenderer.invoke('library:copy', id),
  pinEntry: (id, pinned) => ipcRenderer.invoke('history:pin', id, pinned),
  deleteEntry: (id) => ipcRenderer.invoke('history:delete', id),
  clearAll: (deletePinned) => ipcRenderer.invoke('history:clear', deletePinned),
  addHistoryText: (data) => ipcRenderer.invoke('history:addText', data),
  addHistoryImageFile: () => ipcRenderer.invoke('history:addImageFile'),
  addHistoryImageData: (data) => ipcRenderer.invoke('history:addImageData', data),
  readClipboardImagePreview: () => ipcRenderer.invoke('clipboard:readImagePreview'),
  setPrefs: (patch) => ipcRenderer.invoke('prefs:set', patch),
  setHotkey: (accel) => ipcRenderer.invoke('hotkey:set', accel),
  restoreSystemHistory: () => ipcRenderer.invoke('system-history:restore'),
  getSystemHistoryStatus: () => ipcRenderer.invoke('system-history:status'),
  getImageData: (imageFile, thumb) => ipcRenderer.invoke('image:data', imageFile, thumb),
  onHistoryUpdated: (cb) => ipcRenderer.on('history:updated', (_e, entries) => cb(entries)),
  onLibraryUpdated: (cb) => ipcRenderer.on('library:updated', (_e, library) => cb(library)),
  onHotkeyChanged: (cb) => ipcRenderer.on('hotkey:changed', (_e, state) => cb(state)),
});
