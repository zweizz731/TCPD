import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../js/signups.js',import.meta.url),'utf8');
function api(admin,adminLevel='standard'){
 const shared={active:'signups',isAdmin:admin,adminLevel,authToken:admin?'test':null},app={shared,core:{$:()=>null,esc:x=>String(x??'')},navigation:{},};
 return runInNewContext(source.replace('return Object.freeze({ render, refresh, signal, bindEvents, add:', 'return Object.freeze({ isDraw,fixedError,availableCount,details,roster,dateLabel,canUnsettle,canDeleteEvent,deleteHint,purgeAt,purgeLabel,drawRank,mainFilled,extraDuplicate,canSettleAt,eligibilityLabel,eligibilitySummary,render, refresh, signal, bindEvents, add:')+'\ncreateSignups(app)',{app});
}
const e={id:'x',title:'Test',meeting:'2026-12-20T20:00',deadline:'2026-12-20T19:00',place:'Test',slots:3,reserve:1,entries:[{id:'a',number:'121',name:'A',ms:1797000000000,present:true},{id:'b',number:'333',name:'B',ms:1797000000001}],availableCount:1,mode:'draw'};
test('draw and normal cards keep separate labels and attendance visibility',()=>{
 const admin=api(true),viewer=api(false);
 assert.match(admin.details(e,false),/可出席 1 \/ 2 人/);
 assert.match(viewer.details(e,false),/可出席 1 \/ 2 人/);
 assert.match(admin.details(e,false),/結算日期/);
 assert.match(admin.details(e,true),/已到結算時間/);
 assert.match(admin.roster(e),/可出席/);
 assert.match(admin.roster(e),/抽選時間/);
 assert.doesNotMatch(viewer.roster(e),/data-attendance/);
 assert.match(admin.details({...e,mode:'open'},false),/報名截止/);
 assert.match(admin.details({...e,mode:'open'},false),/已出席 1 \/ 2 人/);
 assert.match(source,/form\.hidden = isDraw\(event\)/);
});
test('fixed slots are optional, unique and limited to regular slots',()=>{
 const a=api(true);
 assert.equal(a.fixedError([],1),'');assert.equal(a.fixedError(['121','420'],2),'');
 assert.notEqual(a.fixedError(['121','420'],1),'');assert.notEqual(a.fixedError(['121','121'],2),'');assert.notEqual(a.fixedError(['333'],2),'');
 assert.equal(a.dateLabel(true),'結算');assert.equal(a.dateLabel(false),'報名截止');
});

test('draw replacements are submitted only by the edit action and checked officers are protected',()=>{
 const app={shared:{},core:{$:()=>null,esc:x=>String(x??'')},navigation:{}};
 const a=runInNewContext(source.replace('return Object.freeze({ render, refresh, signal, bindEvents, add:', 'return Object.freeze({ removable, render, refresh, signal, bindEvents, add:')+'\ncreateSignups(app)',{app});
 assert.equal(a.removable({present:true}),false);
 assert.equal(a.removable({present:false}),true);
 assert.equal(a.removable({}),true);
 assert.match(source,/args\.removeIds=\[\.\.\.removedIds\]/);
 assert.match(source,/移除並補抽/);
 assert.match(source,/刪除整張表單不會扣除抽選計數/);
});

test('settlement selects existing ordinary attendance only, draw availability is independent, reopen preserves prior actual',()=>{
 const app={shared:{},core:{$:()=>null,esc:x=>String(x??'')},navigation:{}};
 const a=runInNewContext(source.replace('return Object.freeze({ render, refresh, signal, bindEvents, add:', 'return Object.freeze({ settlementCandidates, render, refresh, signal, bindEvents, add:')+'\ncreateSignups(app)',{app});
 const entries=[{id:'a',present:true},{id:'b',present:false}];
 assert.equal([...a.settlementCandidates({mode:'open',entries}).selected].join(','),'a');
 assert.equal(a.settlementCandidates({mode:'draw',entries}).selected.size,0);
 const corrected=a.settlementCandidates({mode:'open',entries,extraEntries:[{id:'c'}],settlementPrepared:true,actualEntries:[{id:'b'},{id:'c'},{id:'removed'}]});
 assert.equal(corrected.people.length,3);assert.equal([...corrected.selected].join(','),'b,c');
 assert.equal(a.settlementCandidates({mode:'open',entries,settlementPrepared:true,actualEntries:[]}).selected.size,0);
 assert.match(source,/data-signup-settle/);assert.match(source,/data-signup-unsettle/);
 assert.match(source,/event\.settled \|\| \(!waiting && unavailable\)/);assert.match(source,/version:event.version,actualIds/);
 assert.match(source,/signupSettleConfirm/);
});

test('only full administrators can reopen settlements; cancellation and history deletion differ',()=>{
 const full=api(true,'full'),standard=api(true,'standard'),viewer=api(false,'viewer');
 const settled={...e,settled:true,actualCount:1};
 assert.equal(full.canUnsettle(),true);
 assert.equal(standard.canUnsettle(),false);
 assert.equal(viewer.canUnsettle(),false);
 assert.match(full.details(settled,false),/data-signup-unsettle/);
 assert.doesNotMatch(standard.details(settled,false),/data-signup-unsettle/);
 assert.doesNotMatch(viewer.details(settled,false),/data-signup-unsettle/);
 assert.doesNotMatch(full.details(settled,false),/data-signup-edit/);
 assert.match(standard.details(e,false),/data-signup-settle/);
 assert.match(full.deleteHint(settled),/不會扣除抽選計數或實際參與次數/);
 assert.match(full.deleteHint(e),/扣回本場尚在名單內的抽選計數/);
 assert.match(full.deleteHint({...e,mode:'open'}),/沒有實際參與計數需要扣除/);
});
test('settled form shows seven-day expiration in Taiwan time only when settled',()=>{
 const a=api(true,'full'),settled={...e,settled:true,settledAt:'2026-12-17T12:34:00Z'};
 assert.equal(a.purgeAt(settled),Date.parse('2026-12-24T12:34:00Z'));
 assert.match(a.purgeLabel(settled),/2026\/12\/24.*20:34/);
 assert.equal(a.purgeAt({...settled,settled:false}),null);
 assert.equal(a.purgeLabel(e),'');
 assert.match(a.details(settled,false),/預計自動清除/);
});

test('settled forms can only be deleted by full administrators',()=>{
 const full=api(true,'full'),standard=api(true,'standard'),viewer=api(false,'viewer');
 const settled={...e,settled:true,actualCount:1};
 assert.equal(full.canDeleteEvent(settled),true);
 assert.equal(standard.canDeleteEvent(settled),false);
 assert.equal(viewer.canDeleteEvent(settled),false);
 assert.equal(standard.canDeleteEvent(e),true);
 assert.equal(viewer.canDeleteEvent(e),false);
 assert.match(full.details(settled,false),/data-signup-delete/);
 assert.doesNotMatch(standard.details(settled,false),/data-signup-delete/);
 assert.doesNotMatch(viewer.details(settled,false),/data-signup-delete/);
 assert.match(standard.details(e,false),/data-signup-delete/);
 assert.match(source,/if\(del\)del\.onclick/);
});

test('vacancies do not shift reserve ranks into regular slots',()=>{
 const a=api(true,'full'),g={...e,slots:2,reserve:2,entries:[{...e.entries[0],drawSlot:1},{...e.entries[1],drawSlot:3}]};
 assert.equal(a.drawRank(g,0),1);assert.equal(a.drawRank(g,1),3);
 assert.equal(a.mainFilled(g),1);assert.match(a.roster(g),/備選/);assert.match(a.details(g,false),/缺額 2 人/);
 assert.match(a.details(g,false),/預計人數<\/dt><dd><b>1<\/b> \/ 2 人/);
 assert.match(a.details(g,false),/預留備選<\/dt><dd><b>1<\/b> \/ 2 人/);
 assert.match(source,/args\.replacementPolicy=policy/);
});
test('create retry reuses request identifier until confirmed, including modal reopening',()=>{
 const storage=new Map();let next=0;
 const app={shared:{adminLevel:'full',authToken:'test'},core:{$:()=>null,esc:x=>String(x??'')},navigation:{}};
 const ctx={app,crypto:{randomUUID:()=>String(++next)},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
 const code=source.replace('return Object.freeze({ render, refresh, signal, bindEvents, add:', 'return Object.freeze({ createRequest,forgetCreation,render, refresh, signal, bindEvents, add:')+'\ncreateSignups(app)';
 const a=runInNewContext(code,ctx),p={title:'a',slots:2};
 const first=a.createRequest(p);
 assert.equal(a.createRequest(p).requestId,first.requestId);
 assert.equal(runInNewContext(code,ctx).createRequest(p).requestId,first.requestId);
 assert.notEqual(a.createRequest({...p,title:'b'}).requestId,first.requestId);
 a.forgetCreation(first.key);assert.notEqual(a.createRequest(p).requestId,first.requestId);
 assert.match(source,/requestId:request.requestId/);
});

test('editor additions reject existing badges and settlement is time-gated',()=>{
 const a=api(true,'full'),g={...e,extraEntries:[{id:'z',number:'444',name:'Z',ms:1797000000000,present:true}],availableCount:2,meetingMs:1000};
 assert.equal(a.extraDuplicate('333',g.entries),true);
 assert.equal(a.extraDuplicate('0444',g.extraEntries),true);
 assert.equal(a.extraDuplicate('555',g.extraEntries),false);
 assert.equal(a.canSettleAt(g,999),false);assert.equal(a.canSettleAt(g,1000),true);
 assert.match(a.details(g,false,999),/data-signup-settle disabled/);
 assert.doesNotMatch(a.details(g,false,1000),/data-signup-settle disabled/);
 assert.match(a.roster(g),/額外補入/);
 assert.match(a.details(g,false,1000),/可出席 2 \/ 3 人/);
 assert.equal(a.mainFilled(g),2);
 assert.match(source,/args\.extraAddBadges/);
 assert.doesNotMatch(source,/actualIds,extraBadges/);
});

test('eligibility management separates temporary and permanent suspension and allows extra participation',()=>{
 const a=api(true,'full'),people=[{misses:0,autoCycles:0},{misses:3,autoCycles:1,pausedUntil:'2026-12-20T00:00:00Z'},{misses:3,autoCycles:2,permanent:true}];
 assert.equal(a.eligibilitySummary(people).normal,1);
 assert.equal(a.eligibilitySummary(people).temporary,1);
 assert.equal(a.eligibilitySummary(people).permanent,1);
 assert.equal(a.eligibilityLabel(people[0]),'資格正常');
 assert.equal(a.eligibilityLabel(people[1]),'暫停抽選');
 assert.equal(a.eligibilityLabel(people[2]),'永久暫停');
 assert.match(source,/resumeEligibility/);
 assert.match(source,/暫停抽選者也可補入/);
 assert.match(source,/signupEligibilityBar'\)\.hidden=!canManage\(\)/);
});
