import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
const menu = [...html.matchAll(/<a href="#([a-z]+)" data-tab="([a-z]+)"([^>]*)>/g)];

function openPage(hash, role = 'viewer', offline = false) {
  const shared = { active: 'dashboard', isAdmin: role !== 'viewer', offlineMode: offline };
  const location = new URL('https://example.test/TCPD/' + hash);
  const history = { replaceState(_state, _title, value) { location.hash = value; } };
  const login = { open: false, click() { this.open = true; }, addEventListener() {} };
  const app = {
    shared,
    core: { $: () => login },
    permissions: { fullAdmin: () => role === 'full', can: () => shared.isAdmin },
  };
  const window = { addEventListener() {} };
  runInNewContext(source + '\ncreateNavigation(app).startRoute()', { app, location, history, window });
  return [shared.active, location.hash, login.open];
}

test('選單每個頁面都有唯一的網址，公開連結可直接開啟', () => {
  assert.equal(menu.length, 16);
  assert.equal(new Set(menu.map(m => m[1])).size, menu.length);
  for (const [, hash, tab, attrs] of menu) {
    assert.equal(hash, tab);
    assert.deepEqual(openPage('#' + hash, 'full'), [tab, '#' + tab, false]);
    if (!attrs.includes('hidden'))
      assert.deepEqual(openPage('#' + hash), [tab, '#' + tab, false]);
  }
  for (const [, hash, tab] of html.matchAll(/<a href="#([a-z]+)" data-shortcut="([a-z]+)"/g))
    assert.equal(hash, tab);
});

test('保留總覽首頁和舊連結，未知網址不會被當成頁面', () => {
  assert.deepEqual(openPage(''), ['dashboard', '', false]);
  for (const tab of ['signups', 'robbery', 'gallery'])
    assert.deepEqual(openPage('#' + tab), [tab, '#' + tab, false]);
  for (const hash of ['#unknown', '#__proto__', '#constructor', '#officers?name=1'])
    assert.deepEqual(openPage(hash), ['dashboard', '#dashboard', false]);
});

test('管理頁連結沿用登入、權限及離線模式檢查', () => {
  for (const tab of ['settings', 'history', 'archives'])
    assert.deepEqual(openPage('#' + tab), ['dashboard', '#' + tab, true]);
  assert.deepEqual(openPage('#history', 'standard'), ['history', '#history', false]);
  assert.deepEqual(openPage('#archives', 'standard'), ['dashboard', '#dashboard', false]);
  for (const tab of ['history', 'archives'])
    assert.deepEqual(openPage('#' + tab, 'full', true), ['dashboard', '#dashboard', false]);
});
