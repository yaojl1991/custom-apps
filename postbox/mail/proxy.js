// mail/proxy.js
// 代理（纯 Node，不依赖 Electron，可单测）：
//   * 用户上网走中转/代理时，浏览器能通 Google，但邮件客户端直连 Google
//     会超时（connect ETIMEDOUT ...:443 / :993）。所以 IMAP、SMTP、
//     令牌请求（oauth2.googleapis.com）都要走代理。
//   * 没有手动配置入口：只自动探测本机常用代理端口（Clash / V2Ray / SSR
//     常用端口），探测到就用，探测不到就直连/系统代理，不用用户填任何东西。
//   * 探测方法：对每个端口先试 HTTP CONNECT 到 oauth2.googleapis.com:443，
//     拿到 200 就是 HTTP 代理；再试 SOCKS5 握手 + CONNECT，通了就是
//     SOCKS5 代理。只通 TCP 不算（那可能只是个不相关的本地服务）。
//   * 系统代理（Windows 设置里的代理，浏览器用的也是它）优先：主进程用
//     Electron session.resolveProxy() 问出来，parseSystemProxyString 解析。
'use strict';

const net = require('net');
const tls = require('tls');
const https = require('https');

// Clash / V2Ray / SSR 本机常用端口（按常见程度排序，探测时按这个顺序优先）。
const COMMON_PROXY_PORTS = [7890, 7891, 7892, 7893, 10809, 10808, 1080, 1081, 10810, 8080, 8118, 2080];
const PROBE_TARGET_HOST = 'oauth2.googleapis.com';
const PROBE_TIMEOUT_MS = 500;

// ---- 解析 ----
// Electron session.resolveProxy() 返回如 'PROXY 127.0.0.1:7890'、
// 'SOCKS5 127.0.0.1:10808'、'DIRECT'，多条时用 ';' 分隔，取第一条非 DIRECT。
function parseSystemProxyString(str) {
  if (!str || typeof str !== 'string') return null;
  for (const part of str.split(';')) {
    const s = part.trim();
    if (!s || /^DIRECT$/i.test(s)) continue;
    const m = s.match(/^(PROXY|SOCKS5?|HTTP|HTTPS)\s+([^:]+):(\d+)$/i);
    if (m) {
      const kind = m[1].toUpperCase();
      return { type: kind.startsWith('SOCKS') ? 'socks5' : 'http', host: m[2], port: Number(m[3]) };
    }
  }
  return null;
}

// '127.0.0.1:7890' / 'http://127.0.0.1:7890' / 'socks5://127.0.0.1:10808'
function parseProxyString(s) {
  if (!s || typeof s !== 'string') return null;
  const m = s.trim().match(/^(?:(https?|socks5?):\/\/)?([^:]+):(\d+)$/i);
  if (!m) return null;
  return { type: (m[1] || 'http').toLowerCase().startsWith('socks') ? 'socks5' : 'http', host: m[2], port: Number(m[3]) };
}

function proxyLabel(p) {
  if (!p) return '直连';
  return (p.type === 'socks5' ? 'SOCKS5' : 'HTTP') + ' ' + p.host + ':' + p.port;
}

// ---- 底层：读满指定字节 ----
// 用 'readable' + socket.read(n)：read(n) 只取恰好 n 字节，多余的留在
// socket 内部缓冲里，后面交给 node-imap / TLS 用，不会丢。
// 注意不要用 'data' 监听 + socket.unshift() 推回去——实测 unshift 的数据
// 不会再触发后挂的 'data' 监听，会丢字节。
function readExact(socket, n, timeoutMs) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => { cleanup(); reject(new Error('代理握手超时')); }, timeoutMs);
    if (timer.unref) timer.unref();
    const cleanup = () => { clearTimeout(timer); socket.removeListener('readable', onReadable); socket.removeListener('error', onErr); socket.removeListener('close', onClose); };
    const tryRead = () => {
      const chunk = socket.read(n);
      if (chunk && chunk.length === n) { done = true; cleanup(); resolve(chunk); return true; }
      return false;
    };
    const onReadable = () => { if (!done) tryRead(); };
    const onErr = (e) => { if (!done) { done = true; cleanup(); reject(e); } };
    const onClose = () => { if (!done) { done = true; cleanup(); reject(new Error('代理连接被关闭')); } };
    socket.on('readable', onReadable);
    socket.once('error', onErr);
    socket.once('close', onClose);
    tryRead();
  });
}

// 读到 \r\n\r\n 为止的 HTTP 响应头（CONNECT 用）：一次读 1 字节，
// 读到分隔符就停，绝不多读——后面的字节还在 socket 内部缓冲里。
function readHttpHeaders(socket, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    let done = false;
    const timer = setTimeout(() => { cleanup(); reject(new Error('代理握手超时')); }, timeoutMs);
    if (timer.unref) timer.unref();
    const cleanup = () => { clearTimeout(timer); socket.removeListener('readable', onReadable); socket.removeListener('error', onErr); socket.removeListener('close', onClose); };
    const tryRead = () => {
      for (;;) {
        const chunk = socket.read(1);
        if (!chunk) return false;
        buf = Buffer.concat([buf, chunk]);
        if (buf.indexOf('\r\n\r\n') !== -1) {
          done = true; cleanup();
          resolve(buf.slice(0, buf.indexOf('\r\n\r\n')).toString());
          return true;
        }
        if (buf.length > 8192) { done = true; cleanup(); reject(new Error('代理响应头过长')); return true; }
      }
    };
    const onReadable = () => { if (!done) tryRead(); };
    const onErr = (e) => { if (!done) { done = true; cleanup(); reject(e); } };
    const onClose = () => { if (!done) { done = true; cleanup(); reject(new Error('代理连接被关闭')); } };
    socket.on('readable', onReadable);
    socket.once('error', onErr);
    socket.once('close', onClose);
    tryRead();
  });
}

function connectTcp(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, host);
    const timer = setTimeout(() => { sock.destroy(); reject(new Error('connect ETIMEDOUT ' + host + ':' + port)); }, timeoutMs);
    if (timer.unref) timer.unref();
    sock.once('connect', () => { clearTimeout(timer); resolve(sock); });
    sock.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

// HTTP 代理：CONNECT host:port，拿到 200 就返回已连通的 socket。
async function connectHttpProxy({ proxyHost, proxyPort, host, port, timeoutMs }) {
  const sock = await connectTcp(proxyHost, proxyPort, timeoutMs);
  try {
    sock.write(`CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\nProxy-Connection: keep-alive\r\n\r\n`);
    const head = await readHttpHeaders(sock, timeoutMs);
    const code = Number((head.split('\r\n')[0].match(/HTTP\/\d+(?:\.\d+)?\s+(\d+)/) || [])[1]);
    if (code !== 200) throw new Error('代理 CONNECT 被拒绝（HTTP ' + (code || '?') + '）');
    return sock;
  } catch (e) { try { sock.destroy(); } catch (_) {} throw e; }
}

// SOCKS5 代理：无账号密码握手 + CONNECT（域名方式）。
async function connectSocks5({ proxyHost, proxyPort, host, port, timeoutMs }) {
  const sock = await connectTcp(proxyHost, proxyPort, timeoutMs);
  try {
    sock.write(Buffer.from([0x05, 0x01, 0x00])); // 1 种认证方式：无认证
    const greet = await readExact(sock, 2, timeoutMs);
    if (greet[0] !== 0x05 || greet[1] !== 0x00) throw new Error('SOCKS5 代理不支持无认证方式');
    const hostBuf = Buffer.from(host, 'utf8');
    const req = Buffer.concat([
      Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf,
      Buffer.from([(port >> 8) & 0xff, port & 0xff]),
    ]);
    sock.write(req);
    const rep = await readExact(sock, 4, timeoutMs);
    if (rep[0] !== 0x05 || rep[1] !== 0x00) throw new Error('SOCKS5 CONNECT 被拒绝（code ' + rep[1] + '）');
    const atyp = rep[3];
    if (atyp === 0x01) await readExact(sock, 6, timeoutMs);       // IPv4 + 端口
    else if (atyp === 0x03) { const l = await readExact(sock, 1, timeoutMs); await readExact(sock, l[0] + 2, timeoutMs); }
    else if (atyp === 0x04) await readExact(sock, 18, timeoutMs); // IPv6 + 端口
    else throw new Error('SOCKS5 返回了不支持的地址类型');
    return sock;
  } catch (e) { try { sock.destroy(); } catch (_) {} throw e; }
}

// 建一条到目标 host:port 的 TCP 连接：有代理就走代理，没有就直连。
// proxy 为 null/undefined 时直连；代理连不上时抛错（调用方决定要不要直连重试）。
async function createProxiedSocket({ host, port, proxy, timeoutMs }) {
  const t = timeoutMs || 10000;
  if (!proxy) return connectTcp(host, port, t);
  if (proxy.type === 'socks5') return connectSocks5({ proxyHost: proxy.host, proxyPort: proxy.port, host, port, timeoutMs: t });
  return connectHttpProxy({ proxyHost: proxy.host, proxyPort: proxy.port, host, port, timeoutMs: t });
}

// 探测一个本机端口是不是能用的代理：HTTP CONNECT 通了就是 HTTP 代理，
// SOCKS5 握手通了就是 SOCKS5 代理；只通 TCP 不算（可能只是个不相关服务）。
async function probeProxyPort(port, host, timeoutMs) {
  const h = host || '127.0.0.1';
  const t = timeoutMs || PROBE_TIMEOUT_MS;
  try {
    const sock = await connectHttpProxy({ proxyHost: h, proxyPort: port, host: PROBE_TARGET_HOST, port: 443, timeoutMs: t });
    try { sock.destroy(); } catch (_) {}
    return { type: 'http', host: h, port };
  } catch (_) { /* 不是 HTTP 代理，再试 SOCKS5 */ }
  try {
    const sock = await connectSocks5({ proxyHost: h, proxyPort: port, host: PROBE_TARGET_HOST, port: 443, timeoutMs: t });
    try { sock.destroy(); } catch (_) {}
    return { type: 'socks5', host: h, port };
  } catch (_) { return null; }
}

// 并行探测常用端口，按 COMMON_PROXY_PORTS 的顺序优先，整体 1~2 秒内完成。
// 每个端口单独 500ms 超时；全部跑完后按优先级取第一个通的。
async function detectLocalProxy({ ports, host, timeoutMs } = {}) {
  const list = ports || COMMON_PROXY_PORTS;
  const results = await Promise.all(list.map((p) => probeProxyPort(p, host, timeoutMs).catch(() => null)));
  for (let i = 0; i < list.length; i++) if (results[i]) return results[i];
  return null;
}

// ---- 本地转发器（给 node-imap 用）----
// 为什么不用“建好代理 socket 直接塞给 node-imap”（config.socket）：
// 实测发现预连 socket 的问候语会在 node-imap 的 connect 事件之前就被
// Parser 读掉，那时 state 还是 'disconnected'，_login() 被吞掉、
// 之后再也没人触发登录，30 秒后报“Timed out while authenticating”。
// 直连没这问题（问候语到得晚），TLS 也没这问题（问候语在握手后才到），
// 但明文 IMAP 会中招。所以改成转发器：node-imap 像直连一样连本机
// 127.0.0.1:转发端口（时序完全正常），转发器再经代理连真实服务器。
// TLS 时调用方要在 tlsOptions 里加 servername: 真实域名，否则证书校验
// 会拿 127.0.0.1 去验 imap.gmail.com 的证书而失败。
// 返回 { port, close() }；转发器只接受本机连接。
function startLocalForwarder({ host, port, proxy, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const server = net.createServer((clientSock) => {
      createProxiedSocket({ host, port, proxy, timeoutMs: timeoutMs || 10000 }).then((target) => {
        clientSock.pipe(target);
        target.pipe(clientSock);
        target.on('error', () => { try { clientSock.destroy(); } catch (_) {} });
        clientSock.on('error', () => { try { target.destroy(); } catch (_) {} });
      }).catch(() => { try { clientSock.destroy(); } catch (_) {} });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      port: server.address().port,
      close: () => { try { server.close(); } catch (_) {} },
    }));
  });
}

// 经代理（或直连）发一个 HTTPS POST，返回解析后的 JSON。
// 令牌请求（oauth2.googleapis.com/token）走这里：先 CONNECT 建隧道，
// 再在隧道上做 TLS，最后用自定义 Agent 把现成 TLS socket 交给 https.request。
async function httpsPostViaProxy({ hostname, path, body, headers, proxy, tlsOptions, timeoutMs }) {
  const t = timeoutMs || 15000;
  const raw = await createProxiedSocket({ host: hostname, port: 443, proxy, timeoutMs: t });
  const tlsSock = tls.connect({ socket: raw, servername: hostname, ...(tlsOptions || {}) });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { try { tlsSock.destroy(); } catch (_) {} reject(new Error('connect ETIMEDOUT ' + hostname + ':443')); }, t);
    if (timer.unref) timer.unref();
    tlsSock.once('secureConnect', () => { clearTimeout(timer); resolve(); });
    tlsSock.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
  class TunnelAgent extends https.Agent {
    createConnection(_opts, cb) { cb(null, tlsSock); }
  }
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: hostname, path, method: 'POST', agent: new TunnelAgent({ keepAlive: false }),
      headers: { ...(headers || {}), 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('服务器返回的不是 JSON：' + data.slice(0, 200))); }
      });
    });
    const timer = setTimeout(() => { req.destroy(new Error('请求超时')); }, t);
    if (timer.unref) timer.unref();
    req.on('error', (e) => { clearTimeout(timer); reject(e); });
    req.on('response', () => clearTimeout(timer));
    req.write(body);
    req.end();
  });
}

module.exports = {
  COMMON_PROXY_PORTS, PROBE_TARGET_HOST, PROBE_TIMEOUT_MS,
  parseSystemProxyString, parseProxyString, proxyLabel,
  connectHttpProxy, connectSocks5, createProxiedSocket,
  probeProxyPort, detectLocalProxy, httpsPostViaProxy, startLocalForwarder,
};
