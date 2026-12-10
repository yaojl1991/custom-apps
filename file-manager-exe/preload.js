// preload.js
// 渲染进程与主进程之间的安全桥：只暴露白名单里的 fileManager API，
// 渲染进程拿不到 Node，也打不开任意系统能力。
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fileManager', {
  getData: () => ipcRenderer.invoke('data:get'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  getPrefs: () => ipcRenderer.invoke('prefs:get'),
  setPrefs: (patch) => ipcRenderer.invoke('prefs:set', patch),
  exportTxt: (filename, content) => ipcRenderer.invoke('file:export-txt', { filename, content }),
  exportBackup: (data) => ipcRenderer.invoke('file:export-backup', data),
  decryptText: (text) => ipcRenderer.invoke('file:decrypt-text', text),
  getCryptoStatus: () => ipcRenderer.invoke('crypto:status'),
});
