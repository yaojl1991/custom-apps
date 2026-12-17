// tauri-bridge.js
// Tauri 环境下的 window.mailAPI 桥接层：
// 让 renderer.js 无需修改业务代码即可在 Tauri WebView2 中调用 Rust 后端与接收事件。
(function () {
  'use strict';
  if (window.mailAPI || !window.__TAURI_INTERNALS__) return;

  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args || {});
  const listen = (eventName, cb) => {
    if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
      return window.__TAURI__.event.listen(eventName, (ev) => cb(ev.payload));
    }
    return Promise.resolve(() => {});
  };

  window.mailAPI = {
    // 账号
    listAccounts: () => invoke('accounts_list'),
    listPresets: () => invoke('accounts_presets'),
    addAccount: (data) => invoke('accounts_add', { data }),
    removeAccount: (id) => invoke('accounts_remove', { id }),
    updateAccount: (id, patch) => invoke('accounts_update', { id, patch }),
    reorderAccounts: (ids) => invoke('accounts_reorder', { ids }),
    getPrefs: () => invoke('prefs_get'),
    setPrefs: (patch) => invoke('prefs_set', { patch }),
    // OAuth2
    startGoogleOAuth: (data) => invoke('oauth_google_start', { data }),
    startAccount: (id) => invoke('accounts_start', { id }),
    stopAccount: (id) => invoke('accounts_stop', { id }),
    startAll: () => invoke('accounts_start_all'),
    stopAll: () => invoke('accounts_stop_all'),
    onAccountStatus: (cb) => listen('account-status', cb),
    // 代理状态
    getProxyStatus: () => invoke('proxy_status'),
    onProxyStatus: (cb) => listen('proxy-status', cb),
    // 邮件
    listMail: (accountId, folder) => invoke('mail_list', { accountId, folder }),
    unifiedInbox: () => invoke('mail_unified_inbox'),
    unifiedSent: (refresh = false) => invoke('mail_unified_sent', { refresh }),
    getMail: (accountId, uid, folder) => invoke('mail_get', { accountId, uid, folder }),
    markMail: (accountId, uid, seen, folder) => invoke('mail_mark', { accountId, uid, seen, folder }),
    flagMail: (accountId, uid, flagged, folder) => invoke('mail_flag', { accountId, uid, flagged, folder }),
    deleteMail: (accountId, uid, folder) => invoke('mail_delete', { accountId, uid, folder }),
    searchMail: (accountId, keyword, folder) => invoke('mail_search', { accountId, keyword, folder }),
    listFolders: (accountId) => invoke('mail_folders', { accountId }),
    sendMail: (accountId, mail) => invoke('mail_send', { accountId, mail }),
    saveAttachment: (filename, base64) => invoke('mail_save_attachment', { filename, base64 }),
    pickAttachments: () => invoke('mail_pick_attachments'),
    openExternal: (url) => invoke('mail_open_external', { url }),
    onMailUpdated: (cb) => listen('mail-updated', cb),
    onNewMailNotify: (cb) => listen('new-mail-notify', cb),
    onNotificationClick: (cb) => listen('notification-click', cb),
    // 草稿
    listDrafts: () => invoke('drafts_list'),
    saveDraft: (draft) => invoke('drafts_save', { draft }),
    deleteDraft: (id) => invoke('drafts_delete', { id }),
    // 数据目录 & 开机启动 & 自动更新
    openDataDir: () => invoke('open_data_dir'),
    showWindow: () => invoke('win_show'),
    getAutoStart: () => invoke('autostart_get'),
    setAutoStart: (enable) => invoke('autostart_set', { enable }),
    getVersion: () => invoke('app_version'),
    checkUpdate: () => invoke('update_check'),
    installUpdate: (downloadUrl) => invoke('update_install', { downloadUrl }),
    onCloseRequested: (cb) => {
      if (window.__TAURI__ && window.__TAURI__.event) {
        return window.__TAURI__.event.listen('close-requested', () => cb());
      }
      return () => {};
    },
    hideToTray: () => invoke('window_hide_to_tray'),
    quitApp: () => invoke('app_quit'),
  };

  document.addEventListener('DOMContentLoaded', () => {
    const drag = document.getElementById('winTitlebar') || document.getElementById('winDragArea');
    if (drag) {
      drag.addEventListener('mousedown', (e) => {
        if (e.target && e.target.closest && e.target.closest('button,input,select,textarea,a,.search,.lang-menu')) return;
        if (e.button === 0 && e.detail === 1) invoke('win_start_dragging').catch(() => {});
      });
      drag.addEventListener('dblclick', (e) => {
        if (e.target && e.target.closest && e.target.closest('button,input,select,textarea,a,.search,.lang-menu')) return;
        invoke('win_toggle_maximize').catch(() => {});
      });
    }
    const minBtn = document.getElementById('winMin');
    const maxBtn = document.getElementById('winMax');
    const closeBtn = document.getElementById('winClose');
    if (minBtn) minBtn.addEventListener('click', () => invoke('win_minimize').catch(() => {}));
    if (maxBtn) maxBtn.addEventListener('click', () => invoke('win_toggle_maximize').catch(() => {}));
    if (closeBtn) closeBtn.addEventListener('click', () => invoke('win_close').catch(() => {}));

    const btn = document.getElementById('btnOpenDataDir');
    if (btn && window.mailAPI && window.mailAPI.openDataDir) {
      btn.addEventListener('click', () => {
        window.mailAPI.openDataDir().catch(() => {});
      });
    }
    const t = (k, p) => (window.I18N && window.I18N.t ? window.I18N.t(k, p) : k);
    let bridgeToastTimer = null;
    const showBridgeToast = (msg) => {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(bridgeToastTimer);
      bridgeToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    };
    const updOverlay = document.getElementById('updateOverlay');
    const updTitle = document.getElementById('updateTitle');
    const updSub = document.getElementById('updateSub');
    const updBody = document.getElementById('updateBody');
    const updActions = document.getElementById('updateActions');
    const updClose = document.getElementById('updateClose');
    const closeUpdModal = () => { if (updOverlay) updOverlay.classList.remove('open'); };
    if (updClose) updClose.addEventListener('click', closeUpdModal);
    if (updOverlay) {
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && updOverlay.classList.contains('open')) closeUpdModal();
      });
    }
    const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const formatReleaseNotesHtml = (raw) => {
      const text = String(raw || '').trim();
      if (!text) return '<p style="margin:0">' + escHtml(t('noReleaseNotes')) + '</p>';
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#{1,4}\s/.test(l));
      const items = (lines.length ? lines : [text]).map((l) => {
        const clean = l.replace(/^[-*•]\s+/, '');
        const withFmt = escHtml(clean)
          .replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        return '<li>' + withFmt + '</li>';
      });
      return '<ul class="update-notes-list">' + items.join('') + '</ul>';
    };
    const openUpdModal = ({ title, subHtml, sub, bodyHtml, body, buttons }) => {
      if (!updOverlay) return;
      updTitle.textContent = title || t('updateCheckTitle');
      if (subHtml != null) updSub.innerHTML = subHtml;
      else updSub.textContent = sub || '';
      if (bodyHtml != null) updBody.innerHTML = bodyHtml;
      else updBody.textContent = body || '';
      updActions.innerHTML = '';
      (buttons || []).forEach((b) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = b.className || (b.primary ? 'btn primary' : 'btn');
        el.textContent = b.text;
        if (b.title) el.title = b.title;
        if (b.ariaLabel) el.setAttribute('aria-label', b.ariaLabel);
        el.addEventListener('click', () => b.onClick && b.onClick(el));
        updActions.appendChild(el);
      });
      updOverlay.classList.add('open');
    };

    const setProgressUI = (active, p) => {
      const wrap = document.getElementById('updProgressWrap');
      if (wrap) wrap.style.display = active ? 'flex' : 'none';
      if (updActions) updActions.style.display = active ? 'none' : 'flex';
      if (!active) return;
      const prog = p || {};
      const mb = (n) => ((Number(n) || 0) / (1024 * 1024)).toFixed(1) + ' MB';
      const labelEl = document.getElementById('updProgressLabel');
      const numsEl = document.getElementById('updProgressNums');
      const barEl = document.getElementById('updProgressBar');
      if (labelEl) labelEl.textContent = prog.stage === 'installing' ? (t('installingBtn') || '正在准备安装…') : t('downloadingBtn');
      if (numsEl) numsEl.textContent = prog.total > 0 ? mb(prog.downloaded) + ' / ' + mb(prog.total) + ' · ' + (prog.percent || 0) + '%' : mb(prog.downloaded);
      if (barEl) barEl.style.width = (prog.total > 0 ? (prog.percent || 0) : 15) + '%';
    };

    if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
      window.__TAURI__.event.listen('update:progress', (ev) => {
        if (updOverlay && updOverlay.classList.contains('open')) setProgressUI(true, ev.payload);
      }).catch(() => {});
    }

    const showAvailableUpdateModal = (info) => {
      const curVer = (info && info.currentVersion) || '0.0.1';
      const dateStr = info.publishedAt ? '<span class="update-sub-date">' + escHtml(info.publishedAt) + '</span>' : '';
      const subHtml = 'v' + escHtml(curVer) + ' → <span class="update-sub-new">v' + escHtml(info.latestVersion) + '</span>' + dateStr;
      const notesHtml =
        '<div class="update-notes-card">' +
          '<div class="update-notes-head"><span>' + escHtml(t('releaseNotesTitle', { version: info.latestVersion })) + '</span></div>' +
          '<div class="update-notes-scroll">' + formatReleaseNotesHtml(info.notes) + '</div>' +
        '</div>' +
        '<div class="update-progress-wrap" id="updProgressWrap" style="display:none">' +
          '<div class="update-progress-row">' +
            '<span class="update-progress-status"><span class="update-spin" aria-hidden="true"></span><span id="updProgressLabel">' + escHtml(t('downloadingBtn')) + '</span></span>' +
            '<span class="update-progress-nums" id="updProgressNums">0.0 MB</span>' +
          '</div>' +
          '<div class="update-progress-track"><div class="update-progress-bar" id="updProgressBar"></div></div>' +
        '</div>';
      const buttons = [
        {
          text: t('updateNowBtn'),
          className: 'btn update-primary',
          onClick: async (el) => {
            el.textContent = t('downloadingBtn');
            el.disabled = true;
            setProgressUI(true, { downloaded: 0, total: 0, percent: 0, stage: 'downloading' });
            try {
              await window.mailAPI.installUpdate(info.downloadUrl);
            } catch (e) {
              setProgressUI(false);
              el.textContent = t('updateNowBtn');
              el.disabled = false;
              const scroll = updBody.querySelector('.update-notes-scroll');
              if (scroll) scroll.textContent = t('updateFailedBody', { error: e && e.message ? e.message : e });
              else updBody.textContent = t('updateFailedBody', { error: e && e.message ? e.message : e });
            }
          },
        },
        {
          text: t('skipVersionBtn'),
          className: 'btn update-skip',
          onClick: () => {
            if (window.mailAPI && window.mailAPI.setPrefs) {
              window.mailAPI.setPrefs({ skippedUpdateVersion: info.latestVersion }).catch(() => {});
            }
            closeUpdModal();
          },
        },
      ];
      openUpdModal({
        title: t('newVersionTitle'),
        subHtml,
        bodyHtml: notesHtml,
        buttons,
      });
    };

    const updBtn = document.getElementById('btnCheckUpdate');
    if (updBtn && window.mailAPI && window.mailAPI.checkUpdate) {
      if (window.mailAPI.getVersion) {
        window.mailAPI.getVersion().then((v) => { if (v) updBtn.textContent = 'v' + v; }).catch(() => {});
      }
      const runCheck = async () => {
        const oldText = updBtn.textContent;
        updBtn.textContent = t('checking');
        updBtn.disabled = true;
        try {
          const info = await window.mailAPI.checkUpdate();
          updBtn.textContent = oldText;
          updBtn.disabled = false;
          const curVer = (info && info.currentVersion) || '0.0.1';
          if (!info || !info.hasUpdate) {
            showBridgeToast(t('alreadyLatestToast', { version: curVer }));
            return;
          }
          showAvailableUpdateModal(info);
        } catch (err) {
          updBtn.textContent = oldText;
          updBtn.disabled = false;
          openUpdModal({
            title: t('checkUpdateFailedTitle'),
            sub: t('checkUpdateFailedSub'),
            body: String(err && err.message ? err.message : err),
            buttons: [
              { text: t('close'), primary: false, onClick: closeUpdModal },
              { text: t('retryBtn'), primary: true, onClick: () => { closeUpdModal(); runCheck(); } },
            ],
          });
        }
      };
      updBtn.addEventListener('click', runCheck);
      // 启动后静默检查一次新版本（若用户未跳过该版本则弹窗提醒）
      setTimeout(async () => {
        try {
          const [prefs, info] = await Promise.all([
            window.mailAPI.getPrefs ? window.mailAPI.getPrefs().catch(() => ({})) : Promise.resolve({}),
            window.mailAPI.checkUpdate(),
          ]);
          if (info && info.hasUpdate && (!prefs || prefs.skippedUpdateVersion !== info.latestVersion)) {
            showAvailableUpdateModal(info);
          }
        } catch (_) {}
      }, 2500);
    }
    const openPreviewUpdate = () => {
      showAvailableUpdateModal({
        currentVersion: '0.0.1',
        latestVersion: '0.0.2',
        publishedAt: '2026-12-13',
        htmlUrl: 'https://github.com/yaojl1991/lite-apps/releases',
        downloadUrl: '',
        notes: '- 更名为 **PostBox（轻邮）**，支持中英文一键切换\n- 新增「开机自动启动（静默缩到托盘）」选项\n- 优化 Windows 系统通知图标与名称显示\n- 升级新版更新提示弹窗，支持跳过此版本与直达发布页',
      });
    };
    listen('preview-update', openPreviewUpdate);
    invoke('consume_preview_update').then((yes) => { if (yes) openPreviewUpdate(); }).catch(() => {});
  });
})();
