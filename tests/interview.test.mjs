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
