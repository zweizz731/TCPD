/* TCPD-V7.40 */
'use strict';

// 案件只存一份，依規模由小到大排列。優先級永遠使用同一份清單的反序。
const createRobbery = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { openModal, confirmModal, fieldError, commit } = app.navigation;
  const documentId = 'tcpd-robbery-rules';
  const isRulebook = d => d.id === documentId;
  const editable = () => shared.active === 'robbery' && app.permissions.can('documents') &&
    !!shared.authToken && !shared.localPreview;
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
  const keys = Object.keys(columns);
  const heading = [...Object.values(columns), '補充細節'].join('\t');
  const generalHeading = '\n\n共通規則\n';
  const lines = value => value.split('\n').map(s => s.trim()).filter(Boolean);

  function encode(book) {
    const rows = book.cases.map(c => [...keys.map(k => c[k] || ''), c.extra || ''].join('\t'));
    return [heading, ...rows].join('\n') + generalHeading + book.general.join('\n');
  }

  function read() {
    const doc = shared.data.documents.find(isRulebook);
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

  function save(book, message) {
    if (!editable() || !$('modal').open) return;
    const description = encode(book);
    const documents = shared.data.documents;
    const current = documents.find(isRulebook);
    if (description === current?.description) return $('modal').close();
    if (description.length > 30000) return fieldError('搶案規則總長度超過 30,000 字，請縮短內容。');
    if (current) current.description = description;
    else {
      if (documents.length >= 500) return fieldError('文件數量已達上限。');
      documents.push({ id: documentId, title: '搶案規則', url: 'https://zweizz731.github.io/TCPD/#robbery', description });
    }
    commit(message);
  }

  function editCase(book, index) {
    if (!editable()) return;
    const item = book.cases[index], draft = item || {};
    const order = book.cases.filter((_, i) => i !== index);
    const position = order.concat(null).map((next, i) =>
      `<option value="${i}" ${i === index ? 'selected' : ''}>${i + 1} · ${next ? esc(next.name) + '之前' : '排在最後'}</option>`
    ).join('');
    const input = (k, attrs = '') => `<label class="field">${columns[k]}<input name="${k}" value="${esc(draft[k])}" ${attrs}></label>`;
    const count = 'type="number" min="0" step="1" placeholder="名"';
    const vehicles = 'placeholder="台，可輸入 1+1"';
    openModal('TCPD / ROBBERY RULES', item ? '編輯案件' : '新增案件', `
      <div class="case-form">
        ${input('name', 'required')}
        <label class="field">案件排序（由小到大）<select name="position">${position}</select></label>
        <div class="case-wide">${input('condition', 'placeholder="例如快閃"')}</div>
        ${input('people', count)}${input('cars', vehicles)}
        ${input('police', count)}${input('patrol', vehicles)}
        <div class="case-wide">${input('note')}</div>
        <div class="case-wide">${input('limit', 'placeholder="未分區時填寫"')}</div>
        ${input('city')}${input('central')}
        <label class="field case-wide">補充細節<textarea name="extra" rows="2" placeholder="每行一項">${esc(draft.extra?.replaceAll('\t', '\n'))}</textarea></label>
        <p class="sub case-wide">除案件名稱外，清空欄位並儲存即可移除內容。優先級會依案件排序自動反向排列。</p>
      </div>`, () => {
        if (!editable()) return;
        const fields = new FormData($('modalForm'));
        const row = Object.fromEntries(keys.map(k => [k, fields.get(k).replaceAll('\t', ' ').trim()]));
        if (!row.name) return fieldError('請輸入案件名稱。');
        if (order.some(c => c.name.toLowerCase() === row.name.toLowerCase())) return fieldError('案件名稱已存在。');
        for (const key of ['cars', 'patrol']) {
          row[key] = row[key].replace(/\s/g, '').replaceAll('＋', '+').replace(/台$/, '');
          if (row[key] && !/^\d+(\+\d+)*$/.test(row[key])) return fieldError(columns[key] + '請輸入整數或以 + 分隔，例如 1+1。');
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

  function row(c, i, manage) {
    const limits = [['', c.limit], ['城市', c.city], ['中部', c.central]]
      .filter(([, value]) => value)
      .map(([area, value]) => `<div>${area ? `<span>${area}</span>` : ''}${esc(value)}</div>`).join('');
    return `<tr id="case-${i}" tabindex="-1">
      <th scope="row"><strong>${esc(c.name)}</strong>${c.condition ? `<span class="case-condition">${esc(c.condition)}</span>` : ''}
        ${c.note ? `<small>${esc(c.note)}</small>` : ''}
        ${c.extra ? `<small>${esc(c.extra.replaceAll('\t', '\n'))}</small>` : ''}</th>
      <td class="case-count" data-label="匪徒人數">${quantity(c.people, '名')}</td>
      <td class="case-count" data-label="車輛上限">${quantity(c.cars, '台')}</td>
      <td class="case-count police" data-label="警察人數">${quantity(c.police, '名')}</td>
      <td class="case-count police" data-label="車輛上限">${quantity(c.patrol, '台')}</td>
      <td class="case-limits">${limits || '<span class="case-dash">—</span>'}</td>
      ${manage ? `<td class="case-actions"><button class="small" data-case-edit="${i}">編輯</button>
        <button class="small danger" data-case-delete="${i}">刪除</button></td>` : ''}
    </tr>`;
  }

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
    const priority = cases.map((c, i) =>
      `<li><button type="button" data-case-jump="${i}">${esc(c.name)}</button></li>`
    ).reverse().join('');
    view.innerHTML = `<div class="case-page"><div class="case-layout">
      <section class="panel case-details" aria-labelledby="casesHeading">
        <div class="panel-head"><h2 id="casesHeading">案件細則</h2><span class="case-order">由小到大</span></div>
        ${cases.length ? `<table class="case-table" aria-labelledby="casesHeading">
          <thead><tr><th rowspan="2" scope="col">案件名稱</th>
            <th colspan="2" scope="colgroup">匪徒</th><th colspan="2" scope="colgroup" class="police">警察</th>
            <th rowspan="2" scope="col">火力上限</th>${manage ? '<th rowspan="2" scope="col">操作</th>' : ''}
          </tr><tr><th scope="col">人數</th><th scope="col">車輛上限</th>
            <th class="police" scope="col">人數</th><th class="police" scope="col">車輛上限</th></tr></thead>
          <tbody>${cases.map((c, i) => row(c, i, manage)).join('')}</tbody>
        </table>` : '<p class="record-empty">尚無案件。</p>'}
      </section>
      <aside class="case-side">
        <section class="panel case-priority" aria-labelledby="priorityHeading">
          <div class="panel-head"><div><h2 id="priorityHeading">案件響應優先級</h2>
            ${cases.length ? '<p class="case-hint">點選案名查看細則</p>' : ''}</div></div>
          <ol role="list">${priority}</ol>
        </section>
        <section class="panel case-general"><div class="panel-head"><h2>共通規則</h2>
          ${manage ? '<button class="small" id="editGeneralRules">編輯</button>' : ''}</div>
          ${general.length ? `<ul>${general.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="record-empty">尚無共通規則。</p>'}
        </section>
      </aside>
    </div></div>`;
    const page = view.querySelector('.case-page');
    page.onclick = e => {
      const button = e.target.closest('button');
      if (!button || !page.isConnected) return;
      const { caseJump, caseEdit, caseDelete } = button.dataset;
      if (caseJump !== undefined) {
        const target = $('case-' + caseJump);
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center' });
        return;
      }
      if (!editable()) return;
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
