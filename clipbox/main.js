// main.js
// Electron 主进程：窗口 + 托盘 + 剪贴板监听 + 快捷键。
// 数据存在 userData/data.json（见 store.js），图片存在同目录 images/，
// 只存本机，不上传到任何地方。
'use strict';

const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, clipboard, globalShortcut, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const nodeCrypto = require('crypto');
const { execFile } = require('child_process');
const { DataStore } = require('./store');
const { newEntry, addEntry, enforceCap, droppedImageFiles, clearEntries, shouldSkipImage } = require('./history');
const { newLibraryEntry, searchLibrary, updateLibraryEntry, moveLibraryEntry } = require('./library');
const { PREFERRED_ACCEL, FALLBACK_ACCEL, WINV_DISABLE_CONFIRM, displayName, resolveHotkey } = require('./hotkey');

const POLL_MS = 500;

let mainWindow = null;
let store = null;
let tray = null;
let quitting = false;   // only true when quitting for real (tray menu 退出 / app.quit)
let entries = [];       // 内存里的历史（最新在前），每次改动都写盘
let library = [];       // 内存里的粘贴框内容库（手动添加，单独存 library.json，不受上限影响）
let lastHash = null;    // 上一次剪贴板内容的 hash，相同内容不重复收录
let copyBackHash = null; // 点条目“复制回剪贴板”时设的 hash，下一轮轮询跳过、不重复收录
let hotkeyState = { ok: false, requested: PREFERRED_ACCEL, active: null, fallbackUsed: false, message: '' };
const thumbCache = new Map(); // imageFile -> dataURL（缩略图内存缓存）

function sha1(buf) {
  return nodeCrypto.createHash('sha1').update(buf).digest('hex');
}

function showWindow() {
  if (!mainWindow) { createWindow(); return; }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (!mainWindow) { createWindow(); return; }
  if (mainWindow.isVisible() && !mainWindow.isMinimized()) mainWindow.hide();
  else showWindow();
}

function updateTrayTooltip() {
  if (!tray) return;
  const hot = hotkeyState.active ? displayName(hotkeyState.active) : '托盘图标';
  tray.setToolTip('剪贴板管理器（' + hot + ' 呼出）');
}

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(path.join(__dirname, 'build', 'icon.png'));
    updateTrayTooltip();
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '打开 / 显示', click: showWindow },
      { type: 'separator' },
      { label: '退出', click: () => { requestQuit(); } },
    ]));
    tray.on('click', showWindow);
    tray.on('double-click', showWindow);
    console.log('tray created');
  } catch (e) {
    tray = null;
    console.error('tray failed:', e.message);
  }
}

Menu.setApplicationMenu(null);

function createWindow() {
  const win = new BrowserWindow({
    width: 1000, height: 700, minWidth: 720, minHeight: 480,
    title: 'ClipboardManager - 剪贴板管理器',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#eceee8', autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  win.setMenu(null);
  win.setMenuBarVisibility(false);
  mainWindow = win;
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // 测试钩子（只在设置 CLIPBOARD_SHOT 时生效）：窗口加载完后截一张图
  // 保存到指定路径然后退出，用于在无真人操作的情况下验证界面能正常渲染。
  // 正常使用时不设置这个环境变量，完全不受影响。
  if (process.env.CLIPBOARD_SHOT) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (process.env.CLIPBOARD_PROBE) {
            const probeResult = await win.webContents.executeJavaScript(process.env.CLIPBOARD_PROBE);
            console.log('PROBE_RESULT=' + JSON.stringify(probeResult));
            await new Promise((r) => setTimeout(r, 800));
          }
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.CLIPBOARD_SHOT, img.toPNG());
          console.log('UI screenshot saved:', process.env.CLIPBOARD_SHOT);
        } catch (e) { console.error('screenshot failed:', e); }
        app.quit();
      }, 2500);
    });
  }
  // 点右上角 X 不退出：静默缩到托盘里，不弹任何提醒，
  // 剪贴板继续在后台监听；只有托盘菜单“退出”才真正退出
  win.on('close', (e) => {
    if (!quitting) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { mainWindow = null; });
}

/* ---------- 快捷键 ---------- */
// 注册呼出快捷键：先试用户要的，失败自动降级 Ctrl+Shift+V（见 hotkey.js），
// 结果存在 hotkeyState 里，设置界面原样显示，绝不静默失败。
function applyHotkey(requested) {
  try { globalShortcut.unregisterAll(); } catch (_) { /* ignore */ }
  hotkeyState = resolveHotkey(requested, (accel) => {
    try { return globalShortcut.register(accel, toggleWindow); }
    catch (_) { return false; }
  });
  updateTrayTooltip();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hotkey:changed', hotkeyState);
  }
  console.log('hotkey:', JSON.stringify(hotkeyState));
  return hotkeyState;
}

/* ---------- Windows 系统剪贴板历史（只在用户选 Win+V 并确认后才动） ---------- */
// 注册表 HKCU\Software\Microsoft\Clipboard\EnableClipboardHistory：
// 0 = 关掉系统剪贴板历史，1 = 打开。只改当前用户，不动别的设置。
function setClipboardHistoryEnabled(enabled) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve({ ok: false, error: '仅支持 Windows' });
    }
    execFile('reg', [
      'add', 'HKCU\\Software\\Microsoft\\Clipboard',
      '/v', 'EnableClipboardHistory', '/t', 'REG_DWORD',
      '/d', enabled ? '1' : '0', '/f',
    ], (err) => {
      if (err) resolve({ ok: false, error: err.message || String(err) });
      else resolve({ ok: true });
    });
  });
}

// 退出前：如果本应用之前帮用户关掉了 Windows 剪贴板历史，问一次要不要恢复。
// “恢复并退出”就写回注册表再退；“直接退出”保持关掉（以后能在设置里恢复）。
async function requestQuit() {
  const prefs = store ? store.loadPrefs() : {};
  if (process.platform === 'win32' && prefs.systemHistoryDisabledByApp) {
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['恢复并退出', '直接退出', '取消'],
      defaultId: 0, cancelId: 2,
      title: '退出剪贴板管理器',
      message: '本应用之前帮你关闭了 Windows 自带的“剪贴板历史记录”。退出时要把它恢复打开吗？',
      detail: '选“直接退出”会保持关掉，以后可以在设置里点“恢复 Windows 剪贴板历史”重新打开。',
    });
    if (response === 2) return; // 取消：不退出
    if (response === 0) {
      await setClipboardHistoryEnabled(true);
      store.savePrefs({ systemHistoryDisabledByApp: false });
    }
  }
  quitting = true;
  app.quit();
}

/* ---------- 历史存取 ---------- */
function saveEntries() {
  if (store) store.saveData({ entries });
}

function pushHistory() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('history:updated', entries);
  }
}

/* ---------- 粘贴框内容库 ---------- */
function saveLibrary() {
  if (store) store.saveLibrary(library);
}

function pushLibrary() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('library:updated', library);
  }
}

// 上限变化 / 删除后：淘汰掉的图片文件要删掉，免得 images/ 越积越大。
function pruneDroppedImages(before, after) {
  if (store) store.deleteImages(droppedImageFiles(before, after));
}

/* ---------- 剪贴板监听 ---------- */
// 每 500ms 读一次系统剪贴板：文本优先，文本为空再看图片。
// 只收录和上一次不同的内容；图片超过 ~4MB 不收录。
function pollClipboard() {
  let text = '';
  try { text = clipboard.readText() || ''; } catch (_) { text = ''; }
  if (text && text.trim() !== '') {
    const hash = sha1(Buffer.from('text:' + text, 'utf8'));
    if (hash === lastHash || hash === copyBackHash) { lastHash = hash; copyBackHash = null; return; }
    lastHash = hash;
    const before = entries;
    const res = addEntry(entries, newEntry({ type: 'text', text }), store.loadPrefs().maxEntries, hash);
    if (!res.added) return;
    entries = res.entries;
    pruneDroppedImages(before, entries);
    saveEntries();
    pushHistory();
    return;
  }
  let img = null;
  try { img = clipboard.readImage(); } catch (_) { img = null; }
  if (!img || img.isEmpty()) return;
  let buf = null;
  try { buf = img.toPNG(); } catch (_) { buf = null; }
  if (!buf || buf.length === 0) return;
  const hash = sha1(Buffer.concat([Buffer.from('image:'), buf]));
  if (hash === lastHash || hash === copyBackHash) { lastHash = hash; copyBackHash = null; return; }
  lastHash = hash;
  if (shouldSkipImage(buf.length)) {
    console.log('image skipped: too large (' + (buf.length / 1024 / 1024).toFixed(1) + 'MB > 4MB)');
    return;
  }
  const entry = newEntry({ type: 'image', width: img.getSize().width, height: img.getSize().height, bytes: buf.length });
  try {
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (e) {
    console.error('save image failed:', e.message);
    return;
  }
  const before = entries;
  const res = addEntry(entries, entry, store.loadPrefs().maxEntries, hash);
  if (!res.added) { store.deleteImage(entry.imageFile); return; }
  entries = res.entries;
  pruneDroppedImages(before, entries);
  saveEntries();
  pushHistory();
}

// 启动时先记下当前剪贴板内容的 hash，免得一打开就把已有的内容又收录一条。
function initLastHash() {
  try {
    const t = clipboard.readText() || '';
    if (t && t.trim() !== '') { lastHash = sha1(Buffer.from('text:' + t, 'utf8')); return; }
    const img = clipboard.readImage();
    if (img && !img.isEmpty()) {
      const buf = img.toPNG();
      if (buf && buf.length) lastHash = sha1(Buffer.concat([Buffer.from('image:'), buf]));
    }
  } catch (_) { /* 读不到就不管 */ }
}

/* ---------- IPC ---------- */
/* ---------- 复制 ---------- */
// 把一条历史写回系统剪贴板，并记下 hash，免得下一轮轮询又把它当新内容收录。
function writeEntryToClipboard(entry) {
  try {
    if (entry.type === 'image' && entry.imageFile) {
      const buf = store.readImage(entry.imageFile);
      if (!buf) return { ok: false, error: 'image-missing' };
      clipboard.writeImage(nativeImage.createFromBuffer(buf));
      copyBackHash = sha1(Buffer.concat([Buffer.from('image:'), buf]));
    } else {
      clipboard.writeText(entry.text || '');
      copyBackHash = sha1(Buffer.from('text:' + (entry.text || ''), 'utf8'));
    }
    lastHash = copyBackHash;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

ipcMain.handle('data:get', async () => ({
  entries,
  library,
  prefs: store.loadPrefs(),
  hotkeyState,
  userDataDir: store.dir,
}));

ipcMain.handle('history:copy', async (_e, id) => {
  const entry = entries.find((x) => x.id === id);
  if (!entry) return { ok: false, error: 'not-found' };
  return writeEntryToClipboard(entry);
});

ipcMain.handle('history:pin', async (_e, id, pinned) => {
  const entry = entries.find((x) => x.id === id);
  if (!entry) return { ok: false };
  entry.pinned = !!pinned;
  saveEntries();
  pushHistory();
  return { ok: true };
});

ipcMain.handle('history:delete', async (_e, id) => {
  const idx = entries.findIndex((x) => x.id === id);
  if (idx === -1) return { ok: false };
  const [removed] = entries.splice(idx, 1);
  if (removed && removed.imageFile) store.deleteImage(removed.imageFile);
  saveEntries();
  pushHistory();
  return { ok: true };
});

ipcMain.handle('history:clear', async (_e, deletePinned) => {
  const res = clearEntries(entries, !!deletePinned);
  entries = res.entries;
  store.deleteImages(res.removedImageFiles);
  saveEntries();
  pushHistory();
  return { ok: true, kept: entries.length };
});

ipcMain.handle('history:addText', async (_e, { text }) => {
  const t = String(text == null ? '' : text);
  if (t.trim() === '') return { ok: false, error: 'empty' };
  const entry = newEntry({ type: 'text', text: t });
  entry.pinned = true;
  const before = entries;
  const res = addEntry(entries, entry, store.loadPrefs().maxEntries);
  entries = res.entries;
  pruneDroppedImages(before, entries);
  saveEntries();
  pushHistory();
  return { ok: true, id: entry.id };
});

ipcMain.handle('history:addImageFile', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: '选择一张图片加到剪贴板历史',
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }],
  });
  if (canceled || !filePaths || !filePaths.length) return { ok: false, cancelled: true };
  let buf = null;
  try { buf = fs.readFileSync(filePaths[0]); } catch (err) { return { ok: false, error: err.message }; }
  if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
  const entry = newEntry({ type: 'image', bytes: buf.length });
  entry.pinned = true;
  try {
    const img = nativeImage.createFromBuffer(buf);
    entry.width = img.getSize().width;
    entry.height = img.getSize().height;
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const before = entries;
  const res = addEntry(entries, entry, store.loadPrefs().maxEntries);
  entries = res.entries;
  pruneDroppedImages(before, entries);
  saveEntries();
  pushHistory();
  return { ok: true, id: entry.id };
});

ipcMain.handle('clipboard:readImagePreview', async () => {
  try {
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) return { ok: false };
    const buf = img.toPNG();
    if (!buf || !buf.length) return { ok: false };
    if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
    const s = img.getSize();
    return {
      ok: true,
      dataUrl: 'data:image/png;base64,' + buf.toString('base64'),
      bytes: buf.length,
      width: s.width,
      height: s.height,
    };
  } catch (_) {
    return { ok: false };
  }
});

ipcMain.handle('history:addImageData', async (_e, { dataUrl }) => {
  const b64 = String(dataUrl || '').split(',').pop() || '';
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length) return { ok: false, error: 'invalid-image' };
  if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
  const entry = newEntry({ type: 'image', bytes: buf.length });
  entry.pinned = true;
  try {
    const img = nativeImage.createFromBuffer(buf);
    entry.width = img.getSize().width;
    entry.height = img.getSize().height;
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const before = entries;
  const res = addEntry(entries, entry, store.loadPrefs().maxEntries);
  entries = res.entries;
  pruneDroppedImages(before, entries);
  saveEntries();
  pushHistory();
  return { ok: true, id: entry.id };
});

/* ---------- 粘贴框内容库（手动添加，跟自动历史分开存，不受上限影响） ---------- */
ipcMain.handle('library:addText', async (_e, { name, note, text }) => {
  const t = String(text == null ? '' : text);
  if (t.trim() === '') return { ok: false, error: 'empty' };
  const entry = newLibraryEntry({ type: 'text', text: t, name, note });
  library.unshift(entry);
  saveLibrary();
  pushLibrary();
  return { ok: true, id: entry.id };
});

// 从文件选一张图片加进内容库（>4MB 不收）。
ipcMain.handle('library:addImageFile', async (_e, { name, note }) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: '选择一张图片加到粘贴框',
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }],
  });
  if (canceled || !filePaths || !filePaths.length) return { ok: false, cancelled: true };
  let buf = null;
  try { buf = fs.readFileSync(filePaths[0]); } catch (err) { return { ok: false, error: err.message }; }
  if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
  const entry = newLibraryEntry({ type: 'image', name, note, bytes: buf.length });
  try {
    const img = nativeImage.createFromBuffer(buf);
    entry.width = img.getSize().width;
    entry.height = img.getSize().height;
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  library.unshift(entry);
  saveLibrary();
  pushLibrary();
  return { ok: true, id: entry.id };
});

// 把当前剪贴板里的图片加进内容库（剪贴板里没有图片时如实返回）。
ipcMain.handle('library:addImageFromClipboard', async (_e, { name, note }) => {
  let img = null;
  try { img = clipboard.readImage(); } catch (_) { img = null; }
  if (!img || img.isEmpty()) return { ok: false, error: 'clipboard-empty' };
  let buf = null;
  try { buf = img.toPNG(); } catch (_) { buf = null; }
  if (!buf || buf.length === 0) return { ok: false, error: 'clipboard-empty' };
  if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
  const entry = newLibraryEntry({
    type: 'image', name, note,
    width: img.getSize().width, height: img.getSize().height, bytes: buf.length,
  });
  try {
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  library.unshift(entry);
  saveLibrary();
  pushLibrary();
  return { ok: true, id: entry.id };
});

ipcMain.handle('library:addImageData', async (_e, { name, note, dataUrl }) => {
  const b64 = String(dataUrl || '').split(',').pop() || '';
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length) return { ok: false, error: 'invalid-image' };
  if (shouldSkipImage(buf.length)) return { ok: false, error: 'too-large' };
  const entry = newLibraryEntry({ type: 'image', name, note, bytes: buf.length });
  try {
    const img = nativeImage.createFromBuffer(buf);
    entry.width = img.getSize().width;
    entry.height = img.getSize().height;
    entry.imageFile = store.saveImage(entry.id, buf);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  library.unshift(entry);
  saveLibrary();
  pushLibrary();
  return { ok: true, id: entry.id };
});

ipcMain.handle('library:update', async (_e, { id, name, note, text }) => {
  const next = updateLibraryEntry(library, id, { name, note, text });
  if (next === library) return { ok: false, error: 'not-found' };
  library = next;
  saveLibrary();
  pushLibrary();
  return { ok: true };
});

ipcMain.handle('library:delete', async (_e, id) => {
  const idx = library.findIndex((x) => x.id === id);
  if (idx === -1) return { ok: false };
  const [removed] = library.splice(idx, 1);
  if (removed && removed.imageFile) store.deleteImage(removed.imageFile);
  saveLibrary();
  pushLibrary();
  return { ok: true };
});

ipcMain.handle('library:pin', async (_e, id, pinned) => {
  const entry = library.find((x) => x.id === id);
  if (!entry) return { ok: false };
  entry.pinned = !!pinned;
  saveLibrary();
  pushLibrary();
  return { ok: true };
});

// 拖拽排序：把一条移到 toIndex 位置，顺序持久保存。
ipcMain.handle('library:reorder', async (_e, { id, toIndex }) => {
  const next = moveLibraryEntry(library, id, toIndex);
  library = next;
  saveLibrary();
  pushLibrary();
  return { ok: true };
});

// 点一条就是复制回剪贴板（不自动粘贴，用户自己按 Ctrl+V）。
ipcMain.handle('library:copy', async (_e, id) => {
  const entry = library.find((x) => x.id === id);
  if (!entry) return { ok: false, error: 'not-found' };
  return writeEntryToClipboard(entry);
});

ipcMain.handle('prefs:set', async (_e, patch) => {
  const prefs = store.savePrefs(patch || {});
  if (patch && patch.maxEntries) {
    const before = entries;
    entries = enforceCap(entries, prefs.maxEntries);
    pruneDroppedImages(before, entries);
    saveEntries();
    pushHistory();
  }
  return prefs;
});

// 设置呼出快捷键：选 Win+V 时，先问用户是否关闭 Windows 系统剪贴板历史，
// 确认后写注册表关掉，再重新注册；注册不上自动降级并把原因返回给设置界面。
ipcMain.handle('hotkey:set', async (_e, accel) => {
  const prefs = store.loadPrefs();
  if (accel === PREFERRED_ACCEL && process.platform === 'win32' && !prefs.systemHistoryDisabledByApp) {
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['关闭并使用 Win+V', '取消'],
      defaultId: 0, cancelId: 1,
      title: '呼出快捷键',
      message: WINV_DISABLE_CONFIRM,
    });
    if (response !== 0) return { ok: false, cancelled: true, state: hotkeyState };
    const r = await setClipboardHistoryEnabled(false);
    if (!r.ok) {
      return { ok: false, state: hotkeyState, message: '关闭 Windows 剪贴板历史失败：' + r.error + '。已保持原来的快捷键。' };
    }
    store.savePrefs({ systemHistoryDisabledByApp: true });
  }
  const state = applyHotkey(accel);
  store.savePrefs({ hotkey: accel });
  return { ok: state.ok, state };
});

// 恢复 Windows 系统剪贴板历史（把注册表写回 1）。
ipcMain.handle('system-history:restore', async () => {
  const r = await setClipboardHistoryEnabled(true);
  if (r.ok) store.savePrefs({ systemHistoryDisabledByApp: false });
  return r;
});

ipcMain.handle('system-history:status', async () => ({
  supported: process.platform === 'win32',
  disabledByApp: !!store.loadPrefs().systemHistoryDisabledByApp,
}));

// 图片数据：列表缩略图（thumb=true 时缩到 320px 宽），点开复制时不用这个接口。
ipcMain.handle('image:data', async (_e, imageFile, thumb) => {
  if (!imageFile) return { ok: false };
  const cacheKey = imageFile + (thumb ? ':thumb' : '');
  if (thumbCache.has(cacheKey)) return { ok: true, dataUrl: thumbCache.get(cacheKey) };
  const buf = store.readImage(imageFile);
  if (!buf) return { ok: false };
  let ni = nativeImage.createFromBuffer(buf);
  if (thumb && ni.getSize().width > 320) {
    const s = ni.getSize();
    ni = ni.resize({ width: 320, height: Math.round((320 * s.height) / s.width) });
  }
  const dataUrl = ni.toDataURL();
  if (thumb) thumbCache.set(cacheKey, dataUrl);
  return { ok: true, dataUrl };
});

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  store = new DataStore(userDataDir);
  entries = store.loadData().entries;
  library = store.loadLibrary().library;
  const prefs = store.loadPrefs();
  createWindow();
  if (mainWindow) mainWindow.once('ready-to-show', () => setImmediate(createTray));
  setTimeout(() => { if (!tray) createTray(); }, 5000);
  applyHotkey(prefs.hotkey || PREFERRED_ACCEL);
  initLastHash();
  setInterval(pollClipboard, POLL_MS);
});

app.on('before-quit', () => {
  quitting = true;
  try { globalShortcut.unregisterAll(); } catch (_) { /* ignore */ }
  if (tray) { try { tray.destroy(); } catch (e) {} tray = null; }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
