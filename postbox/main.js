// main.js
// Electron 主进程：窗口 + 多账号管理器。
// 多账号同时接收的核心就在这里：
//   accounts: Map<accountId, { account, client, status }>
//   每个账号启动时 new 一个 MailAccountClient，各自 connect、各各自轮询，
//   任何一个账号的 connect/list 抛错，都只在 catch 里处理该账号（标 error、
//   安排它自己的重试），循环里继续启动下一个账号，互不干扰。
//   新邮件事件带 accountId 发给渲染进程，渲染进程据此在“全部收件箱”里
//   按账号分组/打徽标，也可以在左侧只看某一个账号。
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, Notification } = require('electron');
const T0 = Date.now(); const tlog = (m) => console.log('[STARTUP +' + (Date.now()-T0) + 'ms] ' + m);
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { AccountStore, setSafeStorage } = require('./mail/store');
const { getPreset } = require('./mail/presets');
const { NewMailTracker, shortText } = require('./mail/notify');
const { buildAuthUrl, exchangeCode } = require('./mail/googleOAuth');
const { PROTOCOL, isOAuthReturnUrl } = require('./mail/oauthReturn');
const { startOAuthServer } = require('./mail/oauthServer');
const { detectLocalProxy, parseSystemProxyString, proxyLabel } = require('./mail/proxy');
const { friendlyAccountError, isTimeoutError } = require('./mail/errors');
tlog('all top-level requires done');

// 启动提速：imap / mailparser / nodemailer 是启动时最重的 require
// （约 120ms，且 mailparser 还会拖入它自带的 nodemailer、html-to-text 等），
// 只在真正用到时才加载——窗口先出来，收信/发信时再付这笔成本。
// 行为不变，只是加载时机延后。
let _MailAccountClient = null;
function getMailAccountClient() {
  if (!_MailAccountClient) _MailAccountClient = require('./mail/imapClient').MailAccountClient;
  return _MailAccountClient;
}
let _sendMail = null;
function getSendMail() {
  if (!_sendMail) _sendMail = require('./mail/mailer').sendMail;
  return _sendMail;
}
// 账号的 IMAP 客户端也懒创建：启动时只读配置、解密账号（轻量），
// 客户端实例等到真正启动该账号时再 new。
function getClient(entry) {
  if (!entry.client) entry.client = new (getMailAccountClient())(entry.account, { proxyProvider: () => getActiveProxy() });
  return entry.client;
}

// ---- 代理：没有手动配置入口，只自动探测 ----
// 顺序：① Windows 系统代理（浏览器用的也是它，用 Electron session 问出来）；
// ② 本机常用代理端口并行探测（Clash/V2Ray 常用端口，每个 500ms，整体 1~2 秒）。
// 探测到就用，探测不到就直连。探测在后台跑，不拖启动、不弹提示；
// 界面左栏底部会显示当前走了哪条路（比如“已自动使用本地代理 127.0.0.1:7890”）。
let proxyState = { status: 'detecting', proxy: null, source: '正在探测本地代理…' };
let proxyDetectPromise = null;
function getActiveProxy() { return proxyState.proxy; }
function proxyStatusText() {
  if (proxyState.status === 'detecting') return '正在探测本地代理…';
  if (proxyState.proxy) return '已自动使用' + proxyState.source;
  return '直连（未检测到本地代理）';
}
async function detectProxyOnce() {
  try {
    const { session } = require('electron');
    const str = await session.defaultSession.resolveProxy('https://oauth2.googleapis.com');
    const sys = parseSystemProxyString(str);
    if (sys) {
      proxyState = { status: 'ready', proxy: sys, source: '系统代理 ' + proxyLabel(sys) };
      sendToRenderer('proxy-status', { ...proxyState, text: proxyStatusText() });
      return sys;
    }
  } catch (_) { /* 系统代理问不到就继续探测本机端口 */ }
  const found = await detectLocalProxy();
  if (found) proxyState = { status: 'ready', proxy: found, source: '本地代理 ' + proxyLabel(found) + '（自动探测）' };
  else proxyState = { status: 'ready', proxy: null, source: '' };
  sendToRenderer('proxy-status', { ...proxyState, text: proxyStatusText() });
  return proxyState.proxy;
}
function ensureProxy() {
  if (!proxyDetectPromise) proxyDetectPromise = detectProxyOnce();
  return proxyDetectPromise;
}
async function redetectProxy() {
  proxyDetectPromise = detectProxyOnce();
  return proxyDetectPromise;
}

setSafeStorage(require('electron').safeStorage);

let mainWindow = null;
let store = null;
let tray = null; // 系统托盘图标；没有托盘的环境（个别 Linux）下为 null，关闭行为退回正常退出
let isQuitting = false; // true = 用户点了托盘「退出」或系统真正要退出，窗口 close 不再拦截
const newMailTracker = new NewMailTracker(); // 新邮件通知去重（首次列表只建基线不通知）

// 账号报错翻译成人话（证书 / 连不上 Google / Gmail 登录被拒三种常见失败，
// 详见 mail/errors.js）。名字沿用 friendlyCertError，旧测试不断。
function friendlyCertError(err) {
  return friendlyAccountError(err, proxyState.proxy ? proxyLabel(proxyState.proxy) : '直连');
}
function notificationsEnabled() {
  try { return !store || store.loadPrefs().notificationsEnabled !== false; }
  catch (_) { return true; }
}

// 显示/聚焦窗口：托盘点「打开」、双击托盘、点系统通知时都走这里。
// force=true（浏览器授权完成跳回时）：浏览器在前台，直接 focus 经常只闪
// 任务栏、抢不到前台，所以先短暂置顶 600ms 再取消置顶，把窗口真正带到前面。
function showWindow(force) {
  if (!mainWindow || mainWindow.isDestroyed()) { createWindow(); return; }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  if (force) {
    try {
      mainWindow.setAlwaysOnTop(true);
      mainWindow.focus();
      setTimeout(() => { try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setAlwaysOnTop(false); } catch (_) {} }, 600);
      return;
    } catch (_) { /* 置顶失败就退回普通聚焦 */ }
  }
  mainWindow.focus();
}

// 单实例 + 自定义协议 mailclient://：授权成功页点「返回邮件客户端」时，
// 系统会用 mailclient://oauth-done 再次拉起本程序；已有实例在跑时不再开
// 第二个窗口，而是把已有窗口带到前台。没抢到锁说明已有实例，直接退出。
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (Array.isArray(argv) && argv.some((a) => isOAuthReturnUrl(a))) showWindow(true);
    else showWindow();
  });
  // macOS 上协议拉起走 open-url；Windows 上走 second-instance 的 argv。
  app.on('open-url', (e, url) => {
    if (isOAuthReturnUrl(url)) { e.preventDefault(); showWindow(true); }
  });
}

// 创建系统托盘：图标用定版的斜蓝信封；左键/双击打开窗口，右键菜单有 打开 / 退出。
function createTray() {
  if (tray) return;
  try {
    tray = new Tray(path.join(__dirname, 'build', 'icon.png'));
  } catch (e) { console.error('托盘创建失败（无系统托盘时关闭将直接退出）：', e.message || e); tray = null; return; }
  tray.setToolTip('MailClient - 邮件客户端');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开', click: () => showWindow() },
    { type: 'separator' },
    { label: '退出', click: () => { isQuitting = true; app.quit(); } },
  ]));
  tray.on('click', () => showWindow());
  tray.on('double-click', () => showWindow());
}

// 新邮件到达时弹 Windows 系统通知：发件人 + 主题，点通知打开窗口并打开那封邮件。
// 窗口正获得焦点在前台看信时不弹（列表里已经能看到），只在后台/托盘时提醒。
function notifyNewMail(accountId, accountName, m) {
  if (!notificationsEnabled()) return;
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()) return;
  const n = new Notification({
    title: '新邮件 · ' + (accountName || '邮件客户端'),
    body: shortText(m.from || '', 60) + '\n' + shortText(m.subject || '(无主题)', 80),
    icon: path.join(__dirname, 'build', 'icon.png'),
    silent: false,
  });
  n.on('click', () => {
    showWindow();
    sendToRenderer('notification-click', { accountId, uid: m.uid });
  });
  n.show();
}

// 每轮新列表都过一遍去重：首次只建基线，之后新到的未读邮件逐封通知。
function handleMailList(accountId, list) {
  const entry = accounts.get(accountId);
  const fresh = newMailTracker.check(accountId, list || []);
  for (const m of fresh) notifyNewMail(accountId, (entry && entry.account.name) || (entry && entry.account.email) || '', m);
  return fresh;
}

// accountId -> { account（解密后的运行态）, client: MailAccountClient, status, lastError }
const accounts = new Map();
// 全部账号的邮件缓存：accountId -> { folderKey -> [摘要] }，用于“全部收件箱”合并排序。
const cache = new Map();

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function publicAccount(a) {
  // 发给界面的账号信息：去掉密码，只留“是否已填”和加密方式，界面上不显示明文。
  return {
    id: a.id, name: a.name, email: a.email, provider: a.provider,
    authType: a.authType, pollSeconds: a.pollSeconds, order: a.order ?? 0,
    hasPassword: Boolean(a.password || (a.oauth && a.oauth.refreshToken)),
    passwordMethod: a.passwordMethod || 'none',
    oauthClientId: (a.oauth && a.oauth.clientId) || '',
    tlsInsecure: Boolean(a.tlsInsecure),
    status: (accounts.get(a.id) || {}).status || 'offline',
    lastError: (accounts.get(a.id) || {}).lastError || '',
  };
}

function getCache(accountId, folderKey) {
  if (!cache.has(accountId)) cache.set(accountId, {});
  const byFolder = cache.get(accountId);
  if (!byFolder[folderKey]) byFolder[folderKey] = [];
  return byFolder[folderKey];
}

// ---- 单个账号的启动 / 停止（独立，互不干扰）----
async function startAccount(accountId) {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在：' + accountId);
  entry.status = 'connecting';
  try {
    const client = getClient(entry);
    client.on('status', ({ status, error }) => {
      entry.status = status; entry.lastError = friendlyCertError(error);
      sendToRenderer('account-status', { accountId, status, error: entry.lastError });
    });
    client.on('tokens', () => persistAccounts()); // OAuth2 换到新 accessToken 后持久保存
    client.on('mail', ({ list }) => {
      // 轮询到新列表：更新缓存并推送给界面（带 accountId，界面可区分来源）
      const arr = getCache(accountId, client.currentFolder || 'INBOX');
      arr.length = 0; arr.push(...list);
      handleMailList(accountId, list);
      sendToRenderer('mail-updated', { accountId, folder: client.currentFolder || 'INBOX', list });
    });
    await client.start();
    entry.status = 'online';
    // 启动后再拉一次收件箱：成功才替换缓存；失败不要把缓存清成 []（否则
    // 界面会静默显示 0 封、用户以为邮箱是空的）——留着旧缓存，错误状态
    // 已经由 client 的 status 事件标成 error 并推给界面了。
    const list = await client.list('INBOX').catch(() => null);
    if (list) {
      const arr = getCache(accountId, 'INBOX');
      arr.length = 0; arr.push(...list);
      handleMailList(accountId, list); // 首次列表只建基线，不通知旧邮件
    }
    return publicAccount(entry.account);
  } catch (err) {
    entry.status = 'error'; entry.lastError = friendlyCertError(err);
    // 注意：这里不 throw 给调用方去中断其他账号；startAll 里的循环会继续。
    sendToRenderer('account-status', { accountId, status: 'error', error: entry.lastError });
    return publicAccount(entry.account);
  }
}

function stopAccount(accountId) {
  const entry = accounts.get(accountId);
  if (!entry) return;
  try { if (entry.client) entry.client.disconnect(); } catch (_) {}
  entry.status = 'offline'; entry.lastError = '';
}

// 全部账号同时启动：用 Promise.allSettled，一个失败不影响其他。
async function startAllAccounts() {
  const results = await Promise.allSettled([...accounts.keys()].map((id) => startAccount(id)));
  return results.map((r) => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean);
}

function loadAccountsIntoMemory() {
  const stored = store.load();
  // 按保存的 order 字段恢复拖拽排好的账号顺序（老数据没有 order 时按原有顺序）。
  stored.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  accounts.clear();
  stored.forEach((s, i) => {
    const account = AccountStore.hydrate(s);
    if (!account.id) account.id = crypto.randomUUID();
    if (!account.pollSeconds && account.pollSeconds !== 0) account.pollSeconds = 60;
    account.order = i; // 顺序就是 Map 的插入顺序
    accounts.set(account.id, { account, client: null, status: 'offline', lastError: '' });
  });
}

function persistAccounts() {
  store.save([...accounts.values()].map((e) => e.account));
}

// ---- 窗口 ----
function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 1100, minHeight: 640, title: 'MailClient - 邮件客户端',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#f5f5f5', autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => tlog('window ready-to-show'));
  win.webContents.once('did-finish-load', () => tlog('renderer did-finish-load'));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // 测试钩子（只在设置 MAILCLIENT_SHOT 时生效）：窗口加载完后截一张图
  // 保存到指定路径然后退出，用于在无真人操作的情况下验证界面能正常渲染。
  // 正常使用时不设置这个环境变量，完全不受影响。
  if (process.env.MAILCLIENT_SHOT) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          // 测试探针（只在 MAILCLIENT_PROBE 设置时生效）：在截图前先执行一段
          // 界面 JS，例如点开账号管理弹窗，验证交互能跑通。
          if (process.env.MAILCLIENT_PROBE) {
            await win.webContents.executeJavaScript(process.env.MAILCLIENT_PROBE);
            await new Promise((r) => setTimeout(r, 800));
          }
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.MAILCLIENT_SHOT, img.toPNG());
          console.log('UI screenshot saved:', process.env.MAILCLIENT_SHOT);
        } catch (e) { console.error('screenshot failed:', e); }
        app.quit();
      }, 2500);
    });
  }
  win.on('closed', () => { mainWindow = null; });
  // 点关闭按钮时由前端弹窗让用户选择缩小到托盘或直接退出；
  // 真正退出（托盘菜单「退出」或任务管理器）时 isQuitting 为 true，不拦截。
  // 没有托盘的环境下按正常关闭处理。
  win.on('close', (e) => {
    if (isQuitting || !tray) return;
    e.preventDefault();
    win.webContents.send('close-requested');
  });
  // 邮件里的链接一律用系统浏览器打开，不在客户端里跳走。
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) shell.openExternal(url);
    }
  });
}

// ---- IPC：账号 ----
ipcMain.handle('accounts:list', () => [...accounts.values()].map((e) => publicAccount(e.account)));
ipcMain.handle('accounts:presets', () => {
  const { PRESETS } = require('./mail/presets');
  return Object.values(PRESETS).map((p) => ({ id: p.id, name: p.name, authHint: p.authHint, authTypes: p.authTypes }));
});
ipcMain.handle('accounts:add', async (_e, data) => {
  const preset = getPreset(data.provider);
  const account = {
    id: crypto.randomUUID(),
    name: data.name || data.email, email: data.email, provider: data.provider,
    authType: data.authType || 'password', password: data.password || '',
    oauth: data.oauth || {}, pollSeconds: Number.isFinite(Number(data.pollSeconds)) ? Number(data.pollSeconds) : 60, // 0 = 手动收取，要保留
    tlsInsecure: Boolean(data.tlsInsecure), // 证书验证失败时仍连接（代理/中转网络用），默认关
    imap: data.imap || preset.imap, smtp: data.smtp || preset.smtp,
  };
  accounts.set(account.id, { account, client: null, status: 'offline', lastError: '' });
  persistAccounts();
  // 新账号立即单独启动，不用等其他账号，也不重启已在线的账号。
  startAccount(account.id);
  return publicAccount(account);
});
ipcMain.handle('accounts:remove', async (_e, id) => {
  stopAccount(id); accounts.delete(id); cache.delete(id); persistAccounts();
  return true;
});
// 编辑账号：改名称/邮箱/收信间隔；密码留空 = 不修改。改了密码或邮箱要重连该账号，
// 只改间隔时只需重启该账号自己的轮询定时器，不动其他账号。
ipcMain.handle('accounts:update', async (_e, id, patch) => {
  const entry = accounts.get(id);
  if (!entry) throw new Error('账号不存在：' + id);
  const a = entry.account;
  if (patch.oauth) {
    // 空字符串 / 0 不覆盖已存的值（编辑时 Client Secret 留空 = 不修改）
    const o = {};
    for (const [k, v] of Object.entries(patch.oauth)) if (v !== '' && v !== undefined && v !== null && v !== 0) o[k] = v;
    // 更换 Client ID 时，旧授权的令牌不能带到新的 OAuth 客户端。
    const changedClient = o.clientId && o.clientId !== a.oauth?.clientId;
    if (changedClient && !o.refreshToken) throw new Error('Google 未返回新客户端的续期令牌，请重新授权。');
    a.oauth = changedClient ? o : { ...a.oauth, ...o };
  }
  if (patch.name !== undefined) a.name = patch.name;
  if (patch.email !== undefined) a.email = patch.email;
  if (patch.password) a.password = patch.password;
  if (patch.tlsInsecure !== undefined) a.tlsInsecure = Boolean(patch.tlsInsecure);
  if (patch.pollSeconds !== undefined) a.pollSeconds = Number(patch.pollSeconds);
  persistAccounts();
  const needReconnect = Boolean(patch.password || patch.email || patch.tlsInsecure !== undefined || patch.oauth);
  if (needReconnect) {
    stopAccount(id);
    await startAccount(id);
  } else if (entry.status === 'online') {
    getClient(entry).stopPolling();
    getClient(entry).startPolling();
  }
  return publicAccount(a);
});
// 拖拽排序：按界面传来的 id 顺序重排 Map（顺序即显示顺序），写回 accounts.json。
ipcMain.handle('accounts:reorder', async (_e, ids) => {
  const ordered = [];
  for (const id of ids || []) { const en = accounts.get(id); if (en) ordered.push([id, en]); }
  for (const [id, en] of accounts) { if (!(ids || []).includes(id)) ordered.push([id, en]); }
  accounts.clear();
  ordered.forEach(([id, en], i) => { en.account.order = i; accounts.set(id, en); });
  persistAccounts();
  return true;
});
// 界面偏好（深浅模式等），存在 userData/prefs.json。
ipcMain.handle('prefs:get', () => store.loadPrefs());
ipcMain.handle('prefs:set', (_e, patch) => store.savePrefs(patch || {}));
ipcMain.handle('window:hide-to-tray', () => { if (mainWindow) mainWindow.hide(); });
ipcMain.handle('app:quit', () => { isQuitting = true; app.quit(); });
ipcMain.handle('accounts:start', async (_e, id) => startAccount(id));
ipcMain.handle('accounts:stop', async (_e, id) => { stopAccount(id); return publicAccount(accounts.get(id).account); });
ipcMain.handle('accounts:start-all', async () => startAllAccounts());
ipcMain.handle('accounts:stop-all', async () => {
  for (const id of [...accounts.keys()]) stopAccount(id);
  return true;
});

// ---- IPC：Gmail 浏览器授权（OAuth2）----
// 在 127.0.0.1 上起临时本地服务，用系统浏览器打开 Google 授权页，
// 用户登录同意后 Google 把授权码重定向回本地服务，自动换成令牌回填，
// 不用手动复制粘贴。5 分钟没完成就超时，浏览器里点了拒绝也会收到 error，
// 两种情况都明确报错、不卡死。Client ID/Secret 默认用内置的
// MailClient 桌面应用客户端（表单里可改）。
// 授权后回到应用：令牌一换好，主进程就把客户端窗口带到前台；成功页上
// 还有个显眼的「返回邮件客户端」按钮，走 mailclient:// 自定义协议拉起
// 本应用（已注册协议 + 单实例锁，不会多开一个窗口）；浏览器标签页在
// 令牌换好后会尝试自己关掉——系统浏览器里由程序打开的标签页一般关不掉，
// 关不掉时页面上仍留着“可以关闭这个页面”的提示，不会卡住。
ipcMain.handle('oauth:google-start', async (_e, { accountId, clientId, clientSecret, loginHint }) => {
  clientId = (clientId || '').trim();
  const stored = accounts.get(accountId)?.account.oauth;
  // 已有账号可使用本地保存的密钥，仅当请求与保存的 Client ID 一致。
  clientSecret = (clientSecret || '').trim() || (clientId === stored?.clientId ? stored.clientSecret : '');
  if (!clientId || !clientSecret) throw new Error('请填写同一个 Google 桌面应用的 Client ID 和 Client Secret。');
  // 换令牌也要走代理：先等自动探测完成（最多 1~2 秒），否则直连换 token 会超时。
  await Promise.race([ensureProxy(), new Promise((r) => setTimeout(r, 2000))]);
  const { done } = startOAuthServer({
    clientId, clientSecret, loginHint, buildAuthUrl, exchangeCode,
    openUrl: (u) => shell.openExternal(u),
    onWindow: () => showWindow(true),
    proxyProvider: () => getActiveProxy(),
  });
  const tokens = await done;
  return { ...tokens, clientId, clientSecret };
});
ipcMain.handle('mail:list', async (_e, { accountId, folder }) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  const doList = async () => {
    const list = await getClient(entry).list(folder || 'INBOX');
    const arr = getCache(accountId, folder || 'INBOX');
    arr.length = 0; arr.push(...list);
    if ((folder || 'INBOX') === 'INBOX') handleMailList(accountId, list);
    return list;
  };
  try {
    return await doList();
  } catch (err) {
    // 超时很可能是代理还没探测到（直连 Google 超时）：重新探测一次代理再重试一次。
    if (isTimeoutError(err) && !entry._proxyRetried) {
      entry._proxyRetried = true;
      try { await redetectProxy(); return await doList(); }
      catch (e2) { throw new Error(friendlyCertError(e2)); }
    }
    throw new Error(friendlyCertError(err));
  }
});
ipcMain.handle('proxy:status', () => ({ ...proxyState, text: proxyStatusText() }));
// 全部收件箱：把每个已在线账号缓存里的 INBOX 合并，先按左侧账号顺序、
// 再按时间倒序（和效果图一致）；离线账号用上次缓存，这样即使某个账号暂时
// 断线，合并视图也不会整个挂掉。
ipcMain.handle('mail:unified-inbox', async () => {
  const all = [];
  const order = new Map([...accounts.keys()].map((id, i) => [id, i]));
  for (const [accountId, entry] of accounts.entries()) {
    const list = getCache(accountId, 'INBOX');
    for (const m of list) all.push({ ...m, accountStatus: entry.status });
  }
  all.sort((a, b) => (order.get(a.accountId) - order.get(b.accountId)) || (new Date(b.date) - new Date(a.date)));
  return all.slice(0, 200);
});
// 星标：打/取消服务器 \Flagged 标记。
ipcMain.handle('mail:flag', async (_e, { accountId, uid, flagged, folder }) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  await getClient(entry).flag(uid, flagged, folder || 'INBOX');
  return true;
});
ipcMain.handle('mail:get', async (_e, { accountId, uid, folder }) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  const full = await getClient(entry).getFull(uid, folder || 'INBOX');
  // 附件内容是 Buffer，不能直接过 IPC：先转成 base64，界面下载时再还原写盘。
  full.attachments = full.attachments.map((a) => ({
    index: a.index, filename: a.filename, contentType: a.contentType, size: a.size,
    base64: a.content ? a.content.toString('base64') : '',
  }));
  return full;
});
ipcMain.handle('mail:mark', async (_e, { accountId, uid, seen, folder }) => {
  const entry = accounts.get(accountId);
  await getClient(entry).mark(uid, seen, folder || 'INBOX');
  return true;
});
ipcMain.handle('mail:delete', async (_e, { accountId, uid, folder }) => {
  const entry = accounts.get(accountId);
  await getClient(entry).remove(uid, folder || 'INBOX');
  return true;
});
ipcMain.handle('mail:search', async (_e, { accountId, keyword, folder }) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  return getClient(entry).search(keyword, folder || 'INBOX');
});
ipcMain.handle('mail:folders', async (_e, accountId) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  const map = await getClient(entry).resolveFolders();
  return [
    { key: 'INBOX', name: '收件箱' }, { key: 'Sent', name: '已发送' },
    { key: 'Drafts', name: '草稿箱' }, { key: 'Trash', name: '已删除' },
  ].map((f) => ({ ...f, box: map[f.key] }));
});
ipcMain.handle('mail:send', async (_e, { accountId, mail }) => {
  const entry = accounts.get(accountId);
  if (!entry) throw new Error('账号不存在');
  const result = await getSendMail()(entry.account, mail, async (mailOptions) => {
    // 发完追加保存到已发送：用该账号自己的 IMAP 连接，不走其他账号。
    try {
      const client = getClient(entry);
      await client.ensureConnected();
      const map = await client.resolveFolders();
      const raw = [
        `From: ${mailOptions.from}`, `To: ${mailOptions.to}`, `Subject: ${mailOptions.subject}`,
        `Date: ${new Date().toUTCString()}`, '', mailOptions.text || '',
      ].join('\r\n');
      await new Promise((resolve, reject) => {
        client.imap.append(raw, { mailbox: map.Sent, flags: ['\\Seen'] }, (err) => (err ? reject(err) : resolve()));
      });
    } catch (_) { /* 保存失败不影响“已发送”这个结果 */ }
  }, getActiveProxy());
  return result;
});
ipcMain.handle('mail:save-attachment', async (_e, { filename, base64 }) => {
  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, { defaultPath: filename });
  if (canceled || !filePath) return { saved: false };
  fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));
  return { saved: true, path: filePath };
});
ipcMain.handle('mail:open-external', async (_e, url) => { shell.openExternal(url); return true; });

// ---- IPC：草稿（本地草稿，v1）----
ipcMain.handle('drafts:list', () => store.loadDrafts());
ipcMain.handle('drafts:save', (_e, draft) => {
  const list = store.loadDrafts();
  const d = { ...draft, id: draft.id || crypto.randomUUID(), updatedAt: new Date().toISOString() };
  const i = list.findIndex((x) => x.id === d.id);
  if (i >= 0) list[i] = d; else list.push(d);
  store.saveDrafts(list);
  return d;
});
ipcMain.handle('drafts:delete', (_e, id) => {
  store.saveDrafts(store.loadDrafts().filter((x) => x.id !== id));
  return true;
});

// 启动顺序（提速关键）：窗口最先创建并加载，账号解密、托盘、自动收信
// 全部推迟到窗口第一次画出来之后。以前是先解密建客户端、建托盘、
// 发起全部账号连接，再创建窗口，白白挡住首屏。
let deferredStarted = false;
function deferredStartup() {
  if (deferredStarted) return;
  deferredStarted = true;
  loadAccountsIntoMemory();
  tlog('accounts loaded into memory');
  createTray(); // 系统托盘：关闭缩到托盘、点托盘打开/退出
  tlog('tray created');
  // 先探测代理（系统代理 + 本机常用端口并行，最多 1~2 秒），再上线账号，
  // 否则第一个账号直连 Google 超时、要等退避重试才走代理。
  ensureProxy().catch(() => {}).finally(() => {
    startAllAccounts();
    tlog('startAllAccounts kicked off');
  });
}

app.whenReady().then(() => {
  tlog('app ready');
  // 注册 mailclient:// 自定义协议：授权成功页点「返回邮件客户端」时用。
  // 便携版 exe 注册的是当前 exe 路径，exe 挪了位置后系统里还是旧路径，
  // 所以每次启动都重新注册一次；注册失败不影响主流程（还有主进程主动
  // 把窗口带到前台 + 页面上的手动关闭提示兜底）。
  try { app.setAsDefaultProtocolClient(PROTOCOL); } catch (e) { console.error('注册 mailclient:// 协议失败：', e.message || e); }
  store = new AccountStore(app.getPath('userData'));
  createWindow();
  tlog('createWindow called');
  // 窗口内容第一次画完后再做重活；万一页面加载卡住，5 秒兜底也启动，
  // 避免账号一直不上线。
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.once('did-finish-load', () => setImmediate(deferredStartup));
  }
  setTimeout(deferredStartup, 5000);
});

app.on('window-all-closed', () => { if (!tray && process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
app.on('before-quit', () => { isQuitting = true; for (const id of [...accounts.keys()]) { try { const c = accounts.get(id).client; if (c) c.disconnect(); } catch (_) {} } });
