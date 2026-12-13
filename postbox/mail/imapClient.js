// mail/imapClient.js
// 单个账号的 IMAP 客户端。
// 关键设计（对应“多账号同时接收”）：
//   每个账号一个独立的 Imap 连接 + 一个独立的轮询定时器，账号之间没有任何共享
//   的连接或定时器。一个账号断线/密码错/超时，只会把该账号标成 error 并按退避
//   时间重试，绝不会拖垮其他账号；新邮件到达时事件里自带 accountId，界面上
//   才能区分“这是哪个账号的邮件”。
// 收信策略（v1 求稳）：不依赖服务器 IDLE 推送，用“连接 + 定时轮询”
// （默认 60 秒，可在账号设置里改）。每轮只拉取最近的邮件和未读变化，
// 不会每次全量下载正文；点开一封邮件时才下载完整正文和附件信息。
'use strict';

// 启动提速：imap / mailparser 只在真正收信/读信时才 require，不在模块加载时
// 就拖入（mailparser 约 190ms、imap 约 10ms，且会连带读入 asar 里的大文件）。
// refreshGoogleAccessToken 也一样，只在需要刷新 token 时才 require mailer
// （mailer 会拖入 nodemailer，约 80ms）。
const EventEmitter = require('events');
const { getPreset } = require('./presets');

// 一封邮件在界面列表里的摘要。body 只在点开时才取，这里只留纯文本前 200 字做预览。
function headerToSummary(accountId, accountName, uid, flags, headerText) {
  const get = (name) => {
    const m = headerText.match(new RegExp(`^${name}:\\s*(.*)$`, 'im'));
    return m ? m[1].trim() : '';
  };
  const from = get('From');
  const subject = get('Subject') || '(无主题)';
  const dateRaw = get('Date');
  return {
    accountId, accountName, uid,
    from, to: get('To'), subject,
    date: dateRaw ? new Date(dateRaw).toISOString() : new Date().toISOString(),
    seen: flags.includes('\\Seen'),
    flagged: flags.includes('\\Flagged'), // 服务器星标，换设备也认
    flags: flags.slice(),
  };
}

class MailAccountClient extends EventEmitter {
  constructor(account, opts) {
    super();
    // account: { id, name, email, provider, authType, password, oauth, pollSeconds, imap, smtp }
    this.account = account;
    // proxyProvider: () => 当前自动探测到的代理（{type,host,port} 或 null），
    // 主进程传进来；测试时不传就是直连。IMAP / 换 token / 发信都走它。
    this.proxyProvider = (opts && opts.proxyProvider) || null;
    this.imap = null;
    this.connected = false;
    this.status = 'offline'; // offline | connecting | online | error
    this.lastError = '';
    this.currentFolder = 'INBOX';
    this.messages = new Map(); // uid -> 摘要（只缓存当前文件夹）
    this.folderMap = null; // 探测到的真实文件夹名 { INBOX, Sent, Drafts, Trash }
    this.pollTimer = null;
    this.retryTimer = null;
    this.retryDelayMs = 5000;
    this._connecting = null;
  }

  get id() { return this.account.id; }
  // pollSeconds === 0 表示手动收取（不启动轮询定时器）；非 0 时最少 15 秒。
  get pollSeconds() {
    const v = Number(this.account.pollSeconds);
    if (v === 0) return 0;
    return Math.max(15, v || 60);
  }

  setStatus(s, err) {
    this.status = s;
    if (err) this.lastError = String(err && err.message ? err.message : err);
    this.emit('status', { accountId: this.id, status: s, error: this.lastError });
  }

  // TLS 证书验证：默认严格（rejectUnauthorized: true）。
  // 只有账号显式开了 tlsInsecure 才放宽——针对用户网络经过代理/中转、
  // 中间设备换了证书导致 "unable to verify the first certificate" 的情况
  // （云电脑直连 imap.gmail.com:993 验证是通过的，说明 Gmail 真实证书链没问题）。
  // 放宽后连接不再验证服务器证书，存在中间人风险，只对这一个账号生效，
  // 默认不开，需要用户在账号设置里手动勾选。
  buildTlsOptions() {
    return { rejectUnauthorized: !this.account.tlsInsecure };
  }

  // OAuth2：连接前保证 accessToken 可用。token 快过期或没有时，用 refreshToken 换新的；
  // 换到后更新内存里的账号并触发 'tokens' 事件（主进程据此持久保存新 token）。
  // 密码方式直接返回，不走网络。
  async ensureFreshToken() {
    const o = this.account.oauth || {};
    if (this.account.authType !== 'oauth2') return null;
    if (o.accessToken && o.expiresAt && Date.now() < o.expiresAt - 60000) return o.accessToken;
    if (!o.refreshToken) return o.accessToken || null;
    const { refreshGoogleAccessToken } = require('./mailer');
    const proxy = this.proxyProvider ? this.proxyProvider() : null;
    const token = await refreshGoogleAccessToken(o, proxy);
    o.accessToken = token;
    o.expiresAt = Date.now() + 3500 * 1000; // Google 的 accessToken 有效 3600 秒，留 100 秒余量
    this.emit('tokens', { accountId: this.id });
    return token;
  }

  // ---- 连接 ----
  connect() {
    if (this._connecting) return this._connecting;
    if (this.connected && this.imap) return Promise.resolve();
    const preset = getPreset(this.account.provider);
    const imapCfg = { ...(this.account.imap || preset.imap) };
    const cfg = {
      user: this.account.email,
      password: this.account.authType === 'oauth2' && this.account.oauth
        ? this.account.oauth.accessToken || '' // OAuth2 时这里先用 accessToken；过期由发信/收信前的刷新逻辑处理（见 mailer.js 的说明）
        : this.account.password,
      host: imapCfg.host, port: imapCfg.port, tls: imapCfg.tls !== false,
      authTimeout: 30000, connTimeout: 30000, tlsOptions: this.buildTlsOptions(),
    };
    // Gmail OAuth2 需要走 XOAUTH2 机制；node-imap 支持 xoauth2 参数。
    if (this.account.authType === 'oauth2' && this.account.oauth) {
      cfg.xoauth2 = this.account.oauth.accessToken || '';
      delete cfg.password;
    }
    this.setStatus('connecting');
    const isTimeout = (e) => /ETIMEDOUT|ECONNREFUSED|ENOTFOUND|Timed out while connecting|Timed out while authenticating|Socket timed out/i.test(String(e && e.message ? e.message : e));
    const attemptConnect = async () => {
      // OAuth2 先换好新鲜 token 再连，否则拿过期 token 连会被拒。
      if (this.account.authType === 'oauth2' && this.account.oauth) {
        const fresh = await this.ensureFreshToken();
        if (fresh) cfg.xoauth2 = fresh;
      }
      // 有代理时起一个本机转发器：node-imap 正常直连 127.0.0.1:转发端口，
      // 转发器再经代理连真实服务器。不要直接把预连 socket 塞给 node-imap
      // （config.socket）：问候语会在 connect 事件前被 Parser 读掉，
      // _login() 被吞、30 秒后报“Timed out while authenticating”。
      // TLS 时 tlsOptions 加 servername: 真实域名，证书按真域名校验。
      // 转发器起不来就退回直连再试一次。
      const proxy = this.proxyProvider ? this.proxyProvider() : null;
      if (this._forwarder) { try { this._forwarder.close(); } catch (_) {} this._forwarder = null; }
      if (proxy) {
        try {
          const { startLocalForwarder } = require('./proxy');
          this._forwarder = await startLocalForwarder({ host: imapCfg.host, port: imapCfg.port, proxy, timeoutMs: 10000 });
          cfg.host = '127.0.0.1';
          cfg.port = this._forwarder.port;
          if (cfg.tls) cfg.tlsOptions = Object.assign({}, this.buildTlsOptions(), { servername: imapCfg.host });
        } catch (e) {
          this._forwarder = null; // 转发器失败：退回直连
        }
      }
      return new Promise((resolve, reject) => {
      const Imap = require('imap');
      const imap = new Imap(cfg);
      this.imap = imap;
      imap.once('ready', () => {
        this.connected = true;
        this.retryDelayMs = 5000;
        this.setStatus('online');
        this._connecting = null;
        resolve();
      });
      imap.once('error', (err) => {
        this.connected = false;
        this._connecting = null;
        this.setStatus('error', err);
        reject(err);
      });
      imap.once('end', () => { this.connected = false; if (this.status === 'online') this.setStatus('offline'); });
      try { imap.connect(); } catch (e) { this._connecting = null; this.setStatus('error', e); reject(e); }
      });
    };
    // 超时只重试一次（代理握手/TLS 慢时给一次机会），其他错误直接抛。
    this._connecting = (async () => {
      try { return await attemptConnect(); }
      catch (e) {
        if (!isTimeout(e)) throw e;
        await new Promise((r) => setTimeout(r, 1000));
        return attemptConnect(); // 重试时 attemptConnect 会重建转发器
      }
    })().catch((e) => {
      this._connecting = null;
      if (this._forwarder) { try { this._forwarder.close(); } catch (_) {} this._forwarder = null; }
      throw e;
    });
    return this._connecting;
  }

  disconnect() {
    this.stopPolling();
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    try { if (this.imap) this.imap.end(); } catch (_) {}
    this.imap = null; this.connected = false; this.setStatus('offline');
    if (this._forwarder) { try { this._forwarder.close(); } catch (_) {} this._forwarder = null; }
  }

  // 失败后只重试自己：退避 5s -> 10s -> 20s -> 30s 封顶，不影响其他账号。
  scheduleRetry() {
    if (this.retryTimer) return;
    const delay = this.retryDelayMs;
    this.retryDelayMs = Math.min(30000, this.retryDelayMs * 2);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.start().catch(() => this.scheduleRetry());
    }, delay);
  }

  async ensureConnected() {
    if (this.connected && this.imap) return;
    await this.connect();
  }

  // ---- 文件夹 ----
  // 先问服务器有哪些文件夹，再按预置名匹配；匹配不到就用预置名兜底（打开失败时再报给用户）。
  async resolveFolders() {
    if (this.folderMap) return this.folderMap;
    const preset = getPreset(this.account.provider);
    const map = { ...preset.folders };
    try {
      await this.ensureConnected();
      const boxes = await new Promise((resolve, reject) => {
        this.imap.getBoxes((err, boxes) => (err ? reject(err) : resolve(boxes)));
      });
      const names = [];
      let attrSent = null;
      let attrDrafts = null;
      let attrTrash = null;
      const walk = (obj, prefix) => {
        for (const [name, box] of Object.entries(obj || {})) {
          const full = prefix ? `${prefix}${box.delimiter || '/'}${name}` : name;
          names.push(full);
          const attribs = Array.isArray(box.attribs) ? box.attribs.map((a) => String(a).toLowerCase()) : [];
          if (!attrSent && attribs.includes('\\sent')) attrSent = full;
          if (!attrDrafts && attribs.includes('\\drafts')) attrDrafts = full;
          if (!attrTrash && attribs.includes('\\trash')) attrTrash = full;
          if (box.children) walk(box.children, full);
        }
      };
      walk(boxes, '');
      const find = (cands) => cands.find((c) => names.includes(c));
      map.Sent = attrSent || find(['[Gmail]/Sent Mail', '[Gmail]/已发送邮件', 'Sent Messages', 'Sent', '已发送']) || map.Sent;
      map.Drafts = attrDrafts || find(['[Gmail]/Drafts', '[Gmail]/草稿', 'Drafts', '草稿']) || map.Drafts;
      map.Trash = attrTrash || find(['[Gmail]/Trash', '[Gmail]/已删除邮件', 'Deleted Messages', 'Trash', '已删除']) || map.Trash;
      this._boxNames = names;
    } catch (_) { /* 探测失败不致命，用预置名继续 */ }
    this.folderMap = map;
    return map;
  }

  async openFolder(folderKey) {
    const map = await this.resolveFolders();
    const boxName = map[folderKey] || folderKey;
    await this.ensureConnected();
    await new Promise((resolve, reject) => {
      this.imap.openBox(boxName, false, (err) => (err ? reject(err) : resolve()));
    });
    this.currentFolder = folderKey;
    this.messages.clear();
    return boxName;
  }

  // ---- 拉取列表（最近 limit 封，按日期倒序）----
  async list(folderKey = 'INBOX', limit = 50) {
    try {
      await this.openFolder(folderKey);
      const uids = await new Promise((resolve, reject) => {
        this.imap.search(['ALL'], (err, results) => (err ? reject(err) : resolve(results || [])));
      });
      const slice = uids.slice(-limit);
      if (!slice.length) return [];
      const summaries = await this._fetchSummaries(slice);
      summaries.sort((a, b) => new Date(b.date) - new Date(a.date));
      for (const s of summaries) this.messages.set(s.uid, s);
      return summaries;
    } catch (err) {
      this.setStatus('error', err);
      this.scheduleRetry();
      throw err;
    }
  }

  _fetchSummaries(uids) {
    return new Promise((resolve, reject) => {
      const out = [];
      const f = this.imap.fetch(uids, { bodies: 'HEADER.FIELDS (FROM TO SUBJECT DATE)', struct: true });
      f.on('message', (msg, seqno) => {
        let uid = 0; let flags = []; let header = '';
        msg.on('body', (stream) => {
          let buf = '';
          stream.on('data', (c) => { buf += c.toString('utf8'); });
          stream.once('end', () => { header = buf; });
        });
        msg.once('attributes', (attrs) => { uid = attrs.uid; flags = attrs.flags || []; });
        msg.once('end', () => {
          out.push(headerToSummary(this.id, this.account.name || this.account.email, uid, flags, header));
        });
      });
      f.once('error', reject);
      f.once('end', () => resolve(out));
    });
  }

  // ---- 读一封完整邮件（含正文、附件清单）----
  async getFull(uid, folderKey = 'INBOX') {
    const { simpleParser } = require('mailparser');
    await this.openFolder(folderKey);
    const parsed = await new Promise((resolve, reject) => {
      const f = this.imap.fetch(uid, { bodies: '' });
      let done = false;
      f.on('message', (msg) => {
        msg.on('body', (stream) => {
          simpleParser(stream).then((p) => { if (!done) { done = true; resolve(p); } })
            .catch((e) => { if (!done) { done = true; reject(e); } });
        });
      });
      f.once('error', reject);
      f.once('end', () => { if (!done) reject(new Error('未取到该邮件')); });
    });
    return {
      accountId: this.id, accountName: this.account.name || this.account.email, uid,
      from: parsed.from ? parsed.from.text : '', to: parsed.to ? parsed.to.text : '',
      cc: parsed.cc ? parsed.cc.text : '', subject: parsed.subject || '(无主题)',
      date: parsed.date ? parsed.date.toISOString() : '',
      text: parsed.text || '', html: parsed.html || '',
      attachments: (parsed.attachments || []).map((a, i) => ({
        index: i, filename: a.filename || `附件${i + 1}`, contentType: a.contentType,
        size: a.size, content: a.content, // Buffer，只在主进程内存里，下载时才写盘
      })),
    };
  }

  // 星标：打/取消服务器 \Flagged 标记（效果图的星标，持久有效）。
  async flag(uid, flagged, folderKey = 'INBOX') {
    await this.openFolder(folderKey);
    await new Promise((resolve, reject) => {
      const fn = flagged ? this.imap.addFlags.bind(this.imap) : this.imap.delFlags.bind(this.imap);
      fn(uid, ['\\Flagged'], (err) => (err ? reject(err) : resolve()));
    });
    const m = this.messages.get(uid); if (m) m.flagged = flagged;
  }

  // ---- 标记 / 删除 ----
  async mark(uid, seen, folderKey = 'INBOX') {
    await this.openFolder(folderKey);
    await new Promise((resolve, reject) => {
      const fn = seen ? this.imap.addFlags.bind(this.imap) : this.imap.delFlags.bind(this.imap);
      fn(uid, ['\\Seen'], (err) => (err ? reject(err) : resolve()));
    });
    const m = this.messages.get(uid); if (m) m.seen = seen;
  }

  // 删除 = 移到“已删除”文件夹（各家叫法不同，resolveFolders 已处理），移不过去就打 \Deleted 标记。
  async remove(uid, folderKey = 'INBOX') {
    await this.openFolder(folderKey);
    const map = await this.resolveFolders();
    try {
      await new Promise((resolve, reject) => {
        this.imap.move(uid, map.Trash, (err) => (err ? reject(err) : resolve()));
      });
    } catch (_) {
      await new Promise((resolve, reject) => {
        this.imap.addFlags(uid, ['\\Deleted'], (err) => (err ? reject(err) : resolve()));
      });
      await new Promise((resolve) => this.imap.expunge(() => resolve()));
    }
    this.messages.delete(uid);
  }

  // ---- 搜索：先走服务器端 IMAP SEARCH，失败时退回本地缓存过滤 ----
  async search(keyword, folderKey = 'INBOX') {
    const kw = String(keyword || '').trim();
    if (!kw) return this.list(folderKey);
    try {
      await this.openFolder(folderKey);
      const uids = await new Promise((resolve, reject) => {
        this.imap.search([['OR', 'SUBJECT', kw, 'FROM', kw]], (err, r) => (err ? reject(err) : resolve(r || [])));
      });
      if (!uids.length) return [];
      const list = await this._fetchSummaries(uids.slice(-50));
      return list.sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (_) {
      const all = [...this.messages.values()];
      return all.filter((m) => (m.subject + m.from).toLowerCase().includes(kw.toLowerCase()));
    }
  }

  // ---- 轮询：每个账号独立的定时器 ----
  startPolling() {
    this.stopPolling();
    if (this.pollSeconds === 0) return; // 手动收取：不启动轮询定时器
    this.pollTimer = setInterval(() => {
      this.list(this.currentFolder || 'INBOX').then((list) => {
        this.emit('mail', { accountId: this.id, count: list.length, list });
      }).catch(() => { /* list() 内部已置 error 并安排重试，这里不抛 */ });
    }, this.pollSeconds * 1000);
    if (this.pollTimer.unref) this.pollTimer.unref();
  }
  stopPolling() { if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; } }

  async start() {
    await this.connect();
    await this.list('INBOX');
    this.startPolling();
  }
}

module.exports = { MailAccountClient };
