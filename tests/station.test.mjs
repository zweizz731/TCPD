import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['core', 'permissions', 'station', 'personnel']
  .map(file => readFileSync(new URL(`../js/${file}.js`, import.meta.url), 'utf8'))
  .join('\n');

function setup() {
  const app = {
    shared: { data: {} },
    seeds: {
      ranks: Array.from({ length: 13 }, (_, id) => ['階級' + id, 'Rank ' + id]),
      rankInsignias: ['assets/ranks/default.webp'],
    },
  };
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, { getAttribute: () => selector });
      return elements.get(selector);
    },
    querySelectorAll: () => [],
  };
  runInNewContext(source + `
    app.core = createCore(app);
    app.permissions = createPermissions(app);
    app.station = createStation(app);
    app.personnel = createPersonnel(app);
  `, { app, document });
  app.station.apply();
  const config = structuredClone(app.station.validate(undefined));
  const install = () => {
    app.shared.data.station = app.station.validate(structuredClone(config));
    app.station.apply();
  };
  return { ...app, install, config };
}

test('沿用舊編號，新增、調序、改名與套用不同快照不改動人員', () => {
  const { config, shared, install, station, core } = setup();
  const officer = { rank: 5, memberships: [{ deptId: 'a', role: 1 }] };
  shared.data.officers = [officer];
  const saved = JSON.stringify(officer);
  const names = station.ranks;
  config.ranks.unshift({ ...config.ranks[0], id: 13, zh: '督察長' });
  config.roles[1].zh = '訓練主任';
  config.roles.reverse();
  config.ranks[6].zh = '警長 <測試>';
  config.ranks[6].icon = 'data:image/png;base64,YWJj';
  install();
  assert.equal(names[5][0], '警長 <測試>');
  assert.match(core.rankInsignia(5), /src="data:image\/png;base64,YWJj" alt="警長 &lt;測試&gt;徽章"/);
  assert.equal(station.roles[1][0], '訓練主任');
  assert.ok(station.compare(1, 0, 'roles') < 0);
  assert.equal(station.lowest('roles'), 0);
  assert.ok(station.compare(13, 0) < 0);
  assert.equal(JSON.stringify(officer), saved);
  delete shared.data.station;
  station.apply();
  assert.equal(station.ranks.length, 13);
  assert.equal(station.ranks[5][0], '階級5');
  assert.equal(station.image(5), '');
});

test('停用保留既有任職，新增指派略過停用項目', () => {
  const { config, station, install } = setup();
  for (const kind of ['ranks', 'roles']) {
    const id = config[kind].at(-1).id;
    config[kind].at(-1).enabled = false;
    install();
    assert.equal(station.lowest(kind), id - 1);
    assert.equal(station.assignable(kind, id), false);
    assert.equal(station.assignable(kind, id, id), true);
    assert.equal(station.assignable(kind, id, 0), false);
    assert.equal(station.assignable(kind, 98), false);
  }
});

test('新增職位依當下順序決定升降職，後續調序不翻轉已發生的異動', () => {
  const { config, install, personnel } = setup();
  const now = Date.parse('2026-12-14T06:00:00Z');
  config.ranks.unshift({ ...config.ranks[0], id: 13, zh: '督察長' });
  install();
  const o = { rank: 5, promotionDate: '', demotionDate: '2026-12-14' };
  const next = personnel.applyRankChange(o, { ...o, rank: 13 }, now);
  assert.equal(next.promotionDate, '2026-12-14');
  assert.equal(next.rankHighlight.direction, 'promotion');
  config.ranks.push(config.ranks.shift());
  install();
  assert.equal(personnel.effectiveRankEvent(next, now).type, 'promotion');
  const down = personnel.applyRankChange(o, { ...o, rank: 13 }, now);
  assert.equal(down.rankHighlight.direction, 'demotion');
  assert.equal(personnel.currentRankHighlight(next, now).originalRank, 5);
  assert.equal(personnel.applyRankChange(next, { ...next, rank: 5 }, now).promotionDate, '');
});

test('顯示名稱和權限分離，檢查重複、遺失、無效圖片與範本', () => {
  const { config, install, permissions, shared, station } = setup();
  config.identity.viewer = '同仁';
  install();
  assert.equal(permissions.currentRoleName(), '同仁');
  assert.equal(permissions.fullAdmin(), false);
  shared.isAdmin = true;
  shared.adminLevel = 'standard';
  assert.equal(permissions.fullAdmin(), false);
  for (const mutate of [
    x => x.ranks.pop(),
    x => x.ranks[0].id = 1,
    x => x.roles.forEach(row => row.enabled = false),
    x => x.roles[0].zh = x.roles[1].zh,
    x => x.ranks[3].icon = 'https://example.com/image',
    x => x.identity.logo = 'data:image/svg+xml;base64,PHN2Zy8+',
    x => x.identity.template = '{名單}{名單}',
    x => x.identity.heading = '沒有職位欄位',
    x => x.identity.full = x.identity.standard,
  ]) {
    const sample = structuredClone(config);
    mutate(sample);
    assert.throws(() => station.validate(sample));
  }
});
