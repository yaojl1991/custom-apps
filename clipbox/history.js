// history.js
// 剪贴板历史的纯逻辑（不依赖 Electron，可在 node 测试里直接跑）：
// 上限、固定（pinned）保留、搜索、清空、图片大小限制。
'use strict';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 图片超过 ~4MB 不收录
const DEFAULT_MAX_ENTRIES = 500;
const MAX_ENTRIES_CHOICES = [100, 300, 500, 1000];

let seq = 0;
function newId() {
  seq += 1;
  return 'e' + Date.now().toString(36) + '-' + seq + '-' + Math.random().toString(36).slice(2, 8);
}

// 一条历史记录：
//   type: 'text' | 'image'
//   text: 文本内容（图片为空字符串）；preview: 列表里显示的摘要
//   imageFile: 图片文件名（存在 userData/images/ 下）；width/height/bytes: 图片信息
//   pinned: 固定后不参与上限淘汰、清空时默认保留、重启还在
//   createdAt: 时间戳；source: 来源应用（能拿到时才有，拿不到为空）
function newEntry({ type, text, imageFile, width, height, bytes, source }) {
  const now = Date.now();
  const cleanText = type === 'text' ? String(text == null ? '' : text) : '';
  return {
    id: newId(),
    type: type === 'image' ? 'image' : 'text',
    text: cleanText,
    preview: type === 'image' ? '图片' : cleanText.slice(0, 200),
    imageFile: imageFile || null,
    width: width || 0,
    height: height || 0,
    bytes: bytes || 0,
    source: source || '',
    pinned: false,
    createdAt: now,
  };
}

// 图片太大（>4MB）不收录：主进程在存图之前先调这个判断。
function shouldSkipImage(bytes) {
  return typeof bytes === 'number' && bytes > MAX_IMAGE_BYTES;
}

// 加一条记录到历史最前面，并按上限淘汰：
//   - 连续重复（和最新一条 hash 相同）不重复收录；
//   - 只淘汰未固定的，固定的永远保留，即使总数超过上限也不动。
// hash 由调用方算好传进来（文本/图片内容 hash），没传就不去重。
function addEntry(entries, entry, maxEntries, hash) {
  const list = Array.isArray(entries) ? entries.slice() : [];
  const max = Number(maxEntries) > 0 ? Number(maxEntries) : DEFAULT_MAX_ENTRIES;
  if (hash && list.length > 0 && list[0].hash === hash) return { entries: list, added: false };
  const item = { ...entry };
  if (hash) item.hash = hash;
  list.unshift(item);
  return { entries: enforceCap(list, max), added: true };
}

// 按上限淘汰未固定条目（固定条目全部保留）。
function enforceCap(entries, maxEntries) {
  const list = Array.isArray(entries) ? entries.slice() : [];
  const max = Number(maxEntries) > 0 ? Number(maxEntries) : DEFAULT_MAX_ENTRIES;
  const pinned = list.filter((e) => e.pinned);
  const unpinned = list.filter((e) => !e.pinned);
  const kept = unpinned.slice(0, max);
  const dropped = unpinned.slice(max);
  // 顺序：仍按时间倒序（固定和未固定按 createdAt 混排）
  const out = pinned.concat(kept).sort((a, b) => b.createdAt - a.createdAt || 0);
  return out;
}

// 淘汰时被丢掉的图片文件名（调用方删文件用）。
function droppedImageFiles(before, after) {
  const keep = new Set(after.map((e) => e.id));
  return before.filter((e) => !keep.has(e.id) && e.imageFile).map((e) => e.imageFile);
}

// 搜索：只按文本内容匹配（图片按“图片”二字和文件名匹配不到就不出结果，
// 文本为空时不匹配）。不区分大小写，前后空格忽略。
function searchEntries(entries, query) {
  const list = Array.isArray(entries) ? entries : [];
  const q = String(query == null ? '' : query).trim().toLowerCase();
  if (!q) return list.slice();
  return list.filter((e) => {
    if (e.type === 'text') return (e.text || '').toLowerCase().includes(q);
    return '图片'.includes(q) || (e.imageFile || '').toLowerCase().includes(q);
  });
}

// 清空：默认保留固定的；deletePinned=true 时连固定的也删。
// 返回 { entries, removedImageFiles }，调用方按 removedImageFiles 删图片文件。
function clearEntries(entries, deletePinned) {
  const list = Array.isArray(entries) ? entries : [];
  const kept = deletePinned ? [] : list.filter((e) => e.pinned);
  const removed = deletePinned ? list : list.filter((e) => !e.pinned);
  return {
    entries: kept,
    removedImageFiles: removed.filter((e) => e.imageFile).map((e) => e.imageFile),
  };
}

// 列表里显示的时间：今天显示 HH:mm，其余显示 M月d日 HH:mm。
function formatTime(ts) {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return hh + ':' + mm;
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hh + ':' + mm;
}

module.exports = {
  MAX_IMAGE_BYTES, DEFAULT_MAX_ENTRIES, MAX_ENTRIES_CHOICES,
  newEntry, newId, shouldSkipImage, addEntry, enforceCap, droppedImageFiles,
  searchEntries, clearEntries, formatTime,
};
