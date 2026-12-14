/* TCPD-V7.57 */
'use strict';

// 手動公告、未讀狀態與歷史公告
const createAnnouncements = app => {
  const { shared } = app;
  const { $ } = app.core;
  const { fullAdmin } = app.permissions;
  const { notify } = app.navigation;

  // V7.22 手動公告：沿用各瀏覽器既有的已讀紀錄，與人事公告分開。
  const ANN_ACK_PREFIX = 'tcpd-announcement-v77:' + app.config.AUTH_URL + ':';

  const annMemoryAck = new Set(),
    annOwnPosts = new Set();

  let annRole = '';
  let annEpoch = 0;
  let annBusy = false;
  let annAgain = false;
  let annQueue = [];
  let annShown = [];
  let annHistoryRequest = 0;

  const annAudienceKey = () =>
    shared.offlineMode
      ? 'offline'
      : shared.isAdmin && shared.authToken
        ? fullAdmin()
          ? 'full'
          : 'standard'
        : 'visitor';

  const annAcked = id => {
    if (annMemoryAck.has(id)) return true;
    try {
      return localStorage.getItem(ANN_ACK_PREFIX + id) === '1';
    } catch {
      return false;
    }
  };

  function annConfirm(id) {
    annMemoryAck.add(id);
    try {
      localStorage.setItem(ANN_ACK_PREFIX + id, '1');
      return true;
    } catch {
      return false;
    }
  }

  const annDateFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  function annTime(value) {
    const d = new Date(value);
    return Number.isFinite(d.valueOf()) ? annDateFormat.format(d) + '（台灣時間）' : '日期未提供';
  }

  function annPublished(rows, visitor = false) {
    const seen = new Set();
    return rows
      .filter(a => {
        if (
          !a ||
          a.withdrawn_at ||
          typeof a.id !== 'string' ||
          !a.id ||
          typeof a.body !== 'string' ||
          seen.has(a.id)
        )
          return false;
        // 對象由伺服器篩選，公開畫面再排除未發給警員的公告。
        if (visitor && a.to_visitors === false) return false;
        seen.add(a.id);
        return true;
      })
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }

  // 只使用發布時的勾選結果，同一則公告可有兩個對象。
  function annTargets(a) {
    const roles = [];
    if (a.to_visitors === true) roles.push('viewer');
    if (a.to_standard === true) roles.push('standard');
    return roles;
  }

  function annMeta(a, heading) {
    const meta = document.createElement('div');
    meta.className = 'ann-meta';
    meta.append(heading);
    const roles = annTargets(a);
    if (!roles.length) return meta;
    const audience = document.createElement('span');
    audience.className = 'ann-targets';
    audience.textContent = '發送對象';
    for (const role of roles) {
      const badge = document.createElement('span');
      badge.className = 'ann-target ann-target-' + role;
      badge.dataset.roleName = role;
      badge.textContent = app.permissions.roleNames[role];
      audience.append(badge);
    }
    meta.append(audience);
    return meta;
  }

  function annRenderList(area, rows) {
    const fragment = document.createDocumentFragment();
    for (const a of rows) {
      const article = document.createElement('article'),
        time = document.createElement('time'),
        body = document.createElement('div');
      article.className = 'ann-post';
      if (a.created_at) time.dateTime = a.created_at;
      time.textContent = '發布日期 ' + annTime(a.created_at);
      body.className = 'announcement-message';
      body.textContent = a.body;
      article.append(annMeta(a, time), body);
      fragment.append(article);
    }
    area.replaceChildren(fragment);
  }

  function annCloseNotice() {
    annShown = [];
    const dialog = $('announcementNotice');
    if (dialog.open) dialog.close();
    $('annUnreadList').replaceChildren();
    $('annUnreadCount').textContent = '';
  }

  function annClearHistory() {
    annHistoryRequest++;
    $('annHistoryList').replaceChildren();
    $('annHistoryCount').textContent = '';
    $('annHistoryScope').textContent = '';
  }

  function annRoleChanged() {
    const role = annAudienceKey();
    $('announcementAdmin').hidden = role !== 'full';
    $('announcementHistoryOpen').hidden = role === 'offline';
    if (role === annRole) return false;
    annRole = role;
    annEpoch++;
    annQueue = [];
    annOwnPosts.clear();
    annCloseNotice();
    annClearHistory();
    for (const id of ['announcementHistory', 'announcementManage']) if ($(id).open) $(id).close();
    $('announcementForm').reset();
    $('announcementList').replaceChildren();
    $('announcementManageResult').textContent = '';
    return true;
  }

  function annShow() {
    if (shared.offlineMode || document.hidden || annRole !== annAudienceKey()) return;
    const dialog = $('announcementNotice');
    if (!dialog.open && (document.querySelector('dialog[open]') || app.supabase.editingNow())) return;
    const unread = annQueue.filter(a => !annOwnPosts.has(a.id) && !annAcked(a.id));
    if (!unread.length) {
      if (dialog.open) annCloseNotice();
      return;
    }
    if (
      dialog.open &&
      unread.length === annShown.length &&
      unread.every((a, i) =>
        a.id === annShown[i].id &&
        a.to_visitors === annShown[i].to_visitors &&
        a.to_standard === annShown[i].to_standard
      )
    )
      return;
    const list = $('annUnreadList'),
      top = dialog.open ? list.scrollTop : 0;
    annShown = unread;
    annRenderList(list, unread);
    $('annUnreadCount').textContent = unread.length + ' 則未讀';
    if (!dialog.open) {
      dialog.showModal();
      $('announcementConfirm').focus({ preventScroll: true });
    }
    list.scrollTop = top;
  }

  async function annCheck() {
    annRoleChanged();
    if (shared.offlineMode || document.hidden) return;
    if (annBusy) {
      annAgain = true;
      return;
    }
    annBusy = true;
    const epoch = annEpoch,
      token = shared.isAdmin ? shared.authToken : null;
    try {
      const rows = await app.supabase.cloudRPC('tcpd_announcement_read', {}, token);
      if (
        epoch !== annEpoch ||
        token !== (shared.isAdmin ? shared.authToken : null) ||
        !Array.isArray(rows)
      )
        return;
      annQueue = annPublished(rows, annRole === 'visitor').filter(a => !annAcked(a.id));
      annShow();
    } catch (e) {
      /* 下次同步會重試，不阻擋其他操作。 */
    } finally {
      annBusy = false;
      if (annAgain) {
        annAgain = false;
        void annCheck();
      }
    }
  }

  // 發布對象由伺服器篩選，管理清單另行讀取。
  function annHistoryState(message) {
    const note = document.createElement('p');
    note.className = 'ann-state';
    note.textContent = message;
    $('annHistoryList').replaceChildren(note);
  }

  async function annOpenHistory() {
    if (shared.offlineMode) return;
    const dialog = $('announcementHistory'),
      role = annAudienceKey(),
      epoch = annEpoch,
      token = shared.isAdmin ? shared.authToken : null;
    annClearHistory();
    const request = annHistoryRequest;
    const current = () =>
      dialog.open &&
      request === annHistoryRequest &&
      epoch === annEpoch &&
      role === annAudienceKey() &&
      token === (shared.isAdmin ? shared.authToken : null);
    $('annHistoryScope').textContent = '由新到舊 · 最新 30 則';
    annHistoryState('讀取公告中…');
    if (!dialog.open) dialog.showModal();
    try {
      const rows = annCanManage()
        ? await app.supabase.cloudRPC('tcpd_announcement_manage', { op: 'list', args: {} }, token)
        : await app.supabase.cloudRPC('tcpd_announcement_read', {}, token);
      if (!current()) return;
      if (!Array.isArray(rows)) throw Error('公告格式錯誤');
      const recent = annPublished(rows, role === 'visitor')
        .reverse()
        .slice(0, 30);
      if (recent.length) annRenderList($('annHistoryList'), recent);
      else annHistoryState('目前沒有歷史公告。');
      $('annHistoryList').scrollTop = 0;
      $('annHistoryCount').textContent = '共 ' + recent.length + ' 則';
    } catch (e) {
      if (current()) annHistoryState('無法讀取歷史公告，請關閉後再試。');
    }
  }

  function annCanManage() {
    return fullAdmin() && !!shared.authToken && !shared.offlineMode;
  }

  function annAudienceText(a) {
    return annTargets(a).map(role => app.permissions.roleNames[role]).join('、');
  }

  async function annManageList() {
    if (!annCanManage()) return;
    const epoch = annEpoch,
      token = shared.authToken,
      area = $('announcementList');
    area.textContent = '讀取公告中…';
    try {
      const rows = await app.supabase.cloudRPC('tcpd_announcement_manage', { op: 'list', args: {} }, token);
      if (
        epoch !== annEpoch ||
        token !== shared.authToken ||
        !annCanManage() ||
        !$('announcementManage').open
      )
        return;
      area.replaceChildren();
      if (!Array.isArray(rows) || !rows.length) {
        area.textContent = '尚無公告。';
        return;
      }
      for (const a of rows) {
        const item = document.createElement('div');
        item.className = 'announcement-entry';
        const head = document.createElement('strong');
        head.textContent = a.withdrawn_at ? '已撤回' : '發布中';
        const time = document.createElement('p');
        time.className = 'sub';
        time.textContent = annTime(a.created_at);
        const body = document.createElement('div');
        body.className = 'announcement-message';
        body.textContent = a.body;
        item.append(annMeta(a, head), time, body);
        if (!a.withdrawn_at) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'small danger';
          btn.textContent = '撤回公告';
          btn.onclick = async () => {
            if (!annCanManage() || !confirm('確定撤回這則公告？尚未確認的使用者將不再收到。')) return;
            btn.disabled = true;
            try {
              await app.supabase.cloudRPC(
                'tcpd_announcement_manage',
                { op: 'withdraw', args: { id: a.id } },
                shared.authToken
              );
              if (epoch !== annEpoch) return;
              notify('公告已撤回');
              void annManageList();
              void annCheck();
            } catch (e) {
              if (epoch === annEpoch) $('announcementManageResult').textContent = '撤回失敗：' + e.message;
            } finally {
              btn.disabled = false;
            }
          };
          item.append(btn);
        }
        area.append(item);
      }
    } catch (e) {
      if (epoch === annEpoch) area.textContent = '公告讀取失敗：' + e.message;
    }
  }

  function bindEvents() {
    $('announcementNotice').addEventListener('cancel', e => e.preventDefault());
    $('announcementConfirm').onclick = () => {
      if (!annShown.length || annRole !== annAudienceKey()) return;
      let saved = true;
      for (const a of annShown) if (!annConfirm(a.id)) saved = false;
      annQueue = annQueue.filter(a => !annAcked(a.id));
      annCloseNotice();
      if (!saved) notify('瀏覽器無法保存公告確認紀錄，重新開啟後可能再次顯示。');
    };
    window.addEventListener('storage', e => {
      if (e.key?.startsWith(ANN_ACK_PREFIX)) annShow();
    });
    $('announcementHistoryOpen').onclick = annOpenHistory;
    $('annHistoryClose').onclick = () => $('announcementHistory').close();
    $('announcementHistory').addEventListener('close', () => {
      if (!$('announcementHistory').open) annClearHistory();
    });
    $('announcementAdmin').onclick = () => {
      if (!annCanManage()) return;
      const d = $('announcementManage');
      if (!d.open) d.showModal();
      $('announcementManageResult').textContent = '';
      void annManageList();
    };
    $('announcementClose').onclick = () => $('announcementManage').close();
    $('announcementForm').onsubmit = async e => {
      e.preventDefault();
      if (!annCanManage()) return;
      const body = $('announcementBody').value.trim(),
        to_visitors = $('announcementVisitors').checked,
        to_standard = $('announcementStandard').checked,
        result = $('announcementManageResult');
      if (!body || body.length > 4000 || (!to_visitors && !to_standard)) {
        result.textContent = '請輸入 1 至 4,000 字公告，並至少選擇一個發布對象。';
        return;
      }
      if (!confirm('確定發布公告給：' + annAudienceText({ to_visitors, to_standard }) + '？')) return;
      const epoch = annEpoch,
        token = shared.authToken,
        btn = $('announcementPublish');
      btn.disabled = true;
      result.textContent = '發布中…';
      try {
        const a = await app.supabase.cloudRPC(
          'tcpd_announcement_manage',
          { op: 'publish', args: { body, to_visitors, to_standard } },
          token
        );
        if (epoch !== annEpoch || token !== shared.authToken || !annCanManage()) return;
        if (!a?.id) throw Error('雲端未確認公告發布');
        annOwnPosts.add(a.id);
        $('announcementForm').reset();
        result.textContent = '';
        $('announcementManage').close();
        notify('公告已發布');
        void annCheck();
      } catch (err) {
        if (epoch === annEpoch)
          result.textContent = '發布未獲確認：' + err.message + '。請先查看公告清單，避免重複發布。';
      } finally {
        btn.disabled = false;
      }
    };
    setInterval(() => void annCheck(), 10000);
    setInterval(annShow, 750);
    window.addEventListener('focus', () => void annCheck());
    window.addEventListener('online', () => void annCheck());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void annCheck();
    });
    document.addEventListener('close', () => queueMicrotask(annShow), true);
  }

  return Object.freeze({ annRoleChanged, annCheck, bindEvents });
};
