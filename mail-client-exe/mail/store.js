// mail/store.js
// 账号配置的本地存取。
// 文件位置：Electron 的 userData 目录下的 accounts.json（Windows 上一般是
// %APPDATA%/MailClient/accounts.json），不跟代码一起提交，不进打包产物。
// 密码处理：优先用 Electron 的 safeStorage 加密（Windows 上走 DPAPI，只有当前
// Windows 用户能解密）；如果 safeStorage 不可用（比如 Linux 测试环境），则退回
// Base64 混淆并在界面上明确提示“未加密，请勿把配置文件发给别人”。
// 草稿存在同目录的 drafts.json（v1 先做本地草稿，见 README 的“已知限制”）。
'use strict';

const fs = require('fs');
const path = require('path');

let safeStorage = null;
try {
  // main.js 里会把 electron 的 safeStorage 传进来；单元测试时没有，就走退回分支。
  safeStorage = require('electron').safeStorage;
} catch (_) { /* 非 Electron 环境（测试）时没有 safeStorage */ }

function setSafeStorage(s) { safeStorage = s; }

function encryptSecret(plain) {
  if (!plain) return { enc: '', method: 'none' };
  if (safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable()) {
    return { enc: safeStorage.encryptString(String(plain)).toString('base64'), method: 'safeStorage' };
  }
  // 退回：只是混淆，不是加密。界面会提示。
  return { enc: Buffer.from(String(plain), 'utf8').toString('base64'), method: 'base64-obfuscated' };
}

function decryptSecret(stored) {
  if (!stored || !stored.enc) return '';
  if (stored.method === 'safeStorage' && safeStorage && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(stored.enc, 'base64')); } catch (_) { return ''; }
  }
  if (stored.method === 'base64-obfuscated') {
    try { return Buffer.from(stored.enc, 'base64').toString('utf8'); } catch (_) { return ''; }
  }
  return '';
}

class AccountStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'accounts.json');
    this.draftsFile = path.join(dir, 'drafts.json');
    this.prefsFile = path.join(dir, 'prefs.json');
    fs.mkdirSync(dir, { recursive: true });
  }

  // 界面偏好（深浅模式等）：存在 prefs.json，重启还在；不含任何账号密码。
  loadPrefs() {
    try { const r = JSON.parse(fs.readFileSync(this.prefsFile, 'utf8')); return r && typeof r === 'object' ? r : {}; }
    catch (_) { return {}; }
  }
  savePrefs(prefs) {
    const merged = { ...this.loadPrefs(), ...prefs };
    fs.writeFileSync(this.prefsFile, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  }

  // 读出全部账号（密码已解密，仅在主进程内存里用，绝不原样发给渲染进程以外的任何地方）
  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return Array.isArray(raw) ? raw : [];
    } catch (_) { return []; }
  }

  // 保存全部账号（写盘前先把明文密码加密）
  save(accounts) {
    const toSave = accounts.map((a) => {
      const copy = { ...a };
      // 调用方传进来的是明文字段 password / oauth；这里统一转成加密存储格式。
      if (copy.password) { copy.passwordStore = encryptSecret(copy.password); delete copy.password; }
      if (copy.oauth && copy.oauth.refreshToken) {
        copy.oauthStore = encryptSecret(copy.oauth.refreshToken);
        copy.oauth = { ...copy.oauth, refreshToken: '' };
      }
      // accessToken 也加密存（有效期 1 小时，同样是凭据，不能明文落盘）
      if (copy.oauth && copy.oauth.accessToken) {
        copy.oauthAccessStore = encryptSecret(copy.oauth.accessToken);
        copy.oauth = { ...copy.oauth, accessToken: '' };
      }
      return copy;
    });
    fs.writeFileSync(this.file, JSON.stringify(toSave, null, 2), 'utf8');
    return toSave;
  }

  // 把存盘格式还原成运行格式（解密密码）
  static hydrate(stored) {
    const a = { ...stored };
    a.password = stored.passwordStore ? decryptSecret(stored.passwordStore) : (stored.password || '');
    if (stored.oauthStore) {
      a.oauth = { ...(stored.oauth || {}), refreshToken: decryptSecret(stored.oauthStore) };
    }
    if (stored.oauthAccessStore) {
      a.oauth = { ...(a.oauth || {}), accessToken: decryptSecret(stored.oauthAccessStore) };
    }
    a.passwordMethod = stored.passwordStore ? stored.passwordStore.method : 'none';
    return a;
  }

  loadDrafts() {
    try { const r = JSON.parse(fs.readFileSync(this.draftsFile, 'utf8')); return Array.isArray(r) ? r : []; }
    catch (_) { return []; }
  }
  saveDrafts(drafts) {
    fs.writeFileSync(this.draftsFile, JSON.stringify(drafts, null, 2), 'utf8');
  }
}

module.exports = { AccountStore, setSafeStorage, encryptSecret, decryptSecret };
