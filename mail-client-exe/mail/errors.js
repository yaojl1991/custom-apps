// mail/errors.js
// 账号报错翻译成人话（纯函数，可单测）：证书、连不上 Google、Gmail 登录被拒
// 三种最常见的失败，都在原文后面补一句“该去哪里处理”，不要只剩一行英文。
// proxyLabel 是自动探测到的代理状态（'直连' 或 'HTTP 127.0.0.1:7890' 之类），
// 用来告诉用户当前到底走了哪条路。
'use strict';

function friendlyAccountError(err, proxyLabelText) {
  const msg = String(err && err.message ? err.message : err);
  const proxy = proxyLabelText ? '（当前网络：' + proxyLabelText + '）' : '';
  if (/certificate/i.test(msg)) {
    return msg + '（证书验证失败：如网络经过代理/中转、中间设备换了证书，可在账号设置里开启「证书验证失败时仍连接」后重试；其他账号不受影响）' + proxy;
  }
  if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|Timed out while connecting|Timed out while authenticating|Socket timed out/i.test(msg)) {
    return msg + '（连不上 Google：你的网络走中转/代理，直连 Google 超时；请确认本地代理（Clash/V2Ray）在运行，或检查网络；应用启动时会自动探测本机常用代理端口' + proxy + '）';
  }
  if (/AUTHENTICATIONFAILED|Invalid credentials|Invalid login|AUTHENTICATION FAILED/i.test(msg)) {
    return msg + '（Gmail 登录被拒：请确认 Gmail 设置里已开启 IMAP（网页版 Gmail → 设置 → 转发和 POP/IMAP → 启用 IMAP），并确认授权的 Google 账号就是这个邮箱；也可以在账号设置里点「重新授权」）';
  }
  return msg;
}

function isTimeoutError(err) {
  const msg = String(err && err.message ? err.message : err);
  return /ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|Timed out while connecting|Timed out while authenticating|Socket timed out/i.test(msg);
}

module.exports = { friendlyAccountError, isTimeoutError };
