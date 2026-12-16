import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../js/theme.js', import.meta.url), 'utf8');
const key = 'tcpd.appearance.v1', fontKey='tcpd.font.v1';
function env(initial, denied = false, initialFont=null) {
  const values=new Map([[key,initial],[fontKey,initialFont]]);
  const attrs = {}, events = {}, windowEvents = {}, elements = {};
  const element = () => ({ events: {}, style: {}, value: '', hidden: true, open: false,
    focus() {}, remove(){}, addEventListener(k, f) { this.events[k] = f; },
    replaceChildren(...children) { this.children = children; },
    showModal() { this.open = true; }, close() { this.open = false; this.events.close?.(); } });
  for (const id of ['tcpdThemeDialog','tcpdThemeSelect','tcpdThemeOpen','tcpdThemeReset','tcpdThemeClose','tcpdThemePreview','tcpdThemeStatus','tcpdFontSelect']) elements[id] = element();
  const frameRoot = { attrs: {}, setAttribute(k,v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  const frameElements={};
  const makeHead=registry=>({append(node){registry[node.id]=node;}});
  const frameDoc={documentElement:frameRoot,head:makeHead(frameElements),getElementById:id=>frameElements[id],createElement:element};
  elements.fineLiveFrame = { ...element(), srcdoc: 'existing case', contentDocument:frameDoc };
  const document = { documentElement: { setAttribute(k,v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } },
    head:makeHead(elements),getElementById: id => elements[id], createElement: element, addEventListener: (k,f) => events[k] = f };
  const localStorage = { getItem(k) { if (denied) throw Error(); return values.get(k)??null; },
    setItem(k,v) { if (denied) throw Error(); values.set(k,v); },
    removeItem(k) { if (denied) throw Error(); values.delete(k); } };
  const window = { addEventListener: (k,f) => windowEvents[k] = f };
  runInNewContext(source, { document, localStorage, window });
  events.DOMContentLoaded();
  return { attrs,elements,frameElements, get stored(){return values.get(key)??null;},get fontStored(){return values.get(fontKey)??null;},external(v,k=key){values.set(k,v);windowEvents.storage({key:k});} };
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

test('V7.79 seven independent font options, fallback, all ten themes and calculator state',()=>{
  const e=env('nightgirl');
  assert.equal(e.attrs['data-tcpd-font'],undefined);
  assert.equal(e.elements['tcpdFontSource-fallback'],undefined);
  for(const font of ['round','gensen','chiron','jason','iansui','wenkai']){
    e.elements.tcpdFontSelect.value=font;e.elements.tcpdFontSelect.events.change();
    assert.equal(e.attrs['data-tcpd-font'],font);assert.equal(e.fontStored,font);
    assert.equal(e.stored,'nightgirl');
    assert.equal(e.elements.fineLiveFrame.contentDocument.documentElement.attrs['data-tcpd-font'],font);
    assert.equal(e.elements.fineLiveFrame.srcdoc,'existing case');
    assert.match(e.elements.tcpdFontRules.textContent,new RegExp('data-tcpd-font="'+font+'"'));
    assert.match(e.elements.tcpdFontRules.textContent,/"Noto Sans TC"/);
    assert.match(e.elements['tcpdFontSource-fallback'].href,/Noto\+Sans\+TC/);
    assert.match(e.frameElements['tcpdFontSource-fallback'].href,/Noto\+Sans\+TC/);
  }
  for(const t of ['classic','beige','green','amber','paper','folder','wood','girl','nightgirl','sakura']){
    e.elements.tcpdThemeSelect.value=t;e.elements.tcpdThemeSelect.events.change();
    assert.equal(e.attrs['data-tcpd-font'],'wenkai');assert.equal(e.fontStored,'wenkai');
  }
  e.elements.tcpdFontSelect.value='default';e.elements.tcpdFontSelect.events.change();
  assert.equal(e.attrs['data-tcpd-font'],undefined);assert.equal(e.fontStored,null);
  assert.equal(e.stored,'sakura');
  assert.equal(e.elements.fineLiveFrame.contentDocument.documentElement.attrs['data-tcpd-font'],undefined);
});
test('saved font, independent browser storage, cross-tab, invalid preference and reset',()=>{
  const a=env('green',false,'jason'),b=env('paper',false,'round');
  assert.equal(a.attrs['data-tcpd-font'],'jason');assert.equal(b.attrs['data-tcpd-font'],'round');
  a.external('chiron',fontKey);assert.equal(a.attrs['data-tcpd-font'],'chiron');assert.equal(a.stored,'green');
  assert.equal(b.attrs['data-tcpd-font'],'round');
  a.external('invalid',fontKey);assert.equal(a.attrs['data-tcpd-font'],undefined);
  a.external('iansui',fontKey);a.elements.tcpdThemeReset.events.click();
  assert.equal(a.stored,null);assert.equal(a.fontStored,null);
  assert.equal(a.attrs['data-tcpd-theme'],undefined);assert.equal(a.attrs['data-tcpd-font'],undefined);
  const blocked=env(null,true);blocked.elements.tcpdFontSelect.value='round';blocked.elements.tcpdFontSelect.events.change();
  assert.equal(blocked.attrs['data-tcpd-font'],'round');assert.match(blocked.elements.tcpdThemeStatus.textContent,/禁止儲存/);
});
