// store.js
// 文件管理器的本地存取：数据存在 Electron userData 目录下的 data.json
//（Windows 上一般是 %APPDATA%/FileManager/data.json），不跟代码一起提交。
//
// 加密存储（2026-12-10 起）：data.json 落盘是密文，不是明文。
// 加密由主进程提供的 crypto 提供者负责：
//   - Windows：Electron safeStorage（DPAPI，跟当前 Windows 用户账号绑定），
//     打开应用自动解密，不用再输密码；换电脑/换账号打不开是正常的。
//   - 系统加密不可用时：AES-256-GCM + 存在 userData/key.bin 的本地随机密钥
//     （弱于 DPAPI，但落盘仍是密文，绝不静默存明文）。
// 文件格式：首行是信封头（FMDPAPI1 / FMAES1），后面是 base64 密文。
// 旧版明文 data.json：首次读取时正常读出并立即重写成密文（自动迁移）。
// 解密失败（如换了 Windows 账号）时 loadData 抛错，绝不回退到示例数据覆盖原文件。
// 偏好（深浅模式）存在同目录的 prefs.json（只有主题，不加密）。
'use strict';

const fs = require('fs');
const path = require('path');

const ENVELOPE_DPAPI = 'FMDPAPI1\n';
const ENVELOPE_AES = 'FMAES1\n';

// 首次打开的示例数据（和网页预览一致，明确是示例，可删可改）。
const SEED = {
  folders: [
    { id: 'f-config', name: '配置', system: false },
    { id: 'f-domain', name: '域名', system: false },
    { id: 'f-account', name: '账号密码', system: false },
    { id: 'f-uncat', name: '未分类', system: true },
  ],
  entries: [
    {
      id: 'e1', folderId: 'f-config', title: '示例配置 · 服务参数',
      content: 'server.port=8080\nserver.host=0.0.0.0\napp.name=demo\napp.debug=false',
      updated: '12月9日',
    },
    {
      id: 'e2', folderId: 'f-domain', title: 'example.com',
      content: '域名：example.com\n账号：demo_user\n密码：demo-password\n注册商：示例注册商\n到期：2027-01-01\nDNS：ns1.example.com / ns2.example.com',
      updated: '12月8日',
    },
    {
      id: 'e3', folderId: 'f-account', title: '示例账号',
      content: '地址：https://example.com/login\n账号：demo@example.com\n密码：demo-password\n备注：这是示例文件，点开即可改成你自己的账号。',
      updated: '12月9日',
    },
    {
      id: 'e4', folderId: 'f-config', title: '示例配置 · 数据库连接',
      content: '地址：localhost:3306\n账号：demo_user\n密码：demo-password\ndb.url=jdbc:mysql://localhost:3306/demo\ndb.pool.max=20',
      updated: '12月7日',
    },
    {
      id: 'e5', folderId: 'f-domain', title: 'api.example.com',
      content: '域名：api.example.com\n解析：A 记录指向示例服务器\nHTTPS：已开启',
      updated: '12月6日',
    },
  ],
};

function cloneSeed() {
  return JSON.parse(JSON.stringify(SEED));
}

function isValidData(raw) {
  return raw && Array.isArray(raw.folders) && Array.isArray(raw.entries);
}

class DataStore {
  // crypto: { mode, available, encrypt(plain)->string, decrypt(cipher)->string,
  //           backendOf(cipher)->'dpapi'|'aes'|null } —— 必须传，不传就抛错，
  // 绝不静默回退到明文存储。
  constructor(dir, crypto) {
    if (!crypto || typeof crypto.encrypt !== 'function' || typeof crypto.decrypt !== 'function') {
      throw new Error('DataStore 需要加密提供者（crypto），不提供就拒绝读写数据');
    }
    this.dir = dir;
    this.crypto = crypto;
    this.file = path.join(dir, 'data.json');
    this.prefsFile = path.join(dir, 'prefs.json');
    fs.mkdirSync(dir, { recursive: true });
  }

  loadPrefs() {
    try {
      const r = JSON.parse(fs.readFileSync(this.prefsFile, 'utf8'));
      return r && typeof r === 'object' ? r : {};
    } catch (_) { return {}; }
  }

  savePrefs(prefs) {
    const merged = { ...this.loadPrefs(), ...(prefs || {}) };
    fs.writeFileSync(this.prefsFile, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  }

  // 读数据：文件不存在或损坏时用示例数据（首次打开不为空），并立即写盘（加密）。
  // 密文文件解密失败时抛错（decrypt-failed / encryption-unavailable），
  // 调用方不得用示例数据覆盖原文件。
  loadData() {
    let rawText = null;
    try {
      rawText = fs.readFileSync(this.file, 'utf8');
    } catch (_) { /* 文件不存在：走 seed */ }
    if (rawText != null && rawText !== '') {
      if (rawText.startsWith(ENVELOPE_DPAPI) || rawText.startsWith(ENVELOPE_AES)) {
        const plain = this.crypto.decrypt(rawText); // 失败时抛错，不回退
        if (!plain) throw new Error('decrypt-failed');
        const data = JSON.parse(plain);
        if (!isValidData(data)) throw new Error('decrypt-failed');
        // 加密后端变了（如以前是本地密钥，现在能用 DPAPI）：重写成当前后端
        if (this.crypto.backendOf && this.crypto.backendOf(rawText) !== this.crypto.mode) {
          this.saveData(data);
        }
        return { folders: data.folders, entries: data.entries };
      }
      // 旧版明文文件：正常读出，立即重写成密文（自动迁移）
      try {
        const legacy = JSON.parse(rawText);
        if (isValidData(legacy)) {
          const data = { folders: legacy.folders, entries: legacy.entries };
          this.saveData(data);
          return data;
        }
      } catch (_) { /* 不是合法旧数据：走 seed */ }
    }
    const seed = cloneSeed();
    this.saveData(seed);
    return seed;
  }

  // 写数据：先加密，再写临时文件再改名，避免中途断电/崩溃写坏原文件。
  saveData(data) {
    const clean = {
      folders: Array.isArray(data.folders) ? data.folders : [],
      entries: Array.isArray(data.entries) ? data.entries : [],
      lockHash: typeof data.lockHash === 'string' ? data.lockHash : null,
      trash: data.trash && typeof data.trash === 'object' ? data.trash : { folders: [], entries: [] },
      todos: Array.isArray(data.todos) ? data.todos : [],
    };
    const cipher = this.crypto.encrypt(JSON.stringify(clean, null, 2)); // 失败时抛错，不写明文
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, cipher, 'utf8');
    fs.renameSync(tmp, this.file);
    return clean;
  }
}

module.exports = { DataStore, SEED, cloneSeed, ENVELOPE_DPAPI, ENVELOPE_AES };
