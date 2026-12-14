/* TCPD-V7.56 */
'use strict';

// 部門、成員及資格
const createDepartments = app => {
  const { shared } = app;
  const { ranks } = app.station;
  const { $, esc, uid, officerSort, deptSort, getDept, getRole } = app.core;
  const { notify, options, empty, openModal, fieldError, commit } = app.navigation;

  const guideKeys = ['title', 'duties', 'entry', 'rules'];

  function normalizeDivision(d) {
    const fallback = app.seeds.DIVISION_GUIDE[d.name.trim().split(/\s+/)[0].toUpperCase()] || {};
    const info = {};
    for (const k of guideKeys) {
      const v = d[k] ?? fallback[k] ?? '';
      if (typeof v !== 'string' || v.length > (k === 'title' ? 300 : 30000))
        throw Error('部門說明資料無效：' + k);
      info[k] = v;
    }
    return {
      id: d.id,
      name: d.name.trim(),
      ...info,
      uniformData: app.uniforms.normalizeDeptUniformData(d),
    };
  }

  const asdQualifications = ['駕駛員', '觀測員'];

  const isASD = d => !!d && d.name.trim().split(/\s+/)[0].toUpperCase() === 'ASD';

  function normalizeAsdQualifications(m) {
    return asdQualifications.filter(
      q => Array.isArray(m?.asdQualifications) && m.asdQualifications.includes(q)
    );
  }

  function divisionGuideText(value) {
    const html = esc(value).replace(/\[重點\]([\s\S]*?)\[\/重點\]/g, (_, content) =>
      content
        .split('\n')
        .map(line => (line.trim() ? `<mark>${line}</mark>` : line))
        .join('\n')
    );
    return (
      html
        .split('\n')
        .filter(v => v.trim())
        .map(v => `<p>${v}</p>`)
        .join('') || '<p class="muted">尚未登記</p>'
    );
  }

  function divisionGuide(d) {
    const info = normalizeDivision(d);
    const fields = [
      ['部門職責', 'RESPONSIBILITIES', 'duties'],
      ['入選方式', 'ENTRY REQUIREMENTS', 'entry'],
      ['部門規範', 'DEPARTMENT RULES', 'rules'],
    ];
    return `<section class="panel division-guide" aria-label="部門介紹"><div class="division-guide-title"><div class="eyebrow">DIVISION PROFILE / ${esc(d.name.split(/\s+/)[0])}</div><h2>${esc(info.title || d.name)}</h2>${shared.isAdmin ? `<div class="division-title-tools"><button class="small" data-action="edit-dept" data-id="${esc(d.id)}">編輯部門名稱</button><button class="small danger" data-action="delete-dept" data-id="${esc(d.id)}">刪除部門</button></div>` : ''}</div><div class="division-guide-body">${fields.map(([label, en, key]) => `<section class="division-guide-section"><div class="division-guide-label"><h3>${label}</h3><span class="eyebrow">${en}</span>${shared.isAdmin ? `<div><button class="small" data-action="edit-dept-guide" data-id="${esc(d.id)}" data-field="${key}">編輯${label}</button></div>` : ''}</div><div class="division-guide-text">${divisionGuideText(info[key])}</div></section>`).join('')}</div></section>`;
  }

  function asdQualificationCell(o, d) {
    const qs = normalizeAsdQualifications(o.memberships.find(m => m.deptId === d.id));
    return shared.isAdmin
      ? `<div class="asd-qualification-options">${asdQualifications.map((q, i) => `<label><input type="checkbox" data-asd-qualification="${i}" data-officer="${esc(o.id)}" data-department="${esc(d.id)}" aria-label="${esc(o.name)} ${q}" ${qs.includes(q) ? 'checked' : ''}>${q}</label>`).join('')}</div>`
      : qs.length
        ? qs.map(q => `<span class="tag">${q}</span>`).join('')
        : '<span class="muted">—</span>';
  }

  function renderDepartments() {
    shared.departmentUniformOpen = false;
    if (!shared.data.departments.length) {
      shared.chosen = null;
      $('view').innerHTML =
        `<div class="panel">${empty('尚未建立部門', '建立部門後，即可將警員加入一個或多個部門。', 'add-dept', '＋ 新增部門')}</div>`;
      return;
    }
    if (!getDept(shared.chosen)) shared.chosen = [...shared.data.departments].sort(deptSort)[0].id;
    const d = getDept(shared.chosen);
    let list = shared.data.officers
      .filter(o => !app.personnel.isFormer(o) && getRole(o, d.id) !== undefined)
      .sort((a, b) => app.station.compare(getRole(a, d.id), getRole(b, d.id), 'roles') || app.core.compareNumber(a, b));
    $('view').innerHTML =
      `<div class="division-layout"><nav class="division-index" aria-label="部門選單">${[
        ...shared.data.departments,
      ]
        .sort(deptSort)
        .map(
          x =>
            `<button type="button" data-action="view-dept" data-id="${esc(x.id)}" aria-pressed="${x.id === shared.chosen}"><span class="division-tab-name">${esc(x.name)}</span><span class="division-tab-count" aria-label="${app.core.countMembers(x.id)} 位在職成員">${app.core.countMembers(x.id)} 人</span></button>`
        )
        .join(
          ''
        )}</nav><div class="division-content">${divisionGuide(d)}<div class="panel"><div class="panel-head"><div><div class="eyebrow">DIVISION PERSONNEL</div><h2>${esc(d.name)} · 部門名冊</h2><p class="sub">部門職位優先 → 警編由小至大</p></div><div class="division-roster-tools"><button data-action="view-dept-uniform" data-id="${esc(d.id)}">查看部門服裝</button><button class="primary" data-action="add-member" data-id="${esc(d.id)}">＋ 加入警員</button></div></div>${
        list.length
          ? `<div class="table-wrap"><table class="department-member-table${isASD(d) ? ' asd-member-table' : ''}"><thead><tr><th scope="col">警員姓名</th><th scope="col">警員編號</th><th scope="col">部門職位</th>${isASD(d) ? '<th scope="col">部門資格</th>' : ''}<th scope="col">備註</th><th scope="col">管理</th></tr></thead><tbody>${list
              .map(o => {
                const r = getRole(o, d.id);
                return `<tr><td class="officername"><button type="button" class="officer-link" data-action="open-profile" data-id="${esc(o.id)}" aria-label="檢視 ${esc(o.name)} 個人檔案">${esc(o.name)}</button>${app.personnel.englishNameLine(o)}<span class="department-rank">${app.core.rankInsignia(o.rank)}${esc(ranks[o.rank][0])}</span></td><td class="idtext">${esc(o.number)}</td><td>${app.profile.positionPlate(r, true)}</td>${isASD(d) ? `<td class="asd-qualification">${asdQualificationCell(o, d)}</td>` : ''}<td class="department-note">${app.personnel.displayValue(o.memberships.find(m => m.deptId === d.id)?.note)}</td><td><div class="actions"><button class="small" data-action="edit-member" data-id="${esc(o.id)}">編輯職位／備註</button><button class="small danger" data-action="remove-member" data-id="${esc(o.id)}">移出部門</button></div></td></tr>`;
              })
              .join('')}</tbody></table></div>`
          : empty(
              '此部門尚無成員',
              shared.isAdmin ? '使用「加入警員」將已登記的警員加入此部門。' : '目前此部門沒有已登記的成員。'
            )
      }<div class="panel-foot"><span>MEMBERS / 共 ${list.length} 人</span><span>AUTO SORT / 自動排列</span></div></div></div></div>`;
  }

  function guideEditor(key, label, value) {
    return `<section class="guide-editor"><label class="field">${label}<textarea id="guide-${key}" rows="5" maxlength="30000" placeholder="可分行輸入">${esc(value || '')}</textarea></label><div class="actions guide-editor-actions"><button type="button" id="guide-mark-${key}">標註選取文字為重點</button><button type="button" id="guide-unmark-${key}">移除此欄全部重點標註</button></div><div class="guide-preview"><div class="eyebrow">${label}預覽</div><div class="division-guide-text" id="guide-preview-${key}"></div></div></section>`;
  }

  function bindGuideEditor(key) {
    const input = $('guide-' + key),
      mark = $('guide-mark-' + key),
      unmark = $('guide-unmark-' + key),
      preview = () => {
        $('guide-preview-' + key).innerHTML = divisionGuideText(input.value);
      };
    input.addEventListener('input', preview);
    mark.addEventListener('mousedown', e => e.preventDefault());
    mark.onclick = () => {
      const start = input.selectionStart,
        end = input.selectionEnd,
        picked = input.value.slice(start, end);
      if (!picked.trim()) {
        input.focus();
        return notify('請先選取要標註的文字');
      }
      if (
        picked.includes('[重點]') ||
        picked.includes('[/重點]') ||
        [...input.value.matchAll(/\[重點\][\s\S]*?\[\/重點\]/g)].some(
          m => start < m.index + m[0].length && end > m.index
        )
      ) {
        input.focus();
        return notify('請選取尚未標註的文字');
      }
      const wrapped = '[重點]' + picked + '[/重點]';
      if (input.value.length + wrapped.length - picked.length > input.maxLength)
        return notify('已達此欄字數上限');
      input.setRangeText(wrapped, start, end, 'end');
      input.focus();
      preview();
    };
    unmark.onclick = () => {
      input.value = input.value.replace(/\[\/?重點\]/g, '');
      preview();
    };
    preview();
  }

  const divisionGuideLabels = { duties: '部門職責', entry: '入選方式', rules: '部門規範' };

  function departmentGuideModal(id, key) {
    if (!shared.isAdmin || !Object.hasOwn(divisionGuideLabels, key)) return;
    const d = getDept(id);
    if (!d) return;
    const label = divisionGuideLabels[key];
    openModal(
      'DIVISION / GUIDE',
      '編輯' + label,
      `<p class="sub">${esc(d.name)}</p>${guideEditor(key, label, d[key])}`,
      () => {
        d[key] = $('guide-' + key).value.trim();
        commit('已更新' + label);
      }
    );
    bindGuideEditor(key);
  }

  function departmentModal(id) {
    const d = getDept(id);
    const info = d ? normalizeDivision(d) : {};
    openModal(
      'DIVISION / RECORD ENTRY',
      d ? '編輯部門名稱' : '新增部門',
      `<label class="field">部門名稱<input id="dName" required maxlength="80" value="${esc(d?.name)}" placeholder="例如：FTO 警察學院"></label><label class="field">部門中英文全名<input id="guide-title" maxlength="300" value="${esc(info.title || '')}" placeholder="英文全名 / 中文全名"></label>${
        d
          ? ''
          : Object.entries(divisionGuideLabels)
              .map(([key, label]) => guideEditor(key, label, info[key]))
              .join('')
      }`,
      () => {
        const name = $('dName').value.trim();
        if (!name) return fieldError('請輸入部門名稱。');
        if (shared.data.departments.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase()))
          return fieldError('此部門名稱已存在。');
        const record = normalizeDivision({
          ...d,
          id: d?.id || uid(),
          name,
          title: $('guide-title').value.trim(),
          ...Object.fromEntries(
            Object.keys(divisionGuideLabels).map(k => [k, d ? d[k] : $('guide-' + k).value.trim()])
          ),
        });
        if (d) {
          Object.assign(d, record);
          shared.chosen = d.id;
        } else {
          shared.data.departments.push(record);
          shared.chosen = record.id;
        }
        commit(d ? '已修改部門名稱' : '已新增部門');
      }
    );
    if (!d) Object.keys(divisionGuideLabels).forEach(bindGuideEditor);
  }

  function memberModal(deptId, officerId) {
    const d = getDept(deptId),
      o = shared.data.officers.find(x => x.id === officerId);
    if (!shared.isAdmin || !d) return;
    const eligible = shared.data.officers
      .filter(x => !app.personnel.isFormer(x) && getRole(x, deptId) === undefined)
      .sort(officerSort);
    if (!o && !eligible.length) {
      openModal(
        'DIVISION / ASSIGNMENT',
        '加入警員',
        `<p>${shared.data.officers.length ? '沒有可加入此部門的在職警員。' : '尚無警員，請先至警員名冊新增警員。'}</p>`,
        () => {
          $('modal').close();
        },
        '關閉'
      );
      return;
    }
    openModal(
      'DIVISION / ASSIGNMENT',
      o ? '編輯部門職位及備註' : '加入警員',
      `<p class="sub">部門：${esc(d.name)}</p>${o ? `<p><strong>${esc(o.number)} · ${esc(app.personnel.fullName(o))}</strong></p>` : `<label class="field">搜尋警員<input id="mOfficerSearch" type="search" autocomplete="off" placeholder="輸入警編、中文姓名或英文簡稱…" aria-controls="mOfficer"></label><label class="field">選擇警員<select id="mOfficer" required></select><span id="mOfficerCount" class="member-search-count" role="status" aria-live="polite"></span></label>`}<label class="field">部門職位<select id="mRole">${options('roles', o ? getRole(o, deptId) : undefined)}</select></label><label class="field">部門備註<textarea id="mNote" maxlength="1000" placeholder="選填，僅適用於此部門">${esc(o?.memberships.find(m => m.deptId === deptId)?.note ?? '')}</textarea></label>`,
      () => {
        const target = o || shared.data.officers.find(x => x.id === $('mOfficer').value);
        if (!target || (!o && (app.personnel.isFormer(target) || getRole(target, deptId) !== undefined)))
          return fieldError('請選擇尚未加入此部門的在職警員。');
        const role = Number($('mRole').value),
          m = target.memberships.find(m => m.deptId === deptId);
        if (!app.station.assignable('roles', role, m?.role)) return fieldError('請選擇啟用中的部門職位。');
        const note = $('mNote').value.trim();
        if (m) {
          m.role = role;
          m.note = note;
        } else target.memberships.push({ deptId, role, note });
        commit(o ? '已更新部門職位及備註' : '已將警員加入部門');
      }
    );
    if (!o) {
      const search = $('mOfficerSearch'),
        select = $('mOfficer'),
        count = $('mOfficerCount');
      const normalize = v =>
        String(v ?? '')
          .normalize('NFKC')
          .toLowerCase()
          .trim();
      function filterMembers() {
        const prev = select.value,
          q = normalize(search.value),
          terms = q.split(/\s+/).filter(Boolean);
        const filtered = eligible.filter(x => {
          const words = normalize(
            [x.number, x.name, x.englishName, app.personnel.fullName(x)].filter(Boolean).join(' ')
          );
          return terms.every(t => words.includes(t));
        });
        select.replaceChildren(
          new Option(filtered.length ? '請選擇警員' : '找不到符合條件的警員', ''),
          ...filtered.map(
            x => new Option(`${x.number} · ${app.personnel.fullName(x)} · ${ranks[x.rank][0]}`, x.id)
          )
        );
        select.value = filtered.some(x => x.id === prev)
          ? prev
          : filtered.length === 1
            ? filtered[0].id
            : '';
        select.disabled = !filtered.length;
        $('modalSave').disabled = !select.value;
        count.textContent = filtered.length
          ? `符合 ${filtered.length} 位／共 ${eligible.length} 位可加入警員`
          : '沒有符合條件的警員，請修改搜尋文字。';
      }
      search.addEventListener('input', filterMembers);
      search.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!select.disabled) select.focus();
        }
      });
      select.addEventListener('change', () => {
        $('modalSave').disabled = !select.value;
      });
      filterMembers();
    }
  }

  renderDepartments = app.permissions.readonlyRender(renderDepartments, 'departments');

  return Object.freeze({
    normalizeDivision,
    asdQualifications,
    isASD,
    normalizeAsdQualifications,
    renderDepartments,
    departmentGuideModal,
    departmentModal,
    memberModal,
  });
};
