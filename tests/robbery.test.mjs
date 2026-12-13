import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['core', 'documents', 'robbery']
  .map(name => readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');

function page() {
  const page = { isConnected: true };
  const view = { querySelector: () => page };
  const modal = { open: false, close() { modal.open = false; } };
  const elements = { view, modal, mainAction: {}, modalForm: {}, toolRows: {}, addTool: {} };
  const doc = { id: 'original', title: '原始文件', description: '保留', url: 'https://example.com/' };
  const shared = { active: 'robbery', data: { documents: [doc] }, authToken: 'test', edit: true };
  let submit;
  const app = {
    shared, seeds: { ranks: [] },
    permissions: { can: key => shared.edit && key === 'documents', readonlyRender: fn => fn },
    navigation: {
      openModal(code, title, html, handler) { submit = handler; modal.open = true; },
      confirmModal(title, text, handler) { submit = handler; modal.open = true; },
      fieldError(message) { throw Error(message); },
      commit() {
        modal.close();
        const json = JSON.stringify(shared.data.documents);
        shared.data.documents = app.documents.validateDocuments(JSON.parse(json));
        assert.deepEqual({ ...shared.data.documents[0] }, doc);
        app.robbery.render();
      },
    },
  };
  const FormData = class {
    get(key) { return elements.modalForm[key] ?? ''; }
    getAll(key) { return elements.modalForm[key] ?? []; }
  };
  runInNewContext(source + '\napp.core = createCore(app); app.documents = createDocuments(app); app.robbery = createRobbery(app);',
    { app, FormData, URL, document: { getElementById: id => elements[id] } });
  app.robbery.render();
  return {
    app, view, modal, shared,
    click(dataset, id) { page.onclick({ target: { closest: () => ({ dataset, id }) } }); },
    save(fields) { elements.modalForm = fields; submit(); },
    priority() {
      const list = view.innerHTML.match(/<ol role="list">([\s\S]*?)<\/ol>/)[1];
      assert.doesNotMatch(list, /<button|<a |tabindex|data-case-jump/);
      const names = [...list.matchAll(/<span>([^<]+)<\/span><\/li>/g)].map(match => match[1]);
      assert.equal((list.match(/class="case-arrow"/g) || []).length, Math.max(0, names.length - 1));
      return names;
    },
  };
}

test('預設九案依反序列出案名，瀏覽時不寫入文件', () => {
  const p = page();
  assert.doesNotMatch(p.view.innerHTML, /由小到大|從小到大|case-order/);
  assert.deepEqual(p.priority(), ['洞穴金庫', '下水道搶劫', '珠寶店', '超市', '機場搶劫', '銀行分行', '便利店', '走私車', 'ATM']);
  assert.equal(p.shared.data.documents.length, 1);
});

test('優先級下方顯示六項用具及自由裁量說明，開啟頁面不新增文件', () => {
  const p = page();
  const html = p.view.innerHTML;
  assert.ok(html.indexOf('case-priority') < html.indexOf('case-tools'));
  assert.ok(html.indexOf('case-tools') < html.indexOf('case-general'));
  assert.match(html, /id="toolsHeading">搶劫用具<\/h2>/);
  const list = html.split('class="panel case-tools"')[1].split('</section>')[0];
  assert.deepEqual([...list.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]),
    ['金屬探測器', '訊號分析儀', '焊接器', '熱熔劑', '電線鉗', '搶劫萬能鑰匙']);
  assert.ok(list.includes('看到可沒收，也可選擇不沒收 (屬於自由裁量範疇)'));
  assert.equal(p.shared.data.documents.length, 1);
});

test('用具改名、增刪及清空可經 JSON 備份保留，和案件及共通規則分開存放', () => {
  const p = page();
  const update = fields => { p.click({}, 'editTools'); p.save(fields); };
  const initial = p.priority();
  const fields = { toolTitle: '新標題', tool: ['物品甲', ' 物品乙 '], toolNote: '說明一\n\n說明二' };
  update(fields);
  assert.deepEqual(p.priority(), initial);
  const docs = () => p.shared.data.documents.filter(p.app.robbery.isRulebook);
  assert.equal(docs().length, 1);
  const tools = { ...docs()[0] };
  assert.equal(tools.description, '物品甲\n物品乙\n\n說明一\n\n說明二');
  p.app.robbery.addCase();
  p.save({ name: '自訂案件', position: '0' });
  assert.deepEqual({ ...docs()[0] }, tools);
  const rules = { ...docs()[1] };
  update({ ...fields, toolTitle: '只改標題' });
  assert.equal(docs()[0].title, '只改標題');
  update({ ...fields, tool: ['<新用具>'], toolNote: '<文字>' });
  assert.match(p.view.innerHTML, /&lt;新用具&gt;/);
  assert.match(p.view.innerHTML, /&lt;文字&gt;/);
  assert.doesNotMatch(p.view.innerHTML, /物品乙/);
  update({ ...fields, tool: [], toolNote: '' });
  assert.match(p.view.innerHTML, /尚未新增用具/);
  assert.doesNotMatch(p.view.innerHTML, /金屬探測器|case-tools-note/);
  assert.deepEqual({ ...docs()[1] }, rules);
  assert.deepEqual(p.priority(), [...initial, '自訂案件']);
});

test('用具標題不可空白，編輯時身分變更或進入唯讀預覽不得寫入', () => {
  const p = page();
  p.click({}, 'editTools');
  assert.throws(() => p.save({ toolTitle: '   ' }), /請輸入標題/);
  p.shared.accessEpoch = 1;
  p.save({ toolTitle: '變更' });
  p.modal.close();
  p.shared.localPreview = true;
  p.app.robbery.render();
  p.click({}, 'editTools');
  assert.equal(p.modal.open, false);
  assert.doesNotMatch(p.view.innerHTML, /id="editTools"/);
  assert.equal(p.shared.data.documents.length, 1);
});

test('新案件插入中間再調至首尾，優先級在每次儲存後自動更新', () => {
  const p = page();
  const original = p.priority();
  p.app.robbery.addCase();
  p.save({ name: '測試案', position: '2' });
  const inserted = original.slice();
  inserted.splice(original.length - 2, 0, '測試案');
  assert.deepEqual(p.priority(), inserted);
  p.click({ caseEdit: '2' });
  p.save({ name: '測試案', position: '0' });
  assert.deepEqual(p.priority(), [...original, '測試案']);
  p.click({ caseEdit: '0' });
  p.save({ name: '測試案', position: '9' });
  assert.deepEqual(p.priority(), ['測試案', ...original]);
});

test('條件緊接案名，接應車備註只出現在歹徒車數下方', () => {
  const { view } = page();
  assert.match(view.innerHTML, /ATM<\/strong><span class="case-condition">（快閃）<\/span>/);
  assert.doesNotMatch(view.innerHTML, /（）|點選案名|data-case-jump/);
  const parties = view.innerHTML.split('<div class="case-party">').slice(1);
  assert.equal(parties.length, 18);
  const notes = parties.filter(body => body.includes('<small>'));
  assert.equal(notes.length, 4);
  for (const body of notes) {
    assert.match(body, /<h4>歹徒<\/h4>/);
    assert.match(body.replaceAll('<wbr>', ''), /class="case-cars">.*台<\/span><\/div><small>第[二三]台必須為接應車<\/small>/);
  }
});

test('新增、調序、編輯及清空可經文件驗證與 JSON 備份往返', () => {
  const p = page();
  p.app.robbery.addCase();
  p.save({ name: '新案件', position: '1', cars: '1＋2台', extra: '第一行\n第二行' });
  assert.equal(p.priority().at(-2), '新案件');
  assert.match(p.view.innerHTML, /第一行\n第二行/);
  assert.match(p.view.innerHTML, /1\+2<\/strong>/);
  p.click({ caseEdit: '1' });
  p.save({ name: '改名', position: '9' });
  assert.equal(p.priority()[0], '改名');
  assert.doesNotMatch(p.view.innerHTML, /第一行/);
  for (let i = 0; i < 10; i++) {
    p.click({ caseDelete: '0' });
    p.save();
  }
  assert.deepEqual(p.priority(), []);
  assert.equal(p.shared.data.documents.length, 2);
});

test('權限變動後不提交開啟中的表單，也不能再開編輯視窗', () => {
  const p = page();
  p.app.robbery.addCase();
  p.shared.edit = false;
  p.save({ name: '拒絕寫入', position: '0' });
  p.modal.close();
  p.app.robbery.render();
  p.app.robbery.addCase();
  p.click({ caseDelete: '0' });
  assert.equal(p.modal.open, false);
  assert.equal(p.shared.data.documents.length, 1);
  assert.doesNotMatch(p.view.innerHTML, /data-case-edit|data-case-delete|editGeneralRules|editTools/);
});
