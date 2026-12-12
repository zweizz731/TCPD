import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/equipment.js', import.meta.url), 'utf8');

function catalog(data) {
  let submit;
  const field = { select() {} };
  const app = {
    shared: { data },
    seeds: { ranks: [] },
    core: { $: () => field, esc: String },
    permissions: { can: () => true, readonlyRender: render => render },
    navigation: {
      openModal: (_, title, body, save) => { submit = save; },
      fieldError: message => { throw Error(message); },
      commit() {},
    },
    catalog: { catalogImageValue: value => value },
  };
  const api = runInNewContext(source + '\ncreateEquipment(app)', { app });
  return {
    api,
    shared: app.shared,
    rename(id, name) {
      api.equipmentCategoryModal(id);
      field.value = name;
      submit();
    },
  };
}

test('舊資料首次改名保留物品分類，重複改名不增加分類，還原舊資料時回到原名', () => {
  const legacy = { equipmentItems: [{ id: 'note', name: '筆記本', category: 'other', image: '' }] };
  const site = catalog(legacy);
  site.rename('other', '行政用品');
  site.rename('other', '文具用品');
  const backup = JSON.parse(JSON.stringify(site.shared.data));
  assert.deepEqual(backup.equipmentItems, legacy.equipmentItems);
  assert.deepEqual(backup.equipmentCategories, [{ id: 'other', name: '文具用品' }]);
  site.shared.data = site.api.validateEquipment(backup.equipmentItems, [], backup.equipmentCategories);
  const options = site.api.itemCategoryField(backup.equipmentItems[0]);
  assert.equal(options.match(/value="other"/g).length, 1);
  assert.match(options, /value="other" selected>文具用品</);
  site.shared.data = legacy;
  assert.match(site.api.itemCategoryField(legacy.equipmentItems[0]), /value="other" selected>其他道具</);
});

test('預設及自訂分類共用名稱檢查，匯入時拒絕重複名稱、重複編號與無效編號', () => {
  const custom = { id: 'eq-test', name: 'AJ' };
  const site = catalog({ equipmentCategories: [custom] });
  for (const name of ['全部', '防護類', ' ａｊ ']) {
    assert.throws(() => site.rename('other', name), /已存在/);
  }
  const renamed = { id: 'other', name: '文具' };
  const validate = categories => site.api.validateEquipment([], [], categories);
  for (const c of [
    { id: 'other', name: '公文' }, { id: 'eq-a', name: '文具' },
    { id: 'unknown', name: '文件' }, { id: 'eq-b', name: '防護類' },
  ]) assert.throws(() => validate([renamed, c]), /裝備類別/);
  assert.equal(validate([custom, renamed]).equipmentCategories.length, 2);
});
