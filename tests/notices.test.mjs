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
  const panel = {};
  const shared = { data: { officers }, active: 'officers', cloudReady: true };
  const app = {
    shared,
    core: { $: () => panel, esc: String, officerSort: () => 0 },
    seeds: { ranks: Array.from({ length: 13 }, (_, i) => [String(i)]) },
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
