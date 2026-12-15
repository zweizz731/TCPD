/* TCPD-V7.62 */
'use strict';

// 裝備清單、分類與資格表
const createEquipment = app => {
  const { shared } = app;
  const { ranks } = app.seeds;
  const { $, esc, uid } = app.core;
  const { can } = app.permissions;
  const { openModal, fieldError, commit } = app.navigation;

  function seedEquipment(x) {
    if (x.equipmentCatalogAdded === true) return false;
    const names = new Set(x.equipmentItems.map(i => i.name.trim().toLowerCase())),
      ids = new Set(x.equipmentItems.map(i => i.id));
    for (const item of app.seeds.EQUIPMENT_CATALOG) {
      if (names.has(item.name.toLowerCase())) continue;
      let id = item.id;
      if (ids.has(id)) id = uid();
      x.equipmentItems.push({
        id,
        name: item.name,
        image: item.image,
        category: defaultItemCategory(item),
      });
      names.add(item.name.toLowerCase());
      ids.add(id);
    }
    x.equipmentCatalogAdded = true;
    return true;
  }

  // Preserve previous numeric identifiers so older backups cannot be misinterpreted.
  const equipmentRanks = [
    ...ranks.slice(0, 11),
    ['一級警員以上可購買的物品', 'Police Officer I and Above'],
    ['見習警員可購買的物品', 'Police Academy Cadet'],
    ['不限階級／按需購買', 'All Ranks / As Needed'],
    ['SRT 部門可購裝備清單', 'SRT Equipment'],
    ['SWAT 部門可購裝備清單', 'SWAT Equipment'],
    ['禁止購買', 'Prohibited Purchases'],
  ];

  function ruleLabel(rank) {
    const entry = app.station?.ranks[rank];
    if (!entry || rank > 12 || (entry[0] === ranks[rank][0] && entry[1] === ranks[rank][1]))
      return equipmentRanks[rank];
    if (rank < 11) return entry;
    return [entry[0] + (rank === 11 ? '以上' : '') + '可購買的物品', entry[1] + (rank === 11 ? ' and Above' : '')];
  }

  const equipmentUnrestrictedRank = 13,
    equipmentProhibitedRank = 16;

  const equipmentRuleGroups = [
    { key: 'general', ranks: [12, 11, 13] },
    { key: 'department', ranks: [14, 15] },
    { key: 'prohibited', ranks: [16] },
  ];
  const equipmentRuleOrder = equipmentRuleGroups.flatMap(group => group.ranks);

  const isEquipmentRuleRank = rank => equipmentRuleOrder.includes(rank);

  const equipmentRuleOptions = selected =>
    equipmentRuleOrder
      .map(
        rank =>
          `<option value="${rank}" ${rank === selected ? 'selected' : ''}>${esc(ruleLabel(rank)[0])} · ${esc(ruleLabel(rank)[1])}</option>`
      )
      .join('');

  function inferEquipmentCategory(name) {
    return ['伸縮警棍', '左輪.38', 'MP5-SD FM', 'M4', '布袋彈槍'].some(
      n =>
        n.toLowerCase() ===
        String(name ?? '')
          .trim()
          .toLowerCase()
    )
      ? 'weapon'
      : 'other';
  }

  const defaultEquipmentCategories = [
    { id: 'weapon', name: '武器類' },
    { id: 'protection', name: '防護類' },
    { id: 'ammo', name: '子彈類' },
    { id: 'other', name: '其他道具' },
  ];

  shared.equipmentFilter = 'all';

  // 預設分類沿用固定 ID，改名時只在原有類別清單記錄新名稱，保留原順序與物品歸屬。
  function equipmentCategories(stored = shared.data.equipmentCategories ?? []) {
    const categories = new Map(defaultEquipmentCategories.map(c => [c.id, c]));
    for (const c of stored) categories.set(c.id, c);
    return [...categories.values()];
  }

  const issueCategoryName = () => equipmentCategories().find(c => c.id === 'weapon').name;

  const equipmentNameKey = v => v.normalize('NFKC').trim().toLowerCase();

  const validCategoryId = id =>
    defaultEquipmentCategories.some(c => c.id === id) ||
    (typeof id === 'string' && /^eq-[a-z0-9-]{1,90}$/i.test(id));

  function equipmentCategory(item) {
    const key = item?.category;
    return validCategoryId(key) ? key : inferEquipmentCategory(item?.name);
  }

  function defaultItemCategory(item) {
    const key = equipmentCategory(item);
    if (key !== 'other') return key;
    const text = String(item?.name ?? '').trim();
    if (/防彈衣|防弹衣/.test(text)) return 'protection';
    if (/子彈|子弹|彈藥|弹药|[彈弹]$/.test(text)) return 'ammo';
    return 'other';
  }

  // 舊版的 other 是未分類。新版已選定的「其他道具」不隨名稱自動變更。
  const itemCategoryId = item =>
    shared.data.equipmentCategories === undefined ? defaultItemCategory(item) : equipmentCategory(item);

  // 子彈依分類識別，不受分類改名影響。禁止購買資格仍優先。
  const isAmmoItem = (item, legacy = shared.data.equipmentCategories === undefined) =>
    !!item && (legacy ? defaultItemCategory(item) : equipmentCategory(item)) === 'ammo';

  function withEquipmentCategories(state) {
    if (state.equipmentCategories !== undefined) return state;
    return {
      ...state,
      equipmentCategories: [],
      equipmentItems: state.equipmentItems.map(item => ({ ...item, category: defaultItemCategory(item) })),
    };
  }

  function validateEquipmentCategories(list) {
    if (!Array.isArray(list)) throw Error('裝備類別格式無效。');
    const ids = new Set();
    const stored = list.map(c => {
      const name = typeof c?.name === 'string' ? c.name.trim() : '';
      if (!validCategoryId(c?.id) || ids.has(c.id) || !name || name.length > 24)
        throw Error('裝備類別無效或重複，請使用 1 至 24 字的名稱。');
      ids.add(c.id);
      return { id: c.id, name };
    });
    const names = new Set(['全部']);
    for (const c of equipmentCategories(stored)) {
      const key = equipmentNameKey(c.name);
      if (!key || names.has(key)) throw Error('裝備類別名稱無效或重複。');
      names.add(key);
    }
    return stored;
  }

  function isWeaponItem(item) {
    return !!item && equipmentCategory(item) === 'weapon';
  }

  function isWeaponIssue(record) {
    const item = shared.data.equipmentItems.find(x => x.id === record.itemId);
    return item
      ? isWeaponItem(item)
      : equipmentCategory({ name: record.itemName, category: record.category }) === 'weapon';
  }

  function validateEquipment(items, rules, categories) {
    const stored = categories === undefined ? undefined : validateEquipmentCategories(categories);
    const categoryIds = new Set(equipmentCategories(stored ?? []).map(c => c.id));
    items = items ?? [];
    rules = rules ?? [];
    if (!Array.isArray(items) || !Array.isArray(rules)) throw Error('裝備資料格式無效。');
    const ids = new Set(),
      names = new Set(),
      ruleIds = new Set();
    const validId = v => typeof v === 'string' && v.length > 0 && v.length <= 100;
    const equipmentItems = items.map(x => {
      if (
        !x ||
        !validId(x.id) ||
        ids.has(x.id) ||
        typeof x.name !== 'string' ||
        !x.name.trim() ||
        x.name.length > 100 ||
        names.has(x.name.trim().toLowerCase())
      )
        throw Error('裝備物品無效或重複。');
      ids.add(x.id);
      names.add(x.name.trim().toLowerCase());
      const category = equipmentCategory(x);
      if (!categoryIds.has(category)) throw Error('物品類別不存在，請先更新相關物品。');
      return {
        id: x.id,
        name: x.name.trim(),
        category,
        image: app.catalog.catalogImageValue(
          x.image ?? app.seeds.EQUIPMENT_CATALOG.find(i => i.id === x.id || i.name === x.name)?.image ?? ''
        ),
      };
    });
    const itemsById = new Map(equipmentItems.map(item => [item.id, item]));
    const equipmentRules = rules
      .map(x => {
        if (
          !x ||
          !validId(x.id) ||
          ruleIds.has(x.id) ||
          !Number.isInteger(x.rank) ||
          x.rank < 0 ||
          x.rank >= equipmentRanks.length ||
          !Array.isArray(x.itemIds) ||
          new Set(x.itemIds).size !== x.itemIds.length ||
          x.itemIds.some(id => !ids.has(id))
        )
          throw Error('裝備資格表格式無效。');
        ruleIds.add(x.id);
        const quantities = Object.fromEntries(
          x.itemIds.map(id => {
            const q = Object.hasOwn(x.quantities ?? {}, id)
              ? x.quantities[id]
              : x.rank === equipmentUnrestrictedRank
                ? null
                : 1;
            if (x.rank === equipmentProhibitedRank || (q === null && (x.rank === equipmentUnrestrictedRank || isAmmoItem(itemsById.get(id), stored === undefined))))
              return [id, null];
            if (!Number.isSafeInteger(q) || q < 1) throw Error('物品數量必須為正整數。');
            return [id, q];
          })
        );
        return { id: x.id, rank: x.rank, itemIds: x.itemIds.slice(), quantities };
      })
      .filter(x => isEquipmentRuleRank(x.rank));
    return {
      equipmentItems,
      equipmentRules,
      ...(stored === undefined ? {} : { equipmentCategories: stored }),
    };
  }

  function equipmentImage(x) {
    return x.image
      ? `<img class="equip-thumb" src="${esc(x.image)}" alt="${esc(x.name)}" loading="lazy">`
      : '';
  }

  // RP 裝備發放提醒：只影響清單及資格表的顯示，不變更資格或領用紀錄。
  function equipmentIssueNotice(item) {
    if (!item) return '';
    const name = equipmentNameKey(item.name ?? '');
    if (name === '左輪.38' || name === '左輪') return '需考試合格才發放';
    if (name === 'mp5-sd fm' || name === 'mp5' || name === 'm4') return '需高層配給';
    return '';
  }

  const equipmentIssueNote = item => {
    const note = equipmentIssueNotice(item);
    return note ? `<span class="equip-issue-notice">${esc(note)}</span>` : '';
  };

  function equipmentCatalogPhoto(x) {
    return x.image
      ? `<div class="equip-static-photo"><img src="${esc(x.image)}" alt="${esc(x.name)}" loading="lazy"></div>`
      : '<div class="equip-no-photo">未提供圖例</div>';
  }

  function equipmentListPanel(items) {
    const groups = equipmentCategories().map(c => ({ ...c, items: [] }));
    const byId = new Map(groups.map(g => [g.id, g]));
    for (const item of items) (byId.get(itemCategoryId(item)) ?? byId.get('other')).items.push(item);
    if (!byId.has(shared.equipmentFilter)) shared.equipmentFilter = 'all';
    const all = shared.equipmentFilter === 'all';
    const shown = all ? groups.filter(g => g.items.length) : [byId.get(shared.equipmentFilter)];
    const editable = can('equipment');
    const filters = [{ id: 'all', name: '全部', items }, ...groups]
      .map(
        g =>
          `<button type="button" data-catalog-filter="${esc(g.id)}" aria-pressed="${shared.equipmentFilter === g.id}">${esc(g.name)}<span>${g.items.length}</span></button>`
      )
      .join('');
    const entry =
      x => `<article class="equipment-item${equipmentIssueNotice(x) ? ' equip-restricted' : ''}"><div class="equip-label"><div class="equip-title"><strong class="equip-name">${esc(x.name)}</strong>${equipmentIssueNote(x)}</div>${equipmentCatalogPhoto(x)}</div>
  ${editable ? `<div class="actions"><button type="button" class="small" data-action="equipment-edit-item" data-id="${esc(x.id)}" aria-label="編輯 ${esc(x.name)}">編輯</button><button type="button" class="small danger" data-action="equipment-delete-item" data-id="${esc(x.id)}" aria-label="移除 ${esc(x.name)}">移除</button></div>` : ''}</article>`;
    const empty = `<p class="record-empty">尚未新增物品。${editable ? '按「新增物品」登記第一件道具。' : ''}</p>`;
    const rename = g =>
      editable
        ? `<button type="button" class="small catalog-rename" data-action="equipment-rename-category" data-id="${esc(g.id)}" aria-label="修改類別名稱 ${esc(g.name)}">修改名稱</button>`
        : '';
    return `<section class="panel" id="equipmentList"><div class="panel-head"><div><div class="eyebrow">ITEM REGISTER / 裝備檔案</div><h2>可購買物品管理</h2></div>
  ${editable ? '<div class="catalog-tools"><button type="button" data-action="equipment-add-category">＋ 新增類別</button><button type="button" class="primary" data-action="equipment-add-item">＋ 新增物品</button></div>' : ''}</div>
  <div class="catalog-filters" role="group" aria-label="依物品類別篩選">${filters}</div>
  <div class="catalog-groups">${shown.map(g => `<section class="catalog-group" data-category-id="${esc(g.id)}"><h3>${esc(g.name)}<small>${g.items.length} 項</small>${rename(g)}</h3>${g.items.length ? `<div class="equipment-items">${g.items.map(entry).join('')}</div>` : empty}</section>`).join('') || empty}</div>
  <div class="panel-foot"><span>共 ${items.length} 項物品</span><span>${esc(app.station.identity().code)} · RP 裝備登記</span></div></section>`;
  }

  function renderEquipment() {
    const items = shared.data.equipmentItems;
    const rules = shared.data.equipmentRules
      .filter(r => isEquipmentRuleRank(r.rank))
      .sort((a, b) => equipmentRuleOrder.indexOf(a.rank) - equipmentRuleOrder.indexOf(b.rank));
    const ruleGroups = equipmentRuleGroups.map(group => ({
      ...group,
      rules: rules.filter(rule => group.ranks.includes(rule.rank)),
    })).filter(group => group.rules.length);
    $('view').innerHTML =
      `<div class="equipment-layout">${equipmentListPanel(items)}<section class="panel"><div class="panel-head"><div><div class="eyebrow">PURCHASE QUALIFICATIONS</div><h2>裝備購買資格與限制</h2></div><button data-action="equipment-add-rule">＋ 新建表格</button></div><div class="equipment-rules">${rules.length ? ruleGroups.map(group => `<div class="equipment-rule-group equipment-rule-group-${group.key}">${group.rules.map(r => `<article class="equipment-rule readable-rule ${r.rank === equipmentProhibitedRank ? 'rule-prohibited' : ''}"><header class="equipment-rule-head readable-rule-head"><div class="rule-heading"><h3>${esc(ruleLabel(r.rank)[0])}</h3><span class="rule-meta">${r.itemIds.length} 項物品</span></div><div class="actions"><button class="small" data-action="equipment-edit-rule" data-id="${esc(r.id)}">編輯</button><button class="small danger" data-action="equipment-delete-rule" data-id="${esc(r.id)}">刪除</button></div></header>${r.itemIds.length ? `<table class="rule-detail-table" aria-label="${esc(ruleLabel(r.rank)[0])}"><colgroup><col><col class="rule-quantity-col"></colgroup><thead><tr><th scope="col">${r.rank === equipmentProhibitedRank ? '禁止購買物品' : '可購買物品'}</th><th scope="col">${r.rank === equipmentProhibitedRank ? '限制' : '數量'}</th></tr></thead><tbody>${r.itemIds.map(id => `<tr${equipmentIssueNotice(items.find(x => x.id === id)) ? ' class="equip-restricted-row"' : ''}><td><span class="rule-item-name">${esc(items.find(x => x.id === id)?.name || '未登記物品')}</span>${equipmentIssueNote(items.find(x => x.id === id))}</td><td><span class="rule-quantity ${r.rank === equipmentProhibitedRank ? 'purchase-prohibited' : (isAmmoItem(items.find(x => x.id === id)) || (r.rank === equipmentUnrestrictedRank && r.quantities?.[id] == null)) ? 'rule-as-needed' : ''}">${r.rank === equipmentProhibitedRank ? '禁止購買' : (isAmmoItem(items.find(x => x.id === id)) || (r.rank === equipmentUnrestrictedRank && r.quantities?.[id] == null)) ? '按需購買' : '× ' + (r.quantities?.[id] ?? 1)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="rule-empty">尚未設定物品</p>'}</article>`).join('')}</div>`).join('') : '<p class="record-empty">尚未建立資格表。<span class="sub">點選「新建表格」登記職位及可購買物品。</span></p>'}</div><div class="panel-foot"><span>RECORDS / ${rules.length}</span><span>一般購買資格／部門購買資格／禁止購買</span></div></section></div><section class="equipment-warning" aria-label="警告"><div class="eyebrow record-heading">WARNING / 重要警告</div><p><strong>左輪.38 需考試合格才發放；MP5-SD FM 與 M4 需高層配給，切勿自行購買！子彈可以自行購買，違者將受到懲處！</strong></p></section>`;
  }

  function categoryNameField(hidden = false) {
    return `<label class="field" id="categoryNameField" ${hidden ? 'hidden' : ''}>類別名稱<input id="equipmentCategoryName" maxlength="24" ${hidden ? 'disabled' : 'required'} placeholder="輸入 1 至 24 字"><span class="sub">名稱不可重複，最多 24 字。</span></label>`;
  }

  function readCategory(id = null) {
    const name = $('equipmentCategoryName').value.trim(),
      key = equipmentNameKey(name);
    if (!key || name.length > 24) return fieldError('請輸入 1 至 24 字的類別名稱。');
    if (key === '全部' || equipmentCategories().some(c => c.id !== id && equipmentNameKey(c.name) === key))
      return fieldError('類別名稱已存在，請換一個名稱。');
    return { id: id ?? 'eq-' + uid(), name };
  }

  function equipmentCategoryModal(id = null) {
    if (!can('equipment')) return;
    const existing = equipmentCategories().find(c => c.id === id);
    if (id !== null && !existing) return;
    const epoch = shared.accessEpoch;
    openModal('ITEM CATEGORY / 裝備分類', existing ? '修改類別名稱' : '新增類別', categoryNameField(), () => {
      if (!can('equipment') || epoch !== shared.accessEpoch) return;
      const category = readCategory(id);
      if (!category) return;
      if (existing && existing !== equipmentCategories().find(c => c.id === id))
        return fieldError('類別已更新，請重新開啟。');
      if (category.name === existing?.name) return $('modal').close();
      shared.data = withEquipmentCategories(shared.data);
      const stored = shared.data.equipmentCategories;
      const index = stored.findIndex(c => c.id === category.id);
      if (index < 0) stored.push(category);
      else stored[index] = category;
      if (!existing) shared.equipmentFilter = category.id;
      commit(existing ? '已修改類別名稱' : '已新增類別');
    });
    if (existing) {
      $('equipmentCategoryName').value = existing.name;
      $('equipmentCategoryName').select();
    }
  }

  function itemCategoryField(item) {
    const selected = item
      ? itemCategoryId(item)
      : shared.equipmentFilter === 'all'
        ? 'auto'
        : shared.equipmentFilter;
    const choices = [
      { id: 'auto', name: '自動判定' },
      ...equipmentCategories(),
      { id: 'new', name: '＋ 新增類別' },
    ];
    return `<label class="field">物品類別<select id="catalogCategory">${choices.map(c => `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>${categoryNameField(true)}`;
  }

  function equipmentItemModal(id) {
    if (!can('equipment')) return;
    const item = shared.data.equipmentItems.find(x => x.id === id);
    if (id && !item) return;
    app.catalog.catalogEntryModal('equipment', item, (record, created) => {
      if (!can('equipment')) return;
      if (
        shared.data.equipmentItems.some(
          x => x.id !== id && equipmentNameKey(x.name) === equipmentNameKey(record.name)
        )
      )
        return fieldError('物品名稱已存在。');
      if (!created && !equipmentCategories().some(c => c.id === record.category))
        return fieldError('請選擇物品類別。');
      shared.data = withEquipmentCategories(shared.data);
      if (created) shared.data.equipmentCategories.push(created);
      // 移出子彈類後，恢復有數量限制的資格表為預設 1；其他資格保留原值。
      if (item && isAmmoItem(shared.data.equipmentItems.find(x => x.id === id)) && record.category !== 'ammo') {
        for (const r of shared.data.equipmentRules) {
          if (r.rank !== equipmentUnrestrictedRank && r.rank !== equipmentProhibitedRank && r.itemIds.includes(id) && r.quantities?.[id] == null)
            r.quantities = { ...r.quantities, [id]: 1 };
        }
      }
      if (item)
        Object.assign(
          shared.data.equipmentItems.find(x => x.id === id),
          record
        );
      else shared.data.equipmentItems.push({ id: uid(), ...record });
      if (shared.equipmentFilter !== 'all') shared.equipmentFilter = record.category;
      commit(item ? '已更新物品' : '已新增物品');
    });
  }

  function equipmentRuleModal(id) {
    if (!shared.isAdmin) return;
    const rule = shared.data.equipmentRules.find(x => x.id === id);
    const items = shared.data.equipmentItems;
    openModal(
      'EQUIPMENT / QUALIFICATION ENTRY',
      rule ? '編輯資格表' : '新建資格表',
      `<label class="field">購買分類<select id="equipmentRank">${equipmentRuleOptions(rule?.rank ?? 12)}</select></label><p id="equipmentRuleHint" class="sub"></p><fieldset><legend id="equipmentRuleLegend">可購買物品（可複選）</legend>${items.length ? items.map((x, i) => `<div class="equipment-quantity-row"><label class="equipment-check"><input type="checkbox" data-equipment-index="${i}" ${rule?.itemIds.includes(x.id) ? 'checked' : ''}>${esc(x.name)}</label><label class="quantity-field">數量 <input type="number" min="1" max="9007199254740991" step="1" id="equipmentQty${i}" aria-label="${esc(x.name)}數量" value="${isAmmoItem(x) ? '' : rule?.rank === equipmentUnrestrictedRank ? (rule?.quantities?.[x.id] ?? '') : (rule?.quantities?.[x.id] ?? 1)}" ${rule?.itemIds.includes(x.id) ? '' : 'disabled'}></label></div>`).join('') : '<p class="sub">目前沒有物品，可先儲存空白資格表，之後新增物品再編輯。</p>'}</fieldset>`,
      () => {
        const rank = Number($('equipmentRank').value);
        if (!isEquipmentRuleRank(rank)) return fieldError('請選擇有效的購買分類。');
        const itemIds = [...$('modalBody').querySelectorAll('[data-equipment-index]:checked')].map(
          el => items[Number(el.dataset.equipmentIndex)].id
        );
        const quantities = Object.fromEntries(
          [...$('modalBody').querySelectorAll('[data-equipment-index]:checked')].map(el => {
            const i = Number(el.dataset.equipmentIndex);
            const raw = $('equipmentQty' + i).value.trim();
            return [
              items[i].id,
              rank === equipmentProhibitedRank || isAmmoItem(items[i]) || (rank === equipmentUnrestrictedRank && raw === '')
                ? null
                : Number(raw),
            ];
          })
        );
        if (
          Object.entries(quantities).some(
            ([id, q]) =>
              !(q === null && (rank === equipmentUnrestrictedRank || rank === equipmentProhibitedRank || isAmmoItem(items.find(x => x.id === id)))) &&
              (!Number.isSafeInteger(q) || q < 1)
          )
        )
          return fieldError('物品數量必須為正整數。不限階級可留空；子彈類按需購買。');
        const row = { id: rule?.id ?? uid(), rank, itemIds, quantities };
        if (rule) shared.data.equipmentRules[shared.data.equipmentRules.indexOf(rule)] = row;
        else shared.data.equipmentRules.push(row);
        commit(rule ? '已更新資格表' : '已新增資格表');
      }
    );
    const sync = () => {
      const category = Number($('equipmentRank').value),
        unrestricted = category === equipmentUnrestrictedRank,
        prohibited = category === equipmentProhibitedRank;
      $('equipmentRuleLegend').textContent = prohibited ? '禁止購買物品（可複選）' : '可購買物品（可複選）';
      $('equipmentRuleHint').textContent = prohibited
        ? '禁止購買：只需勾選物品，不需填寫數量。'
        : unrestricted
          ? '不限階級：數量可留空或指定；子彈類一律按需購買。頁面底部警告仍適用。'
          : '依職位設定可購買物品及數量；子彈類按需購買。';
      $('modalBody')
        .querySelectorAll('[data-equipment-index]')
        .forEach(el => {
          const q = $('equipmentQty' + el.dataset.equipmentIndex);
          const ammo = isAmmoItem(items[Number(el.dataset.equipmentIndex)]);
          q.closest('.quantity-field').hidden = prohibited;
          q.disabled = prohibited || ammo || !el.checked;
          q.required = el.checked && !unrestricted && !prohibited && !ammo;
          q.placeholder = ammo ? '按需購買' : unrestricted ? '按需要' : '';
          if (ammo) q.value = '';
          else if (!unrestricted && q.value === '') q.value = '1';
        });
    };
    $('equipmentRank').onchange = () => {
      if (Number($('equipmentRank').value) === equipmentUnrestrictedRank && !rule) {
        $('modalBody')
          .querySelectorAll('[data-equipment-index]')
          .forEach(el => {
            const q = $('equipmentQty' + el.dataset.equipmentIndex);
            if (q.value === '1') q.value = '';
          });
      }
      sync();
    };
    $('modalBody')
      .querySelectorAll('[data-equipment-index]')
      .forEach(el => (el.onchange = sync));
    sync();
  }

  renderEquipment = app.permissions.readonlyRender(renderEquipment, 'equipment');

  function bindEvents() {
    $('view').addEventListener('click', e => {
      const filter = e.target.closest('[data-catalog-filter]');
      if (shared.active !== 'equipment' || !filter) return;
      shared.equipmentFilter = filter.dataset.catalogFilter;
      renderEquipment();
      $('equipmentList').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    $('modalBody').addEventListener('input', e => {
      if (e.target.id === 'equipmentCategoryName' || e.target.id === 'catalogName')
        $('formError').hidden = true;
    });
  }

  return Object.freeze({
    seedEquipment,
    equipmentCategory,
    issueCategoryName,
    defaultItemCategory,
    withEquipmentCategories,
    isWeaponItem,
    isWeaponIssue,
    validateEquipment,
    equipmentImage,
    renderEquipment,
    readCategory,
    equipmentCategoryModal,
    itemCategoryField,
    equipmentItemModal,
    equipmentRuleModal,
    bindEvents,
  });
};
