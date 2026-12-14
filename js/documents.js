/* TCPD-V7.58 */
'use strict';

// 警用文件與罰則編輯
const createDocuments = app => {
  const { shared } = app;
  const { $, esc, uid } = app.core;
  const { can } = app.permissions;
  const { notify, openModal, fieldError, commit } = app.navigation;

  function validDocUrl(v) {
    if (v === 'attachment:TC2.html') return true;
    try {
      const u = new URL(v);
      return ['https:', 'http:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password;
    } catch {
      return false;
    }
  }

  function validateDocuments(list) {
    if (list === undefined) list = app.seeds.DOCUMENT_SEED;
    if (!Array.isArray(list) || list.length > 500) throw Error('文件資料格式無效。');
    const ids = new Set();
    return list.map(d => {
      if (
        !d ||
        typeof d.id !== 'string' ||
        !d.id ||
        d.id.length > 100 ||
        ids.has(d.id) ||
        typeof d.title !== 'string' ||
        !d.title.trim() ||
        d.title.length > 200 ||
        typeof d.url !== 'string' ||
        d.url.length > 2000 ||
        !validDocUrl(d.url) ||
        typeof d.description !== 'string' ||
        d.description.length > 30000
      )
        throw Error('文件標題、網址或說明無效。');
      ids.add(d.id);
      return {
        id: d.id,
        title: d.title.trim(),
        url: d.url,
        description: d.description,
        ...(d.fineRules !== undefined ? { fineRules: app.fines.validateFineRules(d.fineRules) } : {}),
      };
    });
  }

  function documentDescription(text) {
    return esc(text)
      .replaceAll(
        '請要求檢視者權限，並在訊息輸入戲內名字',
        '請申請文件的唯讀存取權，並在訊息中輸入戲內名字'
      )
      .replace(/\[重點\]([\s\S]*?)\[\/重點\]/g, '<mark>$1</mark>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  }

  // V7.5: maintain fine rules as part of the existing cloud documents record.
  function fineRulesFor(d) {
    return app.fines.validateFineRules(d?.fineRules ?? app.fines.FINE_RULE_SEED);
  }

  let fineUrlCache = new Map();

  function fineCalculatorUrl(d = shared.data.documents.find(x => x.url === 'attachment:TC2.html')) {
    if (
      d &&
      ['http:', 'https:'].includes(location.protocol) &&
      !shared.offlineMode &&
      navigator.onLine !== false
    ) {
      const u = new URL(location.href);
      u.search = '';
      u.hash = '';
      u.searchParams.set(app.fines.FINE_ROUTE_PARAM, d.id);
      return u.href;
    }
    const rules = fineRulesFor(d),
      key = JSON.stringify(rules),
      id = d?.id ?? 'default',
      old = fineUrlCache.get(id);
    if (old?.key === key) return old.url;
    const bytes = Uint8Array.from(atob(app.fines.FINE_TEMPLATE), c => c.charCodeAt(0));
    let html = new TextDecoder('utf-8').decode(bytes);
    const payload = key.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    html = html
      .replace('__TCPD_FINE_DATA__', () => payload)
      .replace(
        /<meta charset="utf-8">/i,
        `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">`
      );
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    fineUrlCache.set(id, { key, url });
    if (old) URL.revokeObjectURL(old.url);
    return url;
  }

  function fineRulesModal(id) {
    if (!can('documents')) return;
    const d = shared.data.documents.find(x => x.id === id && x.url === 'attachment:TC2.html');
    if (!d) return;
    try {
      app.permissions.permissionGuard('documents');
    } catch (e) {
      return notify(e.message);
    }
    // 驗證時已複製每一筆。只在開啟時排序顯示清單，新增列留在底部方便輸入。
    const original = fineRulesFor(d);
    const byCode = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const draft = original.slice().sort((a, b) => byCode.compare(a.id, b.id));
    openModal(
      'FINE CALCULATOR / RULE MANAGEMENT',
      '維護罰則清單',
      `<p class="sub">成功儲存至雲端後，已開啟的線上計算器會通知警員新增／修改的罰則；確認後強制刷新並清空當前案件，使用最新罰款與刑期。離線計算器需恢復連線後重新開啟。</p><label class="field">搜尋編號或名稱<input id="fineRuleSearch" placeholder="例如 B1、超速"></label><div class="actions"><button type="button" id="fineRuleAdd">＋ 新增罰則</button><span id="fineRuleCount" class="sub"></span></div><div id="fineRuleRows" style="max-height:45vh;overflow:auto"></div>`,
      () => {
        try {
          app.permissions.permissionGuard('documents');
          // 既有列共用草稿物件，依原順序儲存，避免只因畫面排序就觸發計算器更新。
          const rows = app.fines.validateFineRules(original.concat(draft.slice(original.length)));
          d.fineRules = rows;
          commit('罰則已送出，請確認雲端同步狀態。');
        } catch (e) {
          fieldError(e.message);
        }
      },
      '儲存罰則'
    );
    const draw = () => {
      const q = $('fineRuleSearch').value.trim().toLowerCase();
      const rows = draft
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => !q || r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q));
      $('fineRuleCount').textContent = `顯示 ${rows.length} / ${draft.length} 筆`;
      $('fineRuleRows').innerHTML =
        rows
          .map(
            ({ r, i }) =>
              `<div class="document-card" style="margin:8px 0;padding:10px"><div class="sub">第 ${i + 1} 筆</div><div style="display:grid;grid-template-columns:minmax(80px,1fr) minmax(150px,3fr);gap:8px"><label class="field">編號<input data-fine-index="${i}" data-fine-field="id" value="${esc(r.id)}" maxlength="8"></label><label class="field">罰則名稱<input data-fine-index="${i}" data-fine-field="name" value="${esc(r.name)}" maxlength="120"></label><label class="field">罰款金額<input data-fine-index="${i}" data-fine-field="f" type="number" min="0" max="100000000" step="1" value="${esc(r.f)}"></label><label class="field">刑期（月）<input data-fine-index="${i}" data-fine-field="m" type="number" min="0" max="100000" step="1" value="${esc(r.m)}"></label></div>${i >= original.length ? `<button type="button" data-fine-remove="${i}">移除未儲存新增項目</button>` : ''}</div>`
          )
          .join('') || '<p class="sub">沒有符合條件的罰則。</p>';
    };
    $('fineRuleRows').oninput = e => {
      const t = e.target,
        k = t.dataset.fineField,
        i = Number(t.dataset.fineIndex);
      if (!k || !draft[i]) return;
      draft[i][k] = ['f', 'm'].includes(k) ? (t.value === '' ? null : Number(t.value)) : t.value;
    };
    $('fineRuleRows').onclick = e => {
      const t = e.target.closest('[data-fine-remove]');
      if (t) {
        draft.splice(Number(t.dataset.fineRemove), 1);
        draw();
      }
    };
    $('fineRuleSearch').oninput = draw;
    $('fineRuleAdd').onclick = () => {
      if (draft.length >= 500) return notify('已達 500 筆上限');
      draft.push({ id: '', name: '', f: 0, m: 0 });
      $('fineRuleSearch').value = '';
      draw();
      const last = $('fineRuleRows').lastElementChild;
      last?.scrollIntoView({ block: 'nearest' });
      last?.querySelector('input')?.focus();
    };
    draw();
  }

  function openFineCalculator() {
    const a = document.createElement('a');
    a.href = fineCalculatorUrl();
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.append(a);
    a.click();
    a.remove();
  }

  function fineDocumentDescription(d) {
    return d.url === 'attachment:TC2.html'
      ? d.description.replace(
          '點擊此文件右下角的三個點下載',
          '點擊上方標題即可在新頁籤開啟（無需下載，結算資料僅保留在當前頁籤）'
        )
      : d.description;
  }

  function renderDocuments() {
    const documents = shared.data.documents.filter(d => !app.robbery.isRulebook(d));
    $('view').innerHTML =
      `<div class="panel"><div class="panel-head"><div><div class="eyebrow">POLICE DOCUMENTS / INTERNAL RESOURCES</div><h2>警用文件</h2><p class="sub">文件連結、內部指引及離線工具</p></div><span class="sortnote">${documents.length} 份文件</span></div><div class="document-list">${documents.map(d => `<article class="document-card"><div class="document-top"><div><div class="eyebrow">${d.url === 'attachment:TC2.html' ? 'OFFLINE TOOL / 離線工具' : 'DOCUMENT / 文件'}</div><h3>${d.url === 'attachment:TC2.html' ? `<a class="document-title-link" href="${esc(fineCalculatorUrl(d))}" target="_blank" rel="noopener noreferrer" data-fine-open title="在新頁籤開啟罰金計算器（無需下載）">${esc(d.title)}</a>` : `<a class="document-title-link" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.title)}</a>`}</h3></div>${shared.isAdmin ? `<div class="actions">${d.url === 'attachment:TC2.html' && can('documents') ? `<button class="small" data-action="fine-rules-edit" data-id="${esc(d.id)}">維護罰則</button>` : ''}<button class="small" data-action="document-edit" data-id="${esc(d.id)}">編輯</button><button class="small danger" data-action="document-delete" data-id="${esc(d.id)}">移除</button></div>` : ''}</div><div class="document-description">${documentDescription(fineDocumentDescription(d)) || '<span class="muted">尚無說明</span>'}</div></article>`).join('') || '<p class="record-empty">尚未新增文件。</p>'}</div></div>`;
  }

  function documentModal(id) {
    if (!shared.isAdmin) return;
    const d = shared.data.documents.find(x => x.id === id);
    if (d && app.robbery.isRulebook(d)) return;
    openModal(
      'DOCUMENT / RECORD ENTRY',
      d ? '編輯文件' : '新增文件',
      `<label class="field">標題<input id="docTitle" required maxlength="200" value="${esc(d?.title)}"></label><label class="field">超連結<input id="docUrl" required maxlength="2000" value="${esc(d?.url)}" placeholder="https://..."></label><p class="sub">貼上文件網址；內建罰金計算器使用 attachment:TC2.html。</p><label class="field">說明<textarea id="docDescription" rows="10" maxlength="30000" placeholder="輸入文件說明，可分段。">${esc(d?.description)}</textarea></label><div class="actions"><button type="button" id="docMark">標註選取文字為重點</button><button type="button" id="docUnmark">移除全部重點標註</button></div><p class="sub">選取說明中的文字後，點擊標註按鈕，將以金色高亮顯示。標記 [重點] 與 [/重點] 不會顯示在正式文件頁面。</p><div class="document-card"><div class="eyebrow">說明預覽</div><div class="document-description" id="docPreview"></div></div>`,
      () => {
        const record = {
          id: d?.id ?? uid(),
          title: $('docTitle').value.trim(),
          url: $('docUrl').value.trim(),
          description: $('docDescription').value,
        };
        try {
          validateDocuments([record]);
        } catch (e) {
          return fieldError(e.message);
        }
        if (d) Object.assign(d, record);
        else shared.data.documents.push(record);
        commit(d ? '已更新文件' : '已新增文件');
      }
    );
    const area = $('docDescription'),
      preview = () => {
        $('docPreview').innerHTML = documentDescription(area.value);
      };
    area.addEventListener('input', preview);
    $('docMark').addEventListener('mousedown', e => e.preventDefault());
    $('docMark').onclick = () => {
      const start = area.selectionStart,
        end = area.selectionEnd;
      if (start === end) {
        area.focus();
        return notify('請先選取要標註的文字');
      }
      const picked = area.value.slice(start, end);
      if (picked.includes('[重點]') || picked.includes('[/重點]')) return notify('請選取尚未標註的文字');
      area.setRangeText('[重點]' + picked + '[/重點]', start, end, 'end');
      area.focus();
      preview();
    };
    $('docUnmark').onclick = () => {
      area.value = area.value.replace(/\[\/?重點\]/g, '');
      preview();
    };
    preview();
  }

  renderDocuments = app.permissions.readonlyRender(renderDocuments, 'documents');

  return Object.freeze({
    validateDocuments,
    fineRulesModal,
    openFineCalculator,
    renderDocuments,
    documentModal,
  });
};
