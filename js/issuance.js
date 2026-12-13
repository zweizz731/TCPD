/* TCPD-V7.48 */
'use strict';

// 領用表及人員勾選
const createIssuance = app => {
  const { shared } = app;
  const { ranks } = app.seeds;
  const { $, esc, uid, officerSort } = app.core;
  const { can } = app.permissions;
  const { empty, openModal, fieldError, commit } = app.navigation;

  // RP equipment issue register. One register per catalog item; officer identities are stable IDs.
  function validateIssues(list, officerIds) {
    if (list === undefined) return [];
    if (!Array.isArray(list)) throw Error('領用裝備資料格式無效。');
    const ids = new Set(),
      items = new Set();
    return list.map(r => {
      if (
        !r ||
        typeof r.id !== 'string' ||
        !r.id ||
        r.id.length > 100 ||
        ids.has(r.id) ||
        typeof r.itemId !== 'string' ||
        !r.itemId ||
        r.itemId.length > 100 ||
        items.has(r.itemId) ||
        typeof r.itemName !== 'string' ||
        !r.itemName.trim() ||
        r.itemName.length > 100 ||
        !Array.isArray(r.officerIds) ||
        new Set(r.officerIds).size !== r.officerIds.length ||
        r.officerIds.some(id => typeof id !== 'string' || !officerIds.has(id))
      )
        throw Error('領用裝備紀錄無效或重複。');
      ids.add(r.id);
      items.add(r.itemId);
      return {
        id: r.id,
        itemId: r.itemId,
        itemName: r.itemName.trim(),
        category: app.equipment.equipmentCategory({ name: r.itemName, category: r.category }),
        officerIds: r.officerIds.slice(),
      };
    });
  }

  function issueVisible(o) {
    return o.rank >= 4;
  }

  function issueEligible(o) {
    return !app.personnel.isFormer(o) && issueVisible(o);
  }

  function renderIssues() {
    const category = esc(app.equipment.issueCategoryName());
    const records = shared.data.equipmentIssues.filter(app.equipment.isWeaponIssue);
    const issuedCount = records.reduce(
      (n, r) => n + shared.data.officers.filter(o => r.officerIds.includes(o.id) && issueVisible(o)).length,
      0
    );
    $('view').innerHTML =
      `<section class="panel"><div class="panel-head"><div><div class="eyebrow">ISSUE REGISTER / TCPD</div><h2>警員領用裝備表</h2></div><span class="sortnote">${records.length} 項裝備 · ${issuedCount} 筆領用紀錄</span></div><div class="issue-list">${
        records.length
          ? records
              .map(r => {
                const item = shared.data.equipmentItems.find(x => x.id === r.itemId),
                  officers = shared.data.officers
                    .filter(o => r.officerIds.includes(o.id) && issueVisible(o))
                    .sort(officerSort);
                return `<article class="issue-card"><div class="issue-card-head"><div class="equip-label">${item ? app.equipment.equipmentImage(item) : ''}<div><h3>${esc(item?.name ?? r.itemName)}</h3>${!item ? '<span class="sub record-category">物品已自裝備清單移除 · 保留原領用紀錄</span>' : ''}</div></div><div class="actions"><span class="issue-count">已領用 ${officers.length} 人</span>${shared.isAdmin ? `<button class="small" data-action="issue-edit" data-id="${esc(r.id)}">編輯領用表</button><button class="small danger" data-action="issue-delete" data-id="${esc(r.id)}">刪除表格</button>` : ''}</div></div>${officers.length ? `<div class="table-wrap"><table><thead><tr><th>警員姓名</th><th>警員編號</th><th>職位</th></tr></thead><tbody>${officers.map(o => `<tr><td><strong>${esc(o.name)}</strong>${app.personnel.englishNameLine(o)}${app.personnel.isFormer(o) ? '<span class="issue-former">離職／革職</span>' : ''}</td><td class="idtext">${esc(o.number)}</td><td>${esc(ranks[o.rank][0])}<span class="english">${esc(ranks[o.rank][1])}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="issue-empty">目前無已領用警員。</p>'}</article>`;
              })
              .join('')
          : empty(
              '尚未建立領用表',
              `僅「${category}」可建立領用名冊，僅顯示已勾選的人員。`,
              shared.isAdmin ? 'issue-add' : null,
              '＋ 新增領用表'
            )
      }</div><div class="panel-foot"><span>TCPD / RP EQUIPMENT ISSUE</span><span>${category}限定 · 警督（含）以下在職警員 · 依職位及警編排列</span></div></section>`;
  }

  function issueSearchText(value) {
    return value.normalize('NFKC').trim().toLowerCase();
  }

  function bindIssuePicker() {
    const picker = $('issuePicker'),
      search = $('issueSearch'),
      clear = $('issueClear'),
      all = $('issueAll'),
      none = $('issueNone');
    const groups = [...picker.querySelectorAll('[data-issue-group]')].map(section => ({
      section,
      count: section.querySelector('[data-issue-count]'),
      rows: [...section.querySelectorAll('.issue-choice')].map(row => ({
        row,
        box: row.querySelector('[data-issue-officer]'),
        active: section.dataset.issueGroup === 'active',
      })),
    }));
    const rows = groups.flatMap(group => group.rows);
    // 搜尋只隱藏不符合的列，保留其他搜尋結果已勾選的警員。
    function updateSelection() {
      $('issueSelectedCount').textContent = `已勾選 ${rows.filter(x => x.box.checked).length} 人`;
      all.disabled = !rows.some(x => !x.row.hidden && x.active && !x.box.checked);
      none.disabled = !rows.some(x => !x.row.hidden && x.box.checked);
    }
    function filterRows() {
      const query = issueSearchText(search.value),
        terms = query.split(/\s+/);
      let total = 0;
      for (const { section, count, rows } of groups) {
        let matches = 0;
        for (const { row } of rows) {
          row.hidden = !terms.every(term => row.dataset.issueSearch.includes(term));
          if (!row.hidden) matches++;
        }
        section.hidden = !matches;
        count.textContent = matches;
        total += matches;
      }
      $('issueMatchCount').textContent = query ? `符合搜尋條件 · ${total} 人` : `共 ${total} 人`;
      $('issueNoResults').hidden = total > 0;
      $('issueNoResults').textContent = query
        ? '查無符合的警員，請更換姓名或警編。'
        : '目前沒有符合職位的在職警員。';
      all.textContent = query ? '勾選符合的在職警員' : '全選在職警員';
      none.textContent = query ? '取消勾選搜尋結果' : '取消全部勾選';
      clear.disabled = !search.value;
      picker.scrollTop = 0;
      updateSelection();
    }
    function selectVisible(checked) {
      for (const { row, box, active } of rows)
        if (!row.hidden && (!checked || active)) box.checked = checked;
      updateSelection();
    }
    search.oninput = filterRows;
    search.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) e.preventDefault();
    };
    clear.onclick = () => {
      search.value = '';
      filterRows();
      search.focus();
    };
    all.onclick = () => selectVisible(true);
    none.onclick = () => selectVisible(false);
    picker.onchange = updateSelection;
    filterRows();
  }

  function issueModal(id) {
    if (!can('issuance')) return;
    const epoch = shared.accessEpoch,
      r = shared.data.equipmentIssues.find(x => x.id === id);
    if (id && (!r || !app.equipment.isWeaponIssue(r))) return;
    const category = app.equipment.issueCategoryName();
    const used = new Set(shared.data.equipmentIssues.filter(x => x.id !== id).map(x => x.itemId));
    const items = shared.data.equipmentItems.filter(x => app.equipment.isWeaponItem(x) && !used.has(x.id));
    if (!r && !items.length) {
      openModal(
        'ISSUE / RECORD ENTRY',
        '新增領用表',
        `<p>「${esc(category)}」沒有可新增的裝備。請先至警用裝備清單新增或分類物品，或編輯現有領用表。</p>`,
        () => $('modal').close(),
        '關閉'
      );
      return;
    }
    const hiddenIds = (r?.officerIds ?? []).filter(oid =>
      shared.data.officers.some(o => o.id === oid && !issueVisible(o))
    );
    const selected = new Set((r?.officerIds ?? []).filter(oid => !hiddenIds.includes(oid)));
    const eligible = shared.data.officers.filter(issueEligible).sort(officerSort);
    const prior = shared.data.officers
      .filter(o => selected.has(o.id) && !issueEligible(o))
      .sort(officerSort);
    const choice = o =>
      `<label class="issue-choice" data-issue-search="${esc(issueSearchText([app.personnel.fullName(o), o.number, ranks[o.rank][0]].join(' ')))}"><input type="checkbox" data-issue-officer value="${esc(o.id)}" ${selected.has(o.id) ? 'checked' : ''}><span class="idtext">${esc(o.number)}</span><span class="issue-person"><strong>${esc(o.name)}</strong>${app.personnel.englishNameLine(o)}</span><span class="issue-rank">${esc(ranks[o.rank][0])}${app.personnel.isFormer(o) ? '<br>已離職' : ''}</span></label>`;
    const group = (kind, title, list) =>
      `<section data-issue-group="${kind}"><div class="issue-picker-title">${title} · <span data-issue-count></span> 人</div>${list.map(choice).join('')}</section>`;
    const current = r?.itemId ?? items[0]?.id;
    const missing = r && !items.some(x => x.id === current);
    openModal(
      'ISSUE / RECORD ENTRY',
      r ? '編輯領用表' : '新增領用表',
      `<label class="field">領用裝備（僅「${esc(category)}」）<select id="issueItem" required>${missing ? `<option value="${esc(r.itemId)}" selected>${esc(r.itemName)}（原裝備已移除）</option>` : ''}${items.map(x => `<option value="${esc(x.id)}" ${x.id === current ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><div class="issue-item-preview" id="issuePreview"></div>
 <div class="split"><label for="issueSearch"><strong>搜尋領用警員</strong></label><span class="issue-count" id="issueSelectedCount" aria-live="polite"></span></div>
 <div class="issue-searchbar">
  <input id="issueSearch" placeholder="警員姓名、英文簡稱或警編" autocomplete="off" aria-controls="issuePicker">
  <button type="button" class="small" id="issueClear">清除搜尋</button>
 </div>
 <div class="issue-controls">
  <span id="issueMatchCount" role="status"></span>
  <button type="button" class="small" id="issueAll"></button>
  <button type="button" class="small" id="issueNone"></button>
 </div>
 <div class="issue-picker" id="issuePicker">
  ${group('active', '可領用在職警員（警督含以下）', eligible)}
  ${prior.length ? group('prior', '原已領用，狀態已變更', prior) : ''}
  <div id="issueNoResults" hidden></div>
 </div>
 <p class="sub">可分次搜尋並勾選警員，清除搜尋會保留勾選。儲存後可點「編輯領用表」調整名單。</p>
 ${hiddenIds.length ? `<p class="sub">另有 ${hiddenIds.length} 筆警監以上的既有領用紀錄已隱藏，儲存時仍會保留。</p>` : ''}`,
      () => {
        if (!can('issuance') || epoch !== shared.accessEpoch) return;
        const itemId = $('issueItem').value,
          item = shared.data.equipmentItems.find(x => x.id === itemId);
        if (
          item
            ? !app.equipment.isWeaponItem(item)
            : !r || r.itemId !== itemId || !app.equipment.isWeaponIssue(r)
        )
          return fieldError(`請選擇「${category}」的裝備。`);
        if (shared.data.equipmentIssues.some(x => x.id !== id && x.itemId === itemId))
          return fieldError('此裝備已建立領用表。');
        const officerIds = [...$('issuePicker').querySelectorAll('[data-issue-officer]:checked')]
          .map(b => b.value)
          .filter(oid =>
            shared.data.officers.some(o => o.id === oid && (issueEligible(o) || selected.has(oid)))
          );
        const entry = {
          id: r?.id ?? uid(),
          itemId,
          itemName: item?.name ?? r.itemName,
          category: 'weapon',
          officerIds: [...new Set([...hiddenIds, ...officerIds])],
        };
        if (r) Object.assign(r, entry);
        else shared.data.equipmentIssues.push(entry);
        commit(r ? '已更新領用紀錄' : '已新增領用表');
      },
      r ? '儲存變更' : '儲存'
    );
    const preview = () => {
      const item = shared.data.equipmentItems.find(x => x.id === $('issueItem').value);
      $('issuePreview').innerHTML = item
        ? `${item.image ? `<img src="${esc(item.image)}" alt="">` : ''}<strong>${esc(item.name)}</strong>`
        : '<span class="sub">原裝備已移除，保留領用紀錄。</span>';
    };
    $('issueItem').onchange = preview;
    preview();
    bindIssuePicker();
  }

  renderIssues = app.permissions.readonlyRender(renderIssues, 'issuance');

  return Object.freeze({ validateIssues, renderIssues, issueModal });
};
