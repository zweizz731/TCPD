import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../js/gallery.js',import.meta.url),'utf8');
test('original photo viewer starts at native resolution and switches without reloading',()=>{
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},textContent:'',scrollTop:99,scrollLeft:80,attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},removeAttribute(k){delete this.attrs[k];},focus(){},showModal(){this.open=true},close(){this.open=false},get src(){return this.attrs.src},set src(v){this.attrs.src=v}});return nodes.get(id)};
 const app={shared:{active:'gallery'},core:{$:el},config:{AUTH_URL:'https://test.example/auth/v1'}};
 const p={id:'00000000-0000-0000-0000-000000000001',mime:'image/png',width:1920,height:1080};
 const api=runInNewContext(source.replace('return Object.freeze({render,sync,bindEvents,editing:', 'return Object.freeze({openLight,setLightMode,moveLight,seedRows:r=>{rows=r},render,sync,bindEvents,editing:')+'\ncreateGallery(app)',{app,navigator:{onLine:true}});
 api.seedRows([p]);api.openLight(p.id);
 assert.equal(el('galleryFullImage').src,'https://test.example/storage/v1/object/public/tcpd-gallery/'+p.id+'/original.png');
 assert.equal(el('galleryLightbox').dataset.galleryMode,'actual');
 assert.equal(el('galleryLightDimensions').textContent,'1920 × 1080 px');
 assert.equal(el('galleryLightViewport').scrollLeft,0);
 const src=el('galleryFullImage').src;api.setLightMode(false);
 assert.equal(el('galleryLightbox').dataset.galleryMode,'fit');assert.equal(el('galleryFullImage').src,src);
 api.setLightMode(true);assert.equal(el('galleryLightbox').dataset.galleryMode,'actual');
 assert.match(source,/max-width:none!important;max-height:none!important/);
});
test('upload input and frontend validation accept only PNG originals',()=>{
 assert.match(source,/accept="image\/png,\.png"/);
 assert.match(source,/file\.type!==['"]image\/png['"]/);
 assert.match(source,/d\.append\('original',file,/);
 assert.match(source,/thumb\.jpg/);
});

test('all photo pages share identical pinned cards and automatic pagination',()=>{
 const make=tag=>({tag,children:[],className:'',dataset:{},attrs:{},style:{values:{},setProperty(k,v){this.values[k]=v}},setAttribute(k,v){this.attrs[k]=v},append(...n){this.children.push(...n)},addEventListener(){}});
 const document={createElement:make},app={shared:{active:'gallery'},core:{$:()=>null},config:{AUTH_URL:'https://test.example/auth/v1'}};
 const api=runInNewContext(source.replace('return Object.freeze({render,sync,bindEvents,editing:', 'return Object.freeze({card,pageRows,pagesFor,pageSize,render,sync,bindEvents,editing:')+'\ncreateGallery(app)',{app,document});
 const p={id:'00000000-0000-0000-0000-000000000001',mime:'image/png',width:1920,height:1080};
 const first=api.card(p,0,true),detail=api.card(p,0,false);
 assert.equal(first.className,'gallery-photo');assert.equal(detail.className,'gallery-photo');
 assert.equal(detail.children[1].className,'gallery-pin');assert.equal(detail.style.values['--angle'],first.style.values['--angle']);
 assert.equal(detail.children[0].src,first.children[0].src);
 const photos=Array.from({length:60},(_,i)=>i);
 assert.equal(api.pagesFor(60,24),4);assert.equal(api.pageRows(photos,1,24).length,60);assert.equal(api.pageRows(photos,2,24).length,24);assert.equal(api.pageRows(photos,3,24).length,24);assert.equal(api.pageRows(photos,4,24).length,12);
 assert.match(source,/a\.className='gallery-collage'/);
});
test('batch processing continues after an individual failure, stops on lost authorization',async()=>{
 const app={shared:{},core:{$:()=>null},config:{AUTH_URL:'https://test.example/auth/v1'}};
 const api=runInNewContext(source.replace('return Object.freeze({render,sync,bindEvents,editing:', 'return Object.freeze({runBatch,fileProblem,render,sync,bindEvents,editing:')+'\ncreateGallery(app)',{app});
 const files=[1,2,3,4];let allowed=true;
 const result=await api.runBatch(files,()=>allowed,async n=>{if(n===2)throw Error('test error');if(n===3)allowed=false});
 assert.equal(result.done.join(','),'1,3');assert.equal(result.failed.length,1);assert.equal(result.failed[0].item,2);assert.equal(result.remaining.join(','),'4');
 assert.equal(api.fileProblem({type:'image/png',size:1000}),'');assert.equal(!!api.fileProblem({type:'image/jpeg',size:1000}),true);assert.equal(!!api.fileProblem({type:'image/png',size:10000001}),true);
 assert.match(source,/accept="image\/png,\.png" multiple/);assert.match(source,/await fetch\(original\(p\)\)/);assert.match(source,/link\.download=/);assert.match(source,/shared\.authToken===token&&shared\.accessEpoch===epoch/);
});
