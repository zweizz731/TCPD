/* TCPD-V7.57 */
'use strict';

// 陣列順序代表高低，id 對應名冊與歷史資料，停用或移動都不會重編。
const createStation = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const labels = { ranks: '警察階級', roles: '部門職位' };
  const initial = list => list.map(([zh, en], id) => ({ id, zh, en, enabled: true, icon: null }));
  const defaults = {
    ranks: initial(app.seeds.ranks),
    roles: initial(app.core.roles),
    identity: {
      code: 'TCPD', name: '時間警察局', english: 'Time City Police Department',
      subtitle: '警務管理系統', logo: null, ...app.permissions.roleNames,
      heading: '## 🎖️ 晉升為 {英文階級}',
      template: [
        '# {警局簡稱}-內部公告-{編號}',
        '鑑於以下人員於執勤期間表現良好、克盡職守，經高層評核後，現正式批准晉升以下人員之職級，並由即日起生效：',
        '{名單}',
        '恭喜以上獲得晉升的同仁，望各位繼續保持專業水準，嚴守警規，為維護本市治安共同努力。請相關人員按規定更換相應職級制服及配備。',
        '**發布日期：** {日期}', '@警察',
      ].join('\n\n'),
    },
  };
  const current = () => shared.data.station ?? defaults;
  const identity = () => current().identity;
  const ranks = [], roles = [];
  const ordered = kind => current()[kind];
  const active = kind => ordered(kind).filter(x => x.enabled);
  const lowest = kind => active(kind).at(-1).id;
  const assignable = (kind, id, previous) =>
    ordered(kind).some(x => x.id === id && (x.enabled || previous === id));
  const index = (kind, id) => ordered(kind).findIndex(x => x.id === id);
  const compare = (a, b, kind = 'ranks') => index(kind, a) - index(kind, b);
  const originalIcon = (kind, id) => kind === 'ranks' ? app.seeds.rankInsignias[id] || '' : '';
  const image = (id, kind = 'ranks') => {
    const entry = ordered(kind).find(x => x.id === id);
    const src = entry?.icon ?? originalIcon(kind, id);
    return src ? `<img class="rank-insignia" src="${esc(src)}" alt="${esc(entry.zh)}徽章">` : '';
  };

  const limits = { code: 16, name: 40, english: 80, subtitle: 32, viewer: 24, standard: 24, full: 24, heading: 120, template: 1800 };
  function validate(data) {
    if (data === undefined) return defaults;
    const text = (value, limit, multiline = false) =>
      typeof value === 'string' && value.trim() && value.length <= limit &&
      (multiline || !/[\r\n]/.test(value));
    const validIcon = v => v === null || v === '' || (typeof v === 'string' && v.length <= 85000 &&
      /^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(v));
    const id = data?.identity;
    if (!id || !validIcon(id.logo) ||
      Object.entries(limits).some(([k, max]) => !text(id[k], max, k === 'template')))
      throw Error('請填寫完整的警局名稱、身分名稱與公告範本。');
    if (new Set([id.viewer, id.standard, id.full].map(s => s.trim().toLowerCase())).size !== 3)
      throw Error('三個身分的名稱不能重複。');
    if (id.template.split('{名單}').length !== 2) throw Error('請在範本中保留一個 {名單}。');
    if (!/\{(中文|英文)階級\}/.test(id.heading)) throw Error('請在分組標題加入 {中文階級} 或 {英文階級}。');
    for (const [kind, label] of Object.entries(labels)) {
      const list = data[kind];
      if (!Array.isArray(list) || list.length < defaults[kind].length || list.length > 99)
        throw Error(`${label}需保留原有項目，總數上限為 99。`);
      const ids = new Set(), names = new Set();
      for (const row of list) {
        if (!row || !Number.isInteger(row.id) || row.id < 0 || row.id >= list.length ||
          ids.has(row.id) || !text(row.zh, 32) || !text(row.en, 64) ||
          typeof row.enabled !== 'boolean' || !validIcon(row.icon))
          throw Error(`請確認${label}的中英文名稱和圖片。`);
        const key = row.zh.trim().toLowerCase();
        if (names.has(key)) throw Error(`${label}的中文名稱不可重複。`);
        names.add(key);
        ids.add(row.id);
      }
      if (!list.some(row => row.enabled)) throw Error(`${label}至少要啟用一項。`);
    }
    return data;
  }

  // 只在切換快照時更新顯示，驗證備份時不改動使用中的階級表。
  let loaded, assets;
  function apply() {
    const data = current();
    if (loaded === data) return;
    for (const [kind, table] of Object.entries({ ranks, roles })) {
      table.length = data[kind].length;
      for (const x of data[kind]) table[x.id] = [x.zh, x.en];
    }
    const id = data.identity;
    for (const key of ['viewer', 'standard', 'full']) app.permissions.roleNames[key] = id[key];
    const logo = document.querySelector('.brand-logo'), favicon = document.querySelector('link[rel="icon"]');
    assets ??= { logo: logo.getAttribute('src'), favicon: favicon.getAttribute('href') };
    logo.src = id.logo || assets.logo;
    logo.alt = id.code + ' 標誌';
    favicon.href = id.logo || assets.favicon;
    favicon.type = id.logo ? id.logo.split(/[;:]/)[1] : 'image/png';
    document.title = id.code + ' List';
    document.querySelector('.brand-text strong').textContent = id.code;
    document.querySelector('.brand-subtitle').textContent = id.subtitle;
    document.querySelectorAll('[data-station-code]').forEach(el => el.textContent = id.code);
    document.querySelectorAll('[data-role-name]').forEach(el => el.textContent = id[el.dataset.roleName]);
    loaded = data;
  }

  const editable = () => app.permissions.fullAdmin() && !shared.offlineMode && !shared.localPreview;
  function render() {
    const edit = editable();
    const section = kind => {
      const list = ordered(kind).filter(x => edit || x.enabled);
      let num = 0;
      const cards = list.map(x => {
        const pos = x.enabled ? ++num : 0;
        const tag = edit ? 'button' : 'div';
        return `<${tag} class="rank-item station-item" data-entry="${kind}-${x.id}"
          ${edit ? `type="button" data-edit-position="${kind}" data-id="${x.id}" aria-label="編輯${esc(x.zh)}"` : ''}>
          <span class="ranknum">${pos ? String(pos).padStart(2, '0') : '停用'}</span>
          <span class="station-text"><strong>${esc(x.zh)}</strong><span class="english">${esc(x.en)}</span></span>
          ${image(x.id, kind)}${edit ? '<span class="station-edit">編輯</span>' : ''}</${tag}>`;
      }).join('');
      return `<section class="panel spaced"><div class="panel-head">
        <h2>${labels[kind]} / ${kind === 'ranks' ? 'POLICE RANK' : 'DIVISION ROLE'}</h2>
        ${edit ? `<button type="button" data-add-position="${kind}" class="primary">＋ 新增${labels[kind]}</button>` : ''}
        </div><div class="rank-list">${cards}</div></section>`;
    };
    $('view').innerHTML = (edit ? `<div class="station-tools"><button type="button" id="stationIdentity">警局與身分設定</button>
      <button type="button" id="stationDiscord">Discord 晉升公告範本</button></div>` : '') +
      section('ranks') + section('roles');
    if (!edit) return;
    $('stationIdentity').onclick = () => open('identity');
    $('stationDiscord').onclick = () => open('discord');
    $('view').querySelectorAll('[data-edit-position],[data-add-position]').forEach(button => {
      button.onclick = () => open(button.dataset.editPosition || button.dataset.addPosition,
        button.dataset.id == null ? null : Number(button.dataset.id));
    });
  }

  function open(kind, id = null) {
    if (!editable()) return;
    const { openModal, fieldError, commit } = app.navigation;
    const epoch = shared.accessEpoch, revision = shared.cloudRevision;
    const before = current(), position = Object.hasOwn(labels, kind), discord = kind === 'discord';
    const row = position ? before[kind].find(x => x.id === id) : before.identity;
    const draft = structuredClone(before);
    let icon = (position ? row?.icon : row.logo) ?? null, loading = false;
    const fallback = position ? originalIcon(kind, id) : assets.logo;
    const input = (key, label, max = limits[key]) =>
      `<label class="field">${label}<input id="station-${key}" required maxlength="${max}" value="${esc(row?.[key])}"></label>`;
    const upload = `<div class="station-upload"><div id="stationPreview" tabindex="0" role="group" aria-label="圖片貼上區" aria-describedby="stationHint"></div><div>
      <div class="sub">${position ? '徽章' : '警局 Logo'} · PNG、JPG、WebP</div>
      <input type="file" id="stationFile" hidden accept="image/png,image/jpeg,image/webp">
      <div class="station-tools"><button type="button" class="small" id="stationPaste">貼上圖片</button>
        <button type="button" class="small" id="stationPick">上傳圖片</button>${fallback ? '<button type="button" class="small" id="stationReset">還原預設圖片</button>' : ''}
      ${position ? '<button type="button" class="small" id="stationClear">移除圖片</button>' : ''}</div>
      <div class="sub" id="stationHint">也可直接按 Ctrl + V 或 ⌘ + V 貼上。</div>
      </div></div>`;
    let title, body;
    if (position) {
      title = (row ? '編輯' : '新增') + labels[kind];
      const others = before[kind].filter(x => x.id !== id);
      const at = row ? index(kind, id) : others.length;
      body = input('zh', '中文名稱', 32) + input('en', '英文名稱', 64) +
        `<label class="field">排列位置<select id="stationIndex">${[...others, null].map((x, i) =>
          `<option value="${i}" ${at === i ? 'selected' : ''}>${i+1} · ${x ? '排在「' + esc(x.zh) + '」之前' : '排在最後'}</option>`).join('')}</select></label>
         <label class="field">狀態<select id="stationEnabled"><option value="yes">啟用</option><option value="no" ${row?.enabled === false ? 'selected' : ''}>停用</option></select></label>
         <p class="sub station-wide">停用後保留現有指派與歷史紀錄。調整順序會套用至${kind === 'ranks' ? '名冊排序與之後的升降職判定' : '部門名冊排序'}。</p>` + upload;
    } else if (discord) {
      title = 'Discord 晉升公告範本';
      body = `<div class="station-wide">${input('heading', '每組階級標題')}
        <p class="sub">可使用 {中文階級}、{英文階級}。</p></div>
        <label class="field station-wide">公告內容<textarea id="station-template" maxlength="1800" rows="10" required>${esc(row.template)}</textarea></label>
        <p class="sub station-wide">保留一個 {名單}，可插入 {警局簡稱}、{警局名稱}、{編號}、{日期}。</p>
        <button type="button" id="stationOriginal">還原預設範本</button>`;
    } else {
      title = '警局與身分設定';
      body = input('code','警局簡稱') + input('subtitle','網站副標題') + input('name','警局中文名稱') +
        input('english','警局英文名稱') + upload + '<h3 class="station-wide">身分顯示名稱</h3>' +
        input('viewer','警員身分') + input('standard','管理身分') + input('full','完整管理身分');
    }
    openModal('SETTINGS / ' + kind.toUpperCase(), title, `<div class="station-form">${body}</div>`, () => {
      if (!editable() || shared.accessEpoch !== epoch || !$('modal').open) return;
      try {
        app.permissions.permissionGuard('station');
        if (shared.cloudRevision !== revision || current() !== before) throw Error('資料已更新，請重新開啟設定。');
        if (loading) throw Error('請稍候，正在處理圖片。');
        const value = key => $('station-' + key).value.trim();
        if (position) {
          draft[kind] = before[kind].filter(x => x.id !== id);
          draft[kind].splice(Number($('stationIndex').value), 0, {
            id: id ?? before[kind].length, zh: value('zh'), en: value('en'), icon,
            enabled: $('stationEnabled').value === 'yes',
          });
        } else {
          for (const key of Object.keys(limits)) if ($('station-' + key)) draft.identity[key] = value(key);
          if (!discord) draft.identity.logo = icon;
        }
        shared.data.station = validate(draft);
        commit('已更新' + (position ? labels[kind] : title));
      } catch (e) {
        fieldError(e.message);
      }
    });
    const clearError = () => $('formError').hidden = true;
    $('modalBody').querySelector('.station-form').oninput = clearError;
    if (discord) {
      $('stationOriginal').onclick = () => {
        clearError();
        for (const key of ['heading','template']) $('station-' + key).value = defaults.identity[key];
      };
      return;
    }
    const file = $('stationFile');
    const preview = () => {
      const src = icon ?? fallback;
      $('stationPreview').innerHTML = src ? `<img src="${esc(src)}" alt="圖片預覽">` : '無圖片';
    };
    const alive = () => file === $('stationFile') && $('modal').open && epoch === shared.accessEpoch && editable();
    const change = src => {
      icon = src;
      file.value = '';
      $('formError').hidden = true;
      preview();
    };
    if ($('stationReset')) $('stationReset').onclick = () => change(null);
    if ($('stationClear')) $('stationClear').onclick = () => change('');
    $('stationPick').onclick = () => file.click();
    const zone = $('stationPreview'), paste = $('stationPaste');
    zone.onclick = () => zone.focus();
    async function receive(source) {
      if (!source || loading || !alive()) return;
      const controls = [file, paste, $('stationPick'), $('modalSave'), $('stationReset'), $('stationClear')].filter(Boolean);
      loading = true;
      controls.forEach(el => el.disabled = true);
      zone.setAttribute('aria-busy', 'true');
      try {
        const picture = await source;
        if (!alive()) return;
        const src = await app.catalog.prepareUniformImage(picture, position ? 192 : 384);
        if (alive()) change(src);
      } catch (e) {
        if (alive()) { file.value = ''; fieldError(e.message); }
      } finally {
        loading = false;
        zone.removeAttribute('aria-busy');
        if (alive()) controls.forEach(el => el.disabled = false);
      }
    }
    file.onchange = () => receive(file.files[0]);
    app.images.bindImagePaste({
      button: paste, zone, scope: $('modalBody'), receive, report: fieldError, isCurrent: alive,
    });
    preview();
  }

  return Object.freeze({
    ranks, roles, identity, ordered, active, lowest, assignable, compare, image, validate, apply, render,
    assets: () => assets,
  });
};
