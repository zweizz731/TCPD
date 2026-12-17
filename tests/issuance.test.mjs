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
    station: { ranks: { 5: ['警員', 'Officer'] } },
    personnel: { isFormer: () => false, englishNameLine: () => '' },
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
  assert.equal(fields.modalTitle.textContent, '新增領用表');
  fields.exchangeName.value = '  活動紀念品  ';
  fields.exchangeName.oninput();
  assert.equal(fields.issueItem.disabled, true);
  assert.equal(fields.modalTitle.textContent, '新增物品兌換表');
  shared.submit();
  api.issueModal();
  fields.exchangeName.value = '   ';
  fields.exchangeName.oninput();
  assert.equal(fields.issueItem.disabled, false);
  assert.equal(fields.modalTitle.textContent, '新增領用表');
  shared.submit();
  const records = JSON.parse(JSON.stringify(data.equipmentIssues));
  assert.deepEqual(records.map(x => x.itemId), ['exchange:r0', 'catalog']);
  assert.equal(records[0].itemName, '活動紀念品');
  data.equipmentIssues = api.validateIssues(records, new Set());
  api.renderIssues();
  const groups = [...fields.view.innerHTML.matchAll(/<section class="issue-group"[\s\S]*?<\/section>/g)];
  assert.equal(groups.length, 2);
  assert.match(groups[0][0], />領用表<\/h2>[\s\S]*?data-id="r1"/);
  assert.match(groups[1][0], />物品兌換表<\/h2>[\s\S]*?data-id="r0"/);
  assert.doesNotMatch(fields.view.innerHTML, /class="panel"|panel-head|panel-foot/);
  assert.deepEqual(JSON.parse(JSON.stringify(data.equipmentIssues)), records);
  api.removeIssue('r0');
  shared.submit();
  assert.equal(data.equipmentIssues.length, 1);
  assert.equal(data.equipmentIssues[0].itemId, 'catalog');
  assert.equal(data.equipmentItems.length, 1);
  api.renderIssues();
  assert.doesNotMatch(fields.view.innerHTML, /物品兌換表/);
  assert.match(fields.view.innerHTML, /編輯領用表/);
});

test('空清單仍可建兌換表，改名保留識別碼且不接受空白，身分切換後取消刪除', () => {
  const { api, shared, fields, data } = setup();
  api.issueModal();
  assert.equal(fields.issueItem, undefined);
  assert.equal(fields.modalTitle.textContent, '新增物品兌換表');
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

test('舊表預設每人一件，新表逐人計算且只加總表內顯示的警員', () => {
  const { api, fields, data } = setup();
  data.officers = [
    { id: 'a', name: '小安', number: '101', rank: 5 },
    { id: 'b', name: '小明', number: '102', rank: 5 },
    { id: 'c', name: '小林', number: '103', rank: 1 },
  ];
  const ids = new Set(['a', 'b', 'c']);
  const old = { id: 'r', itemId: 'catalog', itemName: '活動識別證', category: 'weapon', officerIds: [...ids] };
  const exchange = {
    ...old, id: 'x', itemId: 'exchange:x', category: 'other', quantities: { a: 3, b: 7, c: 9 },
  };
  data.equipmentIssues = api.validateIssues([old, exchange], ids);
  assert.deepEqual(JSON.parse(JSON.stringify(data.equipmentIssues)), [old, exchange]);
  api.renderIssues();
  assert.deepEqual(fields.view.innerHTML.match(/共 \d+ 件/g), ['共 2 件', '共 10 件']);
  assert.deepEqual([...fields.view.innerHTML.matchAll(/<td class="issue-amount">(\d+)/g)].map(m => m[1]),
    ['1', '1', '3', '7']);
});

test('匯入與同步時拒絕無效數量和未勾選警員的數量', () => {
  const { api } = setup();
  const record = { id: 'x', itemId: 'exchange:x', itemName: '徽章', category: 'other', officerIds: ['a'] };
  const ids = new Set(['a', 'b']);
  for (const quantities of [null, [], 1, { b: 1 }, { a: 0 }, { a: -1 }, { a: 1.2 }, { a: '2' },
    { a: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.throws(() => api.validateIssues([{ ...record, quantities }], ids), /數量/);
  }
});

test('領用及兌換各自由新到舊顯示，編輯不移動舊表及不改動儲存順序', () => {
  const { api, shared, fields, data } = setup();
  data.equipmentItems = [{id:'w1',name:'裝備甲',category:'weapon'},{id:'w2',name:'裝備乙',category:'weapon'}];
  data.equipmentIssues = [
    {id:'a',itemId:'w1',itemName:'甲',category:'weapon',officerIds:[]},
    {id:'b',itemId:'exchange:b',itemName:'兌換乙',category:'other',officerIds:[]},
    {id:'c',itemId:'w2',itemName:'丙',category:'weapon',officerIds:[]},
    {id:'d',itemId:'exchange:d',itemName:'兌換丁',category:'other',officerIds:[]},
  ];
  const order=()=>[...fields.view.innerHTML.matchAll(/data-action="issue-edit" data-id="([^"]+)"/g)].map(m=>m[1]);
  api.renderIssues();
  assert.deepEqual(order(),['c','a','d','b']);
  assert.deepEqual(data.equipmentIssues.map(r=>r.id),['a','b','c','d']);
  api.issueModal('b');fields.exchangeName.value='改名乙';shared.submit();
  api.renderIssues();assert.deepEqual(order(),['c','a','d','b']);
  assert.match(fields.view.innerHTML,/改名乙/);
  api.issueModal();fields.exchangeName.value='最新兌換';shared.submit();
  api.renderIssues();assert.deepEqual(order(),['c','a','r4','d','b']);
  assert.deepEqual(data.equipmentIssues.map(r=>r.id),['a','b','c','d','r4']);
});
