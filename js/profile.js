/* TCPD-V7.55 */
'use strict';

// 個人檔案與人事歷程
const createProfile = app => {
  const { shared } = app;
  const { ranks, roles } = app.station;
  const { $, esc, deptSort, getRole } = app.core;
  const { can } = app.permissions;

  function qualifiedDepartments(o) {
    if (app.personnel.isFormer(o)) return [];
    return [...shared.data.departments]
      .filter(d => o.rank <= 1 || getRole(o, d.id) !== undefined)
      .sort(deptSort);
  }

  function departmentQualifications(o) {
    if (app.personnel.isFormer(o)) return '<span class="muted">已離職／革職，無現行資格</span>';
    const ds = qualifiedDepartments(o);
    return (
      (o.rank <= 1 ? '<span class="qualification-note">全部部門資格（預設）</span>' : '') +
      (ds.length
        ? ds
            .map(d => {
              const role = getRole(o, d.id);
              return `<span class="tag">${esc(d.name)}${role === undefined ? '' : ` <i>· ${app.station.image(role, 'roles')}${esc(roles[role][0])}</i>`}</span>`;
            })
            .join('')
        : o.rank <= 1
          ? '<span class="muted">目前尚無部門</span>'
          : '<span class="muted">未加入部門</span>')
    );
  }

  function compactQualifications(o) {
    const ds = qualifiedDepartments(o);
    const tags = ds
      .map(d => {
        const code = d.name.trim().match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0] || d.name;
        const role = getRole(o, d.id);
        if (role === undefined)
          return `<span class="tag dept-qualified" title="預設資格（未加入）">${esc(code)}</span>`;
        return `<span class="tag dept-joined" title="${esc(d.name + ' · ' + roles[role].join(' / '))}">${app.station.image(role, 'roles')}${esc(code)}</span>`;
      })
      .filter(Boolean);
    return tags.join('') || '<span class="muted">—</span>';
  }

  function filledStatus(value, label) {
    const has = String(value ?? '').trim() !== '';
    const status = label + '：' + (has ? '已填寫' : '未填寫');
    return `<span class="field-status ${has ? '' : 'missing'}" role="img" aria-label="${esc(status)}" title="${esc(status)}">${has ? '✓' : '–'}</span>`;
  }

  function positionPlate(index, division = false) {
    const arr = division ? roles : ranks;
    const colors = division
      ? ['gold', 'blue', 'teal', 'slate']
      : [
          'gold',
          'gold',
          'blue',
          'blue',
          'teal',
          'teal',
          'purple',
          'purple',
          'green',
          'green',
          'green',
          'green',
          'slate',
        ];
    const entry = arr[index];
    if (!entry) return '';
    return `${division ? app.station.image(index, 'roles') : ''}<span class="position-plate ${colors[index] || 'slate'}"><strong>${esc(entry[0])}</strong><small>${esc(entry[1])}</small></span>`;
  }

  function renderOfficerProfile() {
    const o = shared.data.officers.find(x => x.id === shared.profileId);
    if (!o) {
      shared.profileId = null;
      app.navigation.render();
      return;
    }
    const field = (label, html, wide = false) =>
      `<div class="profile-field${wide ? ' wide' : ''}"><dt>${label}</dt><dd>${html}</dd></div>`;
    const dupN = new Set(
        app.roster
          .duplicateGroups('number')
          .flat()
          .map(x => x.id)
      ),
      dupL = new Set(
        app.roster
          .duplicateGroups('locker')
          .flat()
          .map(x => x.id)
      );
    const idValue = (key, dup) =>
      app.personnel.displayValue(o[key]) +
      (app.roster.identifierIssue(o, key, dup)
        ? `<span class="english duplicate-cell">${esc(app.roster.identifierIssue(o, key, dup))}</span>`
        : '');
    const fields = [
      field(
        '警員姓名',
        esc(o.name) +
          app.personnel.englishNameLine(o, 'profile-english-name') +
          (app.personnel.isFormer(o)
            ? '<span class="english" style="color:var(--red)">離職／革職</span>'
            : '')
      ),
      field(app.personnel.isFormer(o) ? '原警員編號' : '警員編號', idValue('number', dupN)),
      field('職位', positionPlate(o.rank)),
      field('警銜', app.core.rankInsignia(o.rank)),
      field('電話', app.personnel.displayValue(o.phone)),
      field('BB Call號碼', app.personnel.displayValue(o.bbcall)),
      field('私人櫃號碼', idValue('locker', dupL)),
      field('部門資格', departmentQualifications(o)),
      field('Discord', app.personnel.displayValue(o.discord)),
      field('備註', app.personnel.displayValue(o.notes)),
      field(
        '獎懲紀錄',
        `<span class="count-good">獎勵 ${o.rewards ?? 0} 次</span> ／ <span class="count-bad">懲罰 ${o.penalties ?? 0} 次</span>`
      ),
      field('入職日期', app.personnel.displayValue(o.hireDate)),
      field(app.personnel.isFormer(o) ? '離職日期' : '升職／降職日期', app.personnel.dateEvents(o)),
    ];
    $('sectionCode').textContent =
      (shared.active === 'departments' ? '02' : shared.active === 'former' ? '07' : '01') +
      ' / INDIVIDUAL RECORD';
    $('pageTitle').textContent = '警員個人檔案';
    $('pageSub').textContent = '完整人事資料 · ' + o.name;
    $('mainAction').hidden = true;
    $('view').innerHTML =
      `<div class="profile-panel"><button type="button" class="profile-back" data-action="back-roster">← 返回${shared.active === 'departments' ? '部門名冊' : shared.active === 'former' ? '離職／革職名冊' : '警員名冊'}</button><section class="panel"><div class="panel-head"><div class="profile-heading"><div><div class="eyebrow">PERSONNEL FILE / ${esc(o.number)}</div><h2 tabindex="-1" id="profileName">${esc(o.name)}</h2>${app.personnel.englishNameLine(o, 'profile-english-name')}<span class="english">${esc(ranks[o.rank][1])}</span></div>${app.core.rankInsignia(o.rank)}</div><div class="profile-actions">${shared.isAdmin ? `<button class="primary" data-action="edit-officer" data-id="${esc(o.id)}">編輯警員</button>` : ''}</div></div><dl class="profile-fields">${fields.join('')}</dl>${app.personnel.isFormer(o) ? '' : `<div class="profile-extra"><div class="eyebrow record-heading">車輛資格 / VEHICLE QUALIFICATION</div>${app.core.vehicleQualification(o.rank)}</div>`}<div class="panel-foot"><span>${esc(app.station.identity().code)} / INTERNAL RECORD</span><span>${esc(app.permissions.currentRoleName())}</span></div></section></div>`;
  }

  renderOfficerProfile = app.permissions.readonlyRender(renderOfficerProfile, 'personnel');

  const careerRank = n => (Number.isInteger(n) ? ranks[n]?.[0] || '未知職位' : '—');

  function careerChanges(row) {
    const b = row.before,
      a = row.after;
    if (!b && a) return ['新增人事檔案（紀錄當時職位：' + careerRank(a.rank) + '）'];
    if (b && !a) return ['人事檔案移除'];
    if (!a || !b) return [];
    const changes = [];
    if (b.rank !== a.rank)
      changes.push(
        ((row.promoted ?? (a.rank < b.rank)) ? '升職' : '降職') +
          '：' +
          careerRank(b.rank) +
          ' → ' +
          careerRank(a.rank)
      );
    if (b.former !== a.former) changes.push(a.former ? '轉為離職／革職' : '恢復在職標記');
    for (const [k, l] of [
      ['hireDate', '入職日期'],
      ['promotionDate', '升職日期'],
      ['demotionDate', '降職日期'],
      ['resignationDate', '離職日期'],
    ])
      if ((b[k] || '') !== (a[k] || ''))
        changes.push(l + '：' + (b[k] || '未登記') + ' → ' + (a[k] || '未登記'));
    const deptName = id =>
      shared.data.departments.find(d => d.id === id)?.name || '已移除部門（' + id + '）';
    const mb = new Map((b.memberships || []).map(m => [m.deptId, m])),
      ma = new Map((a.memberships || []).map(m => [m.deptId, m]));
    for (const id of new Set([...mb.keys(), ...ma.keys()])) {
      const old = mb.get(id),
        cur = ma.get(id);
      if (!old) changes.push('加入部門：' + deptName(id));
      else if (!cur) changes.push('離開部門：' + deptName(id));
      else if (old.role !== cur.role)
        changes.push(
          '部門職位：' +
            deptName(id) +
            ' · ' +
            (roles[old.role]?.[0] || '—') +
            ' → ' +
            (roles[cur.role]?.[0] || '—')
        );
      if (
        old &&
        cur &&
        JSON.stringify(old.asdQualifications || []) !== JSON.stringify(cur.asdQualifications || [])
      )
        changes.push(
          'ASD 資格異動：' +
            deptName(id) +
            ' · ' +
            (old.asdQualifications || []).join('、') +
            ' → ' +
            (cur.asdQualifications || []).join('、')
        );
      if (
        old &&
        cur &&
        JSON.stringify(old) !== JSON.stringify(cur) &&
        old.role === cur.role &&
        JSON.stringify(old.asdQualifications || []) === JSON.stringify(cur.asdQualifications || [])
      )
        changes.push('部門資料更新：' + deptName(id));
    }
    return changes;
  }

  async function openCareer(id) {
    if (!can('history') || !shared.authToken || shared.offlineMode) return;
    const o = shared.data.officers.find(x => x.id === id);
    if (!o) return;
    const epoch = shared.accessEpoch,
      token = shared.authToken,
      dlg = app.settings.makeV78Dialog('careerDialog', o.name + ' · 人事歷程'),
      body = dlg.querySelector('[data-v78-body]');
    body.innerHTML = `<p class="sub">僅列出留存 LOG 的實際異動（按儲存時間排序），不推測啟用 LOG 以前的升遷。日期更正、還原亦會列出。</p><div class="notice">目前名冊：${esc(careerRank(o.rank))} · 入職 ${esc(o.hireDate || '未登記')} · 最近升職 ${esc(o.promotionDate || '未登記')} · 最近降職 ${esc(o.demotionDate || '未登記')} · 離職 ${esc(o.resignationDate || '未登記')}</div><div id="careerList"></div><p id="careerStatus" role="status"></p><button id="careerMore" type="button">讀取歷程</button>`;
    let cursor = null;
    const more = $('careerMore'),
      status = $('careerStatus'),
      list = $('careerList');
    async function load() {
      if (!dlg.open || !can('history') || epoch !== shared.accessEpoch || token !== shared.authToken)
        return;
      more.disabled = true;
      status.textContent = '讀取中…';
      try {
        const rows = await app.supabase.cloudRPC(
          'tcpd_career_history',
          { officer_id: id, before_revision: cursor },
          token
        );
        if (!dlg.open || epoch !== shared.accessEpoch || !can('history')) return;
        if (!Array.isArray(rows)) throw Error('資料格式錯誤');
        for (const row of rows) {
          const changes = careerChanges(row);
          list.insertAdjacentHTML(
            'beforeend',
            `<article class="v78-career-item"><strong>${esc(app.archives.archiveTime(row.created_at))} · ${esc(app.archives.archiveAction(row.action))} · v${esc(row.revision)}</strong><ul>${(changes.length ? changes : ['人事欄位更新']).map(s => `<li>${esc(s)}</li>`).join('')}</ul></article>`
          );
        }
        cursor = rows.at(-1)?.revision ?? cursor;
        status.textContent =
          rows.length === 50
            ? '可繼續載入較早紀錄'
            : list.children.length
              ? '已讀取所有留存異動'
              : '目前留存 LOG 沒有此警員的人事異動。';
        more.hidden = rows.length < 50;
        more.textContent = '載入較早紀錄';
      } catch (e) {
        if (dlg.open) status.textContent = '讀取失敗：' + e.message;
      } finally {
        more.disabled = false;
      }
    }
    more.onclick = load;
    void load();
  }

  const profileV78 = renderOfficerProfile;

  renderOfficerProfile = function (...args) {
    const r = profileV78.apply(this, args);
    if (can('history') && !shared.offlineMode && shared.profileId) {
      const container = $('view').querySelector('.profile-actions');
      if (container) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = '人事歷程';
        b.onclick = () => void openCareer(shared.profileId);
        container.append(b);
      }
    }
    return r;
  };

  return Object.freeze({
    qualifiedDepartments,
    departmentQualifications,
    compactQualifications,
    positionPlate,
    renderOfficerProfile,
  });
};
