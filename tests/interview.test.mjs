import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source=readFileSync(new URL('../js/interview.js',import.meta.url),'utf8');
const api=new Function('app',source+'\nreturn createInterview(app);')({shared:{},core:{}});
test('interview template round trip',()=>{
 const template='【警察面試評分表】\n應徵者姓名 ：測試\n面試日期：2026/12/16\nBB CALL：00123\n電話號碼：0987\n母語：中文\n上班時間：晚上\n申請原因：原因一\n原因二\n\n【評分】\n綜合：8.5/10\n備註 / 面試官評語：良好';
 const parsed=api.parseText(template);
 assert.equal(Object.keys(parsed).length,9);
 assert.equal(api.formatRecord(parsed),template);
});
test('OCR tolerance and no invented values',()=>{
 const v=api.parseText('應 徵 者 姓 名：甲\nBB C A L L：001\n電 話 號 碼：0098\n綜合：11/10\n備註／面試官評語：好');
 assert.equal(v.name,'甲');assert.equal(v.bbcall,'001');assert.equal(v.phone,'0098');assert.equal(v.notes,'好');assert.equal(v.score,undefined);
 assert.equal(api.parseText('姓名：甲 電話：123 母語：中文').phone,'123');
 assert.deepEqual(api.parseText('未知內容'),{});
});


function testInterviewDate(source, assert) {
  const els={}, names=['name','date','bbcall','phone','language','hours','reason','score','notes'];
  const make=()=>({value:'',textContent:'',hidden:false,open:false,children:[],listeners:{},classList:{toggle(){}},addEventListener(k,f){this.listeners[k]=f},emit(k,e={}){this.listeners[k]?.(e)},showModal(){this.open=true},close(){this.open=false;this.emit('close')},replaceChildren(...n){this.children=n},append(...n){this.children.push(...n)},removeAttribute(){}});
  const inputs=Object.fromEntries(names.map(k=>[k,make()]));
  const $=id=>els[id]??(els[id]=make());
  $('interviewForm').elements={namedItem:k=>inputs[k]};
  $('interviewForm').reset=()=>Object.values(inputs).forEach(x=>x.value='');
  let day='2026-12-16';
  const shared={isAdmin:true,active:'officers',accessEpoch:1};
  const app={shared,core:{$},permissions:{can:()=>true},images:{bindImagePaste(){}},personnel:{todayDate:()=>day}};
  const api=new Function('app','document','window',source+'\nreturn createInterview(app);')(app,{createElement:()=>make()},{addEventListener(){}});
  api.bindEvents();
  $('interviewOpen').emit('click');
  assert(inputs.date.value==='2026/12/16','first opening defaults to today');
  $('interviewForm').emit('submit',{preventDefault(){}});
  assert($('interviewCount').textContent==='0 筆','automatic date alone cannot submit');
  inputs.date.value='2026/12/14';
  $('interviewClose').emit('click');
  $('interviewOpen').emit('click');
  assert(inputs.date.value==='2026/12/14','manual date preserved on reopen');
  inputs.name.value='測試';
  $('interviewForm').emit('submit',{preventDefault(){}});
  assert($('interviewCount').textContent==='1 筆'&&inputs.date.value==='2026/12/16','new draft defaults after submission');
  assert($('interviewList').children[0].children[1].textContent.includes('面試日期：2026/12/14'),'saved date unchanged');
  day='2026-12-17';
  $('interviewClose').emit('click');$('interviewOpen').emit('click');
  assert(inputs.date.value==='2026/12/17','reopen refreshes unchanged default across midnight');
  inputs.date.value='2026/12/15';
  $('interviewReset').emit('click');
  assert(inputs.date.value==='2026/12/17','reset defaults to today');
}

test('Taiwan date defaults and manual date retention',()=>testInterviewDate(source,(v,m)=>assert.ok(v,m)));
