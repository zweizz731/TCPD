/* TCPD-V7.54 */
'use strict';

// 警服與部門制服
const createUniforms = app => {
  const { shared } = app;
  const { ranks } = app.seeds;
  const { $, esc, uid, getDept } = app.core;
  const { notify, empty, openModal, fieldError, commit, confirmModal } = app.navigation;

  const uniformItems = [
    '面具',
    '項鍊',
    '外套',
    '襯衫',
    '防彈衣',
    '背包',
    '手臂',
    '褲子',
    '鞋子',
    '貼花',
    '帽子',
    '眼鏡',
    '耳朵',
    '手錶',
    '手鍊',
  ];

  const uniformGenders = ['男', '女'];

  const baseUniformRanks = [
    ...ranks,
    ['薄外套', 'Light Jacket'],
    ['厚外套', 'Heavy Jacket'],
    ['警探便服示意圖', 'Detective Plainclothes'],
  ];

  let uniformRanks = baseUniformRanks.slice();

  const defaultUniformOrder = [0, 1, 2, 3, 4, 5, 6, 7, 15, 8, 9, 10, 11, 13, 14, 12];

  function normalizeUniformCategories(list, base = baseUniformRanks) {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > 200) throw Error('警服分類格式無效。');
    const seen = new Set(base.map(r => r[0].trim().toLowerCase()));
    return list.map(r => {
      if (
        !Array.isArray(r) ||
        r.length !== 2 ||
        r.some(v => typeof v !== 'string' || v.length > 100) ||
        !r[0].trim() ||
        seen.has(r[0].trim().toLowerCase())
      )
        throw Error('警服分類名稱無效或重複。');
      seen.add(r[0].trim().toLowerCase());
      return r.map(v => v.trim());
    });
  }

  function normalizeUniformOrder(order, count, baseCount = baseUniformRanks.length) {
    const base =
      baseCount === 1
        ? Array.from({ length: count }, (_, i) => i)
        : [...defaultUniformOrder, ...Array.from({ length: count - baseCount }, (_, i) => i + baseCount)];
    return [
      ...new Set([
        ...(Array.isArray(order) ? order.filter(i => Number.isInteger(i) && i >= 0 && i < count) : []),
        ...base,
      ]),
    ];
  }

  const departmentUniformBase = [['部門服裝', 'Division Uniform']];

  function normalizeDeptUniformData(d) {
    const code = d.name.trim().split(/\s+/)[0].toUpperCase();
    const raw = d.uniformData ?? { uniforms: app.seeds.DEPT_UNIFORM_SEED[code] || [] };
    const uniformCategories = normalizeUniformCategories(raw.uniformCategories, departmentUniformBase);
    const count = 1 + uniformCategories.length;
    return {
      uniformCategories,
      uniformOrder: normalizeUniformOrder(raw.uniformOrder, count, 1),
      uniforms: validateUniforms(raw.uniforms, count),
    };
  }

  shared.departmentUniformOpen = false;

  function inDepartmentUniform() {
    return shared.active === 'departments' && shared.departmentUniformOpen && !!getDept(shared.chosen);
  }

  function uniformStore() {
    return inDepartmentUniform() ? getDept(shared.chosen).uniformData : shared.data;
  }

  function uniformBase() {
    return inDepartmentUniform() ? departmentUniformBase : baseUniformRanks;
  }

  function uniformContextBar() {
    return inDepartmentUniform()
      ? `<div class="panel panel-head" style="margin-bottom:16px"><div><div class="eyebrow">DIVISION / UNIFORMS</div><h2>${esc(getDept(shared.chosen).name)} · 部門服裝</h2></div><button type="button" data-action="back-dept-uniform">返回部門名冊</button></div>`
      : '';
  }

  shared.selectedUniform = null;
  shared.selectedUniformRank = 0;
  shared.selectedUniformGender = '男';
  shared.uniformEditing = false;

  function syncUniformCategories() {
    uniformRanks = [...uniformBase(), ...(uniformStore().uniformCategories || [])];
    // 只替換內建分類的顯示名稱，保留服裝識別碼及自行新增的分類。
    if (!inDepartmentUniform()) ranks.forEach((_, i) => uniformRanks[i] = app.station.ranks[i]);
    uniformStore().uniformOrder = normalizeUniformOrder(
      uniformStore().uniformOrder,
      uniformRanks.length,
      uniformBase().length
    );
    if (!uniformRanks[shared.selectedUniformRank]) shared.selectedUniformRank = 0;
  }

  function uniformOptions(selected) {
    return uniformStore()
      .uniformOrder.map(
        i =>
          `<option value="${i}" ${i === selected ? 'selected' : ''}>${esc(uniformRanks[i][0])}${uniformRanks[i][1] ? ' · ' + esc(uniformRanks[i][1]) : ''}</option>`
      )
      .join('');
  }

  function categoryRecords() {
    return uniformStore().uniforms.filter(
      u => u.rank === shared.selectedUniformRank && u.gender === shared.selectedUniformGender
    );
  }

  function currentUniform() {
    const list = categoryRecords();
    return list.find(u => u.id === shared.selectedUniform) || list[0];
  }

  function uniformIndex() {
    return `<aside class="panel"><div class="panel-head"><div><div class="eyebrow">UNIFORM INDEX</div><h2>服裝分類</h2></div><span class="sortnote">${uniformRanks.length} 類</span></div><div class="uniform-index">${uniformStore()
      .uniformOrder.map(
        (i, j) =>
          `<div class="uniform-category-row"><button type="button" data-uniform-category="${i}" class="${i === shared.selectedUniformRank ? 'current' : ''}" aria-pressed="${i === shared.selectedUniformRank}">${esc(uniformRanks[i][0])}</button>${shared.isAdmin && !shared.uniformEditing ? `<div class="uniform-order-tools"><button type="button" data-uniform-move="-1" data-category="${i}" aria-label="上移 ${esc(uniformRanks[i][0])}" title="上移" ${j === 0 ? 'disabled' : ''}>↑</button><button type="button" data-uniform-move="1" data-category="${i}" aria-label="下移 ${esc(uniformRanks[i][0])}" title="下移" ${j === uniformStore().uniformOrder.length - 1 ? 'disabled' : ''}>↓</button></div>` : ''}</div>`
      )
      .join(
        ''
      )}${shared.isAdmin && !shared.uniformEditing ? '<button type="button" id="uAddCategory">＋ 新增服裝分類</button><p class="sub">使用 ↑／↓ 調整分類位置，順序自動儲存。</p>' : ''}</div></aside>`;
  }

  function uniformGenderBar() {
    const list = categoryRecords();
    return `<div class="uniform-selection"><div class="uniform-selection-title"><span class="eyebrow">UNIFORM / CATEGORY</span><h2>${esc(uniformRanks[shared.selectedUniformRank][0])}</h2></div><div class="uniform-gender-tabs" aria-label="選擇性別">${uniformGenders.map(g => `<button type="button" data-uniform-gender="${g}" class="${g === shared.selectedUniformGender ? 'current' : ''}" aria-pressed="${g === shared.selectedUniformGender}">${g === '男' ? '男性警服' : '女性警服'}</button>`).join('')}</div>${list.length > 1 && !shared.uniformEditing ? `<label class="field">選擇服裝樣式<select id="uVariant">${list.map((v, i) => `<option value="${esc(v.id)}" ${v.id === shared.selectedUniform ? 'selected' : ''}>樣式 ${i + 1}</option>`).join('')}</select></label>` : ''}</div>`;
  }

  function leaveUniformEdit() {
    return (
      !shared.uniformEditing ||
      !shared.isAdmin ||
      window.confirm('離開編輯畫面？尚未儲存的修改將不會保留。')
    );
  }

  function bindUniformNavigation(panel) {
    panel.querySelectorAll('[data-uniform-category]').forEach(
      b =>
        (b.onclick = () => {
          if (!leaveUniformEdit()) return;
          shared.selectedUniformRank = Number(b.dataset.uniformCategory);
          shared.selectedUniform = null;
          shared.uniformEditing = false;
          renderUniform();
        })
    );
    panel.querySelectorAll('[data-uniform-gender]').forEach(
      b =>
        (b.onclick = () => {
          if (!leaveUniformEdit()) return;
          shared.selectedUniformGender = b.dataset.uniformGender;
          shared.selectedUniform = null;
          shared.uniformEditing = false;
          renderUniform();
        })
    );
    panel.querySelectorAll('[data-uniform-move]').forEach(
      b =>
        (b.onclick = () => {
          if (!shared.isAdmin || shared.uniformEditing) return;
          const i = uniformStore().uniformOrder.indexOf(Number(b.dataset.category)),
            j = i + Number(b.dataset.uniformMove);
          if (i < 0 || j < 0 || j >= uniformStore().uniformOrder.length) return;
          [uniformStore().uniformOrder[i], uniformStore().uniformOrder[j]] = [
            uniformStore().uniformOrder[j],
            uniformStore().uniformOrder[i],
          ];
          app.navigation.save();
          renderUniform();
          notify('已調整服裝分類順序');
        })
    );
    const select = $('uVariant');
    if (select)
      select.onchange = () => {
        shared.selectedUniform = select.value;
        renderUniform();
      };
    const add = $('uAddCategory');
    if (add) add.onclick = addUniformCategory;
    const edit = $('uEdit');
    if (edit)
      edit.onclick = () => {
        if (!shared.isAdmin) return;
        shared.uniformEditing = true;
        renderUniform();
      };
    const create = $('uNew');
    if (create) create.onclick = newUniform;
    const back = $('uBack');
    if (back)
      back.onclick = () => {
        if (!leaveUniformEdit()) return;
        shared.uniformEditing = false;
        renderUniform();
      };
  }

  function addUniformCategory() {
    if (!shared.isAdmin) return;
    openModal(
      'UNIFORM / CATEGORY',
      '新增服裝分類',
      `<label class="field">服裝分類名稱<input id="uCategoryName" maxlength="100" required placeholder="例如：冬季巡邏服"></label><label class="field">英文名稱（選填）<input id="uCategoryEnglish" maxlength="100"></label><label class="field">插入位置<select id="uCategoryPosition"><option value="end">放在最下方</option>${uniformStore()
        .uniformOrder.map(i => `<option value="${i}">放在 ${esc(uniformRanks[i][0])} 上方</option>`)
        .join('')}</select></label>`,
      () => {
        const name = $('uCategoryName').value.trim(),
          en = $('uCategoryEnglish').value.trim();
        if (!name) return fieldError('請輸入服裝分類名稱。');
        try {
          const categories = normalizeUniformCategories(
            [...(uniformStore().uniformCategories || []), [name, en]],
            uniformBase()
          );
          const i = uniformBase().length + categories.length - 1;
          const pos = $('uCategoryPosition').value;
          const j =
            pos === 'end'
              ? uniformStore().uniformOrder.length
              : uniformStore().uniformOrder.indexOf(Number(pos));
          uniformStore().uniformCategories = categories;
          uniformStore().uniformOrder.splice(j < 0 ? uniformStore().uniformOrder.length : j, 0, i);
          shared.selectedUniformRank = i;
          shared.selectedUniform = null;
          shared.uniformEditing = false;
          commit('已新增服裝分類');
        } catch (e) {
          fieldError(e.message);
        }
      }
    );
  }

  // V1.7 used [number string, style string]; V1.8 stores an ordered list of pairs.
  function uniformPairs(v) {
    if (!Array.isArray(v)) throw Error('警服配件資料無效。');
    if (v.length === 2 && v.every(t => typeof t === 'string')) {
      const split = t => (t.trim() ? t.trim().split(/[、，,;；\s]+/) : []);
      const nums = split(v[0]),
        styles = split(v[1]);
      return Array.from({ length: Math.max(1, nums.length, styles.length) }, (_, i) => [
        nums[i] ?? '',
        styles.length === 1 && nums.length > 1 ? styles[0] : (styles[i] ?? ''),
      ]);
    }
    if (
      v.length > 200 ||
      v.some(
        p => !Array.isArray(p) || p.length !== 2 || p.some(t => typeof t !== 'string' || t.length > 100)
      )
    )
      throw Error('警服配件資料無效。');
    return v.map(p => p.slice());
  }

  function uniformHasCode(values) {
    return values.some(v => /[0-9０-９]/.test(String(v ?? '')));
  }

  function uniformOptionalItems(u) {
    return uniformItems.map((_, i) => {
      const hasCode = uniformHasCode(uniformPairs(u?.items?.[i] ?? []).flat());
      const saved = u?.optionalItems?.[i];
      return u?.optionalDefaultsVersion === 1 && typeof saved === 'boolean'
        ? saved
        : !hasCode || saved === true;
    });
  }

  function uniformItemLabel(name, optional) {
    return `<span class="uniform-item-label"><span>${esc(name)}</span>${optional ? '<span class="uniform-optional-badge">選配</span>' : ''}</span>`;
  }

  function validateUniforms(list, count = uniformRanks.length) {
    if (list === undefined) return [];
    if (!Array.isArray(list)) throw Error('警服資料格式無效。');
    const ids = new Set();
    return list.map(u => {
      if (
        !u ||
        typeof u.id !== 'string' ||
        !u.id ||
        u.id.length > 100 ||
        ids.has(u.id) ||
        !Number.isInteger(u.rank) ||
        u.rank < 0 ||
        u.rank >= count ||
        !uniformGenders.includes(u.gender) ||
        !Array.isArray(u.images) ||
        u.images.length !== 2 ||
        !Array.isArray(u.items) ||
        u.items.length !== uniformItems.length
      )
        throw Error('警服資料格式無效。');
      ids.add(u.id);
      const images = u.images.map(v => {
        if (
          typeof v !== 'string' ||
          v.length > 85000 ||
          (v &&
            !app.images.localRefByImage.has(v) &&
            !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(v))
        )
          throw Error('警服圖例資料無效。');
        return v;
      });
      const items = u.items.map(v => {
        if (
          Array.isArray(v) &&
          v.length === 2 &&
          v.every(t => typeof t === 'string') &&
          v.some(t => t.length > 100)
        )
          throw Error('警服配件資料無效。');
        return uniformPairs(v);
      });
      if (
        u.optionalItems !== undefined &&
        (!Array.isArray(u.optionalItems) ||
          u.optionalItems.length !== uniformItems.length ||
          u.optionalItems.some(v => typeof v !== 'boolean'))
      )
        throw Error('警服選配資料無效。');
      return {
        id: u.id,
        rank: u.rank,
        gender: u.gender,
        images,
        items,
        optionalItems: uniformOptionalItems(u),
        optionalDefaultsVersion: 1,
      };
    });
  }

  function uniformSummary(u) {
    return `<section class="uniform-summary"><div class="panel-head"><div><div class="eyebrow">UNIFORM / SAVED RECORD</div><h2 class="uniform-record-title">${esc(uniformRanks[u.rank][0])} · ${esc(u.gender)}</h2></div></div><table aria-label="${esc(uniformRanks[u.rank][0])} · ${esc(u.gender)} 正式警服表格"><colgroup><col class="uniform-col-item"><col class="uniform-col-number"><col class="uniform-col-style"></colgroup><thead><tr><th>項目</th><th>號碼</th><th>款式</th></tr></thead><tbody><tr><td>圖例</td><td colspan="2">${
      u.images.some(Boolean)
        ? `<div class="uniform-photos">${u.images
            .filter(Boolean)
            .map(
              (src, i) =>
                `<div class="uniform-photo"><div class="photo-preview"><img src="${esc(src)}" alt="警服圖例 ${i + 1}"></div></div>`
            )
            .join('')}</div>`
        : '<div class="uniform-empty">-</div>'
    }</td></tr>${uniformItems
      .map((name, i) => {
        const pairs = uniformPairs(u.items[i]).filter(([num]) => num.trim());
        return pairs.length
          ? pairs
              .map(
                ([num, style], j) =>
                  `<tr>${j === 0 ? `<td rowspan="${pairs.length}">${uniformItemLabel(name, uniformOptionalItems(u)[i])}</td>` : ''}<td class="uniform-value">${esc(num)}</td><td class="uniform-value">${style.trim() ? esc(style) : '<span class="uniform-empty">-</span>'}</td></tr>`
              )
              .join('')
          : `<tr><td>${uniformItemLabel(name, uniformOptionalItems(u)[i])}</td><td colspan="2" class="uniform-empty">-</td></tr>`;
      })
      .join('')}</tbody></table></section>`;
  }

  function uniformPairHTML(name, pair = ['', '']) {
    return `<div class="uniform-pair"><input data-pair-number aria-label="${esc(name)}號碼" maxlength="100" placeholder="號碼" value="${esc(pair[0])}"><input data-pair-style aria-label="${esc(name)}款式" maxlength="100" placeholder="款式" value="${esc(pair[1])}"><button type="button" data-remove-pair class="danger" aria-label="移除${esc(name)}號碼" title="移除這組">−</button></div>`;
  }

  function newUniform() {
    if (!shared.isAdmin || !leaveUniformEdit()) return;
    shared.selectedUniform = null;
    shared.uniformEditing = true;
    renderUniform();
    $('uRank')?.focus();
  }

  function renderUniform() {
    syncUniformCategories();
    if (!shared.isAdmin) {
      shared.uniformEditing = false;
      renderUniformReadOnly();
      return;
    }
    if (!shared.uniformEditing) {
      renderUniformReadOnly();
      return;
    }
    const u = uniformStore().uniforms.find(
      x =>
        x.id === shared.selectedUniform &&
        x.rank === shared.selectedUniformRank &&
        x.gender === shared.selectedUniformGender
    );
    const images = u?.images.slice() || ['', ''];
    let busy = 0;
    const panel = $('view');
    panel.innerHTML = `${uniformContextBar()}<div class="uniform-layout">${uniformIndex()}<div class="panel uniform-form">${uniformGenderBar()}<div class="panel-head"><div><div class="eyebrow">UNIFORM / RECORD ENTRY</div><h2>${u ? '編輯警服' : '新增警服'}</h2></div><span class="sortnote">${u ? 'EDIT RECORD' : 'NEW RECORD'}</span></div><div class="uniform-hint">依照下方順序登記；空白服裝項目預設為選配；輸入數字會自動取消選配，清空數字會恢復選配，也可手動調整；每列填寫一組號碼與款式，按「＋ 增加號碼」新增下一組。完成後按「儲存警服」，下方會顯示正式表格。</div><form id="uniformForm"><div class="uniform-title-fields"><h2 id="uRecordTitle" class="uniform-record-title">${esc(uniformRanks[u?.rank ?? shared.selectedUniformRank][0])} · ${esc(u?.gender ?? shared.selectedUniformGender)}</h2><div class="fields-grid"><label class="field" for="uRank">職位／服裝分類<select id="uRank">${uniformOptions(u?.rank ?? shared.selectedUniformRank)}</select></label><label class="field" for="uGender">性別<select id="uGender" required><option value="" disabled>請選擇性別</option>${uniformGenders.map(g => `<option ${(u?.gender ?? shared.selectedUniformGender) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div></div><table><colgroup><col class="uniform-col-item"><col class="uniform-col-number"><col class="uniform-col-style"></colgroup><thead><tr><th scope="col">項目</th><th scope="col">號碼</th><th scope="col">款式</th></tr></thead><tbody><tr><td>圖例</td><td colspan="2"><div class="uniform-photos">${[0, 1].map(i => `<div class="uniform-photo"><span class="eyebrow">圖例 0${i + 1}</span><div class="photo-preview uniform-paste-zone" id="uPreview${i}" tabindex="0" role="group" aria-label="圖例 ${i + 1} 圖片貼上區" aria-describedby="uPasteHint${i}"></div><button type="button" class="uniform-paste-button" id="uPaste${i}">▣ 貼上圖片（Ctrl + V）</button><span class="sub uniform-paste-hint" id="uPasteHint${i}">點選圖例框或上方按鈕，再按 Ctrl + V（Mac：⌘ + V）</span><input type="file" accept="image/png,image/jpeg,image/webp" id="uFile${i}" aria-label="上傳圖例 ${i + 1}"><button type="button" id="uRemove${i}" class="danger">移除圖例</button></div>`).join('')}</div><p class="sub" style="margin-top:8px">最多兩張，支援檔案上傳或複製圖片後直接貼上（PNG／JPG／WebP）。為本機儲存自動縮小圖片。</p></td></tr>${uniformItems
      .map((name, i) => {
        const pairs = u ? uniformPairs(u.items[i]) : [];
        return `<tr><td><span class="uniform-item-label"><span>${esc(name)}</span><label class="uniform-optional-check"><input type="checkbox" id="uOptional${i}" aria-label="${esc(name)}為選配" ${uniformOptionalItems(u)[i] ? 'checked' : ''}>選配</label></span></td><td colspan="2" class="uniform-pair-cell"><div class="uniform-pairs" id="uPairs${i}">${(pairs.length ? pairs : [['', '']]).map(pair => uniformPairHTML(name, pair)).join('')}</div><button type="button" class="uniform-add" data-add-pair="${i}">＋ 增加號碼</button></td></tr>`;
      })
      .join(
        ''
      )}</tbody></table><p id="uError" class="error" role="alert" hidden></p><div class="uniform-actions"><button type="button" id="uBack">返回檢視</button>${u ? '<button type="button" id="uDelete" class="danger">刪除警服</button>' : ''}<button type="submit" class="primary" id="uSave">儲存警服</button></div></form>${u ? uniformSummary(u) : ''}</div></div>`;
    const form = $('uniformForm');
    const syncOptionalFromCodes = group => {
      const i = Number(group.id.slice('uPairs'.length));
      const values = [...group.querySelectorAll('[data-pair-number],[data-pair-style]')].map(
        input => input.value
      );
      $('uOptional' + i).checked = !uniformHasCode(values);
    };
    form.addEventListener('input', e => {
      if (e.target.matches('[data-pair-number],[data-pair-style]'))
        syncOptionalFromCodes(e.target.closest('.uniform-pairs'));
    });
    const updateTitle = () => {
      $('uRecordTitle').textContent =
        uniformRanks[Number($('uRank').value)][0] + ' · ' + ($('uGender').value || '請選擇性別');
    };
    $('uRank').addEventListener('change', updateTitle);
    $('uGender').addEventListener('change', updateTitle);
    form.addEventListener('click', e => {
      const add = e.target.closest('[data-add-pair]'),
        remove = e.target.closest('[data-remove-pair]');
      if (add) {
        const i = Number(add.dataset.addPair),
          group = $('uPairs' + i);
        if (group.children.length >= 200) return err('每個配件最多 200 組。');
        group.insertAdjacentHTML('beforeend', uniformPairHTML(uniformItems[i]));
        group.lastElementChild.querySelector('input').focus();
      } else if (remove) {
        const row = remove.closest('.uniform-pair'),
          group = row.parentElement;
        const removedHasCode = uniformHasCode([...row.querySelectorAll('input')].map(input => input.value));
        if (group.children.length === 1) row.querySelectorAll('input').forEach(input => (input.value = ''));
        else row.remove();
        if (
          removedHasCode ||
          !uniformHasCode([...group.querySelectorAll('input')].map(input => input.value))
        )
          syncOptionalFromCodes(group);
      }
    });
    const isCurrent = () => shared.isAdmin && $('uniformForm') === form;
    const err = msg => {
      if (isCurrent()) {
        $('uError').textContent = msg;
        $('uError').hidden = !msg;
      }
    };
    const preview = i => {
      const node = $('uPreview' + i);
      node.replaceChildren();
      if (images[i]) {
        const img = document.createElement('img');
        img.src = images[i];
        img.alt = '警服圖例 ' + (i + 1);
        node.append(img);
      } else node.textContent = '尚無圖例 · 點此後貼上圖片';
      $('uRemove' + i).disabled = !images[i];
    };
    const pendingImages = new Set();
    async function loadUniformPhoto(i, file) {
      if (!file || !isCurrent() || pendingImages.has(i)) return;
      const input = $('uFile' + i),
        remove = $('uRemove' + i),
        pasteButton = $('uPaste' + i),
        zone = $('uPreview' + i);
      pendingImages.add(i);
      busy++;
      input.disabled = remove.disabled = pasteButton.disabled = true;
      zone.setAttribute('aria-busy', 'true');
      $('uSave').disabled = true;
      err('');
      try {
        const src = await app.catalog.prepareUniformImage(file);
        if (isCurrent()) {
          images[i] = src;
          preview(i);
          notify('圖例 ' + (i + 1) + ' 已載入，請儲存警服');
        }
      } catch (e) {
        err(e.message);
      } finally {
        pendingImages.delete(i);
        busy--;
        if (isCurrent()) {
          input.disabled = pasteButton.disabled = false;
          input.value = '';
          zone.removeAttribute('aria-busy');
          preview(i);
          $('uSave').disabled = busy > 0;
        }
      }
    }
    for (const i of [0, 1]) {
      preview(i);
      const zone = $('uPreview' + i);
      $('uRemove' + i).onclick = () => {
        if (!isCurrent() || pendingImages.has(i)) return;
        images[i] = '';
        $('uFile' + i).value = '';
        preview(i);
        err('');
      };
      $('uFile' + i).onchange = e => loadUniformPhoto(i, e.currentTarget.files[0]);
      zone.addEventListener('click', () => zone.focus());
      $('uPaste' + i).onclick = () => {
        if (!isCurrent()) return;
        zone.focus();
        err('');
        notify('已選取圖例 ' + (i + 1) + '，請按 Ctrl + V 或 ⌘ + V 貼上圖片');
      };
      zone.addEventListener('paste', e => {
        if (!isCurrent()) return;
        e.preventDefault();
        if (pendingImages.has(i)) return;
        const clip = e.clipboardData;
        const item = Array.from(clip?.items || []).find(
          x => x.kind === 'file' && x.type.startsWith('image/')
        );
        const file =
          item?.getAsFile() || Array.from(clip?.files || []).find(x => x.type.startsWith('image/'));
        if (!file) {
          err('剪貼簿中沒有圖片，請先複製圖片本身或使用螢幕截圖，再貼上。');
          return;
        }
        loadUniformPhoto(i, file);
      });
    }
    bindUniformNavigation(panel);
    form.onsubmit = e => {
      e.preventDefault();
      if (!shared.isAdmin || !isCurrent() || busy) return;
      const obj = {
        id: u?.id ?? uid(),
        rank: Number($('uRank').value),
        gender: $('uGender').value,
        images: images.slice(),
        optionalDefaultsVersion: 1,
        optionalItems: uniformItems.map((_, i) => $('uOptional' + i).checked),
        items: uniformItems.map((_, i) =>
          [...$('uPairs' + i).querySelectorAll('.uniform-pair')]
            .map(row => [
              row.querySelector('[data-pair-number]').value.trim(),
              row.querySelector('[data-pair-style]').value.trim(),
            ])
            .filter(pair => pair.some(Boolean))
        ),
      };
      try {
        if (obj.items.some(pairs => pairs.some(([n, t]) => !n && t)))
          throw Error('有款式尚未填寫對應號碼，請補上號碼或清除該款式。');
        validateUniforms([obj]);
      } catch (e) {
        return err(e.message);
      }
      if (u) uniformStore().uniforms[uniformStore().uniforms.findIndex(v => v.id === u.id)] = obj;
      else uniformStore().uniforms.push(obj);
      shared.selectedUniform = obj.id;
      shared.selectedUniformRank = obj.rank;
      shared.selectedUniformGender = obj.gender;
      shared.uniformEditing = false;
      app.navigation.save();
      renderUniform();
      notify(shared.storageOK ? '已儲存警服' : '警服已更新，請匯出備份以保存資料');
    };
    if (u)
      $('uDelete').onclick = () =>
        confirmModal(
          '刪除警服',
          `確定刪除「${uniformRanks[u.rank][0]} · ${u.gender}」的警服及圖例？`,
          () => {
            uniformStore().uniforms = uniformStore().uniforms.filter(v => v.id !== u.id);
            shared.selectedUniform = null;
            shared.uniformEditing = false;
            commit('已刪除警服');
          }
        );
  }

  function renderUniformReadOnly() {
    const u = currentUniform();
    shared.selectedUniform = u?.id ?? null;
    const panel = $('view');
    panel.innerHTML = `${uniformContextBar()}<div class="uniform-layout">${uniformIndex()}<div class="panel uniform-form uniform-readonly">${uniformGenderBar()}${shared.isAdmin ? `<div class="uniform-actions">${u ? '<button type="button" id="uEdit">編輯警服</button>' : ''}<button type="button" id="uNew" class="primary">＋ 新增警服</button></div>` : ''}${u ? uniformSummary(u) : empty('此分類尚無' + (shared.selectedUniformGender === '男' ? '男性' : '女性') + '警服', '請切換分類或性別查看其他警服。')}</div></div>`;
    bindUniformNavigation(panel);
  }

  renderUniform = app.permissions.readonlyRender(renderUniform, 'uniforms');

  renderUniformReadOnly = app.permissions.readonlyRender(renderUniformReadOnly, 'uniforms');

  return Object.freeze({
    baseUniformRanks,
    normalizeUniformCategories,
    normalizeUniformOrder,
    normalizeDeptUniformData,
    inDepartmentUniform,
    leaveUniformEdit,
    validateUniforms,
    newUniform,
    renderUniform,
  });
};
