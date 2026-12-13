// test/smoke.js
// 不联网的冒烟测试：
//   1) 本地存取：首次加载写示例数据，保存后重读内容/目录/顺序都在；
//   2) 偏好存取：深浅模式写盘后重读还在；
//   3) 渲染层文件齐全，界面含关键文案，且没有“文件内容”标签、
//      没有星标/复制；编辑按钮在右侧面板左上方（.ed-head 左对齐）。
// 运行：npm test
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.join(__dirname, '..');
const { DataStore, SEED } = require(path.join(root, 'store'));

async function main() {
  // 测试用加密提供者（AES-256-GCM，与主进程的本地密钥降级同构）：
  // DataStore 必须带加密提供者，不带就拒绝读写，绝不静默存明文。
  const nodeCrypto = require('crypto');
  function testProvider(key) {
    return {
      mode: 'aes', available: true,
      backendOf(c) { return c.startsWith('FMAES1\n') ? 'local-key' : (c.startsWith('FMDPAPI1\n') ? 'dpapi' : null); },
      encrypt(plain) {
        const iv = nodeCrypto.randomBytes(12);
        const c = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
        const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
        return 'FMAES1\n' + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
      },
      decrypt(cipher) {
        if (!cipher.startsWith('FMAES1\n')) return cipher;
        try {
          const buf = Buffer.from(cipher.slice(7), 'base64');
          const d = nodeCrypto.createDecipheriv('aes-256-gcm', key, buf.slice(0, 12));
          d.setAuthTag(buf.slice(12, 28));
          const out = Buffer.concat([d.update(buf.slice(28)), d.final()]).toString('utf8');
          if (!out) throw new Error('decrypt-failed');
          return out;
        } catch (_) {
          throw new Error('decrypt-failed');
        }
      },
    };
  }
  const testKey = nodeCrypto.randomBytes(32);

  // 1) 本地存取
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'filemanager-test-'));
  const store = new DataStore(dir, testProvider(testKey));
  const first = store.loadData();
  assert.strictEqual(first.folders.length, SEED.folders.length, '首次加载目录数应与示例一致');
  assert.strictEqual(first.entries.length, SEED.entries.length, '首次加载文件数应与示例一致');
  assert.strictEqual(first.entries[0].title, '示例配置 · 服务参数');
  assert(first.entries[0].content.includes('server.port=8080'), '示例内容应完整');
  console.log('首次加载 OK：', first.folders.length, '个目录，', first.entries.length, '个文件，数据文件 =', store.file);

  // 改一处内容、调一下顺序、加一个目录，再重读
  const changed = JSON.parse(JSON.stringify(first));
  changed.entries[0].content = 'server.port=9090\n新加的一行';
  changed.entries.reverse();
  changed.folders.push({ id: 'f-test', name: '测试目录', system: false, parentId: 'f-config' });
  store.saveData(changed);
  const reloaded = new DataStore(dir, testProvider(testKey)).loadData();
  assert.strictEqual(reloaded.entries[reloaded.entries.length - 1].content, 'server.port=9090\n新加的一行', '修改后的内容重启后应还在');
  assert.strictEqual(reloaded.entries[0].id, changed.entries[0].id, '调换后的顺序重启后应还在');
  const testFolder = reloaded.folders.find((f) => f.id === 'f-test');
  assert(testFolder && testFolder.parentId === 'f-config', '新建子目录及其 parentId 重启后应还在');
  console.log('保存/重读 OK：内容、顺序、新目录都在');

  // 损坏的数据文件不应让程序崩掉，应回退到示例
  fs.writeFileSync(store.file, '{broken json', 'utf8');
  const recovered = new DataStore(dir, testProvider(testKey)).loadData();
  assert.strictEqual(recovered.entries.length, SEED.entries.length, '损坏文件应回退到示例数据');
  console.log('损坏文件回退 OK');

  // 2) 偏好存取
  store.savePrefs({ theme: 'dark' });
  assert.strictEqual(new DataStore(dir, testProvider(testKey)).loadPrefs().theme, 'dark', '深浅模式应持久保存');
  console.log('偏好存取 OK：theme=dark');

  // 3) 渲染层
  for (const f of ['renderer/index.html', 'renderer/styles.css', 'renderer/renderer.js', 'renderer/i18n.js', 'main.js', 'preload.js', 'store.js', 'build/icon.png', 'build/icon.ico']) {
    assert(fs.existsSync(path.join(root, f)), '缺少文件：' + f);
  }
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  for (const s of ['LockNote', '搜索文件名或内容', '切换深浅模式']) {
    assert(html.includes(s), '界面缺少：' + s);
  }
  const i18nJs = fs.readFileSync(path.join(root, 'renderer/i18n.js'), 'utf8');
  assert(i18nJs.includes('秘记'), '中文语言包缺少：秘记');
  const js = fs.readFileSync(path.join(root, 'renderer/renderer.js'), 'utf8') + i18nJs;
  // 界面文案在 i18n 语言包里（中英两套），顶部/左侧按钮文案是 JS 动态填的，查渲染层 JS
  assert(html.includes('btnLanguage') && html.includes('i18n.js'), '右上角应有中/EN 语言切换按钮且加载 i18n.js');
  assert(i18nJs.includes('New File') && i18nJs.includes('新建文件'), '语言包应含中英两套文案');
  for (const s of ['新建目录', '新建文件', '导入', '导出']) {
    assert(js.includes(s), '界面缺少：' + s);
  }
  const css = fs.readFileSync(path.join(root, 'renderer/styles.css'), 'utf8');
  for (const s of ['文件内容', '星标', '复制']) {
    assert(!html.includes(s) && !js.includes(s), '不应出现：' + s);
  }
  assert(js.includes('编辑'), '渲染层缺少编辑');
  assert(js.includes('保存'), '渲染层缺少保存');
  assert(js.includes('取消'), '渲染层缺少取消');
  assert(js.includes('fileManager.getData'), '渲染层缺少本地数据加载');
  assert(js.includes('fileManager.saveData'), '渲染层缺少本地数据保存');
  assert(js.includes('exportTxt'), '渲染层缺少导出 txt');
  assert(js.includes('exportBackup'), '渲染层缺少导出备份');
  // 7) 顶栏顺序：新建文件（黑底主按钮）、新建目录、导入、导出全部备份；左栏底部那块已去掉
  const actionsIdx = html.indexOf('class="actions"');
  assert(actionsIdx !== -1, '顶栏 actions 应存在');
  const actionsHtml = html.slice(actionsIdx, html.indexOf('</div>', actionsIdx));
  assert(actionsHtml.indexOf('btnNewEntry') < actionsHtml.indexOf('btnNewFolder'), '顶栏新建文件应在新建目录前面');
  assert(actionsHtml.indexOf('btnNewFolder') < actionsHtml.indexOf('btnImport'), '顶栏新建目录应在导入前面');
  assert(actionsHtml.indexOf('btnImport') < actionsHtml.indexOf('btnExportBackup'), '导出全部备份应在导入按钮右边');
  assert(actionsHtml.indexOf('btnNewEntry') !== -1 && actionsHtml.includes('pill primary'), '新建文件应仍是黑底主按钮');
  assert(!js.includes('btnNewFolderSide') && !js.includes('btnBackup'), '左栏底部的新建目录/导出全部备份按钮应已去掉，无残留引用');
  assert(!css.includes('.new-folder'), '左栏底部按钮样式应已去掉');
  assert(js.includes('exportAllBackup') && js.includes('btnExportBackup'), '导出全部备份应走顶栏按钮');
  console.log('顶栏顺序 + 左栏底部去掉检查 OK');
  assert(js.includes('dragstart') && js.includes('drop'), '渲染层缺少拖拽');
  assert(css.includes('font-size:14.5px') && css.includes('line-height:1.95'), '右侧排版应为 14.5px / 1.95 行距');
  assert(css.includes('justify-content:flex-start') || css.includes('justify-content: flex-start'), '编辑按钮组应左对齐');
  // 自适应铺满窗口：不再固定 1280px 宽，两边不留大空白
  assert(!css.includes('width:1280px'), '不应再固定 1280px 宽');
  assert(!html.includes('width=1280'), 'viewport 不应再固定 1280');
  assert(css.includes('.app{height:100dvh') && css.includes('width:100%'), '应用应铺满整个窗口宽度');
  assert(css.includes('var(--side-w,320px)'), '左栏宽度应由 --side-w 控制（可拖拽调整），右栏自适应');
  assert(css.includes('@media (max-width:900px)'), '窗口缩小时应有窄屏适配，不挤坏');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert(mainJs.includes('minWidth: 760'), '窗口最小宽度应放宽到 760，可缩小');

  // 4) 右键菜单重命名/删除（左键只选中/展开/显示内容，不出改名删除按钮）+ 导出按钮移到右栏左上角
  assert(js.includes('selectedFolderId'), '左键选中目录应记录 selectedFolderId');
  assert(!js.includes('data-renamefile') && !js.includes('data-delfile') && !js.includes('data-rename') && !js.includes('data-delfolder'),
    '左键选中后不应再出现重命名/删除按钮');
  assert(!js.includes('folder-tools') && !js.includes('file-tools'), '不应再有行内改名/删除按钮容器');
  assert(!css.includes('.folder-tools') && !css.includes('.file-tools'), '样式里不应再有行内改名/删除按钮');
  assert(html.includes('ctxMenu') && html.includes('ctxRename') && html.includes('ctxDelete'), '应有右键菜单及重命名/删除两项');
  assert(js.includes('contextmenu') && js.includes('openCtxMenu') && js.includes('closeCtxMenu'), '右键应弹出菜单');
  assert(js.includes('deleteFolder'), '删除目录应走确认（连里面文件一起删）');
  assert(js.includes('startRename') && js.includes('commitRename') && js.includes('cancelRename'), '应有行内重命名（回车保存、Esc 取消）');
  assert(js.includes('会一起移入回收站'), '删除目录前应提示里面的文件会一起移入回收站');
  assert(js.includes('deleteEntry'), '删除文件应走确认');
  // “未分类”也能删：不再拦右键菜单/删除，删光后也不自动冒出来
  assert(!js.includes('不弹菜单'), '未分类不应再拦右键菜单');
  assert(!js.includes('if(id === "f-uncat") return'), 'deleteFolder 不应再拦未分类');
  assert(js.includes('目录删光了也不自动新建未分类'), '目录删光后不应自动新建未分类');
  assert(css.includes('.ctx-menu'), '右键菜单应有样式');
  assert(css.includes('.rename-input'), '应有行内重命名输入框样式');
  assert(!js.includes('ed-actions'), '右栏底部那行应去掉');
  assert(!js.includes('只读查看，点左上角'), '底部提示文字应去掉');
  assert(!js.includes('改完点保存才生效'), '底部提示文字应去掉');
  const headIdx = js.indexOf('ed-head');
  assert(headIdx !== -1 && js.indexOf('btnExport', headIdx) !== -1 && js.indexOf('btnExport', headIdx) < js.indexOf('content-box', headIdx), '导出 txt 应在右栏左上角头部，和编辑/保存/取消同一行');
  console.log('右键菜单重命名/删除 + 导出上移 + 自适应检查 OK');

  // 5) Ctrl+F 当前文件内搜索：搜索条常驻右上角，不用 Ctrl+F 才弹；Ctrl+F 只聚焦，Esc 只清空
  assert(js.includes('openFind') && js.includes('closeFind') && js.includes('findStep'), '应有 Ctrl+F 文件内搜索');
  assert(js.includes('find-mark'), '匹配处应高亮');
  assert(js.includes('没有匹配'), '无匹配时应提示');
  assert(css.includes('.find-bar') && css.includes('find-mark'), '搜索弹窗和高亮应有样式');
  assert(css.includes('position:absolute') && css.includes('.editor-scroll'), '搜索条应悬浮在右栏上方，内容包在可滚动区里');
  assert(!css.includes('position:sticky'), '搜索条不应再用 sticky 占位顶开布局');
  assert(js.includes('editor-scroll'), '右栏内容应包在 editor-scroll 里');
  assert(js.includes('var barHtml = findBarHtml();'), '搜索条应常驻渲染，不用 Ctrl+F 才弹出来');
  assert(!js.includes('find.open ? findBarHtml()'), '搜索条不应再按 find.open 条件渲染');
  assert(!js.includes('find.open = false'), 'Esc 不应再把搜索条整个关掉');
  assert(!js.includes('bar.remove()'), '关闭搜索时不应再移除搜索条');
  assert(js.includes('wireFindBar(false)'), '平时渲染搜索条不应抢焦点，只有 Ctrl+F 才聚焦');
  assert(js.includes('Ctrl+F：搜索条常驻，直接让它获取焦点'), 'Ctrl+F 应直接让常驻搜索框获取焦点');
  console.log('Ctrl+F 文件内搜索检查 OK（常驻右上角，Ctrl+F 聚焦，Esc 只清空）');

  // 6) 右栏固定高度 + 滚动条看得见、好拖：按钮行固定在上，内容在区里滚动。
  // 滚动容器必须是白卡片本身（.content-box），.editor-scroll 只做固定高度
  // 的框（overflow:hidden，不滚动）——滚动放外层时文字会溢出卡片、滚动条
  // 跑到面板最右边缘像页面级滚动条。
  assert(css.includes('overflow-y:scroll'), '内容卡片/输入框应用 overflow-y:scroll，滚动条一直看得见');
  assert(css.includes('::-webkit-scrollbar-thumb'), '滚动条滑块应有样式（够粗、好拖）');
  assert(css.includes('scrollbar-width'), '滚动条不应隐藏');
  assert(css.includes('.ed-head{flex:none'), '编辑/导出按钮行应固定在右栏顶部（flex:none）');
  assert(css.includes('.editor-scroll{flex:1;min-height:0;overflow:hidden'), '外层内容区应固定高度且不滚动（overflow:hidden）');
  assert(css.includes('.content-box{flex:1;min-height:0;overflow-y:scroll'), '白卡片本身应占满固定高度、在卡片内滚动');
  assert(!css.includes('.editor-scroll{flex:1;min-height:0;overflow-y:scroll'), '滚动不应再放在外层 .editor-scroll 上');
  assert(css.includes('.content-box::-webkit-scrollbar'), '滚动条样式应挂在卡片上（贴在卡片右边缘里面），不是面板边缘');
  const edHeadIdx = js.indexOf("barHtml + head + '<div class=\"editor-scroll\">'");
  assert(edHeadIdx !== -1, '按钮行应在滚动区外面（head + editor-scroll）');
  assert(!js.includes("'<div class=\"editor-scroll\">' + head"), '按钮行不应再放在滚动区里面跟着滚');
  assert(css.includes('overflow:hidden') && css.includes('height:100dvh'), '整个窗口不应出现页面级滚动');
  // Ctrl+F 搜索框清空时，高亮和计数也要跟着清除
  assert(js.includes('pre0.innerHTML = highlight(e0.content)'), '搜索词清空时应重绘内容去掉黄色高亮');
  assert(js.includes('没有匹配（包括搜索框被清空）') || js.includes('搜索框被清空'), '应有搜索框清空清除高亮的逻辑');
  console.log('右栏固定高度 + 可见滚动条 + 搜索清空清高亮检查 OK');

  // 6a) 右栏长内容底部不再溢出卡片：卡片自己 overflow-y:scroll，内容被卡片
  // 边框裁剪，物理上不可能溢出到卡片外面；下内边距 62px，滚到底最后一行
  // 离卡片底边留 40px；scroll-padding-bottom 让 Ctrl+F 定位的匹配行也不贴底
  assert(css.includes('padding-bottom:62px;scroll-padding-bottom:32px'), '卡片下内边距 62px + scroll-padding-bottom:32px，滚到底最后一行不被裁');
  assert(css.includes('滚动容器必须是白卡片本身'), '应有卡片内滚动的结构说明注释');
  console.log('右栏底部溢出修复检查 OK');

  // 6b) 编辑态输入框固定大小：占满窗口剩余高度，在框里滚动，不留大空白
  assert(css.includes('.field textarea{flex:1;min-height:0;height:100%;resize:none;overflow-y:scroll'), '编辑态输入框应固定占满剩余高度、框内滚动、不可拖拽改高');
  assert(css.includes('.editor-scroll .field{flex:1;min-height:0;display:flex;flex-direction:column;margin-bottom:0}'), '编辑框所在 field 应占满内容区、无底部空白');
  assert(!css.includes('resize:vertical'), '输入框不应再能上下拖拽改高度');
  assert(css.includes('#fContent::-webkit-scrollbar'), '编辑框滚动条应看得见');
  console.log('编辑态输入框固定高度检查 OK');

  // 6c) 左右分界线可拖拽：调左栏宽度，右栏跟着变；宽度保存，重启还在；有合理范围
  assert(html.includes('id="splitter"') && html.includes('role="separator"'), '左栏和右栏之间应有可拖拽的分界线');
  assert(js.includes('initSplitter') && js.includes('applySideWidth') && js.includes('clampSideWidth'), '应有分界线拖拽逻辑');
  assert(js.includes('pointerdown') && js.includes('pointermove') && js.includes('pointerup'), '分界线应支持指针拖拽');
  assert(js.includes('sideWidth') && js.includes('setPrefs({ sideWidth'), '拖完的宽度应保存到偏好里');
  assert(js.includes('sideMin = 200') && js.includes('sideMax = 600'), '左栏宽度应有合理范围（200~600px）');
  assert(css.includes('.splitter') && css.includes('col-resize'), '分界线应有样式和左右拖拽光标');
  assert(css.includes('--side-w'), '左栏宽度应用 CSS 变量控制');
  console.log('左右分界线拖拽检查 OK');

  // 6d) 拖完放开要清掉拖拽样式：文件行和目录行的 dragend 都必须清掉
  // .dragging（opacity:.45），否则被拖的那一行字体颜色一直发灰、变不回去。
  // 凡是不触发重渲染的放开（拖到空白处、拖回原位、拖到自己所在目录、
  // 按 Esc 取消），.dragging 都会残留，所以 dragend 里必须清。
  const dragendCleanups = (js.match(/\.drop-before,\.drop-after,\.drop-target,\.dragging/g) || []).length;
  assert(dragendCleanups >= 2, '文件行和目录行的 dragend 都应清掉 .dragging（连同 drop 指示 class 一起）');
  assert(js.includes('dragend') && js.includes('classList.remove("drop-before","drop-after","drop-target","dragging")'),
    'dragend 应统一清理 drop-before / drop-after / drop-target / dragging');
  console.log('拖拽放开清样式检查 OK');

  // 7) 多级目录与拖拽：支持新建子目录、目录拖拽排序、拖入嵌套以及与文件混排
  assert(js.includes('dragFolderId'), '应有拖目录的状态变量');
  assert(js.includes('draggable="true"') && js.includes('data-folder'), '目录行应可拖拽');
  assert(js.includes('isDescendantFolder') && js.includes('parentId'), '应支持目录嵌套并防止拖入自身或子孙目录');
  assert(js.includes('reorderSiblingInParent') && js.includes('siblingsIn'), '应支持目录与文件混排（目录可放在文件后面）');
  assert(html.includes('ctxNewSubfolder') && js.includes('ctxNewSubfolder'), '右键菜单应支持新建子目录');
  assert(js.includes('drop-before') && js.includes('drop-after') && js.includes('drop-target'), '拖目录时应有上下排序与拖入指示');
  assert(css.includes('.folder-row.drop-before') && css.includes('.folder-row.drop-after') && css.includes('.folder-row.drop-target'), '目录拖拽指示应有样式');
  assert(html.includes('btnPrivacySettings') && html.includes('privacyOverlay') && js.includes('openPrivacyModal'), '顶部应有隐私设置按钮与弹窗');
  console.log('多级目录与拖拽检查 OK');

  // 8) 去掉默认菜单栏：按 Alt 也不出现系统菜单
  assert(mainJs.includes('Menu.setApplicationMenu(null)'), '应用级菜单应设为 null');
  assert(mainJs.includes('win.setMenu(null)') || mainJs.includes('setMenu(null)'), '窗口菜单应去掉');
  assert(mainJs.includes('setMenuBarVisibility(false)'), '按 Alt 也不应弹菜单栏');
  console.log('去掉默认菜单栏检查 OK');

  // 9) 加密存储：data.json 落盘是密文；旧明文自动迁移；解密失败不覆盖
  // （测试用加密提供者 testProvider 在 main() 开头定义）
  const encDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filemanager-enc-'));
  const keyA = nodeCrypto.randomBytes(32);
  const keyB = nodeCrypto.randomBytes(32);
  const encStore = new DataStore(encDir, testProvider(keyA));
  const encData = encStore.loadData();
  encData.entries[0].content = 'server.port=9090\n密码：my-secret-pw';
  encStore.saveData(encData);
  const onDisk = fs.readFileSync(encStore.file, 'utf8');
  assert(onDisk.startsWith('FMAES1\n'), 'data.json 落盘应是带信封头的密文');
  assert(!onDisk.includes('my-secret-pw') && !onDisk.includes('server.port'), '落盘文件里不应出现明文内容/密码');
  const encReloaded = new DataStore(encDir, testProvider(keyA)).loadData();
  assert.strictEqual(encReloaded.entries[0].content, 'server.port=9090\n密码：my-secret-pw', '加密后重读内容应一致');
  // 旧版明文文件：读出后自动重写成密文
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filemanager-legacy-'));
  fs.mkdirSync(legacyDir, { recursive: true });
  fs.writeFileSync(path.join(legacyDir, 'data.json'), JSON.stringify({ folders: SEED.folders, entries: SEED.entries }), 'utf8');
  const legacyStore = new DataStore(legacyDir, testProvider(keyA));
  const legacyData = legacyStore.loadData();
  assert.strictEqual(legacyData.entries.length, SEED.entries.length, '旧明文文件应正常读出');
  assert(fs.readFileSync(legacyStore.file, 'utf8').startsWith('FMAES1\n'), '旧明文读出后应立即重写成密文');
  // 换了密钥（相当于换了 Windows 账号）：解密失败应抛错，且原文件不被覆盖
  const badStore = new DataStore(encDir, testProvider(keyB));
  assert.throws(() => badStore.loadData(), /decrypt/, '解密失败应抛错，不回退到示例数据');
  assert(fs.readFileSync(encStore.file, 'utf8').startsWith('FMAES1\n'), '解密失败后原密文文件不应被覆盖');
  // 不传加密提供者：拒绝读写，绝不静默存明文
  assert.throws(() => new DataStore(encDir), /加密提供者/, '没有加密提供者时应拒绝');
  console.log('加密存储检查 OK：落盘密文、旧明文迁移、解密失败不覆盖');
  // 主进程/渲染层：导出加密、导入解密
  assert(mainJs.includes('safeStorage') && mainJs.includes('isEncryptionAvailable'), '主进程应优先用 safeStorage（DPAPI）');
  assert(mainJs.includes('file:decrypt-text') && mainJs.includes('file:export-txt') && mainJs.includes('file:export-backup'), '应有解密导入、加密导出 IPC');
  assert(mainJs.includes('cryptoProvider.encrypt'), '导出文件应加密后再写盘');
  const preloadJs = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
  assert(preloadJs.includes('decryptText') && preloadJs.includes('getCryptoStatus'), 'preload 应暴露 decryptText / getCryptoStatus');
  assert(js.includes('decryptText') && js.includes('importText'), '导入应先解密再处理');
  assert(js.includes('已加密导出'), '导出时界面应提示“已加密导出”');
  console.log('导出加密 / 导入解密检查 OK');

  // 10) 点 X 缩到托盘，不退出，且静默、不弹任何提醒/通知
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert(main.includes('new Tray'), '应有系统托盘');
  assert(main.includes('win.hide()'), '点 X 应隐藏窗口而不是退出');
  assert(main.includes('before-quit'), '真正退出时应清理托盘');
  assert(main.includes('打开 / 显示') && main.includes('退出'), '托盘菜单应有 打开/显示 和 退出');
  assert(!main.includes('displayBalloon') && !main.includes('new Notification') && !main.includes('已最小化到托盘'),
    '缩到托盘时不应弹提醒/通知：不准有 displayBalloon、Notification 或“已最小化到托盘”');
  console.log('关闭到托盘检查 OK（静默，不弹提醒）');
  console.log('渲染层检查 OK：关键文案、持久化调用、拖拽、排版、左对齐都在');
  console.log('SMOKE PASS');
}

main().catch((e) => { console.error('SMOKE FAIL:', e); process.exit(1); });
