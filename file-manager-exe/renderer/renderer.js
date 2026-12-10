
(function(){
  "use strict";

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
    unlock: icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',14)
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
  var dragFolderId = null;  // 正在拖的目录 id（只排顺序，不嵌套）
  var isEditing = false;  // right panel is read-only until 编辑 is clicked
  var lockHash = null;    // "v1:<salt>:<sha256>"，存在加密 data.json 中
  var privacyUnlocked = false;
  var IDLE_LOCK_MS = 15 * 60 * 1000; // 15 分钟无操作自动锁定隐私目录
  var idleLockTimer = null;
  var trash = { folders: [], entries: [] };
  var viewingTrash = false;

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
  function folderName(id){ var f=folderById(id); return f ? f.name : "未分类"; }
  function filesIn(folderId){ return entries.filter(function(e){ return e.folderId === folderId; }); }
  function matches(e){
    var f = folderById(e.folderId);
    if(f && f.locked && !privacyUnlocked) return false;
    if(!query) return true;
    var hay = (e.title + " " + e.content).toLowerCase();
    return hay.indexOf(query) !== -1;
  }

  function hasLockedFolders(){
    return folders.some(function(f){ return Boolean(f.locked); });
  }
  function isFolderLocked(f){
    return Boolean(f && f.locked && !privacyUnlocked);
  }
  function firstUnlockedEntryId(){
    for(var i=0;i<entries.length;i++){
      var f = folderById(entries[i].folderId);
      if(!f || !f.locked || privacyUnlocked) return entries[i].id;
    }
    return null;
  }
  function updateLockBtn(){
    var btn = $("btnLockNow");
    if(!btn) return;
    if(hasLockedFolders() && privacyUnlocked){
      btn.style.display = "inline-flex";
      btn.innerHTML = I.lock + "<span>锁定隐私</span>";
    } else {
      btn.style.display = "none";
    }
  }
  function resetIdleTimer(){
    clearTimeout(idleLockTimer);
    if(hasLockedFolders() && privacyUnlocked){
      idleLockTimer = setTimeout(function(){ lockPrivacy(true); }, IDLE_LOCK_MS);
    }
  }
  function lockPrivacy(showMsg){
    clearTimeout(idleLockTimer);
    if(!privacyUnlocked) return;
    privacyUnlocked = false;
    var cur = selectedId ? entryById(selectedId) : null;
    if(cur){
      var f = folderById(cur.folderId);
      if(f && f.locked){
        isEditing = false;
        selectedId = firstUnlockedEntryId();
      }
    }
    updateLockBtn();
    renderAll(true);
    if(showMsg) toast("隐私目录已自动锁定");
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
    $("lockPassInput").placeholder = mode === "unlock" ? "请输入隐私密码" : "设置隐私密码（至少 4 位）";
    $("lockOverlay").classList.add("open");
    setTimeout(function(){
      if(mode === "change") $("lockOldInput").focus();
      else $("lockPassInput").focus();
    }, 30);
  }
  function requireUnlock(cb){
    if(privacyUnlocked || !lockHash){ cb(); return; }
    openLockModal("unlock", "解锁隐私目录", "输入隐私密码后可查看和管理所有隐私目录，缩到托盘或闲置 15 分钟后将自动锁定。", function(){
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
  $("btnNewEntry").innerHTML = I.pencil + "<span>新建文件</span>";
  $("btnNewFolder").innerHTML = I.folderPlus + "<span>新建目录</span>";
  $("btnImport").innerHTML = I.upload + "<span>导入</span>";
  $("btnExportBackup").innerHTML = I.download + "<span>导出</span>";
  $("btnExportBackup").addEventListener("click", function(){ exportAllBackup(); });
  if($("btnOpenDataDir")){
    $("btnOpenDataDir").innerHTML = I.folder + "<span>数据目录</span>";
    $("btnOpenDataDir").addEventListener("click", function(){
      if(window.fileManager && window.fileManager.openDataDir){
        window.fileManager.openDataDir().then(function(r){
          if(r && !r.ok) toast("打开数据目录失败");
        }).catch(function(){ toast("打开数据目录失败"); });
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
                  r.error === "wrong-password" ? "口令不正确，请重试" : "输入备份口令",
                  "该文件使用口令加密，请输入导出时设置的口令。",
                  "请输入备份口令",
                  function(inputPwd){
                    if(!inputPwd){ toast("已取消导入"); return; }
                    tryDecrypt(inputPwd);
                  }
                );
                return;
              }
              toast("文件无法解密，请检查文件或密钥");
              return;
            }
            importText(r ? r.text : raw, file);
          }).catch(function(){ toast("文件无法解密"); });
        };
        tryDecrypt();
        return;
      }
      importText(raw, file);
    };
    reader.onerror = function(){ toast("读取文件失败"); };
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
              return { id:newId, name:String(f.name || "未命名目录"), system:!!f.system || isUncat, locked:Boolean(f.locked) };
            });
            if(typeof data.lockHash === "string") lockHash = data.lockHash;
            if(data.trash && typeof data.trash === "object"){
              trash = {
                folders: Array.isArray(data.trash.folders) ? data.trash.folders : [],
                entries: Array.isArray(data.trash.entries) ? data.trash.entries : []
              };
            }
            if(!folderById("f-uncat")) folders.push({ id:"f-uncat", name:"未分类", system:true, locked:false });
            entries = data.entries.map(function(e){
              e = e || {};
              var lines = [];
              if(e.address) lines.push("域名 / 地址：" + e.address);
              if(e.username) lines.push("账号：" + e.username);
              if(e.password) lines.push("密码：" + e.password);
              if(e.content) lines.push(String(e.content));
              return {
                id: uid("e"),
                folderId: idMap[e.folderId] || "f-uncat",
                title: String(e.title || "未命名文件"),
                content: lines.join("\n"),
                updated: String(e.updated || "")
              };
            });
            expanded = {};
            isEditing = false;
            selectedId = entries.length ? entries[0].id : null;
            currentFolderId = entries.length ? entries[0].folderId : folders[0].id;
            renderAll(true);
            toast("备份已恢复，共 " + entries.length + " 条");
            return;
          }
        }catch(err){ /* not a backup file: fall through and import as text */ }
      }
      var entry = {
        id: uid("e"), folderId: currentFolderId,
        title: file.name.replace(/\.[^.]+$/, "") || file.name,
        content: String(text || ""), updated:"刚刚"
      };
      entries.unshift(entry);
      expanded[currentFolderId] = true;
      viewingTrash = false;
      isEditing = false;
      selectedId = entry.id;
      renderAll(true);
      toast("已导入「" + file.name + "」到「" + folderName(currentFolderId) + "」");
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
    if(!name){ renderTree(); toast("名称不能为空"); return; }
    if(r.kind === "folder"){
      var f = folderById(r.id);
      if(f){ f.name = name; toast("目录已改名为「" + name + "」"); }
    } else {
      var e = entryById(r.id);
      if(e){ e.title = name; toast("文件已改名为「" + name + "」"); }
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
    return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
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
      updated: item.updated || "刚刚"
    };
    entries.unshift(restored);
    if(!isFolderLocked(dest)){
      expanded[dest.id] = true;
      currentFolderId = dest.id;
      selectedId = restored.id;
      viewingTrash = false;
    }
    renderAll(true);
    toast("已恢复到「" + dest.name + "」");
  }
  function restoreTrashFolder(id){
    var idx = trash.folders.findIndex(function(x){ return x.id === id; });
    if(idx < 0) return;
    var tf = trash.folders[idx];
    if(tf.locked && !privacyUnlocked){
      requireUnlock(function(){ restoreTrashFolder(id); });
      return;
    }
    trash.folders.splice(idx, 1);
    var newFid = folderById(tf.id) ? uid("f-") : tf.id;
    var restoredFolder = {
      id: newFid,
      name: tf.name,
      system: Boolean(tf.system),
      locked: Boolean(tf.locked)
    };
    folders.push(restoredFolder);
    var remaining = [];
    var restoredCount = 0;
    trash.entries.forEach(function(te){
      if(te.folderId === tf.id){
        entries.push({
          id: entryById(te.id) ? uid("e") : te.id,
          folderId: newFid,
          title: te.title,
          content: te.content,
          updated: te.updated || "刚刚"
        });
        restoredCount++;
      } else {
        remaining.push(te);
      }
    });
    trash.entries = remaining;
    expanded[newFid] = true;
    currentFolderId = newFid;
    viewingTrash = false;
    renderAll(true);
    toast("已恢复目录「" + tf.name + "」（含 " + restoredCount + " 条文件）");
  }
  function purgeTrashEntry(id){
    var item = trash.entries.filter(function(x){ return x.id === id; })[0];
    if(!item) return;
    if(item.wasLocked && !privacyUnlocked){
      requireUnlock(function(){ purgeTrashEntry(id); });
      return;
    }
    openConfirm("彻底删除「" + item.title + "」？", "彻底删除后无法再恢复。", function(){
      trash.entries = trash.entries.filter(function(x){ return x.id !== id; });
      renderAll(true);
      toast("已彻底删除");
    });
  }
  function purgeTrashFolder(id){
    var tf = trash.folders.filter(function(x){ return x.id === id; })[0];
    if(!tf) return;
    if(tf.locked && !privacyUnlocked){
      requireUnlock(function(){ purgeTrashFolder(id); });
      return;
    }
    var cnt = trash.entries.filter(function(x){ return x.folderId === id; }).length;
    openConfirm("彻底删除目录「" + tf.name + "」？",
      cnt ? "将永久清除该目录及其下 " + cnt + " 条文件，无法恢复。" : "将永久清除该空目录，无法恢复。",
      function(){
        trash.folders = trash.folders.filter(function(x){ return x.id !== id; });
        trash.entries = trash.entries.filter(function(x){ return x.folderId !== id; });
        renderAll(true);
        toast("已彻底删除");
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
    openConfirm("清空回收站？", "将永久删除回收站中的全部 " + trashCount() + " 项内容，无法恢复。", function(){
      trash = { folders: [], entries: [] };
      renderAll(true);
      toast("回收站已清空");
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
    openConfirm("删除「" + e.title + "」？", "将移入回收站，可在左侧「回收站」中恢复。", function(){
      var folderId = e.folderId;
      trash.entries.unshift({
        id: e.id,
        folderId: e.folderId,
        originFolderName: originFolder ? originFolder.name : "未分类",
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
      toast("已移入回收站");
    });
  }
  /* ---------- delete one folder (move folder and its files to trash) ---------- */
  function deleteFolder(id){
    var targetFolder = folderById(id);
    if(isFolderLocked(targetFolder)){
      requireUnlock(function(){ deleteFolder(id); });
      return;
    }
    var folderFiles = filesIn(id);
    var n = folderFiles.length;
    openConfirm("删除目录「" + folderName(id) + "」？",
      n ? "目录及里面的 " + n + " 条文件会一起移入回收站，可在回收站恢复。" : "该目录将移入回收站，可在回收站恢复。",
      function(){
        var nowLbl = trashTimeLabel();
        if(targetFolder){
          trash.folders.unshift({
            id: targetFolder.id,
            name: targetFolder.name,
            system: Boolean(targetFolder.system),
            locked: Boolean(targetFolder.locked),
            deletedAt: nowLbl
          });
        }
        folderFiles.forEach(function(e){
          trash.entries.unshift({
            id: e.id,
            folderId: e.folderId,
            originFolderName: targetFolder ? targetFolder.name : "未分类",
            title: e.title,
            content: e.content,
            updated: e.updated || "",
            deletedAt: nowLbl,
            wasLocked: Boolean(targetFolder && targetFolder.locked)
          });
        });
        entries = entries.filter(function(e){ return e.folderId !== id; });
        folders = folders.filter(function(f){ return f.id !== id; });
        if(selectedFolderId === id) selectedFolderId = null;
        if(selectedId && !entryById(selectedId)){
          selectedId = firstUnlockedEntryId();
        }
        if(currentFolderId === id){
          currentFolderId = selectedId ? entryById(selectedId).folderId
            : (folders.length ? folders[0].id : null); // 目录删光了也不自动新建未分类，等真需要时再建
        }
        renderAll(true);
        toast("目录已移入回收站");
      });
  }
  /* ---------- right-click context menu: rename / delete only ---------- */
  var ctxTarget = null;   // { kind: "folder" | "file", id: string }
  function openCtxMenu(kind, id, x, y){
    ctxTarget = { kind: kind, id: id };
    var toggleBtn = $("ctxToggleLock");
    var chgBtn = $("ctxChangePass");
    var renameBtn = $("ctxRename");
    var delBtn = $("ctxDelete");
    var lockedFolder = (kind === "folder") && isFolderLocked(folderById(id));
    if(toggleBtn){
      if(kind === "folder"){
        var f = folderById(id);
        toggleBtn.style.display = "block";
        toggleBtn.textContent = lockedFolder ? "解锁隐私目录 🔓" : ((f && f.locked) ? "取消隐私保护" : "设为隐私目录 🔒");
      } else {
        toggleBtn.style.display = "none";
      }
    }
    if(chgBtn){
      chgBtn.style.display = (kind === "folder" && lockHash) ? "block" : "none";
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

  /* ---------- directory tree (left): folders with their files ---------- */
  function renderTree(){
    var html = '<div class="app-name">文件管理器</div>';
    var shown = 0;

    folders.forEach(function(f){
      var locked = isFolderLocked(f);
      var files = filesIn(f.id);
      var folderHit = !locked && query && f.name.toLowerCase().indexOf(query) !== -1;
      var visible = locked ? [] : (folderHit ? files : files.filter(matches));
      if(query && !folderHit && !visible.length) return;
      shown++;
      var open = locked ? false : (query ? true : isOpen(f.id));
      var renamingFolder = renaming && renaming.kind === "folder" && renaming.id === f.id;
      var folderNameHtml = renamingFolder
        ? '<input class="rename-input" type="text" value="' + esc(f.name) + '" aria-label="重命名目录">'
        : '<span class="name">' + highlight(f.name) + "</span>";
      var lockBadgeHtml = f.locked
        ? '<span class="lock-badge" title="' + (locked ? "已锁定，点击输入密码解锁" : "隐私目录已解锁") + '">' + (locked ? I.lock : I.unlock) + "</span>"
        : "";
      html += '<div class="folder-row' + (open ? " open" : "") + (currentFolderId === f.id ? " current" : "") +
        (selectedFolderId === f.id ? " selected" : "") + (f.locked ? " locked" : "") +
        '" draggable="true" role="button" tabindex="0" data-folder="' + f.id + '" aria-expanded="' + open + '" aria-label="目录 ' + esc(f.name) + '" title="点击展开，拖动可调整目录顺序">' +
        '<span class="chev">' + I.chev + "</span>" + I.folder +
        folderNameHtml + lockBadgeHtml +
        '<span class="count">' + (locked ? "已锁定" : files.length) + "</span></div>";

      if(open){
        html += '<div class="file-list">';
        if(!visible.length){
          html += '<div class="folder-empty">' + (query ? "没有匹配的文件" : "暂无文件") + "</div>";
        }
        visible.forEach(function(e){
          var renamingFile = renaming && renaming.kind === "file" && renaming.id === e.id;
          var fileNameHtml = renamingFile
            ? '<input class="rename-input" type="text" value="' + esc(e.title) + '" aria-label="重命名文件">'
            : '<span class="name">' + highlight(e.title) + "</span>";
          html += '<div class="file-row' + (e.id === selectedId ? " active" : "") +
            '" draggable="true" role="button" tabindex="0" data-entry="' + e.id +
            '" title="点击查看，拖动可排序或拖到其它目录" aria-label="' + esc(e.title) + '">' +
            '<span class="type-ic">' + I.file + "</span>" +
            fileNameHtml +
            "</div>";
        });
        html += "</div>";
      }
    });

    if(query && !shown){
      html += '<div class="empty"><strong>没有找到</strong>换个关键词试试。</div>';
    }
    html += '<div class="trash-entry' + (viewingTrash ? " active" : "") + '" id="btnTrashView" role="button" tabindex="0" title="查看已删除的目录和文件">' +
      I.trash + '<span>回收站</span><span class="count">' + trashCount() + '</span></div>';
    $("folderPanel").innerHTML = html;

    var trashBtn = $("btnTrashView");
    if(trashBtn){
      trashBtn.addEventListener("click", function(){
        if(renaming) cancelRename();
        closeCtxMenu();
        viewingTrash = true;
        selectedFolderId = null;
        isEditing = false;
        renderTree();
        renderEditor();
      });
      trashBtn.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); trashBtn.click(); }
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
            expanded[key] = true;
            renderTree();
            toast("隐私目录已解锁");
          });
          return;
        }
        currentFolderId = key;
        selectedFolderId = key;   // left-click only selects / expands the directory
        expanded[key] = !isOpen(key);
        viewingTrash = false;
        renderTree();
      });
      row.addEventListener("contextmenu", function(ev){
        ev.preventDefault();
        // “未分类”也能右键改名/删除，不再拦
        if(renaming) cancelRename();
        currentFolderId = key;
        selectedFolderId = key;
        renderTree();
        openCtxMenu("folder", key, ev.clientX, ev.clientY);
      });
      row.addEventListener("keydown", function(ev){
        if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); row.click(); }
      });
      /* 拖目录：只调整目录之间的上下顺序，不把它变成子目录；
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
          if(dragFolderId === key) return; // 拖到自己身上不处理
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "move";
          var rect = row.getBoundingClientRect();
          var after = (ev.clientY - rect.top) > rect.height / 2;
          row.classList.toggle("drop-after", after);
          row.classList.toggle("drop-before", !after);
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
        row.classList.remove("drop-target","drop-before","drop-after");
        if(dragFolderId){
          // 目录排序：把拖的目录移到目标目录前面/后面，顺序保存，重启还在
          if(dragFolderId !== key){
            var from = folders.findIndex(function(f){ return f.id === dragFolderId; });
            var moved = folders.splice(from, 1)[0];
            var to = folders.findIndex(function(f){ return f.id === key; });
            folders.splice(after ? to + 1 : to, 0, moved);
            toast("目录顺序已调整");
            renderAll(true);
          }
          dragFolderId = null;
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
            toast("已移入隐私目录「" + folderName(key) + "」（当前已锁定）");
          } else {
            expanded[key] = true;
            currentFolderId = key;
            toast("已移到「" + folderName(key) + "」");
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
        if(dragFolderId) return; // 拖的是目录：文件行不接，只在目录行上排顺序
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
        if(dragFolderId) return; // 拖的是目录：文件行不接
        if(!dragId || dragId === id){ dragId = null; return; }
        var from = entries.findIndex(function(e){ return e.id === dragId; });
        var moved = entries.splice(from, 1)[0];
        var target = entryById(id);
        if(target) moved.folderId = target.folderId;
        var to = entries.findIndex(function(e){ return e.id === id; });
        entries.splice(after ? to + 1 : to, 0, moved);
        dragId = null;
        renderAll(true);
        toast("顺序已调整");
      });
    });

    /* right-click menu actions: rename (inline) / delete (confirm first) */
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
    $("backupPwdInput").placeholder = placeholder || "输入口令";
    $("backupPwdOverlay").classList.add("open");
    setTimeout(function(){ $("backupPwdInput").focus(); }, 30);
  }
  if($("backupPwdCancel")) $("backupPwdCancel").addEventListener("click", closeBackupPwdModal);
  if($("backupPwdOverlay")){
    $("backupPwdOverlay").addEventListener("click", function(ev){ if(ev.target === this) closeBackupPwdModal(); });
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
        "导出备份",
        "建议设置一个备份口令（AES-256 加密，换电脑导入时输入此口令即可恢复）；留空则导出明文 JSON。",
        "备份口令（可留空）",
        function(pwd){
          window.fileManager.exportBackup({ folders: folders, entries: entries, lockHash: lockHash, trash: trash }, pwd).then(function(r){
            if(r && r.error) toast("导出失败");
            else if(r && r.saved) toast(pwd ? "备份已用口令加密导出，换电脑凭口令即可导入" : "备份已导出（明文 JSON）");
            else toast("已取消导出");
          }).catch(function(){ toast("导出失败"); });
        }
      );
    } else {
      var blob = new Blob([JSON.stringify({ folders:folders, entries:entries }, null, 2)], { type:"application/json;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "文件管理器备份.json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
      toast("备份已导出，下次用「导入」恢复");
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
      '<div class="ed-head">' +
        '<div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px">' + I.trash + '<span>回收站（' + total + '）</span></div>' +
        '<div class="ed-top-actions">' +
          (total ? '<button class="btn small danger-solid" type="button" id="btnEmptyTrash">清空回收站</button>' : '') +
        '</div>' +
      '</div>';
    if(!total){
      panel.innerHTML = head + '<div class="editor-empty"><strong>回收站是空的</strong>误删的目录或文件会先放在这里，随时可以恢复。</div>';
      return;
    }
    var itemsHtml = '<div class="trash-list">';
    trash.folders.forEach(function(tf){
      var hidden = tf.locked && !privacyUnlocked;
      var cnt = trash.entries.filter(function(x){ return x.folderId === tf.id; }).length;
      itemsHtml += '<div class="trash-item">' +
        '<div class="trash-meta">' +
          '<div class="trash-title">' + (hidden ? '🔒 隐私目录（解锁后可恢复）' : '📁 目录：' + esc(tf.name)) + '</div>' +
          '<div class="trash-sub">' + (cnt ? ('包含 ' + cnt + ' 条文件 · ') : '') + '删除于 ' + esc(tf.deletedAt || '未知') + '</div>' +
        '</div>' +
        '<div class="trash-actions">' +
          '<button class="btn small primary" type="button" data-restore-folder="' + esc(tf.id) + '">恢复</button>' +
          '<button class="btn small" type="button" data-purge-folder="' + esc(tf.id) + '">彻底删除</button>' +
        '</div></div>';
    });
    var orphanEntries = trash.entries.filter(function(te){
      return !trash.folders.some(function(tf){ return tf.id === te.folderId; });
    });
    orphanEntries.forEach(function(te){
      var hidden = te.wasLocked && !privacyUnlocked;
      itemsHtml += '<div class="trash-item">' +
        '<div class="trash-meta">' +
          '<div class="trash-title">' + (hidden ? '🔒 隐私文件（解锁后可恢复）' : esc(te.title)) + '</div>' +
          '<div class="trash-sub">原目录：' + (hidden ? '隐私目录' : esc(te.originFolderName || '未分类')) + ' · 删除于 ' + esc(te.deletedAt || '未知') + '</div>' +
        '</div>' +
        '<div class="trash-actions">' +
          '<button class="btn small primary" type="button" data-restore-entry="' + esc(te.id) + '">恢复</button>' +
          '<button class="btn small" type="button" data-purge-entry="' + esc(te.id) + '">彻底删除</button>' +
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

  function renderEditor(){
    var panel = $("editorPanel");
    if(viewingTrash){ renderTrashView(panel); return; }
    var e = entryById(selectedId);
    if(!e){
      panel.innerHTML = '<div class="editor-empty"><strong>点左侧目录里的文件</strong>整个文件的内容在这里看，点左上角「编辑」才能修改。</div>';
      return;
    }
    var head =
      '<div class="ed-head">' +
        '<div class="ed-top-actions">' +
          (isEditing
            ? '<button class="btn small" type="button" data-cancel>取消</button>' +
              '<button class="btn small primary" type="button" data-save>保存</button>'
            : '<button class="btn small primary" type="button" id="btnEdit">' + I.edit + "<span>编辑</span></button>") +
          '<button class="btn small" type="button" id="btnExport">' + I.download + "<span>导出 txt</span></button>" +
        "</div></div>";

    var barHtml = findBarHtml(); // 搜索条常驻显示，不用 Ctrl+F 才弹出来
    // 编辑/导出按钮行固定在右栏顶部（在滚动区外面），内容区固定高度、在里面滚动
    if(!isEditing){
      panel.innerHTML = barHtml + head + '<div class="editor-scroll">' +
        '<div class="field">' +
          '<pre id="contentBox" class="content-box mono' + (e.content ? "" : " empty-value") + '" aria-label="内容">' +
          (e.content ? contentHtmlWithFind(e.content) : "这个文件还没有内容，点左上角「编辑」添加。") + "</pre></div></div>";
    } else {
      // 正文常含包名、域名和配置项，关闭拼写检查以免标出红色波浪线。
      panel.innerHTML = barHtml + head + '<div class="editor-scroll">' +
        '<div class="field">' +
          '<textarea id="fContent" class="mono" spellcheck="false" aria-label="内容" placeholder="整个文件的内容写在这里，原来 txt 里是什么样就粘什么样">' + esc(e.content) + "</textarea></div></div>";
    }

    $("btnExport").addEventListener("click", function(){
      var d = collectDraft(e);
      var name = (d.title || "文件").replace(/[\\/:*?"<>|]/g, "_") + ".txt";
      if(window.fileManager){
        window.fileManager.exportTxt(name, d.content).then(function(r){
          if(r && r.error) toast("加密不可用，导出已取消");
          else toast(r && r.saved ? "已加密导出 txt（记事本打开是密文，用文件管理器导入才能看）" : "已取消导出");
        }).catch(function(){ toast("导出失败"); });
      } else {
        var blob = new Blob([d.content], { type:"text/plain;charset=utf-8" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
        toast("已导出 txt");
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
        e.content = d.content; e.updated = "刚刚";
        currentFolderId = e.folderId;
        expanded[e.folderId] = true;
        isEditing = false;
        renderAll(true);
        toast("已保存「" + e.title + "」");
      });
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-cancel]"), function(btn){
      btn.addEventListener("click", function(){
        isEditing = false;
        renderEditor();
        toast("已取消，未保存的修改已丢弃");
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
    else if(!find.matches.length) c.textContent = "没有匹配";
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
      '<input id="findInput" type="text" placeholder="在当前文件内搜索" aria-label="在当前文件内搜索" value="' + esc(find.term) + '" autocomplete="off">' +
      '<span class="find-count" id="findCount"></span>' +
      '<button class="mini-btn" type="button" id="findPrev" title="上一个 (Shift+回车)" aria-label="上一个">↑</button>' +
      '<button class="mini-btn" type="button" id="findNext" title="下一个 (回车)" aria-label="下一个">↓</button>' +
      '<button class="mini-btn" type="button" id="findClose" title="清除搜索 (Esc)" aria-label="清除搜索">✕</button>' +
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
    if(!folderById(currentFolderId)){
      // 目录都删光了：新建文件时才自动新建一个“未分类”兜底，平时不自动冒出来
      folders.push({ id:"f-uncat", name:"未分类", system:true });
      currentFolderId = "f-uncat";
    }
    var entry = {
      id: uid("e"), folderId: currentFolderId,
      title:"新文件", content:"", updated:"刚刚"
    };
    entries.unshift(entry);
    expanded[currentFolderId] = true;
    viewingTrash = false;
    isEditing = true;
    selectedId = entry.id;
    renderAll(true);
    var content = $("fContent");
    if(content) content.focus();
  });

  /* ---------- folder modal ---------- */
  var editingFolderId = null;
  function openFolderModal(id){
    editingFolderId = id;
    $("folderModalTitle").textContent = id ? "重命名目录" : "新建目录";
    $("folderModalDesc").textContent = id ? "改个名字，里面的文件不受影响。" : "目录会出现在左侧，可以把文件拖进去。";
    $("folderNameInput").value = id ? folderName(id) : "";
    $("folderOverlay").classList.add("open");
    setTimeout(function(){ $("folderNameInput").focus(); $("folderNameInput").select(); }, 30);
  }
  function closeFolderModal(){ $("folderOverlay").classList.remove("open"); }
  $("btnNewFolder").addEventListener("click", function(){ openFolderModal(null); });
  $("folderCancel").addEventListener("click", closeFolderModal);
  $("folderOverlay").addEventListener("click", function(ev){ if(ev.target === this) closeFolderModal(); });
  $("folderNameInput").addEventListener("keydown", function(ev){ if(ev.key === "Enter") $("folderSave").click(); });
  $("folderSave").addEventListener("click", function(){
    var name = $("folderNameInput").value.trim();
    if(!name){ toast("目录名称不能为空"); $("folderNameInput").focus(); return; }
    if(editingFolderId){
      var f = folderById(editingFolderId);
      if(f) f.name = name;
      toast("目录已改名为「" + name + "」");
    } else {
      var nf = { id: uid("f-"), name: name, system:false };
      folders.push(nf);
      currentFolderId = nf.id;
      expanded[nf.id] = true;
      toast("已新建目录「" + name + "」");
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
    if(okBtn){ okBtn.textContent = "删除"; okBtn.classList.remove("primary"); okBtn.classList.add("danger-solid"); }
    confirmAction = action;
    $("confirmOverlay").classList.add("open");
  }
  function closeConfirm(){ $("confirmOverlay").classList.remove("open"); confirmAction = null; }
  $("confirmCancel").addEventListener("click", closeConfirm);
  $("confirmOverlay").addEventListener("click", function(ev){ if(ev.target === this) closeConfirm(); });
  $("confirmOk").addEventListener("click", function(){
    var action = confirmAction;
    closeConfirm();
    if(action) action();
  });
  document.addEventListener("keydown", function(ev){
    if((ev.ctrlKey || ev.metaKey) && (ev.key === "f" || ev.key === "F")){
      if($("folderOverlay").classList.contains("open") || $("confirmOverlay").classList.contains("open") || ($("lockOverlay") && $("lockOverlay").classList.contains("open")) || ($("closeOverlay") && $("closeOverlay").classList.contains("open")) || ($("backupPwdOverlay") && $("backupPwdOverlay").classList.contains("open"))){
        closeFolderModal(); closeConfirm(); closeLockModal(); if($("closeOverlay")) $("closeOverlay").classList.remove("open"); closeBackupPwdModal(); return;
      }
      ev.preventDefault();
      openFind();
      return;
    }
    if(ev.key === "Escape"){
      // 有搜索词时 Esc 先清空搜索；没搜索词时 Esc 照常关菜单/弹窗
      if(find.term){ closeFind(); return; }
      closeCtxMenu();
      closeFolderModal(); closeConfirm();
    }
  });
  /* right-click menu: close when clicking elsewhere / losing focus */
  document.addEventListener("click", function(ev){
    if(ctxTarget && !ev.target.closest("#ctxMenu")) closeCtxMenu();
  });
  window.addEventListener("blur", closeCtxMenu);

  var persistTimer = null;
  function persist(){
    if(!dataReady || !window.fileManager) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(function(){
      window.fileManager.saveData({ folders: folders, entries: entries, lockHash: lockHash, trash: trash }).then(function(r){
        if(r && r.ok === false) toast("加密不可用，本次修改未保存到磁盘");
      }).catch(function(){});
    }, 150);
  }
  function renderAll(forceEditor){ updateLockBtn(); renderTree(); if(forceEditor || !isEditing) renderEditor(); persist(); }

  /* ---------- privacy lock modal & context actions ---------- */
  if($("btnCheckUpdate") && window.fileManager && window.fileManager.getVersion){
    window.fileManager.getVersion().then(function(v){
      if(v) $("btnCheckUpdate").textContent = "v" + v;
    }).catch(function(){});
  }
  if($("btnCheckUpdate")){
    $("btnCheckUpdate").addEventListener("click", function(){
      if(!window.fileManager || !window.fileManager.checkUpdate){
        toast("当前预览模式不支持自动更新");
        return;
      }
      var btn = $("btnCheckUpdate");
      var oldText = btn.textContent;
      btn.textContent = "检查中…";
      btn.disabled = true;
      window.fileManager.checkUpdate().then(function(info){
        btn.textContent = oldText;
        btn.disabled = false;
        if(!info || !info.hasUpdate){
          toast("当前已是最新版本（v" + ((info && info.currentVersion) || "1.0.0") + "）");
          return;
        }
        var desc = "发现新版本 v" + info.latestVersion + "（当前 v" + info.currentVersion + "）。" +
          (info.notes ? ("\n\n" + info.notes.slice(0, 200)) : "") + "\n\n点击确定将自动下载并重启更新。";
        openConfirm("发现新版本 v" + info.latestVersion, desc, function(){
          toast("正在下载更新包，请稍候…");
          window.fileManager.installUpdate(info.downloadUrl).catch(function(err){
            toast("更新失败：" + (err && err.message ? err.message : err));
          });
        });
        var okBtn = $("confirmOk");
        if(okBtn){ okBtn.textContent = "立即更新"; okBtn.classList.remove("danger-solid"); okBtn.classList.add("primary"); }
      }).catch(function(err){
        btn.textContent = oldText;
        btn.disabled = false;
        toast("检查更新失败：" + (err && err.message ? err.message : err));
      });
    });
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
  if($("closeOverlay")) $("closeOverlay").addEventListener("click", function(ev){ if(ev.target === this) $("closeOverlay").classList.remove("open"); });
  if($("closeToTray")) $("closeToTray").addEventListener("click", function(){ handleCloseChoice("tray"); });
  if($("closeQuit")) $("closeQuit").addEventListener("click", function(){ handleCloseChoice("quit"); });

  if($("btnLockNow")){
    $("btnLockNow").addEventListener("click", function(){ lockPrivacy(true); });
  }
  if($("lockCancel")){
    $("lockCancel").addEventListener("click", closeLockModal);
  }
  if($("lockOverlay")){
    $("lockOverlay").addEventListener("click", function(ev){ if(ev.target === this) closeLockModal(); });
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
        if(!pwd){ $("lockError").textContent = "请输入隐私密码"; return; }
        verifyPassword(pwd, lockHash).then(function(ok){
          if(!ok){ $("lockError").textContent = "密码不正确"; $("lockPassInput").select(); return; }
          var cb = lockModalCb;
          closeLockModal();
          if(cb) cb();
        });
        return;
      }
      if(pwd.length < 4){ $("lockError").textContent = "隐私密码至少 4 位"; return; }
      if(pwd !== confirmPwd){ $("lockError").textContent = "两次输入的密码不一致"; return; }
      var checkOld = lockModalMode === "change"
        ? verifyPassword(oldPwd, lockHash)
        : Promise.resolve(true);
      checkOld.then(function(ok){
        if(!ok){ $("lockError").textContent = "当前密码不正确"; $("lockOldInput").select(); return; }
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
          toast("已取消「" + f.name + "」的隐私保护");
        });
      } else {
        var applyLock = function(){
          f.locked = true;
          expanded[f.id] = false;
          if(selectedId){
            var cur = entryById(selectedId);
            if(cur && cur.folderId === f.id){
              isEditing = false;
              selectedId = firstUnlockedEntryId();
            }
          }
          updateLockBtn();
          renderAll(true);
          toast("已将「" + f.name + "」设为隐私目录 🔒");
        };
        if(!lockHash){
          openLockModal("setup", "设置隐私密码", "首次启用隐私目录需设置一个隐私密码，后续所有带 🔒 目录共用此密码。", function(){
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
  if($("ctxChangePass")){
    $("ctxChangePass").addEventListener("click", function(){
      closeCtxMenu();
      openLockModal("change", "修改隐私密码", "请输入当前隐私密码并设置新密码。", function(){
        toast("隐私密码已更新");
      });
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
      if(prefs && typeof prefs.sideWidth === "number") applySideWidth(prefs.sideWidth, false);
      if(prefs && (prefs.closeAction === "tray" || prefs.closeAction === "quit")) closeActionPref = prefs.closeAction;
    }).catch(function(){});
    if(window.fileManager.getCryptoStatus){
      window.fileManager.getCryptoStatus().catch(function(){});
    }
    window.fileManager.getData().then(function(data){
      if(data && data.error){
        // 数据无法解密（如换了 Windows 账号）：不覆盖原文件，只提示，界面保持空状态
        dataReady = false;
        toast(data.error === "encryption-unavailable" ? "加密不可用，数据未加载" : "数据无法解密（可能换了 Windows 账号），数据文件未被改动");
        renderTree();
        $("editorPanel").innerHTML = '<div class="editor-empty"><strong>数据无法解密</strong>可能换了 Windows 账号或密钥文件丢失，数据文件未被改动。</div>';
        return;
      }
      folders = (data && Array.isArray(data.folders)) ? data.folders : [];
      entries = (data && Array.isArray(data.entries)) ? data.entries : [];
      lockHash = (data && typeof data.lockHash === "string") ? data.lockHash : null;
      trash = (data && data.trash && typeof data.trash === "object")
        ? {
            folders: Array.isArray(data.trash.folders) ? data.trash.folders : [],
            entries: Array.isArray(data.trash.entries) ? data.trash.entries : [],
          }
        : { folders: [], entries: [] };
      privacyUnlocked = false;
      // keep generated ids unique across restarts
      entries.concat(folders).forEach(function(x){
        var m = /^(?:e|f-|f)(\d+)$/.exec(String(x.id || ""));
        if(m) seq = Math.max(seq, parseInt(m[1], 10));
      });
      if(!folderById(currentFolderId) && folders.length) currentFolderId = folders[0].id;
      selectedId = firstUnlockedEntryId();
      dataReady = true;
      renderAll();
      if(window.fileManager && window.fileManager.onWindowHidden){
        window.fileManager.onWindowHidden(function(){ lockPrivacy(false); });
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
