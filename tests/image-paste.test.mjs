import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/images.js', import.meta.url), 'utf8');
const picture = { type: 'image/png' };

function setup(read) {
  const app = {
    permissions: {},
    seeds: { BASE_UNIFORM_SEED: [], DEPT_UNIFORM_SEED: {}, EQUIPMENT_CATALOG: [], VEHICLE_CATALOG: [] },
  };
  const images = runInNewContext(source + '\ncreateImages(app)', { app, navigator: { clipboard: { read } } });
  const scope = {}, button = {}, received = [], messages = [];
  const zone = { focus() {}, contains: target => target === zone, matches: () => false };
  let current = true;
  images.bindImagePaste({
    scope, zone, button, isCurrent: () => current,
    receive: file => received.push(file), report: message => messages.push(message),
  });
  function paste(data, textField = false) {
    let prevented = false;
    scope.onpaste({
      clipboardData: data, target: textField ? { matches: () => true } : zone,
      preventDefault() { prevented = true; },
    });
    return prevented;
  }
  return { button, paste, received, messages, leave() { current = false; } };
}

test('直接貼上優先取圖片，支援 files，保留文字欄的原生貼上', () => {
  const ui = setup(() => assert.fail('快捷鍵不應額外要求剪貼簿權限'));
  const data = {
    items: [{ kind: 'string', type: 'text/plain' }, { kind: 'file', type: picture.type, getAsFile: () => picture }],
    getData: () => '保留這段文字',
  };
  assert.equal(ui.paste(data, true), false);
  assert.equal(ui.paste({ getData: () => '文字' }, true), false);
  assert.equal(ui.paste(data), true);
  assert.equal(ui.paste({ files: [picture] }), true);
  assert.deepEqual(ui.received, [picture, picture]);
  assert.deepEqual(ui.messages, []);
});

test('只有按下按鈕才讀取剪貼簿，略過非圖片內容', async () => {
  let calls = 0;
  const ui = setup(async () => {
    calls++;
    return [{ types: ['text/plain'] }, { types: ['image/png'], getType: async type => {
      assert.equal(type, picture.type);
      return picture;
    } }];
  });
  assert.equal(calls, 0);
  ui.button.onclick();
  assert.equal(await ui.received[0], picture);
  assert.equal(calls, 1);
  ui.button.disabled = true;
  ui.button.onclick();
  ui.paste({ files: [picture] });
  ui.button.disabled = false;
  ui.leave();
  ui.button.onclick();
  ui.paste({ files: [picture] });
  assert.equal(calls, 1);
  assert.equal(ui.received.length, 1);
});

test('無權限、不支援、非圖片或不合格式時提供操作提示', async () => {
  const fallback = setup();
  fallback.button.onclick();
  assert.match(fallback.messages[0], /Ctrl \+ V/);
  assert.equal(fallback.received.length, 0);
  for (const [read, message] of [
    [async () => { throw Error(); }, /無法讀取剪貼簿/],
    [async () => [{ types: ['text/plain'] }], /沒有圖片/],
    [async () => [{ types: ['image/svg+xml'] }], /PNG/],
    [async () => [{ types: ['image/webp'], getType: async () => { throw Error(); } }], /無法讀取剪貼簿圖片/],
  ]) {
    const ui = setup(read);
    ui.button.onclick();
    await assert.rejects(ui.received[0], message);
  }
});
