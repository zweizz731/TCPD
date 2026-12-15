import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = readFileSync(new URL('../js/version.js', import.meta.url), 'utf8');

function harness(source, loaded='7.69', fine=false) {
  let now=100000, blocked=false, response={version:loaded}, fetches=0, interval;
  const dialogs=[], timers=[], listeners={}, banners=[], replacements=[];
  // Minimal URL implementation for the isolated test runtime.
  class TestURL {
    constructor(value){const [a,h='']=value.split('#');const [path,q='']=a.split('?');this.path=path;this.hash=h?'#'+h:'';this.params=new Map(q.split('&').filter(Boolean).map(x=>x.split('=')));this.searchParams={has:k=>this.params.has(k),set:(k,v)=>this.params.set(k,v),delete:k=>this.params.delete(k)};}
    set search(v){this.params.clear();}
    get href(){return this.path+(this.params.size?'?'+[...this.params].map(x=>x.join('=')).join('&'):'')+this.hash;}
  }
  const button={disabled:false,focus(){},addEventListener(k,f){this[k]=f}};
  const document={childNodes:[{nodeType:8,textContent:' TCPD-V'+loaded+' '}],querySelector(sel){return sel==='meta[name="tcpd-site-version"]'?{content:loaded}:blocked?{}:null},createElement(tag){return {tag,open:false,setAttribute(){},addEventListener(){},querySelector(){return button},showModal(){this.open=true},close(){this.open=false},remove(){this.removed=true}}},body:{append(x){(x.tag==='dialog'?dialogs:banners).push(x)}},head:{append(){}},addEventListener(){}};
  const location={protocol:'https:',href:'https://example.test/TCPD/'+(fine?'?tcpd_fine=test':'')+'#dashboard',replace(u){replacements.push(u)}};
  const navigator={onLine:true},window={tcpdSiteUpdateBlocked:()=>blocked,addEventListener(k,f){listeners[k]=f}};
  const fetch=async()=>{fetches++;if(response.error)throw Error('network');return {ok:response.ok!==false,body:null,text:async()=>response.version?'<!doctype html><!-- TCPD-V'+response.version+' -->':'invalid',headers:{get:()=>response.etag}}};
  new Function('document','location','navigator','window','Date','fetch','setTimeout','clearTimeout','setInterval','history','AbortController','URL',source+'\nstartVersionWatcher();')(document,location,navigator,window,{now:()=>now},fetch,(fn,ms)=>{timers.push({fn,ms});return timers.length},()=>{},fn=>{interval=fn},{replaceState(){}},class{abort(){}},TestURL);
  const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
  return {dialogs,banners,button,replacements,flush,fetchCount:()=>fetches,block(v){blocked=v},retryDisplay(){timers.filter(x=>x.ms===2000).at(-1)?.fn()},async tick(v){response=v;now+=60000;interval();await flush()},offline(){navigator.onLine=false;listeners.offline()},online(){navigator.onLine=true}};
}
async function runTests(source, assert) {
  const results=[];const run=async(name,fn)=>{await fn();results.push(name)};
  await run('same version ignores changing ETag',async()=>{const h=harness(source);await h.flush();for(let i=0;i<4;i++)await h.tick({version:'7.69',etag:String(i)});assert(h.dialogs.length===0,'same version')});
  await run('older and equal numeric versions ignored',async()=>{const h=harness(source,'7.70');await h.flush();for(const v of ['7.69','7.9','7.70.0','7.69','7.69'])await h.tick({version:v});assert(h.dialogs.length===0,'older')});
  await run('two matching newer versions, one dialog only',async()=>{const h=harness(source);await h.flush();await h.tick({version:'7.70'});assert(h.dialogs.length===0,'first');await h.tick({version:'7.70'});assert(h.dialogs.length===1&&h.dialogs[0].open,'second');const n=h.fetchCount();await h.tick({version:'7.70'});assert(h.dialogs.length===1&&h.fetchCount()===n,'duplicate')});
  await run('numeric version order',async()=>{const h=harness(source,'7.9');await h.flush();await h.tick({version:'7.10'});await h.tick({version:'7.10'});assert(h.dialogs.length===1,'numeric')});
  await run('different candidate resets confirmation',async()=>{const h=harness(source);await h.flush();await h.tick({version:'7.70'});await h.tick({version:'7.71'});assert(h.dialogs.length===0,'different');await h.tick({version:'7.71'});assert(h.dialogs.length===1,'confirmed')});
  await run('same, invalid, HTTP and network errors reset confirmation',async()=>{for(const bad of [{version:'7.69'},{version:'invalid'},{ok:false},{error:true}]){const h=harness(source);await h.flush();await h.tick({version:'7.70'});await h.tick(bad);await h.tick({version:'7.70'});assert(h.dialogs.length===0,'reset');await h.tick({version:'7.70'});assert(h.dialogs.length===1,'reconfirm')}});
  await run('offline resets confirmation',async()=>{const h=harness(source);await h.flush();await h.tick({version:'7.70'});h.offline();h.online();await h.tick({version:'7.70'});assert(h.dialogs.length===0,'offline');await h.tick({version:'7.70'});assert(h.dialogs.length===1,'reconfirm')});
  await run('editing/sync protection, calculator warning and route preservation',async()=>{const h=harness(source,'7.69',true);await h.flush();h.block(true);await h.tick({version:'7.70'});await h.tick({version:'7.70'});assert(h.dialogs.length===0&&h.banners.length===1,'defer');h.block(false);h.retryDisplay();assert(h.dialogs.length===1,'safe dialog');assert(h.dialogs[0].innerHTML.includes('重新整理會清空目前計算器的案件資料'),'fine warning');h.button.click();assert(h.replacements.length===1&&h.replacements[0].includes('tcpd_fine=test')&&h.replacements[0].endsWith('#dashboard'),'route')});
  return results;
}

test('version watcher regression scenarios', async () => { await runTests(source, (v,m)=>assert.ok(v,m)); });
