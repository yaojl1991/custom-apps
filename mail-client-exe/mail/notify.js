// mail/notify.js
// 新邮件通知的去重逻辑（纯函数，不依赖 Electron，可单元测试）。
// 规则：
//   1) 首次见到某账号的列表时只建基线，不通知——避免第一次打开就把一堆旧邮件全弹一遍；
//   2) 之后每轮只对“以前没见过、且当前未读”的邮件通知，一封只通知一次（按 accountId:uid 去重）；
//   3) 已读（seen）的邮件不通知。
'use strict';

class NewMailTracker {
  constructor() {
    this.known = new Set(); // accountId:uid —— 已见过（基线或已通知过）
    this.baselined = new Set(); // accountId —— 已建过基线
  }

  // list: 该账号本轮的邮件摘要 [{ uid, seen, ... }]
  // 返回本轮真正新到的未读邮件（去重后）。
  check(accountId, list) {
    const fresh = [];
    if (!this.baselined.has(accountId)) {
      for (const m of list || []) this.known.add(accountId + ':' + m.uid);
      this.baselined.add(accountId);
      return fresh;
    }
    for (const m of list || []) {
      const key = accountId + ':' + m.uid;
      if (this.known.has(key)) continue;
      this.known.add(key);
      if (!m.seen) fresh.push(m);
    }
    return fresh;
  }

  reset() { this.known.clear(); this.baselined.clear(); }
}

// 通知文案截短（发件人/主题太长时截断，避免通知栏撑太长）。
function shortText(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + '…' : t;
}

module.exports = { NewMailTracker, shortText };
