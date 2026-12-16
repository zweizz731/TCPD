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
