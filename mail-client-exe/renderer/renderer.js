// renderer.js
// 界面逻辑（Muse 风格三栏，效果图同款布局，接真实 IMAP/SMTP 后端，不用假数据）。
// 视图：
//   1) “全部收件箱”：所有已在线账号的 INBOX 合并，先按左侧账号顺序、再按时间倒序；
//   2) “星标邮件”：全部收件箱里打了服务器星标（IMAP \Flagged）的邮件；
//   3) “单个账号 + 文件夹”：只看该账号的某个文件夹。
// 切换账号/文件夹不会停掉其他账号的轮询——轮询在主进程里按账号独立跑。
// 持久保存（存在本地 userData/prefs.json 与 accounts.json，重启还在）：
//   深浅模式选择、账号顺序、星标（服务器 \Flagged 标记，换设备也认）。
'use strict';

const $ = (id) => document.getElementById(id);
const api = window.mailAPI;

let accounts = [];
let presets = [];
let prefs = {};
let pendingOAuth = null; // 已有账号重新授权后，等待保存的凭据和令牌。
// 内置 Gmail OAuth 凭据（Google Cloud 项目 MailClient 的“桌面应用”客户端，个人自用、不对外分发）。
// 加 Gmail 账号时 Client ID / Secret 默认填好，直接点“用浏览器授权登录”即可；两个框仍可改，改了就用改后的值。
const BUILTIN_GOOGLE_OAUTH = { clientId: '794049940871-s52oef7oqrrqmah8gkem4q5rf5ajokma.apps.googleusercontent.com', clientSecret: 'GOCSPX-VS3WhGVFHFHy6tfRs_mIOI7xCEX' };
let currentView = { type: 'unified' }; // unified | starred | account
let currentFolderKey = 'INBOX';
let baseList = [];   // 当前视图加载到的邮件（未加未读/星标筛选）
let currentMail = null; // 当前打开的完整邮件
let selectedKey = null;
let listFilter = 'all'; // all | unread | starred，叠加在当前视图上
let query = '';
let folderCache = new Map(); // accountId -> [{key,name}]
let searchTimer = null;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => { try { return new Date(iso).toLocaleString('zh-CN'); } catch (_) { return iso || ''; } };
const statusText = { online: '在线', offline: '离线', connecting: '连接中', error: '出错' };
const keyOf = (m) => m.accountId + ':' + m.uid;
// 邮件摘要里的 from 常是 "名字 <地址>"，拆开显示。
function splitFrom(from) {
  const m = String(from || '').match(/^(.*?)<([^>]+)>\s*$/);
  if (m) return { name: (m[1].trim().replace(/^"|"$/g, '') || m[2]), addr: m[2] };
  return { name: String(from || '(无发件人）'), addr: '' };
}
// 服务商徽标（颜色/字母/简称），与效果图一致。
const PROVIDER_META = {
  gmail: { badge: 'G', color: '#d93025', tag: 'Gmail', cls: 'gmail' },
  qq: { badge: 'Q', color: '#0b84d6', tag: 'QQ', cls: 'qq' },
  '163': { badge: '163', color: '#c81623', tag: '网易', cls: 'netease' },
  '126': { badge: '126', color: '#c81623', tag: '网易', cls: 'netease' },
  custom: { badge: '@', color: '#6d5cff', tag: 'IMAP', cls: 'custom' },
};
function providerMeta(p) { return PROVIDER_META[p] || PROVIDER_META.custom; }
function accountOf(id) { return accounts.find((a) => a.id === id) || {}; }
function intervalLabel(a) {
  const sec = Number(a.pollSeconds) || 0;
  if (!sec) return '手动收取';
  if (sec < 60) return '每 ' + sec + ' 秒自动收取';
  return '每 ' + Math.round(sec / 60) + ' 分钟自动收取';
}
function intervalMinutes(sec) {
  if (!sec) return 0;
  return [1, 5, 15, 30, 60].includes(Math.round(sec / 60)) ? Math.round(sec / 60) : 5;
}
const INTERVAL_OPTIONS = [
  { value: 1, label: '每 1 分钟' }, { value: 5, label: '每 5 分钟' },
  { value: 15, label: '每 15 分钟' }, { value: 30, label: '每 30 分钟' },
  { value: 60, label: '每 1 小时' }, { value: 0, label: '手动收取（点「收信」才收）' },
];
function intervalOptionsHtml(currentMin) {
  return INTERVAL_OPTIONS.map((o) => '<option value="' + o.value + '"' + (o.value === currentMin ? ' selected' : '') + '>' + o.label + '</option>').join('');
}

let toastTimer = null;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- 深浅模式（跟随系统 / 浅色 / 深色），选择持久保存 ---------- */
function applyTheme(choice) {
  if (choice === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', choice);
  document.querySelectorAll('[data-theme-choice]').forEach((b) => {
    b.setAttribute('aria-pressed', b.getAttribute('data-theme-choice') === choice ? 'true' : 'false');
  });
}
async function setTheme(choice) {
  applyTheme(choice);
  prefs.theme = choice;
  try { await api.setPrefs({ theme: choice }); } catch (_) { /* 保存失败不影响当前显示 */ }
}
document.querySelector('.theme-switch').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-theme-choice]');
  if (btn) setTheme(btn.getAttribute('data-theme-choice'));
});

/* ---------- 新邮件通知开关（顶栏铃铛），默认开，存 prefs.json ---------- */
function notificationsOn() { return prefs.notificationsEnabled !== false; }
function applyNotifyToggle() {
  const btn = $('notifyToggle');
  if (!btn) return;
  btn.setAttribute('aria-pressed', notificationsOn() ? 'true' : 'false');
  btn.title = notificationsOn() ? '新邮件通知：开（点一下关闭）' : '新邮件通知：关（点一下开启）';
}
async function setNotifications(enabled) {
  prefs.notificationsEnabled = enabled;
  applyNotifyToggle();
  try { await api.setPrefs({ notificationsEnabled: enabled }); } catch (_) { /* 保存失败不影响当前显示 */ }
  toast(enabled ? '新邮件通知已开启' : '新邮件通知已关闭');
}
document.getElementById('notifyToggle').addEventListener('click', () => setNotifications(!notificationsOn()));

/* ---------- 左栏 ---------- */
let proxyInfo = null; // 主进程自动探测到的代理状态（只读显示，无手动配置入口）
function renderSide() {
  const base = accounts.length === 0
    ? '还没有添加账号，点左上角「账号管理」添加账号。'
    : accounts.length + ' 个账号同时在线，按各自的收信间隔自动收取，合并显示在「全部收件箱」。按住账号左侧的 ⋮⋮ 可以拖动排序。';
  $('syncNoteText').textContent = base + '\n网络：' + (proxyInfo ? proxyInfo.text : '正在探测本地代理…');
  const nav = $('sideNav');
  const unread = baseList.filter((m) => !m.seen).length;
  const starredCount = baseList.filter((m) => m.flagged).length;
  // 星标数用全部收件箱缓存算更准；这里 baseList 在星标视图下本身就是星标集，取大值兜底。
  nav.innerHTML =
    '<button type="button" class="nav-item' + (currentView.type === 'unified' && !query ? ' active' : '') + '" data-nav="unified">✉ 全部收件箱' +
      (unread ? '<span class="cnt">' + unread + '</span>' : '') + '</button>' +
    '<button type="button" class="nav-item' + (currentView.type === 'starred' && !query ? ' active' : '') + '" data-nav="starred">★ 星标邮件' +
      (starredCount ? '<span class="cnt dim">' + starredCount + '</span>' : '') + '</button>';

  const box = $('accounts');
  box.innerHTML = accounts.map((a) => {
    const meta = providerMeta(a.provider);
    const folders = (folderCache.get(a.id) || [{ key: 'INBOX', name: '收件箱' }]).map((f) => {
      const active = currentView.type === 'account' && currentView.accountId === a.id && currentFolderKey === f.key && !query;
      return '<button type="button" class="folder' + (active ? ' active' : '') + '" data-folder="' + f.key + '" data-account="' + a.id + '">' +
        '<span aria-hidden="true">' + (f.key === 'INBOX' ? '↓' : f.key === 'Sent' ? '↑' : f.key === 'Drafts' ? '✎' : '⌫') + '</span>' + esc(f.name) + '</button>';
    }).join('');
    const acctActive = currentView.type === 'account' && currentView.accountId === a.id && !query;
    return '<div class="account" data-acct="' + a.id + '" draggable="true">' +
      '<button type="button" class="acct-head' + (acctActive ? ' active' : '') + '" data-acct-head="' + a.id + '" aria-label="' + esc(a.name) + ' ' + esc(a.email) + '，可拖动排序">' +
        '<span class="drag-handle" data-drag-handle="1" aria-hidden="true" title="拖动排序（Alt+↑/↓ 也可）">⋮⋮</span>' +
        '<span class="acct-badge ' + meta.cls + '">' + meta.badge + '</span>' +
        '<span class="acct-meta"><span class="acct-name">' + esc(a.name) + '</span><span class="acct-addr">' + esc(a.email) + '</span>' +
        '<span class="acct-interval">' + intervalLabel(a) + ' · ' + (statusText[a.status] || a.status) + (a.lastError ? '：' + esc(a.lastError.slice(0, 30)) : '') + '</span></span>' +
        '<span class="dot ' + (a.status || 'offline') + '" title="' + esc(statusText[a.status] || a.status) + '"></span>' +
        '<span class="chev" data-chev="' + a.id + '" aria-hidden="true">▾</span>' +
      '</button><div class="folders">' + folders + '</div></div>';
  }).join('');
  // 发件账号下拉：跟随账号顺序
  const sel = $('cFrom');
  const cur = sel.value;
  sel.innerHTML = accounts.map((a) => '<option value="' + a.id + '">' + esc(a.name) + '（' + esc(a.email) + '）</option>').join('');
  if (cur && accounts.some((a) => a.id === cur)) sel.value = cur;
}

async function loadFoldersFor(accountId) {
  try {
    const folders = await api.listFolders(accountId);
    folderCache.set(accountId, folders);
    renderSide();
  } catch (_) { /* 离线账号先只显示收件箱 */ }
}

async function refreshAccounts() {
  accounts = await api.listAccounts();
  renderSide();
  for (const a of accounts) {
    if (!folderCache.has(a.id)) loadFoldersFor(a.id);
  }
}

/* ---------- 中栏：邮件列表 ---------- */
function viewList() {
  return baseList.filter((m) => {
    if (listFilter === 'unread') return !m.seen;
    if (listFilter === 'starred') return m.flagged;
    return true;
  });
}
function renderList() {
  const list = viewList();
  const baseUnread = baseList.filter((m) => !m.seen).length;
  const baseStarred = baseList.filter((m) => m.flagged).length;
  $('filterCountAll').textContent = baseList.length;
  $('filterCountUnread').textContent = baseUnread;
  $('filterCountStarred').textContent = baseStarred;
  document.querySelectorAll('[data-filter]').forEach((b) => {
    b.setAttribute('aria-pressed', b.getAttribute('data-filter') === listFilter ? 'true' : 'false');
  });
  const unread = list.filter((m) => !m.seen).length;
  let sub;
  if (listFilter === 'unread') sub = '只看未读 · ' + list.length + ' 封';
  else if (listFilter === 'starred') sub = '只看星标 · ' + list.length + ' 封' + (unread ? ' · ' + unread + ' 封未读' : '');
  else sub = list.length + ' 封' + (unread ? ' · ' + unread + ' 封未读' : '');
  $('listSub').textContent = sub + (query ? ' · 关键词「' + query + '」' : '');
  $('markAllBtn').style.visibility = baseUnread ? 'visible' : 'hidden';

  const el = $('list');
  if (!list.length) {
    const emptyText = query ? '没有找到符合「' + esc(query) + '」的邮件'
      : listFilter === 'unread' ? '没有未读邮件，都看完了'
      : listFilter === 'starred' ? '还没有星标邮件，点邮件右上角的 ☆ 就能标星'
      : '这个文件夹里还没有邮件';
    el.innerHTML = '<div class="empty"><div class="big" aria-hidden="true">✉</div>' + emptyText +
      (listFilter !== 'all' ? '<br><button type="button" class="link-btn clear-filter" data-clear-filter="1">清除筛选，看全部</button>' : '') + '</div>';
    return;
  }
  el.innerHTML = list.map((m) => {
    const meta = providerMeta((accountOf(m.accountId) || {}).provider);
    const f = splitFrom(m.from);
    const showTag = currentView.type !== 'account' || !!query;
    return '<div class="mail' + (m.seen ? '' : ' unread') + (keyOf(m) === selectedKey ? ' sel' : '') + '">' +
      '<button type="button" class="mail-open" data-mail="' + esc(m.accountId) + ':' + m.uid + '">' +
      '<span class="row1">' +
        (!m.seen ? '<span class="udot" aria-label="未读"></span>' : '') +
        '<span class="from">' + esc(f.name) + '</span>' +
        '<span class="time">' + esc(fmtDate(m.date)) + '</span>' +
      '</span>' +
      '<span class="subj">' + (showTag ? '<span class="tag ' + meta.cls + '">' + meta.tag + '</span>' : '') + '<span>' + esc(m.subject) + '</span></span>' +
      '<span class="prev">' + esc(f.addr || m.from) + '</span>' +
      '</button>' +
      '<button type="button" class="star-btn' + (m.flagged ? ' on' : '') + '" data-star-mail="' + esc(m.accountId) + ':' + m.uid + '" aria-pressed="' + (m.flagged ? 'true' : 'false') + '" title="' + (m.flagged ? '取消星标' : '加星标') + '">' + (m.flagged ? '★' : '☆') + '</button>' +
    '</div>';
  }).join('');
}

async function loadList() {
  try {
    if (currentView.type === 'unified') {
      baseList = await api.unifiedInbox();
      if (query) baseList = baseList.filter((m) => (m.subject + m.from).toLowerCase().includes(query.toLowerCase()));
    } else if (currentView.type === 'starred') {
      const all = await api.unifiedInbox();
      baseList = all.filter((m) => m.flagged);
      if (query) baseList = baseList.filter((m) => (m.subject + m.from).toLowerCase().includes(query.toLowerCase()));
    } else {
      if (query) baseList = await api.searchMail(currentView.accountId, query, currentFolderKey);
      else baseList = await api.listMail(currentView.accountId, currentFolderKey);
    }
  } catch (e) {
    $('list').innerHTML = '<div class="empty">拉取失败：' + esc(e.message || e) + '（其他账号不受影响，可点左上角「收信」重试）</div>';
    return;
  }
  // 全部收件箱是读缓存的，拉取失败不会抛错：如果列表是空的、又有账号处于
  // error，就把那个账号的真实错误显示出来，不要静默显示“还没有邮件”。
  if (!baseList.length && (currentView.type === 'unified' || currentView.type === 'starred')) {
    const bad = accounts.find((a) => a.status === 'error' && a.lastError);
    if (bad) {
      $('list').innerHTML = '<div class="empty">「' + esc(bad.name || bad.email) + '」收信失败：' + esc(bad.lastError) + '<br>可点左上角「收信」重试，其他账号不受影响。</div>';
      renderSide();
      renderRead();
      return;
    }
  }
  // 当前选中的邮件若不在新列表里，清空右侧
  if (selectedKey && !baseList.some((m) => keyOf(m) === selectedKey)) { currentMail = null; selectedKey = null; }
  renderSide();
  renderList();
  renderRead();
}

function folderForMail(m) {
  return currentView.type === 'account' ? currentFolderKey : 'INBOX';
}

async function openMail(m) {
  try {
    const full = await api.getMail(m.accountId, m.uid, folderForMail(m));
    currentMail = full;
    selectedKey = keyOf(m);
    renderList();
    renderRead();
    if (!m.seen) {
      await api.markMail(m.accountId, m.uid, true, folderForMail(m)).catch(() => {});
      m.seen = true;
      renderSide(); renderList();
    }
  } catch (e) { alert('打开邮件失败：' + (e.message || e)); }
}

/* ---------- 右栏：读信 ---------- */
function renderRead() {
  const pane = $('readPane');
  const m = currentMail;
  if (!m) {
    pane.innerHTML = '<div class="read-empty"><div><div style="font-size:44px" aria-hidden="true">✉</div><p>从左边选一封邮件打开</p></div></div>';
    return;
  }
  const meta = providerMeta((accountOf(m.accountId) || {}).provider);
  const initial = ((m.from || '?').trim()[0] || '?').toUpperCase();
  const inTrash = currentView.type === 'account' && currentFolderKey === 'Trash';
  const summary = baseList.find((x) => keyOf(x) === selectedKey);
  const flagged = summary ? summary.flagged : false;
  const seen = summary ? summary.seen : true;
  pane.innerHTML = '<div class="read-inner">' +
    '<div class="read-actions">' +
      '<button type="button" class="chip-btn" data-act="reply">↩ 回复</button>' +
      '<button type="button" class="chip-btn" data-act="forward">↪ 转发</button>' +
      '<button type="button" class="chip-btn" data-act="star">' + (flagged ? '★ 取消星标' : '☆ 星标') + '</button>' +
      '<button type="button" class="chip-btn" data-act="unread">' + (seen ? '标为未读' : '标为已读') + '</button>' +
      (inTrash
        ? '<button type="button" class="chip-btn danger" data-act="delete">彻底删除</button>'
        : '<button type="button" class="chip-btn danger" data-act="delete">⌫ 删除</button>') +
    '</div>' +
    '<h1>' + esc(m.subject) + '</h1>' +
    '<div class="sender">' +
      '<span class="avatar" style="background:' + meta.color + '">' + esc(initial) + '</span>' +
      '<div class="who"><div class="name">' + esc(m.from) + ' <span class="tag ' + meta.cls + '">' + meta.tag + '</span></div>' +
      '<div class="addr">' + esc(m.from) + '<br>发给 ' + esc(m.to) + '</div></div>' +
      '<div class="when">' + esc(fmtDate(m.date)) + '</div>' +
    '</div>' +
    '<div class="body">' + (m.html || '<pre style="white-space:pre-wrap">' + esc(m.text) + '</pre>') + '</div>' +
    ((m.attachments || []).length
      ? '<div class="attach"><h4>附件（' + m.attachments.length + '）</h4>' +
        m.attachments.map((a) => '<button type="button" class="file" data-file="' + esc(a.filename) + '" data-file-b64="' + esc(a.base64 || '') + '">' +
          '<span class="fic" aria-hidden="true">▭</span>' +
          '<span><span class="fname">' + esc(a.filename) + '</span><br><span class="fsize">' + Math.round((a.size || 0) / 1024) + ' KB</span></span>' +
          '<span class="dl">下载</span></button>').join('') + '</div>'
      : '') +
  '</div>';
}

/* ---------- 写信 ---------- */
const overlay = $('overlay');
function openCompose(prefill) {
  $('composeMsg').textContent = '';
  if (prefill) {
    $('composeTitle').textContent = prefill.title || '写邮件';
    if (prefill.accountId) $('cFrom').value = prefill.accountId;
    $('cTo').value = prefill.to || '';
    $('cCc').value = prefill.cc || '';
    $('cSubject').value = prefill.subject || '';
    $('cBody').value = prefill.body || '';
  } else {
    $('composeTitle').textContent = '写邮件';
    $('cTo').value = ''; $('cCc').value = ''; $('cSubject').value = ''; $('cBody').value = '';
  }
  overlay.classList.add('open');
  setTimeout(() => $(prefill && prefill.to ? 'cBody' : 'cTo').focus(), 60);
}
function closeCompose() { overlay.classList.remove('open'); }

/* ---------- 账号管理：列表 / 编辑 / 添加都在同一个弹窗里 ---------- */
const manageOverlay = $('manageOverlay');
let selectedProvider = 'gmail';

function openManageAccounts() { renderManageList(); manageOverlay.classList.add('open'); }
function closeManageAccounts() { manageOverlay.classList.remove('open'); }

function renderManageList() {
  const body = $('manageBody');
  body.innerHTML = accounts.map((a) => {
    const meta = providerMeta(a.provider);
    return '<div class="manage-item">' +
      '<div class="manage-top">' +
        '<span class="acct-badge ' + meta.cls + '">' + meta.badge + '</span>' +
        '<span class="manage-meta"><span class="manage-name">' + esc(a.name) + '</span><br>' +
        '<span class="manage-addr">' + esc(a.email) + ' · ' + esc(statusText[a.status] || a.status) + (a.hasPassword ? '' : ' · 未填密码') + '</span></span>' +
        '<button type="button" class="mini-btn" data-manage-edit="' + a.id + '">编辑</button>' +
        '<button type="button" class="mini-btn danger" data-manage-delete="' + a.id + '">删除</button>' +
      '</div>' +
      '<div class="manage-interval"><label for="interval-' + a.id + '">收信间隔</label>' +
        '<select id="interval-' + a.id + '" data-manage-interval="' + a.id + '">' + intervalOptionsHtml(intervalMinutes(a.pollSeconds)) + '</select>' +
      '</div>' +
      '<div data-manage-confirm-slot="' + a.id + '"></div>' +
    '</div>';
  }).join('') +
  '<button type="button" class="manage-add-btn" data-manage-add="1">＋ 添加账号</button>';
}

// 隐去 Electron 的 IPC 包装，表单只显示可以处理的授权错误。
function oauthErrorMessage(error) {
  return String(error.message || error).replace(/^Error invoking remote method 'oauth:google-start': (?:Error: )?/, '');
}

function renderManageEdit(id) {
  const a = accountOf(id);
  const body = $('manageBody');
  body.innerHTML =
    '<button type="button" class="link-btn manage-back" data-manage-back="1">← 返回账号列表</button>' +
    '<form id="editAccountForm" data-account="' + a.id + '">' +
      '<div class="manage-top" style="margin-top:14px">' +
        '<span class="acct-badge ' + providerMeta(a.provider).cls + '">' + providerMeta(a.provider).badge + '</span>' +
        '<span class="manage-meta"><span class="manage-name">' + esc(a.name) + '</span><br>' +
        '<span class="manage-addr">' + esc(a.email) + '</span></span>' +
      '</div>' +
      '<label class="form-field"><span>账号名称</span>' +
        '<input id="editName" type="text" aria-label="账号名称" value="' + esc(a.name) + '" autocomplete="off"></label>' +
      '<label class="form-field"><span>邮箱地址</span>' +
        '<input id="editEmail" type="email" aria-label="邮箱地址" value="' + esc(a.email) + '" autocomplete="off"></label>' +
      '<label class="form-field"><span>授权码 / 密码</span>' +
        '<input id="editCode" type="password" aria-label="授权码" placeholder="留空表示不修改" autocomplete="off"></label>' +
      (a.authType === 'oauth2'
        ? '<div id="editOauthRow">' +
          '<label class="form-field"><span>OAuth Client ID</span><input id="editOauthId" type="text" value="' + esc(a.oauthClientId || (a.provider === 'gmail' ? BUILTIN_GOOGLE_OAUTH.clientId : '')) + '" autocomplete="off"></label>' +
          '<label class="form-field"><span>OAuth Client Secret</span><input id="editOauthSecret" type="password" placeholder="Client ID 未修改时可留空" autocomplete="off"></label>' +
          '<button class="btn" type="button" id="editReauthBtn" style="margin:4px 0 10px">重新授权（浏览器）</button> ' +
          '<span class="form-hint" id="editReauthStatus" style="display:inline"></span>' +
          '</div>' : '') +
      '<label class="form-field form-check"><input id="editTlsInsecure" type="checkbox"' + (a.tlsInsecure ? ' checked' : '') + '> <span>证书验证失败时仍连接（网络经过代理/中转、收信报证书错误时才勾；会降低安全性，只对这个账号生效）</span></label>' +
      '<label class="form-field"><span>收信间隔</span>' +
        '<select id="editInterval" aria-label="收信间隔">' + intervalOptionsHtml(intervalMinutes(a.pollSeconds)) + '</select></label>' +
      '<p class="form-error" id="editError" role="alert"></p>' +
      '<div class="modal-actions">' +
        '<button class="btn" type="button" data-manage-back="1">取消</button>' +
        '<button class="btn primary" type="submit">保存修改</button>' +
      '</div>' +
    '</form>';
  pendingOAuth = null;
  const reauthBtn = $('editReauthBtn');
  if (reauthBtn) reauthBtn.addEventListener('click', async () => {
    const status = $('editReauthStatus');
    const err = $('editError');
    const clientId = $('editOauthId').value.trim();
    let clientSecret = $('editOauthSecret').value.trim();
    // 旧账号缺少 Client ID 时，只为内置 Client ID 补同一套内置凭据。
    if (a.provider === 'gmail' && !a.oauthClientId && clientId === BUILTIN_GOOGLE_OAUTH.clientId && !clientSecret) {
      clientSecret = BUILTIN_GOOGLE_OAUTH.clientSecret;
    }
    if (!clientId || isMixedOAuthPair(clientId, clientSecret)) { err.textContent = '请填写同一个 Google 桌面应用的 Client ID 和 Client Secret。'; return; }
    const form = reauthBtn.form;
    pendingOAuth = null;
    reauthBtn.disabled = true;
    if (status) status.textContent = '已打开浏览器，请在浏览器里登录并同意授权…';
    err.textContent = '';
    try {
      const result = await api.startGoogleOAuth({ accountId: a.id, clientId, clientSecret, loginHint: $('editEmail').value.trim() });
      if (!form.isConnected) return;
      pendingOAuth = result;
      if (status) status.textContent = '已重新授权 ✓，点「保存修改」生效';
    } catch (ex) {
      if (status) status.textContent = '';
      err.textContent = '授权失败：' + oauthErrorMessage(ex);
    } finally { reauthBtn.disabled = false; }
  });
  setTimeout(() => $('editName').focus(), 60);
}

function providerGridHtml() {
  const items = [
    { id: 'gmail', name: 'Gmail', desc: 'Google 邮箱', badge: 'G', color: '#d93025', ph: 'name@gmail.com' },
    { id: 'qq', name: 'QQ 邮箱', desc: 'qq.com', badge: 'Q', color: '#0b84d6', ph: 'name@qq.com' },
    { id: '163', name: '网易 163', desc: '163.com', badge: '163', color: '#c81623', ph: 'name@163.com' },
    { id: '126', name: '网易 126', desc: '126.com', badge: '126', color: '#c81623', ph: 'name@126.com' },
    { id: 'custom', name: '自定义 IMAP', desc: '其他邮箱服务', badge: '@', color: '#6d5cff', ph: 'name@example.com' },
  ];
  return items.map((p) => '<button class="provider' + (p.id === selectedProvider ? ' selected' : '') + '" type="button" data-provider="' + p.id + '" aria-pressed="' + (p.id === selectedProvider ? 'true' : 'false') + '">' +
    '<span class="p-badge" style="background:' + p.color + '">' + p.badge + '</span>' +
    '<span><span class="p-name">' + p.name + '</span><br><span class="p-desc">' + p.desc + '</span></span></button>').join('');
}
function providerPlaceholder() {
  return { gmail: 'name@gmail.com', qq: 'name@qq.com', '163': 'name@163.com', '126': 'name@126.com', custom: 'name@example.com' }[selectedProvider] || 'name@example.com';
}
function setProvider(p) {
  selectedProvider = p;
  document.querySelectorAll('#providerGrid .provider').forEach((b) => {
    const on = b.getAttribute('data-provider') === p;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const imapFields = $('imapFields');
  if (imapFields) imapFields.hidden = (p !== 'custom');
  const email = $('addEmail');
  if (email) email.placeholder = providerPlaceholder();
  const hint = $('addHint');
  if (hint) {
    const pr = presets.find((x) => x.id === p);
    hint.textContent = pr ? pr.authHint : '';
  }
  const authSel = $('addAuthtype');
  const authRow = $('addAuthtypeRow');
  if (authRow) authRow.hidden = (p === 'gmail'); // Gmail 不出现“登录方式”选择，默认就是浏览器授权登录
  if (authSel) {
    if (p === 'gmail') { authSel.value = 'oauth2'; }
    else {
      const pr = presets.find((x) => x.id === p);
      const allowOAuth = pr && pr.authTypes && pr.authTypes.includes('oauth2');
      authSel.querySelector('option[value="oauth2"]').disabled = !allowOAuth;
      if (!allowOAuth && authSel.value === 'oauth2') { authSel.value = 'password'; }
    }
    toggleAddAuthRows();
  }
  const err = $('addError');
  if (err) err.textContent = '';
}
function toggleAddAuthRows() {
  const isOAuth = $('addAuthtype') && $('addAuthtype').value === 'oauth2';
  if ($('addPasswordRow')) $('addPasswordRow').hidden = !!isOAuth;
  if ($('addOauthRow')) $('addOauthRow').hidden = !isOAuth;
  $('googleAuthBtn').textContent = isOAuth && !$('addOauthRefresh').value.trim() ? '授权并添加' : '添加并收信';
}

// 自定义 Client ID 不能搭配应用预填的内置密钥。
function isMixedOAuthPair(clientId, clientSecret) {
  return clientId !== BUILTIN_GOOGLE_OAUTH.clientId && clientSecret === BUILTIN_GOOGLE_OAUTH.clientSecret;
}
function renderManageAdd() {
  const body = $('manageBody');
  body.innerHTML =
    '<button type="button" class="link-btn manage-back" data-manage-back="1">← 返回账号列表</button>' +
    '<form id="addForm" aria-label="添加账号">' +
      '<div class="provider-grid" id="providerGrid" role="group" aria-label="邮箱类型">' + providerGridHtml() + '</div>' +
      '<p class="form-hint" id="addHint"></p>' +
      '<label class="form-field"><span>显示名称</span>' +
        '<input id="addName" type="text" placeholder="如：工作 Gmail" autocomplete="off"></label>' +
      '<label class="form-field"><span>邮箱地址</span>' +
        '<input id="addEmail" type="email" placeholder="' + providerPlaceholder() + '" autocomplete="off"></label>' +
      '<div id="addAuthtypeRow"><label class="form-field"><span>登录方式</span>' +
        '<select id="addAuthtype"><option value="password">密码 / 授权码（QQ、网易用授权码）</option><option value="oauth2">OAuth2（仅 Gmail 推荐）</option></select></label></div>' +
      '<div id="addPasswordRow"><label class="form-field"><span>密码 / 授权码</span>' +
        '<input id="addCode" type="password" placeholder="QQ、网易填授权码；Gmail 填应用专用密码" autocomplete="off"></label></div>' +
      '<div class="imap-grid" id="imapFields" hidden>' +
        '<label class="form-field"><span>IMAP 服务器</span>' +
          '<input id="addServer" type="text" placeholder="imap.example.com" autocomplete="off"></label>' +
        '<label class="form-field"><span>端口</span>' +
          '<input id="addPort" type="number" value="993" min="1" max="65535"></label>' +
      '</div>' +
      '<label class="form-field"><span>收信间隔</span>' +
        '<select id="addInterval">' + intervalOptionsHtml(5) + '</select></label>' +
      '<details class="account-advanced" id="addAdvanced"><summary>高级设置</summary>' +
        '<div id="addOauthRow" hidden>' +
          '<p class="form-hint">使用自定义 OAuth 时，请同时填写 Google Cloud 中同一个桌面应用的 Client ID 和 Client Secret。</p>' +
          '<label class="form-field"><span>OAuth Client ID</span><input id="addOauthId" type="text" placeholder="默认使用内置客户端" autocomplete="off"></label>' +
          '<label class="form-field"><span>OAuth Client Secret</span><input id="addOauthSecret" type="password" placeholder="默认使用内置密钥" autocomplete="off"></label>' +
          '<label class="form-field"><span>Refresh Token（可选）</span><input id="addOauthRefresh" type="password" placeholder="已有令牌时可手动填写" autocomplete="off"></label>' +
        '</div>' +
        '<label class="form-field form-check"><input id="addTlsInsecure" type="checkbox"> <span>证书验证失败时仍连接（会降低安全性，仅对这个账号生效）</span></label>' +
      '</details>' +
      '<p class="form-hint" id="googleAuthStatus" role="status"></p>' +
      '<p class="form-error" id="addError" role="alert"></p>' +
      '<div class="modal-actions">' +
        '<button class="btn" type="button" data-manage-back="1">取消</button>' +
        '<button class="btn primary" type="submit" id="googleAuthBtn">授权并添加</button>' +
      '</div>' +
    '</form>';
  setProvider('gmail');
  $('addAuthtype').addEventListener('change', toggleAddAuthRows);
  $('addOauthRefresh').addEventListener('input', toggleAddAuthRows);
  setTimeout(() => $('addEmail').focus(), 60);
}
async function handleAddAccount(e) {
  e.preventDefault();
  const email = $('addEmail').value.trim();
  const code = $('addCode').value.trim();
  const server = $('addServer').value.trim();
  const port = $('addPort').value.trim();
  const err = $('addError');
  const form = e.target;
  const submit = $('googleAuthBtn');
  if (submit.disabled) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = '请填写正确的邮箱地址'; return; }
  if (accounts.some((a) => a.email.toLowerCase() === email.toLowerCase())) { err.textContent = '这个邮箱已经添加过了'; return; }
  const authType = $('addAuthtype').value;
  if (authType === 'password' && !code) { err.textContent = '请填写密码 / 授权码'; return; }
  if (selectedProvider === 'custom' && !server) { err.textContent = '请填写 IMAP 服务器地址'; return; }
  if (selectedProvider === 'custom' && !/^\d+$/.test(port)) { err.textContent = '端口要填数字，比如 993'; return; }
  const minutes = Number($('addInterval').value);
  const data = {
    provider: selectedProvider,
    name: $('addName').value.trim() || email,
    email, authType,
    password: code,
    pollSeconds: minutes * 60, // 0 = 手动收取
    tlsInsecure: $('addTlsInsecure') ? $('addTlsInsecure').checked : false,
  };
  if (selectedProvider === 'custom') data.imap = { host: server, port: Number(port), tls: true };
  const status = $('googleAuthStatus');
  submit.disabled = true;
  err.textContent = '';
  try {
    if (authType === 'oauth2') {
      const typedId = $('addOauthId').value.trim();
      const typedSecret = $('addOauthSecret').value.trim();
      const pair = selectedProvider === 'gmail' && !typedId && !typedSecret
        ? BUILTIN_GOOGLE_OAUTH : { clientId: typedId, clientSecret: typedSecret };
      if (!pair.clientId || !pair.clientSecret || isMixedOAuthPair(pair.clientId, pair.clientSecret)) {
        $('addAdvanced').open = true;
        err.textContent = '请同时填写同一个 Google 桌面应用的 Client ID 和 Client Secret。';
        return;
      }
      const refreshToken = $('addOauthRefresh').value.trim();
      if (refreshToken) {
        data.oauth = { ...pair, refreshToken };
      } else {
        status.textContent = '请在浏览器中登录并同意授权，完成后会自动添加账号。';
        const tokens = await api.startGoogleOAuth({ ...pair, loginHint: email });
        if (!form.isConnected) return;
        if (!tokens.refreshToken) throw new Error('Google 未返回可续期的令牌，请重新授权。');
        data.oauth = tokens;
      }
    }
    status.textContent = '正在添加账号…';
    await api.addAccount(data);
    if (!form.isConnected) return;
    toast('已添加「' + data.name + '」，正在收信');
    await refreshAccounts();
    renderManageList();
    if (currentView.type === 'unified' || currentView.type === 'starred') await loadList();
  } catch (ex) {
    if (!form.isConnected) return;
    status.textContent = '';
    const message = oauthErrorMessage(ex);
    if (message.includes('invalid_client')) $('addAdvanced').open = true;
    err.textContent = '添加失败：' + message;
  } finally { submit.disabled = false; }
}

/* ---------- 拖拽排序账号（顺序持久保存到 accounts.json） ---------- */
let dragAccountId = null;
function saveAccountOrder(ids) {
  return api.reorderAccounts(ids).then(async () => {
    await refreshAccounts();
    if (currentView.type === 'unified' || currentView.type === 'starred') await loadList();
    toast('账号顺序已保存，全部收件箱已按新顺序显示');
  }).catch((e) => toast('保存顺序失败：' + (e.message || e)));
}
function moveAccountTo(dragId, targetId, after) {
  if (!dragId || dragId === targetId) return;
  const ids = accounts.map((a) => a.id);
  const from = ids.indexOf(dragId);
  ids.splice(from, 1);
  const insert = ids.indexOf(targetId) + (after ? 1 : 0);
  ids.splice(insert, 0, dragId);
  saveAccountOrder(ids);
}

/* ---------- 事件 ---------- */
$('sideNav').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-nav]');
  if (!btn) return;
  currentView = { type: btn.getAttribute('data-nav') };
  listFilter = 'all';
  query = ''; $('search').value = '';
  currentMail = null; selectedKey = null;
  await loadList();
});
$('accounts').addEventListener('click', async (e) => {
  const chev = e.target.closest('[data-chev]');
  if (chev) {
    e.stopPropagation();
    chev.closest('.account').classList.toggle('closed');
    return;
  }
  const folderBtn = e.target.closest('[data-folder]');
  if (folderBtn) {
    currentView = { type: 'account', accountId: folderBtn.getAttribute('data-account') };
    currentFolderKey = folderBtn.getAttribute('data-folder');
    listFilter = 'all';
    query = ''; $('search').value = '';
    currentMail = null; selectedKey = null;
    renderSide();
    await loadList();
    return;
  }
  const head = e.target.closest('[data-acct-head]');
  if (head) {
    currentView = { type: 'account', accountId: head.getAttribute('data-acct-head') };
    currentFolderKey = 'INBOX';
    listFilter = 'all';
    query = ''; $('search').value = '';
    currentMail = null; selectedKey = null;
    renderSide();
    await loadList();
  }
});
$('list').addEventListener('click', async (e) => {
  const clearBtn = e.target.closest('[data-clear-filter]');
  if (clearBtn) { listFilter = 'all'; renderList(); return; }
  const starBtn = e.target.closest('[data-star-mail]');
  if (starBtn) {
    const [accountId, uid] = starBtn.getAttribute('data-star-mail').split(':');
    const m = baseList.find((x) => x.accountId === accountId && String(x.uid) === uid);
    if (!m) return;
    try {
      await api.flagMail(accountId, Number(uid), !m.flagged, folderForMail(m));
      m.flagged = !m.flagged;
      renderSide(); renderList(); renderRead();
      toast(m.flagged ? '已加星标' : '已取消星标');
    } catch (ex) { toast('标星失败：' + (ex.message || ex)); }
    return;
  }
  const btn = e.target.closest('[data-mail]');
  if (btn) {
    const [accountId, uid] = btn.getAttribute('data-mail').split(':');
    const m = baseList.find((x) => x.accountId === accountId && String(x.uid) === uid);
    if (m) openMail(m);
  }
});
document.querySelector('.filter-switch').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-filter]');
  if (!btn) return;
  listFilter = btn.getAttribute('data-filter');
  renderList();
});
$('readPane').addEventListener('click', async (e) => {
  const fileBtn = e.target.closest('[data-file]');
  if (fileBtn) {
    const r = await api.saveAttachment(fileBtn.getAttribute('data-file'), fileBtn.getAttribute('data-file-b64'));
    if (r.saved) toast('已保存到：' + r.path);
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn || !currentMail) return;
  const act = btn.getAttribute('data-act');
  const m = baseList.find((x) => keyOf(x) === selectedKey) || { accountId: currentMail.accountId, uid: currentMail.uid, flagged: false, seen: true };
  const folder = folderForMail(m);
  if (act === 'reply') {
    const from = currentMail.from.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
    openCompose({ title: '回复', accountId: currentMail.accountId, to: from ? from[0] : '', subject: 'Re: ' + currentMail.subject, body: '\n\n---- 原邮件 ----\n' + (currentMail.text || '') });
  } else if (act === 'forward') {
    openCompose({ title: '转发', accountId: currentMail.accountId, to: '', subject: 'Fw: ' + currentMail.subject, body: '\n\n---- 原邮件 ----\n发件：' + currentMail.from + '\n主题：' + currentMail.subject + '\n\n' + (currentMail.text || '') });
  } else if (act === 'star') {
    try {
      await api.flagMail(m.accountId, m.uid, !m.flagged, folder);
      m.flagged = !m.flagged;
      renderSide(); renderList(); renderRead();
      toast(m.flagged ? '已加星标' : '已取消星标');
    } catch (ex) { toast('标星失败：' + (ex.message || ex)); }
  } else if (act === 'unread') {
    try {
      await api.markMail(m.accountId, m.uid, !m.seen ? true : false, folder);
      m.seen = !m.seen;
      renderSide(); renderList(); renderRead();
    } catch (ex) { toast('标记失败：' + (ex.message || ex)); }
  } else if (act === 'delete') {
    if (!confirm(inTrashView() ? '彻底删除这封邮件？' : '删除这封邮件？会移到该账号的“已删除”文件夹。')) return;
    try {
      await api.deleteMail(m.accountId, m.uid, folder);
      currentMail = null; selectedKey = null;
      await loadList();
      toast(inTrashView() ? '已彻底删除' : '已移到「已删除」');
    } catch (ex) { toast('删除失败：' + (ex.message || ex)); }
  }
});
function inTrashView() { return currentView.type === 'account' && currentFolderKey === 'Trash'; }
$('search').addEventListener('input', (e) => {
  query = e.target.value.trim();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { currentMail = null; selectedKey = null; loadList(); }, 400);
});
$('markAllBtn').addEventListener('click', async () => {
  const unread = baseList.filter((m) => !m.seen);
  if (!unread.length) return;
  await Promise.allSettled(unread.map((m) => api.markMail(m.accountId, m.uid, true, folderForMail(m))));
  unread.forEach((m) => { m.seen = true; });
  if (listFilter === 'unread') listFilter = 'all';
  renderSide(); renderList();
  toast('当前列表已全部标为已读');
});
$('refreshBtn').addEventListener('click', async () => {
  const btn = $('refreshBtn');
  if (btn.classList.contains('busy')) return;
  btn.classList.add('busy');
  try {
    await api.startAll(); // 各账号重新拉取 INBOX（一个失败不影响其他）
    await loadList();
    toast('已收信');
  } catch (e) { toast('收信失败：' + (e.message || e)); }
  btn.classList.remove('busy');
});
$('composeBtn').addEventListener('click', () => openCompose());
$('composeClose').addEventListener('click', closeCompose);
overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCompose(); });
$('composeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const accountId = $('cFrom').value;
  if (!accountId) { $('composeMsg').textContent = '请先添加账号。'; return; }
  $('composeMsg').textContent = '发送中…';
  try {
    await api.sendMail(accountId, { to: $('cTo').value, cc: $('cCc').value, subject: $('cSubject').value, text: $('cBody').value });
    $('composeMsg').textContent = '已发送。';
    setTimeout(closeCompose, 600);
    await loadList();
  } catch (ex) { $('composeMsg').textContent = '发送失败：' + (ex.message || ex); }
});
$('draftBtn').addEventListener('click', async () => {
  await api.saveDraft({ accountId: $('cFrom').value, to: $('cTo').value, cc: $('cCc').value, subject: $('cSubject').value, body: $('cBody').value });
  $('composeMsg').textContent = '草稿已保存（本地草稿箱）。';
});

/* 账号管理弹窗事件 */
$('manageAccountsBtn').addEventListener('click', openManageAccounts);
$('manageClose').addEventListener('click', closeManageAccounts);
manageOverlay.addEventListener('click', (e) => { if (e.target === manageOverlay) closeManageAccounts(); });
$('manageBody').addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-manage-interval]');
  if (!sel) return;
  const id = sel.getAttribute('data-manage-interval');
  const minutes = Number(sel.value);
  try {
    await api.updateAccount(id, { pollSeconds: minutes * 60 });
    await refreshAccounts();
    toast('「' + accountOf(id).name + '」收信间隔已改为' + (minutes === 0 ? '手动收取' : '每 ' + minutes + ' 分钟'));
  } catch (ex) { toast('修改失败：' + (ex.message || ex)); }
});
$('manageBody').addEventListener('click', async (e) => {
  if (e.target.closest('[data-manage-add]')) { renderManageAdd(); return; }
  const providerBtn = e.target.closest('[data-provider]');
  if (providerBtn) { setProvider(providerBtn.getAttribute('data-provider')); return; }
  const editBtn = e.target.closest('[data-manage-edit]');
  if (editBtn) { renderManageEdit(editBtn.getAttribute('data-manage-edit')); return; }
  if (e.target.closest('[data-manage-back]')) { renderManageList(); return; }
  const delBtn = e.target.closest('[data-manage-delete]');
  if (delBtn) {
    const id = delBtn.getAttribute('data-manage-delete');
    const a = accountOf(id);
    const slot = document.querySelector('[data-manage-confirm-slot="' + id + '"]');
    document.querySelectorAll('[data-manage-confirm-slot]').forEach((s) => { s.innerHTML = ''; });
    if (slot) {
      slot.innerHTML = '<div class="manage-confirm">确定删除「' + esc(a.name) + '」（' + esc(a.email) + '）吗？该账号的本地配置会一并删除。' +
        '<div class="row"><button type="button" class="mini-btn danger" data-manage-confirm-delete="' + id + '">确认删除</button>' +
        '<button type="button" class="mini-btn" data-manage-cancel-delete="1">取消</button></div></div>';
    }
    return;
  }
  if (e.target.closest('[data-manage-cancel-delete]')) { renderManageList(); return; }
  const confirmBtn = e.target.closest('[data-manage-confirm-delete]');
  if (confirmBtn) {
    const delId = confirmBtn.getAttribute('data-manage-confirm-delete');
    const removed = accountOf(delId);
    try {
      await api.removeAccount(delId);
      if (currentView.accountId === delId) currentView = { type: 'unified' };
      currentMail = null; selectedKey = null;
      await refreshAccounts();
      await loadList();
      renderManageList();
      toast('已删除账号「' + removed.name + '」');
    } catch (ex) { toast('删除失败：' + (ex.message || ex)); }
  }
});
$('manageBody').addEventListener('submit', async (e) => {
  if (e.target.id === 'addForm') { handleAddAccount(e); return; }
  if (e.target.id !== 'editAccountForm') return;
  e.preventDefault();
  const id = e.target.getAttribute('data-account');
  const a = accountOf(id);
  const name = $('editName').value.trim();
  const email = $('editEmail').value.trim();
  const err = $('editError');
  if (!name) { err.textContent = '账号名称不能为空'; return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = '请填写正确的邮箱地址'; return; }
  if (accounts.some((x) => x.id !== id && x.email.toLowerCase() === email.toLowerCase())) { err.textContent = '这个邮箱已经被另一个账号用了'; return; }
  const minutes = Number($('editInterval').value);
  try {
    const patch = {
      name, email,
      password: $('editCode').value, // 留空 = 不修改
      pollSeconds: minutes * 60,
      tlsInsecure: $('editTlsInsecure') ? $('editTlsInsecure').checked : undefined,
    };
    if (a.authType === 'oauth2') {
      const clientId = $('editOauthId').value.trim();
      const clientSecret = $('editOauthSecret').value.trim();
      const originalId = a.oauthClientId || (a.provider === 'gmail' ? BUILTIN_GOOGLE_OAUTH.clientId : '');
      if (pendingOAuth) {
        if (clientId !== pendingOAuth.clientId || (clientSecret && clientSecret !== pendingOAuth.clientSecret)) {
          err.textContent = 'OAuth 凭据已修改，请重新授权后再保存。';
          return;
        }
        patch.oauth = pendingOAuth;
      } else if (clientId !== originalId || clientSecret) {
        err.textContent = '请重新授权后再保存 OAuth 凭据。';
        return;
      }
    }
    await api.updateAccount(id, patch);
    pendingOAuth = null;
    await refreshAccounts();
    await loadList();
    renderManageList();
    toast('账号「' + name + '」已保存');
  } catch (ex) { err.textContent = '保存失败：' + (ex.message || ex); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeCompose(); closeManageAccounts(); }
});

/* 拖拽排序：HTML5 拖放 + Alt+↑/↓ 键盘 */
const accountsEl = $('accounts');
accountsEl.addEventListener('dragstart', (e) => {
  const item = e.target.closest('.account');
  if (!item) return;
  dragAccountId = item.getAttribute('data-acct');
  item.classList.add('dragging');
  if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragAccountId); } catch (_) {} }
});
accountsEl.addEventListener('dragover', (e) => {
  if (!dragAccountId) return;
  const item = e.target.closest('.account');
  if (!item) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  accountsEl.querySelectorAll('.account').forEach((x) => x.classList.remove('drag-over'));
  if (item.getAttribute('data-acct') !== dragAccountId) item.classList.add('drag-over');
});
accountsEl.addEventListener('dragleave', (e) => {
  const item = e.target.closest('.account');
  if (item) item.classList.remove('drag-over');
});
accountsEl.addEventListener('drop', (e) => {
  if (!dragAccountId) return;
  const item = e.target.closest('.account');
  if (!item) return;
  e.preventDefault();
  const rect = item.getBoundingClientRect();
  const after = e.clientY > rect.top + rect.height / 2;
  const targetId = item.getAttribute('data-acct');
  const dragId = dragAccountId;
  dragAccountId = null;
  accountsEl.querySelectorAll('.account').forEach((x) => x.classList.remove('drag-over', 'dragging'));
  moveAccountTo(dragId, targetId, after);
});
accountsEl.addEventListener('dragend', () => {
  dragAccountId = null;
  accountsEl.querySelectorAll('.account').forEach((x) => x.classList.remove('drag-over', 'dragging'));
});
accountsEl.addEventListener('keydown', (e) => {
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const head = e.target.closest('[data-acct-head]');
  if (!head) return;
  e.preventDefault();
  const id = head.getAttribute('data-acct-head');
  const ids = accounts.map((a) => a.id);
  const i = ids.indexOf(id);
  const j = i + (e.key === 'ArrowDown' ? 1 : -1);
  if (j < 0 || j >= ids.length) return;
  const tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
  saveAccountOrder(ids);
});

// 主进程推送：某个账号状态变了 / 有新邮件
api.onAccountStatus(() => refreshAccounts());
// 代理状态推送：探测完成 / 重新探测后更新左栏底部的网络显示
if (api.onProxyStatus) api.onProxyStatus((p) => { proxyInfo = p; renderSide(); });
api.onMailUpdated((p) => {
  if (currentView.type === 'unified' || currentView.type === 'starred' || currentView.accountId === p.accountId) loadList();
  refreshAccounts();
});
// 点系统通知：回到全部收件箱，打开对应的那封邮件（主进程已把窗口显示出来）
api.onNotificationClick((p) => {
  currentView = { type: 'unified' };
  currentFolderKey = 'INBOX';
  query = '';
  const s = $('search'); if (s) s.value = '';
  loadList().then(() => {
    const m = baseList.find((x) => x.accountId === p.accountId && String(x.uid) === String(p.uid))
      || { accountId: p.accountId, uid: p.uid };
    openMail(m);
  });
});

/* ---------- 启动 ---------- */
(async () => {
  try {
    presets = await api.listPresets();
    prefs = await api.getPrefs();
  } catch (_) { prefs = {}; }
  applyTheme(prefs.theme || 'auto');
  applyNotifyToggle();
  try { proxyInfo = await api.getProxyStatus(); } catch (_) { proxyInfo = null; }
  await refreshAccounts();
  renderList();
  renderRead();
  await loadList();
})();
