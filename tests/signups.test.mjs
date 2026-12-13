import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/signups.js', import.meta.url), 'utf8');

function setup(timers = {}) {
  const requests = [];
  const shared = { active: 'signups' };
  const document = { hidden: false };
  const elements = { signupTitle: ' 週末活動 ', signupPlace: ' 大廳 ', signupDay: '2026-12-19',
    signupHour: '00', signupMinute: '05', signupSlots: '2', signupReserve: '0',
    signupDeadlineDay: '2026-12-18', signupDeadlineHour: '23', signupDeadlineMinute: '30' };
  for (const [id, value] of Object.entries(elements)) elements[id] = { value };
  elements.modalSave = { disabled: false };
  elements.signupNoDeadline = {};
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
        return new Promise((resolve, reject) => requests.push({ op, args: { ...args }, token, resolve, reject }));
      },
    },
  };
  const page = runInNewContext(source + '\ncreateSignups(app)', { app, document, ...timers });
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

test('建立行動保留跨日截止時間、午夜集合與零備選，避免連續送出', async () => {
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
    title: '週末活動', place: '大廳', meeting: '2026-12-19T00:05', deadline: '2026-12-18T23:30', slots: 2, reserve: 0,
  });
  requests[0].resolve({ revision: 4, events: [] });
  await first;
  assert.equal(shared.closed, true);
});

test('新表單的截止時間先跟著集合時間，手動調整或清除後保持獨立', async () => {
  const { page, shared, requests, elements } = setup();
  Object.assign(shared, { isAdmin: true, authToken: 'admin' });
  page.add();
  for (const part of ['Day', 'Hour', 'Minute']) {
    elements['signup' + part].oninput();
    assert.equal(elements['signupDeadline' + part].value, elements['signup' + part].value);
  }
  elements.signupDeadlineMinute.value = '02';
  elements.signupDeadlineMinute.oninput();
  elements.signupMinute.value = '10';
  elements.signupMinute.oninput();
  assert.equal(elements.signupDeadlineMinute.value, '02');
  elements.signupNoDeadline.onclick();
  elements.signupDay.oninput();
  assert.equal(elements.signupDeadlineDay.value, '');
  assert.equal(elements.signupDeadlineHour.disabled, true);
  const saving = shared.submitHandler();
  assert.equal(requests[0].args.deadline, null);
  requests[0].resolve({ revision: 1, events: [] });
  await saving;
});

test('按伺服器時間到點收起報名，延長再開放，截止前送出的請求仍等確認', async () => {
  let elapsed = 0, timer;
  const { page, requests, document, elements } = setup({
    performance: { now: () => elapsed },
    setTimeout(fn, ms) { timer = { fn, ms }; return timer; },
    clearTimeout() { timer = null; },
  });
  const form = { elements: { badge: { value: '101' } }, querySelector: () => ({}), setAttribute() {} };
  const info = {};
  document.createElement = () => ({
    dataset: {}, querySelector: s => s === 'form' ? form : s === '.signup-info' ? info : {},
  });
  elements.signupList = { children: [], insertBefore(node) { this.children.push(node); } };
  const base = Date.parse('2026-12-19T00:00:00+08:00');
  const event = { id: 'test', title: '跨日測試', meeting: '2026-12-19T00:05', place: '大廳',
    slots: 2, reserve: 0, version: 1, entries: [], deadline: '2026-12-19T00:00', deadlineMs: base };
  const load = page.refresh();
  requests[0].resolve({ revision: 1, events: [event], serverMs: base - 100 });
  await load;
  assert.equal(form.hidden, false);
  assert.equal(timer.ms, 100);
  elapsed = 100;
  timer.fn();
  assert.equal(form.hidden, true);
  assert.match(info.innerHTML, /報名已截止/);
  const click = () => form.onsubmit({ preventDefault() {}, currentTarget: form });
  click();
  assert.equal(requests.length, 1);
  const extended = { ...event, version: 2, deadline: '2026-12-19T00:01', deadlineMs: base + 60000 };
  const refresh = page.refresh();
  requests[1].resolve({ revision: 2, events: [extended], serverMs: base });
  await refresh;
  assert.equal(form.hidden, false);
  elapsed += 59999;
  click();
  assert.equal(requests[2].op, 'join');
  elapsed++;
  timer.fn();
  assert.match(info.innerHTML, /確認順位中/);
  requests[2].resolve({ revision: 3, position: 1, serverMs: base + 60001, events: [
    { ...extended, version: 3, entries: [{ number: '101', name: '甲', ms: base + 59999 }] },
  ] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(form.hidden, true);
  assert.match(info.innerHTML, /報名已截止/);
  assert.equal(form.elements.badge.value, '');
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

test('點名依報名者儲存，調整順位時保留待確認狀態，失敗時還原最新勾選', async () => {
  const { page, document, elements, shared, requests } = setup();
  Object.assign(shared, { isAdmin: true, authToken: 'admin', accessEpoch: 1 });
  const boxes = [0, 1].map(i => ({ dataset: { attendance: String(i) } }));
  const form = { elements: { badge: {} }, querySelector: () => ({}), setAttribute() {} };
  const rows = {}, info = {};
  const parts = { form, '.signup-rows': rows, '.signup-info': info };
  const card = { dataset: {}, querySelector: s => parts[s] || {}, querySelectorAll: () => boxes };
  document.createElement = () => card;
  elements.signupList = { children: [], insertBefore(node) { this.children.push(node); } };
  const a = { id: 'a', number: '110', name: '甲', ms: 1730000000000 };
  const b = { id: 'b', number: '111', name: '乙', ms: a.ms };
  const snapshot = (revision, entries) => ({ revision, events: [{
    id: 'event', title: '測試', place: '大廳', meeting: '2026-12-19T00:05',
    slots: 1, reserve: 1, version: revision, entries,
  }] });
  const click = (i, checked) => rows.onchange({ target: { ...boxes[i], checked } });
  const loaded = page.refresh();
  assert.equal(requests[0].token, 'admin');
  requests[0].resolve(snapshot(1, [a, b]));
  await loaded;
  assert.match(rows.innerHTML, /110 甲 出席/);
  click(0, true);
  click(0, true);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].op, 'attendance');
  assert.equal(requests[1].token, 'admin');
  assert.deepEqual(requests[1].args, { id: 'event', officerId: 'a', ms: a.ms, present: true });
  const moved = page.refresh();
  requests[2].resolve(snapshot(3, [b, { ...a, present: true }]));
  await moved;
  assert.equal(boxes[0].checked, false);
  assert.equal(boxes[1].disabled, true);
  requests[1].resolve(snapshot(2, [{ ...a, present: true }, b]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(boxes[1].disabled, false);
  assert.equal(boxes[1].checked, true);
  assert.match(info.innerHTML, /已出席 1 \/ 2 人/);
  click(1, false);
  assert.equal(requests[3].args.present, false);
  assert.equal(boxes[1].checked, false);
  requests[3].reject(new Error('network'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(boxes[1].checked, true);
  assert.equal(boxes[1].disabled, false);
  assert.equal(requests[4].args.since, 3);
  requests[4].resolve({ revision: 3, events: null });
});
