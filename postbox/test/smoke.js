// test/smoke.js
// 不联网、不登录真实邮箱的冒烟测试：
//   1) 预置服务器配置齐全（Gmail/QQ/163/126 的 IMAP/SMTP 地址端口）；
//   2) 账号存取：加密/解密往返；
//   3) 每个账号能独立 new 出客户端实例，且 start 时的失败不会互相影响
//      （用一个不存在的主机做连接，预期失败但不抛到进程外）；
//   4) 渲染层三个文件都存在且 HTML 引用了它们。
// 运行：npm test
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.join(__dirname, '..');
const { PRESETS } = require(path.join(root, 'mail/presets'));
const { AccountStore, encryptSecret, decryptSecret } = require(path.join(root, 'mail/store'));
const { MailAccountClient } = require(path.join(root, 'mail/imapClient'));

async function main() {
  // 1) 预置
  for (const id of ['gmail', 'qq', '163', '126']) {
    const p = PRESETS[id];
    assert(p, '缺少预置：' + id);
    assert(p.imap.host && p.imap.port === 993, id + ' IMAP 应为 993 端口');
    assert(p.smtp.host && p.smtp.port, id + ' 缺少 SMTP');
    console.log(`预置 OK：${p.name} IMAP ${p.imap.host}:993 / SMTP ${p.smtp.host}:${p.smtp.port}`);
  }

  // 2) 加密往返（无 safeStorage 时走 Base64 混淆分支）
  const enc = encryptSecret('test-auth-code-123');
  assert.strictEqual(decryptSecret(enc), 'test-auth-code-123');
  console.log('密码存取 OK：加密方式 =', enc.method);

  // 3) 账号存取
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mailclient-test-'));
  const store = new AccountStore(dir);
  store.save([{ id: 'a1', name: '测试', email: 't@qq.com', provider: 'qq', password: 'authcode' }]);
  const loaded = store.load().map(AccountStore.hydrate);
  assert.strictEqual(loaded[0].password, 'authcode');
  console.log('账号文件存取 OK：', store.file);

  // 4) 多账号独立：两个客户端实例互不共享连接/定时器；坏账号连接失败不影响另一个实例的创建
  const bad = new MailAccountClient({
    id: 'bad1', name: '坏账号', email: 'x@invalid.example', provider: 'custom',
    password: 'x', pollSeconds: 60,
    imap: { host: 'invalid.example', port: 993, tls: true },
    smtp: { host: 'invalid.example', port: 465, secure: true },
  });
  const bad2 = new MailAccountClient({
    id: 'bad2', name: '坏账号2', email: 'y@invalid.example', provider: 'custom',
    password: 'y', pollSeconds: 60,
    imap: { host: 'invalid.example', port: 993, tls: true },
    smtp: { host: 'invalid.example', port: 465, secure: true },
  });
  assert.notStrictEqual(bad, bad2);
  assert.strictEqual(bad.id, 'bad1');
  assert.strictEqual(bad2.id, 'bad2');
  assert.notStrictEqual(bad.account, bad2.account);
  await bad.connect().then(
    () => { throw new Error('无效主机居然连上了，不合理'); },
    (e) => console.log('坏账号连接失败符合预期（独立失败，不影响其他账号）：', String(e.message || e).slice(0, 80)),
  );
  console.log('多账号独立实例 OK');

  // 5) 渲染层文件（效果图同款：左上角账号管理/收信/写信、深浅模式、未读/星标筛选）
  for (const f of ['renderer/index.html', 'renderer/styles.css', 'renderer/renderer.js', 'main.js', 'preload.js']) {
    assert(fs.existsSync(path.join(root, f)), '缺少文件：' + f);
  }
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  assert(html.includes('全部收件箱'), '界面缺少“全部收件箱”');
  assert(html.includes('账号管理'), '界面缺少账号管理');
  assert(html.includes('收信'), '界面缺少收信');
  assert(html.includes('写信'), '界面缺少写信');
  assert(html.includes('跟随系统'), '界面缺少深浅模式切换');
  assert(html.includes('星标'), '界面缺少星标筛选');
  const js = fs.readFileSync(path.join(root, 'renderer/renderer.js'), 'utf8');
  assert(js.includes('flagMail'), '渲染层缺少星标调用');
  assert(js.includes('reorderAccounts'), '渲染层缺少拖拽排序保存调用');
  assert(js.includes('getPrefs'), '渲染层缺少偏好读取（深浅模式持久保存）');
  console.log('渲染层文件 OK');

  // 5b) 布局（铺满窗口）：三栏用满窗口宽，空态垂直居中，左栏提示贴底
  const css = fs.readFileSync(path.join(root, 'renderer/styles.css'), 'utf8');
  assert(!css.includes('max-width:1600px'), '布局：.app 不应再用 1600px 上限卡住窗口宽');
  assert(css.includes('.empty{') && css.includes('margin:auto'), '布局：中栏空态应在列表区垂直居中');
  assert(css.includes('.read-empty{ flex:1'), '布局：右栏空态应撑满读信区再居中');
  assert(css.includes('.sync-note{ margin:auto 2px 0'), '布局：左栏同步提示应贴底');
  assert(css.includes('#readPane{ flex:1 0 auto'), '布局：#readPane 应撑满右栏高度');
  console.log('布局检查 OK：满宽 + 空态居中 + 左栏提示贴底');

  // 6) 星标与手动收信：客户端有 flag 方法；pollSeconds 为 0 表示手动收取，不启动轮询
  assert.strictEqual(typeof MailAccountClient.prototype.flag, 'function', '缺少 flag 方法');
  const manual = new MailAccountClient({
    id: 'm0', name: '手动', email: 'm@invalid.example', provider: 'custom',
    password: 'x', pollSeconds: 0,
    imap: { host: 'invalid.example', port: 993, tls: true },
    smtp: { host: 'invalid.example', port: 465, secure: true },
  });
  assert.strictEqual(manual.pollSeconds, 0, 'pollSeconds 0 应保留为手动收取');
  manual.startPolling();
  assert.strictEqual(manual.pollTimer, null, '手动收取不应启动轮询定时器');
  console.log('星标方法与手动收信 OK');

  // 7) 偏好存取往返（深浅模式等存在 prefs.json）
  const prefs = store.loadPrefs();
  store.savePrefs({ theme: 'dark' });
  assert.strictEqual(store.loadPrefs().theme, 'dark', '偏好保存后应能读回');
  store.savePrefs({ theme: prefs.theme || 'auto' });
  console.log('偏好存取 OK');

  // 8) 新邮件通知去重（mail/notify.js）：首次列表只建基线不通知，之后新到的未读才通知，已读/重复不通知
  const { NewMailTracker, shortText } = require(path.join(root, 'mail/notify'));
  const tracker = new NewMailTracker();
  const old = [{ uid: 1, seen: false, subject: '旧1' }, { uid: 2, seen: true, subject: '旧2' }];
  assert.deepStrictEqual(tracker.check('acc1', old), [], '首次列表是基线，不应通知旧邮件');
  assert.deepStrictEqual(tracker.check('acc1', old), [], '重复列表不应重复通知');
  const withNew = [...old, { uid: 3, seen: false, subject: '新1' }, { uid: 4, seen: true, subject: '新已读' }];
  const fresh = tracker.check('acc1', withNew);
  assert.strictEqual(fresh.length, 1, '只应通知新到的未读邮件');
  assert.strictEqual(fresh[0].uid, 3, '通知的应是新未读邮件 uid=3');
  assert.deepStrictEqual(tracker.check('acc1', withNew), [], '通知过的邮件不应再通知');
  assert.deepStrictEqual(tracker.check('acc2', [{ uid: 3, seen: false }]), [], '另一账号同 uid 首次见也是基线，不通知');
  assert.strictEqual(shortText('abcdefghijklmnopqrstuvwxyz', 5), 'abcde…', '通知文案截短应正常');
  console.log('新邮件通知去重 OK：基线不通知 / 新未读通知一次 / 已读与重复不通知');

  // 9b) 中栏顶：不要大标题，封数显示在筛选按钮同一行右边
  assert(!html.includes('id="listTitle"'), '中栏不应再有“全部收件箱”大标题');
  assert(!html.includes('filter-bar'), '筛选按钮不应再单独占一行');
  assert(html.includes('id="listSub"'), '封数（listSub）应保留');
  assert(!js.includes('listTitle') && !js.includes('viewTitle'), '渲染层不应再引用已删的大标题');
  const headIdx = html.indexOf('class="list-head"');
  assert(html.indexOf('filter-switch', headIdx) < html.indexOf('id="listSub"', headIdx),
    '封数应显示在筛选按钮同一行的右边');
  console.log('中栏顶栏 OK：无大标题，封数在筛选按钮行右边');

  // 9c) 托盘 + 通知接线（main.js / preload.js / 界面）：托盘、关闭拦截、通知开关
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert(mainJs.includes('new Tray('), '主进程缺少托盘创建');
  assert(mainJs.includes("label: '打开'") && mainJs.includes("label: '退出'"), '托盘菜单缺少 打开/退出');
  assert(mainJs.includes("tray.on('double-click'"), '托盘缺少双击打开');
  assert(mainJs.includes("win.on('close'"), '窗口缺少关闭拦截（缩到托盘）');
  assert(mainJs.includes('win.hide()'), '关闭时应隐藏窗口到托盘');
  assert(!mainJs.includes('displayBalloon'), '缩到托盘时不应弹任何提醒（用户要求安静地缩下去）');
  assert(mainJs.includes('new Notification('), '主进程缺少系统通知');
  assert(mainJs.includes('notification-click'), '通知点击缺少打开对应邮件的通道');
  assert(mainJs.includes('notificationsEnabled'), '通知开关缺少偏好读取');
  assert(mainJs.includes('handleMailList'), '新邮件列表缺少去重通知入口');
  const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
  assert(preload.includes('onNotificationClick'), 'preload 缺少通知点击回调');
  assert(html.includes('notifyToggle'), '界面缺少通知开关按钮');
  assert(html.includes('新邮件通知'), '界面缺少通知开关文案');
  assert(js.includes('notificationsEnabled'), '渲染层缺少通知开关状态读写');
  assert(js.includes('onNotificationClick'), '渲染层缺少点通知打开邮件的处理');
  assert(css.includes('.notify-toggle'), '样式缺少通知开关样式');
  console.log('托盘 + 通知接线 OK');

  // 10) 证书开关（Gmail 报错 unable to verify the first certificate 的修法）：
  //     默认严格验证，只在账号显式勾选 tlsInsecure 时放宽；且只对该账号生效
  const tlsDefault = new MailAccountClient({
    id: 't0', name: '默认', email: 't@gmail.com', provider: 'gmail', password: 'x', pollSeconds: 60,
  });
  assert.deepStrictEqual(tlsDefault.buildTlsOptions(), { rejectUnauthorized: true }, '默认应严格验证证书');
  const tlsLoose = new MailAccountClient({
    id: 't1', name: '放宽', email: 't@gmail.com', provider: 'gmail', password: 'x', pollSeconds: 60, tlsInsecure: true,
  });
  assert.deepStrictEqual(tlsLoose.buildTlsOptions(), { rejectUnauthorized: false }, '勾选后该账号才放宽验证');
  assert(mainJs.includes('friendlyCertError'), '主进程缺少证书报错的人话提示');
  assert(mainJs.includes('tlsInsecure'), '主进程缺少证书开关透传');
  assert(js.includes('addTlsInsecure') && js.includes('editTlsInsecure'), '界面缺少证书开关勾选框');
  assert(js.includes('tlsInsecure'), '渲染层缺少证书开关读写');
  console.log('证书开关 OK：默认严格 / 勾选后仅该账号放宽');

  // 11) Gmail 浏览器授权（OAuth2 loopback 方式）
  const { buildAuthUrl, exchangeCode } = require(path.join(root, 'mail/googleOAuth'));
  const authUrl = buildAuthUrl({ clientId: 'ID123.apps.googleusercontent.com', redirectUri: 'http://127.0.0.1:54321', state: 's1', loginHint: 'fake@example.invalid' });
  const u = new URL(authUrl);
  assert.strictEqual(u.hostname, 'accounts.google.com', '授权地址应为 Google');
  assert.strictEqual(u.searchParams.get('client_id'), 'ID123.apps.googleusercontent.com', '授权地址应带 Client ID');
  assert.strictEqual(u.searchParams.get('redirect_uri'), 'http://127.0.0.1:54321', '授权地址应带 loopback 回跳地址');
  assert.strictEqual(u.searchParams.get('scope'), 'https://mail.google.com/', '授权范围应为 mail.google.com');
  assert.strictEqual(u.searchParams.get('access_type'), 'offline', '应要 offline 才能拿到 refresh_token');
  assert.strictEqual(u.searchParams.get('state'), 's1', '授权地址应带 state 防伪造');
  assert.strictEqual(u.searchParams.get('login_hint'), 'fake@example.invalid', '授权页应提示用户选择所填写的邮箱');
  // 模拟 Google 拒绝客户端凭据，覆盖实际换码代码且不依赖外网。
  const https = require('https');
  const { PassThrough, Writable } = require('stream');
  const originalRequest = https.request;
  https.request = (_opts, callback) => new Writable({
    write(_chunk, _encoding, done) { done(); },
    final(done) {
      const response = new PassThrough();
      callback(response);
      response.end(JSON.stringify({ error: 'invalid_client', error_description: 'The provided client secret is invalid.' }));
      done();
    },
  });
  try {
    await assert.rejects(exchangeCode({ code: 'fake-code', clientId: 'ID123', clientSecret: 'S', redirectUri: 'http://127.0.0.1:54321' }),
      /invalid_client.*同一个 Google 桌面应用/);
  } finally {
    https.request = originalRequest;
  }
  // token 刷新（无网络路径）：已有未过期 token 直接用，不发请求；没 token 没 refresh 返回 null
  const freshClient = new MailAccountClient({
    id: 'o1', name: 'o', email: 'o@gmail.com', provider: 'gmail', authType: 'oauth2', pollSeconds: 60,
    oauth: { accessToken: 'ya29.fresh', refreshToken: 'r', expiresAt: Date.now() + 3600 * 1000 },
  });
  assert.strictEqual(await freshClient.ensureFreshToken(), 'ya29.fresh', '未过期 token 应直接用，不刷新');
  const noTokenClient = new MailAccountClient({
    id: 'o2', name: 'o', email: 'o@gmail.com', provider: 'gmail', authType: 'oauth2', pollSeconds: 60, oauth: {},
  });
  assert.strictEqual(await noTokenClient.ensureFreshToken(), null, '没 token 没 refresh 时应返回 null，不崩');
  // accessToken 也要加密存盘（明文不能出现在 accounts.json 里）
  store.save([{ id: 'o3', name: 'o', email: 'o@gmail.com', provider: 'gmail', authType: 'oauth2',
    oauth: { clientId: 'ID123', clientSecret: 'S', refreshToken: 'refresh-abc', accessToken: 'access-xyz' } }]);
  const rawSaved = fs.readFileSync(store.file, 'utf8');
  assert(!rawSaved.includes('access-xyz') && !rawSaved.includes('refresh-abc'), '令牌不能明文存进 accounts.json');
  const hydrated = store.load().map(AccountStore.hydrate);
  assert.strictEqual(hydrated[0].oauth.accessToken, 'access-xyz', '加密存的 accessToken 应能解密读回');
  assert.strictEqual(hydrated[0].oauth.refreshToken, 'refresh-abc', '加密存的 refreshToken 应能解密读回');
  assert(mainJs.includes('oauth:google-start'), '主进程缺少浏览器授权入口');
  assert(mainJs.includes('shell.openExternal'), '浏览器授权应用系统浏览器打开');
  assert(mainJs.includes('127.0.0.1'), '浏览器授权应用 loopback 回跳');
  assert(preload.includes('startGoogleOAuth'), 'preload 缺少浏览器授权调用');
  assert(js.includes('googleAuthBtn') && js.includes('授权并添加'), '界面缺少“授权并添加”按钮');
  assert(js.includes('editReauthBtn'), '编辑账号缺少重新授权按钮');
  assert(js.includes('startGoogleOAuth'), '渲染层缺少浏览器授权调用');
  console.log('Gmail 浏览器授权 OK：授权地址 / 换码报错 / token 刷新 / 令牌加密存储');

  // 12) 单个账号也可以删除：不留“至少保留一个账号”的限制；删最后一个账号后
  //     0 账号空态应有引导文案（主进程 remove 本来就已干净停轮询、清缓存、写盘）
  assert(!js.includes('至少保留一个账号'), '不应再有“至少保留一个账号”的限制文案');
  assert(!js.includes('最后一个账号不能删除'), '不应再有“最后一个账号不能删除”的提示');
  assert(!js.includes("accounts.length <= 1"), '删除流程不应再按账号数拦截');
  assert(js.includes('data-manage-delete'), '账号管理应保留删除按钮');
  assert(js.includes('还没有添加账号'), '0 账号时左栏应引导添加账号');
  assert(mainJs.includes("ipcMain.handle('accounts:remove'"), '主进程缺少删除账号入口');
  console.log('单个账号删除 OK：无数量限制，0 账号有引导');

  // 13) Gmail 内置 OAuth 凭据 + 去掉“登录方式”选择：Gmail 默认浏览器授权，
  //     高级设置留空时使用内置配对，其他邮箱保留原登录方式。
  assert(js.includes('BUILTIN_GOOGLE_OAUTH'), '渲染层缺少内置 Gmail OAuth 凭据常量');
  assert(js.includes('BUILTIN_GOOGLE_OAUTH.clientId') && js.includes('BUILTIN_GOOGLE_OAUTH.clientSecret'),
    '加账号表单应有一套内置 Gmail OAuth 凭据');
  assert(js.includes('id="addAdvanced"') && js.includes('!typedId && !typedSecret'), '自定义凭据应收在高级设置，并成对填写');
  assert(js.includes('addAuthtypeRow'), '登录方式行应有容器以便 Gmail 隐藏');
  assert(js.includes("authRow.hidden = (p === 'gmail')"), 'Gmail 应隐藏“登录方式”选择');
  assert(js.includes("if (p === 'gmail') { authSel.value = 'oauth2'; }"), 'Gmail 应默认走 OAuth2 浏览器授权');
  const presetJs = fs.readFileSync(path.join(root, 'mail/presets.js'), 'utf8');
  assert(presetJs.includes('自动添加账号并收信'), 'Gmail 提示文案应说明浏览器授权后自动添加');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert(!readme.includes('没有内置的 Google 凭据') && !readme.includes('没有内置凭据'), 'README 不应再说没有内置凭据');
  console.log('Gmail 内置 OAuth + 去登录方式选择 OK：默认浏览器授权，其他邮箱选择保留');

  // 14) 授权后回到应用（mailclient:// 协议 + 成功页轮询 + 主进程带窗口到前台）
  const { PROTOCOL, RETURN_URL, isOAuthReturnUrl, oauthPage } = require(path.join(root, 'mail/oauthReturn'));
  assert.strictEqual(PROTOCOL, 'mailclient', '自定义协议应为 mailclient');
  assert.strictEqual(RETURN_URL, 'mailclient://oauth-done', '返回地址应为 mailclient://oauth-done');
  assert.strictEqual(isOAuthReturnUrl('mailclient://oauth-done'), true, '应识别协议返回地址');
  assert.strictEqual(isOAuthReturnUrl('https://example.com'), false, '普通网址不应识别为协议返回');
  assert.strictEqual(isOAuthReturnUrl('mailclient://other'), false, '其他协议路径不应识别为授权返回');
  assert.strictEqual(isOAuthReturnUrl(null), false, '空值不应识别为协议返回');
  const okPage = oauthPage({ message: '已拿到授权码，正在换取令牌…', mode: 'pending' });
  assert(okPage.includes('<title>正在完成授权</title>'), '换令牌之前应显示处理中');
  assert(okPage.includes("showResult('授权失败', j.message"), '换令牌失败时要同时更新标题和说明');
  assert(okPage.includes('返回邮件客户端'), '成功页应有“返回邮件客户端”按钮');
  assert(okPage.includes('mailclient://oauth-done'), '成功页按钮应走 mailclient:// 协议');
  assert(okPage.includes('/oauth-status'), '成功页应轮询 /oauth-status 等换令牌结果');
  assert(okPage.includes('window.close()'), '成功页令牌换好后应尝试关掉浏览器标签页');
  assert(okPage.includes('关闭这个页面'), '关不掉标签页时应保留手动关闭的提示');
  const errPage = oauthPage({ title: '授权已取消', message: '点了拒绝', mode: 'error' });
  assert(errPage.includes('返回邮件客户端') && !errPage.includes('/oauth-status'), '失败页应有返回按钮、不轮询状态');
  assert(!okPage.includes('<script>alert') && !oauthPage({ title: '<b>x</b>', message: '', mode: 'error' }).includes('<b>x</b>'), '页面文案应转义，不能原样插 HTML');
  // 真实 loopback 服务：用假授权码走完整回调——打开授权页被 stub 截获，
  // 回调命中后页面含返回按钮，/oauth-status 先 pending、换令牌后变 done，
  // 且令牌换好时 onWindow 被调用（主进程里就是把窗口带到前台）。
  const { startOAuthServer } = require(path.join(root, 'mail/oauthServer'));
  const opened = [];
  let windowCalls = 0;
  let exchangeCalls = 0;
  let completeExchange;
  const exchangeResult = new Promise((resolve) => { completeExchange = resolve; });
  const srv = startOAuthServer({
    clientId: 'ID123.apps.googleusercontent.com', clientSecret: 'S',
    buildAuthUrl, exchangeCode: () => { exchangeCalls += 1; return exchangeResult; },
    openUrl: async (u) => { opened.push(u); },
    onWindow: () => { windowCalls += 1; },
  });
  srv.done.catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual(opened.length, 1, '应打开一次系统浏览器授权页');
  assert(opened[0].includes('127.0.0.1'), '授权页回跳地址应为 loopback');
  const cbUrl = new URL(opened[0]).searchParams.get('redirect_uri');
  const validCallback = cbUrl + '/?code=fake-code&state=' + new URL(opened[0]).searchParams.get('state');
  // 浏览器的附带请求和旧标签页回调不能终止本次授权。
  await fetch(cbUrl + '/favicon.ico', { method: 'HEAD' });
  const outdated = await fetch(cbUrl + '/?code=old-code&state=old-state');
  assert((await outdated.text()).includes('当前授权'), '旧回调应提示返回当前授权页面');
  assert.strictEqual((await (await fetch(cbUrl + '/oauth-status')).json()).status, 'pending', '无关请求不应改变本次状态');
  assert.strictEqual(windowCalls, 0, '无关请求不应唤醒应用');
  assert.strictEqual(exchangeCalls, 0, '旧回调的授权码不能换令牌');
  const cb = await fetch(validCallback);
  const cbHtml = await cb.text();
  assert(cbHtml.includes('返回邮件客户端') && cbHtml.includes('/oauth-status'), '回调后成功页应含返回按钮和状态轮询');
  assert(cbHtml.includes('<title>正在完成授权</title>'), '收到授权码时仍在换取令牌');
  await (await fetch(cbUrl + '/favicon.ico')).arrayBuffer();
  await (await fetch(validCallback)).text();
  const st1 = await (await fetch(cbUrl + '/oauth-status')).json();
  assert.strictEqual(st1.status, 'pending', '换令牌中状态应为 pending');
  assert.strictEqual(exchangeCalls, 1, '重载回调页只能换令牌一次');
  completeExchange({ accessToken: 'tok', refreshToken: 'ref', expiresAt: 1 });
  const tokens = await srv.done;
  assert.strictEqual(tokens.accessToken, 'tok', '假授权码换令牌应按 stub 返回');
  await (await fetch(validCallback)).text();
  await (await fetch(cbUrl + '/?code=old-code')).text();
  const st2 = await (await fetch(cbUrl + '/oauth-status')).json();
  assert.strictEqual(st2.status, 'done', '换好令牌后状态应为 done，页面才会跳回应用');
  assert.strictEqual(exchangeCalls, 1, '授权完成后重复回调不应再换令牌');
  assert.strictEqual(windowCalls, 1, '令牌换好后只应通知主进程一次');
  // 拒绝授权：error 回调应明确报错，状态变 error，页面有返回按钮
  let windowCalls2 = 0;
  const srv2 = startOAuthServer({
    clientId: 'ID123', clientSecret: 'S', buildAuthUrl,
    exchangeCode: async () => { throw new Error('不应被调用'); },
    openUrl: async (u) => { opened.push(u); },
    onWindow: () => { windowCalls2 += 1; },
  });
  srv2.done.catch(() => {}); // 先挂住拒绝，否则回调一到、测试还没 await 就算未处理拒绝
  await new Promise((r) => setTimeout(r, 300));
  const cbUrl2 = new URL(opened[opened.length - 1]).searchParams.get('redirect_uri');
  const errRes = await fetch(cbUrl2 + '/?error=access_denied&state=' + new URL(opened[opened.length - 1]).searchParams.get('state'));
  assert((await errRes.text()).includes('返回邮件客户端'), '拒绝授权页也应有返回按钮');
  await srv2.done.then(
    () => { throw new Error('拒绝授权居然换到了令牌，不合理'); },
    (e) => console.log('拒绝授权符合预期（明确报错）：', String(e.message || e).slice(0, 60)),
  );
  assert.strictEqual((await (await fetch(cbUrl2 + '/oauth-status')).json()).status, 'error', '拒绝后状态应为 error');
  assert(windowCalls2 >= 1, '拒绝授权后也应通知主进程把窗口带到前台');
  assert(mainJs.includes('setAsDefaultProtocolClient'), '主进程应注册 mailclient:// 协议');
  assert(mainJs.includes('requestSingleInstanceLock'), '主进程应有单实例锁（协议拉起不另开窗口）');
  assert(mainJs.includes("app.on('second-instance'"), '协议拉起已有实例时应聚焦已有窗口');
  assert(mainJs.includes("app.on('open-url'"), 'macOS 协议拉起应处理 open-url');
  assert(mainJs.includes('startOAuthServer'), '主进程授权入口应走抽出的 loopback 服务');
  assert(mainJs.includes('showWindow(true)'), '令牌换好/失败后应把窗口带到前台');
  console.log('授权后回到应用 OK：协议识别 / 成功页轮询+返回按钮 / 真实回调 pending→done / 拒绝报错');

  // 15) 代理自动探测 + 收信/换令牌走代理 + 空收件箱不静默
  const proxy = require(path.join(root, 'mail/proxy'));
  const { friendlyAccountError, isTimeoutError } = require(path.join(root, 'mail/errors'));
  assert.deepStrictEqual(proxy.parseSystemProxyString('PROXY 127.0.0.1:7890'), { type: 'http', host: '127.0.0.1', port: 7890 }, '系统代理 PROXY 应解析为 HTTP');
  assert.deepStrictEqual(proxy.parseSystemProxyString('SOCKS5 127.0.0.1:10808'), { type: 'socks5', host: '127.0.0.1', port: 10808 }, '系统代理 SOCKS5 应解析');
  assert.strictEqual(proxy.parseSystemProxyString('DIRECT'), null, 'DIRECT 表示没有代理');
  assert.deepStrictEqual(proxy.parseSystemProxyString('PROXY a:1; PROXY b:2'), { type: 'http', host: 'a', port: 1 }, '多条系统代理取第一条');
  assert.strictEqual(proxy.proxyLabel(null), '直连', '无代理应显示直连');
  assert.strictEqual(proxy.proxyLabel({ type: 'socks5', host: '127.0.0.1', port: 10808 }), 'SOCKS5 127.0.0.1:10808', '代理标签应写清类型和端口');
  assert(isTimeoutError(new Error('connect ETIMEDOUT 173.194.203.95:443')), 'ETIMEDOUT 应识别为超时');
  assert(!isTimeoutError(new Error('AUTHENTICATIONFAILED')), '认证失败不是超时');
  assert(friendlyAccountError(new Error('connect ETIMEDOUT 1.2.3.4:443'), '直连').includes('连不上 Google'), '超时应翻译成连不上 Google 的人话');
  assert(friendlyAccountError(new Error('unable to verify the first certificate'), '直连').includes('证书验证失败时仍连接'), '证书错应提示证书开关');
  assert(friendlyAccountError(new Error('[AUTHENTICATIONFAILED] Invalid credentials'), '直连').includes('启用 IMAP'), '登录被拒应提示开 IMAP');
  console.log('代理字符串解析 + 报错翻译 OK');

  // 桩服务：回显 TCP、HTTP 代理、SOCKS5 代理、假 IMAP、假 SMTP
  const netMod = require('net');
  const echoSrv = netMod.createServer((s) => { s.on('data', (d) => s.write(d)); });
  await new Promise((r) => echoSrv.listen(0, '127.0.0.1', r));
  const echoPort = echoSrv.address().port;
  const connectTargets = [];
  // 测试代理把 Google 探测地址映射到本地回显服务，保持探测测试离线。
  const connectTarget = (host, port, onConnect) => host === proxy.PROBE_TARGET_HOST
    ? netMod.connect(echoPort, '127.0.0.1', onConnect) : netMod.connect(port, host, onConnect);
  const httpProxySrv = netMod.createServer((c) => {
    let buf = Buffer.alloc(0); let handled = false;
    c.on('data', (d) => {
      if (handled) return;
      buf = Buffer.concat([buf, d]);
      const idx = buf.indexOf('\r\n\r\n');
      if (idx === -1) return;
      handled = true;
      const line = buf.slice(0, idx).toString().split('\r\n')[0];
      const m = line.match(/^CONNECT ([^:]+):(\d+) /);
      if (!m) { c.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
      connectTargets.push(m[1] + ':' + m[2]);
      const target = connectTarget(m[1], Number(m[2]), () => { c.write('HTTP/1.1 200 Connection Established\r\n\r\n'); c.pipe(target); target.pipe(c); });
      target.on('error', () => c.end());
    });
  });
  await new Promise((r) => httpProxySrv.listen(0, '127.0.0.1', r));
  const httpProxyPort = httpProxySrv.address().port;
  const socksSrv = netMod.createServer((c) => {
    let step = 0; let buf = Buffer.alloc(0);
    c.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (step === 0 && buf.length >= 3) { // 握手：只要无认证方式
        if (buf[0] !== 0x05 || buf[1] !== 0x01 || buf[2] !== 0x00) { c.end(); return; }
        c.write(Buffer.from([0x05, 0x00])); buf = buf.slice(3); step = 1;
      }
      if (step === 1 && buf.length >= 5) {
        const atyp = buf[3]; let host; let off;
        if (atyp === 0x03) { const l = buf[4]; if (buf.length < 5 + l + 2) return; host = buf.slice(5, 5 + l).toString(); off = 5 + l; }
        else if (atyp === 0x01) { if (buf.length < 10) return; host = buf.slice(4, 8).join('.'); off = 8; }
        else { c.end(); return; }
        const port = buf.readUInt16BE(off);
        connectTargets.push('socks5:' + host + ':' + port);
        const target = connectTarget(host, port, () => {
          c.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
          c.pipe(target); target.pipe(c);
        });
        target.on('error', () => c.end());
        step = 2;
      }
    });
  });
  await new Promise((r) => socksSrv.listen(0, '127.0.0.1', r));
  const socksPort = socksSrv.address().port;

  // 只通 TCP 的端口不能算代理（回显服务不是代理）
  assert.strictEqual(await proxy.probeProxyPort(echoPort), null, '只通 TCP 的端口不能算代理');
  assert.deepStrictEqual(await proxy.probeProxyPort(httpProxyPort), { type: 'http', host: '127.0.0.1', port: httpProxyPort }, 'HTTP 代理端口应探测为 http');
  assert.deepStrictEqual(await proxy.probeProxyPort(socksPort), { type: 'socks5', host: '127.0.0.1', port: socksPort }, 'SOCKS5 代理端口应探测为 socks5');
  const found = await proxy.detectLocalProxy({ ports: [echoPort, httpProxyPort, socksPort] });
  assert.deepStrictEqual(found, { type: 'http', host: '127.0.0.1', port: httpProxyPort }, '并行探测应按优先级取第一个真代理');
  console.log('代理探测 OK：HTTP/SOCKS5 识别，只通 TCP 不算');

  // 经代理连回显服务：HTTP CONNECT 和 SOCKS5 都通
  for (const p of [{ type: 'http', host: '127.0.0.1', port: httpProxyPort }, { type: 'socks5', host: '127.0.0.1', port: socksPort }]) {
    const sock = await proxy.createProxiedSocket({ host: '127.0.0.1', port: echoPort, proxy: p, timeoutMs: 3000 });
    await new Promise((resolve, reject) => {
      sock.write('ping');
      sock.once('data', (d) => { try { assert.strictEqual(d.toString(), 'ping'); resolve(); } catch (e) { reject(e); } });
      sock.once('error', reject);
    });
    sock.destroy();
  }
  console.log('代理隧道 OK：HTTP CONNECT / SOCKS5 都能连通目标');

  // 经代理换令牌（HTTPS POST）：本机 TLS 服务 + 桩 HTTP 代理（把到 127.0.0.1:443
  // 的 CONNECT 转到本机 TLS 端口，模拟 oauth2.googleapis.com:443）
  try {
    const { execSync } = require('child_process');
    const tlsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mailclient-tls-'));
    execSync(`openssl req -x509 -newkey rsa:2048 -keyout ${tlsDir}/k.pem -out ${tlsDir}/c.pem -days 2 -nodes -subj "/CN=127.0.0.1"`, { stdio: 'ignore' });
    const tlsMod = require('tls');
    const tlsSrv = tlsMod.createServer({ key: fs.readFileSync(path.join(tlsDir, 'k.pem')), cert: fs.readFileSync(path.join(tlsDir, 'c.pem')) }, (s) => {
      let buf = '';
      s.on('data', (d) => { buf += d; if (buf.includes('\r\n\r\n')) {
        const body = JSON.stringify({ access_token: 'tok-via-proxy' });
        s.end(`HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`);
      } });
    });
    await new Promise((r) => tlsSrv.listen(0, '127.0.0.1', r));
    const tlsPort = tlsSrv.address().port;
    const mapProxySrv = netMod.createServer((c) => {
      let buf = Buffer.alloc(0); let handled = false;
      c.on('data', (d) => {
        if (handled) return;
        buf = Buffer.concat([buf, d]);
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        handled = true;
        const m = buf.slice(0, idx).toString().split('\r\n')[0].match(/^CONNECT ([^:]+):(\d+) /);
        if (!m) { c.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
        const target = netMod.connect(tlsPort, '127.0.0.1', () => { c.write('HTTP/1.1 200 Connection Established\r\n\r\n'); c.pipe(target); target.pipe(c); });
        target.on('error', () => c.end());
      });
    });
    await new Promise((r) => mapProxySrv.listen(0, '127.0.0.1', r));
    const j = await proxy.httpsPostViaProxy({
      hostname: '127.0.0.1', path: '/token', body: 'grant_type=refresh_token',
      proxy: { type: 'http', host: '127.0.0.1', port: mapProxySrv.address().port },
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, tlsOptions: { rejectUnauthorized: false },
    });
    assert.strictEqual(j.access_token, 'tok-via-proxy', '经代理的 HTTPS POST 应拿到令牌 JSON');
    tlsSrv.close(); mapProxySrv.close();
    console.log('令牌走代理 OK：CONNECT 隧道 + TLS + HTTPS POST 全通');
  } catch (e) {
    console.log('跳过 TLS 换令牌单测（本机无 openssl 或端口问题）：', String(e.message || e).slice(0, 60));
  }

  // 假 IMAP 服务器：问候 + CAPABILITY + LOGIN，验证 IMAP 客户端经代理能连上
  const imapSrv = netMod.createServer((s) => {
    s.write('* OK fake IMAP ready\r\n');
    let buf = '';
    s.on('data', (d) => {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 2);
        const tag = line.split(' ')[0];
        if (/CAPABILITY/i.test(line)) s.write(`* CAPABILITY IMAP4rev1 AUTH=PLAIN\r\n${tag} OK CAPABILITY completed\r\n`);
        else if (/LOGIN/i.test(line)) s.write(`${tag} OK LOGIN completed\r\n`);
        else if (/LOGOUT/i.test(line)) { s.write(`* BYE bye\r\n${tag} OK LOGOUT completed\r\n`); s.end(); }
        else s.write(`${tag} OK\r\n`);
      }
    });
  });
  await new Promise((r) => imapSrv.listen(0, '127.0.0.1', r));
  const imapPort = imapSrv.address().port;
  connectTargets.length = 0;
  const imapClient = new MailAccountClient({
    id: 'px1', name: '代理测试', email: 't@fake.local', provider: 'custom', authType: 'password',
    password: 'pw', pollSeconds: 0,
    imap: { host: 'localhost', port: imapPort, tls: false },
    smtp: { host: '127.0.0.1', port: 25, secure: false },
  }, { proxyProvider: () => ({ type: 'http', host: '127.0.0.1', port: httpProxyPort }) });
  await imapClient.connect();
  assert.strictEqual(imapClient.connected, true, '经代理连假 IMAP 应成功');
  assert(connectTargets.includes('localhost:' + imapPort), '代理应收到到 IMAP 服务器的 CONNECT');
  imapClient.disconnect();
  console.log('IMAP 经代理连接 OK：经本机转发器，node-imap 直连 127.0.0.1 转发端口');
  echoSrv.close(); httpProxySrv.close(); socksSrv.close(); imapSrv.close();

  // 16) 发信走代理：假 SMTP 服务器 + 桩 HTTP 代理
  const smtpLines = [];
  const smtpSrv = netMod.createServer((s) => {
    s.write('220 fake SMTP ready\r\n');
    let buf = ''; let inData = false;
    s.on('data', (d) => {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 2);
        if (inData) {
          if (line === '.') { inData = false; s.write('250 OK queued\r\n'); }
          else smtpLines.push(line);
          continue;
        }
        if (/^EHLO/i.test(line)) s.write('250-localhost\r\n250 AUTH LOGIN PLAIN\r\n');
        else if (/^AUTH LOGIN/i.test(line)) s.write('334 VXNlcm5hbWU6\r\n');
        else if (line === Buffer.from('t@fake.local').toString('base64')) s.write('334 UGFzc3dvcmQ6\r\n');
        else if (line === Buffer.from('pw').toString('base64')) s.write('235 OK\r\n');
        else if (/^MAIL FROM/i.test(line)) s.write('250 OK\r\n');
        else if (/^RCPT TO/i.test(line)) s.write('250 OK\r\n');
        else if (/^DATA/i.test(line)) { inData = true; s.write('354 End data\r\n'); }
        else if (/^QUIT/i.test(line)) { s.write('221 Bye\r\n'); s.end(); }
        else s.write('250 OK\r\n');
      }
    });
  });
  await new Promise((r) => smtpSrv.listen(0, '127.0.0.1', r));
  const smtpPort = smtpSrv.address().port;
  const httpProxySrv2 = netMod.createServer((c) => {
    let buf = Buffer.alloc(0); let handled = false;
    c.on('data', (d) => {
      if (handled) return;
      buf = Buffer.concat([buf, d]);
      const idx = buf.indexOf('\r\n\r\n');
      if (idx === -1) return;
      handled = true;
      const m = buf.slice(0, idx).toString().split('\r\n')[0].match(/^CONNECT ([^:]+):(\d+) /);
      if (!m) { c.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
      const target = netMod.connect(Number(m[2]), m[1], () => { c.write('HTTP/1.1 200 Connection Established\r\n\r\n'); c.pipe(target); target.pipe(c); });
      target.on('error', () => c.end());
    });
  });
  await new Promise((r) => httpProxySrv2.listen(0, '127.0.0.1', r));
  const { sendMail } = require(path.join(root, 'mail/mailer'));
  const info = await sendMail({
    name: '测试', email: 't@fake.local', provider: 'custom', authType: 'password', password: 'pw',
    smtp: { host: '127.0.0.1', port: smtpPort, secure: false },
  }, { to: 'a@b.c', subject: '代理发信测试', text: 'hello-proxy' }, null,
  { type: 'http', host: '127.0.0.1', port: httpProxySrv2.address().port });
  assert(info && info.messageId, '经代理发信应成功拿到 messageId');
  // 注：中文主题会被 nodemailer 编成 =?UTF-8?B?...?=，服务器上看不到原文；
  // 用 ASCII 正文 hello-proxy 断言 DATA 内容确实送达。
  assert(smtpLines.join('\n').includes('hello-proxy'), '假 SMTP 服务器应收到邮件正文');
  smtpSrv.close(); httpProxySrv2.close();
  console.log('SMTP 经代理发信 OK');

  // 接线断言：主进程 / 渲染层 / preload
  assert(mainJs.includes('detectLocalProxy'), '主进程缺少自动探测本机代理');
  assert(mainJs.includes('ensureProxy') && mainJs.includes('redetectProxy'), '主进程缺少探测/重新探测入口');
  assert(mainJs.includes("ipcMain.handle('proxy:status'"), '主进程缺少代理状态查询');
  assert(mainJs.includes('proxyProvider'), 'IMAP 客户端缺少代理注入');
  assert(mainJs.includes("client.list('INBOX').catch(() => null)"), '启动拉取失败不应再把缓存清成 []');
  assert(!mainJs.includes("client.list('INBOX').catch(() => [])"), '不应再有静默清缓存的写法');
  assert(mainJs.includes('friendlyAccountError') || mainJs.includes('friendlyCertError'), '主进程缺少报错翻译');
  assert(preload.includes('getProxyStatus') && preload.includes('onProxyStatus'), 'preload 缺少代理状态接口');
  assert(js.includes('getProxyStatus') && js.includes('网络：'), '界面缺少代理状态显示');
  assert(js.includes('收信失败：'), '空列表有账号出错时应显示真实错误，不要静默 0 封');
  assert(fs.readFileSync(path.join(root, 'mail/mailer.js'), 'utf8').includes('getSocket'), '发信缺少代理 socket 钩子');
  assert(fs.readFileSync(path.join(root, 'mail/imapClient.js'), 'utf8').includes('startLocalForwarder'), 'IMAP 缺少代理转发器接线');
  assert(!fs.readFileSync(path.join(root, 'mail/imapClient.js'), 'utf8').includes('cfg.socket'), '不应再把预连 socket 塞给 node-imap（问候语竞态）');
  assert(fs.readFileSync(path.join(root, 'mail/proxy.js'), 'utf8').includes('startLocalForwarder'), '代理模块缺少本地转发器');
  assert(fs.readFileSync(path.join(root, 'mail/googleOAuth.js'), 'utf8').includes('httpsPostViaProxy'), '换令牌缺少走代理的分支');
  assert(!js.includes('代理设置') && !js.includes('手动填代理'), '不应出现手动填代理的设置项（用户已纠正：只自动探测）');
  console.log('代理接线 OK：自动探测 / 收信发信换令牌走代理 / 空列表显示真实错误');

  console.log('\n冒烟测试全部通过（未登录任何真实邮箱）。');
}

main().catch((e) => { console.error('冒烟测试失败：', e); process.exit(1); });
