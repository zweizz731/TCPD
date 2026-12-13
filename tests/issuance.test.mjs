import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/issuance.js', import.meta.url), 'utf8');

function setup(items = []) {
  const data = { officers: [], equipmentItems: items, equipmentIssues: [] };
  const shared = { data, accessEpoch: 1, isAdmin: true };
  const fields = { view: {}, modalTitle: {} };
  const app = {
    shared,
    seeds: { ranks: [] },
    core: { $: id => fields[id], esc: String, uid: () => 'r' + data.equipmentIssues.length },
    permissions: { can: key => shared.isAdmin && key === 'issuance', readonlyRender: fn => fn },
    equipment: {
      equipmentCategory: x => x.category,
      issueCategoryName: () => '原分類',
      isWeaponItem: x => x.category === 'weapon',
      isWeaponIssue: x => x.category === 'weapon',
      equipmentImage: () => '',
    },
    navigation: {
      openModal(_, title, html, submit) {
        fields.modalTitle.textContent = title;
        delete fields.issueItem;
        delete fields.exchangeName;
        for (const [, id] of html.matchAll(/id="(\w+)"/g)) fields[id] = { value: '' };
        fields.issuePicker.querySelectorAll = () => [];
        if (fields.issueItem) fields.issueItem.value = 'catalog';
        shared.submit = submit;
      },
      confirmModal(title, _, submit) { shared.submit = submit; },
      commit() {},
      fieldError(message) { throw Error(message); },
    },
  };
  const api = runInNewContext(source + '\ncreateIssuance(app)', { app });
  return { api, shared, fields, data };
}

test('輸入兌換品名優先於選單，保留同名裝備的領用表及原始清單', () => {
  const items = [{ id: 'catalog', category: 'weapon', name: '活動紀念品' }];
  const { api, shared, fields, data } = setup(items);
  api.issueModal();
  fields.exchangeName.value = '  活動紀念品  ';
  fields.exchangeName.oninput();
  assert.equal(fields.issueItem.disabled, true);
  shared.submit();
  api.issueModal();
  fields.exchangeName.value = '   ';
  fields.exchangeName.oninput();
  assert.equal(fields.issueItem.disabled, false);
  shared.submit();
  const records = JSON.parse(JSON.stringify(data.equipmentIssues));
  assert.deepEqual(records.map(x => x.itemId), ['exchange:r0', 'catalog']);
  assert.equal(records[0].itemName, '活動紀念品');
  data.equipmentIssues = api.validateIssues(records, new Set());
  api.renderIssues();
  assert.match(fields.view.innerHTML, /物品兌換表/);
  assert.match(fields.view.innerHTML, /編輯領用表/);
  api.removeIssue('r0');
  shared.submit();
  assert.equal(data.equipmentIssues.length, 1);
  assert.equal(data.equipmentIssues[0].itemId, 'catalog');
  assert.equal(data.equipmentItems.length, 1);
});

test('空清單仍可建兌換表，改名保留識別碼且不接受空白，身分切換後取消刪除', () => {
  const { api, shared, fields, data } = setup();
  api.issueModal();
  assert.equal(fields.issueItem, undefined);
  fields.exchangeName.value = '  ';
  assert.throws(shared.submit, /請輸入兌換/);
  fields.exchangeName.value = '紀念券';
  shared.submit();
  const original = data.equipmentIssues[0].itemId;
  api.issueModal('r0');
  fields.exchangeName.value = '紀念徽章';
  shared.submit();
  assert.equal(data.equipmentIssues[0].itemId, original);
  assert.equal(data.equipmentIssues[0].itemName, '紀念徽章');
  api.removeIssue('r0');
  shared.accessEpoch++;
  shared.submit();
  assert.equal(data.equipmentIssues.length, 1);
});
