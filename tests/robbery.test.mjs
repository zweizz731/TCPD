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
  const elements = { view, modal, mainAction: {}, modalForm: {} };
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
  const FormData = class { get(key) { return elements.modalForm[key] ?? ''; } };
  runInNewContext(source + '\napp.core = createCore(app); app.documents = createDocuments(app); app.robbery = createRobbery(app);',
    { app, FormData, URL, document: { getElementById: id => elements[id] } });
  app.robbery.render();
  return {
    app, view, modal, shared,
    click(dataset) { page.onclick({ target: { closest: () => ({ dataset }) } }); },
    save(fields) { elements.modalForm = fields; submit(); },
    priority() {
      return [...view.innerHTML.matchAll(/data-case-jump="\d+">([^<]+)<\/button>/g)].map(match => match[1]);
    },
  };
}

test('預設九案依反序列出案名，瀏覽時不寫入文件', () => {
  const p = page();
  assert.deepEqual(p.priority(), ['洞穴金庫', '下水道搶劫', '珠寶店', '超市', '機場搶劫', '銀行分行', '便利店', '走私車', 'ATM']);
  assert.equal(p.shared.data.documents.length, 1);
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
  assert.doesNotMatch(p.view.innerHTML, /data-case-edit|data-case-delete|editGeneralRules/);
});
