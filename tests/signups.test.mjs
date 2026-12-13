import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/signups.js', import.meta.url), 'utf8');

function setup() {
  const requests = [];
  const shared = { active: 'signups' };
  const document = { hidden: false };
  const elements = { signupTitle: ' 週末活動 ', signupPlace: ' 大廳 ', signupDay: '2026-12-19',
    signupHour: '00', signupMinute: '05', signupSlots: '2', signupReserve: '0' };
  for (const [id, value] of Object.entries(elements)) elements[id] = { value };
  elements.modalSave = { disabled: false };
  elements.modal = { close() { shared.closed = true; } };
  const app = {
    shared,
    core: { $: id => elements[id], esc: x => String(x ?? '') },
    navigation: {
      openModal(code, title, body, submit) { shared.submitHandler = submit; },
      notify() {},
    },
    supabase: {
      cloudRPC(name, { op, args }, token) {
        assert.equal(name, 'tcpd_signups');
        return new Promise(resolve => requests.push({ op, args: { ...args }, token, resolve }));
      },
    },
  };
  const page = runInNewContext(source + '\ncreateSignups(app)', { app, document });
  return { page, shared, document, requests, elements };
}

test('只有開啟報名頁時才讀取，密集通知合併補讀且不傳登入憑證', async () => {
  const { page, shared, document, requests } = setup();
  shared.authToken = 'test';
  document.hidden = true;
  await page.refresh();
  document.hidden = false;
  shared.active = 'issuance';
  page.signal(2);
  shared.active = 'signups';
  shared.offlineMode = true;
  await page.refresh();
  assert.equal(requests.length, 0);
  shared.offlineMode = false;
  const first = page.refresh();
  assert.equal(requests[0].op, 'list');
  assert.equal(requests[0].token, undefined);
  assert.equal(requests[0].args.since, -1);
  page.signal(2);
  page.signal(3);
  assert.equal(requests.length, 1);
  requests[0].resolve({ revision: 1, events: [] });
  await first;
  assert.equal(requests.length, 2);
  assert.equal(requests[1].args.since, 1);
  requests[1].resolve({ revision: 3, events: [] });
  await new Promise(resolve => setImmediate(resolve));
  page.signal(3);
  page.signal(1);
  assert.equal(requests.length, 2);
});

test('建立行動只送五個欄位，保留午夜時間與零備選，避免連續送出', async () => {
  const { page, shared, requests } = setup();
  page.add();
  assert.equal(shared.submitHandler, undefined);
  shared.isAdmin = true;
  page.add();
  assert.equal(shared.submitHandler, undefined);
  shared.authToken = 'test';
  page.add();
  const first = shared.submitHandler();
  await shared.submitHandler();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].op, 'create');
  assert.equal(requests[0].token, 'test');
  assert.deepEqual(requests[0].args, {
    title: '週末活動', place: '大廳', meeting: '2026-12-19T00:05', slots: 2, reserve: 0,
  });
  requests[0].resolve({ revision: 4, events: [] });
  await first;
  assert.equal(shared.closed, true);
});

test('末位的推播先到時，仍等待自己的報名結果，且不重複送出', async () => {
  const { page, document, requests, elements } = setup();
  const submit = {};
  const form = {
    elements: { badge: { value: '115' } },
    querySelector: () => submit,
    setAttribute(name, value) { this[name] = value; },
  };
  const info = {};
  const card = {
    dataset: {},
    querySelector(selector) {
      return selector === 'form' ? form : selector === '.signup-info' ? info : {};
    },
  };
  document.createElement = () => card;
  elements.signupList = { children: [], insertBefore(node) { this.children.push(node); } };
  const event = {
    id: 'test', title: '測試', place: '廣場', meeting: '2026-12-19T00:05',
    slots: 1, reserve: 0, version: 1, entries: [],
  };
  const initial = page.refresh();
  requests[0].resolve({ revision: 1, events: [event] });
  await initial;
  const click = () => form.onsubmit({ preventDefault() {}, currentTarget: form });
  click();
  click();
  assert.equal(requests.filter(r => r.op === 'join').length, 1);
  assert.equal(submit.disabled, true);
  assert.equal(submit.textContent, '報名中…');
  const full = {
    ...event, version: 2, entries: [{ number: '115', name: '甲', ms: 1730000000000 }],
  };
  const pushed = page.refresh();
  requests[2].resolve({ revision: 2, events: [full] });
  await pushed;
  assert.match(info.innerHTML, /確認順位中/);
  assert.equal(form.hidden, false);
  assert.equal(form['aria-busy'], 'true');
  requests[1].resolve({ revision: 2, events: [full], position: 1 });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(info.innerHTML, /報名已滿/);
  assert.equal(form.hidden, true);
  assert.equal(form['aria-busy'], 'false');
  assert.equal(form.elements.badge.value, '');
});
