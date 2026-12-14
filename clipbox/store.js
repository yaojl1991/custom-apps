// store.js
// 剪贴板管理器的本地存取：历史存在 Electron userData 目录下
// （Windows 上一般是 %APPDATA%/ClipboardManager/data.json），
// 图片存在同目录的 images/ 文件夹里，不上传到任何地方。
// 偏好（深浅模式、历史上限、快捷键等）存在同目录的 prefs.json。
// 文本就是明文存（剪贴板内容本身就是用户刚复制的东西）；
// 不要把 data.json 发给别人，里面可能有刚复制过的密码、账号。
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_PREFS = {
  theme: 'light',            // light | dark
  maxEntries: 500,           // 100 / 300 / 500 / 1000
  hotkey: 'Super+V',         // 用户选的呼出快捷键（Win+V）；实际生效的看 hotkeyState
  systemHistoryDisabledByApp: false, // 是否由本应用关掉了 Windows 剪贴板历史
};

function isValidData(raw) {
  return raw && Array.isArray(raw.entries);
}

class DataStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'data.json');
    this.libraryFile = path.join(dir, 'library.json');
    this.prefsFile = path.join(dir, 'prefs.json');
    this.imagesDir = path.join(dir, 'images');
    fs.mkdirSync(this.imagesDir, { recursive: true });
  }

  loadPrefs() {
    try {
      const r = JSON.parse(fs.readFileSync(this.prefsFile, 'utf8'));
      return { ...DEFAULT_PREFS, ...(r && typeof r === 'object' ? r : {}) };
    } catch (_) { return { ...DEFAULT_PREFS }; }
  }

  savePrefs(patch) {
    const merged = { ...this.loadPrefs(), ...(patch || {}) };
    fs.writeFileSync(this.prefsFile, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  }

  // 读历史：文件不存在或损坏时返回空历史（不造示例数据——
// 剪贴板历史是用户真实复制记录，示例数据会污染它）。
  loadData() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (isValidData(raw)) return { entries: raw.entries };
    } catch (_) { /* 不存在/损坏：空历史 */ }
    return { entries: [] };
  }

  // 写历史：先写临时文件再改名，避免中途断电/崩溃写坏原文件。
  // hash 字段只用于内存去重，不落盘（免得文件越长越大）。
  saveData(data) {
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const clean = entries.map((e) => {
      const c = { ...e };
      delete c.hash;
      return c;
    });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ entries: clean }, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
    return { entries: clean };
  }

  // 粘贴框内容库：单独存 library.json，跟自动历史分开；
  // 不受历史上限影响、不被自动淘汰。文件不存在或损坏时返回空库。
  loadLibrary() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.libraryFile, 'utf8'));
      if (raw && Array.isArray(raw.library)) return { library: raw.library };
    } catch (_) { /* 不存在/损坏：空库 */ }
    return { library: [] };
  }

  saveLibrary(library) {
    const list = Array.isArray(library) ? library : [];
    const tmp = this.libraryFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ library: list }, null, 2), 'utf8');
    fs.renameSync(tmp, this.libraryFile);
    return { library: list };
  }

  // 图片存盘：文件名用记录 id + .png，返回文件名。
  saveImage(id, buffer) {
    const name = id + '.png';
    fs.writeFileSync(path.join(this.imagesDir, name), buffer);
    return name;
  }

  readImage(name) {
    try {
      return fs.readFileSync(path.join(this.imagesDir, name));
    } catch (_) { return null; }
  }

  deleteImage(name) {
    try { fs.unlinkSync(path.join(this.imagesDir, name)); } catch (_) { /* 已删/不存在 */ }
  }

  deleteImages(names) {
    for (const n of names || []) this.deleteImage(n);
  }
}

module.exports = { DataStore, DEFAULT_PREFS };
