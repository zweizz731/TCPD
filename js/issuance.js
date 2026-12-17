/* TCPD-V7.92 */
'use strict';

// 領用或兌換裝備表及人員勾選
const createIssuance = app => {
  const { shared } = app;
  const { ranks } = app.station;
  const { $, esc, uid, officerSort } = app.core;
  const { can } = app.permissions;
  const { empty, openModal, confirmModal, fieldError, commit } = app.navigation;

  // 兌換表的物品識別碼與表格綁定，改名不影響裝備清單或其他表格。
  const exchangeId = id => 'exchange:' + id;
  const isExchange = r => r.category === 'other' && r.itemId === exchangeId(r.id);
  const visibleRegister = r => isExchange(r) || app.equipment.isWeaponIssue(r);
  const registerTitle = r => isExchange(r) ? '物品兌換表' : '領用表';
  const validQuantity = n => Number.isSafeInteger(n) && n > 0;
  // 舊表只有勾選名單，未記載數量的警員按每人一件計算。
  const quantityOf = (r, id) => Object.hasOwn(r?.quantities ?? {}, id) ? r.quantities[id] : 1;

  function validateIssues(list, officerIds) {
    if (list === undefined) return [];
    if (!Array.isArray(list)) throw Error('領用或兌換資料格式無效。');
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
        throw Error('領用或兌換紀錄無效或重複。');
      ids.add(r.id);
      items.add(r.itemId);
      const record = {
        id: r.id,
        itemId: r.itemId,
        itemName: r.itemName.trim(),
        category: app.equipment.equipmentCategory({ name: r.itemName, category: r.category }),
        officerIds: r.officerIds.slice(),
      };
      if (r.quantities !== undefined) {
        if (!r.quantities || typeof r.quantities !== 'object' || Array.isArray(r.quantities))
          throw Error('領用或兌換數量格式無效。');
        const entries = Object.entries(r.quantities);
        if (entries.some(([id, n]) => !r.officerIds.includes(id) || !validQuantity(n)))
          throw Error('領用或兌換數量須對應已登記的警員，且為正整數。');
        record.quantities = Object.fromEntries(entries);
      }
      return record;
    });
  }

  function issueVisible(o) {
    return o.rank >= 4;
  }

  function issueEligible(o) {
    return !app.personnel.isFormer(o) && issueVisible(o);
  }

  function issueCard(r, officers) {
    const exchange = isExchange(r);
    const item = exchange ? null : shared.data.equipmentItems.find(x => x.id === r.itemId);
    const label = exchange ? '兌換' : '領用';
    const total = officers.reduce((sum, o) => sum + BigInt(quantityOf(r, o.id)), 0n);
    const heading = `<h3${exchange ? ' class="exchange-name"' : ''}>${esc(item?.name ?? r.itemName)}</h3>${
      !exchange && !item ? '<span class="sub record-category">物品已自裝備清單移除 · 保留原領用紀錄</span>' : ''
    }`;
    const rows = officers.map(o => `<tr>
      <td><strong>${esc(o.name)}</strong>${app.personnel.englishNameLine(o)}${app.personnel.isFormer(o) ? '<span class="issue-former">離職／革職</span>' : ''}</td>
      <td class="idtext">${esc(o.number)}</td>
      <td class="issue-amount">${quantityOf(r, o.id)}</td>
      <td>${esc(ranks[o.rank][0])}<span class="english">${esc(ranks[o.rank][1])}</span></td>
    </tr>`).join('');
    return `<article class="issue-card">
      <div class="issue-card-head">
        <div class="equip-label">${item ? app.equipment.equipmentImage(item) : ''}<div>${heading}</div></div>
        <div class="actions"><div class="issue-summary"><span class="issue-count">已${label} ${officers.length} 人</span><span class="issue-total">共 ${total} 件</span></div>
          ${shared.isAdmin ? `<button class="small" data-action="issue-edit" data-id="${esc(r.id)}">編輯${label}表</button><button class="small danger" data-action="issue-delete" data-id="${esc(r.id)}">刪除表格</button>` : ''}
        </div>
      </div>
      ${rows ? `<div class="table-wrap"><table><thead><tr><th>警員姓名</th><th>警員編號</th><th class="issue-amount">數量</th><th>職位</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<p class="issue-empty">目前無已${label}警員。</p>`}
    </article>`;
  }

  function issueGroup(kind, records) {
    if (!records.length) return '';
    let count = 0;
    // 新增紀錄依序附加至原始陣列，編輯維持原位置；僅反轉顯示順序，不改動儲存資料。
    const cards = records.slice().reverse().map(r => {
      const officers = shared.data.officers
        .filter(o => r.officerIds.includes(o.id) && issueVisible(o))
        .sort(officerSort);
      count += officers.length;
      return issueCard(r, officers);
    });
    return `<section class="issue-group" data-register="${kind}" aria-labelledby="${kind}Heading">
      <div class="issue-group-head">
        <h2 id="${kind}Heading">${registerTitle(records[0])}</h2>
        <span class="sortnote">${records.length} 張表格 · ${count} 筆紀錄</span>
      </div>
      ${cards.join('')}
    </section>`;
  }

  function renderIssues() {
    // 依建立方式分組，輸入與清單同名的物品仍是兌換表。
    const issued = [], exchanged = [];
    for (const record of shared.data.equipmentIssues) {
      if (isExchange(record)) exchanged.push(record);
      else if (app.equipment.isWeaponIssue(record)) issued.push(record);
    }
    const groups = issueGroup('issue', issued) + issueGroup('exchange', exchanged);
    $('view').innerHTML = `<div class="issue-list">${groups || empty('尚未建立表格',
      shared.isAdmin ? '選擇領用裝備，或輸入兌換物品名稱。' : '',
      shared.isAdmin ? 'issue-add' : null, '＋ 新增表格')}</div>`;
  }

  function removeIssue(id) {
    if (!can('issuance')) return;
    const record = shared.data.equipmentIssues.find(r => r.id === id);
    if (!record || !visibleRegister(record)) return;
    const title = registerTitle(record);
    const epoch = shared.accessEpoch;
    const item = shared.data.equipmentItems.find(x => x.id === record.itemId);
    confirmModal('刪除' + title, `確定刪除「${item?.name ?? record.itemName}」的${title}？不會刪除警員或裝備檔案。`, () => {
      if (!can('issuance') || epoch !== shared.accessEpoch) return;
      shared.data.equipmentIssues = shared.data.equipmentIssues.filter(r => r.id !== id);
      commit('已刪除' + title);
    });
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
        input: row.querySelector('[data-issue-qty]'),
        active: section.dataset.issueGroup === 'active',
      })),
    }));
    const rows = groups.flatMap(group => group.rows);
    const quantityError = '數量請填寫 1 以上的整數。';
    function readQuantity(input) {
      const value = input.value.normalize('NFKC').trim();
      return /^\d+$/.test(value) && validQuantity(Number(value)) ? Number(value) : null;
    }
    // 搜尋只隱藏不符合的列，合計仍包含其他搜尋結果已勾選的警員。
    function updateSelection() {
      let count = 0, total = 0n, invalid = false;
      for (const { box, input } of rows) {
        input.disabled = !box.checked;
        const n = box.checked ? readQuantity(input) : 0;
        input.setAttribute('aria-invalid', String(n === null));
        if (box.checked) count++;
        if (n === null) invalid = true;
        else total += BigInt(n);
      }
      $('issueSelectedCount').textContent = `已勾選 ${count} 人`;
      $('issueSelectedTotal').textContent = invalid ? '請確認數量' : `共 ${total} 件`;
      if (!invalid && $('formError')?.textContent === quantityError) $('formError').hidden = true;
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
    picker.oninput = updateSelection;
    filterRows();
    return () => {
      const selected = new Map();
      for (const { box, input, row } of rows) {
        if (!box.checked) continue;
        const n = readQuantity(input);
        if (n === null) {
          if (row.hidden) clear.click();
          input.focus();
          input.scrollIntoView({ block: 'center' });
          return fieldError(quantityError);
        }
        selected.set(box.value, n);
      }
      return selected;
    };
  }

  function issueModal(id) {
    if (!can('issuance')) return;
    const epoch = shared.accessEpoch,
      r = shared.data.equipmentIssues.find(x => x.id === id);
    if (id && (!r || !visibleRegister(r))) return;
    const exchange = r && isExchange(r);
    const category = app.equipment.issueCategoryName();
    const used = new Set(shared.data.equipmentIssues.filter(x => x.id !== id).map(x => x.itemId));
    const items = shared.data.equipmentItems.filter(x => app.equipment.isWeaponItem(x) && !used.has(x.id));
    const hasCatalog = !exchange && (!!r || items.length > 0);
    const hiddenIds = (r?.officerIds ?? []).filter(oid =>
      shared.data.officers.some(o => o.id === oid && !issueVisible(o))
    );
    const selected = new Set((r?.officerIds ?? []).filter(oid => !hiddenIds.includes(oid)));
    const eligible = shared.data.officers.filter(issueEligible).sort(officerSort);
    const prior = shared.data.officers
      .filter(o => selected.has(o.id) && !issueEligible(o))
      .sort(officerSort);
    const choice = o =>
      `<div class="issue-choice" data-issue-search="${esc(issueSearchText([app.personnel.fullName(o), o.number, ranks[o.rank][0]].join(' ')))}">
        <label class="issue-selector"><input type="checkbox" data-issue-officer value="${esc(o.id)}" ${selected.has(o.id) ? 'checked' : ''}>
          <span class="idtext">${esc(o.number)}</span><span class="issue-person"><strong>${esc(o.name)}</strong>${app.personnel.englishNameLine(o)}</span>
          <span class="issue-rank">${esc(ranks[o.rank][0])}${app.personnel.isFormer(o) ? '<br>已離職' : ''}</span>
        </label>
        <label class="issue-qty">數量<input data-issue-qty type="text" inputmode="numeric" autocomplete="off" aria-label="${esc(o.number)} ${esc(o.name)} 數量" value="${quantityOf(r, o.id)}"></label>
      </div>`;
    const group = (kind, title, list) =>
      `<section data-issue-group="${kind}"><div class="issue-picker-title">${title} · <span data-issue-count></span> 人</div>${list.map(choice).join('')}</section>`;
    const current = r?.itemId ?? items[0]?.id;
    const missing = r && !items.some(x => x.id === current);
    const title = r ? '編輯' + registerTitle(r) : hasCatalog ? '新增領用表' : '新增物品兌換表';
    const catalogField = hasCatalog ? `<label class="field">領用裝備（${esc(category)}）
      <select id="issueItem" required>
        ${missing ? `<option value="${esc(r.itemId)}" selected>${esc(r.itemName)}（原裝備已移除）</option>` : ''}
        ${items.map(x => `<option value="${esc(x.id)}" ${x.id === current ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
      </select></label>` : '';
    const exchangeField = !r || exchange ? `<label class="field">兌換物品名稱
      <input id="exchangeName" maxlength="100" autocomplete="off" ${hasCatalog ? '' : 'required'}
        value="${exchange ? esc(r.itemName) : ''}" placeholder="輸入兌換物品名稱">
    </label>` : '';
    openModal(
      'ISSUE & EXCHANGE / RECORD ENTRY',
      title,
      `<div class="issue-fields">${catalogField}${exchangeField}</div>
 ${!r ? `<p class="sub">${hasCatalog ? '從清單選擇裝備會建立領用表。手動輸入名稱則建立物品兌換表。' : '目前沒有可選的領用裝備，輸入物品名稱即可建立兌換表。'}</p>` : ''}
 ${hasCatalog ? '<div class="issue-item-preview" id="issuePreview"></div>' : ''}
 <div class="split"><label for="issueSearch"><strong>搜尋警員</strong></label><div class="issue-summary" aria-live="polite"><span class="issue-count" id="issueSelectedCount"></span><span class="issue-total" id="issueSelectedTotal"></span></div></div>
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
  ${group('active', '在職警員（警督含以下）', eligible)}
  ${prior.length ? group('prior', '原已登記，狀態已變更', prior) : ''}
  <div id="issueNoResults" hidden></div>
 </div>
 <p class="sub">勾選後可填寫數量，預設為 1，請輸入正整數。切換搜尋會保留勾選與數量。</p>
 ${hiddenIds.length ? `<p class="sub">另有 ${hiddenIds.length} 筆警監以上的既有紀錄已隱藏，儲存時仍會保留。</p>` : ''}`,
      () => {
        if (!can('issuance') || epoch !== shared.accessEpoch) return;
        const name = $('exchangeName')?.value.trim() || '';
        if (!name && !hasCatalog) return fieldError('請輸入兌換物品名稱。');
        if (name.length > 100) return fieldError('物品名稱最多 100 字。');
        const recordId = r?.id ?? uid();
        const itemId = name ? exchangeId(recordId) : $('issueItem').value;
        const item = shared.data.equipmentItems.find(x => x.id === itemId);
        if (!name && (item ? !app.equipment.isWeaponItem(item) : !r || r.itemId !== itemId))
          return fieldError(`請選擇「${category}」的裝備。`);
        if (shared.data.equipmentIssues.some(x => x.id !== id && x.itemId === itemId))
          return fieldError('此裝備已建立領用表。');
        const amounts = readSelection();
        if (!amounts) return;
        for (const oid of amounts.keys()) {
          if (!shared.data.officers.some(o => o.id === oid && (issueEligible(o) || selected.has(oid))))
            amounts.delete(oid);
        }
        for (const oid of hiddenIds) amounts.set(oid, quantityOf(r, oid));
        const entry = {
          id: recordId,
          itemId,
          itemName: name || (item?.name ?? r.itemName),
          category: name ? 'other' : 'weapon',
          officerIds: [...amounts.keys()],
          quantities: Object.fromEntries(amounts),
        };
        if (r) Object.assign(r, entry);
        else shared.data.equipmentIssues.push(entry);
        commit((r ? '已更新' : '已新增') + registerTitle(entry));
      },
      r ? '儲存變更' : '儲存'
    );
    const select = $('issueItem'), input = $('exchangeName');
    function preview() {
      const useName = !!input?.value.trim();
      if (!r) $('modalTitle').textContent = useName ? '新增物品兌換表' : title;
      if (!select) return;
      select.disabled = useName;
      const panel = $('issuePreview');
      panel.hidden = useName;
      if (useName) return;
      const item = shared.data.equipmentItems.find(x => x.id === select.value);
      panel.innerHTML = item
        ? `${item.image ? `<img src="${esc(item.image)}" alt="">` : ''}<strong>${esc(item.name)}</strong>`
        : '<span class="sub">原裝備已移除，保留領用紀錄。</span>';
    }
    if (select) select.onchange = preview;
    if (input) input.oninput = preview;
    preview();
    const readSelection = bindIssuePicker();
  }

  renderIssues = app.permissions.readonlyRender(renderIssues, 'issuance');

  return Object.freeze({ validateIssues, renderIssues, issueModal, removeIssue });
};
