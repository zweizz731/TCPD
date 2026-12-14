/* TCPD-V7.53 */
'use strict';

// 案件只存一份，依規模由小到大排列。優先級永遠使用同一份清單的反序。
const createRobbery = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { openModal, confirmModal, fieldError, commit } = app.navigation;
  const documentId = 'tcpd-robbery-rules';
  const toolsId = 'tcpd-robbery-tools';
  const isRulebook = d => d.id === documentId || d.id === toolsId;
  const editable = () => shared.active === 'robbery' && app.permissions.can('documents') &&
    !!shared.authToken && !shared.localPreview;
  const defaultTools = {
    title: '搶劫用具',
    items: ['金屬探測器', '訊號分析儀', '焊接器', '熱熔劑', '電線鉗', '搶劫萬能鑰匙'],
    note: '看到可沒收，也可選擇不沒收 (屬於自由裁量範疇)',
  };
  const defaults = {
    cases: [
      { name: 'ATM', condition: '快閃', people: '1', cars: '1', police: '2', patrol: '2' },
      { name: '走私車', people: '2', cars: '1', police: '3', patrol: '2', limit: '手槍' },
      { name: '便利店', people: '3', cars: '1+1', police: '4', patrol: '2', city: '手槍', central: '衝鋒槍', note: '第二台必須為接應車' },
      { name: '銀行分行', people: '5', cars: '3', police: '7', patrol: '4', city: '手槍', central: '衝鋒槍', note: '第三台必須為接應車' },
      { name: '機場搶劫', condition: '快閃，看到人即可開槍', people: '5', cars: '3', police: '7', patrol: '4', city: '衝鋒槍', central: '步槍', note: '第三台必須為接應車' },
      { name: '超市', people: '6', cars: '3', police: '8', patrol: '4', limit: '衝鋒槍', note: '第三台必須為接應車' },
      { name: '珠寶店', condition: '必需要槍戰', people: '7', police: '9', limit: '衝鋒槍' },
      { name: '下水道搶劫', condition: '必需要槍戰', people: '7', police: '9', limit: '衝鋒槍' },
      { name: '洞穴金庫', condition: '必需要槍戰', people: '9', police: '11', limit: '步槍' },
    ],
    general: [
      '警察人質車不計算在內。',
      '可自由分配接應車數量，但不得超過該案的車輛上限。',
      '例如 2+1 / 1+2。',
    ],
  };

  // 以可讀的定位字元分欄文字保存文件。舊版驗證、歷史還原和備份都保留 description。
  const columns = {
    name: '案件名稱', condition: '案件條件', people: '匪徒人數', cars: '匪徒車輛上限',
    police: '警察人數', patrol: '警察車輛上限', limit: '火力上限', city: '城市火力上限',
    central: '中部火力上限', note: '車輛備註',
  };
  // 已存的文件沿用原始表頭，介面可獨立調整用詞。
  const labels = { ...columns, people: '歹徒人數', cars: '歹徒車輛上限', note: '歹徒車輛備註' };
  const keys = Object.keys(columns);
  const heading = [...Object.values(columns), '補充細節'].join('\t');
  const generalHeading = '\n\n共通規則\n';
  const lines = value => value.split('\n').map(s => s.trim()).filter(Boolean);

  function encode(book) {
    const rows = book.cases.map(c => [...keys.map(k => c[k] || ''), c.extra || ''].join('\t'));
    return [heading, ...rows].join('\n') + generalHeading + book.general.join('\n');
  }

  function read() {
    const doc = shared.data.documents.find(d => d.id === documentId);
    if (!doc) return defaults;
    const split = doc.description.indexOf(generalHeading);
    const [header, ...rows] = doc.description.slice(0, split).split('\n');
    if (split < 0 || header !== heading) throw Error('搶案規則文件格式有誤。');
    const cases = rows.map(row => {
      const fields = row.split('\t');
      if (!fields[0] || fields.length < keys.length + 1) throw Error('案件欄位格式有誤。');
      return { ...Object.fromEntries(keys.map((k, i) => [k, fields[i]])), extra: fields.slice(keys.length).join('\t') };
    });
    return { cases, general: lines(doc.description.slice(split + generalHeading.length)) };
  }

  // 用具獨立存放，每行一項，首個空行後保留說明。已清空的清單不再載入預設值。
  function readTools() {
    const doc = shared.data.documents.find(d => d.id === toolsId);
    if (!doc) return defaultTools;
    const [list, ...note] = doc.description.split('\n\n');
    return { title: doc.title, items: lines(list), note: note.join('\n\n') };
  }

  function saveDocument(id, title, description, message) {
    if (!editable() || !$('modal').open) return;
    const documents = shared.data.documents;
    const current = documents.find(d => d.id === id);
    if (current && id === documentId) title = current.title;
    if (current && description === current.description && title === current.title) return $('modal').close();
    if (description.length > 30000) return fieldError('搶案規則總長度超過 30,000 字，請縮短內容。');
    if (current) Object.assign(current, { title, description });
    else {
      if (documents.length >= 500) return fieldError('文件數量已達上限。');
      documents.push({ id, title, url: 'https://zweizz731.github.io/TCPD/#robbery', description });
    }
    commit(message);
  }

  function save(book, message) {
    saveDocument(documentId, '搶案規則', encode(book), message);
  }

  function editTools(tools) {
    if (!editable()) return;
    const epoch = shared.accessEpoch;
    const row = name => `<div class="case-tool-row">
      <input name="tool" aria-label="用具名稱" placeholder="輸入用具名稱" value="${esc(name)}">
      <button type="button" class="small danger" data-remove-tool>刪除</button>
    </div>`;
    openModal('TCPD / ROBBERY RULES', '編輯用具清單', `
      <label class="field">標題<input name="toolTitle" required maxlength="200" value="${esc(tools.title)}"></label>
      <div class="split"><strong>用具名稱</strong><button type="button" class="small" id="addTool">＋ 新增用具</button></div>
      <div id="toolRows">${tools.items.map(row).join('')}</div>
      <label class="field">下方說明<textarea name="toolNote" rows="2">${esc(tools.note)}</textarea></label>`,
      () => {
        if (!editable() || epoch !== shared.accessEpoch) return;
        const fields = new FormData($('modalForm'));
        const title = fields.get('toolTitle').trim();
        if (!title) return fieldError('請輸入標題。');
        const items = fields.getAll('tool').map(name => name.trim()).filter(Boolean);
        const note = fields.get('toolNote').trim();
        saveDocument(toolsId, title, items.join('\n') + '\n\n' + note, '已更新用具清單');
      }, '儲存變更');
    const rows = $('toolRows');
    $('addTool').onclick = () => {
      rows.insertAdjacentHTML('beforeend', row(''));
      rows.lastElementChild.querySelector('input').focus();
    };
    rows.onclick = e => {
      if (e.target.closest('[data-remove-tool]')) e.target.closest('.case-tool-row').remove();
    };
  }

  function editCase(book, index) {
    if (!editable()) return;
    const item = book.cases[index], draft = item || {};
    const order = book.cases.filter((_, i) => i !== index);
    const position = order.concat(null).map((next, i) =>
      `<option value="${i}" ${i === index ? 'selected' : ''}>${i + 1} · ${next ? esc(next.name) + '之前' : '排在最後'}</option>`
    ).join('');
    const input = (k, attrs = '') => `<label class="field">${labels[k]}<input name="${k}" value="${esc(draft[k])}" ${attrs}></label>`;
    const count = 'type="number" min="0" step="1" placeholder="人"';
    const vehicles = 'placeholder="台，可輸入 1+1"';
    openModal('TCPD / ROBBERY RULES', item ? '編輯案件' : '新增案件', `
      <div class="case-form">
        ${input('name', 'required')}
        <label class="field">案件等級<select name="position">${position}</select></label>
        <div class="case-wide">${input('condition', 'placeholder="例如快閃"')}</div>
        ${input('people', count)}${input('cars', vehicles)}
        ${input('police', count)}${input('patrol', vehicles)}
        <div class="case-wide">${input('note')}</div>
        <div class="case-wide">${input('limit', 'placeholder="未分區時填寫"')}</div>
        ${input('city')}${input('central')}
        <label class="field case-wide">補充細節<textarea name="extra" rows="2" placeholder="每行一項">${esc(draft.extra?.replaceAll('\t', '\n'))}</textarea></label>
        <p class="sub case-wide">儲存後，案件響應優先級會依所選等級自動更新。除案件名稱外，清空欄位並儲存即可移除內容。</p>
      </div>`, () => {
        if (!editable()) return;
        const fields = new FormData($('modalForm'));
        const row = Object.fromEntries(keys.map(k => [k, fields.get(k).replaceAll('\t', ' ').trim()]));
        if (!row.name) return fieldError('請輸入案件名稱。');
        if (order.some(c => c.name.toLowerCase() === row.name.toLowerCase())) return fieldError('案件名稱已存在。');
        for (const key of ['cars', 'patrol']) {
          row[key] = row[key].replace(/\s/g, '').replaceAll('＋', '+').replace(/台$/, '');
          if (row[key] && !/^\d+(\+\d+)*$/.test(row[key])) return fieldError(labels[key] + '請輸入整數或以 + 分隔，例如 1+1。');
        }
        row.extra = lines(fields.get('extra').replaceAll('\t', ' ')).join('\t');
        const cases = order.slice();
        cases.splice(Number(fields.get('position')), 0, row);
        save({ ...book, cases }, item ? '已更新案件' : '已新增案件');
      });
  }

  function editGeneral(book) {
    if (!editable()) return;
    openModal('TCPD / ROBBERY RULES', '編輯共通規則',
      `<label class="field">共通規則<textarea name="general" rows="8">${esc(book.general.join('\n'))}</textarea></label>
       <p class="sub">每行一條規則，換行新增，刪除整行即可移除。</p>`,
      () => save({ ...book, general: lines($('modalForm').elements.general.value) }, '已更新共通規則'));
  }

  const quantity = (value, unit) => value
    ? `<strong>${esc(value)}</strong><span>${unit}</span>`
    : '<span class="case-dash">—</span>';

  function party(title, people, cars, note = '') {
    return `<div class="case-party">
      <h4>${title}</h4>
      <div class="case-count">${quantity(people, '人')}</div>
      <div class="case-cars"><div class="case-count">${quantity(cars, '台')}</div>${
        note ? `<small>${esc(note).replace('必須', '必須<wbr>')}</small>` : ''
      }</div>
    </div>`;
  }

  function caseDetails(c, i, manage) {
    const limits = [['', c.limit], ['城市', c.city], ['中部', c.central]]
      .filter(([, value]) => value)
      .map(([area, value]) => `<span>${area ? `<span>${area}</span>` : ''}${esc(value)}</span>`).join('');
    return `<article class="case-entry" id="case-${i}">
      <div class="case-heading">
        <h3><strong>${esc(c.name)}</strong>${c.condition ? `<span class="case-condition">（${esc(c.condition)}）</span>` : ''}</h3>
        <div class="case-limit-line">火力上限<div class="case-limits">${limits || '<span class="case-dash">—</span>'}</div></div>
        ${manage ? `<div class="case-actions"><button class="small" data-case-edit="${i}">編輯</button>
          <button class="small danger" data-case-delete="${i}">刪除</button></div>` : ''}
      </div>
      <div class="case-parties">
        ${party('歹徒', c.people, c.cars, c.note)}
        ${party('警察', c.police, c.patrol)}
      </div>
      ${c.extra ? `<p class="case-extra">${esc(c.extra.replaceAll('\t', '\n'))}</p>` : ''}
    </article>`;
  }

  const downArrow = `<svg class="case-arrow" aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"
    fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 2v13m-5-5 5 5 5-5"/></svg>`;

  function render() {
    const view = $('view'), manage = editable();
    $('mainAction').hidden = !manage;
    let book;
    try {
      book = read();
    } catch (error) {
      $('mainAction').hidden = true;
      view.textContent = error.message;
      return;
    }
    const { cases, general } = book;
    const tools = readTools();
    const priority = cases.slice().reverse().map((c, i) =>
      `<li>${i ? downArrow : ''}<span>${esc(c.name)}</span></li>`
    ).join('');
    view.innerHTML = `<div class="case-page"><div class="case-layout">
      <section class="panel case-details" aria-labelledby="casesHeading">
        <div class="panel-head"><h2 id="casesHeading">案件細則</h2></div>
        ${cases.map((c, i) => caseDetails(c, i, manage)).join('') || '<p class="record-empty">尚無案件。</p>'}
      </section>
      <aside class="case-side">
        <section class="panel case-priority" aria-labelledby="priorityHeading">
          <div class="panel-head"><h2 id="priorityHeading">案件響應優先級</h2></div>
          <ol role="list">${priority}</ol>
        </section>
        <section class="panel case-tools" aria-labelledby="toolsHeading">
          <div class="panel-head"><h2 id="toolsHeading">${esc(tools.title)}</h2>
            ${manage ? '<button class="small" id="editTools" aria-label="編輯用具清單">編輯</button>' : ''}</div>
          ${tools.items.length ? `<ul>${tools.items.map(name => `<li>${esc(name)}</li>`).join('')}</ul>` : '<p class="record-empty">尚未新增用具。</p>'}
          ${tools.note ? `<p class="case-tools-note">${esc(tools.note)}</p>` : ''}
        </section>
        <section class="panel case-general"><div class="panel-head"><h2>共通規則</h2>
          ${manage ? '<button class="small" id="editGeneralRules">編輯</button>' : ''}</div>
          ${general.length ? `<ul>${general.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="record-empty">尚無共通規則。</p>'}
        </section>
      </aside>
    </div></div>`;
    if (!manage) return;
    const page = view.querySelector('.case-page');
    page.onclick = e => {
      const button = e.target.closest('button');
      if (!button || !page.isConnected || !editable()) return;
      const { caseEdit, caseDelete } = button.dataset;
      if (button.id === 'editTools') return editTools(tools);
      if (button.id === 'editGeneralRules') return editGeneral(book);
      if (caseEdit !== undefined) return editCase(book, Number(caseEdit));
      if (caseDelete !== undefined) {
        const index = Number(caseDelete);
        confirmModal('刪除案件', `確定刪除「${cases[index].name}」？案件響應優先級也會移除此案。`,
          () => save({ ...book, cases: cases.filter((_, i) => i !== index) }, '已刪除案件'));
      }
    };
  }

  function addCase() {
    if (!editable()) return;
    const book = read();
    editCase(book, book.cases.length);
  }

  return Object.freeze({ isRulebook, render, addCase });
};
