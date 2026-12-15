import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['personnel', 'notices']
  .map(name => readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');
const start = Date.parse('2026-12-10T00:00:00+08:00');
const end = start + 48 * 3600000;

function board(officers, feed) {
  const panel = {
    scrollHeight: 0, clientHeight: 0, scrollTop: 0,
    classList: { toggle() {} }, style: { removeProperty() {} }, removeAttribute() {},
  };
  const shared = { data: { officers }, active: 'officers', cloudReady: true };
  const app = {
    shared,
    core: { $: () => panel, esc: String, officerSort: () => 0 },
    station: { ranks: Array.from({ length: 13 }, (_, i) => [String(i)]) },
    supabase: { cloudRPC: async () => feed },
  };
  let now = end - 1;
  class Clock extends Date {
    static now() { return now; }
  }
  runInNewContext(source + '\napp.personnel = createPersonnel(app); app.notices = createNotices(app);', {
    app, Date: Clock, document: { hidden: false }, setTimeout: () => 0, clearTimeout: () => {},
  });
  return {
    shared,
    recentPromotions: app.notices.recentPromotions,
    refresh: app.notices.refreshV79Notices,
    show(time = now) {
      now = time;
      app.notices.renderV79Notices();
      return panel.innerHTML;
    },
  };
}

function notice(kind) {
  return {
    kind, officer_number: '101', officer_name: '測試甲', to_position: '6',
    from_position: kind === 'promotion' ? '7' : '5',
    effective_date: '2026-12-11', created_at: '2026-12-11T15:00:00+08:00',
    expires_at: '2026-12-14T15:00:00+08:00',
  };
}

test('各類公告最左側顯示台灣發布日期，月日補零', async () => {
  const officer = {
    id: 'a', number: '101', rank: 6, promotionDate: '2026-12-10', demotionDate: '2026-12-11',
  };
  const kinds = ['promotion', 'demotion', 'resignation', 'reinstatement', 'department_join', 'department_exit'];
  const feed = kinds.map(kind => ({ ...notice(kind), created_at: '2026-12-10T16:00:00Z', effective_date: '2026-12-10' }));
  const ui = board([officer], feed);
  await ui.refresh();
  const rows = ui.show().match(/<article[^>]*>\s*<time[^>]*datetime="2026-12-11"[^>]*>2026\/12\/11<\/time>/g);
  assert.equal(rows?.length, kinds.length);
  feed[0].created_at = '2026-01-01T16:00:00Z';
  assert.match(ui.show(), />2026\/01\/02<\/time>/);
});

test('缺少發布時間時採用生效日，無日期不顯示錯誤時間', async () => {
  const feed = [{ ...notice('department_join'), created_at: null }];
  const ui = board([], feed);
  await ui.refresh();
  assert.match(ui.show(), />2026\/12\/11<\/time>/);
  feed[0].effective_date = '';
  assert.doesNotMatch(ui.show(), /<time|1970|NaN|Invalid Date/);
  assert.match(ui.show(), /公告|測試甲/);
});

test('雲端公告與名冊補列由舊到新，同日按發布時間排列，補列按台灣零點', async () => {
  const officer = { id: 'a', name: '補列', number: '102', rank: 6, promotionDate: '2026-12-11' };
  const feed = [
    ['最新', '2026-12-11T15:00:01+08:00'],
    ['較早', '2026-12-10T15:59:59Z'],
    ['中間', '2026-12-11T07:00:00Z'],
  ].map(([officer_name, created_at]) => ({ ...notice('department_join'), officer_name, created_at }));
  const ui = board([officer], feed);
  await ui.refresh();
  assert.match(ui.show(), /較早.*補列.*中間.*最新/s);
  ui.shared.cloudPending = true;
  assert.match(ui.show(), /較早.*中間.*最新/s);
  assert.doesNotMatch(ui.show(), /補列/);
});

test('超出上限時保留最新 100 則，同一時間以公告編號排序', async () => {
  const feed = Array.from({ length: 102 }, (_, i) => ({
    ...notice('department_join'), id: String(102 - i), officer_name: `公告[${102 - i}]`,
  }));
  const ui = board([], feed);
  await ui.refresh();
  const names = [...ui.show().matchAll(/公告\[(\d+)\]/g)].map(match => Number(match[1]));
  assert.deepEqual(names, Array.from({ length: 100 }, (_, i) => i + 3));
});

for (const kind of ['promotion', 'demotion']) {
  test(`${kind} 依名冊日期起算，滿 48 小時移除，保留同人的部門公告`, async () => {
    const officer = { id: 'a', name: '測試甲', number: '101', rank: 6, [kind + 'Date']: '2026-12-10' };
    const feed = [notice(kind), { ...notice('department_join'), to_position: '文書組' }];
    const ui = board([officer], feed);
    await ui.refresh();
    assert.doesNotMatch(ui.show(start - 1), /v713-notice-kind/);
    assert.match(ui.show(start), /v713-notice-kind/);
    assert.equal(ui.show(end - 1).match(/<article/g).length, 2);
    assert.doesNotMatch(ui.show(end), /v713-notice-kind/);
    assert.match(ui.show(), /加入 文書組/);
    await ui.refresh();
    assert.doesNotMatch(ui.show(), /v713-notice-kind/);
  });

  test(`${kind} 改日期後，舊公告和名冊補列都依最新日期處理`, async () => {
    const officer = { id: 'a', name: '測試甲', number: '102', rank: 6, [kind + 'Date']: '2026-12-11' };
    const ui = board([officer], [{ ...notice(kind), officer_id: 'a' }]);
    await ui.refresh();
    assert.equal(ui.show().match(/<article/g).length, 1);
    for (const date of ['2026-12-09', '', '2026-12-12', '2026-02-31']) {
      officer[kind + 'Date'] = date;
      assert.doesNotMatch(ui.show(), /<article/);
      ui.shared.cloudWriting = true;
      assert.doesNotMatch(ui.show(), /<article/);
      ui.shared.cloudWriting = false;
    }
    officer[kind + 'Date'] = '2026-12-10';
    assert.match(ui.show(), /v713-notice-kind/);
  });
}

test('只有名冊補列的異動也會在滿 48 小時時下架', async () => {
  const officer = { id: 'a', name: '測試甲', number: '101', rank: 6, promotionDate: '2026-12-10' };
  const ui = board([officer], []);
  await ui.refresh();
  assert.match(ui.show(end - 1), /v79-promotion/);
  assert.match(ui.show(), />2026\/12\/10<\/time>/);
  officer.promotionDate = '2026-12-11';
  assert.match(ui.show(), />2026\/12\/11<\/time>/);
  officer.promotionDate = '2026-12-10';
  assert.doesNotMatch(ui.show(end), /<article/);
});

test('雲端撤回或提前到期時，名冊不重複補列', async () => {
  const officer = { id: 'a', name: '測試甲', number: '101', rank: 6, promotionDate: '2026-12-10' };
  const feed = [notice('promotion')];
  const ui = board([officer], feed);
  await ui.refresh();
  assert.equal(ui.show().match(/<article/g).length, 1);
  feed[0].withdrawn_at = '2026-12-11T16:00:00+08:00';
  assert.doesNotMatch(ui.show(), /<article/);
  feed[0].withdrawn_at = null;
  feed[0].expires_at = '2026-12-11T18:00:00+08:00';
  assert.doesNotMatch(ui.show(), /<article/);
  feed.length = 0;
  await ui.refresh();
  assert.doesNotMatch(ui.show(), /<article/);
});

test('新入職公告依入職日零點起算，48 小時下架，滿七天不另發公告', async () => {
  const officer = {id:'hire1',name:'新進警員',number:'',rank:12,hireDate:'2026-12-10'};
  const ui=board([officer],[]);
  await ui.refresh();
  assert.doesNotMatch(ui.show(start-1),/v79-hire/);
  assert.match(ui.show(start),/v79-hire.*入職.*新進警員.*成為 12/s);
  assert.match(ui.show(end-1),/v79-hire/);
  assert.doesNotMatch(ui.show(end),/v79-hire/);
  assert.doesNotMatch(ui.show(start+7*86400000),/v79-hire/);
  officer.hireDate='2026-12-17';
  assert.doesNotMatch(ui.show(start+7*86400000-1),/v79-hire/);
  assert.match(ui.show(start+7*86400000),/v79-hire/);
  officer.hireDate='';
  assert.doesNotMatch(ui.show(),/v79-hire/);
});
test('離職、未同步或日期無效不補入職公告，重用警編不合併人員', async () => {
  const a={id:'old',name:'離職警員',number:'101',rank:12,hireDate:'2026-12-10',former:true};
  const b={id:'new',name:'新進警員',number:'101',rank:12,hireDate:'2026-12-10'};
  const c={id:'invalid',name:'日期錯誤',rank:12,hireDate:'2026-02-31'};
  const ui=board([a,b,c],[]);
  await ui.refresh();
  assert.equal(ui.show().match(/<article/g)?.length,1);
  assert.match(ui.show(),/新進警員/);
  assert.doesNotMatch(ui.show(),/離職警員|日期錯誤/);
  ui.shared.cloudPending=true;
  assert.doesNotMatch(ui.show(),/v79-hire/);
  ui.shared.cloudPending=false;
  assert.match(ui.show(),/v79-hire/);
});
test('同一人入職及升職可顯示兩類公告，Discord 複製名單仍只含近期升職者', async () => {
  const ui=board([
    {id:'new',name:'只有入職',rank:12,hireDate:'2026-12-10'},
    {id:'both',name:'入職後升職',rank:6,hireDate:'2026-12-10',promotionDate:'2026-12-11'},
    {id:'promoted',name:'只有升職',rank:5,promotionDate:'2026-12-11'},
    {id:'mature',name:'滿七天',rank:7,promotionDate:'2026-12-03'},
  ],[]);
  await ui.refresh();
  assert.equal(ui.show().match(/<article/g)?.length,4);
  assert.equal(ui.recentPromotions().people.map(o=>o.id).join(','),'both,promoted');
});
