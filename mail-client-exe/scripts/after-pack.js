// scripts/after-pack.js
// electron-builder afterPack 钩子：删掉 Electron 自带、但本应用不用的
// 多余语言包（只保留 en-US / zh-CN / zh-TW）和 LICENSES.chromium.html，
// 减小便携 exe 体积并加快每次启动自解压速度。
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
