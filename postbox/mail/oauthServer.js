// mail/oauthServer.js
// Gmail 浏览器授权的 loopback 临时服务（不依赖 Electron 主进程，可单测）：
//   1) 在 127.0.0.1 上起一个临时本地服务，拼出 Google 授权地址，调用
//      openUrl（主进程里是 shell.openExternal，即系统浏览器）打开；
//   2) Google 把授权码重定向回 http://127.0.0.1:<端口>/?code=...，服务截获
//      授权码，先回一个“正在完成授权”的页面（页面轮询
//      /oauth-status，等令牌换好后自己跳回应用）；
//   3) 用授权码换 access_token + refresh_token，成功后调 onWindow()
//      （主进程里是 showWindow(true)，把客户端窗口带到前台），
//      令牌通过 done 这个 Promise 返回；失败也调 onWindow()，让用户
//      回到客户端看到报错。
// 服务在令牌换好/失败/超时后才会关：换好后多留 15 秒，让成功页至少能
// 轮询到一次 done 再自己跳走；超时 5 分钟没完成就报错，不卡死。
'use strict';

const http = require('http');
const crypto = require('crypto');
const { oauthPage } = require('./oauthReturn');

const OAUTH_TIMEOUT_MS = 5 * 60 * 1000;
const CLOSE_GRACE_MS = 15 * 1000;

// 浏览器只在回调页面显示本次授权的结果。
function sendPage(res, statusCode, page) {
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(oauthPage(page));
}

function startOAuthServer({ clientId, clientSecret, loginHint, buildAuthUrl, exchangeCode, openUrl, onWindow, timeoutMs, proxyProvider }) {
  if (!clientId || !clientSecret) throw new Error('请先填写 OAuth Client ID 和 Client Secret（Google Cloud 项目里建“桌面应用”类型客户端）');
  const state = crypto.randomBytes(16).toString('hex');
  const status = { status: 'pending', message: '已拿到授权，正在换取令牌…' };
  let redirectUri = '';

  const done = new Promise((resolve, reject) => {
    let timeoutTimer;
    let exchanging = false;
    // 结果只写入一次，超时后才返回的换令牌结果也不会覆盖它。
    const finish = (err, tokens) => {
      if (status.status !== 'pending') return;
      status.status = err ? 'error' : 'done';
      status.message = err ? String(err.message || err).slice(0, 200) : '令牌已拿到，正在返回邮件客户端…';
      clearTimeout(timeoutTimer);
      setTimeout(() => server.close(), CLOSE_GRACE_MS).unref();
      if (typeof onWindow === 'function') { try { onWindow(); } catch (_) {} }
      if (err) reject(err);
      else resolve(tokens);
    };

    const server = http.createServer((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }).end(); return; }
      let u;
      try {
        u = new URL(req.url, 'http://127.0.0.1');
      } catch (_) {
        res.writeHead(400).end();
        return;
      }
      if (u.pathname === '/oauth-status') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(status));
        return;
      }
      // 图标请求、探测请求和旧页面回调不能改变本次授权的状态。
      if (u.pathname !== '/') { res.writeHead(404).end(); return; }
      const states = u.searchParams.getAll('state');
      if (states.length !== 1 || states[0] !== state) {
        sendPage(res, 400, { title: '此页面已失效', message: '请在刚打开的 Google 页面继续当前授权。', mode: 'error' });
        return;
      }
      if (status.status === 'error') {
        sendPage(res, 200, { message: status.message, mode: 'error' });
        return;
      }
      // 浏览器刷新时继续显示原结果，避免重复使用同一个授权码。
      if (exchanging) {
        sendPage(res, 200, { message: status.message, mode: 'pending' });
        return;
      }
      if (u.searchParams.get('error')) {
        const message = '你在 Google 页面拒绝或取消了授权。';
        sendPage(res, 200, { title: '授权已取消', message, mode: 'error' });
        finish(new Error(message));
        return;
      }
      const code = u.searchParams.get('code');
      if (!code) {
        const message = '没有收到授权码，请返回邮件客户端重新授权。';
        sendPage(res, 400, { message, mode: 'error' });
        finish(new Error(message));
        return;
      }
      exchanging = true;
      sendPage(res, 200, { message: status.message, mode: 'pending' });
      Promise.resolve().then(() => {
        const proxy = proxyProvider ? proxyProvider() : null;
        return exchangeCode({ code, clientId, clientSecret, redirectUri, proxy });
      }).then((tokens) => finish(null, tokens), (err) => finish(err || new Error('换取令牌失败，请重新授权。')));
    });
    server.on('error', finish);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      redirectUri = `http://127.0.0.1:${port}`;
      Promise.resolve().then(() => openUrl(buildAuthUrl({ clientId, redirectUri, state, loginHint }))).catch((err) => {
        finish(new Error('打不开系统浏览器：' + (err.message || err)));
      });
      timeoutTimer = setTimeout(() => {
        finish(new Error('授权超时，请返回邮件客户端重新发起授权。'));
      }, timeoutMs || OAUTH_TIMEOUT_MS);
      if (timeoutTimer.unref) timeoutTimer.unref();
    });
  });

  return { get redirectUri() { return redirectUri; }, done };
}

module.exports = { startOAuthServer, OAUTH_TIMEOUT_MS };
