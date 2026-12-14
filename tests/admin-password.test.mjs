import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/supabase.js', import.meta.url), 'utf8');
const password = 'example-only-457';
function setup() {
  const calls = [];
  const shared = {};
  const app = {
    shared, core: {}, navigation: {},
    config: { AUTH_URL: 'https://test.example.invalid/auth/v1', AUTH_KEY: 'local-test' },
    permissions: { fullAdmin: () => shared.isAdmin && shared.adminLevel === 'full' },
  };
  const fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 201, json: async () => ({ created: true }) };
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

test('未登入、一般管理、離線和本機預覽皆不送出新增請求', async () => {
  const { api, shared, calls } = setup();
  for (const fields of [{ isAdmin: false }, { adminLevel: 'standard' }, { authToken: null },
    { offlineMode: true }, { localPreview: true }]) {
    Object.assign(shared, { isAdmin: true, adminLevel: 'full', authToken: 'simulated',
      offlineMode: false, localPreview: null }, fields);
    await assert.rejects(api.addStandardPassword(password));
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
