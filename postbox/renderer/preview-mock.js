// preview-mock.js
// 仅在普通浏览器直接打开 renderer/index.html 时生效（Electron / Tauri 环境自动跳过）。
// 提供模拟账号、文件夹与邮件数据，方便快速预览和调整 HTML/CSS 界面，无需每次等待打包 exe。
(function () {
  'use strict';
  if (window.mailAPI || window.__TAURI_INTERNALS__) return;

  const PREFS_KEY = 'mailclient_preview_prefs';
  const loadPrefs = () => {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; }
    catch (_) { return {}; }
  };

  let closeCb = null;
  const mockAccounts = [
    {
      id: 'preview-gmail',
      name: 'yaojl',
      email: 'yaojl.go@gmail.com',
      provider: 'gmail',
      pollSeconds: 300,
      hasPassword: true,
      status: 'online',
      lastError: '',
    },
    {
      id: 'preview-qq',
      name: '工作邮箱',
      email: 'example@qq.com',
      provider: 'qq',
      pollSeconds: 300,
      hasPassword: true,
      status: 'online',
      lastError: '',
    },
  ];

  const mockMails = {
    'preview-gmail': {
      INBOX: [
        {
          accountId: 'preview-gmail',
          uid: 101,
          from: 'Instagram <notification@priority.instagram.com>',
          to: 'yaojl.go@gmail.com',
          subject: '看看 phuwintang 和其他 8 位用户分享的精彩动态',
          date: '2026-12-10T15:06:44Z',
          seen: false,
          flagged: false,
          snippet: '在动态中查看最新更新…',
          html: '<style>body{font-size:28px;margin:40px;}span{font-size:26px;}</style><div style="padding:16px;border-radius:12px;background:#fafafa;border:1px solid #eee;"><h2 style="margin-top:0;">Instagram 通知（预览样式隔离）</h2><p>外层标题栏和左侧字体不应受邮件内联 &lt;style&gt; 影响。</p><p><a href="https://example.com" target="_blank">点击测试外部链接打开</a></p></div>',
          text: 'Instagram 通知',
          attachments: [],
        },
        {
          accountId: 'preview-gmail',
          uid: 102,
          from: 'Google Play <googleplay-noreply@google.com>',
          to: 'yaojl.go@gmail.com',
          subject: 'Update to Google Play Developer Program',
          date: '2026-12-10T03:46:05Z',
          seen: true,
          flagged: true,
          snippet: 'Important policy updates for your developer account.',
          html: '<p>Hello Developer,</p><p>We are updating our Google Play Developer Program policies.</p>',
          text: 'Hello Developer, We are updating our Google Play Developer Program policies.',
          attachments: [{ filename: 'policy-summary.pdf', size: 49152, base64: '' }],
        },
      ],
      Sent: [
        {
          accountId: 'preview-gmail',
          uid: 201,
          from: 'yaojl <yaojl.go@gmail.com>',
          to: 'team@example.com',
          subject: 'Re: 界面预览测试',
          date: '2026-12-09T10:20:00Z',
          seen: true,
          flagged: false,
          snippet: '已收到，正在测试浏览器预览模式。',
          html: '<p>已收到，正在测试浏览器预览模式。</p>',
          text: '已收到，正在测试浏览器预览模式。',
          attachments: [],
        },
      ],
      Drafts: [],
      Trash: [],
    },
    'preview-qq': {
      INBOX: [
        {
          accountId: 'preview-qq',
          uid: 301,
          from: 'Docker APAC <no-reply@docker.com>',
          to: 'example@qq.com',
          subject: 'Missed Episode 1? Don\'t miss Episodes 2 & 3',
          date: '2026-12-10T11:03:34Z',
          seen: true,
          flagged: false,
          snippet: 'Join us for the upcoming AI Governance webinar.',
          html: '<p>Join us for the upcoming AI Governance webinar.</p>',
          text: 'Join us for the upcoming AI Governance webinar.',
          attachments: [],
        },
      ],
      Sent: [],
      Drafts: [],
      Trash: [],
    },
  };

  const findMail = (accountId, uid, folder) => {
    const acct = mockMails[accountId] || {};
    const list = acct[folder || 'INBOX'] || acct.INBOX || [];
    return list.find((m) => String(m.uid) === String(uid)) || null;
  };

  window.mailAPI = {
    listAccounts: async () => mockAccounts.map((a) => ({ ...a })),
    listPresets: async () => [
      { id: 'gmail', name: 'Gmail', authHint: '浏览器预览模式', authTypes: ['oauth2'] },
      { id: 'qq', name: 'QQ 邮箱', authHint: '浏览器预览模式', authTypes: ['password'] },
      { id: '163', name: '网易 163 邮箱', authHint: '浏览器预览模式', authTypes: ['password'] },
    ],
    addAccount: async () => ({}),
    removeAccount: async () => true,
    updateAccount: async () => ({}),
    reorderAccounts: async () => true,
    getPrefs: async () => loadPrefs(),
    setPrefs: async (patch) => {
      const next = { ...loadPrefs(), ...(patch || {}) };
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch (_) {}
      return next;
    },
    startGoogleOAuth: async () => ({}),
    startAccount: async () => ({}),
    stopAccount: async () => ({}),
    startAll: async () => true,
    stopAll: async () => true,
    onAccountStatus: () => () => {},
    getProxyStatus: async () => ({ status: 'ready', text: '浏览器预览模式（模拟数据）' }),
    onProxyStatus: () => () => {},
    listMail: async (accountId, folder) => ((mockMails[accountId] || {})[folder || 'INBOX'] || []).slice(),
    unifiedInbox: async () => {
      const all = [];
      for (const id of Object.keys(mockMails)) all.push(...(mockMails[id].INBOX || []));
      return all.sort((a, b) => new Date(b.date) - new Date(a.date));
    },
    getMail: async (accountId, uid, folder) => findMail(accountId, uid, folder),
    markMail: async (accountId, uid, seen, folder) => {
      const m = findMail(accountId, uid, folder);
      if (m) m.seen = !!seen;
      return true;
    },
    flagMail: async (accountId, uid, flagged, folder) => {
      const m = findMail(accountId, uid, folder);
      if (m) m.flagged = !!flagged;
      return true;
    },
    deleteMail: async () => true,
    searchMail: async () => [],
    listFolders: async () => [
      { key: 'INBOX', name: '收件箱', box: 'INBOX' },
      { key: 'Sent', name: '已发送', box: 'Sent' },
      { key: 'Drafts', name: '草稿箱', box: 'Drafts' },
      { key: 'Trash', name: '已删除', box: 'Trash' },
    ],
    sendMail: async () => ({ ok: true }),
    saveAttachment: async () => ({ saved: false }),
    openExternal: async (url) => { window.open(url, '_blank', 'noopener,noreferrer'); return true; },
    onMailUpdated: () => () => {},
    onNewMailNotify: () => () => {},
    onNotificationClick: () => () => {},
    listDrafts: async () => [],
    saveDraft: async () => ({}),
    deleteDraft: async () => true,
    openDataDir: async () => ({ ok: false }),
    getVersion: async () => 'preview',
    checkUpdate: async () => ({ hasUpdate: false }),
    installUpdate: async () => true,
    onCloseRequested: (cb) => { closeCb = cb; return () => {}; },
    hideToTray: async () => {},
    quitApp: async () => {},
  };

  document.addEventListener('DOMContentLoaded', () => {
    const closeBtn = document.getElementById('winClose');
    if (closeBtn) closeBtn.addEventListener('click', () => { if (closeCb) closeCb(); });
  });
})();
