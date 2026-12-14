import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['fines', 'documents']
  .map(name => readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');

function editor(ids) {
  const doc = {
    id: 'fine', url: 'attachment:TC2.html',
    fineRules: ids.map((id, i) => ({ id, name: '條款' + i, f: 100 * i, m: i })),
  };
  const fields = { fineRuleRows: {}, fineRuleCount: {}, fineRuleAdd: {} };
  let submit;
  const app = {
    shared: { data: { documents: [doc] } },
    core: { $: key => fields[key], esc: String },
    permissions: { can: () => true, permissionGuard() {}, readonlyRender: fn => fn },
    navigation: {
      openModal(_, title, html, handler) {
        fields.fineRuleSearch = { value: '' };
        submit = handler;
      },
      commit() {},
      fieldError(message) { throw Error(message); },
    },
  };
  runInNewContext(source + '\napp.fines = createFines(app); app.documents = createDocuments(app);', { app });
  const open = () => app.documents.fineRulesModal(doc.id);
  open();
  return {
    doc, open,
    codes: () => [...fields.fineRuleRows.innerHTML.matchAll(/data-fine-field="id" value="([^"]+)"/g)].map(m => m[1]),
    save: () => submit(),
    add: () => fields.fineRuleAdd.onclick(),
    edit(i, key, value) {
      fields.fineRuleRows.oninput({ target: { dataset: { fineIndex: i, fineField: key }, value } });
      fields.fineRuleSearch.oninput();
    },
  };
}

test('開啟維護視窗時先比字母，再比數值與字尾，維持原始資料順序', () => {
  const codes = ['Z999', 'B1', 'D22b', 'A10', 'J1', 'A2', 'D22', 'A1', 'D22a', 'A1000', 'A999'];
  const p = editor(codes);
  assert.deepEqual(p.codes(), ['A1', 'A2', 'A10', 'A999', 'A1000', 'B1', 'D22', 'D22a', 'D22b', 'J1', 'Z999']);
  const initial = JSON.stringify(p.doc.fineRules);
  p.save();
  assert.equal(JSON.stringify(p.doc.fineRules), initial);
});

test('新增及修改編號時保留輸入位置，儲存後重開依新編號排序，罰款對應正確', () => {
  const p = editor(['B1', 'A10', 'A1']);
  p.edit(2, 'id', 'Z2');
  p.edit(2, 'f', '900');
  p.add();
  p.edit(3, 'id', 'a2');
  p.edit(3, 'name', '新增條款');
  assert.deepEqual(p.codes(), ['A1', 'A10', 'Z2', 'a2']);
  p.save();
  p.open();
  assert.deepEqual(p.codes(), ['A1', 'A2', 'A10', 'Z2']);
  assert.deepEqual({ ...p.doc.fineRules[0] }, { id: 'Z2', name: '條款0', f: 900, m: 0 });
  assert.equal(p.doc.fineRules[3].name, '新增條款');
  p.edit(3, 'id', 'a2');
  assert.throws(p.save, /重複/);
  assert.equal(p.doc.fineRules[0].id, 'Z2');
});
