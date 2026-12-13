// mail/mailer.js
// 发信（SMTP），按账号走各自的 SMTP 服务器。
// 密码方式：nodemailer 直接用账号的密码/授权码。
// OAuth2 方式（Gmail）：需要 accessToken；accessToken 过期时，用 refreshToken
// 向 Google 换新的（grant_type=refresh_token）。这里不内置任何 client_id /
// client_secret，用户在账号设置里填自己 Google Cloud 项目的 OAuth 凭据，
// 具体获取步骤见 README “Gmail OAuth2” 一节。
// 发完后把邮件追加保存到该账号的“已发送”文件夹（IMAP APPEND），这样
// 网页版邮箱里也能看到已发送记录。
'use strict';

// 启动提速：nodemailer 只在真正发信时才 require（约 80ms），不在模块加载时拖入。
const https = require('https');
const querystring = require('querystring');
const { getPreset } = require('./presets');

async function refreshGoogleAccessToken(oauth, proxy) {
  if (!oauth || !oauth.refreshToken || !oauth.clientId || !oauth.clientSecret) {
    throw new Error('OAuth2 缺少 refreshToken / clientId / clientSecret，请先在账号设置里填好');
  }
  const body = querystring.stringify({
    client_id: oauth.clientId, client_secret: oauth.clientSecret,
    refresh_token: oauth.refreshToken, grant_type: 'refresh_token',
  });
  // 有代理就走代理换 token（用户走中转上网时直连会 ETIMEDOUT），没有就直连。
  if (proxy) {
    const j = await require('./proxy').httpsPostViaProxy({
      hostname: 'oauth2.googleapis.com', path: '/token', body, proxy,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (j.access_token) return j.access_token;
    throw new Error('刷新 token 失败：' + JSON.stringify(j).slice(0, 200));
  }
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'oauth2.googleapis.com', path: '/token', method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { const j = JSON.parse(data); if (j.access_token) resolve(j.access_token); else reject(new Error('刷新 token 失败：' + data)); }
        catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body); req.end();
  });
}

// account 是解密后的运行态账号；saveToSent 是可选回调 (mailOptions, raw) => Promise
async function sendMail(account, { to, cc, subject, text, html, attachments }, saveToSent, proxy) {
  const nodemailer = require('nodemailer');
  const preset = getPreset(account.provider);
  const smtpCfg = { ...(account.smtp || preset.smtp) };
  let auth;
  if (account.authType === 'oauth2') {
    let accessToken = account.oauth && account.oauth.accessToken;
    if (!accessToken && account.oauth && account.oauth.refreshToken) {
      accessToken = await refreshGoogleAccessToken(account.oauth, proxy);
    }
    auth = { type: 'OAuth2', user: account.email, clientId: account.oauth.clientId, clientSecret: account.oauth.clientSecret, refreshToken: account.oauth.refreshToken, accessToken };
  } else {
    auth = { user: account.email, pass: account.password };
  }
  const transportOpts = {
    host: smtpCfg.host, port: smtpCfg.port, secure: smtpCfg.secure !== false,
    auth, connectionTimeout: 30000, greetingTimeout: 30000,
  };
  if (proxy) {
    // 发信也走代理：nodemailer 的 getSocket 钩子允许返回一条现成 socket，
    // 这里给它一条经代理连到 SMTP 服务器的 socket；465 端口它自己包 TLS。
    transportOpts.getSocket = (opts, cb) => {
      require('./proxy').createProxiedSocket({ host: smtpCfg.host, port: smtpCfg.port, proxy, timeoutMs: 15000 })
        .then((sock) => cb(null, { connection: sock }))
        .catch((e) => cb(e));
    };
  }
  const transporter = nodemailer.createTransport(transportOpts);
  const mailOptions = {
    from: account.name ? `"${account.name}" <${account.email}>` : account.email,
    to, cc: cc || undefined, subject: subject || '(无主题)',
    text: text || '', html: html || undefined,
    attachments: (attachments || []).map((a) => ({ filename: a.filename, path: a.path })),
  };
  const info = await transporter.sendMail(mailOptions);
  if (saveToSent) {
    try { await saveToSent(mailOptions); } catch (_) { /* 已发送保存失败不算发信失败 */ }
  }
  return { messageId: info.messageId, response: info.response };
}

module.exports = { sendMail, refreshGoogleAccessToken };
