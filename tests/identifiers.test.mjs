import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = f => readFileSync(new URL('../js/'+f+'.js', import.meta.url),'utf8');

function runIdentifierTests(dataSource,coreSource,rosterSource,assert) {
  const app={shared:{},core:{uid:()=>''},personnel:{isFormer:o=>o.former===true||!!(o.resignationDate&&o.resignationDate<='2026-12-16')}};
  const api=new Function('app',dataSource+'\nreturn createData(app);')(app);
  const check=rows=>api.validateIdentifiers(rows);
  const reject=(rows,label)=>{let error;try{check(rows)}catch(e){error=e}assert(error&&error.message.includes(label),label)};
  check([{number:'',locker:''},{number:'',locker:''},{},{number:null,locker:null}]);
  check([{number:'100',locker:'10',former:true},{number:'101',locker:'010'},{number:'102',locker:'10',resignationDate:'2026-12-15'}]);
  check([{number:'100'},{number:'0100',former:true},{number:'100',resignationDate:'2026-12-15'}]);
  reject([{number:'100'},{number:'0100'}],'在職警員編號重複');
  reject([{number:'100'},{number:'0100',resignationDate:'2026-12-17'}],'在職警員編號重複');
  reject([{locker:'1'},{locker:'001'}],'在職私人櫃號碼重複');
  reject([{locker:'1'},{locker:'01',resignationDate:'2026-12-17'}],'在職私人櫃號碼重複');
  reject([{number:'99'}],'警員編號');reject([{number:'1000'}],'警員編號');reject([{locker:'0'}],'私人櫃號碼');reject([{locker:'101'}],'私人櫃號碼');reject([{number:'1e2'}],'警員編號');reject([{number:100}],'警員編號');
  const core=new Function('app',coreSource+'\nreturn createCore(app);')({shared:{},station:{}});
  assert(core.compareNumber({number:''},{number:'100'})>0,'unassigned sorts last');
  assert(core.compareNumber({number:''},{number:''})===0,'blank stable');
  assert(core.compareNumber({number:'0100'},{number:'101'})<0,'numeric sort');
  assert(!rosterSource.includes('id="oNumber" required'),'optional badge');
  assert(rosterSource.includes("if (!raw) return '';"),'optional range');
  assert(rosterSource.includes("if (former || !key) return null;"),'ignore empty and former duplicate');
  assert(rosterSource.includes("numberConflict(number, id, app.personnel.isFormer(profile))"),'active badge form validation');
  assert(rosterSource.includes("o ? \`<fieldset><legend>獎懲紀錄 / 次數"),'counts hidden on create');
}

test('optional unique officer identifiers',()=>runIdentifierTests(read('data'),read('core'),read('roster'),(v,m)=>assert.ok(v,m)));
