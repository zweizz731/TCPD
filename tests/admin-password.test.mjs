import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/supabase.js', import.meta.url), 'utf8');
const password = 'example-only-457';
const entry = { id: '00000000-0000-0000-0000-000000000002', label: '舊名稱', original: true };
function setup(respond) {
  const calls = [];
  const shared = {};
  const app = {
    shared, core: {}, navigation: {},
    config: { AUTH_URL: 'https://test.example.invalid/auth/v1', AUTH_KEY: 'local-test' },
    permissions: { fullAdmin: () => shared.isAdmin && shared.adminLevel === 'full' },
  };
  const fetch = async (url, options) => {
    calls.push({ url, options });
    const { action } = JSON.parse(options.body);
    if (respond) return respond(action);
    const body = !action ? { created: true } : action === 'list' ? { entries: [entry] } : { changed: true };
    return { ok: true, status: action ? 200 : 201, json: async () => body };
  };
  const api = runInNewContext(source + '\ncreateSupabase(app)', {
    app, URL, fetch, setTimeout, clearTimeout, AbortController, TextEncoder,
  });
  return { api, shared, calls };
}

test('管理警員密碼格式與長度', () => {
  const { api } = setup();
  for (const value of ['1234567890a', '123456789012', 'abcdefghijkl', 'a 0123456789', 'a1' + 'b'.repeat(71)])
    assert.equal(api.validNewPassword(value), false);
  for (const value of ['a1234567890!', password, 'a1' + 'b'.repeat(70)])
    assert.equal(api.validNewPassword(value), true);
});

test('未登入、一般管理、離線和本機預覽皆不送出密碼管理請求', async () => {
  const { api, shared, calls } = setup();
  for (const fields of [{ isAdmin: false }, { adminLevel: 'standard' }, { authToken: null },
    { offlineMode: true }, { localPreview: true }]) {
    Object.assign(shared, { isAdmin: true, adminLevel: 'full', authToken: 'simulated',
      offlineMode: false, localPreview: null }, fields);
    await assert.rejects(api.addStandardPassword(password));
    await assert.rejects(api.listPasswords());
    await assert.rejects(api.renamePassword(entry, '新名稱'));
    await assert.rejects(api.deletePassword(entry));
  }
  assert.equal(calls.length, 0);
});

test('新增密碼只呼叫專用後端，請求不包含角色且不寫入名冊', async () => {
  const { api, shared, calls } = setup();
  Object.assign(shared, { isAdmin: true, adminLevel: 'full', authToken: 'simulated' });
  await assert.rejects(api.addStandardPassword('short'));
  await api.addStandardPassword(password);
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url.href, 'https://test.example.invalid/functions/v1/tcpd-add-admin');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer simulated');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(JSON.parse(options.body), { password });
  assert(!JSON.stringify(shared).includes(password));
});

test('新增可選填名稱，管理清單、更名與刪除只傳送必要欄位', async () => {
  const { api, shared, calls } = setup();
  Object.assign(shared, { isAdmin: true, adminLevel: 'full', authToken: 'simulated' });
  await api.addStandardPassword(password, '早班');
  const [target] = await api.listPasswords();
  assert.deepEqual(target, entry);
  await api.renamePassword(target, '夜班');
  await api.deletePassword({ ...target, label: '夜班' });
  assert.deepEqual(calls.map(c => JSON.parse(c.options.body)), [
    { password, label: '早班' },
    { action: 'list' },
    { action: 'rename', id: entry.id, expectedLabel: entry.label, label: '夜班' },
    { action: 'delete', id: entry.id, expectedLabel: '夜班' },
  ]);
  for (const { url, options } of calls) {
    assert.equal(url.pathname, '/functions/v1/tcpd-add-admin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.Authorization, 'Bearer simulated');
  }
  assert(!JSON.stringify(shared).includes(entry.id));
});

test('拒絕已更名、結果不明或登入狀態已變更的回應', async () => {
  const { api, shared } = setup(action => {
    if (action === 'delete') return { ok: false, status: 409 };
    return { ok: true, status: 200, json: async () => ({ created: true }) };
  });
  Object.assign(shared, { isAdmin: true, adminLevel: 'full', authToken: 'simulated', accessEpoch: 1 });
  await assert.rejects(api.deletePassword(entry), /已變更/);
  await assert.rejects(api.listPasswords(), /無法讀取清單/);
  await assert.rejects(api.renamePassword(entry, ''), /無法確認操作結果/);
  const pending = api.listPasswords();
  shared.accessEpoch++;
  await assert.rejects(pending, /重新登入/);
});
