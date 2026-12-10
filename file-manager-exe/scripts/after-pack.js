// scripts/after-pack.js
// electron-builder afterPack 钩子：删掉 Electron 自带、但本应用
// 从来用不上的文件，让便携 exe 更小、Windows 上每次启动时
// 自解压到临时目录的东西更少、启动更快。
//
// 删的都是启动时不加载的数据文件，不动任何代码和渲染资源：
//   - locales/*.pak：只留 en-US（Chromium 默认语言）和 zh-CN / zh-TW
//     （用户语言）；其余 52 个语言包共约 41MB 全删。
//   - LICENSES.chromium.html：约 15MB 的许可证文本，启动不读。
// 不删 ffmpeg.dll / GPU 相关 dll：虽然本应用不播媒体、
// 但删它们有导致 Chromium 加载异常的风险，不值得省这几 MB。
'use strict';

const fs = require('fs');
const path = require('path');

const KEEP_LOCALES = new Set(['en-US.pak', 'zh-CN.pak', 'zh-TW.pak']);
const DROP_FILES = ['LICENSES.chromium.html'];

async function afterPack(context) {
  const outDir = context.appOutDir;
  let saved = 0;
  const localesDir = path.join(outDir, 'locales');
  try {
    for (const name of fs.readdirSync(localesDir)) {
      if (!KEEP_LOCALES.has(name)) {
        const p = path.join(localesDir, name);
        saved += fs.statSync(p).size;
        fs.unlinkSync(p);
      }
    }
  } catch (e) {
    console.log('[after-pack] locales 清理跳过：' + e.message);
  }
  for (const name of DROP_FILES) {
    try {
      const p = path.join(outDir, name);
      saved += fs.statSync(p).size;
      fs.unlinkSync(p);
    } catch (_) { /* 文件不存在就跳过 */ }
  }
  console.log('[after-pack] 已删未用文件，约省 ' + (saved / 1024 / 1024).toFixed(1) + ' MB（解压后体积）');
}

module.exports = afterPack;
module.exports.default = afterPack;
