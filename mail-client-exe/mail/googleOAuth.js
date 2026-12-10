// mail/googleOAuth.js
// Gmail 浏览器授权（OAuth2，桌面应用 loopback 方式）：
//   1) 主进程在 127.0.0.1 上起一个临时本地服务，拼出 Google 授权地址，
//      用系统浏览器打开；用户在浏览器里登录 Google 账号并同意授权；
//   2) Google 把授权码重定向回 http://127.0.0.1:<端口>/?code=...，本地服务截获；
//   3) 用授权码向 oauth2.googleapis.com/token 换 access_token + refresh_token，
//      自动回填，不用用户手动复制粘贴。
// 注意：Google 要求每个应用有自己的 OAuth 客户端——本应用内置了
// MailClient 项目的桌面应用客户端（表单里可改，想用自己的也可以在
// Google Cloud Console 免费建一个项目、建“桌面应用”类型客户端再填进来）。
// 桌面应用类型允许任意 loopback（127.0.0.1）重定向地址，不用在控制台里逐个登记端口。
// 换令牌走代理：exchangeCode 可传 proxy（自动探测到的本机代理），
// 用户走中转上网时直连 oauth2.googleapis.com:443 会超时。
// 令牌只存在用户本地 accounts.json（refreshToken / accessToken 加密存储）。
'use strict';

const https = require('https');
const querystring = require('querystring');

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'oauth2.googleapis.com';
const SCOPE = 'https://mail.google.com/'; // IMAP + SMTP 收发信都要这个权限

// 拼授权地址：state 是随机串，回来时校验，防止跨站伪造。
function buildAuthUrl({ clientId, redirectUri, state, loginHint }) {
  const q = querystring.stringify({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline', // 要 refresh_token，必须 offline
    prompt: 'consent', // 每次都出同意页，保证能拿到 refresh_token
    state,
    ...(loginHint ? { login_hint: loginHint } : {}),
  });
  return GOOGLE_AUTH_URL + '?' + q;
}

// 用授权码换令牌。返回 { accessToken, refreshToken, expiresAt }。
// accessToken 有效 3600 秒，expiresAt 留 100 秒余量；refreshToken 长期有效。
// proxy：自动探测到的本机代理（{type,host,port}），有就走代理换令牌，
// 没有就直连——用户走中转上网时，直连 oauth2.googleapis.com:443 会超时。
function exchangeCode({ code, clientId, clientSecret, redirectUri, proxy }) {
  const body = querystring.stringify({
    code, client_id: clientId, client_secret: clientSecret,
    redirect_uri: redirectUri, grant_type: 'authorization_code',
  });
  const p = proxy
    ? require('./proxy').httpsPostViaProxy({
        hostname: GOOGLE_TOKEN_URL, path: '/token', body, proxy,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      })
    : postToken(body);
  return p.then((j) => {
    // Google 拒绝客户端凭据时，给出可操作的提示并保留错误码。
    if (j.error === 'invalid_client') {
      throw new Error('Google 拒绝了 OAuth 客户端凭据（invalid_client）。请在高级设置中填写同一个 Google 桌面应用的 Client ID 和 Client Secret，再重新授权。');
    }
    if (!j.access_token) throw new Error('换取令牌失败：' + JSON.stringify(j).slice(0, 200));
    return {
      accessToken: j.access_token,
      refreshToken: j.refresh_token || '',
      expiresAt: Date.now() + ((j.expires_in || 3600) - 100) * 1000,
    };
  });
}

function postToken(body) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: GOOGLE_TOKEN_URL, path: '/token', method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('Google 返回的不是 JSON：' + data.slice(0, 200))); }
      });
    });
    req.on('error', reject);
    req.write(body); req.end();
  });
}

module.exports = { buildAuthUrl, exchangeCode, SCOPE };
