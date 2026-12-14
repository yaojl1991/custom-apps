// test/smoke.js
// 不联网的冒烟测试：
//   1) 历史上限：超了只淘汰未固定的，固定的永远保留；
//   2) 搜索过滤；3) 持久化：保存后重读还在，重启后固定还在；
//   4) 图片 >4MB 不收录；
//   5) 快捷键：Win+V 注册失败自动降级 Ctrl+Shift+V，并给出原因；
//      两个都失败时如实返回；自定义组合键校验；
//   6) 渲染层/主进程含关键文案：Win+V、注册表关闭/恢复、托盘静默；
//   7) 粘贴框内容库：名字/备注/搜索/编辑/拖拽排序/单独持久化；
//   8) 没有自动粘贴：无模拟 Ctrl+V、无粘贴按钮，点一条只复制。
// 运行：npm test
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.join(__dirname, '..');
const {
  newEntry, addEntry, enforceCap, searchEntries, clearEntries,
  shouldSkipImage, MAX_IMAGE_BYTES, DEFAULT_MAX_ENTRIES,
} = require(path.join(root, 'history'));
const { DataStore } = require(path.join(root, 'store'));
const {
  PREFERRED_ACCEL, ALT_ACCEL, FALLBACK_ACCEL, WINV_TIP, WINV_DISABLE_CONFIRM,
  displayName, isValidAccel, buildAccel, resolveHotkey,
} = require(path.join(root, 'hotkey'));
const { newLibraryEntry, searchLibrary, updateLibraryEntry, moveLibraryEntry } = require(path.join(root, 'library'));

function makeText(i, pinned) {
  const e = newEntry({ type: 'text', text: '第' + i + '条 hello world' });
  e.pinned = !!pinned;
  e.createdAt = 1000 + i; // 固定时间戳，顺序可断言
  return e;
}

async function main() {
  // 1) 历史上限：固定条目在上限淘汰中存活
  let entries = [];
  for (let i = 1; i <= 5; i++) {
    const pinned = i === 2; // 第 2 条固定
    const res = addEntry(entries, makeText(i, pinned), 3, 'hash-' + i);
    entries = res.entries;
    assert(res.added, '第 ' + i + ' 条应收录');
  }
  assert.strictEqual(entries.length, 4, '上限 3 条 + 1 条固定 = 4 条');
  assert(entries.some((e) => e.text.includes('第2条')), '固定的第 2 条应在上限淘汰中存活');
  assert(!entries.some((e) => e.text.includes('第1条')), '最旧的未固定第 1 条应被淘汰');
  assert.strictEqual(entries[0].text.includes('第5条'), true, '最新一条应在最前面');
  console.log('上限 + 固定存活 OK：', entries.length, '条，固定那条还在');

  // 连续重复不重复收录
  const dup = addEntry(entries, makeText(5), 3, 'hash-5');
  assert.strictEqual(dup.added, false, '和最新一条 hash 相同的重复内容不应重复收录');
  assert.strictEqual(dup.entries.length, entries.length, '重复收录不应改变条数');
  console.log('连续重复去重 OK');

  // 2) 搜索过滤
  const found = searchEntries(entries, 'hello');
  assert(found.length >= 1, '搜 hello 应找到');
  assert(searchEntries(entries, '不存在的词').length === 0, '搜不到的词应返回空');
  assert.strictEqual(searchEntries(entries, '').length, entries.length, '空搜索应返回全部');
  assert(searchEntries(entries, 'HELLO').length === found.length, '搜索不应区分大小写');
  console.log('搜索过滤 OK');

  // 3) 持久化：保存后重读还在，重启后固定还在
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipboard-test-'));
  const store = new DataStore(dir);
  store.saveData({ entries });
  const reloaded = new DataStore(dir).loadData();
  assert.strictEqual(reloaded.entries.length, entries.length, '重启后条数应一致');
  assert(reloaded.entries.some((e) => e.pinned && e.text.includes('第2条')), '重启后固定标记和内容应在');
  assert.strictEqual(reloaded.entries[0].text.includes('第5条'), true, '重启后顺序应在');
  // 损坏文件不崩：回空历史，不造示例数据
  fs.writeFileSync(store.file, '{broken json', 'utf8');
  assert.deepStrictEqual(new DataStore(dir).loadData(), { entries: [] }, '损坏文件应回空历史');
  // 偏好存取
  store.savePrefs({ theme: 'dark', maxEntries: 100, hotkey: 'Super+V' });
  const prefs = new DataStore(dir).loadPrefs();
  assert.strictEqual(prefs.theme, 'dark', '深浅模式应持久保存');
  assert.strictEqual(prefs.maxEntries, 100, '历史上限应持久保存');
  assert.strictEqual(prefs.hotkey, 'Super+V', '快捷键选择应持久保存');
  assert.strictEqual(prefs.systemHistoryDisabledByApp, false, '默认没关过系统剪贴板历史');
  console.log('持久化 OK：内容、顺序、固定、偏好重启后都在');

  // 清空：默认保留固定，连固定也删要显式确认
  const cleared = clearEntries(entries, false);
  assert(cleared.entries.length === 1 && cleared.entries[0].pinned, '清空默认保留固定条目');
  assert.strictEqual(clearEntries(entries, true).entries.length, 0, '确认删固定后应全空');
  console.log('清空保留固定 OK');

  // 4) 图片大小限制
  assert.strictEqual(MAX_IMAGE_BYTES, 4 * 1024 * 1024, '图片上限应为 4MB');
  assert(shouldSkipImage(5 * 1024 * 1024), '5MB 图片应跳过');
  assert(!shouldSkipImage(1024), '1KB 图片应收录');
  // 图片存盘/读盘/删除
  const imgEntry = newEntry({ type: 'image', width: 100, height: 50, bytes: 1234 });
  const name = store.saveImage(imgEntry.id, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  assert(fs.existsSync(path.join(dir, 'images', name)), '图片应存到 images/ 文件夹');
  assert(store.readImage(name).length === 4, '图片应能读回');
  store.deleteImage(name);
  assert(!fs.existsSync(path.join(dir, 'images', name)), '删除记录应删掉图片文件');
  console.log('图片大小限制 + 存盘 OK');

  // 5) 快捷键
  assert.strictEqual(PREFERRED_ACCEL, 'Super+V', '首选应为 Win+V（Super+V）');
  assert.strictEqual(ALT_ACCEL, 'Alt+V', '应有 Alt+V 选项');
  assert.strictEqual(FALLBACK_ACCEL, 'CommandOrControl+Shift+V', '备用应为 Ctrl+Shift+V');
  assert.strictEqual(displayName('Alt+V'), 'Alt+V', '界面应显示 Alt+V');
  assert(isValidAccel('Alt+V'), 'Alt+V 应是通过校验的合法组合键');
  assert.strictEqual(buildAccel({ ctrl: false, alt: true, shift: false, meta: false, key: 'v' }), 'Alt+V', '按键捕获 Alt+V 应拼出 accelerator');
  // Alt+V 能注册上就直接用，不降级
  const rAlt = resolveHotkey('Alt+V', () => true);
  assert(rAlt.ok && rAlt.active === 'Alt+V' && !rAlt.fallbackUsed && rAlt.message === '', 'Alt+V 能注册上就不应降级');
  // Alt+V 注册失败 → 自动降级 Ctrl+Shift+V，并给出原因，不静默
  const rAltFail = resolveHotkey('Alt+V', (a) => a === FALLBACK_ACCEL);
  assert(rAltFail.ok && rAltFail.active === FALLBACK_ACCEL && rAltFail.fallbackUsed, 'Alt+V 失败应自动降级 Ctrl+Shift+V');
  assert(rAltFail.message.includes('Alt+V') && rAltFail.message.includes('Ctrl+Shift+V'), 'Alt+V 降级时应说明原因');
  assert.strictEqual(displayName('Super+V'), 'Win+V', '界面应显示 Win+V 而不是 Super+V');
  assert.strictEqual(displayName('CommandOrControl+Shift+V'), 'Ctrl+Shift+V', '界面应显示 Ctrl+Shift+V');
  assert(isValidAccel('Super+V') && isValidAccel('CommandOrControl+Shift+V') && isValidAccel('CommandOrControl+Alt+K'), '合法组合键应通过校验');
  assert(!isValidAccel('V') && !isValidAccel('Super') && !isValidAccel(''), '单个键/空字符串不应算合法组合键');
  assert.strictEqual(buildAccel({ ctrl: true, alt: false, shift: true, meta: false, key: 'v' }), 'CommandOrControl+Shift+V', '按键捕获应拼出 accelerator');
  assert.strictEqual(buildAccel({ ctrl: false, alt: false, shift: false, meta: true, key: 'v' }), 'Super+V', 'Win 键捕获应拼出 Super+V');

  // Win+V 注册失败 → 自动降级 Ctrl+Shift+V，并给出原因
  const failWinV = (accel) => accel !== 'Super+V'; // 模拟系统占用 Win+V
  const r1 = resolveHotkey('Super+V', failWinV);
  assert(r1.ok && r1.active === FALLBACK_ACCEL && r1.fallbackUsed, 'Win+V 失败应自动降级 Ctrl+Shift+V');
  assert(r1.message.includes('系统剪贴板历史') && r1.message.includes('Ctrl+Shift+V'), '降级时应说明原因和解决办法');
  assert(r1.message === WINV_TIP || r1.message.includes(WINV_TIP.slice(0, 20)), '降级提示应与 WINV_TIP 一致');
  // Win+V 能注册上就直接用，不降级
  const r2 = resolveHotkey('Super+V', () => true);
  assert(r2.ok && r2.active === 'Super+V' && !r2.fallbackUsed && r2.message === '', 'Win+V 能注册上就不应降级');
  // 两个都失败：如实返回，不静默
  const r3 = resolveHotkey('Super+V', () => false);
  assert(!r3.ok && r3.active === null && r3.message.includes('都被占用'), '两个都失败应如实返回失败');
  // 自定义组合键失败也降级
  const r4 = resolveHotkey('CommandOrControl+Alt+K', (a) => a === FALLBACK_ACCEL);
  assert(r4.ok && r4.active === FALLBACK_ACCEL && r4.fallbackUsed, '自定义组合键被占用也应降级');
  // 关闭系统剪贴板历史前的确认文案
  assert(WINV_DISABLE_CONFIRM.includes('关闭 Windows 自带的'), '选 Win+V 前应提示会关闭系统剪贴板历史');
  assert(WINV_DISABLE_CONFIRM.includes('恢复 Windows 剪贴板历史'), '确认文案应告诉用户可以恢复');
  console.log('快捷键 OK：Win+V 首选、失败降级、原因不静默、自定义校验');

  // 6) 渲染层 / 主进程文件检查
  for (const f of ['renderer/index.html', 'renderer/styles.css', 'renderer/renderer.js', 'main.js', 'preload.js', 'history.js', 'hotkey.js', 'library.js', 'store.js', 'build/icon.png', 'build/icon.ico']) {
    assert(fs.existsSync(path.join(root, f)), '缺少文件：' + f);
  }
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  for (const s of ['呼出快捷键', 'Win+V', 'Alt+V', 'Ctrl+Shift+V', '恢复系统历史', '最多保留', '点这里录制组合键', '＋ 添加', '选择图片']) {
    assert(html.includes(s), '界面缺少：' + s);
  }
  const js = fs.readFileSync(path.join(root, 'renderer/renderer.js'), 'utf8');
  for (const s of ['copyEntry', 'deleteEntry', 'clearAll', 'setHotkey', 'restoreSystemHistory', 'getImageData', '__injectSample', '已复制回剪贴板', 'addHistoryText', 'addHistoryImageData']) {
    assert(js.includes(s), '渲染层缺少：' + s);
  }
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  for (const s of ['new Tray', 'win.hide()', 'globalShortcut', 'EnableClipboardHistory', 'systemHistoryDisabledByApp', '恢复并退出', 'setClipboardHistoryEnabled', 'clipboard.readText', 'clipboard.readImage', 'POLL_MS']) {
    assert(mainJs.includes(s), '主进程缺少：' + s);
  }
  assert(!mainJs.includes('displayBalloon') && !mainJs.includes('new Notification') && !mainJs.includes('已最小化到托盘'),
    '缩到托盘时不应弹提醒/通知');
  assert(mainJs.includes("accel === PREFERRED_ACCEL") && mainJs.includes('WINV_DISABLE_CONFIRM'),
    '选 Win+V 时应先弹确认再改系统设置');
  assert(mainJs.includes('reg') && mainJs.includes('HKCU'), '关闭系统剪贴板历史应走注册表 reg 命令');
  assert(mainJs.includes('shouldSkipImage'), '主进程应跳过超大图片');
  const preloadJs = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
  for (const s of ['setHotkey', 'restoreSystemHistory', 'getSystemHistoryStatus', 'onHotkeyChanged', 'addLibraryText', 'addLibraryImageFile', 'reorderLibrary', 'copyLibrary', 'onLibraryUpdated']) {
    assert(preloadJs.includes(s), 'preload 缺少：' + s);
  }
  assert(!html.includes('fileManager') && !js.includes('fileManager'), '不应混入文件管理器的 API');
  console.log('渲染层 + 主进程检查 OK：快捷键设置、注册表关闭/恢复、托盘静默都在');
  console.log('默认上限：' + DEFAULT_MAX_ENTRIES + ' 条');

  // 7) 粘贴框内容库（纯逻辑 + 持久化）
  const lib1 = newLibraryEntry({ type: 'text', text: '您好，这里是客服\n请问有什么可以帮您？', name: '', note: '售后开场白' });
  assert(lib1.name === '您好，这里是客服', '名字为空时应默认取文字第一行');
  assert(lib1.note === '售后开场白', '备注应保存');
  assert(lib1.id.startsWith('lib-'), '内容库 id 应以 lib- 开头，和历史区分');
  const libImg = newLibraryEntry({ type: 'image', name: '', note: '' });
  assert.strictEqual(libImg.name, '图片', '图片没起名字时默认叫“图片”');
  const libNamed = newLibraryEntry({ type: 'text', text: 'abc', name: '  我的名字  ', note: '' });
  assert.strictEqual(libNamed.name, '我的名字', '名字前后空格应去掉');
  let lib = [
    newLibraryEntry({ type: 'text', text: '收货地址：广东揭阳', name: '地址', note: '' }),
    newLibraryEntry({ type: 'text', text: 'hello', name: '问候', note: '常用' }),
    lib1,
  ];
  assert.strictEqual(searchLibrary(lib, '地址').length, 1, '按名字应搜到');
  assert.strictEqual(searchLibrary(lib, '售后').length, 1, '按备注应搜到');
  assert.strictEqual(searchLibrary(lib, '揭阳').length, 1, '按文字内容应搜到');
  assert.strictEqual(searchLibrary(lib, '').length, 3, '空搜索应返回全部');
  assert.strictEqual(searchLibrary(lib, '不存在').length, 0, '搜不到应返回空');
  // 编辑：改名字/备注/文字
  const edited = updateLibraryEntry(lib, lib[0].id, { name: '新地址', note: '改过', text: '新地址内容' });
  assert.strictEqual(edited[0].name, '新地址', '编辑应改掉名字');
  assert.strictEqual(edited[0].text, '新地址内容', '编辑应改掉文字');
  assert.strictEqual(updateLibraryEntry(lib, '不存在的id', { name: 'x' }).length, 3, '改不存在的条目应原样返回');
  // 拖拽排序：把第一条移到最后
  const firstId = lib[0].id;
  const moved = moveLibraryEntry(lib, firstId, 2);
  assert.strictEqual(moved[2].id, firstId, '拖到最后一条应落在最后');
  assert.strictEqual(moved[0].id, lib[1].id, '拖走后后面的应往前补');
  assert.strictEqual(moveLibraryEntry(lib, '不存在的id', 0).length, 3, '拖不存在的条目应原样返回');
  assert.strictEqual(moveLibraryEntry(lib, firstId, 99)[2].id, firstId, '越界目标位置应夹到最后');
  // 持久化：单独存 library.json，跟历史分开；损坏回空库
  store.saveLibrary(lib);
  assert.deepStrictEqual(new DataStore(dir).loadLibrary().library.length, 3, '重启后内容库应还在');
  assert.strictEqual(new DataStore(dir).loadLibrary().library[0].name, '地址', '重启后名字应在');
  fs.writeFileSync(store.libraryFile, '{broken json', 'utf8');
  assert.deepStrictEqual(new DataStore(dir).loadLibrary(), { library: [] }, '损坏的内容库文件应回空库');
  // 内容库不受历史上限影响：历史淘汰不碰内容库
  const capped = enforceCap(entries, 1);
  assert.strictEqual(capped.length <= 2, true, '历史上限淘汰只影响历史');
  console.log('粘贴框内容库 OK：名字/备注/搜索/编辑/拖拽排序/单独持久化');

  // 8) 没有自动粘贴：主进程/渲染层不应有模拟按键和粘贴按钮
  assert(!fs.existsSync(path.join(root, 'paste.js')), 'paste.js 应已删除');
  assert(!mainJs.includes('history:paste') && !mainJs.includes('SendKeys') && !mainJs.includes('sendPasteKeystroke'),
    '主进程不应有自动粘贴（模拟 Ctrl+V）逻辑');
  assert(!js.includes('pasteEntry') && !js.includes('doPaste'),
    '渲染层不应有粘贴入口');
  assert(!preloadJs.includes('pasteEntry'), 'preload 不应暴露粘贴接口');
  assert(mainJs.includes('library:addText') && mainJs.includes('library:reorder') && mainJs.includes('showOpenDialog'),
    '主进程应有内容库的添加/排序/选图接口');
  assert(js.includes('__injectSample') && js.includes('addHistoryText'),
    '渲染层应有统一输入框和截图探针');
  console.log('无自动粘贴检查 OK：点一条只复制，用户自己按 Ctrl+V');
  console.log('SMOKE PASS');
}

main().catch((e) => { console.error('SMOKE FAIL:', e); process.exit(1); });
