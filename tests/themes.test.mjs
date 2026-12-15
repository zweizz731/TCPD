import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../js/theme.js', import.meta.url), 'utf8');
const key = 'tcpd.appearance.v1';
function env(initial, denied = false) {
  let stored = initial;
  const attrs = {}, events = {}, windowEvents = {}, elements = {};
  const element = () => ({ events: {}, style: {}, value: '', hidden: true, open: false,
    focus() {}, addEventListener(k, f) { this.events[k] = f; },
    replaceChildren(...children) { this.children = children; },
    showModal() { this.open = true; }, close() { this.open = false; this.events.close?.(); } });
  for (const id of ['tcpdThemeDialog','tcpdThemeSelect','tcpdThemeOpen','tcpdThemeReset','tcpdThemeClose','tcpdThemePreview','tcpdThemeStatus']) elements[id] = element();
  const frameRoot = { attrs: {}, setAttribute(k,v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  elements.fineLiveFrame = { ...element(), srcdoc: 'existing case', contentDocument: { documentElement: frameRoot } };
  const document = { documentElement: { setAttribute(k,v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } },
    getElementById: id => elements[id], createElement: element, addEventListener: (k,f) => events[k] = f };
  const localStorage = { getItem(k) { assert.equal(k,key); if (denied) throw Error(); return stored; },
    setItem(k,v) { assert.equal(k,key); if (denied) throw Error(); stored = v; },
    removeItem(k) { assert.equal(k,key); if (denied) throw Error(); stored = null; } };
  const window = { addEventListener: (k,f) => windowEvents[k] = f };
  runInNewContext(source, { document, localStorage, window });
  events.DOMContentLoaded();
  return { attrs, elements, get stored() { return stored; }, external(v) { stored=v; windowEvents.storage({key}); } };
}
test('V7.62 default, optional control, ten themes and reset', () => {
  const e=env(null); assert.equal(e.attrs['data-tcpd-theme'],undefined);
  assert.equal(e.elements.tcpdThemeOpen.hidden,false);
  e.elements.tcpdThemeOpen.events.click(); assert.equal(e.elements.tcpdThemeDialog.open,true);
  for (const theme of ['beige','green','amber','paper','folder','wood','girl','nightgirl','sakura']) {
    e.elements.tcpdThemeSelect.value=theme; e.elements.tcpdThemeSelect.events.change();
    assert.equal(e.attrs['data-tcpd-theme'],theme); assert.equal(e.stored,theme);
    assert.equal(e.elements.tcpdThemePreview.children.length,5);
    assert.equal(e.elements.fineLiveFrame.contentDocument.documentElement.attrs['data-tcpd-theme'],theme);
    assert.equal(e.elements.fineLiveFrame.srcdoc,'existing case');
  }
  e.elements.tcpdThemeReset.events.click(); assert.equal(e.stored,null);
  assert.equal(e.attrs['data-tcpd-theme'],undefined);
  assert.equal(e.elements.fineLiveFrame.contentDocument.documentElement.attrs['data-tcpd-theme'],undefined);
  e.elements.tcpdThemeClose.events.click(); assert.equal(e.elements.tcpdThemeDialog.open,false);
});
test('saved preference, invalid fallback, cross-tab updates and blocked storage', () => {
  assert.equal(env('amber').attrs['data-tcpd-theme'],'amber');
  assert.equal(env('invalid').attrs['data-tcpd-theme'],undefined);
  const e=env(null); e.external('green'); assert.equal(e.attrs['data-tcpd-theme'],'green');
  const blocked=env(null,true); blocked.elements.tcpdThemeSelect.value='paper'; blocked.elements.tcpdThemeSelect.events.change();
  assert.equal(blocked.attrs['data-tcpd-theme'],'paper');
  assert.match(blocked.elements.tcpdThemeStatus.textContent,/禁止儲存/);
});
