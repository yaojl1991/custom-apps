// main.js
// Electron 主进程：窗口 + 本地数据存取。
// 数据存在 userData/data.json（见 store.js），界面每次改动后
// （新建/保存/删除/拖拽/目录改动）都会通过 data:save 写盘，
// 重启后自动恢复目录、文件、顺序和内容。
'use strict';

// 启动耗时诊断（默认关闭）：设 FILEMANAGER_STARTUP_LOG=1 时，
// 主进程在关键节点打印 [startup] <距 main.js 加载的毫秒数> <事件>，
// 用于量启动时间、定位瓶颈。正常使用不打印、不影响性能。
const START_T0 = Date.now();
function startupLog(ev) {
  if (process.env.FILEMANAGER_STARTUP_LOG) {
    console.log('[startup] ' + (Date.now() - START_T0) + 'ms ' + ev);
  }
}

const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const nodeCrypto = require('crypto');
const { DataStore, ENVELOPE_DPAPI, ENVELOPE_AES } = require('./store');
startupLog('main-loaded');

let mainWindow = null;
let store = null;
let cryptoProvider = null;
let tray = null;
let quitting = false;   // only true when quitting for real (tray menu 退出 / app.quit)

// 启动顺序：窗口先建、数据后备。createWindow() 之后才初始化加密存储，
// 渲染进程要数据时（约晚几百毫秒）存储早已就绪；万一抢跑，IPC 会等
// storeReady 再读，绝不会读到未初始化的 store。
let storeReadyResolve = null;
const storeReady = new Promise((r) => { storeReadyResolve = r; });

/* ---------- 加密存储 ---------- */
// 优先用系统加密：Windows 上是 DPAPI（跟当前 Windows 用户账号绑定），
// 打开应用自动解密，不用再输密码；换电脑/换账号打不开是正常的。
// 系统加密不可用时（如没有密钥服务的 Linux）：降级用 AES-256-GCM，
// 密钥是存在 userData/key.bin 的随机本地密钥（弱于 DPAPI，但落盘仍是
// 密文，绝不静默存明文）。降级时界面会提示一次。
// 导出的 txt / 全部备份也用同一套加密：文件本身就是密文，
// 记事本打开看不到内容，只有用文件管理器导入才能解密显示。
function loadOrCreateLocalKey(dir) {
  const keyFile = path.join(dir, 'key.bin');
  try {
    const k = fs.readFileSync(keyFile);
    if (k.length === 32) return k;
  } catch (_) { /* 没有就新建 */ }
  const k = nodeCrypto.randomBytes(32);
  fs.writeFileSync(keyFile, k, { mode: 0o600 });
  return k;
}
function aesEncrypt(key, plain) {
  const iv = nodeCrypto.randomBytes(12);
  const c = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ENVELOPE_AES + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function aesDecrypt(key, cipher) {
  try {
    const buf = Buffer.from(cipher.slice(ENVELOPE_AES.length), 'base64');
    if (buf.length < 28) throw new Error('decrypt-failed');
    const iv = buf.slice(0, 12);
    const tag = buf.slice(12, 28);
    const data = buf.slice(28);
    const d = nodeCrypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    const out = Buffer.concat([d.update(data), d.final()]).toString('utf8');
    if (!out) throw new Error('decrypt-failed');
    return out;
  } catch (_) {
    throw new Error('decrypt-failed');
  }
}
function buildCryptoProvider(dir) {
  const dpapi = safeStorage.isEncryptionAvailable();
  let localKey = null;
  const getLocalKey = () => { // 懒加载：只有真要用到本地密钥时才读/建 key.bin
    if (!localKey) localKey = loadOrCreateLocalKey(dir);
    return localKey;
  };
  return {
    mode: dpapi ? 'dpapi' : 'local-key',
    available: true,
    backendOf(cipher) {
      if (typeof cipher !== 'string') return null;
      if (cipher.startsWith(ENVELOPE_DPAPI)) return 'dpapi';
      if (cipher.startsWith(ENVELOPE_AES)) return 'local-key';
      return null;
    },
    encrypt(plain) {
      if (dpapi) return ENVELOPE_DPAPI + safeStorage.encryptString(String(plain)).toString('base64');
      return aesEncrypt(getLocalKey(), plain);
    },
    decrypt(cipher) {
      if (typeof cipher !== 'string') throw new Error('decrypt-failed');
      if (cipher.startsWith(ENVELOPE_DPAPI)) {
        if (!dpapi) throw new Error('encryption-unavailable');
        const out = safeStorage.decryptString(Buffer.from(cipher.slice(ENVELOPE_DPAPI.length), 'base64'));
        if (!out) throw new Error('decrypt-failed');
        return out;
      }
      if (cipher.startsWith(ENVELOPE_AES)) return aesDecrypt(getLocalKey(), cipher);
      return cipher; // 不是密文：旧版明文文件/明文导入，直接返回原文
    },
  };
}

function showWindow(){
  if(!mainWindow){ createWindow(); return; }
  if(mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray(){
  if (tray) return; // 托盘只建一次（ready-to-show 和兜底定时器都可能触发）
  try{
    tray = new Tray(path.join(__dirname, 'build', 'icon.png'));
    tray.setToolTip('文件管理器');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '打开 / 显示', click: showWindow },
      { type: 'separator' },
      { label: '退出', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', showWindow);
    tray.on('double-click', showWindow);
    startupLog('tray-created');
    console.log('tray created');
  }catch(e){
    // 没有系统托盘的环境（如某些 Linux）也不影响主界面使用
    tray = null;
    console.error('tray failed:', e.message);
  }
}

// 去掉默认菜单栏：按 Alt 也不出现 File / Edit / View / Window / Help，
// 窗口顶部直接就是文件管理器自己的界面。
Menu.setApplicationMenu(null);

function createWindow() {
  // 测试钩子：FILEMANAGER_WIN_SIZE="宽,高" 只用于验证自适应布局，正常使用不受影响
  const _ws = (process.env.FILEMANAGER_WIN_SIZE || '').split(',').map(Number);
  const win = new BrowserWindow({
    width: _ws[0] || 1280, height: _ws[1] || 860, minWidth: 760, minHeight: 560,
    title: 'FileManager - 文件管理器',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#eceee8', autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  win.setMenu(null);               // 窗口级菜单也去掉
  win.setMenuBarVisibility(false); // 按 Alt 也不弹菜单栏
  mainWindow = win;
  startupLog('window-created');
  win.once('ready-to-show', () => startupLog('ready-to-show'));
  win.webContents.once('did-finish-load', () => startupLog('did-finish-load'));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // 测试钩子（只在设置 FILEMANAGER_SHOT 时生效）：窗口加载完后截一张图
  // 保存到指定路径然后退出，用于在无真人操作的情况下验证界面能正常渲染。
  // 正常使用时不设置这个环境变量，完全不受影响。
  if (process.env.FILEMANAGER_SHOT) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (process.env.FILEMANAGER_PROBE) {
            const probeResult = await win.webContents.executeJavaScript(process.env.FILEMANAGER_PROBE);
            console.log('PROBE_RESULT=' + JSON.stringify(probeResult));
            await new Promise((r) => setTimeout(r, 800));
          }
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.FILEMANAGER_SHOT, img.toPNG());
          console.log('UI screenshot saved:', process.env.FILEMANAGER_SHOT);
        } catch (e) { console.error('screenshot failed:', e); }
        app.quit();
      }, 2500);
    });
  }
  // 点右上角 X 不退出：静默缩到托盘里，不弹任何提醒，
  // 数据不受影响；只有托盘菜单“退出”才真正退出
  win.on('close', (e) => {
    if(!quitting){ e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { mainWindow = null; });
  // 测试钩子（只在设置 FILEMANAGER_TEST_TRAY 时生效）：模拟点 X，
  // 断言窗口是隐藏而不是销毁，然后才真正退出。
  if (process.env.FILEMANAGER_TEST_TRAY) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        win.close();
        setTimeout(() => {
          console.log('TRAY_TEST visible=' + win.isVisible() + ' destroyed=' + win.isDestroyed());
          quitting = true;
          app.quit();
        }, 800);
      }, 1500);
    });
  }
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

async function saveWithDialog(defaultPath, content) {
  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, { defaultPath });
  if (canceled || !filePath) return { saved: false };
  fs.writeFileSync(filePath, content, 'utf8');
  return { saved: true, path: filePath };
}

ipcMain.handle('prefs:get', async () => { await storeReady; return store.loadPrefs(); });
ipcMain.handle('prefs:set', async (_e, patch) => { await storeReady; return store.savePrefs(patch || {}); });
ipcMain.handle('crypto:status', async () => { await storeReady; return { mode: cryptoProvider ? cryptoProvider.mode : 'unknown' }; });
ipcMain.handle('data:get', async () => {
  await storeReady;
  startupLog('data-get');
  try {
    const data = store.loadData();
    startupLog('data-loaded');
    return { ...data, cryptoMode: cryptoProvider.mode };
  } catch (e) {
    // 解密失败：不回退、不覆盖原文件，把错误交给界面提示
    return { error: e && e.message === 'encryption-unavailable' ? 'encryption-unavailable' : 'decrypt-failed' };
  }
});
ipcMain.handle('data:save', async (_e, data) => {
  await storeReady;
  try {
    store.saveData(data || {});
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e && e.message === 'encryption-unavailable' ? 'encryption-unavailable' : 'save-failed' };
  }
});
// 解密导入的文件（导出的加密 txt / 加密备份）：是密文就解密，
// 旧版明文直接返回原文；解不开返回 ok:false，界面提示，不丢数据。
ipcMain.handle('file:decrypt-text', async (_e, text) => {
  await storeReady;
  try {
    const out = cryptoProvider.decrypt(String(text == null ? '' : text));
    return { ok: true, text: out };
  } catch (err) {
    return { ok: false, error: 'decrypt-failed' };
  }
});
// 导出的文件本身就是密文：记事本打开看不到内容，
// 只有用文件管理器导入才能解密显示。
ipcMain.handle('file:export-txt', async (_e, { filename, content }) => {
  await storeReady;
  let cipher;
  try {
    cipher = cryptoProvider.encrypt(String(content == null ? '' : content));
  } catch (err) {
    return { saved: false, error: 'encryption-unavailable' };
  }
  return saveWithDialog(filename || '文件.txt', cipher);
});
ipcMain.handle('file:export-backup', async (_e, data) => {
  await storeReady;
  let cipher;
  try {
    cipher = cryptoProvider.encrypt(JSON.stringify(data || {}, null, 2));
  } catch (err) {
    return { saved: false, error: 'encryption-unavailable' };
  }
  return saveWithDialog('文件管理器备份.json', cipher);
});

app.whenReady().then(() => {
  startupLog('app-ready');
  // 窗口先建、后备数据：窗口立即出现，加密存储随后初始化
  // （初始化实测约 1ms，但顺序上窗口优先）；渲染进程要数据时
  // IPC 会等 storeReady，见上面各 handler。
  createWindow();
  const userDataDir = app.getPath('userData');
  cryptoProvider = buildCryptoProvider(userDataDir);
  store = new DataStore(userDataDir, cryptoProvider);
  storeReadyResolve();
  startupLog('store-ready');
  // 托盘不是首屏必需：等窗口第一次绘完再建，免得占主线程拖首绘；
  // 万一 ready-to-show 一直不触发，5 秒兜底也会建（点 X 缩托盘依赖它）。
  if (mainWindow) mainWindow.once('ready-to-show', () => setImmediate(createTray));
  setTimeout(() => { if (!tray) createTray(); }, 5000);
});

app.on('before-quit', () => {
  quitting = true;
  if(tray){ try{ tray.destroy(); }catch(e){} tray = null; }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
