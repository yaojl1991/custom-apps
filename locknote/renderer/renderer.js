
(function(){
  "use strict";

  var t = window.I18N.t;

  /* ---------- icons ---------- */
  function icon(paths, size){
    return '<svg width="'+(size||18)+'" height="'+(size||18)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
  }
  var I = {
    folderPlus: icon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v6M9 14h6"/>',17),
    upload: icon('<path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',17),
    pencil: icon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',17),
    search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',18),
    sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',19),
    moon: icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',19),
    folder: icon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',19),
    chev: icon('<path d="m9 5 7 7-7 7"/>',15),
    gear: icon('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1z"/>',16),
    globe: icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',16),
    key: icon('<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M17 6l3 3M14 9l2.5 2.5"/>',16),
    file: icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',16),
    edit: icon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',15),
    trash: icon('<path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13"/>',15),
    download: icon('<path d="M12 4v12m0 0 4-4m-4 4-4-4"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',16),
    plus: icon('<path d="M12 5v14M5 12h14"/>',17),
    lock: icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',14),
    unlock: icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',14),
    close: icon('<path d="M18 6 6 18M6 6l12 12"/>',16),
    checkSquare: icon('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/>',16),
    grip: icon('<circle cx="9" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1" fill="currentColor" stroke="none"/>',14),
    check: icon('<path d="m4.5 12.5 5 5 10-11"/>',13)
  };

  /* ---------- state (in-memory; sample entries are generic) ---------- */
  var seq = 100;
  function uid(p){ return p + (++seq); }

  var folders = [];

  var entries = [];

  var currentFolderId = "f-config";  // where new / imported files land
  var expanded = {};                 // folderId -> bool; default expanded
  var query = "";
  var selectedId = null;
  var selectedFolderId = null;  // left-clicked directory row: its rename/delete buttons show
  var renaming = null;          // { kind: "folder" | "file", id: string } — inline rename in progress
  var dataReady = false;   // persist only after first load, never overwrite saved data with empty state
  var dragId = null;        // 正在拖的文件 id
  var dragFolderId = null;  // 正在拖的目录 id（支持同级排序与拖入目标目录嵌套）
  var isEditing = false;  // right panel is read-only until 编辑 is clicked
  var lockHash = null;    // "v1:<salt>:<sha256>"，存在加密 data.json 中
  var privacyUnlocked = false;
  var privacyIdleMs = 15 * 60 * 1000; // 无操作自动锁定时间（0 = 不自动锁定）
  var privacyLockOnHide = true;       // 最小化 / 隐藏到托盘时自动锁定
  var privacyClearSearchOnLock = true; // 锁定隐私时清空当前搜索词
  var idleLockTimer = null;
  var trash = { folders: [], entries: [] };
  var viewingTrash = false;
  var todos = [];            // { id, text, done }，与 folders/entries 一起存进加密 data.json
  var viewingTodos = false;  // 右栏当前显示待办清单（点左栏待办事项条目进入，点文件/目录退出）
  var todoDoneOpen = true;   // 已完成区是否展开
  var editingTodoId = null;  // 正在双击编辑的待办 id
  var dragTodoId = null;     // 正在拖的待办 id

  function isOpen(id){ return expanded[id] !== false; }

  /* ---------- helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function esc(s){
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function highlight(text){
    var safe = esc(text);
    if(!query) return safe;
    var pattern = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return safe.replace(new RegExp("(" + pattern + ")", "gi"), "<mark>$1</mark>");
  }
  function folderById(id){ return folders.filter(function(f){ return f.id===id; })[0] || null; }
  function entryById(id){ return entries.filter(function(e){ return e.id===id; })[0] || null; }
  function displayFolderName(f){
    if(!f) return t("uncategorized");
    if(f.id === "f-uncat" && f.name === "未分类") return t("uncategorized");
    return f.name;
  }
  function folderName(id){ var f=folderById(id); return f ? displayFolderName(f) : t("uncategorized"); }
  function folderParentId(f){ return (f && f.parentId) ? f.parentId : null; }
  function childFoldersOf(parentId){
    var pid = parentId || null;
    return folders.filter(function(f){ return folderParentId(f) === pid; });
  }
  function isDescendantFolder(candidateId, ancestorId){
    if(!candidateId || !ancestorId) return false;
    if(candidateId === ancestorId) return true;
    var cur = folderById(candidateId);
    var seen = {};
    while(cur && cur.parentId && !seen[cur.id]){
      seen[cur.id] = true;
      if(cur.parentId === ancestorId) return true;
      cur = folderById(cur.parentId);
    }
    return false;
  }
  function collectDescendantIds(rootId){
    var ids = [];
    var seen = {};
    var queue = [rootId];
    while(queue.length){
      var cur = queue.shift();
      if(!cur || seen[cur]) continue;
      seen[cur] = true;
      ids.push(cur);
      childFoldersOf(cur).forEach(function(cf){ queue.push(cf.id); });
    }
    return ids;
  }
  function normalizeFolders(){
    folders.forEach(function(f){
      if(!f) return;
      var pid = folderParentId(f);
      if(!pid || pid === f.id || !folderById(pid)){
        f.parentId = null;
        return;
      }
      // 防止循环引用
      var cur = folderById(pid);
      var seen = {};
      seen[f.id] = true;
      while(cur){
        if(seen[cur.id]){ f.parentId = null; break; }
        seen[cur.id] = true;
        cur = cur.parentId ? folderById(cur.parentId) : null;
      }
    });
  }
  function filesIn(folderId){ return entries.filter(function(e){ return e.folderId === folderId; }); }
  function moveFolderToRoot(fid){
    var idx = folders.findIndex(function(f){ return f.id === fid; });
    if(idx < 0) return;
    var df = folders[idx];
    if(!folderParentId(df)) return;
    folders.splice(idx, 1);
    df.parentId = null;
    delete df.order;
    folders.push(df);
    toast(t("movedToRoot", { name: df.name }));
    renderAll(true);
  }
  function siblingsIn(parentId){
    var pid = parentId || null;
    var cFolders = childFoldersOf(pid);
    var cFiles = pid ? filesIn(pid) : [];
    var list = [];
    cFolders.forEach(function(f, idx){
      list.push({ kind: "folder", item: f, fallback: idx });
    });
    cFiles.forEach(function(e, idx){
      list.push({ kind: "file", item: e, fallback: cFolders.length + idx });
    });
    var hasCustomOrder = list.some(function(x){ return typeof x.item.order === "number"; });
    if(hasCustomOrder){
      list.sort(function(a, b){
        var oa = (typeof a.item.order === "number") ? a.item.order : (100000 + a.fallback);
        var ob = (typeof b.item.order === "number") ? b.item.order : (100000 + b.fallback);
        return oa - ob;
      });
    }
    return list;
  }
  function reorderSiblingInParent(parentId, movingKind, movingId, targetKind, targetId, after){
    var movingItem = movingKind === "folder" ? folderById(movingId) : entryById(movingId);
    if(!movingItem) return;
    var list = siblingsIn(parentId).filter(function(x){
      return !(x.kind === movingKind && x.item.id === movingId);
    });
    var to = list.findIndex(function(x){ return x.kind === targetKind && x.item.id === targetId; });
    var entry = { kind: movingKind, item: movingItem, fallback: 0 };
    if(to < 0){
      list.push(entry);
    } else {
      list.splice(after ? to + 1 : to, 0, entry);
    }
    list.forEach(function(x, i){ x.item.order = i; });
  }
  function countFolderFilesRecursive(folderId){
    var total = 0;
    collectDescendantIds(folderId).forEach(function(fid){
      total += filesIn(fid).length;
    });
    return total;
  }
  function matches(e){
    if(isEntryLocked(e)) return false;
    if(!query) return true;
    var hay = (e.title + " " + e.content).toLowerCase();
    return hay.indexOf(query) !== -1;
  }

  function hasLockedFolders(){
    return folders.some(function(f){ return Boolean(f.locked); });
  }
  function isFolderLocked(f){
    if(!f || privacyUnlocked) return false;
    var cur = f;
    var seen = {};
    while(cur && !seen[cur.id]){
      if(cur.locked) return true;
      seen[cur.id] = true;
      cur = cur.parentId ? folderById(cur.parentId) : null;
    }
    return false;
  }
  function isEntryLocked(e){
    if(!e) return false;
    return isFolderLocked(folderById(e.folderId));
  }
  function firstUnlockedEntryId(){
    for(var i=0;i<entries.length;i++){
      if(!isEntryLocked(entries[i])) return entries[i].id;
    }
    return null;
  }
  function updateLockBtn(){
    var btn = $("btnPrivacySettings");
    if(!btn) return;
    btn.style.display = "inline-flex";
    var unlocked = hasLockedFolders() && privacyUnlocked;
    btn.innerHTML = I.gear + "<span>" + t("settings") + "</span>";
    btn.title = unlocked ? t("settingsUnlocked") : t("settings");
  }
  function resetIdleTimer(){
    clearTimeout(idleLockTimer);
    if(privacyIdleMs > 0 && hasLockedFolders() && privacyUnlocked){
      idleLockTimer = setTimeout(function(){ lockPrivacy(true); }, privacyIdleMs);
    }
  }
  function lockPrivacy(showMsg){
    clearTimeout(idleLockTimer);
    if(!privacyUnlocked) return;
    privacyUnlocked = false;
    if(privacyClearSearchOnLock){
      query = "";
      if($("searchInput")) $("searchInput").value = "";
      find.term = ""; find.idx = 0; find.matches = [];
    }
    var cur = selectedId ? entryById(selectedId) : null;
    if(cur && isEntryLocked(cur)){
      isEditing = false;
      selectedId = firstUnlockedEntryId();
    }
    updateLockBtn();
    renderAll(true);
    if(showMsg) toast(t("privacyFoldersLocked"));
  }
  function sha256Hex(str){
    if(window.crypto && window.crypto.subtle && window.TextEncoder){
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)).then(function(buf){
        return Array.prototype.map.call(new Uint8Array(buf), function(b){
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    }
    var h = 2166136261;
    for(var i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Promise.resolve(("00000000" + (h >>> 0).toString(16)).slice(-8));
  }
  function randomHex(len){
    var arr = new Uint8Array(len);
    if(window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for(var i=0;i<len;i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(arr, function(b){ return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function hashPassword(pwd, salt){
    var s = salt || randomHex(12);
    return sha256Hex(s + ":" + pwd).then(function(hex){ return "v1:" + s + ":" + hex; });
  }
  function verifyPassword(pwd, stored){
    if(!stored) return Promise.resolve(false);
    var parts = String(stored).split(":");
    if(parts.length !== 3 || parts[0] !== "v1") return Promise.resolve(false);
    return hashPassword(pwd, parts[1]).then(function(h){ return h === stored; });
  }

  var lockModalMode = "unlock";
  var lockModalCb = null;
  function closeLockModal(){
    var ov = $("lockOverlay");
    if(ov) ov.classList.remove("open");
    lockModalCb = null;
  }
  function openLockModal(mode, title, desc, cb){
    lockModalMode = mode;
    lockModalCb = cb;
    $("lockModalTitle").textContent = title;
    $("lockModalDesc").textContent = desc;
    $("lockOldInput").value = "";
    $("lockPassInput").value = "";
    $("lockConfirmInput").value = "";
    $("lockError").textContent = "";
    $("lockOldInput").style.display = mode === "change" ? "block" : "none";
    $("lockConfirmInput").style.display = (mode === "setup" || mode === "change") ? "block" : "none";
    $("lockPassInput").placeholder = mode === "unlock" ? t("enterPrivacyPassword") : t("setPrivacyPasswordPlaceholder");
    $("lockOverlay").classList.add("open");
    setTimeout(function(){
      if(mode === "change") $("lockOldInput").focus();
      else $("lockPassInput").focus();
    }, 30);
  }
  function requireUnlock(cb){
    if(privacyUnlocked || !lockHash){ cb(); return; }
    var rules = [];
    if(privacyLockOnHide) rules.push(t("lockRuleTray"));
    if(privacyIdleMs > 0) rules.push(t("lockRuleIdle", { minutes: Math.round(privacyIdleMs / 60000) }));
    var unlockDesc = rules.length
      ? t("unlockDescAuto", { rules: rules.join(t("lockRuleJoin")) })
      : t("unlockDescManual");
    openLockModal("unlock", t("unlockPrivacyFolder"), unlockDesc, function(){
      folders.forEach(function(f){
        if(isFolderLocked(f)) expanded[f.id] = false;
      });
      privacyUnlocked = true;
      resetIdleTimer();
      updateLockBtn();
      cb();
    });
  }

  var toastTimer = null;
  function toast(msg){
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.classList.remove("show"); }, 2200);
  }

  /* ---------- theme ---------- */
  var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  function applyTheme(){
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    $("btnTheme").innerHTML = dark ? I.sun : I.moon;
  }
  $("btnTheme").addEventListener("click", function(){
    dark = !dark; applyTheme();
    if(window.fileManager) window.fileManager.setPrefs({ theme: dark ? "dark" : "light" }).catch(function(){});
  });

  /* ---------- top bar ---------- */
  function applyTopbarLabels(){
    $("btnNewEntry").innerHTML = I.pencil + "<span>" + t("newFile") + "</span>";
    $("btnNewFolder").innerHTML = I.folderPlus + "<span>" + t("newFolder") + "</span>";
    $("btnImport").innerHTML = I.upload + "<span>" + t("import") + "</span>";
    $("btnExportBackup").innerHTML = I.download + "<span>" + t("export") + "</span>";
    if($("btnOpenDataDir")) $("btnOpenDataDir").innerHTML = I.folder + "<span>" + t("openDataDir") + "</span>";
  }
  applyTopbarLabels();

  /* ---------- language (top-right ZH/EN dropdown; default follows system) ---------- */
  function syncLanguageUI(){
    var lang = window.I18N.getLang();
    var btn = $("btnLanguage");
    if(btn){
      btn.textContent = lang === "en" ? "EN" : "ZH";
      btn.setAttribute("data-lang", lang);
    }
    var menu = $("langMenu");
    if(menu){
      menu.querySelectorAll("button[data-lang]").forEach(function(item){
        var active = item.getAttribute("data-lang") === lang;
        item.classList.toggle("active", active);
        item.setAttribute("aria-checked", active ? "true" : "false");
      });
    }
  }
  function closeLanguageMenu(){
    var menu = $("langMenu");
    var btn = $("btnLanguage");
    if(menu) menu.classList.remove("open");
    if(btn) btn.setAttribute("aria-expanded", "false");
  }
  function applyLanguage(){
    window.I18N.applyStatic(document);
    applyTopbarLabels();
    updateLockBtn();
    syncLanguageUI();
    renderTree();
    if(!isEditing) renderEditor();
    refreshPrivacyModal();
  }
  if($("btnLanguage") && $("langMenu")){
    $("btnLanguage").addEventListener("click", function(e){
      e.stopPropagation();
      var open = $("langMenu").classList.toggle("open");
      $("btnLanguage").setAttribute("aria-expanded", open ? "true" : "false");
    });
    $("langMenu").addEventListener("click", function(e){
      var item = e.target.closest("button[data-lang]");
      if(!item) return;
      var next = item.getAttribute("data-lang");
      closeLanguageMenu();
      if(next !== window.I18N.getLang() || window.I18N.getPreference() !== next){
        window.I18N.setPreference(next);
        if(window.fileManager) window.fileManager.setPrefs({ language: next }).catch(function(){});
        applyLanguage();
      }
    });
    document.addEventListener("click", function(e){
      if($("langWrap") && !$("langWrap").contains(e.target)) closeLanguageMenu();
    });
    document.addEventListener("keydown", function(e){
      if(e.key === "Escape" && $("langMenu").classList.contains("open")) closeLanguageMenu();
    });
  }
  window.I18N.applyStatic(document);
  syncLanguageUI();
  $("btnExportBackup").addEventListener("click", function(){ exportAllBackup(); });
  if($("btnOpenDataDir")){
    $("btnOpenDataDir").addEventListener("click", function(){
      if(window.fileManager && window.fileManager.openDataDir){
        window.fileManager.openDataDir().then(function(r){
          if(r && !r.ok) toast(t("openDataDirFailed"));
        }).catch(function(){ toast(t("openDataDirFailed")); });
      }
    });
  }
  $("searchIcon").innerHTML = I.search;
  $("searchInput").addEventListener("input", function(e){
    query = e.target.value.trim().toLowerCase();
    renderTree();
    if(!isEditing) renderEditor();
  });
  $("btnImport").addEventListener("click", function(){ $("fileInput").click(); });

  /* ---------- resizable sidebar: drag the divider to change left width ---------- */
  var sideWidth = 320; // 默认左栏宽；拖完的宽度保存到偏好里，重启还在
  var sideMin = 200;   // 太窄看不到字
  var sideMax = 600;   // 太宽会占满屏幕
  var sideSaveTimer = null;
  function clampSideWidth(w){
    var max = Math.min(sideMax, Math.floor(window.innerWidth * 0.6));
    return Math.max(sideMin, Math.min(max, Math.round(w)));
  }
  function applySideWidth(w, save){
    sideWidth = clampSideWidth(w);
    var mainEl = document.querySelector(".main");
    if(mainEl) mainEl.style.setProperty("--side-w", sideWidth + "px");
    if(save && window.fileManager){
      clearTimeout(sideSaveTimer);
      sideSaveTimer = setTimeout(function(){
        window.fileManager.setPrefs({ sideWidth: sideWidth }).catch(function(){});
      }, 200);
    }
  }
  function initSplitter(){
    var sp = $("splitter");
    var mainEl = document.querySelector(".main");
    if(!sp || !mainEl) return;
    applySideWidth(sideWidth, false);
    sp.addEventListener("pointerdown", function(ev){
      if(ev.button !== undefined && ev.button !== 0) return;
      ev.preventDefault();
      var startX = ev.clientX;
      var startW = sideWidth;
      sp.classList.add("dragging");
      function onMove(e){
        applySideWidth(startW + (e.clientX - startX), true);
      }
      function onUp(){
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
        sp.classList.remove("dragging");
        applySideWidth(sideWidth, true);
      }
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
    });
    // 键盘也能调：聚焦分界线后按左右方向键
    sp.addEventListener("keydown", function(ev){
      if(ev.key === "ArrowLeft"){ ev.preventDefault(); applySideWidth(sideWidth - 10, true); }
      else if(ev.key === "ArrowRight"){ ev.preventDefault(); applySideWidth(sideWidth + 10, true); }
    });
    window.addEventListener("resize", function(){ applySideWidth(sideWidth, false); });
  }
  $("fileInput").addEventListener("change", function(e){
    var file = e.target.files && e.target.files[0];
    e.target.value = "";
    if(!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      var raw = String(reader.result || "");
      // 导入先解密：导出的加密 txt / 加密备份在这里自动解密；
      // 旧版明文文件直接返回原文；不是本机加密的文件会报错提示，不丢数据
      if(window.fileManager && window.fileManager.decryptText){
        var tryDecrypt = function(pwd){
          window.fileManager.decryptText(raw, pwd).then(function(r){
            if(r && r.ok === false){
              if(r.error === "password-required" || r.error === "wrong-password"){
                openBackupPwdModal(
                  r.error === "wrong-password" ? t("wrongPassphraseRetry") : t("backupPassphraseTitle"),
                  t("encryptedFileDesc"),
                  t("enterBackupPassphrase"),
                  function(inputPwd){
                    if(!inputPwd){ toast(t("importCancelled")); return; }
                    tryDecrypt(inputPwd);
                  }
                );
                return;
              }
              toast(t("decryptFailedCheck"));
              return;
            }
            importText(r ? r.text : raw, file);
          }).catch(function(){ toast(t("decryptFailed")); });
        };
        tryDecrypt();
        return;
      }
      importText(raw, file);
    };
    reader.onerror = function(){ toast(t("readFileFailed")); };
    reader.readAsText(file);
  });

  /* 导入：.json 备份恢复目录+文件，其它当作一个新文件导入 */
  function importText(text, file){
      if(/\.json$/i.test(file.name)){
        try{
          var data = JSON.parse(String(text || ""));
          if(data && Array.isArray(data.folders) && Array.isArray(data.entries)){
            var idMap = {};
            folders = data.folders.map(function(f){
              f = f || {};
              var isUncat = f.id === "f-uncat";
              var newId = isUncat ? "f-uncat" : uid("f-");
              if(f.id) idMap[f.id] = newId;
              var obj = { id:newId, name:String(f.name || t("untitledFolder")), system:!!f.system || isUncat, locked:Boolean(f.locked), parentId: f.parentId || null };
              if(typeof f.order === "number") obj.order = f.order;
              return obj;
            });
            folders.forEach(function(f){
              f.parentId = (f.parentId && idMap[f.parentId]) ? idMap[f.parentId] : null;
            });
            normalizeFolders();
            if(typeof data.lockHash === "string") lockHash = data.lockHash;
            if(data.trash && typeof data.trash === "object"){
              trash = {
                folders: Array.isArray(data.trash.folders) ? data.trash.folders : [],
                entries: Array.isArray(data.trash.entries) ? data.trash.entries : []
              };
            }
            if(Array.isArray(data.todos)){
              todos = data.todos.map(function(t){
                t = t || {};
                return { id: uid("t"), text: String(t.text || ""), done: Boolean(t.done) };
              }).filter(function(t){ return t.text; });
            }
            if(!folderById("f-uncat")) folders.push({ id:"f-uncat", name:"未分类", system:true, locked:false });
            entries = data.entries.map(function(e){
              e = e || {};
              var lines = [];
              if(e.address) lines.push(t("domainAddress") + e.address);
              if(e.username) lines.push(t("account") + e.username);
              if(e.password) lines.push(t("password") + e.password);
              if(e.content) lines.push(String(e.content));
              var obj = {
                id: uid("e"),
                folderId: idMap[e.folderId] || "f-uncat",
                title: String(e.title || t("untitledFile")),
                content: lines.join("\n"),
                updated: String(e.updated || "")
              };
              if(typeof e.order === "number") obj.order = e.order;
              return obj;
            });
            expanded = {};
            isEditing = false;
            viewingTodos = false;
            viewingTrash = false;
            selectedId = entries.length ? entries[0].id : null;
            currentFolderId = entries.length ? entries[0].folderId : folders[0].id;
            renderAll(true);
            toast(t("backupRestored", { count: entries.length }));
            return;
          }
        }catch(err){ /* not a backup file: fall through and import as text */ }
      }
      var doImport = function(){
        var entry = {
          id: uid("e"), folderId: currentFolderId,
          title: file.name.replace(/\.[^.]+$/, "") || file.name,
          content: String(text || ""), updated:t("justNow")
        };
        entries.unshift(entry);
        expanded[currentFolderId] = true;
        viewingTrash = false;
        viewingTodos = false;
        isEditing = false;
        selectedId = entry.id;
        renderAll(true);
        toast(t("importedTo", { file: file.name, folder: folderName(currentFolderId) }));
      };
      // 落点目录锁定时先解锁再导入，取消解锁则不导入
      if(isFolderLocked(folderById(currentFolderId))) requireUnlock(doImport);
      else doImport();
  }

  /* ---------- inline rename in the left tree ---------- */
  function startRename(kind, id){
    if(kind === "folder"){
      var f = folderById(id);
      if(isFolderLocked(f)){
        requireUnlock(function(){ renaming = { kind: kind, id: id }; renderTree(); });
        return;
      }
    }
    renaming = { kind: kind, id: id };
    renderTree();
  }
  function commitRename(){
    if(!renaming) return;
    var input = document.querySelector(".rename-input");
    var name = input ? input.value.trim() : "";
    var r = renaming;
    renaming = null;
    if(!name){ renderTree(); toast(t("nameEmpty")); return; }
    if(r.kind === "folder"){
      var f = folderById(r.id);
      if(f){ f.name = name; toast(t("folderRenamed", { name: name })); }
    } else {
      var e = entryById(r.id);
      if(e){ e.title = name; toast(t("fileRenamed", { name: name })); }
    }
    renderAll(true);
  }
  function cancelRename(){
    if(!renaming) return;
    renaming = null;
    renderTree();
  }
  function trashTimeLabel(){
    var d = new Date();
    var pad = function(n){ return (n < 10 ? "0" : "") + n; };
    return t("dateFormat", { month: d.getMonth() + 1, day: d.getDate(), time: pad(d.getHours()) + ":" + pad(d.getMinutes()) });
  }
  function trashCount(){
    return (trash.folders ? trash.folders.length : 0) + (trash.entries ? trash.entries.length : 0);
  }
  function ensureUncatFolder(){
    var f = folderById("f-uncat");
    if(!f){
      f = folders.filter(function(x){ return x.name === "未分类"; })[0] || null;
    }
    if(!f){
      f = { id: "f-uncat", name: "未分类", system: true, locked: false };
      folders.push(f);
    }
    return f;
  }
  function restoreTrashEntry(id){
    var idx = trash.entries.findIndex(function(x){ return x.id === id; });
    if(idx < 0) return;
    var item = trash.entries[idx];
    if(item.wasLocked && !privacyUnlocked){
      requireUnlock(function(){ restoreTrashEntry(id); });
      return;
    }
    trash.entries.splice(idx, 1);
    var dest = folderById(item.folderId);
    if(!dest) dest = ensureUncatFolder();
    var restored = {
      id: entryById(item.id) ? uid("e") : item.id,
      folderId: dest.id,
      title: item.title,
      content: item.content,
      updated: item.updated || t("justNow")
    };
    entries.unshift(restored);
    if(!isFolderLocked(dest)){
      expanded[dest.id] = true;
      currentFolderId = dest.id;
      selectedId = restored.id;
      viewingTrash = false;
    }
    renderAll(true);
    toast(t("restoredTo", { name: displayFolderName(dest) }));
  }
  function collectTrashDescendantIds(rootId){
    var ids = [];
    var seen = {};
    var queue = [rootId];
    while(queue.length){
      var cur = queue.shift();
      if(!cur || seen[cur]) continue;
      seen[cur] = true;
      ids.push(cur);
      trash.folders.forEach(function(tf){
        if((tf.parentId || null) === cur) queue.push(tf.id);
      });
    }
    return ids;
  }
  function restoreTrashFolder(id){
    var idx = trash.folders.findIndex(function(x){ return x.id === id; });
    if(idx < 0) return;
    var tf = trash.folders[idx];
    var subIds = collectTrashDescendantIds(id);
    var subSet = {};
    subIds.forEach(function(fid){ subSet[fid] = true; });
    var toRestore = trash.folders.filter(function(x){ return subSet[x.id]; });
    var hasLocked = toRestore.some(function(x){ return x.locked; });
    if(hasLocked && !privacyUnlocked){
      requireUnlock(function(){ restoreTrashFolder(id); });
      return;
    }
    trash.folders = trash.folders.filter(function(x){ return !subSet[x.id]; });
    var idMap = {};
    toRestore.forEach(function(x){
      idMap[x.id] = folderById(x.id) ? uid("f-") : x.id;
    });
    toRestore.forEach(function(x){
      var newFid = idMap[x.id];
      var parentId = null;
      if(x.parentId){
        if(idMap[x.parentId]) parentId = idMap[x.parentId];
        else if(folderById(x.parentId)) parentId = x.parentId;
      }
      folders.push({
        id: newFid,
        name: x.name,
        system: Boolean(x.system),
        locked: Boolean(x.locked),
        parentId: parentId
      });
      expanded[newFid] = true;
    });
    var remaining = [];
    var restoredCount = 0;
    trash.entries.forEach(function(te){
      if(subSet[te.folderId]){
        entries.push({
          id: entryById(te.id) ? uid("e") : te.id,
          folderId: idMap[te.folderId],
          title: te.title,
          content: te.content,
          updated: te.updated || t("justNow")
        });
        restoredCount++;
      } else {
        remaining.push(te);
      }
    });
    trash.entries = remaining;
    normalizeFolders();
    currentFolderId = idMap[tf.id];
    viewingTrash = false;
    renderAll(true);
    toast(t("folderRestored", { name: tf.name, count: restoredCount }));
  }
  function purgeTrashEntry(id){
    var item = trash.entries.filter(function(x){ return x.id === id; })[0];
    if(!item) return;
    if(item.wasLocked && !privacyUnlocked){
      requireUnlock(function(){ purgeTrashEntry(id); });
      return;
    }
    openConfirm(t("purgeFileTitle", { name: item.title }), t("purgeFileDesc"), function(){
      trash.entries = trash.entries.filter(function(x){ return x.id !== id; });
      renderAll(true);
      toast(t("purged"));
    });
  }
  function purgeTrashFolder(id){
    var tf = trash.folders.filter(function(x){ return x.id === id; })[0];
    if(!tf) return;
    var subIds = collectTrashDescendantIds(id);
    var subSet = {};
    subIds.forEach(function(fid){ subSet[fid] = true; });
    var hasLocked = trash.folders.some(function(x){ return subSet[x.id] && x.locked; });
    if(hasLocked && !privacyUnlocked){
      requireUnlock(function(){ purgeTrashFolder(id); });
      return;
    }
    var cnt = trash.entries.filter(function(x){ return subSet[x.folderId]; }).length;
    openConfirm(t("purgeFolderTitle", { name: tf.name }),
      cnt ? t("purgeFolderDescFiles", { count: cnt }) : t("purgeFolderDescEmpty"),
      function(){
        trash.folders = trash.folders.filter(function(x){ return !subSet[x.id]; });
        trash.entries = trash.entries.filter(function(x){ return !subSet[x.folderId]; });
        renderAll(true);
        toast(t("purged"));
      });
  }
  function emptyTrash(){
    if(!trashCount()) return;
    var hasLockedItem = trash.folders.some(function(f){ return f.locked; }) ||
      trash.entries.some(function(e){ return e.wasLocked; });
    if(hasLockedItem && !privacyUnlocked){
      requireUnlock(function(){ emptyTrash(); });
      return;
    }
    openConfirm(t("emptyTrashTitle"), t("emptyTrashDesc", { count: trashCount() }), function(){
      trash = { folders: [], entries: [] };
      renderAll(true);
      toast(t("trashEmptied"));
    });
  }

  /* ---------- delete one file (move to trash) ---------- */
  function deleteEntry(id){
    var e = entryById(id);
    if(!e) return;
    var originFolder = folderById(e.folderId);
    if(isFolderLocked(originFolder)){
      requireUnlock(function(){ deleteEntry(id); });
      return;
    }
    openConfirm(t("deleteFileTitle", { name: e.title }), t("deleteFileDesc"), function(){
      var folderId = e.folderId;
      trash.entries.unshift({
        id: e.id,
        folderId: e.folderId,
        originFolderName: originFolder ? originFolder.name : t("uncategorized"),
        title: e.title,
        content: e.content,
        updated: e.updated || "",
        deletedAt: trashTimeLabel(),
        wasLocked: Boolean(originFolder && originFolder.locked)
      });
      entries = entries.filter(function(x){ return x.id !== id; });
      isEditing = false;
      var rest = filesIn(folderId);
      selectedId = rest.length ? rest[0].id : firstUnlockedEntryId();
      if(selectedId) currentFolderId = entryById(selectedId).folderId;
      renderAll(true);
      toast(t("movedToTrash"));
    });
  }
  /* ---------- delete one folder (move folder, subfolders and files to trash) ---------- */
  function deleteFolder(id){
    var targetFolder = folderById(id);
    if(isFolderLocked(targetFolder)){
      requireUnlock(function(){ deleteFolder(id); });
      return;
    }
    var subIds = collectDescendantIds(id);
    var subSet = {};
    subIds.forEach(function(fid){ subSet[fid] = true; });
    var hasLockedSub = subIds.some(function(fid){
      var f = folderById(fid);
      return f && f.locked;
    });
    if(hasLockedSub && !privacyUnlocked){
      requireUnlock(function(){ deleteFolder(id); });
      return;
    }
    var folderFiles = entries.filter(function(e){ return subSet[e.folderId]; });
    var subCount = subIds.length - 1;
    var n = folderFiles.length;
    var desc = n
      ? t("deleteFolderDescFiles", { sub: subCount ? t("subfoldersSuffix", { count: subCount }) : "", count: n })
      : (subCount ? t("deleteFolderDescSubOnly", { count: subCount }) : t("deleteFolderDescPlain"));
    openConfirm(t("deleteFolderTitle", { name: folderName(id) }), desc,
      function(){
        var nowLbl = trashTimeLabel();
        for(var i = subIds.length - 1; i >= 0; i--){
          var f = folderById(subIds[i]);
          if(!f) continue;
          trash.folders.unshift({
            id: f.id,
            name: f.name,
            system: Boolean(f.system),
            locked: Boolean(f.locked),
            parentId: folderParentId(f),
            deletedAt: nowLbl
          });
        }
        folderFiles.forEach(function(e){
          var origin = folderById(e.folderId);
          trash.entries.unshift({
            id: e.id,
            folderId: e.folderId,
            originFolderName: origin ? origin.name : t("uncategorized"),
            title: e.title,
            content: e.content,
            updated: e.updated || "",
            deletedAt: nowLbl,
            wasLocked: Boolean(origin && origin.locked)
          });
        });
        entries = entries.filter(function(e){ return !subSet[e.folderId]; });
        folders = folders.filter(function(f){ return !subSet[f.id]; });
        if(subSet[selectedFolderId]) selectedFolderId = null;
        if(selectedId && !entryById(selectedId)){
          selectedId = firstUnlockedEntryId();
        }
        if(subSet[currentFolderId]){
          currentFolderId = selectedId ? entryById(selectedId).folderId
            : (folders.length ? folders[0].id : null); // 目录删光了也不自动新建未分类，等真需要时再建
        }
        renderAll(true);
        toast(t("folderMovedToTrash"));
      });
  }
  /* ---------- right-click context menu: new subfolder / lock / rename / delete ---------- */
  var ctxTarget = null;   // { kind: "folder" | "file", id: string }
  function openCtxMenu(kind, id, x, y){
    ctxTarget = { kind: kind, id: id };
    var subBtn = $("ctxNewSubfolder");
    var toggleBtn = $("ctxToggleLock");
    var renameBtn = $("ctxRename");
    var delBtn = $("ctxDelete");
    var lockedFolder = (kind === "folder") && isFolderLocked(folderById(id));
    if(subBtn){
      subBtn.style.display = (kind === "folder" && !lockedFolder) ? "block" : "none";
    }
    if(toggleBtn){
      if(kind === "folder"){
        var f = folderById(id);
        toggleBtn.style.display = "block";
        toggleBtn.textContent = lockedFolder ? t("unlockPrivateFolder") : ((f && f.locked) ? t("removePrivacy") : t("makePrivateFolderLock"));
      } else {
        toggleBtn.style.display = "none";
      }
    }
    if(renameBtn) renameBtn.style.display = lockedFolder ? "none" : "block";
    if(delBtn) delBtn.style.display = lockedFolder ? "none" : "block";
    var menu = $("ctxMenu");
    menu.classList.add("open");
    var w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + "px";
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + "px";
  }
  function closeCtxMenu(){
    ctxTarget = null;
    $("ctxMenu").classList.remove("open");
  }

  /* ---------- directory tree (left): nested folders with their files ---------- */
  function folderMatchesSearch(f){
    if(!query) return true;
    var locked = isFolderLocked(f);
    if(locked) return false;
    if(f.name.toLowerCase().indexOf(query) !== -1) return true;
    if(filesIn(f.id).some(matches)) return true;
    return childFoldersOf(f.id).some(folderMatchesSearch);
  }
  function renderTree(){
    var todoOpenCount = todos.filter(function(x){ return !x.done; }).length;
    var html = '<div class="todo-zone">' +
      '<div class="todo-entry' + (viewingTodos ? " active" : "") + '" id="btnTodoView" role="button" tabindex="0" title="' + t("viewTodos") + '">' +
      I.checkSquare + '<span>' + t("todos") + '</span><span class="count">' + t("openCount", { count: todoOpenCount }) + '</span></div></div>' +
      '<div class="app-name" id="treeRootDrop" title="' + t("treeRootDropTitle") + '">' + t("appName") + '</div>';
    var shown = 0;

    function renderFolderNode(f, depth){
      var locked = isFolderLocked(f);
      var files = filesIn(f.id);
      var children = childFoldersOf(f.id);
      var folderHit = !locked && query && f.name.toLowerCase().indexOf(query) !== -1;
      var visible = locked ? [] : (folderHit ? files : files.filter(matches));
      var visibleChildren = locked ? [] : (query ? children.filter(folderMatchesSearch) : children);
      if(query && !folderHit && !visible.length && !visibleChildren.length) return;
      shown++;
      var open = locked ? false : (query ? true : isOpen(f.id));
      var renamingFolder = renaming && renaming.kind === "folder" && renaming.id === f.id;
      var folderNameHtml = renamingFolder
        ? '<input class="rename-input" type="text" value="' + esc(f.name) + '" aria-label="' + t("renameFolderAria") + '">'
        : '<span class="name">' + highlight(displayFolderName(f)) + "</span>";
      var lockBadgeHtml = f.locked
        ? '<span class="lock-badge" title="' + (locked ? t("lockedClickUnlock") : t("privateFolderUnlocked")) + '">' + (locked ? I.lock : I.unlock) + "</span>"
        : "";
      var padFolder = 10 + depth * 18;
      var padFile = 42 + depth * 18;
      var totalCount = locked ? t("locked") : countFolderFilesRecursive(f.id);
      html += '<div class="folder-row' + (open ? " open" : "") + (currentFolderId === f.id ? " current" : "") +
        (selectedFolderId === f.id ? " selected" : "") + (f.locked ? " locked" : "") +
        '" style="padding-left:' + padFolder + 'px" draggable="true" role="button" tabindex="0" data-folder="' + f.id + '" aria-expanded="' + open + '" aria-label="' + esc(t("folderAria", { name: displayFolderName(f) })) + '" title="' + t("folderRowTitle") + '">' +
        '<span class="chev">' + I.chev + "</span>" + I.folder +
        folderNameHtml + lockBadgeHtml +
        '<span class="count">' + totalCount + "</span></div>";

      if(open){
        html += '<div class="file-list">';
        var mixed = siblingsIn(f.id);
        var renderedAny = false;
        mixed.forEach(function(node){
          if(node.kind === "folder"){
            var cf = node.item;
            if(!locked && (!query || folderMatchesSearch(cf))){
              renderedAny = true;
              renderFolderNode(cf, depth + 1);
            }
          } else {
            var e = node.item;
            if(!locked && (folderHit || matches(e))){
              renderedAny = true;
              var renamingFile = renaming && renaming.kind === "file" && renaming.id === e.id;
              var fileNameHtml = renamingFile
                ? '<input class="rename-input" type="text" value="' + esc(e.title) + '" aria-label="' + t("renameFileAria") + '">'
                : '<span class="name">' + highlight(e.title) + "</span>";
              html += '<div class="file-row' + (e.id === selectedId ? " active" : "") +
                '" style="padding-left:' + padFile + 'px" draggable="true" role="button" tabindex="0" data-entry="' + e.id +
                '" title="' + t("fileRowTitle") + '" aria-label="' + esc(e.title) + '">' +
                '<span class="type-ic">' + I.file + "</span>" +
                fileNameHtml +
                "</div>";
            }
          }
        });
        if(!renderedAny){
          html += '<div class="folder-empty" style="padding-left:' + padFile + 'px">' + (query ? t("noMatchingFiles") : t("noFiles")) + "</div>";
        }
        html += "</div>";
      }
    }

    childFoldersOf(null).forEach(function(f){ renderFolderNode(f, 0); });

    if(query && !shown){
      html += '<div class="empty"><strong>' + t("noResults") + '</strong>' + t("noResultsHint") + '</div>';
    }
    html += '<div class="trash-entry' + (viewingTrash ? " active" : "") + '" id="btnTrashView" role="button" tabindex="0" title="' + t("viewTrash") + '">' +
      I.trash + '<span>' + t("trash") + '</span><span class="count">' + trashCount() + '</span></div>';
    $("folderPanel").innerHTML = html;

    var trashBtn = $("btnTrashView");
    if(trashBtn){
      trashBtn.addEventListener("click", function(){
        if(renaming) cancelRename();
        closeCtxMenu();
        viewingTrash = true;
        viewingTodos = false;
        selectedFolderId = null;
        isEditing = false;
        renderTree();
        renderEditor();
      });
      trashBtn.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); trashBtn.click(); }
      });
      trashBtn.addEventListener("dragover", function(ev){
        if(!dragFolderId) return;
        var df = folderById(dragFolderId);
        if(!df || !folderParentId(df)) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        trashBtn.classList.add("drop-before");
      });
      trashBtn.addEventListener("dragleave", function(){ trashBtn.classList.remove("drop-before"); });
      trashBtn.addEventListener("drop", function(ev){
        ev.preventDefault();
        trashBtn.classList.remove("drop-before");
        if(!dragFolderId) return;
        var fid = dragFolderId;
        dragFolderId = null;
        moveFolderToRoot(fid);
      });
    }

    var todoBtn = $("btnTodoView");
    if(todoBtn){
      todoBtn.addEventListener("click", function(){
        if(renaming) cancelRename();
        closeCtxMenu();
        viewingTodos = true;
        viewingTrash = false;
        selectedFolderId = null;
        isEditing = false;
        renderTree();
        renderEditor();
      });
      todoBtn.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); todoBtn.click(); }
      });
    }

    var rootDrop = $("treeRootDrop");
    if(rootDrop){
      rootDrop.addEventListener("dragover", function(ev){
        if(!dragFolderId) return;
        var df = folderById(dragFolderId);
        if(!df || !folderParentId(df)) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        rootDrop.classList.add("drop-target");
      });
      rootDrop.addEventListener("dragleave", function(){ rootDrop.classList.remove("drop-target"); });
      rootDrop.addEventListener("drop", function(ev){
        ev.preventDefault();
        rootDrop.classList.remove("drop-target");
        if(!dragFolderId) return;
        var fid = dragFolderId;
        dragFolderId = null;
        moveFolderToRoot(fid);
      });
    }

    var fp = $("folderPanel");
    if(fp && !fp._rootDropBound){
      fp._rootDropBound = true;
      fp.addEventListener("dragover", function(ev){
        if(!dragFolderId) return;
        if(ev.target.closest("[data-folder], [data-entry], #treeRootDrop, #btnTrashView")) return;
        var df = folderById(dragFolderId);
        if(!df || !folderParentId(df)) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        var tb = $("btnTrashView");
        if(tb) tb.classList.add("drop-before");
      });
      fp.addEventListener("dragleave", function(ev){
        if(!fp.contains(ev.relatedTarget)){
          var tb = $("btnTrashView");
          if(tb) tb.classList.remove("drop-before");
        }
      });
      fp.addEventListener("drop", function(ev){
        if(!dragFolderId) return;
        if(ev.target.closest("[data-folder], [data-entry], #treeRootDrop, #btnTrashView")) return;
        ev.preventDefault();
        var tb = $("btnTrashView");
        if(tb) tb.classList.remove("drop-before");
        var fid = dragFolderId;
        dragFolderId = null;
        moveFolderToRoot(fid);
      });
    }

    Array.prototype.forEach.call($("folderPanel").querySelectorAll("[data-folder]"), function(row){
      var key = row.getAttribute("data-folder");
      row.addEventListener("click", function(ev){
        if(ev.target.closest(".rename-input")) return;
        if(renaming) cancelRename();
        closeCtxMenu();
        var f = folderById(key);
        if(isFolderLocked(f)){
          requireUnlock(function(){
            currentFolderId = key;
            selectedFolderId = key;
            viewingTodos = false;
            viewingTrash = false;
            renderTree();
            renderEditor();
            toast(t("privacyFoldersUnlocked"));
          });
          return;
        }
        currentFolderId = key;
        selectedFolderId = key;   // left-click only selects / expands the directory
        expanded[key] = !isOpen(key);
        viewingTrash = false;
        if(viewingTodos){ viewingTodos = false; renderEditor(); }
        renderTree();
      });
      row.addEventListener("contextmenu", function(ev){
        ev.preventDefault();
        // “未分类”也能右键改名/删除，不再拦
        if(renaming) cancelRename();
        // 锁定目录右键只选中、不设为当前目录，否则点「新建文件」/导入会往锁定目录里加
        if(!isFolderLocked(folderById(key))) currentFolderId = key;
        selectedFolderId = key;
        renderTree();
        openCtxMenu("folder", key, ev.clientX, ev.clientY);
      });
      row.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); row.click(); }
      });
      /* 拖目录：上下边缘调整同级顺序，中间区域放入目标目录作为子目录；
         拖文件到目录上：把文件移进这个目录。两者用不同变量区分，不冲突。*/
      row.addEventListener("dragstart", function(ev){
        dragFolderId = key;
        dragId = null;
        row.classList.add("dragging");
        ev.dataTransfer.effectAllowed = "move";
        try{ ev.dataTransfer.setData("text/plain", key); }catch(err){}
      });
      row.addEventListener("dragend", function(){
        dragFolderId = null;
        Array.prototype.forEach.call(document.querySelectorAll(".drop-before,.drop-after,.drop-target,.dragging"), function(el){
          el.classList.remove("drop-before","drop-after","drop-target","dragging");
        });
      });
      row.addEventListener("dragover", function(ev){
        if(dragFolderId){
          if(dragFolderId === key || isDescendantFolder(key, dragFolderId)) return; // 不能拖到自己或子孙目录里
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "move";
          var rect = row.getBoundingClientRect();
          var ratio = (ev.clientY - rect.top) / Math.max(1, rect.height);
          if(ratio < 0.28){
            row.classList.add("drop-before");
            row.classList.remove("drop-after", "drop-target");
          } else if(ratio > 0.72){
            row.classList.add("drop-after");
            row.classList.remove("drop-before", "drop-target");
          } else {
            row.classList.add("drop-target");
            row.classList.remove("drop-before", "drop-after");
          }
          return;
        }
        /* drop target: drag a file onto a directory */
        if(!dragId) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        row.classList.add("drop-target");
      });
      row.addEventListener("dragleave", function(){ row.classList.remove("drop-target","drop-before","drop-after"); });
      row.addEventListener("drop", function(ev){
        ev.preventDefault();
        var after = row.classList.contains("drop-after");
        var before = row.classList.contains("drop-before");
        var nestInto = row.classList.contains("drop-target");
        row.classList.remove("drop-target","drop-before","drop-after");
        if(dragFolderId){
          var movingId = dragFolderId;
          dragFolderId = null;
          if(movingId !== key && !isDescendantFolder(key, movingId)){
            var from = folders.findIndex(function(f){ return f.id === movingId; });
            var targetFolder = folderById(key);
            if(from < 0 || !targetFolder) return;
            if(nestInto && !before && !after){
              var moveAsChild = function(){
                var f = folderById(movingId);
                if(!f) return;
                f.parentId = key;
                expanded[key] = true;
                currentFolderId = movingId;
                toast(t("movedIntoFolder", { name: f.name, target: displayFolderName(targetFolder) }));
                renderAll(true);
              };
              if(isFolderLocked(targetFolder)){
                requireUnlock(moveAsChild);
              } else {
                moveAsChild();
              }
              return;
            }
            var moved = folders.splice(from, 1)[0];
            moved.parentId = folderParentId(targetFolder);
            var to = folders.findIndex(function(f){ return f.id === key; });
            folders.splice(after ? to + 1 : to, 0, moved);
            if(moved.parentId){
              expanded[moved.parentId] = true;
              reorderSiblingInParent(moved.parentId, "folder", moved.id, "folder", key, after);
            } else {
              delete moved.order;
            }
            toast(t("folderOrderAdjusted"));
            renderAll(true);
          }
          return;
        }
        var entry = entryById(dragId);
        if(entry && entry.folderId !== key){
          var destFolder = folderById(key);
          entry.folderId = key;
          if(isFolderLocked(destFolder)){
            if(selectedId === entry.id){
              isEditing = false;
              selectedId = firstUnlockedEntryId();
            }
            toast(t("movedIntoPrivateLocked", { folder: folderName(key) }));
          } else {
            expanded[key] = true;
            currentFolderId = key;
            toast(t("movedToFolder", { folder: folderName(key) }));
          }
          renderAll(true);
        }
        dragId = null;
      });
    });

    Array.prototype.forEach.call($("folderPanel").querySelectorAll("[data-entry]"), function(row){
      var id = row.getAttribute("data-entry");
      function select(ev){
        if(ev && ev.target.closest(".rename-input")) return;
        if(renaming) cancelRename();
        closeCtxMenu();
        viewingTrash = false;
        viewingTodos = false;
        isEditing = false;
        selectedId = id;          // left-click only selects the file and shows its content
        selectedFolderId = null;
        var e = entryById(id);
        if(e) currentFolderId = e.folderId;
        renderTree(); renderEditor();
      }
      row.addEventListener("click", select);
      row.addEventListener("contextmenu", function(ev){
        ev.preventDefault();
        select();
        openCtxMenu("file", id, ev.clientX, ev.clientY);
      });
      row.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); select(); }
      });
      row.addEventListener("dragstart", function(ev){
        dragId = id;
        row.classList.add("dragging");
        ev.dataTransfer.effectAllowed = "move";
        try{ ev.dataTransfer.setData("text/plain", id); }catch(err){}
      });
      row.addEventListener("dragend", function(){
        dragId = null;
        // 修复：拖完放开后，被拖的文件行必须去掉 .dragging（opacity:.45），
        // 否则字体颜色一直发灰、变不回去。之前这里只清了 drop-before /
        // drop-after / drop-target，漏了 .dragging；凡是不触发重渲染的放开
        //（拖到空白处、拖回原位、拖到自己所在目录、按 Esc 取消拖拽），
        // .dragging 都会残留在这一行上。目录行的 dragend 本来就清 .dragging，
        // 这里改成和目录行一致。
        Array.prototype.forEach.call(document.querySelectorAll(".drop-before,.drop-after,.drop-target,.dragging"), function(el){
          el.classList.remove("drop-before","drop-after","drop-target","dragging");
        });
      });
      row.addEventListener("dragover", function(ev){
        if(dragFolderId){
          var te = entryById(id);
          var tpid = te ? te.folderId : null;
          if(!te || !tpid || dragFolderId === tpid || isDescendantFolder(tpid, dragFolderId)) return;
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "move";
          var rectF = row.getBoundingClientRect();
          var afterF = (ev.clientY - rectF.top) > rectF.height / 2;
          row.classList.toggle("drop-after", afterF);
          row.classList.toggle("drop-before", !afterF);
          return;
        }
        if(!dragId || dragId === id) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        var rect = row.getBoundingClientRect();
        var after = (ev.clientY - rect.top) > rect.height / 2;
        row.classList.toggle("drop-after", after);
        row.classList.toggle("drop-before", !after);
      });
      row.addEventListener("dragleave", function(){ row.classList.remove("drop-before","drop-after"); });
      row.addEventListener("drop", function(ev){
        ev.preventDefault();
        var after = row.classList.contains("drop-after");
        row.classList.remove("drop-before","drop-after");
        if(dragFolderId){
          var movingFid = dragFolderId;
          dragFolderId = null;
          var te = entryById(id);
          var tpid = te ? te.folderId : null;
          if(!te || !tpid || movingFid === tpid || isDescendantFolder(tpid, movingFid)) return;
          var destParent = folderById(tpid);
          var applyFolderMove = function(){
            var mf = folderById(movingFid);
            if(!mf) return;
            mf.parentId = tpid;
            expanded[tpid] = true;
            reorderSiblingInParent(tpid, "folder", movingFid, "file", id, after);
            currentFolderId = movingFid;
            toast(t("folderPositionAdjusted"));
            renderAll(true);
          };
          if(isFolderLocked(destParent)){
            requireUnlock(applyFolderMove);
          } else {
            applyFolderMove();
          }
          return;
        }
        if(!dragId || dragId === id){ dragId = null; return; }
        var from = entries.findIndex(function(e){ return e.id === dragId; });
        var moved = entries.splice(from, 1)[0];
        var target = entryById(id);
        if(target) moved.folderId = target.folderId;
        var to = entries.findIndex(function(e){ return e.id === id; });
        entries.splice(after ? to + 1 : to, 0, moved);
        if(target && target.folderId){
          reorderSiblingInParent(target.folderId, "file", moved.id, "file", id, after);
        }
        dragId = null;
        renderAll(true);
        toast(t("orderAdjusted"));
      });
    });

    /* right-click menu actions: new subfolder / rename (inline) / delete (confirm first) */
    if($("ctxNewSubfolder")){
      $("ctxNewSubfolder").addEventListener("click", function(){
        if(!ctxTarget || ctxTarget.kind !== "folder") return;
        var pid = ctxTarget.id;
        closeCtxMenu();
        openFolderModal(null, pid);
      });
    }
    $("ctxRename").addEventListener("click", function(){
      if(!ctxTarget) return;
      var t = ctxTarget;
      closeCtxMenu();
      startRename(t.kind, t.id);
    });
    $("ctxDelete").addEventListener("click", function(){
      if(!ctxTarget) return;
      var t = ctxTarget;
      closeCtxMenu();
      if(t.kind === "folder") deleteFolder(t.id);
      else deleteEntry(t.id);
    });
    /* inline rename input: Enter saves, Esc cancels, leaving the field saves */
    var renameInput = $("folderPanel").querySelector(".rename-input");
    if(renameInput){
      renameInput.focus();
      renameInput.select();
      var renameDone = false;
      renameInput.addEventListener("keydown", function(ev){
        if((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")){
      ev.preventDefault();
      if(isEditing){
        var saveBtn = document.querySelector("[data-save]");
        if(saveBtn) saveBtn.click();
      }
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "e" || ev.key === "E")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if(!isEditing && $("btnEdit")) $("btnEdit").click();
      else if(isEditing && $("fContent")) $("fContent").focus();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "n" || ev.key === "N")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if($("btnNewEntry")) $("btnNewEntry").click();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "p" || ev.key === "P")){
      ev.preventDefault();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "f" || ev.key === "F")){ ev.preventDefault(); }
        ev.stopPropagation();
        if(ev.key === "Enter"){ ev.preventDefault(); if(!renameDone){ renameDone = true; commitRename(); } }
        else if(ev.key === "Escape"){ ev.preventDefault(); if(!renameDone){ renameDone = true; cancelRename(); } }
      });
      renameInput.addEventListener("click", function(ev){ ev.stopPropagation(); });
      renameInput.addEventListener("blur", function(){ if(!renameDone){ renameDone = true; commitRename(); } });
    }
  }

  var backupPwdCb = null;
  function closeBackupPwdModal(){
    if($("backupPwdOverlay")) $("backupPwdOverlay").classList.remove("open");
    backupPwdCb = null;
  }
  function openBackupPwdModal(title, desc, placeholder, cb){
    backupPwdCb = cb;
    $("backupPwdTitle").textContent = title;
    $("backupPwdDesc").textContent = desc;
    $("backupPwdInput").value = "";
    $("backupPwdInput").placeholder = placeholder || t("enterPassphrase");
    $("backupPwdOverlay").classList.add("open");
    setTimeout(function(){ $("backupPwdInput").focus(); }, 30);
  }
  if($("backupPwdCancel")) $("backupPwdCancel").addEventListener("click", closeBackupPwdModal);
  if($("backupPwdOverlay")){
    $("backupPwdOverlay").addEventListener("keydown", function(ev){
      if(ev.key === "Enter"){ ev.preventDefault(); $("backupPwdOk").click(); }
      else if(ev.key === "Escape"){ ev.preventDefault(); closeBackupPwdModal(); }
    });
  }
  if($("backupPwdOk")){
    $("backupPwdOk").addEventListener("click", function(){
      var pwd = $("backupPwdInput").value;
      var cb = backupPwdCb;
      closeBackupPwdModal();
      if(cb) cb(pwd);
    });
  }

  /* 导出全部备份：弹窗设置备份口令（不绑定电脑，换电脑凭口令可恢复） */
  function exportAllBackup(){
    if(window.fileManager){
      openBackupPwdModal(
        t("exportBackup"),
        t("exportBackupDesc"),
        t("backupPassphrasePlaceholder"),
        function(pwd){
          window.fileManager.exportBackup({ folders: folders, entries: entries, lockHash: lockHash, trash: trash, todos: todos }, pwd, t("backupFileName")).then(function(r){
            if(r && r.error) toast(t("exportFailed"));
            else if(r && r.saved) toast(pwd ? t("backupExportedEncrypted") : t("backupExportedPlain"));
            else toast(t("exportCancelled"));
          }).catch(function(){ toast(t("exportFailed")); });
        }
      );
    } else {
      var blob = new Blob([JSON.stringify({ folders:folders, entries:entries, lockHash:lockHash, trash:trash, todos:todos }, null, 2)], { type:"application/json;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = t("backupFileName");
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
      toast(t("backupExportedHint"));
    }
  }

  /* ---------- content (right): whole file, read-only by default ---------- */
  function collectDraft(e){
    if(!isEditing || !$("fContent")) return e;
    return {
      id:e.id, updated:e.updated,
      title:e.title,
      folderId:e.folderId,
      content:$("fContent").value
    };
  }

  function renderTrashView(panel){
    var total = trashCount();
    var head =
      '<div class="ed-head" style="align-items:center">' +
        '<div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px">' + I.trash + '<span>' + t("trashWithCount", { count: total }) + '</span></div>' +
        '<div class="ed-top-actions" style="margin-left:auto">' +
          (total ? '<button class="btn small danger-solid" type="button" id="btnEmptyTrash">' + t("emptyTrash") + '</button>' : '') +
        '</div>' +
      '</div>';
    if(!total){
      panel.innerHTML = head + '<div class="editor-empty"><strong>' + t("trashEmptyTitle") + '</strong>' + t("trashEmptyHint") + '</div>';
      return;
    }
    var itemsHtml = '<div class="trash-list">';
    trash.folders.forEach(function(tf){
      var hidden = tf.locked && !privacyUnlocked;
      var cnt = trash.entries.filter(function(x){ return x.folderId === tf.id; }).length;
      itemsHtml += '<div class="trash-item">' +
        '<div class="trash-meta">' +
          '<div class="trash-title">' + (hidden ? t("privateFolderInTrash") : t("folderInTrash", { name: esc(tf.name) })) + '</div>' +
          '<div class="trash-sub">' + (cnt ? t("containsFiles", { count: cnt }) : '') + t("deletedAt", { time: esc(tf.deletedAt || t("unknown")) }) + '</div>' +
        '</div>' +
        '<div class="trash-actions">' +
          '<button class="btn small primary" type="button" data-restore-folder="' + esc(tf.id) + '"">' + t("restore") + '</button>' +
          '<button class="btn small" type="button" data-purge-folder="' + esc(tf.id) + '"">' + t("purge") + '</button>' +
        '</div></div>';
    });
    var orphanEntries = trash.entries.filter(function(te){
      return !trash.folders.some(function(tf){ return tf.id === te.folderId; });
    });
    orphanEntries.forEach(function(te){
      var hidden = te.wasLocked && !privacyUnlocked;
      itemsHtml += '<div class="trash-item">' +
        '<div class="trash-meta">' +
          '<div class="trash-title">' + (hidden ? t("privateFileInTrash") : esc(te.title)) + '</div>' +
          '<div class="trash-sub">' + t("originFolder", { name: hidden ? t("privateFolder") : esc(te.originFolderName || t("uncategorized")), time: esc(te.deletedAt || t("unknown")) }) + '</div>' +
        '</div>' +
        '<div class="trash-actions">' +
          '<button class="btn small primary" type="button" data-restore-entry="' + esc(te.id) + '"">' + t("restore") + '</button>' +
          '<button class="btn small" type="button" data-purge-entry="' + esc(te.id) + '"">' + t("purge") + '</button>' +
        '</div></div>';
    });
    itemsHtml += '</div>';
    panel.innerHTML = head + '<div class="editor-scroll">' + itemsHtml + '</div>';

    var emptyBtn = $("btnEmptyTrash");
    if(emptyBtn) emptyBtn.addEventListener("click", emptyTrash);
    Array.prototype.forEach.call(panel.querySelectorAll("[data-restore-folder]"), function(b){
      b.addEventListener("click", function(){ restoreTrashFolder(b.getAttribute("data-restore-folder")); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-purge-folder]"), function(b){
      b.addEventListener("click", function(){ purgeTrashFolder(b.getAttribute("data-purge-folder")); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-restore-entry]"), function(b){
      b.addEventListener("click", function(){ restoreTrashEntry(b.getAttribute("data-restore-entry")); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-purge-entry]"), function(b){
      b.addEventListener("click", function(){ purgeTrashEntry(b.getAttribute("data-purge-entry")); });
    });
  }

  /* ---------- todo list (right pane, entered from the left todo entry) ---------- */
  function renderTodoView(panel){
    function todoById(id){ return todos.filter(function(t){ return t.id === id; })[0] || null; }
    var open = todos.filter(function(x){ return !x.done; });
    var done = todos.filter(function(x){ return x.done; });
    var total = todos.length;
    var pct = total ? Math.round(done.length / total * 100) : 0;

    var head =
      '<div class="ed-head">' +
        '<div class="todo-head-main">' +
          '<div class="todo-title">' + I.checkSquare + '<span>' + t("todos") + '</span>' +
            '<span class="count">' + t("openCount", { count: open.length }) + '</span></div>' +
          '<div class="todo-progress-wrap">' +
            '<div class="todo-progress"><div class="todo-progress-bar" style="width:' + pct + '%"></div></div>' +
            '<span class="todo-progress-text">' + t("progressDone", { done: done.length, total: total }) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ed-top-actions" style="margin-left:auto">' +
          (done.length ? '<button class="btn small" type="button" id="btnClearDoneTodos">' + t("clearDone") + '</button>' : '') +
        '</div>' +
      '</div>';
    var addRow =
      '<div class="todo-add">' +
        '<input id="todoAddInput" type="text" placeholder="' + t("todoAddPlaceholder") + '" aria-label="' + t("addTodo") + '" autocomplete="off" />' +
        '<button class="todo-add-btn" type="button" id="btnAddTodo" title="' + t("addTodo") + '" aria-label="' + t("addTodo") + '">' + I.plus + '</button>' +
      '</div>';

    function itemHtml(todo){
      var editing = editingTodoId === todo.id;
      var textHtml = editing
        ? '<input class="todo-edit-input" type="text" value="' + esc(todo.text) + '" aria-label="' + t("editTodoAria") + '" />'
        : '<span class="todo-text" title="' + t("todoTextTitle") + '">' + esc(todo.text) + '</span>';
      return '<div class="todo-item' + (todo.done ? " done" : "") + (editing ? " editing" : "") + '" data-todo="' + todo.id + '">' +
        '<span class="todo-grip" title="' + t("dragToSort") + '">' + I.grip + '</span>' +
        '<button class="todo-check" type="button" data-todo-toggle="' + todo.id + '" aria-label="' + (todo.done ? t("markUndone") : t("markDone")) + '">' + I.check + '</button>' +
        textHtml +
        '<div class="todo-actions">' +
          '<button class="todo-act" type="button" data-todo-edit="' + todo.id + '" title="' + t("edit") + '" aria-label="' + t("editTodoAria") + '">' + I.edit + '</button>' +
          '<button class="todo-act todo-del" type="button" data-todo-del="' + todo.id + '" title="' + t("delete") + '" aria-label="' + t("deleteTodoTitle") + '">' + I.close + '</button>' +
        '</div>' +
      '</div>';
    }

    var listHtml;
    if(!total){
      listHtml = '<div class="todo-empty"><strong>' + t("todoEmptyTitle") + '</strong>' + t("todoEmptyHint") + '</div>';
    } else {
      listHtml = open.map(itemHtml).join("");
      if(!open.length) listHtml += '<div class="todo-all-done">' + t("allDone") + '</div>';
      if(done.length){
        listHtml += '<div class="todo-done-head" id="todoDoneHead" role="button" tabindex="0" aria-expanded="' + todoDoneOpen + '">' +
          '<span class="chev' + (todoDoneOpen ? " open" : "") + '">' + I.chev + '</span>' +
          '<span>' + t("doneSection", { count: done.length }) + '</span><span class="todo-done-line"></span></div>';
        if(todoDoneOpen) listHtml += done.map(itemHtml).join("");
      }
    }
    panel.innerHTML = head + addRow +
      '<div class="editor-scroll"><div class="todo-card">' + listHtml + '</div></div>';

    var addInput = $("todoAddInput");
    function addTodo(){
      var text = addInput.value.trim();
      if(!text){ addInput.focus(); return; }
      todos.unshift({ id: uid("t"), text: text, done: false });
      renderAll(true);
      var input = $("todoAddInput");
      if(input) input.focus();
    }
    $("btnAddTodo").addEventListener("click", addTodo);
    addInput.addEventListener("keydown", function(ev){
      if(ev.key === "Enter"){ ev.preventDefault(); addTodo(); }
    });

    var clearBtn = $("btnClearDoneTodos");
    if(clearBtn) clearBtn.addEventListener("click", function(){
      var n = todos.filter(function(x){ return x.done; }).length;
      openConfirm(t("clearDoneTitle"), t("clearDoneDesc", { count: n }), function(){
        todos = todos.filter(function(x){ return !x.done; });
        renderAll(true);
        toast(t("clearedDone", { count: n }));
      });
    });

    var doneHead = $("todoDoneHead");
    if(doneHead){
      var toggleDone = function(){ todoDoneOpen = !todoDoneOpen; renderEditor(); };
      doneHead.addEventListener("click", toggleDone);
      doneHead.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); toggleDone(); }
      });
    }

    Array.prototype.forEach.call(panel.querySelectorAll("[data-todo-toggle]"), function(btn){
      btn.addEventListener("click", function(){
        var todo = todoById(btn.getAttribute("data-todo-toggle"));
        if(!todo) return;
        todo.done = !todo.done;
        renderAll(true);
      });
    });
    function startEditTodo(id){
      editingTodoId = id;
      renderEditor();
      var input = panel.querySelector(".todo-edit-input");
      if(input){ input.focus(); input.select(); }
    }
    Array.prototype.forEach.call(panel.querySelectorAll("[data-todo-edit]"), function(btn){
      btn.addEventListener("click", function(){
        startEditTodo(btn.getAttribute("data-todo-edit"));
      });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-todo-del]"), function(btn){
      btn.addEventListener("click", function(){
        var todo = todoById(btn.getAttribute("data-todo-del"));
        if(!todo) return;
        openConfirm(t("deleteTodoTitle"), t("deleteTodoDesc", { text: todo.text }), function(){
          todos = todos.filter(function(x){ return x.id !== todo.id; });
          if(editingTodoId === todo.id) editingTodoId = null;
          renderAll(true);
          toast(t("todoDeleted"));
        });
      });
    });

    Array.prototype.forEach.call(panel.querySelectorAll(".todo-item"), function(row){
      var id = row.getAttribute("data-todo");
      var textEl = row.querySelector(".todo-text");
      if(textEl) textEl.addEventListener("dblclick", function(){
        startEditTodo(id);
      });
      var editInput = row.querySelector(".todo-edit-input");
      if(editInput){
        var editDone = false;
        var commit = function(save){
          if(editDone) return;
          editDone = true;
          var todo = todoById(id);
          var text = editInput.value.trim();
          editingTodoId = null;
          if(save && todo && text) todo.text = text;
          renderAll(true);
        };
        editInput.addEventListener("keydown", function(ev){
          ev.stopPropagation();
          if(ev.key === "Enter"){ ev.preventDefault(); commit(true); }
          else if(ev.key === "Escape"){ ev.preventDefault(); commit(false); }
        });
        editInput.addEventListener("blur", function(){ commit(true); });
      }
      /* 拖拽排序：按住手柄才可拖，只在未完成/已完成各自组内排序 */
      var grip = row.querySelector(".todo-grip");
      if(grip) grip.addEventListener("mousedown", function(){ row.draggable = true; });
      row.addEventListener("dragstart", function(ev){
        dragTodoId = id;
        row.classList.add("dragging");
        ev.dataTransfer.effectAllowed = "move";
        try{ ev.dataTransfer.setData("text/plain", id); }catch(err){}
      });
      row.addEventListener("dragend", function(){
        dragTodoId = null;
        row.draggable = false;
        row.classList.remove("dragging");
        Array.prototype.forEach.call(panel.querySelectorAll(".todo-item"), function(r){
          r.classList.remove("drop-before", "drop-after");
        });
      });
      row.addEventListener("dragover", function(ev){
        if(!dragTodoId || dragTodoId === id) return;
        var moving = todoById(dragTodoId), target = todoById(id);
        if(!moving || !target || moving.done !== target.done) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        var rect = row.getBoundingClientRect();
        var after = (ev.clientY - rect.top) > rect.height / 2;
        row.classList.toggle("drop-after", after);
        row.classList.toggle("drop-before", !after);
      });
      row.addEventListener("dragleave", function(){
        row.classList.remove("drop-before", "drop-after");
      });
      row.addEventListener("drop", function(ev){
        ev.preventDefault();
        var after = row.classList.contains("drop-after");
        row.classList.remove("drop-before", "drop-after");
        if(!dragTodoId || dragTodoId === id) return;
        var moving = todoById(dragTodoId), target = todoById(id);
        dragTodoId = null;
        if(!moving || !target || moving.done !== target.done) return;
        todos = todos.filter(function(x){ return x.id !== moving.id; });
        var idx = todos.indexOf(target);
        todos.splice(after ? idx + 1 : idx, 0, moving);
        renderAll(true);
      });
    });
  }

  function renderEditor(){
    var panel = $("editorPanel");
    if(viewingTodos){ renderTodoView(panel); return; }
    if(viewingTrash){ renderTrashView(panel); return; }
    var e = entryById(selectedId);
    if(!e){
      panel.innerHTML = '<div class="editor-empty"><strong>' + t("editorEmptyTitle") + '</strong>' + t("editorEmptyHint") + '</div>';
      return;
    }
    var head =
      '<div class="ed-head">' +
        '<div class="ed-top-actions">' +
          (isEditing
            ? '<button class="btn small" type="button" data-cancel>' + t("cancel") + '</button>' +
              '<button class="btn small primary" type="button" data-save title="' + t("saveShortcut") + '">' + t("save") + '</button>'
            : '<button class="btn small primary" type="button" id="btnEdit" title="' + t("editShortcut") + '">' + I.edit + "<span>" + t("edit") + "</span></button>") +
          '<button class="btn small" type="button" id="btnExport">' + I.download + "<span>" + t("exportTxt") + "</span></button>" +
        "</div></div>";

    var barHtml = findBarHtml(); // 搜索条常驻显示，不用 Ctrl+F 才弹出来
    // 编辑/导出按钮行固定在右栏顶部（在滚动区外面），内容区固定高度、在里面滚动
    if(!isEditing){
      panel.innerHTML = barHtml + head + '<div class="editor-scroll">' +
        '<div class="field">' +
          '<pre id="contentBox" class="content-box mono' + (e.content ? "" : " empty-value") + '" aria-label="' + t("contentAria") + '">' +
          (e.content ? contentHtmlWithFind(e.content) : t("contentEmpty")) + "</pre></div></div>";
    } else {
      // 正文常含包名、域名和配置项，关闭拼写检查以免标出红色波浪线。
      panel.innerHTML = barHtml + head + '<div class="editor-scroll">' +
        '<div class="field">' +
          '<textarea id="fContent" class="mono" spellcheck="false" aria-label="' + t("contentAria") + '" placeholder="' + t("contentPlaceholder") + '">' + esc(e.content) + "</textarea></div></div>";
    }

    $("btnExport").addEventListener("click", function(){
      var d = collectDraft(e);
      var name = (d.title || t("defaultFileName")).replace(/[\\/:*?"<>|]/g, "_") + ".txt";
      if(window.fileManager){
        window.fileManager.exportTxt(name, d.content).then(function(r){
          if(r && r.error) toast(t("encryptionUnavailableExport"));
          else toast(r && r.saved ? t("exportedTxtEncrypted") : t("exportCancelled"));
        }).catch(function(){ toast(t("exportFailed")); });
      } else {
        var blob = new Blob([d.content], { type:"text/plain;charset=utf-8" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
        toast(t("exportedTxt"));
      }
    });

    wireFindBar(false); // 常驻搜索条：每次渲染都接线，但不抢焦点（只有 Ctrl+F 才聚焦）
    computeFindMatches();
    applyFindHighlight(false);

    if(!isEditing){
      $("btnEdit").addEventListener("click", function(){
        isEditing = true;
        renderEditor();
        var c = $("fContent");
        if(c) c.focus();
      });
      return;
    }

    wireEditorFind($("fContent"));
    Array.prototype.forEach.call(panel.querySelectorAll("[data-save]"), function(btn){
      btn.addEventListener("click", function(){
        var d = collectDraft(e);
        e.title = d.title; e.folderId = d.folderId;
        e.content = d.content; e.updated = t("justNow");
        currentFolderId = e.folderId;
        expanded[e.folderId] = true;
        isEditing = false;
        renderAll(true);
        toast(t("savedFile", { name: e.title }));
      });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-cancel]"), function(btn){
      btn.addEventListener("click", function(){
        isEditing = false;
        renderEditor();
        toast(t("editCancelled"));
      });
    });
  }

  /* ---------- find in current file (Ctrl+F) ---------- */
  var find = { open: true, term: "", idx: 0, matches: [] };  // matches: [{start,end}] in the open file's content
  // 搜索条常驻显示在右栏右上角（open 恒为 true）；Ctrl+F 只让它获取焦点，Esc 只清空搜索，条本身不消失
  function findContent(){
    var e = entryById(selectedId);
    if(!e) return "";
    return (isEditing && $("fContent")) ? $("fContent").value : e.content;
  }
  function computeFindMatches(){
    find.matches = [];
    if(!find.term){ find.idx = 0; return; }
    var hay = findContent().toLowerCase();
    var needle = find.term.toLowerCase();
    var pos = 0;
    while(find.matches.length < 500){
      var i = hay.indexOf(needle, pos);
      if(i === -1) break;
      find.matches.push({ start: i, end: i + needle.length });
      pos = i + needle.length;
    }
    if(find.idx >= find.matches.length) find.idx = 0;
  }
  function contentHtmlWithFind(text){
    if(!find.open || !find.term || !find.matches.length) return highlight(text);
    var out = "";
    var pos = 0;
    find.matches.forEach(function(m, i){
      out += esc(text.slice(pos, m.start));
      out += '<mark class="find-mark' + (i === find.idx ? " current" : "") + '">' + esc(text.slice(m.start, m.end)) + "</mark>";
      pos = m.end;
    });
    out += esc(text.slice(pos));
    return out;
  }
  function updateFindCount(){
    var c = $("findCount");
    if(!c) return;
    if(!find.term) c.textContent = "";
    else if(!find.matches.length) c.textContent = t("findNoMatch");
    else c.textContent = (find.idx + 1) + " / " + find.matches.length;
  }
  // 搜索切换后选中正文以显示命中。开始手动编辑时恢复正文的回车换行。
  function wireEditorFind(editor){
    function leaveFind(){ editor.classList.remove("find-selection"); }
    editor.addEventListener("pointerdown", leaveFind);
    editor.addEventListener("blur", leaveFind);
    editor.addEventListener("compositionstart", leaveFind);
    editor.addEventListener("input", function(){
      leaveFind();
      computeFindMatches();
      updateFindCount();
    });
    editor.addEventListener("keydown", function(ev){
      if(ev.key === "Tab" && !ev.ctrlKey && !ev.metaKey && !ev.altKey){
        ev.preventDefault();
        var s = editor.selectionStart;
        var end = editor.selectionEnd;
        var val = editor.value;
        editor.value = val.slice(0, s) + "  " + val.slice(end);
        editor.setSelectionRange(s + 2, s + 2);
        computeFindMatches();
        updateFindCount();
        return;
      }
      if(!editor.classList.contains("find-selection") || ev.key === "Shift") return;
      var match = find.matches[find.idx];
      if(ev.key === "Enter" && !ev.isComposing && !ev.ctrlKey && !ev.metaKey && !ev.altKey &&
         match && editor.selectionStart === match.start && editor.selectionEnd === match.end){
        ev.preventDefault();
        findStep(ev.shiftKey ? -1 : 1);
        return;
      }
      leaveFind();
    });
  }
  function applyFindHighlight(focusEditor){
    updateFindCount();
    if(!find.matches.length){
      // 没有匹配（包括搜索框被清空）：把内容里的黄色高亮全部去掉，计数也已清空
      if(isEditing){
        var ta0 = $("fContent");
        if(ta0){ var pos0 = ta0.selectionStart; ta0.setSelectionRange(pos0, pos0); }
      } else {
        var pre0 = $("contentBox");
        var e0 = entryById(selectedId);
        if(pre0 && e0 && e0.content) pre0.innerHTML = highlight(e0.content);
      }
      return;
    }
    var m = find.matches[find.idx];
    if(isEditing){
      var ta = $("fContent");
      if(!ta) return;
      if(focusEditor){
        ta.focus();
        ta.classList.add("find-selection");
      }
      ta.setSelectionRange(m.start, m.end);
      var lineHeight = 14.5 * 1.95;
      var linesBefore = ta.value.slice(0, m.start).split("\n").length;
      ta.scrollTop = Math.max(0, (linesBefore - 3) * lineHeight);
      return;
    }
    var pre = $("contentBox");
    if(!pre) return;
    var e = entryById(selectedId);
    if(!e || !e.content) return;
    pre.innerHTML = contentHtmlWithFind(e.content);
    var cur = pre.querySelector(".find-mark.current");
    if(cur) cur.scrollIntoView({ block: "nearest" });
  }
  function findStep(dir){
    if(!find.matches.length) computeFindMatches();
    if(!find.matches.length){ updateFindCount(); return; }
    find.idx = (find.idx + dir + find.matches.length) % find.matches.length;
    applyFindHighlight(true);
  }
  function findBarHtml(){
    return '<div class="find-bar" id="findBar">' +
      '<input id="findInput" type="text" placeholder="' + t("findPlaceholder") + '" aria-label="' + t("findPlaceholder") + '" value="' + esc(find.term) + '" autocomplete="off">' +
      '<span class="find-count" id="findCount"></span>' +
      '<button class="mini-btn" type="button" id="findPrev" title="' + t("findPrev") + '" aria-label="' + t("findPrevAria") + '">↑</button>' +
      '<button class="mini-btn" type="button" id="findNext" title="' + t("findNext") + '" aria-label="' + t("findNextAria") + '">↓</button>' +
      '<button class="mini-btn" type="button" id="findClose" title="' + t("findClear") + '" aria-label="' + t("findClearAria") + '">✕</button>' +
      "</div>";
  }
  function wireFindBar(focus){
    var input = $("findInput");
    if(!input) return;
    input.addEventListener("input", function(){
      find.term = input.value;
      find.idx = 0;
      computeFindMatches();
      applyFindHighlight(false);
    });
    input.addEventListener("keydown", function(ev){
      if((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")){
      ev.preventDefault();
      if(isEditing){
        var saveBtn = document.querySelector("[data-save]");
        if(saveBtn) saveBtn.click();
      }
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "e" || ev.key === "E")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if(!isEditing && $("btnEdit")) $("btnEdit").click();
      else if(isEditing && $("fContent")) $("fContent").focus();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "n" || ev.key === "N")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if($("btnNewEntry")) $("btnNewEntry").click();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "p" || ev.key === "P")){
      ev.preventDefault();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "f" || ev.key === "F")){
        ev.preventDefault();
        ev.stopPropagation();
        input.select();
        return;
      }
      ev.stopPropagation();
      if(ev.isComposing) return;
      if(ev.key === "Enter"){ ev.preventDefault(); findStep(ev.shiftKey ? -1 : 1); }
      else if(ev.key === "Escape"){ ev.preventDefault(); closeFind(); }
    });
    $("findPrev").addEventListener("click", function(){ findStep(-1); });
    $("findNext").addEventListener("click", function(){ findStep(1); });
    $("findClose").addEventListener("click", closeFind); // ✕ = 清空搜索，条本身留着
    if(focus){ input.focus(); input.select(); }
    updateFindCount();
  }
  // Ctrl+F：搜索条常驻，直接让它获取焦点，马上就能打字搜
  function openFind(){
    var e = entryById(selectedId);
    if(!e) return;
    var sel = "";
    try { sel = String(window.getSelection() || ""); } catch(err){}
    if(sel && e.content.indexOf(sel) !== -1){
      find.term = sel;
      if(!isEditing) renderEditor(); // 选中文字带入搜索框（编辑态不重建，避免丢草稿）
    }
    var input = $("findInput");
    if(input){ input.focus(); input.select(); }
    computeFindMatches();
    applyFindHighlight(false);
  }
  // Esc / ✕：只清空搜索（词、高亮、计数），搜索条本身还留在右上角
  function closeFind(){
    if(!find.term && !find.matches.length) return;
    find.term = ""; find.idx = 0; find.matches = [];
    if(isEditing){
      var input = $("findInput");
      if(input) input.value = "";
      var ta = $("fContent");
      if(ta){ var pos = ta.selectionStart; ta.classList.remove("find-selection"); ta.setSelectionRange(pos, pos); }
      updateFindCount();
    } else {
      renderEditor(); // 重绘内容去掉高亮，搜索条带着空输入框重新出现
    }
  }

  /* ---------- new entry ---------- */
  $("btnNewEntry").addEventListener("click", function(){
    var createEntry = function(){
      if(!folderById(currentFolderId)){
        // 目录都删光了：新建文件时才自动新建一个“未分类”兜底，平时不自动冒出来
        folders.push({ id:"f-uncat", name:"未分类", system:true });
        currentFolderId = "f-uncat";
      }
      var entry = {
        id: uid("e"), folderId: currentFolderId,
        title:t("newFileTitle"), content:"", updated:t("justNow")
      };
      entries.unshift(entry);
      expanded[currentFolderId] = true;
      viewingTrash = false;
      viewingTodos = false;
      isEditing = true;
      selectedId = entry.id;
      renderAll(true);
      var content = $("fContent");
      if(content) content.focus();
    };
    // 当前目录锁定时先解锁再新建，取消解锁则不新建
    if(isFolderLocked(folderById(currentFolderId))) requireUnlock(createEntry);
    else createEntry();
  });

  /* ---------- folder modal ---------- */
  var editingFolderId = null;
  var newFolderParentId = null;
  function openFolderModal(id, parentId){
    // 在锁定目录下新建子目录：先解锁再打开弹窗，取消解锁则不建
    if(!id && parentId && isFolderLocked(folderById(parentId))){
      requireUnlock(function(){ openFolderModal(id, parentId); });
      return;
    }
    editingFolderId = id;
    newFolderParentId = id ? null : (parentId || null);
    if(id){
      $("folderModalTitle").textContent = t("renameFolder");
      $("folderModalDesc").textContent = t("renameFolderDesc");
    } else if(newFolderParentId){
      $("folderModalTitle").textContent = t("newSubfolder");
      $("folderModalDesc").textContent = t("newSubfolderDesc", { name: folderName(newFolderParentId) });
    } else {
      $("folderModalTitle").textContent = t("newFolder");
      $("folderModalDesc").textContent = t("newFolderDesc");
    }
    $("folderNameInput").value = id ? folderName(id) : "";
    $("folderOverlay").classList.add("open");
    setTimeout(function(){ $("folderNameInput").focus(); $("folderNameInput").select(); }, 30);
  }
  function closeFolderModal(){ $("folderOverlay").classList.remove("open"); newFolderParentId = null; }
  $("btnNewFolder").addEventListener("click", function(){ openFolderModal(null, null); });
  $("folderCancel").addEventListener("click", closeFolderModal);
  $("folderNameInput").addEventListener("keydown", function(ev){ if(ev.key === "Enter") $("folderSave").click(); });
  $("folderSave").addEventListener("click", function(){
    var name = $("folderNameInput").value.trim();
    if(!name){ toast(t("folderNameEmpty")); $("folderNameInput").focus(); return; }
    if(editingFolderId){
      var f = folderById(editingFolderId);
      if(f) f.name = name;
      toast(t("folderRenamed", { name: name }));
    } else {
      var pid = (newFolderParentId && folderById(newFolderParentId)) ? newFolderParentId : null;
      var nf = { id: uid("f-"), name: name, system:false, parentId: pid };
      folders.push(nf);
      if(pid) expanded[pid] = true;
      currentFolderId = nf.id;
      expanded[nf.id] = true;
      toast(pid ? t("subfolderCreated", { parent: folderName(pid), name: name }) : t("folderCreated", { name: name }));
    }
    closeFolderModal();
    renderAll(true);
  });

  /* ---------- confirm modal ---------- */
  var confirmAction = null;
  function openConfirm(title, desc, action){
    $("confirmTitle").textContent = title;
    $("confirmDesc").textContent = desc;
    var okBtn = $("confirmOk");
    if(okBtn){ okBtn.textContent = t("delete"); okBtn.classList.remove("primary"); okBtn.classList.add("danger-solid"); }
    confirmAction = action;
    $("confirmOverlay").classList.add("open");
    setTimeout(function(){ if(okBtn) okBtn.focus(); }, 20);
  }
  function closeConfirm(){ $("confirmOverlay").classList.remove("open"); confirmAction = null; }
  $("confirmCancel").addEventListener("click", closeConfirm);
  $("confirmOk").addEventListener("click", function(){
    var action = confirmAction;
    closeConfirm();
    if(action) action();
  });
  document.addEventListener("keydown", function(ev){
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")){
      ev.preventDefault();
      if(isEditing){
        var saveBtn = document.querySelector("[data-save]");
        if(saveBtn) saveBtn.click();
      }
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "e" || ev.key === "E")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if(!isEditing && $("btnEdit")) $("btnEdit").click();
      else if(isEditing && $("fContent")) $("fContent").focus();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "n" || ev.key === "N")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))) return;
      ev.preventDefault();
      if($("btnNewEntry")) $("btnNewEntry").click();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "p" || ev.key === "P")){
      ev.preventDefault();
      return;
    }
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "f" || ev.key === "F")){
      ev.preventDefault();
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("privacyOverlay") && $("privacyOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))){
        closeFolderModal(); closeConfirm(); closeLockModal(); closePrivacyModal(); if($("closeOverlay")) $("closeOverlay").classList.remove("open"); closeBackupPwdModal(); return;
      }
      openFind();
      return;
    }
    if(ev.key === "Enter" && !ev.isComposing && $("confirmOverlay") && $("confirmOverlay").classList.contains("open")){
      if(document.activeElement !== $("confirmCancel")){
        ev.preventDefault();
        if($("confirmOk")) $("confirmOk").click();
      }
      return;
    }
    if(ev.key === "Escape"){
      // 有搜索词时 Esc 先清空搜索；没搜索词时 Esc 照常关菜单/弹窗
      if(find.term){ closeFind(); return; }
      closeCtxMenu();
      closeFolderModal(); closeConfirm(); closePrivacyModal(); closeLockModal(); closeBackupPwdModal();
      if($("closeOverlay")) $("closeOverlay").classList.remove("open");
    }
  });
  /* right-click menu: close when clicking elsewhere / losing focus */
  document.addEventListener("contextmenu", function(ev){
    if(ev.target.closest("input, textarea")) return;
    if(ev.target.closest(".content-box") && String(window.getSelection() || "").trim()) return;
    ev.preventDefault();
  });
  document.addEventListener("click", function(ev){
    if(ctxTarget && !ev.target.closest("#ctxMenu")) closeCtxMenu();
  });
  window.addEventListener("blur", closeCtxMenu);

  var persistTimer = null;
  function persist(){
    if(!dataReady || !window.fileManager) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(function(){
      window.fileManager.saveData({ folders: folders, entries: entries, lockHash: lockHash, trash: trash, todos: todos }).then(function(r){
        if(r && r.ok === false) toast(t("encryptionUnavailableUnsaved"));
      }).catch(function(){});
    }, 150);
  }
  function renderAll(forceEditor){ updateLockBtn(); renderTree(); if(forceEditor || !isEditing) renderEditor(); persist(); }

  /* ---------- privacy lock modal & context actions ---------- */
  var activeUpdateInfo = null;
  function closeUpdateModal(){
    if($("updateOverlay")) $("updateOverlay").classList.remove("open");
    activeUpdateInfo = null;
  }
  function formatUpdateNotesHtml(raw){
    var text = String(raw || "").trim();
    if(!text) return '<p style="margin:0">' + esc(t("noReleaseNotes")) + '</p>';
    var lines = text.split(/\r?\n/).map(function(l){ return l.trim(); }).filter(function(l){ return l && !/^#{1,4}\s/.test(l); });
    var items = (lines.length ? lines : [text]).map(function(l){
      var clean = l.replace(/^[-*•]\s+/, "");
      var fmt = esc(clean)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      return "<li>" + fmt + "</li>";
    });
    return '<ul class="update-notes-list">' + items.join("") + "</ul>";
  }
  function setUpdateProgressUI(active, progress){
    var wrap = $("updateProgressWrap");
    var footer = $("updateFooter");
    if(wrap) wrap.style.display = active ? "flex" : "none";
    if(footer) footer.style.display = active ? "none" : "flex";
    if(!active) return;
    var p = progress || {};
    var mb = function(n){ return ((Number(n) || 0) / (1024 * 1024)).toFixed(1) + " MB"; };
    var label = p.stage === "installing" ? (t("installingUpdate") || "正在准备安装…") : t("downloadingUpdate");
    if($("updateProgressLabel")) $("updateProgressLabel").textContent = label;
    var nums = p.total > 0 ? mb(p.downloaded) + " / " + mb(p.total) + " · " + (p.percent || 0) + "%" : mb(p.downloaded);
    if($("updateProgressNums")) $("updateProgressNums").textContent = nums;
    if($("updateProgressBar")) $("updateProgressBar").style.width = (p.total > 0 ? (p.percent || 0) : 15) + "%";
  }
  function showUpdateModal(info){
    if(!$("updateOverlay") || !info) return;
    activeUpdateInfo = info;
    var cur = info.currentVersion || "0.0.1";
    var dateHtml = info.publishedAt ? '<span class="update-sub-date">' + esc(info.publishedAt) + "</span>" : "";
    if($("updateTitle")) $("updateTitle").textContent = t("newVersionTitle");
    if($("updateSub")) $("updateSub").innerHTML = "v" + esc(cur) + ' → <span class="update-sub-new">v' + esc(info.latestVersion) + "</span>" + dateHtml;
    if($("updateNotesTitle")) $("updateNotesTitle").textContent = t("releaseNotesTitle", { version: info.latestVersion });
    if($("updateNotesScroll")) $("updateNotesScroll").innerHTML = formatUpdateNotesHtml(info.notes);
    setUpdateProgressUI(false);
    if($("updateNowBtn")){
      $("updateNowBtn").disabled = false;
      $("updateNowBtn").textContent = t("updateNow");
    }
    $("updateOverlay").classList.add("open");
  }
  if($("updateCloseBtn")) $("updateCloseBtn").addEventListener("click", closeUpdateModal);
  if($("updateSkipBtn")){
    $("updateSkipBtn").addEventListener("click", function(){
      if(activeUpdateInfo && window.fileManager && window.fileManager.setPrefs){
        window.fileManager.setPrefs({ skippedUpdateVersion: activeUpdateInfo.latestVersion }).catch(function(){});
      }
      closeUpdateModal();
    });
  }
  if(window.fileManager && window.fileManager.onUpdateProgress){
    window.fileManager.onUpdateProgress(function(p){
      if($("updateOverlay") && $("updateOverlay").classList.contains("open")){
        setUpdateProgressUI(true, p);
      }
    });
  }
  if($("updateNowBtn")){
    $("updateNowBtn").addEventListener("click", function(){
      if(!activeUpdateInfo || !window.fileManager || !window.fileManager.installUpdate) return;
      var btn = $("updateNowBtn");
      btn.disabled = true;
      btn.textContent = t("downloadingUpdate");
      setUpdateProgressUI(true, { downloaded: 0, total: 0, percent: 0, stage: "downloading" });
      window.fileManager.installUpdate(activeUpdateInfo.downloadUrl).catch(function(err){
        setUpdateProgressUI(false);
        btn.disabled = false;
        btn.textContent = t("updateNow");
        toast(t("updateFailed", { error: err && err.message ? err.message : err }));
      });
    });
  }
  document.addEventListener("keydown", function(e){
    if(e.key === "Escape" && $("updateOverlay") && $("updateOverlay").classList.contains("open")) closeUpdateModal();
  });

  if($("btnCheckUpdate") && window.fileManager && window.fileManager.getVersion){
    window.fileManager.getVersion().then(function(v){
      if(v) $("btnCheckUpdate").textContent = "v" + v;
    }).catch(function(){});
  }
  if($("btnCheckUpdate")){
    $("btnCheckUpdate").addEventListener("click", function(){
      if(!window.fileManager || !window.fileManager.checkUpdate){
        toast(t("updateNotInPreview"));
        return;
      }
      var btn = $("btnCheckUpdate");
      var oldText = btn.textContent;
      btn.textContent = t("checking");
      btn.disabled = true;
      window.fileManager.checkUpdate().then(function(info){
        btn.textContent = oldText;
        btn.disabled = false;
        if(!info || !info.hasUpdate){
          toast(t("alreadyLatest", { version: (info && info.currentVersion) || "1.0.0" }));
          return;
        }
        showUpdateModal(info);
      }).catch(function(err){
        btn.textContent = oldText;
        btn.disabled = false;
        toast(t("checkUpdateFailed", { error: err && err.message ? err.message : err }));
      });
    });
    if(window.fileManager && window.fileManager.checkUpdate){
      setTimeout(function(){
        Promise.all([
          window.fileManager.getPrefs ? window.fileManager.getPrefs().catch(function(){ return {}; }) : Promise.resolve({}),
          window.fileManager.checkUpdate()
        ]).then(function(res){
          var prefs = res[0], info = res[1];
          if(info && info.hasUpdate && (!prefs || prefs.skippedUpdateVersion !== info.latestVersion)){
            showUpdateModal(info);
          }
        }).catch(function(){});
      }, 2500);
    }
  }
  var closeActionPref = null;
  function handleCloseChoice(action){
    if($("closeOverlay")) $("closeOverlay").classList.remove("open");
    if($("closeRemember") && $("closeRemember").checked && window.fileManager && window.fileManager.setPrefs){
      closeActionPref = action;
      window.fileManager.setPrefs({ closeAction: action }).catch(function(){});
    }
    if(action === "tray" && window.fileManager && window.fileManager.hideToTray){
      window.fileManager.hideToTray();
    } else if(action === "quit" && window.fileManager && window.fileManager.quitApp){
      window.fileManager.quitApp();
    }
  }
  if($("closeCancel")) $("closeCancel").addEventListener("click", function(){ $("closeOverlay").classList.remove("open"); });
  if($("closeToTray")) $("closeToTray").addEventListener("click", function(){ handleCloseChoice("tray"); });
  if($("closeQuit")) $("closeQuit").addEventListener("click", function(){ handleCloseChoice("quit"); });

  function refreshPrivacyModal(){
    var lockedFolders = folders.filter(function(f){ return Boolean(f.locked); });
    var desc = $("privacyStatusDesc");
    if(desc){
      if(!lockedFolders.length){
        desc.textContent = lockHash
          ? t("privacyNoneWithPassword")
          : t("privacyNoneNoPassword");
      } else {
        desc.textContent = t("privacyCount", { count: lockedFolders.length, state: privacyUnlocked ? t("stateUnlocked") : t("stateLocked") });
      }
    }
    var lockToggle = $("privacyLockToggleBtn");
    if(lockToggle){
      if(!lockedFolders.length){
        lockToggle.style.display = "none";
      } else {
        lockToggle.style.display = "inline-flex";
        lockToggle.textContent = privacyUnlocked ? t("lockPrivacy") : t("unlockPrivacyFolder");
        lockToggle.classList.toggle("primary", !privacyUnlocked);
      }
    }
    var pwdBtn = $("privacyPwdBtn");
    if(pwdBtn){
      pwdBtn.textContent = lockHash ? t("changePrivacyPassword") : t("setPrivacyPassword");
    }
    var privacyLocked = Boolean(lockHash && !privacyUnlocked);
    var idleEl = $("privacyIdleSelect");
    var lockHideEl = $("privacyLockOnHide");
    var clearSearchEl = $("privacyClearSearchOnLock");
    if(idleEl){
      idleEl.value = String(privacyIdleMs);
      idleEl.disabled = privacyLocked;
      if(idleEl.parentElement) idleEl.parentElement.classList.toggle("is-disabled", privacyLocked);
    }
    if(lockHideEl){
      lockHideEl.checked = Boolean(privacyLockOnHide);
      lockHideEl.disabled = privacyLocked;
      if(lockHideEl.parentElement) lockHideEl.parentElement.classList.toggle("is-disabled", privacyLocked);
    }
    if(clearSearchEl){
      clearSearchEl.checked = Boolean(privacyClearSearchOnLock);
      clearSearchEl.disabled = privacyLocked;
      if(clearSearchEl.parentElement) clearSearchEl.parentElement.classList.toggle("is-disabled", privacyLocked);
    }
    if($("closeActionSelect")){
      $("closeActionSelect").value = closeActionPref || "ask";
      syncCustomSelect($("closeActionSelect"));
    }
    refreshPortableStatus();
    if($("autoStartToggle") && window.fileManager && window.fileManager.getAutoStart){
      window.fileManager.getAutoStart().then(function(on){
        if($("autoStartToggle")) $("autoStartToggle").checked = Boolean(on);
      }).catch(function(){});
    }
    syncCustomSelect($("privacyIdleSelect"));
  }
  function refreshPortableStatus(){
    var toggle = $("portableModeToggle");
    var hint = $("portablePathHint");
    if(!toggle || !window.fileManager || !window.fileManager.getPortableStatus) return;
    window.fileManager.getPortableStatus().then(function(st){
      if(!st) return;
      toggle.checked = Boolean(st.portable);
      if(hint){
        hint.textContent = st.dataDir ? t("currentDir", { dir: st.dataDir }) : "";
        hint.title = st.dataDir || "";
      }
    }).catch(function(){});
  }
  function openPrivacyModal(){
    refreshPrivacyModal();
    if($("privacyOverlay")) $("privacyOverlay").classList.add("open");
  }
  function closePrivacyModal(){
    closeCustomSelectMenus();
    if($("privacyOverlay")) $("privacyOverlay").classList.remove("open");
  }
  var customSelectRegistry = [];
  function closeCustomSelectMenus(exceptWrap){
    customSelectRegistry.forEach(function(item){
      if(item.wrap !== exceptWrap){
        item.wrap.classList.remove("open");
        item.menu.classList.remove("open");
        item.trigger.setAttribute("aria-expanded", "false");
      }
    });
  }
  function syncCustomSelect(selectEl){
    if(!selectEl) return;
    var item = null;
    for(var i=0;i<customSelectRegistry.length;i++){
      if(customSelectRegistry[i].select === selectEl){ item = customSelectRegistry[i]; break; }
    }
    if(!item) return;
    var opts = Array.prototype.slice.call(selectEl.options || []);
    var cur = null;
    for(var j=0;j<opts.length;j++){
      if(opts[j].value === selectEl.value){ cur = opts[j]; break; }
    }
    if(!cur) cur = opts[0] || null;
    item.valSpan.textContent = cur ? cur.textContent : "";
    item.trigger.disabled = Boolean(selectEl.disabled);
    item.menu.innerHTML = "";
    opts.forEach(function(o){
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ui-select-option" + (o.value === selectEl.value ? " active" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", o.value === selectEl.value ? "true" : "false");
      var label = document.createElement("span");
      label.textContent = o.textContent;
      var dot = document.createElement("span");
      dot.className = "ui-select-dot";
      dot.setAttribute("aria-hidden", "true");
      btn.appendChild(label);
      btn.appendChild(dot);
      btn.addEventListener("click", function(){
        if(selectEl.value !== o.value){
          selectEl.value = o.value;
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
        syncCustomSelect(selectEl);
        closeCustomSelectMenus();
      });
      item.menu.appendChild(btn);
    });
  }
  function enhanceSelect(selectEl){
    if(!selectEl || selectEl.dataset.enhanced === "1") return;
    selectEl.dataset.enhanced = "1";
    selectEl.style.display = "none";
    var wrap = document.createElement("div");
    wrap.className = "ui-select";
    var trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ui-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    var valSpan = document.createElement("span");
    valSpan.className = "ui-select-value";
    trigger.appendChild(valSpan);
    trigger.insertAdjacentHTML("beforeend", '<svg class="ui-select-caret" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
    var menu = document.createElement("div");
    menu.className = "ui-select-menu";
    menu.setAttribute("role", "listbox");
    wrap.appendChild(trigger);
    document.body.appendChild(menu);
    selectEl.parentNode.insertBefore(wrap, selectEl.nextSibling);
    var item = { select: selectEl, wrap: wrap, trigger: trigger, valSpan: valSpan, menu: menu };
    customSelectRegistry.push(item);
    trigger.addEventListener("click", function(ev){
      ev.preventDefault();
      ev.stopPropagation();
      if(selectEl.disabled) return;
      var willOpen = !wrap.classList.contains("open");
      closeCustomSelectMenus(willOpen ? wrap : null);
      if(!willOpen) return;
      syncCustomSelect(selectEl);
      var rect = trigger.getBoundingClientRect();
      menu.style.minWidth = rect.width + "px";
      menu.style.left = rect.left + "px";
      menu.classList.add("open");
      var menuH = Math.min(240, menu.scrollHeight || 180);
      var spaceBelow = window.innerHeight - rect.bottom - 12;
      var top = spaceBelow >= menuH || spaceBelow >= rect.top ? (rect.bottom + 6) : Math.max(12, rect.top - menuH - 6);
      menu.style.top = top + "px";
      wrap.classList.add("open");
      trigger.setAttribute("aria-expanded", "true");
    });
    selectEl.addEventListener("change", function(){ syncCustomSelect(selectEl); });
    if(typeof MutationObserver === "function"){
      var mo = new MutationObserver(function(){ syncCustomSelect(selectEl); });
      mo.observe(selectEl, { childList: true, subtree: true, characterData: true, attributes: true });
    }
    syncCustomSelect(selectEl);
  }
  document.addEventListener("click", function(ev){
    if(!ev.target.closest(".ui-select") && !ev.target.closest(".ui-select-menu")) closeCustomSelectMenus();
  });
  window.addEventListener("resize", function(){ closeCustomSelectMenus(); });
  enhanceSelect($("privacyIdleSelect"));
  enhanceSelect($("closeActionSelect"));
  function savePrivacyPrefs(patch){
    if(window.fileManager && window.fileManager.setPrefs){
      window.fileManager.setPrefs(patch).catch(function(){});
    }
  }
  if($("btnPrivacySettings")){
    $("btnPrivacySettings").addEventListener("click", openPrivacyModal);
  }
  if($("privacyCloseBtn")){
    $("privacyCloseBtn").innerHTML = I.close;
    $("privacyCloseBtn").addEventListener("click", closePrivacyModal);
  }
  if($("privacyOverlay")){
    $("privacyOverlay").addEventListener("keydown", function(ev){
      if(ev.key === "Enter" && !ev.isComposing && $("confirmOverlay") && $("confirmOverlay").classList.contains("open")){
      if(document.activeElement !== $("confirmCancel")){
        ev.preventDefault();
        if($("confirmOk")) $("confirmOk").click();
      }
      return;
    }
    if(ev.key === "Escape"){
      ev.preventDefault();
      if(customSelectRegistry.some(function(x){ return x.wrap.classList.contains("open"); })){
        closeCustomSelectMenus();
        return;
      }
      closePrivacyModal();
    }
    });
  }
  if($("privacyLockToggleBtn")){
    $("privacyLockToggleBtn").addEventListener("click", function(){
      if(!hasLockedFolders()) return;
      if(privacyUnlocked){
        lockPrivacy(true);
        closePrivacyModal();
      } else {
        closePrivacyModal();
        requireUnlock(function(){
          toast(t("privacyFoldersUnlocked"));
        });
      }
    });
  }
  if($("privacyPwdBtn")){
    $("privacyPwdBtn").addEventListener("click", function(){
      closePrivacyModal();
      if(lockHash){
        openLockModal("change", t("changePrivacyPassword"), t("changePasswordDesc"), function(){
          toast(t("passwordUpdated"));
        });
      } else {
        openLockModal("setup", t("setPrivacyPassword"), t("setupPasswordDesc"), function(){
          privacyUnlocked = true;
          resetIdleTimer();
          updateLockBtn();
          toast(t("passwordSet"));
        });
      }
    });
  }
  if($("privacyIdleSelect")){
    $("privacyIdleSelect").addEventListener("change", function(){
      var val = parseInt($("privacyIdleSelect").value, 10);
      privacyIdleMs = isNaN(val) ? 900000 : Math.max(0, val);
      resetIdleTimer();
      savePrivacyPrefs({ privacyIdleMs: privacyIdleMs });
      toast(privacyIdleMs > 0 ? t("idleLockSet", { minutes: Math.round(privacyIdleMs / 60000) }) : t("idleLockOff"));
    });
  }
  if($("privacyLockOnHide")){
    $("privacyLockOnHide").addEventListener("change", function(){
      privacyLockOnHide = Boolean($("privacyLockOnHide").checked);
      savePrivacyPrefs({ privacyLockOnHide: privacyLockOnHide });
    });
  }
  if($("privacyClearSearchOnLock")){
    $("privacyClearSearchOnLock").addEventListener("change", function(){
      privacyClearSearchOnLock = Boolean($("privacyClearSearchOnLock").checked);
      savePrivacyPrefs({ privacyClearSearchOnLock: privacyClearSearchOnLock });
    });
  }
  if($("closeActionSelect")){
    $("closeActionSelect").addEventListener("change", function(){
      var val = $("closeActionSelect").value;
      closeActionPref = (val === "tray" || val === "quit") ? val : null;
      savePrivacyPrefs({ closeAction: closeActionPref || "ask" });
    });
  }
  if($("autoStartToggle")){
    $("autoStartToggle").addEventListener("change", function(){
      var el = $("autoStartToggle");
      var want = Boolean(el.checked);
      if(!window.fileManager || !window.fileManager.setAutoStart){
        el.checked = !want;
        return;
      }
      el.disabled = true;
      window.fileManager.setAutoStart(want).then(function(on){
        el.disabled = false;
        el.checked = Boolean(on);
        toast(on ? t("autoStartOn") : t("autoStartOff"));
      }).catch(function(err){
        el.disabled = false;
        el.checked = !want;
        toast(t("autoStartFailed", { err: err && err.message ? err.message : String(err) }));
      });
    });
  }
  if($("portableModeToggle")){
    $("portableModeToggle").addEventListener("change", function(){
      var el = $("portableModeToggle");
      var want = Boolean(el.checked);
      if(!window.fileManager || !window.fileManager.setPortableMode){
        el.checked = !want;
        return;
      }
      el.disabled = true;
      window.fileManager.setPortableMode(want).then(function(res){
        el.disabled = false;
        if(!res || !res.ok){
          el.checked = !want;
          if(res && res.error === "write-denied"){
            toast(t("portableNoPermission"));
          } else {
            toast(t("portableSwitchFailed"));
          }
          return;
        }
        el.checked = Boolean(res.portable);
        if($("portablePathHint")){
          $("portablePathHint").textContent = res.dataDir ? t("currentDir", { dir: res.dataDir }) : "";
          $("portablePathHint").title = res.dataDir || "";
        }
        toast(res.portable ? t("portableOn") : t("portableOff"));
      }).catch(function(){
        el.disabled = false;
        el.checked = !want;
        toast(t("portableSwitchFailed"));
      });
    });
  }
  if($("lockCancel")){
    $("lockCancel").addEventListener("click", closeLockModal);
  }
  if($("lockOverlay")){
    $("lockOverlay").addEventListener("keydown", function(ev){
      if(ev.key === "Enter"){ ev.preventDefault(); $("lockOk").click(); }
      else if(ev.key === "Escape"){ ev.preventDefault(); closeLockModal(); }
    });
  }
  if($("lockOk")){
    $("lockOk").addEventListener("click", function(){
      var pwd = $("lockPassInput").value;
      var oldPwd = $("lockOldInput").value;
      var confirmPwd = $("lockConfirmInput").value;
      $("lockError").textContent = "";
      if(lockModalMode === "unlock"){
        if(!pwd){ $("lockError").textContent = t("enterPrivacyPassword"); return; }
        verifyPassword(pwd, lockHash).then(function(ok){
          if(!ok){ $("lockError").textContent = t("wrongPassword"); $("lockPassInput").select(); return; }
          var cb = lockModalCb;
          closeLockModal();
          if(cb) cb();
        });
        return;
      }
      if(pwd.length < 4){ $("lockError").textContent = t("passwordTooShort"); return; }
      if(pwd !== confirmPwd){ $("lockError").textContent = t("passwordMismatch"); return; }
      var checkOld = lockModalMode === "change"
        ? verifyPassword(oldPwd, lockHash)
        : Promise.resolve(true);
      checkOld.then(function(ok){
        if(!ok){ $("lockError").textContent = t("currentPasswordWrong"); $("lockOldInput").select(); return; }
        return hashPassword(pwd).then(function(h){
          lockHash = h;
          var cb = lockModalCb;
          closeLockModal();
          persist();
          if(cb) cb();
        });
      });
    });
  }
  if($("ctxToggleLock")){
    $("ctxToggleLock").addEventListener("click", function(){
      if(!ctxTarget || ctxTarget.kind !== "folder") return;
      var fid = ctxTarget.id;
      closeCtxMenu();
      var f = folderById(fid);
      if(!f) return;
      if(f.locked){
        requireUnlock(function(){
          f.locked = false;
          updateLockBtn();
          renderAll(true);
          toast(t("privacyRemoved", { name: f.name }));
        });
      } else {
        var applyLock = function(){
          f.locked = true;
          expanded[f.id] = false;
          if(selectedId){
            var cur = entryById(selectedId);
            if(cur && isEntryLocked(cur)){
              isEditing = false;
              selectedId = firstUnlockedEntryId();
            }
          }
          updateLockBtn();
          renderAll(true);
          toast(t("privacyAdded", { name: f.name }));
        };
        if(!lockHash){
          openLockModal("setup", t("setPrivacyPassword"), t("firstSetupPasswordDesc"), function(){
            privacyUnlocked = true;
            resetIdleTimer();
            applyLock();
          });
        } else {
          applyLock();
        }
      }
    });
  }
  ["mousedown", "keydown", "input", "scroll"].forEach(function(evName){
    document.addEventListener(evName, function(){
      if(privacyUnlocked && hasLockedFolders()) resetIdleTimer();
    }, true);
  });

  // ---- init: load locally persisted data (first run is seeded with the preview's examples) ----
  function init(){
    applyTheme();
    initSplitter();
    if(!window.fileManager){ dataReady = true; renderAll(); return; }
    window.fileManager.getPrefs().then(function(prefs){
      if(prefs && prefs.theme) dark = (prefs.theme === "dark");
      applyTheme();
      if(prefs && (prefs.language === "zh" || prefs.language === "en" || prefs.language === "auto")){
        if(prefs.language !== window.I18N.getPreference()){
          window.I18N.setPreference(prefs.language);
          applyLanguage();
        }
      }
      if(prefs && typeof prefs.sideWidth === "number") applySideWidth(prefs.sideWidth, false);
      if(prefs && (prefs.closeAction === "tray" || prefs.closeAction === "quit")) closeActionPref = prefs.closeAction;
      if(prefs && typeof prefs.privacyIdleMs === "number") privacyIdleMs = Math.max(0, prefs.privacyIdleMs);
      if(prefs && typeof prefs.privacyLockOnHide === "boolean") privacyLockOnHide = prefs.privacyLockOnHide;
      if(prefs && typeof prefs.privacyClearSearchOnLock === "boolean") privacyClearSearchOnLock = prefs.privacyClearSearchOnLock;
    }).catch(function(){});
    if(window.fileManager.getCryptoStatus){
      window.fileManager.getCryptoStatus().catch(function(){});
    }
    window.fileManager.getData().then(function(data){
      if(data && data.error){
        // 数据无法解密（如换了 Windows 账号）：不覆盖原文件，只提示，界面保持空状态
        dataReady = false;
        toast(data.error === "encryption-unavailable" ? t("dataEncryptionUnavailable") : t("dataDecryptFailed"));
        renderTree();
        $("editorPanel").innerHTML = '<div class="editor-empty"><strong>' + t("dataDecryptFailedTitle") + '</strong>' + t("dataDecryptFailedHint") + '</div>';
        return;
      }
      folders = (data && Array.isArray(data.folders)) ? data.folders : [];
      normalizeFolders();
      entries = (data && Array.isArray(data.entries)) ? data.entries : [];
      lockHash = (data && typeof data.lockHash === "string") ? data.lockHash : null;
      trash = (data && data.trash && typeof data.trash === "object")
        ? {
            folders: Array.isArray(data.trash.folders) ? data.trash.folders : [],
            entries: Array.isArray(data.trash.entries) ? data.trash.entries : [],
          }
        : { folders: [], entries: [] };
      todos = (data && Array.isArray(data.todos)) ? data.todos.map(function(t){
        t = t || {};
        return { id: String(t.id || uid("t")), text: String(t.text || ""), done: Boolean(t.done) };
      }).filter(function(t){ return t.text; }) : [];
      privacyUnlocked = false;
      // keep generated ids unique across restarts
      entries.concat(folders).concat(todos).forEach(function(x){
        var m = /^(?:e|f-|f|t)(\d+)$/.exec(String(x.id || ""));
        if(m) seq = Math.max(seq, parseInt(m[1], 10));
      });
      if(!folderById(currentFolderId) && folders.length) currentFolderId = folders[0].id;
      selectedId = firstUnlockedEntryId();
      dataReady = true;
      renderAll();
      if(window.fileManager && window.fileManager.onWindowHidden){
        window.fileManager.onWindowHidden(function(){ if(privacyLockOnHide) lockPrivacy(false); });
      }
      if(window.fileManager && window.fileManager.onCloseRequested){
        window.fileManager.onCloseRequested(function(){
          if(closeActionPref === "tray" && window.fileManager.hideToTray){ window.fileManager.hideToTray(); return; }
          if(closeActionPref === "quit" && window.fileManager.quitApp){ window.fileManager.quitApp(); return; }
          if($("closeRemember")) $("closeRemember").checked = false;
          if($("closeOverlay")) $("closeOverlay").classList.add("open");
        });
      }
    }).catch(function(){
      dataReady = true;
      renderAll();
    });
  }
  init();
})();
