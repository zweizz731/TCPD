/* TCPD-V7.72 */
'use strict';

// 警員名冊、篩選、快速編輯及人事異動
const createRoster = app => {
  const { shared } = app;
  const { ranks, roles } = app.station;
  const { $, esc, uid, officerSort, deptSort, getDept } = app.core;
  const { fullAdmin } = app.permissions;
  const { notify, options, empty, openModal, fieldError, commit } = app.navigation;

  function identifierKey(v) {
    const s = String(v ?? '')
      .normalize('NFKC')
      .trim()
      .toLowerCase();
    return /^\d+$/.test(s) ? BigInt(s).toString() : s;
  }

  function rangeError(field, value) {
    const raw = String(value ?? '').trim();
    if (field === 'locker' && !raw) return '';
    const lo = field === 'number' ? 100 : 1,
      hi = field === 'number' ? 999 : 100,
      label = field === 'number' ? '警員編號' : '私人櫃號碼';
    return /^\d+$/.test(raw) && Number(raw) >= lo && Number(raw) <= hi
      ? ''
      : `${label}必須為 ${lo} 至 ${hi} 的整數。`;
  }

  function identifierIssue(o, field, duplicates) {
    return [rangeError(field, o[field]) ? '超出範圍或格式錯誤' : '', duplicates.has(o.id) ? '重複' : '']
      .filter(Boolean)
      .join('／');
  }

  // Former officers retain historical locker values, but do not occupy lockers.
  function lockerConflict(value, excludeId, former = false) {
    const key = identifierKey(value);
    if (former || !key) return null;
    return shared.data.officers.find(o =>
      o.id !== excludeId && !app.personnel.isFormer(o) && identifierKey(o.locker) === key
    ) || null;
  }

  function availableLockerNumbers() {
    const used = new Set(shared.data.officers
      .filter(o => !app.personnel.isFormer(o))
      .map(o => identifierKey(o.locker)));
    return Array.from({length: 100}, (_, i) => i + 1).filter(n => !used.has(String(n)));
  }

  // Only historical locker numbers which are currently free are marked as released.
  function releasedLockerNumbers(available = availableLockerNumbers()) {
    const former = new Set(shared.data.officers
      .filter(o => app.personnel.isFormer(o))
      .map(o => identifierKey(o.locker)));
    return available.filter(n => former.has(String(n)));
  }

  function duplicateGroups(field) {
    const map = new Map();
    for (const o of shared.data.officers) {
      if (field === 'locker' && app.personnel.isFormer(o)) continue;
      const k = identifierKey(o[field]);
      if (!k) continue;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(o);
    }
    return [...map.values()].filter(group => group.length > 1);
  }

  function duplicateReport() {
    const n = duplicateGroups('number'),
      l = duplicateGroups('locker');
    const group = (name, field, groups) =>
      groups
        .map(
          g =>
            `<p>${name} ${esc(g[0][field])} 重複：${g.map(o => esc(o.name) + '（' + esc(o.number) + '）').join('、')}</p>`
        )
        .join('');
    const invalid = shared.data.officers
      .flatMap(o =>
        ['number', 'locker']
          .filter(f => rangeError(f, o[f]))
          .map(
            f =>
              `<p>${esc(o.name)}（${esc(o.number)}）：${esc(f === 'number' ? '警員編號' : '私人櫃號碼')} ${esc(o[f])} — ${esc(rangeError(f, o[f]))}</p>`
          )
      )
      .join('');
    const bad = n.length || l.length || invalid;
    return `<div class="duplicate-report ${bad ? 'bad' : ''}" role="status"><strong>${bad ? '⚠ 發現重複或不符範圍的編號，請修正警員檔案' : '✓ 警員編號及私人櫃號碼驗證：範圍正確、無重複'}</strong>${group('警員編號', 'number', n)}${group('私人櫃號碼', 'locker', l)}${invalid}<span class="sub">警員編號：100–999；私人櫃號碼：1–100（可留空）。前導零不影響唯一性；警編包含在職及離職／革職資料，私人櫃號碼僅檢查在職警員。離職／革職者保留原紀錄但不占用櫃號。</span></div>`;
  }

  const rosterModes = {
    all: { label: '完整名冊', cols: null },
    overview: { label: '基本資料', cols: [0, 1, 2, 3, 7, 8, 11, 16] },
    contact: { label: '聯絡與備註', cols: [0, 1, 2, 4, 5, 6, 9, 10, 16] },
    personnel: { label: '人事與日期', cols: [0, 1, 2, 11, 12, 13, 14, 15, 16] },
  };

  let rosterMode = 'all';
  let phoneLayout = 'cards';

  // 在同一份名冊上切換版面，保留搜尋結果、顏色與原本的編輯事件。
  function phoneTools() {
    const panel = $('officerRows').closest('.panel');
    panel.classList.add('roster-panel');
    const heading = panel.querySelector('.panel-head');
    heading.insertAdjacentHTML('beforeend', '<button type="button" class="roster-jump">搜尋警員 ↓</button>');
    heading.querySelector('.roster-jump').onclick = () => {
      $('search').focus({ preventScroll: true });
      $('search').closest('.toolbar').scrollIntoView({ block: 'start' });
    };
    panel.querySelector('.toolbar').insertAdjacentHTML('afterend', `
      <div class="mobile-roster" role="group" aria-label="名冊版面">
        <button type="button" data-layout="cards">卡片</button>
        <button type="button" data-layout="table">表格</button>
        ${shared.isAdmin ? '<button type="button" class="guide-toggle" aria-expanded="false">操作與色標</button>' : ''}
      </div>`);
    const choices = panel.querySelectorAll('button[data-layout]');
    const selectLayout = layout => {
      phoneLayout = panel.dataset.layout = layout;
      choices.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === layout)));
    };
    choices.forEach(b => b.onclick = () => selectLayout(b.dataset.layout));
    selectLayout(phoneLayout);
    const guide = panel.querySelector('.guide-toggle');
    if (guide) guide.onclick = () => {
      guide.setAttribute('aria-expanded', String(panel.classList.toggle('show-guide')));
    };
  }

  function prepareCards(table, previous) {
    const labels = [...table.tHead.rows[0].cells].map(cell => cell.textContent);
    const openByDefault = shared.active === 'officers' && rosterMode !== 'all';
    for (const row of table.tBodies[0].rows) {
      if (!row.hasAttribute('data-officer-id')) continue;
      const expanded = previous.get(row.dataset.officerId) ?? openByDefault;
      row.classList.toggle('card-open', expanded);
      for (const cell of row.cells) {
        cell.dataset.label = labels[cell.cellIndex];
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card-toggle';
      button.setAttribute('aria-label', row.querySelector('.officer-link').textContent + ' 的名冊欄位');
      button.setAttribute('aria-expanded', String(expanded));
      row.cells[2].append(button);
    }
  }

  // V7.19：人事分類依登入身分開放，與警員編輯權限及名冊欄位檢視分開。
  shared.personnelFilter = '';
  shared.personnelFilterHour = 0;

  const canFilterPersonnel = () =>
    !!shared.authToken && (shared.adminLevel === 'standard' || shared.adminLevel === 'full');

  function personnelChoices() {
    return [
      ['', shared.active === 'former' ? '全部離職' : '全部在職'],
      ['hire', '近期入職', shared.systemConfig.hire_hours],
      ['demotion', '近期降職', shared.systemConfig.demotion_hours],
      ['resigned', '近期離職', shared.systemConfig.former_hours],
      ['promotion', '近期升職', shared.systemConfig.promotion_hours],
      ['mature', `升職滿 ${shared.systemConfig.mature_days} 天`],
    ];
  }

  function personnelFilterBar() {
    if (!canFilterPersonnel()) return '';
    const buttons = personnelChoices()
      .map(([key, label, hours]) => {
        const hint = hours
          ? `${label}（${hours} 小時內）`
          : key === 'mature'
            ? `最近一次職位異動為升職，且已滿 ${shared.systemConfig.mature_days} 天`
            : label;
        return `<button type="button" data-personnel-filter="${key}" aria-pressed="${shared.personnelFilter === key}" title="${hint}">${label}</button>`;
      })
      .join('');
    return `<div class="roster-modebar personnel-filters" role="group" aria-label="人事篩選"><span class="filter-label">人事篩選</span>${buttons}</div>`;
  }

  function filteredPersonnel(roster) {
    if (!canFilterPersonnel() || !shared.personnelFilter) return roster;
    // 使用總覽的同一份人事異動判定，避免不同清冊混入彼此的人員。
    if ((shared.personnelFilter === 'resigned') !== (shared.active === 'former')) return roster;
    const now = Date.now();
    shared.personnelFilterHour = Math.floor(now / 3600000);
    return app.dashboard.dashboardData(now)[shared.personnelFilter];
  }

  function rosterModeBar() {
    return `<div class="roster-modebar" role="group" aria-label="名冊檢視分類">${Object.entries(rosterModes)
      .map(
        ([key, mode]) =>
          `<button type="button" data-roster-mode="${key}" aria-pressed="${rosterMode === key}">${mode.label}</button>`
      )
      .join('')}<span id="rosterVisibleCount" class="roster-visible-count"></span></div>`;
  }

  function applyRosterMode(table, widths) {
    if (shared.active !== 'officers') return;
    const cols = rosterModes[rosterMode].cols,
      keep = new Set(cols ?? widths.map((_, i) => i));
    table.dataset.rosterMode = rosterMode;
    const widthsCompact = [
      130, 100, 155, 85, 135, 125, 110, 190, 115, 165, 240, 105, 120, 100, 150, 145, 140,
    ];
    const effective = cols ? widthsCompact : widths;
    const total = effective.reduce(
      (sum, w, i) => sum + (keep.has(i) && (shared.isAdmin || i !== 16) ? w : 0),
      0
    );
    table.style.setProperty('--roster-width', total + 'px');
    [...table.querySelectorAll('colgroup col')].forEach((col, i) => {
      if (!keep.has(i)) col.remove();
      else col.style.width = effective[i] + 'px';
    });
    // 在移除隱藏欄位前，將可快速編輯的欄位標題與下方按鈕一同置中。
    for (const cell of table.tBodies[0].rows[0].cells) {
      if (cell.querySelector('.roster-quick'))
        table.tHead.rows[0].cells[cell.cellIndex].classList.add('quick-heading');
    }
    for (const row of table.rows) {
      if (row.cells.length === 1 && row.cells[0].hasAttribute('colspan')) {
        row.cells[0].colSpan = keep.size - (shared.isAdmin ? 0 : 1);
        continue;
      }
      for (const [i, cell] of [...row.cells].entries()) {
        if (!keep.has(i)) cell.remove();
        else cell.dataset.column = String(i);
      }
    }
  }

  function renderOfficers() {
    if (
      !canFilterPersonnel() ||
      (shared.personnelFilter && (shared.personnelFilter === 'resigned') !== (shared.active === 'former'))
    )
      shared.personnelFilter = '';
    const d = [...shared.data.departments].sort(deptSort);
    $('view').innerHTML =
      `<div class="panel"><div class="panel-head"><div><div class="eyebrow">${shared.active === 'former' ? 'ARCHIVE FILE / 07' : 'MASTER FILE / 01'}</div><h2>${shared.active === 'former' ? '離職／革職人員名冊' : '在職警員名冊'}</h2></div><span class="sortnote">↓ 警察階級　↑ 警編</span></div><div class="toolbar"><input id="search" aria-label="搜尋警員" placeholder="搜尋姓名、警編、職位、部門或聯絡資訊…" value="${esc(shared.query)}"><select id="rankFilter" aria-label="篩選階級"><option value="">全部階級</option>${app.station.ordered('ranks').filter(x => x.enabled || shared.data.officers.some(o => o.rank === x.id)).map(x => `<option value="${x.id}" ${shared.rankFilter === String(x.id) ? 'selected' : ''}>${esc(x.zh)}${x.enabled ? '' : '（已停用）'}</option>`).join('')}</select><select id="deptFilter" aria-label="篩選部門"><option value="">全部部門</option><option value="none" ${shared.deptFilter === 'none' ? 'selected' : ''}>無部門資格</option>${d.map(x => `<option value="${esc(x.id)}" ${shared.deptFilter === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div class="roster-scroll-note">點擊警員姓名查看個人檔案。拖動下方橫向滑桿可查看右側欄位；名冊內上下捲動時，表頭及左側姓名、警編保持固定。${shared.active === 'officers' ? '　部門資格：綠框＝實際任職，金框＝預設資格；日期：綠字＝升職，紅字＝降職。<div class="rank-highlight-legend"><span><i></i>金底＝近期升職</span><span><i class="demotion-swatch"></i>紅底＝近期降職</span><span><i class="new-officer-swatch"></i>藍底＝近期入職</span><span><i class="promotion-mature-swatch"></i>綠底＝最近一次升職已滿 7 天</span><span>升降職高亮自登記日期的台灣時間 00:00 起算 48 小時；以最近事件為準。期限內恢復原職位會還原原升降職日期。新入職藍底自入職日期的台灣時間 00:00 起算 48 小時。最近一次升降職為升職且已滿 7 天時持續綠底，下一次升職、降職或離職時取消；降職後不恢復綠底，直到再次升職滿 7 天。近期升降職、新入職優先顯示。日期未知不顯示。</span></div>' : '<div class="rank-highlight-legend"><span><i class="demotion-swatch"></i>紅底＝近期離職／革職（自離職日期台灣時間 00:00 起算 48 小時；日期未知不顯示）</span></div>'}</div>${shared.active === 'officers' && shared.isAdmin ? '<p class="sub inline-rank-note">點擊欄位旁的 ✎ 可個別編輯並儲存。選擇職位後會即時更新升降職日期。切換欄位或檢視前請先儲存。</p>' : ''}${shared.isAdmin ? duplicateReport() : ''}${shared.active === 'officers' ? rosterModeBar() : ''}${personnelFilterBar()}<div id="officerRows"></div><div class="panel-foot"><span id="recordCount" hidden></span><span>職位優先、警編次之</span></div></div>`;
    phoneTools();
    $('search').addEventListener('input', e => {
      shared.query = e.target.value;
      renderOfficerRows();
    });
    $('rankFilter').addEventListener('change', e => {
      shared.rankFilter = e.target.value;
      renderOfficerRows();
    });
    $('deptFilter').addEventListener('change', e => {
      shared.deptFilter = e.target.value;
      renderOfficerRows();
    });
    if (shared.active === 'officers')
      $('view')
        .querySelectorAll('button[data-roster-mode]')
        .forEach(b =>
          b.addEventListener('click', () => {
            if (rosterMode === b.dataset.rosterMode) return;
            rosterMode = b.dataset.rosterMode;
            $('view')
              .querySelectorAll('button[data-roster-mode]')
              .forEach(x => x.setAttribute('aria-pressed', String(x.dataset.rosterMode === rosterMode)));
            renderOfficerRows();
          })
        );
    renderOfficerRows();
  }

  const rosterHeaders = () => [
    '警員姓名',
    shared.active === 'former' ? '原警員編號' : '警員編號',
    '職位',
    '警銜',
    '電話',
    'BB Call號碼',
    '私人櫃號碼',
    '部門資格',
    ...(shared.active === 'former' ? [] : ['車輛資格']),
    'Discord',
    '備註',
    '獎懲紀錄',
    '入職日期',
    ...(shared.active === 'former' ? [] : ['入職天數']),
    shared.active === 'former' ? '離職日期' : '升職／降職日期',
    ...(shared.active === 'former' ? [] : ['升降職天數']),
    '管理',
  ];

  function rosterActions(o) {
    if (!shared.isAdmin) return '';
    const former = app.personnel.isFormer(o);
    const button = (action, label, danger = false) =>
      `<button type="button" class="small${danger ? ' danger' : ''}" data-action="${action}" data-id="${esc(o.id)}">${label}</button>`;
    const actions = [button('edit-officer', '編輯')];
    if (former) actions.push(button('restore-officer', '回復職位'));
    if (!former || fullAdmin()) actions.push(button('delete-officer', former ? '永久刪除' : '移除', true));
    return `<div class="actions">${actions.join('')}</div>`;
  }

  function rosterRankControl(o) {
    return (
      app.profile.positionPlate(o.rank) +
      (shared.isAdmin && shared.active === 'officers'
        ? `<select class="inline-rank-select" data-inline-rank="${esc(o.id)}" aria-label="調整 ${esc(o.name)} 職位" title="選擇職位後立即儲存"><option value="" selected disabled>調整職位 ▾</option>${app.station.active('ranks').map(x => `<option value="${x.id}" ${x.id === o.rank ? 'disabled' : ''}>${esc(x.zh)}</option>`).join('')}</select>`
        : '')
    );
  }

  const quickLabels = {
    name: '警員姓名',
    number: '警員編號',
    phone: '電話',
    bbcall: 'BB Call號碼',
    locker: '私人櫃號碼',
    memberships: '部門資格',
    discord: 'Discord',
    notes: '備註',
    counts: '獎懲紀錄',
    hireDate: '入職日期',
    hireDays: '入職天數（修改入職日期）',
    rankDates: '升職／降職日期',
    rankDays: '升降職天數（修改升降職日期）',
  };

  function quickCell(o, field, content) {
    if (!shared.isAdmin || shared.active !== 'officers' || app.personnel.isFormer(o)) return content;
    const label = quickLabels[field];
    const empty = !content.trim() || content === app.personnel.displayValue('') ||
      ((field === 'hireDays' || field === 'rankDays') && content === '—');
    const value = empty ? '' : `<div class="quick-value">${content}</div>`;
    return `<div class="roster-quick" data-field="${field}" data-officer="${esc(o.id)}">${value}<button type="button" class="quick-edit" aria-label="編輯 ${esc(o.name)} ${esc(label)}" title="編輯${esc(label)}">✎</button></div>`;
  }

  shared.quickEditor = null;

  function closeQuickEditor() {
    if (shared.quickEditor?.node.isConnected) {
      shared.quickEditor.node.classList.remove('is-editing');
      shared.quickEditor.node.innerHTML = shared.quickEditor.html;
    }
    shared.quickEditor = null;
  }

  function quickFieldForm(node, o, field) {
    if (!shared.isAdmin || shared.active !== 'officers' || shared.profileId || app.personnel.isFormer(o))
      return;
    closeQuickEditor();
    shared.quickEditor = { node, html: node.innerHTML };
    const input = (k, label, type = 'text', attrs = '') =>
      `<label>${esc(label)}<input data-quick-key="${k}" type="${type}" value="${esc(o[k] ?? '')}" ${attrs}></label>`;
    const date = (k, label) => input(k, label, 'date', `max="${app.personnel.todayDate()}"`);
    let body = '';
    if (field === 'name')
      body =
        input('name', '中文姓名', 'text', 'maxlength="80" required') +
        input('englishName', '英文簡稱', 'text', 'maxlength="100"');
    else if (field === 'memberships')
      body = `<div class="quick-hint">勾選實際任職部門；局長、副局長的預設資格不受影響。</div><div class="quick-members">${
        [...shared.data.departments]
          .sort(deptSort)
          .map(d => {
            const m = o.memberships.find(x => x.deptId === d.id);
            return `<div class="quick-member"><label><input type="checkbox" data-quick-dept="${esc(d.id)}" ${m ? 'checked' : ''}>${esc(d.name)}</label><select aria-label="${esc(d.name)} 部門職位" ${m ? '' : 'disabled'}>${options('roles', m?.role)}</select></div>`;
          })
          .join('') || '尚無部門'
      }</div>`;
    else if (field === 'counts')
      body =
        input('rewards', '獎勵次數', 'number', 'min="0" max="9999" step="1" required') +
        input('penalties', '懲罰次數', 'number', 'min="0" max="9999" step="1" required');
    else if (field === 'hireDate' || field === 'hireDays')
      body =
        date('hireDate', '入職日期') +
        (field === 'hireDays' ? '<div class="quick-hint">日數依日期自動計算。</div>' : '');
    else if (field === 'rankDates' || field === 'rankDays')
      body =
        date('promotionDate', '升職日期') +
        date('demotionDate', '降職日期') +
        (field === 'rankDays' ? '<div class="quick-hint">日數依最近一次日期自動計算。</div>' : '');
    else if (field === 'notes')
      body = `<label>備註<textarea data-quick-key="notes" maxlength="2000" rows="3">${esc(o.notes)}</textarea></label>`;
    else if (field === 'number' || field === 'locker')
      body =
        input(
          field,
          quickLabels[field],
          'text',
          `inputmode="numeric" maxlength="${field === 'number' ? 20 : 80}" ${field === 'number' ? 'required' : ''}`
        ) +
        `<div class="quick-hint">${field === 'number' ? '100–999' : '1–100（可留空）'}，不可重複。</div>`;
    else if (Object.hasOwn(app.personnel.extraTextFields, field))
      body = input(
        field,
        quickLabels[field],
        'text',
        `maxlength="${app.personnel.extraTextFields[field]}"`
      );
    else {
      shared.quickEditor = null;
      return;
    }
    node.classList.add('is-editing');
    // 從表格開始編輯後再轉直向，編輯中的欄位仍須可見。
    const row = node.closest('tr');
    row.classList.add('card-open');
    row.querySelector('.card-toggle').setAttribute('aria-expanded', 'true');
    node.innerHTML = `<form class="quick-form"><div class="quick-fields">${body}</div><div class="quick-error" role="alert" hidden></div><div class="quick-buttons"><button type="submit" class="primary">儲存</button><button type="button" data-quick-cancel>取消</button></div></form>`;
    const form = node.querySelector('form'),
      error = node.querySelector('.quick-error');
    form
      .querySelectorAll('[data-quick-dept]')
      .forEach(c =>
        c.addEventListener(
          'change',
          () => (c.closest('.quick-member').querySelector('select').disabled = !c.checked)
        )
      );
    form.querySelector('[data-quick-cancel]').onclick = closeQuickEditor;
    form.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeQuickEditor();
      }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (
        !shared.isAdmin ||
        shared.active !== 'officers' ||
        shared.profileId ||
        !node.isConnected ||
        shared.quickEditor?.node !== node ||
        !shared.data.officers.includes(o) ||
        app.personnel.isFormer(o)
      )
        return;
      try {
        const next = { ...o };
        for (const el of form.querySelectorAll('[data-quick-key]')) {
          const k = el.dataset.quickKey;
          next[k] = ['rewards', 'penalties'].includes(k) ? Number(el.value) : el.value.trim();
        }
        if (field === 'memberships')
          next.memberships = [...form.querySelectorAll('[data-quick-dept]:checked')].map(el => {
            const deptId = el.dataset.quickDept,
              role = Number(el.closest('.quick-member').querySelector('select').value);
            if (!getDept(deptId) || !app.station.assignable('roles', role, o.memberships.find(m => m.deptId === deptId)?.role))
              throw Error('部門或部門職位無效。');
            return {
              ...o.memberships.find(m => m.deptId === deptId),
              deptId,
              role,
              note: o.memberships.find(m => m.deptId === deptId)?.note ?? '',
            };
          });
        if (!next.name || next.name.length > 80 || next.englishName.length > 100)
          throw Error('請輸入有效的警員姓名。');
        if (['number', 'locker'].includes(field)) {
          const invalid = rangeError(field, next[field]);
          if (invalid) throw Error(invalid);
          const key = identifierKey(next[field]);
          if (key && (field === 'locker' ? lockerConflict(next[field], o.id) : shared.data.officers.some(x => x.id !== o.id && identifierKey(x[field]) === key)))
            throw Error(quickLabels[field] + '已存在，請使用其他號碼。');
        }
        app.personnel.extras(next);
        if (['hireDate', 'hireDays', 'rankDates', 'rankDays'].includes(field)) {
          for (const k of app.personnel.extraDates)
            if (next[k] && next[k] > app.personnel.todayDate()) throw Error('人事日期不可晚於今天。');
          for (const k of ['promotionDate', 'resignationDate', 'demotionDate']) {
            if (next.hireDate && next[k] && next[k] < next.hireDate)
              throw Error('升職、離職或降職日期不可早於入職日期。');
            if (
              k !== 'resignationDate' &&
              next.resignationDate &&
              next[k] &&
              next[k] > next.resignationDate
            )
              throw Error('升職或降職日期不可晚於離職日期。');
          }
          // Keep the rollback snapshot intact; do not allow a hire date which would invalidate it.
          const h = app.personnel.currentRankHighlight(o);
          if (
            h &&
            next.hireDate &&
            [h.originalPromotionDate, h.originalDemotionDate].some(d => d && d < next.hireDate)
          )
            throw Error('入職日期不可晚於 48 小時內可還原的原始升降職日期。');
        }
        Object.assign(o, next);
        shared.quickEditor = null;
        if (field === 'rankDates' || field === 'rankDays') app.notices.renderV79Notices();
        app.navigation.save();
        app.navigation.metrics();
        const report = $('view').querySelector('.duplicate-report');
        if (report) report.outerHTML = duplicateReport();
        renderOfficerRows();
        notify('已更新 ' + o.name + ' · ' + quickLabels[field]);
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    });
    form.querySelector('input:not([type=checkbox]),textarea,select,input')?.focus({ preventScroll: true });
  }

  let rosterObserver;

  function renderOfficerRows() {
    closeQuickEditor();
    app.promotions.updatePromotionBar();
    const q = shared.query.trim().toLowerCase();
    const dupN = new Set(
        duplicateGroups('number')
          .flat()
          .map(o => o.id)
      ),
      dupL = new Set(
        duplicateGroups('locker')
          .flat()
          .map(o => o.id)
      );
    const roster = shared.data.officers.filter(
      o => app.personnel.isFormer(o) === (shared.active === 'former')
    );
    let list = filteredPersonnel(roster)
      .filter(o => {
        const words = [
          o.name,
          o.englishName,
          app.personnel.fullName(o),
          o.number,
          ...ranks[o.rank],
          o.phone,
          o.bbcall,
          o.locker,
          o.discord,
          o.notes,
          ...app.profile.qualifiedDepartments(o).map(d => d.name),
          ...o.memberships.flatMap(m => roles[m.role]),
        ]
          .join(' ')
          .toLowerCase();
        return (
          (!q || words.includes(q)) &&
          (!shared.rankFilter || o.rank === Number(shared.rankFilter)) &&
          (!shared.deptFilter ||
            (shared.deptFilter === 'none'
              ? !app.profile.qualifiedDepartments(o).length
              : app.profile.qualifiedDepartments(o).some(d => d.id === shared.deptFilter)))
        );
      })
      .sort(officerSort);
    $('recordCount').textContent = '';
    const blank = roster.length
      ? empty('找不到符合條件的警員', '請修改搜尋或篩選條件。', 'clear-filter', '清除篩選')
      : shared.active === 'former'
        ? empty('尚無離職／革職人員', '警員登記離職／革職後會自動列入此名冊。')
        : empty(
            '尚無警員檔案',
            shared.isAdmin ? `新增第一位警員，即可開始建立 ${esc(app.station.identity().code)} 人事名冊。` : '目前沒有已登記的警員。',
            'add-officer',
            '＋ 新增警員'
          );
    const oldWrap = $('officerRows').querySelector('.table-wrap'),
      modeChanged =
        shared.active === 'officers' && oldWrap?.querySelector('table')?.dataset.rosterMode !== rosterMode,
      oldScroll = modeChanged ? 0 : oldWrap?.scrollLeft || 0,
      oldTop = modeChanged ? 0 : oldWrap?.scrollTop || 0;
    const previous = new Map();
    if (oldWrap && !modeChanged) {
      oldWrap.querySelectorAll('tr[data-officer-id]').forEach(row => {
        previous.set(row.dataset.officerId, row.classList.contains('card-open'));
      });
    }
    const actionWidth = shared.active === 'former' ? (fullAdmin() ? 234 : 156) : 130;
    const widths = [
      130,
      100,
      165,
      112,
      135,
      135,
      115,
      230,
      ...(shared.active === 'former' ? [] : [165]),
      180,
      260,
      125,
      120,
      ...(shared.active === 'former' ? [] : [110]),
      160,
      ...(shared.active === 'former' ? [] : [160]),
      actionWidth,
    ];
    const tableWidth = widths.reduce((a, b) => a + b, 0) - (shared.isAdmin ? 0 : actionWidth);
    $('officerRows').innerHTML =
      `<div class="roster-pan"><span>←</span><input id="rosterPan" type="range" min="0" max="0" value="0" step="1" aria-label="左右移動警員名冊"><span>→</span></div><div class="table-wrap roster-viewport" tabindex="0" aria-label="警員名冊，可上下及左右捲動"><table class="roster-table ${shared.active === 'former' ? 'former-roster' : 'active-roster'}" style="--roster-width:${tableWidth}px"><colgroup>${widths.map((w, i) => `<col class="roster-col-${i + 1}" style="width:${w}px">`).join('')}</colgroup><thead><tr>${rosterHeaders()
        .map(h => `<th scope="col">${!shared.isAdmin && h === '管理' ? '檢視' : h}</th>`)
        .join(
          ''
        )}</tr></thead><tbody>${list.length ? list.map(o => `<tr data-officer-id="${esc(o.id)}" class="${shared.active === 'officers' ? app.personnel.officerHighlightClass(o) : app.personnel.formerHighlightClass(o)}"><td class="officername">${quickCell(o, 'name', `<button type="button" class="officer-link" data-action="open-profile" data-id="${esc(o.id)}" aria-label="檢視 ${esc(o.name)} 個人檔案">${esc(o.name)}</button>${app.personnel.englishNameLine(o)}${app.personnel.isFormer(o) ? '<span class="english" style="color:var(--red)">離職／革職</span>' : ''}`)}</td><td class="idtext ${identifierIssue(o, 'number', dupN) ? 'duplicate-cell' : ''}">${quickCell(o, 'number', `${esc(o.number)}${identifierIssue(o, 'number', dupN) ? `<span class="english">${esc(identifierIssue(o, 'number', dupN))}</span>` : ''}`)}</td><td>${rosterRankControl(o)}</td><td>${app.core.rankInsignia(o.rank)}</td><td>${quickCell(o, 'phone', app.personnel.displayValue(o.phone))}</td><td>${quickCell(o, 'bbcall', app.personnel.displayValue(o.bbcall))}</td><td class="mono ${identifierIssue(o, 'locker', dupL) ? 'duplicate-cell' : ''}">${quickCell(o, 'locker', `${app.personnel.displayValue(o.locker)}${identifierIssue(o, 'locker', dupL) ? `<span class="english">${esc(identifierIssue(o, 'locker', dupL))}</span>` : ''}`)}</td><td>${quickCell(o, 'memberships', shared.active === 'officers' ? app.profile.compactQualifications(o) : app.profile.departmentQualifications(o))}</td>${shared.active === 'officers' ? `<td>${app.core.vehicleQualification(o.rank)}</td>` : ''}<td>${quickCell(o, 'discord', app.personnel.displayValue(o.discord))}</td><td>${quickCell(o, 'notes', app.personnel.displayValue(o.notes))}</td><td>${quickCell(o, 'counts', `<span class="count-good">獎勵 ${o.rewards ?? 0} 次</span><br><span class="count-bad">懲罰 ${o.penalties ?? 0} 次</span>`)}</td><td class="mono">${quickCell(o, 'hireDate', app.personnel.displayValue(o.hireDate))}</td>${shared.active === 'officers' ? `<td class="mono roster-days">${quickCell(o, 'hireDays', app.personnel.dayCount(o.hireDate))}</td>` : ''}<td>${quickCell(o, 'rankDates', app.personnel.dateEvents(o))}</td>${shared.active === 'officers' ? `<td class="mono roster-days" title="依最近一次升職或降職日期計算">${quickCell(o, 'rankDays', app.personnel.dayCount(app.personnel.latestRankDate(o)))}</td>` : ''}<td>${rosterActions(o)}</td></tr>`).join('') : `<tr><td colspan="${rosterHeaders().length}">${blank}</td></tr>`}</tbody></table></div>`;
    const wrap = $('officerRows').querySelector('.table-wrap'),
      pan = $('rosterPan');
    applyRosterMode(wrap.querySelector('table'), widths);
    prepareCards(wrap.querySelector('table'), previous);
    if (shared.active === 'officers')
      $('rosterVisibleCount').textContent = `${list.length} ／ ${roster.length} 人`;
    wrap.scrollLeft = oldScroll;
    wrap.scrollTop = oldTop;
    const sync = () => {
      pan.max = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
      pan.value = wrap.scrollLeft;
      pan.disabled = Number(pan.max) === 0;
      if (shared.active === 'officers') pan.closest('.roster-pan').hidden = pan.disabled;
    };
    pan.addEventListener('input', () => {
      wrap.scrollLeft = Number(pan.value);
    });
    wrap.addEventListener('scroll', sync, { passive: true });
    sync();
    if (window.ResizeObserver) {
      rosterObserver?.disconnect();
      rosterObserver = new ResizeObserver(sync);
      rosterObserver.observe(wrap);
    }
  }

  function profileFields(o) {
    const text = (k, label, max) =>
      `<label class="field">${label}<input id="extra-${k}" maxlength="${max}" value="${esc(o?.[k] ?? '')}" placeholder="選填"></label>`;
    const date = (k, label) =>
      `<label class="field">${label}<input type="date" id="extra-${k}" value="${esc(o?.[k] ?? (!o && k === 'hireDate' ? app.personnel.todayDate() : ''))}" max="${app.personnel.todayDate()}"></label>`;
    return `<fieldset><legend>人事與聯絡資訊</legend><div class="fields-grid">${text('phone', '電話', 80)}${text('bbcall', 'BB Call號碼', 80)}<label class="field">私人櫃號碼<input id="extra-locker" inputmode="numeric" maxlength="80" value="${esc(o?.locker ?? '')}" placeholder="1–100（選填）"><span class="sub">限 1 至 100 的整數；在職警員不可重複，離職者櫃號可再使用。</span></label>${text('discord', 'Discord', 100)}</div><label class="field" style="margin-top:12px">備註<textarea id="extra-notes" maxlength="2000" rows="3">${esc(o?.notes ?? '')}</textarea></label></fieldset><fieldset><legend>獎懲紀錄 / 次數</legend><div class="fields-grid">${(o ? ['rewards', 'penalties'] : ['penalties']).map(k => `<label class="field">${k === 'penalties' ? '懲罰次數' : '獎勵次數'}<input type="number" id="extra-${k}" min="0" max="9999" step="1" required value="${o?.[k] ?? 0}"></label>`).join('')}</div></fieldset><fieldset><legend>人事日期 / 日數自動計算</legend><div class="fields-grid">${date('hireDate', '入職日期')}${date('promotionDate', '最近升職日期')}${date('resignationDate', '離職日期')}${date('demotionDate', '最近降職日期')}</div><label class="field" style="margin-top:10px"><span><input type="checkbox" id="extra-former" ${o && app.personnel.isFormer(o) ? 'checked' : ''}> 離職／革職（日期可未知）</span></label>${o && app.personnel.isFormer(o) ? '<div class="restore-entry" style="margin-top:12px"><button type="button" class="primary" id="restoreOfficer">恢復在職（加回警員名冊）</button><p class="sub" id="restoreHint" style="margin-top:8px">按下恢復在職會清除離職日期及離職標記，原有職位與部門任職資料保留；請再按儲存確認。</p></div>' : ''}<p class="sub" style="margin-top:8px">新增警員時入職日期預設為今天，仍可修改。職位變更預設登記當天升降職日期，也可手動修改。入職、升職、降職、離職高亮依填寫日期的台灣時間 00:00 起算，持續時間依後台設定，日期修正後立即重新判定；日期未知不顯示該事件高亮。期限內回復原職位時，未手動修改的升降職日期也會回復。日數依日期自動計算。</p></fieldset>`;
  }

  function readProfile(o) {
    const x = { insignia: o?.insignia ?? '', former: $('extra-former').checked };
    for (const k of [
      ...Object.keys(app.personnel.extraTextFields).filter(k => k !== 'insignia'),
      ...app.personnel.extraDates,
    ])
      x[k] = $('extra-' + k).value.trim();
    for (const k of ['rewards', 'penalties']) x[k] = $('extra-' + k) ? Number($('extra-' + k).value) : (o?.[k] ?? 0);
    if (!o && !x.hireDate) x.hireDate = app.personnel.todayDate();
    const result = app.personnel.extras(x);
    for (const k of app.personnel.extraDates) {
      if (result[k] && result[k] > app.personnel.todayDate()) throw Error('人事日期不可晚於今天。');
    }
    for (const k of ['promotionDate', 'resignationDate', 'demotionDate']) {
      if (result.hireDate && result[k] && result[k] < result.hireDate)
        throw Error('升職、離職或降職日期不可早於入職日期。');
      if (
        k !== 'resignationDate' &&
        result.resignationDate &&
        result[k] &&
        result[k] > result.resignationDate
      )
        throw Error('升職或降職日期不可晚於離職日期。');
    }
    return result;
  }

  function officerModal(id) {
    const o = shared.data.officers.find(o => o.id === id);
    const membership = [...shared.data.departments].sort(deptSort).map((d, i) => {
      const m = o?.memberships.find(m => m.deptId === d.id);
      return `<div class="member-row"><label><input type="checkbox" data-member="${i}" ${m ? 'checked' : ''}>${esc(d.name)}</label><select data-role="${i}" aria-label="${esc(d.name)} 部門職位" ${m ? '' : 'disabled'}>${options('roles', m?.role)}</select></div>`;
    });
    const ds = [...shared.data.departments].sort(deptSort);
    openModal(
      'PERSONNEL / RECORD ENTRY',
      o ? '編輯警員' : '新增警員',
      `<label class="field">警員中文姓名<input id="oName" required maxlength="80" value="${esc(o?.name)}" placeholder="輸入中文姓名"></label><label class="field">英文簡稱<input id="oEnglishName" maxlength="100" value="${esc(o?.englishName)}" placeholder="例如：W.W. Liuli（選填）"></label><label class="field">警員編號<input id="oNumber" required inputmode="numeric" maxlength="20" value="${esc(o?.number)}" placeholder="例如：100"><span class="sub">限 100 至 999 的整數，警編不可重複。</span></label><label class="field">職位<select id="oRank">${options('ranks', o?.rank)}</select></label><div><span class="sub">警銜（依職位自動顯示）</span><div id="oInsignia" class="rank-preview">${app.core.rankInsignia(o?.rank ?? app.station.lowest('ranks'))}</div>${!o ? `<div class="locker-availability"><button type="button" id="showAvailableLockers" aria-expanded="false" aria-controls="availableLockers">顯示可用私人櫃號碼</button><div id="availableLockers" hidden></div></div>` : ''}</div><div><span class="sub">車輛資格（依階級自動判定）</span><div id="oVehicle" style="margin-top:5px">${app.core.vehicleQualification(o?.rank ?? app.station.lowest('ranks'))}</div></div>${o ? `<fieldset><legend>任職部門（可複選）</legend><p class="sub">勾選部門後，選擇對應的部門職位。</p>${membership.length ? membership.join('') : '<p class="sub">目前尚無部門，可先登記警員，之後再至部門管理新增。</p>'}</fieldset>` : ''}${profileFields(o)}`,
      () => {
        const name = $('oName').value.trim(),
          englishName = $('oEnglishName').value.trim(),
          number = $('oNumber').value.trim(),
          rank = Number($('oRank').value);
        if (!name) return fieldError('請輸入警員姓名。');
        if (rangeError('number', number)) return fieldError(rangeError('number', number));
        if (
          shared.data.officers.some(x => x.id !== id && identifierKey(x.number) === identifierKey(number))
        )
          return fieldError('此警編已存在（前導零不影響警編唯一性）。');
        const memberships = !o ? [] : ds.flatMap((d, i) =>
          document.querySelector(`[data-member="${i}"]`).checked
            ? [
                {
                  ...o?.memberships.find(m => m.deptId === d.id),
                  deptId: d.id,
                  role: Number(document.querySelector(`[data-role="${i}"]`).value),
                  note: o?.memberships.find(m => m.deptId === d.id)?.note ?? '',
                },
              ]
            : []
        );
        if (!app.station.assignable('ranks', rank, o?.rank) ||
          memberships.some(m => !app.station.assignable('roles', m.role, o?.memberships.find(x => x.deptId === m.deptId)?.role)))
          return fieldError('請選擇啟用中的階級與部門職位。');
        let profile;
        try {
          profile = readProfile(o);
        } catch (err) {
          return fieldError(err.message);
        }
        if (rangeError('locker', profile.locker)) return fieldError(rangeError('locker', profile.locker));
        if (lockerConflict(profile.locker, id, app.personnel.isFormer(profile)))
          return fieldError('此私人櫃號碼已由在職警員使用，請選擇其他號碼或留空。');
        const obj = {
          id: o?.id ?? uid(),
          name,
          englishName,
          number,
          rank,
          memberships,
          ...profile,
          addedAt: o ? app.personnel.normalizeAddedAt(o) : Date.now(),
        };
        obj.formerAt = app.personnel.isFormer(obj)
          ? o && app.personnel.isFormer(o)
            ? app.personnel.normalizeFormerAt(o)
            : Date.now()
          : null;
        app.personnel.applyRankChange(o, obj);
        const moved = o && app.personnel.isFormer(o) !== app.personnel.isFormer(obj);
        if (o) shared.data.officers[shared.data.officers.findIndex(x => x.id === id)] = obj;
        else shared.data.officers.push(obj);
        if (moved) {
          shared.active = app.personnel.isFormer(obj) ? 'former' : 'officers';
          shared.profileId = null;
          shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
        }
        commit(
          moved
            ? app.personnel.isFormer(obj)
              ? '已轉入離職／革職名冊'
              : '已恢復在職，並加回警員名冊'
            : o
              ? '已更新警員檔案'
              : '已新增警員檔案'
        );
      }
    );
    const availableButton = $('showAvailableLockers');
    if (availableButton) {
      const panel = $('availableLockers');
      availableButton.addEventListener('click', () => {
        if (!panel.hidden) {
          panel.hidden = true;
          availableButton.setAttribute('aria-expanded', 'false');
          availableButton.textContent = '顯示可用私人櫃號碼';
          return;
        }
        const numbers = availableLockerNumbers();
        const released = new Set(releasedLockerNumbers(numbers));
        panel.innerHTML = '<p class="sub">目前可用 ' + numbers.length + ' / 100 個 · 離職／革職釋出 ' + released.size + ' 個。點擊號碼可自動填入。</p>' +
          '<div class="locker-legend"><span>一般可用櫃號</span><span><i aria-hidden="true"></i>離職／革職釋出櫃號</span></div>' +
          (numbers.length ? '<div class="locker-number-grid">' + numbers.map(n => {
            const fromFormer = released.has(n);
            return '<button type="button" class="small' + (fromFormer ? ' locker-released' : '') +
              '" data-locker-number="' + n + '" aria-label="私人櫃號碼 ' + n +
              (fromFormer ? '（離職／革職釋出）' : '（可用）') + '"' +
              (fromFormer ? ' title="離職／革職釋出，目前可用"' : '') + '>' + n + '</button>';
          }).join('') + '</div>' : '<p class="error">目前沒有可用私人櫃號碼。</p>');
        panel.hidden = false;
        availableButton.setAttribute('aria-expanded', 'true');
        availableButton.textContent = '隱藏可用私人櫃號碼';
      });
      panel.addEventListener('click', e => {
        const button = e.target.closest('[data-locker-number]');
        if (!button) return;
        const value = button.dataset.lockerNumber;
        if (lockerConflict(value)) {
          availableButton.click();
          availableButton.click();
          return;
        }
        const input = $('extra-locker');
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
    }
    const restore = () => {
      $('extra-former').checked = false;
      $('extra-resignationDate').value = '';
      if ($('restoreHint')) $('restoreHint').textContent = '已設定恢復在職，請按儲存完成。';
    };
    $('restoreOfficer')?.addEventListener('click', restore);
    if (o && app.personnel.isFormer(o))
      $('extra-former').addEventListener('change', () => {
        if (!$('extra-former').checked) restore();
      });
    for (const [inputId, field, label] of [
      ['oNumber', 'number', '警員編號'],
      ['extra-locker', 'locker', '私人櫃號碼'],
    ]) {
      const input = $(inputId),
        msg = document.createElement('span');
      msg.className = 'duplicate-field-error';
      msg.setAttribute('aria-live', 'polite');
      input.insertAdjacentElement('afterend', msg);
      const check = () => {
        const k = identifierKey(input.value),
          conflict = k && (field === 'locker'
            ? lockerConflict(input.value, id, app.personnel.isFormer({
                former: $('extra-former').checked,
                resignationDate: $('extra-resignationDate').value
              }))
            : shared.data.officers.find(x => x.id !== id && identifierKey(x[field]) === k));
        const invalid = rangeError(field, input.value);
        msg.textContent = invalid || (conflict ? label + '已由 ' + conflict.name + ' 使用。' : '');
        input.setAttribute('aria-invalid', invalid || conflict ? 'true' : 'false');
      };
      input.addEventListener('input', check);
      if (field === 'locker') {
        $('extra-former').addEventListener('change', check);
        $('extra-resignationDate').addEventListener('input', check);
        $('restoreOfficer')?.addEventListener('click', check);
      }
      check();
    }
    $('oRank').addEventListener('change', () => {
      $('oVehicle').innerHTML = app.core.vehicleQualification(Number($('oRank').value));
      $('oInsignia').innerHTML = app.core.rankInsignia(Number($('oRank').value));
    });
    document
      .querySelectorAll('[data-member]')
      .forEach(c =>
        c.addEventListener(
          'change',
          () => (document.querySelector(`[data-role="${c.dataset.member}"]`).disabled = !c.checked)
        )
      );
  }

  function change(msg) {
    app.navigation.save();
    app.navigation.render();
    notify(msg);
  }

  renderOfficers = app.permissions.readonlyRender(renderOfficers, 'personnel');

  renderOfficerRows = app.permissions.readonlyRender(renderOfficerRows, 'personnel');

  function updateV78Legend() {
    const el = $('view').querySelector('.rank-highlight-legend');
    if (!el) return;
    const c = shared.systemConfig;
    const sw = (k, label) => `<span><i style="background:${c[k + '_color']}"></i>${label}</span>`;
    el.innerHTML =
      shared.active === 'former'
        ? sw('former', `近期離職／革職 · ${c.former_hours} 小時`)
        : sw('promotion', `近期升職 · ${c.promotion_hours} 小時`) +
          sw('demotion', `近期降職 · ${c.demotion_hours} 小時`) +
          sw('hire', `近期入職 · ${c.hire_hours} 小時`) +
          sw('mature', `最近一次升職已滿 ${c.mature_days} 天`) +
          `<span>台灣時間 00:00 起算；職位異動或離職即取消成熟高亮；近期升降職、入職優先。升降職誤調回復原日期的 48 小時規則不變。</span>`;
  }

  const renderOfficersV78 = renderOfficers;

  renderOfficers = function (...args) {
    const r = renderOfficersV78.apply(this, args);
    updateV78Legend();
    return r;
  };

  const renderOfficersV717 = renderOfficers;

  renderOfficers = function (...args) {
    const position = app.notices.noticePosition();
    const r = renderOfficersV717.apply(this, args);
    if (shared.active === 'officers' && !shared.profileId) {
      const c = shared.systemConfig;
      const panel = $('view').querySelector('.panel');
      if (panel) {
        const block = document.createElement('div');
        block.innerHTML = `<div class="settings"><h3 class="notice-heading">人事異動公告</h3><p class="sub">升降職公告從異動當日 00:00（台灣時間）起算，滿 48 小時下架。修改日期後依新日期重算。公告發布後 ${c.announcement_undo_hours} 小時內調回原職位會撤回，逾時另發公告。其他公告顯示 ${c.announcement_display_hours} 小時。最多顯示 100 則。</p><div id="v79AutoNotices" role="region" aria-label="人事異動公告，由舊到新" aria-live="polite"></div></div>`;
        panel.querySelector('.panel-head').after(block.firstElementChild);
        app.ticker.mount($('v79AutoNotices').parentElement);
        app.promotions.mountPromotionBar();
        void app.notices.refreshV79Notices(position);
      }
    }
    return r;
  };

  function bindEvents() {
    $('view').addEventListener('click', e => {
      const toggle = e.target.closest('.card-toggle');
      if (!toggle) return;
      const row = toggle.closest('tr');
      if (row.querySelector('.is-editing')) {
        notify('請先儲存或取消正在編輯的欄位。');
        return;
      }
      toggle.setAttribute('aria-expanded', String(row.classList.toggle('card-open')));
    });
    $('view').addEventListener('click', e => {
      const button = e.target.closest('[data-personnel-filter]');
      if (
        !button ||
        !canFilterPersonnel() ||
        shared.profileId ||
        !['officers', 'former'].includes(shared.active)
      )
        return;
      const key = button.dataset.personnelFilter;
      if (key === shared.personnelFilter || !personnelChoices().some(([k]) => k === key)) return;
      if (shared.quickEditor) {
        notify('請先儲存或取消正在編輯的欄位。');
        return;
      }
      shared.personnelFilter = key;
      const target = key === 'resigned' ? 'former' : key ? 'officers' : shared.active;
      if (shared.active !== target) {
        shared.active = target;
        shared.deptFilter = '';
        app.navigation.render();
        $('view').querySelector('[data-personnel-filter][aria-pressed="true"]')?.focus();
      } else {
        for (const item of button.parentElement.querySelectorAll('[data-personnel-filter]'))
          item.setAttribute('aria-pressed', String(item === button));
        renderOfficerRows();
      }
    });
    $('view').addEventListener('click', e => {
      const b = e.target.closest('.quick-edit');
      if (!b || !shared.isAdmin || shared.active !== 'officers' || shared.profileId) return;
      const node = b.closest('.roster-quick'),
        o = shared.data.officers.find(x => x.id === node.dataset.officer);
      if (o) quickFieldForm(node, o, node.dataset.field);
    });
  }

  return Object.freeze({
    identifierIssue,
    duplicateGroups,
    lockerConflict,
    availableLockerNumbers,
    releasedLockerNumbers,
    canFilterPersonnel,
    personnelFilterBar,
    renderOfficers,
    closeQuickEditor,
    renderOfficerRows,
    officerModal,
    updateV78Legend,
    bindEvents,
  });
};
