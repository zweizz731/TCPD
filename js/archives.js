/* TCPD-V7.58 */
'use strict';

// 歷史資料比對、備份及還原
const createArchives = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { fullAdmin, can } = app.permissions;
  const { notify, commit, confirmModal } = app.navigation;

  function renderSettings() {
    if (!shared.isAdmin) {
      $('view').replaceChildren();
      return;
    }
    const full = fullAdmin();
    $('view').innerHTML =
      `<div class="panel"><div class="panel-head"><div><div class="eyebrow">ARCHIVE CONTROL</div><h2>${full ? '資料備份與清除' : '資料備份匯出'}</h2></div></div>
 <div class="settings">${full ? '<div class="notice">匯入會取代目前資料。匯入或清除前，系統會先建立雲端備份。</div>' : ''}
 <div class="split"><div><strong>匯出備份（JSON）</strong><p class="sub">下載目前的警局設定、階級表、警員、部門、警服、裝備、車輛、文件及圖片資料。</p></div><button class="primary" data-action="export">匯出 JSON</button></div>
 ${
   full
     ? `<div class="split"><div><strong>匯入備份（JSON）</strong><p class="sub">選擇備份檔並檢查內容，確認後才會取代目前資料。</p></div><button data-action="import">匯入 JSON</button></div>
 <div class="split"><div><strong>清除所有資料</strong><p class="sub">清除警員、部門、警服、裝備、車輛及文件資料，建議先匯出 JSON 留存。</p></div><button class="danger" data-action="reset">清除資料</button></div>`
     : ''
 }</div></div>`;
  }

  // TCPD V7.0 ARCHIVE / OFFLINE RECOVERY
  const ARCHIVE_LABELS = {
    station: '警局與階級設定',
    officers: '警員名單',
    departments: '部門',
    uniforms: '基礎警服',
    uniformCategories: '服裝分類',
    uniformOrder: '服裝排序',
    equipmentItems: '裝備清單',
    equipmentCategories: '裝備類別',
    equipmentRules: '裝備資格',
    equipmentIssues: '領用或兌換裝備表',
    vehicles: '警用車輛',
    documents: '警用文件',
    defaultDivisionsAdded: '部門初始化',
    equipmentCatalogAdded: '裝備初始化',
    version: '資料格式',
  };

  const FIELD_LABELS = {
    name: '姓名／名稱',
    englishName: '英文姓名',
    number: '警編',
    rank: '職位',
    insignia: '警銜',
    phone: '電話',
    bbcall: 'BB Call',
    locker: '私人櫃',
    discord: 'Discord',
    notes: '備註',
    rewards: '獎勵',
    penalties: '懲罰',
    hireDate: '入職日期',
    promotionDate: '升職日期',
    demotionDate: '降職日期',
    resignationDate: '離職日期',
    former: '離職標記',
    memberships: '部門及資格',
    rankHighlight: '職位高亮',
    addedAt: '新增時間',
    formerAt: '離職時間',
    uniformData: '部門警服',
    images: '圖片',
    image: '圖片',
    items: '服裝代碼',
    optionalItems: '選配',
    officerIds: '登記警員',
    itemName: '物品名稱',
    itemIds: '物品資格',
    quantities: '物品數量',
    role: '部門職位',
    title: '標題',
    description: '說明',
    url: '網址',
    fineRules: '罰則清單',
    duties: '職責',
    entry: '入選方式',
    rules: '規範',
    grade: '車輛資格',
    category: '物品類別',
  };

  const ACTION_LABELS = {
    edit: '一般修改',
    import: '匯入',
    restore: '完整還原',
    single_restore: '單筆還原',
    reset: '清除資料',
    offline_recovery: '離線復原',
    full: '完整備份',
    incremental: '增量備份',
    manual: '手動備份',
    pre_import: '匯入前',
    pre_restore: '還原前',
    pre_single_restore: '單筆還原前',
    pre_reset: '清除前',
    pre_offline_recovery: '離線復原前',
  };

  const V7_CACHE = 'tcpd-v7-public-cache',
    V7_DRAFT = 'tcpd-v7-offline-draft';

  shared.archivePendingAction = 'edit';
  shared.offlineMode = false;
  shared.offlineBase = null;
  shared.archiveRequest = 0;
  let archiveBusy = false;
  let archiveFilters = { section: '', keyword: '', action: '', from: '', to: '' };
  shared.historyCursor = null;
  shared.historyTrail = [];
  shared.backupCursor = null;
  shared.backupTrail = [];
  shared.selectedHistory = null;
  shared.selectedChanges = [];

  const copyJSON = v => JSON.parse(JSON.stringify(v));

  function stableJSON(v) {
    if (v === undefined) return 'undefined';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableJSON).join(',') + ']';
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map(k => JSON.stringify(k) + ':' + stableJSON(v[k]))
        .join(',') +
      '}'
    );
  }

  const equalJSON = (a, b) => stableJSON(a) === stableJSON(b);

  function archiveTime(v) {
    if (!v) return '—';
    return new Date(v).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
  }

  function archiveMB(v) {
    return (Number(v) / 1000000).toFixed(2) + ' MB';
  }

  function archiveAction(v) {
    return ACTION_LABELS[v] || v;
  }

  function archiveError(err) {
    return err?.message || String(err);
  }

  function archiveGuard(epoch, tab) {
    return shared.isAdmin && epoch === shared.accessEpoch && shared.active === tab;
  }

  function archiveRPC(op, args = {}) {
    if (!shared.isAdmin || !shared.authToken || shared.offlineMode) throw Error('請先連線並登入。');
    if (!fullAdmin() && (!can('history') || !['history', 'history_detail'].includes(op)))
      throw Error('無法執行此操作，請確認登入狀態。');
    return app.supabase.cloudRPC('tcpd_archive', { op, args }, shared.authToken);
  }

  function archiveFullGuard() {
    if (
      !fullAdmin() ||
      !shared.authToken ||
      shared.offlineMode ||
      !shared.cloudReady ||
      shared.cloudWriting ||
      shared.cloudPending ||
      shared.cloudError
    )
      throw Error('請確認登入狀態並完成雲端同步。');
  }

  function archiveLabel(k) {
    return ARCHIVE_LABELS[k] || k;
  }

  function recordLabel(x) {
    return [x?.number, x?.name ?? x?.title ?? x?.itemName ?? x?.id].filter(Boolean).join(' · ');
  }

  function idArray(a) {
    return (
      Array.isArray(a) &&
      a.every(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string') &&
      new Set(a.map(x => x.id)).size === a.length
    );
  }

  function diffHistory(before, after) {
    const changes = [];
    const add = (section, id, field, b, a, label, index) =>
      changes.push({
        section,
        id,
        field,
        before: b,
        after: a,
        label,
        index,
        action: b === undefined ? '新增' : a === undefined ? '刪除' : '修改',
      });
    for (const section of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const b = before[section],
        a = after[section];
      if (equalJSON(b, a)) continue;
      if (idArray(b) && idArray(a)) {
        const bm = new Map(b.map(x => [x.id, x])),
          am = new Map(a.map(x => [x.id, x]));
        for (const id of new Set([...bm.keys(), ...am.keys()])) {
          const x = bm.get(id),
            y = am.get(id);
          if (equalJSON(x, y)) continue;
          const label = recordLabel(y ?? x);
          if (!x || !y) {
            add(
              section,
              id,
              null,
              x,
              y,
              label,
              b.findIndex(v => v.id === id)
            );
            continue;
          }
          for (const field of new Set([...Object.keys(x), ...Object.keys(y)])) {
            if (field === 'id' || equalJSON(x[field], y[field])) continue;
            add(
              section,
              id,
              field,
              x[field],
              y[field],
              label,
              b.findIndex(v => v.id === id)
            );
          }
        }
        if (
          b.length === a.length &&
          b.every(x => am.has(x.id)) &&
          !equalJSON(
            b.map(x => x.id),
            a.map(x => x.id)
          )
        )
          add(
            section,
            null,
            '@order',
            b.map(x => x.id),
            a.map(x => x.id),
            '排序',
            -1
          );
      } else add(section, null, null, b, a, archiveLabel(section), -1);
    }
    return changes;
  }

  // 只精簡畫面上的比對結果，匯出和還原仍使用原始差異。
  function shortValue(change, value) {
    if (value == null || value === '') return '未填';
    if (typeof value === 'object') return null;
    if (typeof value === 'boolean') {
      if (change.field === 'former') return value ? '離職' : '在職';
      return value ? '是' : '否';
    }
    const text = String(value);
    if (change.section === 'officers' && change.field === 'rank' && /^\d{1,2}$/.test(text))
      return app.station.ranks[value]?.[0] ?? text;
    return text.length > 40 || /[\r\n]|^(?:data:|@tcpd-)/i.test(text) ? null : text;
  }

  function historyChange(c, index) {
    const field = c.field === '@order' ? '' : FIELD_LABELS[c.field] || c.field;
    const section = archiveLabel(c.section);
    let label = c.label === section ? '' : c.label;
    if (c.section === 'officers' && c.field === 'number') label = label.replace(/^\d+ · /, '');
    const location = [section, label, field].filter(Boolean).map(esc).join(' · ');
    let values = '';
    if (!['rules', 'entry', 'duties', 'image', 'images', 'uniformData'].includes(c.field)) {
      const before = shortValue(c, c.before), after = shortValue(c, c.after);
      if (before !== null && after !== null && before !== after)
        values = `<span class="history-values"><span>${esc(before)}</span> <b>→</b> <strong>${esc(after)}</strong></span>`;
    }
    const restore = can('single_restore')
      ? `<button class="small" data-v7="history-single" data-id="${index}">還原此項</button>`
      : '';
    return `<li class="v7-change"><span class="history-location"><b>${esc(c.action)}</b> ${location}</span>${values}${restore}</li>`;
  }

  function revertOne(state, c) {
    const out = copyJSON(state);
    const fail = () => {
      throw Error('此資料在該次修改後已有其他變更，為避免覆蓋，無法直接還原。');
    };
    if (c.field === '@order') {
      const a = out[c.section];
      if (
        !idArray(a) ||
        !equalJSON(
          a.map(x => x.id),
          c.after
        )
      )
        fail();
      const map = new Map(a.map(x => [x.id, x]));
      out[c.section] = c.before.map(id => map.get(id));
    } else if (c.id === null) {
      if (!equalJSON(out[c.section], c.after)) fail();
      if (c.before === undefined) delete out[c.section];
      else out[c.section] = copyJSON(c.before);
    } else {
      const a = out[c.section];
      if (!idArray(a)) fail();
      const i = a.findIndex(x => x.id === c.id),
        x = a[i];
      if (c.field === null) {
        if (!equalJSON(x, c.after)) fail();
        if (c.before === undefined) a.splice(i, 1);
        else if (i < 0) a.splice(Math.min(Math.max(0, c.index), a.length), 0, copyJSON(c.before));
        else a[i] = copyJSON(c.before);
      } else {
        if (!x || !equalJSON(x[c.field], c.after)) fail();
        if (c.before === undefined) delete x[c.field];
        else x[c.field] = copyJSON(c.before);
      }
    }
    return out;
  }

  function validateImportV7(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('備份必須是 JSON 物件。');
    const allowed = new Set(Object.keys(app.data.emptyData()));
    allowed.add('station');
    for (const k of Object.keys(raw)) if (!allowed.has(k)) throw Error('無法辨識的備份欄位：' + k);
    for (const k of ['officers', 'departments'])
      if (!Array.isArray(raw[k])) throw Error('缺少必要資料：' + k);
    for (const k of Object.keys(app.data.emptyData()).filter(k => Array.isArray(app.data.emptyData()[k])))
      if (raw[k] !== undefined && !Array.isArray(raw[k])) throw Error(k + ' 必須為陣列。');
    const decoded = app.images.decodeLocalData(JSON.stringify(raw));
    const out = app.data.validate(decoded);
    return out;
  }

  function archiveValidated(raw) {
    return validateImportV7(raw);
  }

  function archiveConfirmWrite(next, action, message, source = null) {
    archiveFullGuard();
    app.permissions.permissionGuard(action);
    const expected = shared.cloudRevision;
    confirmModal('確認資料還原', message + '；系統會在同一交易內先建立還原前備份。', () => {
      try {
        archiveFullGuard();
        app.permissions.permissionGuard(action);
        if (expected !== shared.cloudRevision) throw Error('資料版本已更新，請重新檢視。');
        const valid = validateImportV7(next);
        shared.restoreSource = source;
        shared.archivePendingAction = action;
        shared.data = valid;
        shared.chosen = null;
        shared.profileId = null;
        shared.selectedUniform = null;
        shared.uniformEditing = false;
        commit('已提交還原');
      } catch (e) {
        notify(archiveError(e));
      }
    });
  }

  function renderHistory() {
    if (!shared.isAdmin || shared.offlineMode) {
      $('view').innerHTML = '<div class="notice">請先連線並登入。</div>';
      return;
    }
    const f = archiveFilters;
    $('view').innerHTML =
      `<section class="panel history-panel"><div class="panel-head"><div><div class="eyebrow">AUDIT TRAIL / 90 DAYS</div><h2>歷史更動紀錄</h2><p class="sub">自 V7.0 啟用後的每次成功資料變更；時間為台灣時間。</p></div></div><div class="settings"><form id="historyFilter" class="v7-filters"><label>搜尋警編、姓名或內容<input name="keyword" value="${esc(f.keyword)}" placeholder="關鍵字" maxlength="100"></label><label>功能<select name="section"><option value="">全部</option>${Object.entries(
        ARCHIVE_LABELS
      )
        .map(([k, v]) => `<option value="${k}" ${f.section === k ? 'selected' : ''}>${esc(v)}</option>`)
        .join(
          ''
        )}</select></label><label>操作<select name="action"><option value="">全部</option>${['edit', 'import', 'restore', 'single_restore', 'reset', 'offline_recovery'].map(k => `<option value="${k}" ${f.action === k ? 'selected' : ''}>${archiveAction(k)}</option>`).join('')}</select></label><label>開始日期<input type="date" name="from" value="${esc(f.from)}"></label><label>結束日期<input type="date" name="to" value="${esc(f.to)}"></label><button type="submit" class="primary">搜尋</button></form><div class="v7-buttons"><button data-v7="history-reload">重新讀取</button>${can('history_export') ? `<button data-v7="history-json">匯出查詢結果 JSON</button><button data-v7="history-csv">匯出查詢結果 CSV</button>` : ''}<span id="historyExportStatus" role="status"></span></div><div id="historyList" class="sub">讀取歷史紀錄中…</div></div></section>`;
    $('historyFilter').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (f.from && f.to && f.from > f.to) return notify('開始日期不可晚於結束日期。');
      archiveFilters = f;
      shared.historyCursor = null;
      shared.historyTrail = [];
      void loadHistory();
    };
    void loadHistory();
  }

  function historyArgs(cursor = shared.historyCursor) {
    const f = archiveFilters;
    const nextDay = v => {
      const d = new Date(v + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + 1);
      return d.toISOString().slice(0, 10);
    };
    return {
      section: f.section,
      keyword: f.keyword,
      action: f.action,
      from: f.from ? f.from + 'T00:00:00+08:00' : '',
      to: f.to ? nextDay(f.to) + 'T00:00:00+08:00' : '',
      ...(cursor !== null ? { before: cursor } : {}),
    };
  }

  async function loadHistory() {
    if (!shared.isAdmin || shared.active !== 'history' || shared.offlineMode) return;
    const seq = ++shared.archiveRequest,
      epoch = shared.accessEpoch;
    closeHistoryDetail();
    $('historyList').textContent = '讀取歷史紀錄中…';
    try {
      const rows = await archiveRPC('history', historyArgs());
      if (!archiveGuard(epoch, 'history') || seq !== shared.archiveRequest) return;
      const html = rows
        .map(
          r =>
            `<tr><td>${archiveTime(r.created_at)}</td><td>${r.revision}</td><td>${esc(archiveAction(r.action))}</td><td>${esc(r.sections.map(archiveLabel).join('、'))}</td><td><button data-v7="history-detail" data-id="${r.revision}" aria-expanded="false">比對</button>${can('restore') ? ` <button data-v7="history-restore" data-id="${r.revision}">還原至此版本</button>` : ''}</td></tr>`
        )
        .join('');
      $('historyList').innerHTML =
        `<div class="table-wrap"><table><thead><tr><th>時間</th><th>版本</th><th>操作</th><th>範圍</th><th>操作</th></tr></thead><tbody>${html || '<tr><td colspan="5">尚無符合條件的紀錄。</td></tr>'}</tbody></table></div><div class="v7-buttons"><button data-v7="history-prev" ${shared.historyTrail.length ? '' : 'disabled'}>上一頁</button><button data-v7="history-next" data-id="${rows.at(-1)?.revision ?? ''}" ${rows.length === 100 ? '' : 'disabled'}>下一頁</button></div>`;
    } catch (e) {
      if (archiveGuard(epoch, 'history') && seq === shared.archiveRequest)
        $('historyList').textContent = '讀取失敗：' + archiveError(e);
    }
  }

  function closeHistoryDetail() {
    const open = $('historyList')?.querySelector('[data-v7="history-detail"][aria-expanded="true"]');
    if (open) {
      open.textContent = '比對';
      open.setAttribute('aria-expanded', 'false');
      open.removeAttribute('aria-controls');
      open.closest('tr').classList.remove('history-open');
    }
    $('historyDetail')?.remove();
    shared.selectedHistory = null;
    shared.selectedChanges = [];
  }

  async function historyDetail(button) {
    if (!can('history') || shared.active !== 'history' || shared.offlineMode) return;
    const row = button.closest('tr');
    const rev = Number(button.dataset.id);
    const epoch = shared.accessEpoch, seq = ++shared.archiveRequest;
    const collapse = button.getAttribute('aria-expanded') === 'true';
    const top = row.getBoundingClientRect().top;
    closeHistoryDetail();
    if (collapse) return;

    const detail = document.createElement('tr');
    detail.id = 'historyDetail';
    detail.dataset.revision = String(rev);
    const cell = detail.insertCell();
    cell.colSpan = row.cells.length;
    cell.setAttribute('aria-live', 'polite');
    cell.textContent = '讀取比對內容中…';
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', detail.id);
    button.textContent = '收合';
    row.classList.add('history-open');
    row.after(detail);
    // 收合前一筆較高的內容時，讓剛點選的紀錄留在原來的位置。
    window.scrollBy(0, row.getBoundingClientRect().top - top);
    const active = () => detail.isConnected && archiveGuard(epoch, 'history') &&
      can('history') && !shared.offlineMode && seq === shared.archiveRequest;
    try {
      const raw = await archiveRPC('history_detail', { revision: rev });
      if (!active()) return;
      if (Number(raw.revision) !== rev) throw Error('紀錄版本不同，請重新讀取。');
      const changes = diffHistory(raw.before, raw.after);
      shared.selectedHistory = raw;
      shared.selectedChanges = changes;
      cell.innerHTML = `<div class="v7-detail"><strong>版本 ${rev} · ${changes.length} 項變更</strong>
        ${changes.length ? `<ul class="history-changes">${changes.map(historyChange).join('')}</ul>` : '<p>無內容差異。</p>'}</div>`;
    } catch (err) {
      if (!active()) return;
      cell.textContent = '比對失敗，請收合後再試。' + archiveError(err);
    }
    const bounds = row.getBoundingClientRect();
    if (bounds.top >= 0 && bounds.bottom <= window.innerHeight)
      detail.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function renderArchives() {
    if (!fullAdmin()) {
      shared.active = 'officers';
      app.navigation.render();
      return;
    }
    if (shared.offlineMode) {
      $('view').innerHTML = '<div class="notice">備份中心需要雲端連線。</div>';
      return;
    }
    $('view').innerHTML =
      `<section class="panel"><div class="panel-head"><div><div class="eyebrow">BACKUP / RECOVERY</div><h2>雲端備份與還原</h2><p class="sub">可在後台的「系統參數設定」調整備份頻率及保留期限。資料有變更時才會建立備份。</p></div></div><div class="settings"><div id="archiveStatus" class="notice">讀取容量與排程狀態中…</div><div class="v7-buttons"><button data-v7="backup-reload">重新整理</button><button class="primary" data-v7="backup-now">立即建立手動備份</button><button data-v7="backup-zip">匯出完整復原 ZIP</button></div><p class="sub">完整快照與增量備份共用未變更的資料區塊，每份均可獨立還原；JSON 匯出與 ZIP 可存放於其他位置。</p><div id="backupList">讀取備份中…</div></div></section>`;
    void loadBackups();
  }

  async function loadBackups() {
    if (!fullAdmin() || shared.active !== 'archives' || shared.offlineMode) return;
    const seq = ++shared.archiveRequest,
      epoch = shared.accessEpoch;
    try {
      const [st, rows] = await Promise.all([
        archiveRPC('status'),
        archiveRPC('backups', shared.backupCursor === null ? {} : { before: shared.backupCursor }),
      ]);
      if (!fullAdmin() || !archiveGuard(epoch, 'archives') || seq !== shared.archiveRequest) return;
      const pct = (Number(st.database_bytes) / 500000000) * 100,
        level =
          pct >= 95
            ? '已達 95%，定時備份將暫停'
            : pct >= 85
              ? '嚴重容量警告'
              : pct >= 70
                ? '容量提醒'
                : '容量正常';
      const statuses = {
        capacity_paused: '容量保護：已暫停',
        unchanged: '無變更，略過',
        full: '已建立完整備份',
        incremental: '已建立增量備份',
      };
      $('archiveStatus').innerHTML =
        `<strong>${esc(level)}</strong> · 資料庫 ${archiveMB(st.database_bytes)} / 500 MB（${pct.toFixed(2)}%）<br>備份與 LOG 表 ${archiveMB(st.archive_bytes)} · 備份 ${st.backup_count} 份 · LOG ${st.history_count} 筆<br>上次排程檢查：${archiveTime(st.checked_at)} · ${esc(statuses[st.result] || '尚未執行排程')}`;
      $('backupList').innerHTML =
        `<div class="table-wrap"><table><thead><tr><th>建立時間</th><th>版本</th><th>類型</th><th>操作</th></tr></thead><tbody>${rows.map(r => `<tr><td>${archiveTime(r.created_at)}</td><td>${r.revision}</td><td>${esc(archiveAction(r.kind))}</td><td><button data-v7="backup-download" data-id="${r.id}">下載 JSON</button> <button data-v7="backup-restore" data-id="${r.id}">還原</button></td></tr>`).join('') || '<tr><td colspan="4">目前沒有備份。</td></tr>'}</tbody></table></div><div class="v7-buttons"><button data-v7="backup-prev" ${shared.backupTrail.length ? '' : 'disabled'}>上一頁</button><button data-v7="backup-next" data-id="${rows.at(-1)?.id ?? ''}" ${rows.length === 100 ? '' : 'disabled'}>下一頁</button></div>`;
    } catch (e) {
      if (fullAdmin() && archiveGuard(epoch, 'archives') && seq === shared.archiveRequest) {
        $('archiveStatus').textContent = '讀取失敗：' + archiveError(e);
        $('backupList').textContent = '';
      }
    }
  }

  function downloadV7(content, name, type = 'application/json') {
    const blob = content instanceof Blob ? content : new Blob([content], { type }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const csvCell = v => {
    let s = String(v ?? '');
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };

  async function exportHistory(csv) {
    archiveFullGuard();
    const epoch = shared.accessEpoch;
    let cursor = null,
      all = [];
    const args = historyArgs(null);
    do {
      const rows = await archiveRPC('history', { ...args, ...(cursor === null ? {} : { before: cursor }) });
      for (const row of rows) {
        if (!archiveGuard(epoch, 'history')) throw Error('已離開歷史頁面，匯出取消。');
        const d = await archiveRPC('history_detail', { revision: row.revision });
        all.push({ ...row, changes: diffHistory(d.before, d.after) });
      }
      if (!fullAdmin() || !archiveGuard(epoch, 'history')) throw Error('已取消匯出。');
      $('historyExportStatus').textContent = '已讀取 ' + all.length + ' 筆紀錄…';
      if (rows.length < 100) break;
      cursor = rows.at(-1).revision;
    } while (true);
    if (csv) {
      const lines = [['時間', '版本', '操作', '範圍', '資料', '欄位', '變更類型', '修改前', '修改後']];
      for (const r of all)
        for (const c of r.changes)
          lines.push([
            archiveTime(r.created_at),
            r.revision,
            archiveAction(r.action),
            archiveLabel(c.section),
            c.label,
            FIELD_LABELS[c.field] || c.field || '',
            c.action,
            c.before === undefined ? '（不存在）' : JSON.stringify(c.before),
            c.after === undefined ? '（不存在）' : JSON.stringify(c.after),
          ]);
      downloadV7(
        '\ufeff' + lines.map(r => r.map(csvCell).join(',')).join('\r\n'),
        'TCPD-history-' + app.personnel.todayDate() + '.csv',
        'text/csv;charset=utf-8'
      );
    } else downloadV7(JSON.stringify(all, null, 2), 'TCPD-history-' + app.personnel.todayDate() + '.json');
    notify('已匯出 ' + all.length + ' 筆歷史紀錄');
  }

  // ZIP 使用原始位元組打包完整網站與資料。
  function zipStored(files) {
    const enc = new TextEncoder(),
      parts = [],
      central = [];
    let offset = 0;
    const crc32 = b => {
      let c = 0xffffffff;
      for (const x of b) {
        c ^= x;
        for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return (c ^ 0xffffffff) >>> 0;
    };
    const head = n => {
      const a = new Uint8Array(n);
      return [a, new DataView(a.buffer)];
    };
    for (const [name, value] of Object.entries(files)) {
      const n = enc.encode(name),
        b = typeof value === 'string' ? enc.encode(value) : value,
        crc = crc32(b);
      if (b.length > 0xffffffff) throw Error('檔案過大');
      const [h, d] = head(30);
      d.setUint32(0, 0x04034b50, true);
      d.setUint16(4, 20, true);
      d.setUint16(6, 0x800, true);
      d.setUint16(12, 0x21, true);
      d.setUint32(14, crc, true);
      d.setUint32(18, b.length, true);
      d.setUint32(22, b.length, true);
      d.setUint16(26, n.length, true);
      parts.push(h, n, b);
      const [c, v] = head(46);
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(6, 20, true);
      v.setUint16(8, 0x800, true);
      v.setUint16(14, 0x21, true);
      v.setUint32(16, crc, true);
      v.setUint32(20, b.length, true);
      v.setUint32(24, b.length, true);
      v.setUint16(28, n.length, true);
      v.setUint32(42, offset, true);
      central.push(c, n);
      offset += h.length + n.length + b.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0),
      [end, e] = head(22);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, Object.keys(files).length, true);
    e.setUint16(10, Object.keys(files).length, true);
    e.setUint32(12, size, true);
    e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  async function exportRecoveryZip() {
    archiveFullGuard();
    const epoch = shared.accessEpoch,
      token = shared.authToken;
    const [remote, sql, response] = await Promise.all([
      app.supabase.cloudRPC('tcpd_read', {}, token),
      app.supabase.cloudRPC('tcpd_recovery_sql', {}, token),
      fetch(location.href.split('#')[0], { cache: 'no-store' }),
    ]);
    if (!fullAdmin() || epoch !== shared.accessEpoch) throw Error('登入狀態已改變。');
    if (!response.ok || typeof sql !== 'string' || !sql.includes('tcpd_private.archive_history'))
      throw Error('無法取得完整復原程式。');
    const html = await response.text();
    if (!fullAdmin() || epoch !== shared.accessEpoch) throw Error('登入狀態已改變。');
    const version = document.querySelector('meta[name="tcpd-site-version"]').content;
    if (!html.startsWith('<!doctype html><!-- TCPD-V' + version + ' -->'))
      throw Error('網站版本不同，請重新整理後再匯出。');
    const snapshot = app.equipment.withEquipmentCategories(archiveValidated(remote.state));
    const files = await app.images.recoveryFiles(version);
    const backup = await app.images.backupJSON(snapshot, files);
    if (epoch !== shared.accessEpoch) throw Error('登入狀態已改變。');
    archiveFullGuard();
    const readme = `TCPD V${version} 完整復原包\n匯出日期：${archiveTime(new Date())}\n業務資料版本：${remote.revision}\n\n1. 保管本 ZIP，含警員與聯絡資料。\n2. 新建 Supabase 專案，Authentication > Users 建立 tcpd-full@example.com 和 tcpd-standard@example.com，確認 Email，設定各自的全小寫密碼。\n3. 在新專案 SQL Editor 執行 Database-Setup.sql（只用於新專案；不要在正式專案重複執行）。\n4. 使用文字編輯器修改 js/config.js 內 AUTH_URL 與 AUTH_KEY，填入新專案 URL（加 /auth/v1）及 publishable key。禁止放入 service_role 或 secret key。\n5. 將 index.html、assets/、css/ 和 js/ 依原有結構上傳至新網站靜態主機（勿上傳 JSON、SQL 或完整復原 ZIP），以 ${app.permissions.roleNames.full} 登入後，於「資料管理」匯入 TCPD-Data.json。\n6. 核對名冊、警服及部門，測試 ${app.permissions.roleNames.viewer} 畫面與 Realtime。\n\n本包包含目前業務資料及資料庫重建結構，不含 Supabase 帳號密碼、歷史 LOG 或既有雲端備份。歷史 LOG 請另從歷史頁匯出。完整 JSON 包含解析後的內嵌圖片。\n按「載入本機備份（唯讀）」選擇 JSON。\n`;
    downloadV7(
      zipStored({
        ...files,
        'index.html': html,
        'TCPD-Data.json': backup,
        'Database-Setup.sql': sql + '\n' + "-- TCPD V7.74: identifiers are unique among active officers; former officers release both.\nbegin;\ncreate or replace function tcpd_private.validate_officer_identifiers(state jsonb)\nreturns void language plpgsql security invoker set search_path = pg_catalog, tcpd_private as $guard$\ndeclare\n  officer jsonb;\n  badge text;\n  locker text;\n  departure text;\n  departed boolean;\n  badges text[] := array[]::text[];\n  lockers text[] := array[]::text[];\n  today date := (now() at time zone 'Asia/Taipei')::date;\nbegin\n  if jsonb_typeof(state->'officers') is distinct from 'array' then\n    raise exception 'TCPD_IDENTIFIER: 警員名冊格式無效。' using errcode='22023';\n  end if;\n  for officer in select value from jsonb_array_elements(state->'officers') loop\n    if jsonb_typeof(officer) is distinct from 'object' then\n      raise exception 'TCPD_IDENTIFIER: 警員資料格式無效。' using errcode='22023';\n    end if;\n    if coalesce(jsonb_typeof(officer->'number'),'null') not in ('string','null') or\n       coalesce(jsonb_typeof(officer->'locker'),'null') not in ('string','null') then\n      raise exception 'TCPD_IDENTIFIER: 警編與私人櫃號碼須為文字或空白。' using errcode='22023';\n    end if;\n    badge := regexp_replace(coalesce(officer->>'number',''),'^[[:space:]]+|[[:space:]]+$','','g');\n    locker := regexp_replace(coalesce(officer->>'locker',''),'^[[:space:]]+|[[:space:]]+$','','g');\n    if badge <> '' then\n      if length(badge)>20 or badge !~ '^[0-9]+$' or ltrim(badge,'0') !~ '^[1-9][0-9]{2}$' then\n        raise exception 'TCPD_IDENTIFIER: 警編須為 100 至 999 的整數，或留空。' using errcode='22023';\n      end if;\n      badge := ltrim(badge,'0');\n    end if;\n    departure := coalesce(officer->>'resignationDate','');\n    departed := coalesce(officer->'former'='true'::jsonb,false);\n    if departure <> '' then\n      if departure !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then\n        raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';\n      end if;\n      begin\n        if to_char(departure::date,'YYYY-MM-DD') <> departure then\n          raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';\n        end if;\n        departed := departed or departure::date <= today;\n      exception when datetime_field_overflow or invalid_datetime_format then\n        raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';\n      end;\n    end if;\n    if badge <> '' and not departed then\n      if badge = any(badges) then\n        raise exception 'TCPD_IDENTIFIER: 在職警編 % 重複。',badge using errcode='23505';\n      end if;\n      badges := array_append(badges,badge);\n    end if;\n    if locker <> '' then\n      if length(locker)>80 or locker !~ '^[0-9]+$' or ltrim(locker,'0') !~ '^([1-9][0-9]?|100)$' then\n        raise exception 'TCPD_IDENTIFIER: 私人櫃號碼須為 1 至 100 的整數，或留空。' using errcode='22023';\n      end if;\n      locker := ltrim(locker,'0');\n      if not departed then\n        if locker = any(lockers) then\n          raise exception 'TCPD_IDENTIFIER: 在職私人櫃號碼 % 重複。',locker using errcode='23505';\n        end if;\n        lockers := array_append(lockers,locker);\n      end if;\n    end if;\n  end loop;\nend;\n$guard$;\ncreate or replace function tcpd_private.guard_officer_identifiers()\nreturns trigger language plpgsql security invoker set search_path = pg_catalog, tcpd_private as $guard$\nbegin\n  perform tcpd_private.validate_officer_identifiers(new.body);\n  return new;\nend;\n$guard$;\nrevoke all on function tcpd_private.validate_officer_identifiers(jsonb), tcpd_private.guard_officer_identifiers() from public,anon,authenticated;\n-- Lock state during installation and validate existing rows without rewriting them.\nlock table tcpd_private.site_state in share row exclusive mode;\nselect tcpd_private.validate_officer_identifiers(body) from tcpd_private.site_state;\ndrop trigger if exists tcpd_guard_officer_identifiers on tcpd_private.site_state;\ncreate trigger tcpd_guard_officer_identifiers before insert or update of body on tcpd_private.site_state\nfor each row execute function tcpd_private.guard_officer_identifiers();\ncommit;\n",
        'README.txt': readme,
      }),
      'TCPD-Recovery-' + app.personnel.todayDate() + '.zip',
      'application/zip'
    );
    notify('已匯出完整復原 ZIP');
  }

  function bindEvents() {
    $('importFile').addEventListener('change', async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file || !can('import')) return;
      const epoch = shared.accessEpoch;
      try {
        if (shared.offlineMode) throw Error('匯入必須在線上執行，以建立雲端備份。');
        if (file.size > 50000000) throw Error('備份檔案過大（上限 50 MB）。');
        const incoming = await app.images.identifySeedImages(
          validateImportV7(JSON.parse(await file.text()))
        );
        if (!can('import') || epoch !== shared.accessEpoch) return;
        confirmModal(
          '匯入備份',
          `備份包含 ${incoming.officers.length} 位警員、${incoming.departments.length} 個部門、${incoming.uniforms.length} 套警服、${incoming.equipmentItems.length} 項裝備及 ${incoming.equipmentRules.length} 張資格表。確認後會取代目前資料；舊版不再使用的個別階級購買表將移除，非武器領用紀錄會保留但隱藏。`,
          () => {
            if (!can('import') || epoch !== shared.accessEpoch || shared.offlineMode) return;
            shared.archivePendingAction = 'import';
            shared.data = app.equipment.withEquipmentCategories(incoming);
            app.equipment.seedEquipment(shared.data);
            app.data.addDefaultDivisions(shared.data);
            shared.chosen = null;
            shared.selectedUniform = null;
            shared.uniformEditing = false;
            shared.storageOK = true;
            $('warning').hidden = true;
            $('status').classList.remove('bad');
            $('statusText').textContent = 'CLOUD / 等待同步';
            commit('已匯入備份');
          }
        );
      } catch (err) {
        notify('匯入失敗：' + err.message);
      }
    });
    $('view').addEventListener('click', async e => {
      const b = e.target.closest('[data-v7]');
      if (!b || !shared.isAdmin || archiveBusy) return;
      const a = b.dataset.v7,
        id = b.dataset.id;
      if (
        !fullAdmin() &&
        (!can('history') ||
          shared.active !== 'history' ||
          !['history-reload', 'history-next', 'history-prev', 'history-detail'].includes(a))
      )
        return;
      if (a === 'history-detail') return historyDetail(b);
      const epoch = shared.accessEpoch;
      archiveBusy = true;
      try {
        switch (a) {
          case 'history-reload':
            shared.historyCursor = null;
            shared.historyTrail = [];
            await loadHistory();
            break;
          case 'history-next':
            shared.historyTrail.push(shared.historyCursor);
            shared.historyCursor = Number(id);
            await loadHistory();
            break;
          case 'history-prev':
            shared.historyCursor = shared.historyTrail.pop() ?? null;
            await loadHistory();
            break;
          case 'history-json':
            if (!can('history_export')) throw Error('無法匯出，請確認登入狀態。');
            await exportHistory(false);
            break;
          case 'history-csv':
            if (!can('history_export')) throw Error('無法匯出，請確認登入狀態。');
            await exportHistory(true);
            break;
          case 'history-restore': {
            app.permissions.permissionGuard('restore');
            const d = await archiveRPC('history_detail', { revision: Number(id) });
            if (epoch !== shared.accessEpoch || shared.active !== 'history') return;
            archiveConfirmWrite(
              archiveValidated(d.after),
              'restore',
              '確定還原至版本 ' + id + ' 的修改後完整資料？',
              { source_revision: Number(id) }
            );
            break;
          }
          case 'history-single': {
            app.permissions.permissionGuard('single_restore');
            const c = shared.selectedChanges[Number(id)];
            if (!c || !shared.selectedHistory ||
                b.closest('#historyDetail')?.dataset.revision !== String(shared.selectedHistory.revision))
              throw Error('請重新讀取歷史明細。');
            const candidate = revertOne(JSON.parse(app.images.encodeLocalData(shared.data)), c);
            archiveConfirmWrite(
              archiveValidated(candidate),
              'single_restore',
              '確定還原 ' +
                c.label +
                ' 的 ' +
                (FIELD_LABELS[c.field] || c.field || archiveLabel(c.section)) +
                '？',
              {
                source_revision: Number(shared.selectedHistory.revision),
                section: c.section,
                record_id: c.id,
                field: c.field,
              }
            );
            break;
          }
          case 'backup-reload':
            shared.backupCursor = null;
            shared.backupTrail = [];
            await loadBackups();
            break;
          case 'backup-next':
            shared.backupTrail.push(shared.backupCursor);
            shared.backupCursor = Number(id);
            await loadBackups();
            break;
          case 'backup-prev':
            shared.backupCursor = shared.backupTrail.pop() ?? null;
            await loadBackups();
            break;
          case 'backup-now':
            app.permissions.permissionGuard('manual_backup');
            await archiveRPC('manual_backup');
            notify('已建立手動備份');
            if (shared.active === 'archives') await loadBackups();
            break;
          case 'backup-download': {
            archiveFullGuard();
            const d = await archiveRPC('backup_detail', { id: Number(id) });
            if (epoch !== shared.accessEpoch || !fullAdmin()) return;
            await app.images.downloadSnapshot(archiveValidated(d.state), 'TCPD-backup-' + id + '.json');
            break;
          }
          case 'backup-restore': {
            archiveFullGuard();
            const d = await archiveRPC('backup_detail', { id: Number(id) });
            if (epoch !== shared.accessEpoch || shared.active !== 'archives') return;
            archiveConfirmWrite(
              archiveValidated(d.state),
              'restore',
              '確定還原備份 ' + id + '（版本 ' + d.revision + '）？'
            );
            break;
          }
          case 'backup-zip':
            await exportRecoveryZip();
            break;
        }
      } catch (err) {
        notify(archiveError(err));
      } finally {
        if ((a === 'history-json' || a === 'history-csv') && $('historyExportStatus'))
          $('historyExportStatus').textContent = '';
        archiveBusy = false;
      }
    });
  }

  return Object.freeze({
    renderSettings,
    V7_CACHE,
    V7_DRAFT,
    equalJSON,
    archiveTime,
    archiveAction,
    archiveError,
    archiveValidated,
    renderHistory,
    renderArchives,
    downloadV7,
    bindEvents,
  });
};
