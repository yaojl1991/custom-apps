// library.js
// “粘贴框”（常用粘贴内容库）的纯逻辑（不依赖 Electron，可在 node 测试里直接跑）：
// 跟自动记录的剪贴板历史完全分开——手动添加、单独存 library.json、
// 不受历史 500 条上限影响、不被自动淘汰、不参与历史的去重/清空。
// 一条内容：文字或图片，带名字/备注；顺序由数组顺序决定（拖拽排序改的就是它）。
'use strict';

const { newId } = require('./history');

// 名字默认取文字第一行（最多 20 字），图片默认叫“图片”。
function defaultName({ type, text }) {
  if (type === 'image') return '图片';
  const first = String(text || '').split(/\r?\n/)[0].trim();
  if (!first) return '未命名';
  return first.length > 20 ? first.slice(0, 20) + '…' : first;
}

function newLibraryEntry({ type, text, imageFile, width, height, bytes, name, note }) {
  const now = Date.now();
  const cleanText = type === 'text' ? String(text == null ? '' : text) : '';
  return {
    id: 'lib-' + newId(),
    type: type === 'image' ? 'image' : 'text',
    name: String(name == null ? '' : name).trim() || defaultName({ type, text: cleanText }),
    note: String(note == null ? '' : note).trim(),
    text: cleanText,
    preview: type === 'image' ? '图片' : cleanText.slice(0, 200),
    imageFile: imageFile || null,
    width: width || 0,
    height: height || 0,
    bytes: bytes || 0,
    pinned: false,
    createdAt: now,
  };
}

// 搜索：名字、备注、文字内容都匹配（不区分大小写）；图片按“图片”二字匹配。
function searchLibrary(list, query) {
  const arr = Array.isArray(list) ? list : [];
  const q = String(query == null ? '' : query).trim().toLowerCase();
  if (!q) return arr.slice();
  return arr.filter((e) => {
    if ((e.name || '').toLowerCase().includes(q)) return true;
    if ((e.note || '').toLowerCase().includes(q)) return true;
    if (e.type === 'text') return (e.text || '').toLowerCase().includes(q);
    return '图片'.includes(q);
  });
}

// 改一条的名字/备注/文字（图片不改文字）。返回新数组，未找到返回原样。
function updateLibraryEntry(list, id, patch) {
  const arr = Array.isArray(list) ? list.slice() : [];
  const idx = arr.findIndex((e) => e.id === id);
  if (idx === -1) return arr;
  const e = { ...arr[idx] };
  if (patch.name !== undefined) e.name = String(patch.name).trim() || e.name;
  if (patch.note !== undefined) e.note = String(patch.note).trim();
  if (patch.text !== undefined && e.type === 'text') {
    e.text = String(patch.text);
    e.preview = e.text.slice(0, 200);
  }
  arr[idx] = e;
  return arr;
}

// 拖拽排序：把 id 的那条移到 toIndex 位置（越界夹到首尾），返回新数组。
function moveLibraryEntry(list, id, toIndex) {
  const arr = Array.isArray(list) ? list.slice() : [];
  const from = arr.findIndex((e) => e.id === id);
  if (from === -1) return arr;
  const [item] = arr.splice(from, 1);
  const to = Math.max(0, Math.min(Number.isFinite(toIndex) ? toIndex : arr.length, arr.length));
  arr.splice(to, 0, item);
  return arr;
}

module.exports = { newLibraryEntry, searchLibrary, updateLibraryEntry, moveLibraryEntry };
