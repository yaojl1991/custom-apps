// renderer.js
// 简贴界面：增量列表渲染、搜索防抖、键盘导航（Ctrl+F / ↑↓ / Enter / Esc）、
// 快速添加折叠面板、固定/删除/清空、设置（呼出快捷键、历史上限、深浅模式）。
// 点一条记录或按 Enter 就把它复制回剪贴板，到原来的地方按 Ctrl+V 粘贴（不自动粘贴）。
'use strict';

const api = window.clipboardManager;
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

const PAGE_SIZE = 60;
const MAX_IMAGE_CACHE = 120;

let entries = [];
let prefs = { theme: 'light', maxEntries: 500, hotkey: 'Alt+C' };
let hotkeyState = { ok: false, requested: 'Alt+C', active: null, fallbackUsed: false, message: '' };
let sysHistory = { supported: false, disabledByApp: false };
let toastTimer = null;
let selectedIndex = 0;
let currentFiltered = [];
let renderedCount = 0;
const imageCache = new Map(); // imageFile -> dataURL（缩略图，限制上限）

const $ = (id) => document.getElementById(id);
const listEl = $('list');
const emptyEl = $('emptyState');

function displayName(accel) {
  if (!accel) return '未设置';
  if (IS_MAC) {
    // CommandOrControl / Super / Command 在 macOS 上都是 Cmd
    return accel.replace(/CommandOrControl/g, 'Cmd').replace(/Super/g, 'Cmd').replace(/Command/g, 'Cmd');
  }
  return accel.replace(/Super/g, 'Win').replace(/CommandOrControl/g, 'Ctrl').replace(/Command/g, 'Cmd');
}

function formatTime(ts) {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return yyyy + '-' + mo + '-' + dd + ' ' + hh + ':' + mm + ':' + ss;
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(text, durationMs) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, durationMs || 1800);
}

const THEME_ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
const THEME_ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const COPY_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const DEL_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

function applyTheme() {
  const isDark = prefs.theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const btn = $('btnTheme');
  if (btn) {
    btn.innerHTML = isDark ? THEME_ICON_SUN : THEME_ICON_MOON;
    btn.title = isDark ? '切换到浅色模式' : '切换到深色模式';
  }
}

function filteredEntries() {
  return entries;
}

function setEmptyText(title, hint) {
  const ps = emptyEl.querySelectorAll('p');
  if (ps[0]) ps[0].textContent = title;
  if (ps[1]) ps[1].textContent = hint;
}

function createEntryNode(e, idx) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'entry' + (e.pinned ? ' pinned' : '') + (idx === selectedIndex ? ' selected' : '');
  row.dataset.id = e.id;
  row.dataset.index = String(idx);

  const body = document.createElement('div');
  body.className = 'entry-body';
  if (e.type === 'image') {
    const img = document.createElement('img');
    img.className = 'entry-thumb';
    img.alt = '图片';
    img.loading = 'lazy';
    body.appendChild(img);
    loadThumb(e, img);
  } else {
    const t = document.createElement('div');
    t.className = 'entry-text';
    t.textContent = e.preview || e.text || '';
    body.appendChild(t);
  }

  const meta = document.createElement('div');
  meta.className = 'entry-meta';
  const time = document.createElement('span');
  time.textContent = formatTime(e.createdAt);
  meta.appendChild(time);
  const typeTag = document.createElement('span');
  typeTag.className = 'tag';
  typeTag.textContent = e.type === 'image'
    ? '图片' + (e.width ? ' ' + e.width + '×' + e.height : '') + (e.bytes ? ' · ' + (e.bytes / 1024).toFixed(0) + 'KB' : '')
    : '文本 ' + (e.text || '').length + ' 字';
  meta.appendChild(typeTag);
  body.appendChild(meta);
  row.appendChild(body);

  const actions = document.createElement('div');
  actions.className = 'entry-actions';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'mini-btn copy-action';
  copyBtn.innerHTML = COPY_ICON_SVG + '<span>复制</span>';
  copyBtn.title = '仅复制到剪贴板（不自动粘贴）';
  copyBtn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    setSelectedIndex(idx, false);
    await copyEntryById(e.id, false);
  });
  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'mini-btn danger';
  delBtn.innerHTML = DEL_ICON_SVG;
  delBtn.title = '删除这条';
  delBtn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await api.deleteEntry(e.id);
  });
  actions.appendChild(copyBtn);
  actions.appendChild(delBtn);
  row.appendChild(actions);

  row.addEventListener('click', async () => {
    setSelectedIndex(idx, false);
    await copyEntryById(e.id, false);
  });
  return row;
}

function updateMoreHint() {
  const old = listEl.querySelector('.list-more-hint');
  if (old) old.remove();
  if (renderedCount < currentFiltered.length) {
    const hint = document.createElement('div');
    hint.className = 'list-more-hint';
    hint.textContent = '向下滚动加载更多（已显示 ' + renderedCount + ' / ' + currentFiltered.length + ' 条）';
    listEl.appendChild(hint);
  }
}

function appendNextPage() {
  if (renderedCount >= currentFiltered.length) return;
  const end = Math.min(renderedCount + PAGE_SIZE, currentFiltered.length);
  const frag = document.createDocumentFragment();
  for (let i = renderedCount; i < end; i++) {
    frag.appendChild(createEntryNode(currentFiltered[i], i));
  }
  const oldHint = listEl.querySelector('.list-more-hint');
  if (oldHint) oldHint.remove();
  listEl.appendChild(frag);
  renderedCount = end;
  updateMoreHint();
}

function render() {
  renderHistory();
}

function renderHistory() {
  currentFiltered = filteredEntries();
  $('countLabel').textContent = entries.length + ' 条';
  emptyEl.hidden = entries.length !== 0;
  setEmptyText('还没有剪贴板历史', '复制点文字或图片，这里就会出现。窗口可以缩到托盘里，后台继续记录。');
  if (entries.length === 0) {
    listEl.innerHTML = '';
    renderedCount = 0;
    selectedIndex = 0;
    return;
  }
  if (selectedIndex >= currentFiltered.length) selectedIndex = 0;
  if (selectedIndex < 0) selectedIndex = 0;

  listEl.innerHTML = '';
  renderedCount = 0;
  const initialCount = Math.max(PAGE_SIZE, selectedIndex + 1);
  const end = Math.min(initialCount, currentFiltered.length);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < end; i++) {
    frag.appendChild(createEntryNode(currentFiltered[i], i));
  }
  listEl.appendChild(frag);
  renderedCount = end;
  updateMoreHint();
}

function setSelectedIndex(nextIdx, scrollIntoView = true) {
  if (!currentFiltered.length) return;
  const clamped = Math.max(0, Math.min(nextIdx, currentFiltered.length - 1));
  if (clamped >= renderedCount) {
    while (renderedCount <= clamped && renderedCount < currentFiltered.length) {
      appendNextPage();
    }
  }
  const prevEl = listEl.querySelector('.entry.selected');
  if (prevEl) prevEl.classList.remove('selected');
  selectedIndex = clamped;
  const nextEl = listEl.querySelector('.entry[data-index="' + selectedIndex + '"]');
  if (nextEl) {
    nextEl.classList.add('selected');
    if (scrollIntoView) nextEl.scrollIntoView({ block: 'nearest' });
  }
}

async function copyEntryById(id, hideAfter) {
  const r = await api.copyEntry(id);
  if (r && r.ok) {
    showToast('已复制回剪贴板，直接粘贴就能用');
    if (hideAfter && api.hideWindow) {
      setTimeout(() => api.hideWindow(), 120);
    }
  } else {
    showToast('复制失败，请再试一次');
  }
}

/* ---------- 快速添加面板 ---------- */
let pendingLibImage = null;

function clearPendingLibImage() {
  pendingLibImage = null;
  $('libImgThumb').src = '';
  $('libImgMeta').textContent = '';
  $('libImgPreview').hidden = true;
  $('libText').placeholder = '输入文字，或直接 Ctrl+V 粘贴 / 拖入图片…（Enter 添加，Shift+Enter 换行）';
}

function setPendingLibImage(dataUrl, sizeBytes, dims) {
  pendingLibImage = { dataUrl, size: sizeBytes };
  $('libImgThumb').src = dataUrl;
  const kb = Math.max(1, Math.round((sizeBytes || 0) / 1024));
  $('libImgMeta').textContent = '待添加图片' + (dims ? ' ' + dims : '') + (sizeBytes ? ' · ' + kb + ' KB' : '');
  $('libImgPreview').hidden = false;
}

async function submitImageDataUrl(dataUrl) {
  const r = await api.addHistoryImageData({ dataUrl });
  if (r && r.ok) {
    clearPendingLibImage();
    setAddPanelOpen(false);
    showToast('图片已添加到剪贴板历史');
  } else if (r && r.error === 'too-large') {
    showToast('图片超过 4MB，加不进去');
  } else {
    showToast('添加失败，请再试一次');
  }
}

function loadLibImageFile(file, autoSubmit = false) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('只支持图片文件');
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    showToast('图片超过 4MB，加不进去');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    if (autoSubmit) {
      await submitImageDataUrl(dataUrl);
    } else {
      setPendingLibImage(dataUrl, file.size, '');
    }
  };
  reader.readAsDataURL(file);
}

async function submitLibraryInput() {
  const text = $('libText').value;
  const hasText = text.trim() !== '';
  const hasImg = !!pendingLibImage;
  if (!hasText && !hasImg) {
    showToast('先输入文字，或 Ctrl+V 粘贴 / 拖入图片');
    return;
  }
  let okCount = 0;
  if (hasText) {
    const r = await api.addHistoryText({ text });
    if (r && r.ok) {
      $('libText').value = '';
      okCount += 1;
    }
  }
  if (hasImg) {
    const r = await api.addHistoryImageData({ dataUrl: pendingLibImage.dataUrl });
    if (r && r.ok) {
      clearPendingLibImage();
      okCount += 1;
    } else if (r && r.error === 'too-large') {
      showToast('图片超过 4MB，加不进去');
      return;
    }
  }
  if (okCount > 0) {
    setAddPanelOpen(false);
    showToast('已添加到剪贴板历史');
  } else {
    showToast('添加失败，请再试一次');
  }
}

function setAddPanelOpen(open) {
  const panel = $('libraryPanel');
  const btn = $('btnToggleAdd');
  panel.hidden = !open;
  if (btn) btn.classList.toggle('active', open);
  if (open) $('libText').focus();
}

function initLibrary() {
  $('btnToggleAdd').addEventListener('click', () => {
    setAddPanelOpen($('libraryPanel').hidden);
  });
  $('btnCloseAdd').addEventListener('click', () => setAddPanelOpen(false));
  $('libraryPanel').addEventListener('click', (ev) => {
    if (ev.target === $('libraryPanel')) setAddPanelOpen(false);
  });
  $('btnLibAddText').addEventListener('click', submitLibraryInput);
  $('btnLibClearImg').addEventListener('click', clearPendingLibImage);
  $('libText').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      submitLibraryInput();
    }
  });
  $('libText').addEventListener('paste', async (ev) => {
    const dt = ev.clipboardData;
    const files = dt && dt.files;
    if (files && files.length > 0) {
      const imgFile = Array.from(files).find((f) => f.type && f.type.startsWith('image/'));
      if (imgFile) {
        ev.preventDefault();
        loadLibImageFile(imgFile, true);
        return;
      }
    }
    const items = dt && dt.items;
    if (items) {
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          ev.preventDefault();
          const file = item.getAsFile();
          if (file) loadLibImageFile(file, true);
          return;
        }
      }
    }
    const pastedText = dt ? dt.getData('text/plain') : '';
    if (!pastedText) {
      const r = await api.readClipboardImagePreview();
      if (r && r.ok && r.dataUrl) {
        await submitImageDataUrl(r.dataUrl);
      } else if (r && r.error === 'too-large') {
        showToast('剪贴板图片超过 4MB，加不进去');
      }
    }
  });

  const box = $('libAddBox');
  document.addEventListener('dragover', (ev) => {
    if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files')) {
      ev.preventDefault();
      if ($('libraryPanel').hidden) setAddPanelOpen(true);
      box.classList.add('drag-over');
    }
  });
  box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
  box.addEventListener('drop', (ev) => {
    box.classList.remove('drag-over');
    const files = ev.dataTransfer && ev.dataTransfer.files;
    if (files && files.length > 0) {
      ev.preventDefault();
      loadLibImageFile(files[0]);
    }
  });
  $('btnLibAddImageFile').addEventListener('click', async () => {
    const r = await api.addHistoryImageFile();
    if (r && r.cancelled) return;
    if (r && r.ok) {
      $('libText').value = '';
      clearPendingLibImage();
      setAddPanelOpen(false);
      showToast('图片已添加到剪贴板历史');
    } else if (r && r.error === 'too-large') showToast('图片超过 4MB，加不进去');
    else showToast('添加失败，请再试一次');
  });
}

function pruneImageCache() {
  if (imageCache.size === 0) return;
  const active = new Set();
  for (const e of entries) if (e.imageFile) active.add(e.imageFile);
  for (const k of imageCache.keys()) {
    if (!active.has(k)) imageCache.delete(k);
  }
}

function cacheThumb(key, dataUrl) {
  if (imageCache.size >= MAX_IMAGE_CACHE && !imageCache.has(key)) {
    const oldest = imageCache.keys().next().value;
    if (oldest !== undefined) imageCache.delete(oldest);
  }
  imageCache.set(key, dataUrl);
}

async function loadThumb(entry, imgEl) {
  if (entry._dataUrl) { imgEl.src = entry._dataUrl; return; }
  if (!entry.imageFile) return;
  if (imageCache.has(entry.imageFile)) { imgEl.src = imageCache.get(entry.imageFile); return; }
  try {
    const r = await api.getImageData(entry.imageFile, true);
    if (r && r.ok) {
      cacheThumb(entry.imageFile, r.dataUrl);
      imgEl.src = r.dataUrl;
    }
  } catch (_) { /* ignore */ }
}

/* ---------- 快捷键设置 ---------- */
function renderHotkeySettings() {
  const radios = document.querySelectorAll('input[name="hotkey"]');
  const isCustom = !['Super+V', 'Alt+V', 'Alt+C', 'CommandOrControl+Shift+V'].includes(prefs.hotkey);
  for (const r of radios) {
    r.checked = r.value === 'custom' ? isCustom : r.value === prefs.hotkey;
  }
  $('customBox').textContent = isCustom
    ? displayName(prefs.hotkey)
    : '点这里录制组合键';
  const st = $('hotkeyStatus');
  let html = '';
  if (hotkeyState.active) {
    html += '<span class="ok">当前生效：' + esc(displayName(hotkeyState.active)) + '</span>';
    if (hotkeyState.fallbackUsed) html += '（已自动降级，原来选的是 ' + esc(displayName(hotkeyState.requested)) + '）';
  } else {
    html += '<span class="ok">当前没有生效的呼出快捷键</span>';
  }
  if (hotkeyState.message) html += '<span class="warn">' + esc(hotkeyState.message) + '</span>';
  st.innerHTML = html;
  $('sysHistoryRow').hidden = !(sysHistory.supported && sysHistory.disabledByApp);
}

async function refreshSysHistoryStatus() {
  try {
    sysHistory = await api.getSystemHistoryStatus();
  } catch (_) { sysHistory = { supported: false, disabledByApp: false }; }
  renderHotkeySettings();
}

async function chooseHotkey(accel) {
  const r = await api.setHotkey(accel);
  if (r && r.cancelled) {
    renderHotkeySettings();
    showToast('已取消，保持原来的快捷键');
    return;
  }
  if (r && r.state) hotkeyState = r.state;
  if (r && r.ok) prefs.hotkey = accel;
  else if (r && r.message) showToast(r.message);
  await refreshSysHistoryStatus();
  renderHotkeySettings();
  if (r && r.ok && hotkeyState.fallbackUsed) showToast('已自动改用 ' + displayName('CommandOrControl+Shift+V') + '，原因见设置');
  else if (r && r.ok) showToast('呼出快捷键已改为 ' + displayName(hotkeyState.active || accel));
}

function initHotkeySettings() {
  if (IS_MAC) {
    // macOS 没有 Win+V（Super+V 是系统粘贴 Cmd+V），隐藏该选项；
    // CommandOrControl+Shift+V 在 Mac 上显示为 Cmd+Shift+V
    const winv = document.querySelector('input[name="hotkey"][value="Super+V"]');
    if (winv) winv.closest('label').hidden = true;
    const cc = document.querySelector('input[name="hotkey"][value="CommandOrControl+Shift+V"]');
    const ccLabel = cc && cc.closest('label').querySelector('b');
    if (ccLabel) ccLabel.textContent = 'Cmd+Shift+V';
  }
  document.querySelectorAll('input[name="hotkey"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.value === 'custom') {
        $('customBox').focus();
        startCapture();
      } else {
        chooseHotkey(radio.value);
      }
    });
  });
  const box = $('customBox');
  box.addEventListener('click', (ev) => {
    ev.preventDefault();
    box.focus();
    startCapture();
  });
  document.addEventListener('keydown', (ev) => {
    if (!capturing) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.key === 'Escape') { stopCapture(true); return; }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(ev.key)) return;
    const key = ev.key.length === 1 ? ev.key.toUpperCase()
      : ({ ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' })[ev.key] || ev.key;
    const parts = [];
    // macOS 上 Ctrl 和 Cmd 是两个键：Ctrl 记为 Control，Cmd 记为 Super
    if (ev.ctrlKey) parts.push(IS_MAC ? 'Control' : 'CommandOrControl');
    if (ev.altKey) parts.push('Alt');
    if (ev.shiftKey) parts.push('Shift');
    if (ev.metaKey) parts.push('Super');
    if (!parts.length) { box.textContent = IS_MAC ? '请至少按住一个组合键（Cmd / Alt / Shift / Ctrl）再按主键' : '请至少按住一个组合键（Ctrl / Alt / Shift / Win）再按主键'; return; }
    parts.push(key);
    const accel = parts.join('+');
    stopCapture(false);
    chooseHotkey(accel);
  }, true);
  box.addEventListener('blur', () => {
    // 延迟判断，避免按 Alt 触发 WebView2 短暂失焦时打断快捷键录制
    setTimeout(() => {
      if (capturing && document.activeElement !== box && !$('settingsPanel').hidden) {
        box.focus();
      }
    }, 20);
  });
}

let capturing = false;
function startCapture() {
  capturing = true;
  const box = $('customBox');
  box.classList.add('listening');
  box.textContent = '正在监听按键…（按 Esc 取消）';
}
function stopCapture(restore = true) {
  capturing = false;
  $('customBox').classList.remove('listening');
  if (restore) renderHotkeySettings();
}

let ctxTargetEntry = null;
let viewerTargetEntry = null;

function closeCtxMenu() {
  $('ctxMenu').hidden = true;
  ctxTargetEntry = null;
}

function openCtxMenu(entry, idx, x, y) {
  setSelectedIndex(idx, false);
  ctxTargetEntry = entry;
  const menu = $('ctxMenu');
  $('ctxViewImage').hidden = entry.type !== 'image';
  menu.hidden = false;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = menu.getBoundingClientRect();
  const left = Math.min(x, Math.max(8, vw - rect.width - 8));
  const top = Math.min(y, Math.max(8, vh - rect.height - 8));
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function closeImageViewer() {
  $('imageViewerOverlay').hidden = true;
  $('imageViewerImg').src = '';
  viewerTargetEntry = null;
}

async function openImageViewer(entry) {
  if (!entry || entry.type !== 'image') return;
  viewerTargetEntry = entry;
  const metaParts = ['图片'];
  if (entry.width && entry.height) metaParts.push(entry.width + '×' + entry.height);
  if (entry.bytes) metaParts.push((entry.bytes / 1024).toFixed(0) + ' KB');
  $('imageViewerMeta').textContent = metaParts.join(' · ');
  $('imageViewerImg').src = '';
  $('imageViewerOverlay').hidden = false;
  if (entry._dataUrl) {
    $('imageViewerImg').src = entry._dataUrl;
    return;
  }
  if (entry.imageFile) {
    const r = await api.getImageData(entry.imageFile, false);
    if (r && r.ok && viewerTargetEntry && viewerTargetEntry.id === entry.id) {
      $('imageViewerImg').src = r.dataUrl;
    } else if (imageCache.has(entry.imageFile)) {
      $('imageViewerImg').src = imageCache.get(entry.imageFile);
    }
  }
}

async function copyAndPasteById(id) {
  if (api.copyAndPasteEntry) {
    const r = await api.copyAndPasteEntry(id);
    if (!r || !r.ok) showToast('复制失败，请再试一次');
    else if (r.pasteSimulated === false) showToast(r.message || '已复制，请手动粘贴', 6000);
  } else {
    await copyEntryById(id, true);
  }
}

/* ---------- 设置 & 键盘导航 ---------- */
function initSettingsAndKeyboard() {
  const closeSettings = () => {
    if (capturing) stopCapture(true);
    $('settingsPanel').hidden = true;
    $('btnSettings').classList.remove('active');
  };
  $('btnSettings').addEventListener('click', () => {
    const p = $('settingsPanel');
    p.hidden = !p.hidden;
    $('btnSettings').classList.toggle('active', !p.hidden);
  });
  $('btnCloseSettings').addEventListener('click', closeSettings);
  $('settingsPanel').addEventListener('click', (ev) => {
    if (ev.target === $('settingsPanel')) closeSettings();
  });

  $('btnTheme').addEventListener('click', async () => {
    prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    await api.setPrefs({ theme: prefs.theme });
  });

  const closeConfirm = () => { $('confirmOverlay').hidden = true; };
  $('btnCloseConfirm').addEventListener('click', closeConfirm);
  $('confirmCancel').addEventListener('click', closeConfirm);
  $('confirmOverlay').addEventListener('click', (ev) => {
    if (ev.target === $('confirmOverlay')) closeConfirm();
  });
  $('confirmKeepPinned').addEventListener('click', async () => {
    closeConfirm();
    const r = await api.clearAll(false);
    showToast(r && r.ok ? '已清空（手动添加的条目已保留）' : '清空失败');
  });
  $('confirmOk').addEventListener('click', async () => {
    closeConfirm();
    const r = await api.clearAll(true);
    showToast(r && r.ok ? '已清空全部历史' : '清空失败');
  });

  $('btnClear').addEventListener('click', () => {
    if (!entries.length) { showToast('历史已经是空的'); return; }
    const hasPinned = entries.some((e) => e.pinned);
    $('confirmDesc').textContent = hasPinned
      ? '确定要清空剪贴板历史吗？你可以选择保留手动添加的条目，或全部清空。'
      : '确定要清空全部剪贴板历史吗？此操作无法撤销。';
    $('confirmKeepPinned').hidden = !hasPinned;
    $('confirmOverlay').hidden = false;
  });

  $('maxEntries').addEventListener('change', async (ev) => {
    const v = Number(ev.target.value);
    prefs = await api.setPrefs({ maxEntries: v });
    showToast('历史上限已改为 ' + v + ' 条');
  });
  const autoStartEl = $('autoStartToggle');
  if (autoStartEl && api.setAutoStart) {
    autoStartEl.addEventListener('change', async () => {
      const want = Boolean(autoStartEl.checked);
      autoStartEl.disabled = true;
      try {
        const res = await api.setAutoStart(want);
        autoStartEl.checked = Boolean(res);
        showToast(res ? '已开启开机自动启动' : '已关闭开机自动启动');
      } catch (ex) {
        autoStartEl.checked = !want;
        showToast('设置开机启动失败：' + (ex && ex.message ? ex.message : ex));
      } finally {
        autoStartEl.disabled = false;
      }
    });
  }

  $('btnRestoreSysHistory').addEventListener('click', async () => {
    const r = await api.restoreSystemHistory();
    if (r && r.ok) {
      showToast('已恢复 Windows 剪贴板历史');
      await refreshSysHistoryStatus();
    } else {
      showToast('恢复失败：' + (r && r.error ? r.error : '未知错误'));
    }
  });

  // 滚动到底部自动加载下一页
  listEl.addEventListener('scroll', () => {
    if (renderedCount >= currentFiltered.length) return;
    if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 160) {
      appendNextPage();
    }
  });

  // 右键菜单：条目上显示自定义菜单（复制并粘贴 / 查看图片 / 复制 / 删除），其余非输入区域禁用浏览器默认菜单
  document.addEventListener('contextmenu', (ev) => {
    const entryEl = ev.target && ev.target.closest ? ev.target.closest('.entry') : null;
    if (entryEl) {
      ev.preventDefault();
      const idx = Number(entryEl.dataset.index);
      const entry = currentFiltered[idx];
      if (entry) openCtxMenu(entry, idx, ev.clientX, ev.clientY);
      return;
    }
    const tag = ev.target && ev.target.tagName;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && ev.target.type !== 'radio' && ev.target.type !== 'checkbox')) {
      return;
    }
    ev.preventDefault();
  });

  document.addEventListener('click', (ev) => {
    const menu = $('ctxMenu');
    if (!menu.hidden && !menu.contains(ev.target)) closeCtxMenu();
  });
  listEl.addEventListener('scroll', closeCtxMenu);

  $('ctxCopyPaste').addEventListener('click', async () => {
    const target = ctxTargetEntry;
    closeCtxMenu();
    if (target) await copyAndPasteById(target.id);
  });
  $('ctxViewImage').addEventListener('click', async () => {
    const target = ctxTargetEntry;
    closeCtxMenu();
    if (target) await openImageViewer(target);
  });
  $('ctxCopy').addEventListener('click', async () => {
    const target = ctxTargetEntry;
    closeCtxMenu();
    if (target) await copyEntryById(target.id, false);
  });
  $('ctxDelete').addEventListener('click', async () => {
    const target = ctxTargetEntry;
    closeCtxMenu();
    if (target) await api.deleteEntry(target.id);
  });

  $('btnCloseImageViewer').addEventListener('click', closeImageViewer);
  $('imageViewerOverlay').addEventListener('click', (ev) => {
    if (ev.target === $('imageViewerOverlay')) closeImageViewer();
  });
  $('btnViewerCopy').addEventListener('click', async () => {
    if (viewerTargetEntry) await copyEntryById(viewerTargetEntry.id, false);
  });
  $('btnViewerCopyPaste').addEventListener('click', async () => {
    const target = viewerTargetEntry;
    closeImageViewer();
    if (target) await copyAndPasteById(target.id);
  });

  // 全局键盘导航：↑↓ / Enter / Esc
  document.addEventListener('keydown', async (ev) => {
    if (capturing) return;
    const settingsOpen = !$('settingsPanel').hidden;
    const viewerOpen = !$('imageViewerOverlay').hidden;
    const addOpen = !$('libraryPanel').hidden;
    const confirmOpen = !$('confirmOverlay').hidden;
    const updateOpen = !$('updateOverlay').hidden;

    if (ev.key === 'Escape') {
      if (!$('ctxMenu').hidden) {
        closeCtxMenu();
        return;
      }
      if (updateOpen) {
        $('updateOverlay').hidden = true;
        return;
      }
      if (confirmOpen) {
        closeConfirm();
        return;
      }
      if (viewerOpen) {
        closeImageViewer();
        return;
      }
      if (settingsOpen) {
        closeSettings();
        return;
      }
      if (addOpen) {
        setAddPanelOpen(false);
        return;
      }
      if (api.minimizeWindow) api.minimizeWindow();
      return;
    }

    if (settingsOpen || viewerOpen || addOpen || confirmOpen || updateOpen) return;
    const active = document.activeElement;
    if (active && active.tagName === 'TEXTAREA') return;

    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setSelectedIndex(selectedIndex + 1, true);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setSelectedIndex(selectedIndex - 1, true);
    } else if (ev.key === 'Enter' && !ev.isComposing) {
      if (active && active.tagName === 'BUTTON' && active.classList.contains('pill')) return;
      const target = currentFiltered[selectedIndex];
      if (target) {
        ev.preventDefault();
        await copyEntryById(target.id, ev.shiftKey);
      }
    }
  });
}

/* ---------- 自动更新 ---------- */
let activeUpdateInfo = null;

function formatUpdateNotesHtml(raw) {
  const text = String(raw || '').trim();
  if (!text) return '<p style="margin:0">本次更新包含体验优化与问题修复。</p>';
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#{1,4}\s/.test(l));
  const items = (lines.length ? lines : [text]).map((l) => {
    const clean = l.replace(/^[-*•]\s+/, '');
    const fmt = esc(clean)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return '<li>' + fmt + '</li>';
  });
  return '<ul class="update-notes-list">' + items.join('') + '</ul>';
}

function setUpdateProgressUI(active, p) {
  const wrap = $('updateProgressWrap');
  const footer = $('updateFooter');
  if (wrap) wrap.hidden = !active;
  if (footer) footer.hidden = active;
  if (!active) return;
  const prog = p || {};
  const mb = (n) => ((Number(n) || 0) / (1024 * 1024)).toFixed(1) + ' MB';
  $('updateProgressLabel').textContent = prog.stage === 'installing' ? '正在准备安装…' : '正在下载更新包…';
  $('updateProgressNums').textContent = prog.total > 0
    ? mb(prog.downloaded) + ' / ' + mb(prog.total) + ' · ' + (prog.percent || 0) + '%'
    : mb(prog.downloaded);
  $('updateProgressBar').style.width = (prog.total > 0 ? (prog.percent || 0) : 15) + '%';
}

function showUpdateModal(info) {
  activeUpdateInfo = info;
  const cur = info.currentVersion || '0.0.1';
  const dateHtml = info.publishedAt ? '<span class="update-sub-date">' + esc(info.publishedAt) + '</span>' : '';
  $('updateSub').innerHTML = 'v' + esc(cur) + ' → <span class="update-sub-new">v' + esc(info.latestVersion) + '</span>' + dateHtml;
  $('updateNotesTitle').textContent = 'v' + info.latestVersion + ' 更新内容';
  $('updateNotesScroll').innerHTML = formatUpdateNotesHtml(info.notes);
  setUpdateProgressUI(false);
  $('updateNowBtn').disabled = false;
  $('updateNowBtn').textContent = '立即更新';
  $('updateOverlay').hidden = false;
}

function initUpdater() {
  const closeUpd = () => { $('updateOverlay').hidden = true; };
  $('btnCloseUpdate').addEventListener('click', closeUpd);
  $('updateSkipBtn').addEventListener('click', closeUpd);
  $('updateOverlay').addEventListener('click', (ev) => {
    if (ev.target === $('updateOverlay')) closeUpd();
  });
  if (api.onUpdateProgress) {
    api.onUpdateProgress((p) => {
      if (!$('updateOverlay').hidden) setUpdateProgressUI(true, p);
    });
  }
  $('updateNowBtn').addEventListener('click', async () => {
    if (!activeUpdateInfo || !api.installUpdate) return;
    const btn = $('updateNowBtn');
    btn.disabled = true;
    btn.textContent = '正在下载…';
    setUpdateProgressUI(true, { downloaded: 0, total: 0, percent: 0, stage: 'downloading' });
    try {
      await api.installUpdate(activeUpdateInfo.downloadUrl);
    } catch (err) {
      setUpdateProgressUI(false);
      btn.disabled = false;
      btn.textContent = '立即更新';
      showToast('更新失败：' + (err && err.message ? err.message : err));
    }
  });

  const verBtn = $('appVersionBadge');
  verBtn.addEventListener('click', async () => {
    if (!api.checkUpdate) return;
    const oldText = verBtn.textContent;
    verBtn.textContent = '检查中…';
    verBtn.disabled = true;
    try {
      const info = await api.checkUpdate();
      if (info && info.hasUpdate) showUpdateModal(info);
      else showToast('当前已是最新版本（' + oldText + '）');
    } catch (err) {
      showToast('检查更新失败：' + (err && err.message ? err.message : err));
    } finally {
      verBtn.textContent = oldText;
      verBtn.disabled = false;
    }
  });

  // 启动后延迟静默检查一次更新
  if (api.checkUpdate) {
    setTimeout(async () => {
      try {
        const info = await api.checkUpdate();
        if (info && info.hasUpdate) showUpdateModal(info);
      } catch (_) { /* 静默忽略启动检查失败 */ }
    }, 2500);
  }
}

/* ---------- 启动 & 推送 ---------- */
async function init() {
  const data = await api.getData();
  entries = data.entries || [];
  prefs = { ...prefs, ...(data.prefs || {}) };
  hotkeyState = data.hotkeyState || hotkeyState;
  if (data.userDataDir) $('storagePath').textContent = data.userDataDir;
  $('maxEntries').value = String(prefs.maxEntries || 500);
  if ($('autoStartToggle') && api.getAutoStart) {
    try { $('autoStartToggle').checked = Boolean(await api.getAutoStart()); } catch (_) {}
  }
  if (api.getVersion) {
    try {
      const ver = await api.getVersion();
      if (ver) $('appVersionBadge').textContent = 'v' + ver;
    } catch (_) { /* ignore */ }
  }
  applyTheme();
  initSettingsAndKeyboard();
  initHotkeySettings();
  initLibrary();
  initUpdater();
  renderHotkeySettings();
  await refreshSysHistoryStatus();
  render();
  api.onHistoryUpdated((next) => {
    entries = next || [];
    pruneImageCache();
    render();
  });
  api.onHotkeyChanged((state) => {
    hotkeyState = state;
    renderHotkeySettings();
  });
}
init();

// 测试钩子：只在截图探针里调用，往列表里塞几条示例记录（不写盘、不碰真实剪贴板）。
window.__injectSample = function () {
  const now = Date.now();
  const cv = document.createElement('canvas');
  cv.width = 320; cv.height = 180;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 320, 180);
  g.addColorStop(0, '#2563eb'); g.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 180);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 28px sans-serif';
  ctx.fillText('示例图片', 20, 100);
  const sample = [
    { id: 's1', type: 'text', text: 'https://example.com/订单-20261210\n这是刚复制的示例文本，点一下就能复制回去直接粘贴。', preview: 'https://example.com/订单-20261210\n这是刚复制的示例文本，点一下就能复制回去直接粘贴。', imageFile: null, width: 0, height: 0, bytes: 0, source: '', pinned: true, createdAt: now - 1000 },
    { id: 's2', type: 'image', text: '', preview: '图片', imageFile: null, width: 320, height: 180, bytes: 18234, source: '', pinned: false, createdAt: now - 60000, _dataUrl: cv.toDataURL() },
    { id: 's3', type: 'text', text: '13800000000', preview: '13800000000', imageFile: null, width: 0, height: 0, bytes: 0, source: '', pinned: false, createdAt: now - 3600000 },
    { id: 's4', type: 'text', text: '今天下午三点开会，记得带上上周的报表。会议室在二楼，提前十分钟到。', preview: '今天下午三点开会，记得带上上周的报表。会议室在二楼，提前十分钟到。', imageFile: null, width: 0, height: 0, bytes: 0, source: '', pinned: false, createdAt: now - 86400000 },
  ];
  entries = sample;
  render();
  renderHotkeySettings();
  return { sampleCount: sample.length };
};
