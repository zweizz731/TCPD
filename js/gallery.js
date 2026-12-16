/* TCPD-V7.83 */
'use strict';
const createGallery=app=>{
 const {shared}=app,{$}=app.core;
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
 const base=app.config.AUTH_URL.replace(/\/auth\/v1$/,'');
 const active=()=>shared.active==='gallery',canShare=()=>active()&&!shared.offlineMode&&!shared.localPreview&&navigator.onLine!==false,canDelete=()=>canShare()&&shared.isAdmin&&!!shared.authToken;
 const pageSize=w=>w<=600?8:w<=1000?12:24;
 const pagesFor=(n,s)=>1+Math.ceil(n/s);
 const pageRows=(r,p,s)=>p===1?r:r.slice((p-2)*s,(p-1)*s);
 const valid=p=>p&&typeof p.id==='string'&&uuid.test(p.id)&&Object.hasOwn(types,p.mime)&&Number.isInteger(p.width)&&p.width>0&&p.width<=12000&&Number.isInteger(p.height)&&p.height>0&&p.height<=12000;
 const original=p=>base+'/storage/v1/object/public/tcpd-gallery/'+p.id+'/original.'+types[p.mime];
 const thumb=p=>base+'/storage/v1/object/public/tcpd-gallery/'+p.id+'/thumb.jpg';
 let rows=[],page=1,loaded=false,busy=false,last=0,error='',picked=[],serial=0,selecting=false,uploading=false,shown=null,deleting=false,downloading=false,managing=false,batchBusy=false,readTask=null;const selected=new Set();
 const size=()=>pageSize(window.innerWidth);
 const node=(tag,cls)=>{const x=document.createElement(tag);if(cls)x.className=cls;return x};
 function scatter(id){let s=2166136261;for(const c of id)s=Math.imul(s^c.charCodeAt(0),16777619);s>>>=0;return {'--angle':(s%15-7)+'deg','--x':(Math.floor(s/17)%19-9)+'%','--y':(Math.floor(s/137)%17-8)+'%','--scale':(92+Math.floor(s/937)%20)+'%','--pin':['#b62622','#ad2420','#275ba0','#c5a26c'][Math.floor(s/59)%4],tape:s%5===0}}
 function card(p,i,collage){
  const b=node('button','gallery-photo');b.type='button';b.setAttribute('aria-label','放大第 '+(i+1)+' 張照片');b.title='點擊放大';
  const img=node('img');img.loading='lazy';img.decoding='async';img.alt='照片 '+(i+1);img.width=p.width;img.height=p.height;img.src=thumb(p);b.append(img);
  const s=scatter(p.id);for(const [k,v] of Object.entries(s))if(k!=='tape')b.style.setProperty(k,v);b.append(node('i','gallery-pin'));if(s.tape)b.append(node('i','gallery-tape'));
  b.dataset.photoId=p.id;
  if(managing&&canDelete()){b.setAttribute('aria-pressed',String(selected.has(p.id)));b.setAttribute('aria-label','選取第 '+(i+1)+' 張照片');b.title='選取照片';const mark=node('span','gallery-select-mark');mark.textContent=selected.has(p.id)?'✓':'○';b.append(mark);b.classList.toggle('gallery-selected',selected.has(p.id));}
  img.addEventListener('error',()=>{img.removeAttribute('src');img.alt='縮圖無法載入，點擊查看原圖'},{once:true});b.onclick=()=>{if(batchBusy)return;if(managing&&canDelete()){if(selected.has(p.id))selected.delete(p.id);else selected.add(p.id);updateSelection();}else openLight(p.id)};
  return b;
 }
 function draw(){
  if(!active()||!$('galleryPhotoArea'))return;
  const n=size(),count=pagesFor(rows.length,n);page=Math.max(1,Math.min(page,count));
  const a=$('galleryPhotoArea'),collage=page===1,visible=pageRows(rows,page,n);
  a.className='gallery-collage';
  if(!visible.length){a.className='gallery-empty';a.textContent=error?'暫時無法載入照片':loaded?'尚未分享圖片':'讀取照片中…'}
  else a.replaceChildren(...visible.map((p,i)=>card(p,collage?i:(page-2)*n+i,collage)));
  $('galleryPrev').disabled=batchBusy||page===1;$('galleryNext').disabled=batchBusy||page===count;$('galleryFirst').disabled=batchBusy||page===1;$('galleryPage').disabled=batchBusy;$('galleryReload').disabled=batchBusy;
  $('galleryPage').value=page;$('galleryPage').max=count;$('galleryPageTotal').textContent=' / '+count+' 頁';
  $('galleryStatus').textContent=error||(loaded?rows.length+' 張照片 · ':'')+(collage?'總覽':'照片');updateSelection();
 }
 async function refresh(force=false){
  if(!active()||shared.offlineMode||shared.localPreview||uploading||batchBusy||deleting||(!force&&Date.now()-last<20000))return;
  if(readTask){if(force){await readTask;return refresh(true)}return}
  busy=true;last=Date.now();
  readTask=(async()=>{
   try{const r=await app.supabase.cloudRPC('tcpd_gallery_list');if(!Array.isArray(r)||!r.every(valid))throw Error();
    const changed=JSON.stringify(r)!==JSON.stringify(rows)||!loaded;rows=r;loaded=true;error='';
    const ids=new Set(rows.map(p=>p.id));for(const id of selected)if(!ids.has(id))selected.delete(id);
    if(changed)draw();if(shown&&!ids.has(shown))closeLight();
   }catch{error='照片同步失敗，請稍後重試';}
   finally{busy=false;if(active()&&$('galleryStatus')){if(!rows.length)draw();else $('galleryStatus').textContent=error||rows.length+' 張照片 · '+(page===1?'總覽':'照片')}}
  })();
  try{await readTask}finally{readTask=null}
 }
 function go(p){if(batchBusy)return;page=Math.max(1,Math.min(Number.isFinite(p)?Math.trunc(p):1,pagesFor(rows.length,size())));draw();$('galleryBoard')?.scrollIntoView({block:'start',behavior:'smooth'})}
 function render(){
  if($('tcpdGallery')){sync();return}page=1;
  $('view').innerHTML='<section id="tcpdGallery"><div id="galleryBatchBar" class="gallery-batch-bar" hidden><span id="gallerySelectedCount"></span><button type="button" id="gallerySelectPage">選取本頁</button><button type="button" id="galleryClearSelection">清除選取</button><button type="button" id="galleryBatchDelete" class="danger">刪除所選</button><button type="button" id="galleryManageCancel">取消</button><span id="galleryBatchMessage" role="status"></span></div><div id="galleryBoard" class="gallery-board"><h2 class="gallery-heading">警局回憶照片牆</h2><div id="galleryPhotoArea"></div></div><div class="gallery-footer"><button type="button" id="galleryFirst">總覽</button><button type="button" id="galleryPrev" aria-label="上一頁">‹</button><label>第 <input type="number" min="1" step="1" id="galleryPage" aria-label="頁碼"><span id="galleryPageTotal"></span></label><button type="button" id="galleryNext" aria-label="下一頁">›</button><button type="button" id="galleryReload">重新整理</button></div><p class="gallery-status" id="galleryStatus" role="status"></p></section>';
  $('galleryFirst').onclick=()=>go(1);$('galleryPrev').onclick=()=>go(page-1);$('galleryNext').onclick=()=>go(page+1);$('galleryPage').onchange=()=>go(Number($('galleryPage').value));$('galleryReload').onclick=()=>void refresh(true);
  $('gallerySelectPage').onclick=()=>{if(!managing||!canDelete()||batchBusy)return;for(const p of pageRows(rows,page,size()))selected.add(p.id);updateSelection()};
  $('galleryClearSelection').onclick=()=>{if(batchBusy)return;selected.clear();updateSelection()};
  $('galleryManageCancel').onclick=()=>{if(batchBusy)return;managing=false;selected.clear();draw();sync()};
  $('galleryBatchDelete').onclick=()=>void removeBatch();
  draw();void refresh(true);
 }
 function clearPicked(){serial++;selecting=false;picked=[];$('galleryUploadFile').value='';$('galleryQueue').replaceChildren();$('galleryPasteHint').hidden=false;$('gallerySend').disabled=true}
 function uploadState(){
  $('gallerySend').disabled=!picked.length||selecting||uploading||!canShare();$('galleryChoose').disabled=uploading||selecting;$('galleryPaste').disabled=uploading||selecting;$('galleryCancel').disabled=uploading;
  $('gallerySend').textContent=picked.length>1?'分享 '+picked.length+' 張圖片':'分享圖片';
 }
 function showQueue(){
  const list=$('galleryQueue');list.replaceChildren();
  for(const [i,item] of picked.entries()){
   const line=node('div','gallery-queue-row'),label=node('span'),button=node('button');
   label.textContent=(item.file.name||'貼上的圖片')+' · '+(item.file.size/1000000).toFixed(2)+' MB'+(item.problem?' · '+item.problem:'');
   button.type='button';button.textContent='移除';button.disabled=uploading;button.onclick=()=>{if(!uploading){picked.splice(i,1);showQueue();uploadState()}};
   line.append(label,button);list.append(line);
  }
  $('galleryPasteHint').hidden=!!picked.length;
 }
 function openShare(){if(!canShare()||batchBusy)return;clearPicked();$('galleryShareMessage').textContent='';$('galleryShareDialog').showModal();uploadState();$('galleryPasteZone').focus()}
 function fileProblem(file){return !file||file.type!=='image/png'||file.size<1||file.size>10000000?'僅接受 PNG 原圖，單張上限 10 MB。':''}
 async function receive(source){
  if(uploading||selecting||!$('galleryShareDialog').open||!canShare())return;
  selecting=true;const seq=serial;uploadState();
  try{const input=await source;if(seq!==serial||!$('galleryShareDialog').open)return;
   const files=Array.isArray(input)?input:[input];let rejected=0,added=0;
   for(const file of files){if(fileProblem(file)){rejected++;continue}picked.push({file,problem:''});added++}
   showQueue();$('galleryShareMessage').textContent='待分享 '+picked.length+' 張'+(rejected?'；'+rejected+' 張格式或容量不符，未加入':'')+(added?' · 原圖不壓縮':'');
  }catch(e){if(seq===serial)$('galleryShareMessage').textContent=e.message||'無法讀取圖片'}
  finally{if(seq===serial){selecting=false;uploadState()}}
 }
 async function prepare(file){
  const problem=fileProblem(file);if(problem)throw Error(problem);
  const local=URL.createObjectURL(file);
  try{const img=new Image();img.src=local;await img.decode();
   const w=img.naturalWidth,h=img.naturalHeight;if(w<1||h<1||w>12000||h>12000||w*h>40000000)throw Error('圖片解析度超出限制。');
   const factor=Math.min(1,480/Math.max(w,h)),c=node('canvas');c.width=Math.max(1,Math.round(w*factor));c.height=Math.max(1,Math.round(h*factor));
   const ctx=c.getContext('2d');ctx.fillStyle='#eee5d3';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
   const small=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',0.76));
   if(!small||small.type!=='image/jpeg'||small.size>200000)throw Error('無法產生縮圖，請更換圖片。');
   return {file,small,w,h};
  }finally{URL.revokeObjectURL(local)}
 }
 async function runBatch(items,guard,operation,progress=()=>{}){
  const done=[],failed=[],remaining=[];
  for(let i=0;i<items.length;i++){
   const item=items[i];if(!guard()){remaining.push(...items.slice(i));break}
   progress(i,items.length);
   try{await operation(item);done.push(item)}catch(e){failed.push({item,message:e?.message||'操作失敗'})}
  }
  return {done,failed,remaining};
 }
 async function edge(op,body,token){const headers={apikey:app.config.AUTH_KEY};if(token)headers.Authorization='Bearer '+token;if(op==='delete')headers['Content-Type']='application/json';const r=await fetch(base+'/functions/v1/tcpd-gallery?op='+op,{method:'POST',headers,body});const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Error(d.error||'連線失敗，請稍後再試');return d}
 async function send(){
  if(!picked.length||uploading||!canShare())return;
  uploading=true;uploadState();showQueue();
  const batch=[...picked];let result;
  try{
   result=await runBatch(batch,canShare,async item=>{
    const {file,small,w,h}=await prepare(item.file);
    if(!canShare())throw Error('目前無法分享，請重試');
    const d=new FormData();d.append('original',file,'original.png');d.append('thumbnail',small,'thumb.jpg');d.append('width',String(w));d.append('height',String(h));
    await edge('share',d);
   },(i,n)=>{$('galleryShareMessage').textContent='正在分享 '+(i+1)+' / '+n+' 張…'});
   picked=[...result.failed.map(x=>({...x.item,problem:x.message})),...result.remaining];
   $('galleryShareMessage').textContent='成功 '+result.done.length+' 張；失敗 '+result.failed.length+' 張；未處理 '+result.remaining.length+' 張。'+(picked.length?' 可重試剩餘圖片。':'');
  }finally{uploading=false;showQueue();uploadState()}
  if(result?.done.length){page=1;await refresh(true);draw();app.navigation.notify('已分享 '+result.done.length+' 張圖片')}
  if(result&&!picked.length)$('galleryShareDialog').close();
 }
 function setLightMode(actual){
  const dialog=$('galleryLightbox'),viewport=$('galleryLightViewport'),toggle=$('galleryLightSize');
  dialog.dataset.galleryMode=actual?'actual':'fit';
  toggle.textContent=actual?'符合視窗':'原始大小（1:1）';
  toggle.setAttribute('aria-pressed',String(actual));
  viewport.scrollTop=0;viewport.scrollLeft=0;
 }
 function light(){const p=rows.find(x=>x.id===shown);if(!p){closeLight();return}const img=$('galleryFullImage');if(img.getAttribute('src')!==original(p)){img.src=original(p);setLightMode(true);$('galleryLightDimensions').textContent=p.width+' × '+p.height+' px';}$('galleryLightIndex').textContent=(rows.indexOf(p)+1)+' / '+rows.length;$('galleryLightPrev').disabled=rows.indexOf(p)===0||deleting;$('galleryLightNext').disabled=rows.indexOf(p)===rows.length-1||deleting;$('galleryDelete').hidden=!canDelete();$('galleryDelete').disabled=deleting;$('galleryLightClose').disabled=deleting;$('galleryLightMessage').textContent=''}
 function openLight(id){if(!rows.some(p=>p.id===id))return;shown=id;light();if(!$('galleryLightbox').open){setLightMode(true);$('galleryLightbox').showModal();$('galleryLightViewport').focus({preventScroll:true})}}
 function closeLight(){if(deleting)return;if($('galleryLightbox')?.open)$('galleryLightbox').close();shown=null;$('galleryFullImage')?.removeAttribute('src')}
 function moveLight(by){if(deleting)return;const p=rows[rows.findIndex(x=>x.id===shown)+by];if(p){shown=p.id;light()}}
 async function remove(){if(!canDelete()||deleting||!shown||!window.confirm('確定永久刪除這張照片及縮圖？'))return;const id=shown;deleting=true;light();$('galleryLightMessage').textContent='正在刪除…';try{await edge('delete',JSON.stringify({id}),shared.authToken);rows=rows.filter(p=>p.id!==id);deleting=false;closeLight();draw();app.navigation.notify('已刪除照片');void refresh(true)}catch(e){deleting=false;light();$('galleryLightMessage').textContent=e.message||'刪除失敗'}finally{deleting=false}}
 function updateSelection(){
  const bar=$('galleryBatchBar');if(!bar)return;
  const allowed=managing&&canDelete();bar.hidden=!allowed;
  $('gallerySelectedCount').textContent='已選取 '+selected.size+' 張';
  $('galleryBatchDelete').disabled=batchBusy||!allowed||!selected.size;
  $('gallerySelectPage').disabled=batchBusy;$('galleryClearSelection').disabled=batchBusy;$('galleryManageCancel').disabled=batchBusy;
  for(const b of $('galleryPhotoArea').querySelectorAll('[data-photo-id]')){
   const checked=allowed&&selected.has(b.dataset.photoId);
   b.classList.toggle('gallery-selected',checked);if(allowed)b.setAttribute('aria-pressed',String(checked));const mark=b.querySelector('.gallery-select-mark');if(mark)mark.textContent=checked?'✓':'○';
  }
 }
 async function removeBatch(){
  if(!canDelete()||!managing||batchBusy||deleting||!selected.size)return;
  const ids=[...selected],token=shared.authToken,epoch=shared.accessEpoch;
  if(!window.confirm('確定永久刪除所選 '+ids.length+' 張照片及縮圖？此操作無法復原。'))return;
  batchBusy=true;draw();sync();
  let result;
  try{
   result=await runBatch(ids,()=>canDelete()&&shared.authToken===token&&shared.accessEpoch===epoch,async id=>{
    await edge('delete',JSON.stringify({id}),token);rows=rows.filter(p=>p.id!==id);selected.delete(id);
   },(i,n)=>{if($('galleryBatchMessage'))$('galleryBatchMessage').textContent='正在刪除 '+(i+1)+' / '+n+' 張…'});
  }finally{batchBusy=false;if(active()){draw();sync()}}
  if(result){
   const msg='刪除成功 '+result.done.length+' 張；失敗 '+result.failed.length+' 張；未處理 '+result.remaining.length+' 張。';
   if($('galleryBatchMessage'))$('galleryBatchMessage').textContent=msg+(result.failed.length?' 失敗的照片仍保留選取，可重試。':'');
   app.navigation.notify(msg);await refresh(true);
  }
 }
 async function downloadOriginal(){
  if(downloading||!shown)return;const p=rows.find(x=>x.id===shown);if(!p)return;
  downloading=true;$('galleryDownload').disabled=true;
  try{
   const r=await fetch(original(p));if(!r.ok)throw Error('下載失敗');
   const blob=await r.blob();if(!blob.size)throw Error('空白圖片');
   const link=document.createElement('a'),local=URL.createObjectURL(blob);
   link.href=local;link.download='TCPD-'+p.id+'.'+types[p.mime];document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(local),60000);
  }catch{if(shown===p.id)$('galleryLightMessage').textContent='下載失敗，請檢查網路後重試。'}
  finally{downloading=false;$('galleryDownload').disabled=false}
 }
 function sync(){$('galleryShare').hidden=!active();$('galleryShare').disabled=!canShare()||batchBusy;$('galleryManage').hidden=!canDelete();$('galleryManage').disabled=batchBusy;$('galleryManage').textContent=managing?'結束選取':'批次刪除';if(!canDelete()&&managing){managing=false;selected.clear();if(active())draw()}if($('galleryLightbox')?.open)$('galleryDelete').hidden=!canDelete();if(!active()&&!uploading&&$('galleryShareDialog')?.open)$('galleryShareDialog').close();if(!active()&&!deleting)closeLight();if(active()&&$('galleryShareDialog')?.open)uploadState();if(active())updateSelection()}
 function bindEvents(){
  const style=node('style');style.id='galleryStyles';style.textContent="\n.gallery-board{position:relative;isolation:isolate;overflow:hidden;padding:20px 14px 26px;border:10px solid #704829;border-radius:5px;box-shadow:inset 0 0 28px #372015ac,0 5px 15px #0007;background:#ae7944;background-image:radial-gradient(ellipse at 14% 0%,#ffe5a678,transparent 45%),radial-gradient(ellipse at 98% 100%,#3f201b66,transparent 60%),url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.62'/%3E%3C/svg%3E\"),linear-gradient(115deg,#b78346,#956234);background-blend-mode:normal,normal,multiply,normal;min-height:380px}\n.gallery-heading{position:relative;width:max-content;max-width:100%;margin:0 auto 22px;padding:9px 24px;color:#3a271a;background:#f3e5bd;box-shadow:1px 4px 6px #3d251e75;transform:rotate(-1deg);font-size:clamp(19px,3vw,32px);text-align:center;font-weight:900;letter-spacing:2px;border-bottom:2px solid #c8ad78}\n.gallery-heading:before,.gallery-heading:after{content:'';position:absolute;top:5px;width:9px;height:9px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#ff9f8b,#9a2119 60%,#50140e);box-shadow:1px 2px 3px #522b1a99}.gallery-heading:before{left:5px}.gallery-heading:after{right:5px}\n.gallery-collage{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:clamp(85px,10vw,158px);padding:12px 10px 22px;align-items:center;position:relative}\n.gallery-collage:before{content:'';pointer-events:none;position:absolute;inset:5% 0;background:repeating-linear-gradient(153deg,transparent 0 209px,#8e251b95 210px,#a52920 212px,transparent 214px 460px),repeating-linear-gradient(22deg,transparent 0 350px,#9e2b21b0 351px,#bd3b2b 353px,transparent 355px 720px);z-index:-1}\n#tcpdGallery .gallery-photo{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;cursor:zoom-in;border:0;border-radius:1px;background:#eee5d3;color:#342b22;padding:6px 6px 13px;box-shadow:2px 4px 9px #35201491;line-height:0}\n#tcpdGallery .gallery-collage .gallery-photo{width:var(--scale);transform:translate(var(--x),var(--y)) rotate(var(--angle));z-index:1;justify-self:center}\n#tcpdGallery .gallery-photo:hover,#tcpdGallery .gallery-photo:focus-visible{z-index:5;filter:brightness(1.08);outline:2px solid #fff2c3}\n.gallery-photo img{display:block;object-fit:contain;pointer-events:none}\n.gallery-collage .gallery-photo img{max-height:clamp(90px,10.5vw,170px);width:auto;max-width:100%;height:auto}\n.gallery-pin{position:absolute;z-index:2;top:-5px;left:calc(50% - 5px);width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 28% 25%,#fff9 0%,transparent 36%),var(--pin);box-shadow:1px 3px 4px #301c13a0;pointer-events:none}\n.gallery-tape{position:absolute;top:-6px;left:6%;width:38%;height:14px;transform:rotate(-12deg);background:#e8d7a5a6;pointer-events:none}\n.gallery-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;padding:10px 6px}\n#tcpdGallery .gallery-grid .gallery-photo{width:100%;height:clamp(124px,14vw,208px);padding:7px;overflow:hidden}\n.gallery-grid .gallery-photo img{width:100%;height:100%;object-fit:contain}\n.gallery-footer{display:flex;align-items:center;justify-content:center;gap:9px;flex-wrap:wrap;padding:16px 0 6px}.gallery-footer button{min-width:38px}.gallery-footer input{width:72px;text-align:center}.gallery-footer label{display:flex;align-items:center;gap:7px}\n.gallery-status{font-size:13px;color:var(--muted);min-height:22px;text-align:center}.gallery-empty{text-align:center;padding:100px 12px;color:#fdf3d8;text-shadow:0 1px 3px #483020;font-weight:700}\n#galleryShareDialog{width:min(620px,calc(100vw - 24px))}#galleryPasteZone{display:grid;place-items:center;min-height:180px;border:2px dashed var(--line);border-radius:8px;text-align:center;padding:12px}#galleryPasteZone img{max-width:100%;max-height:260px;object-fit:contain}.gallery-upload-actions{display:flex;gap:8px;flex-wrap:wrap}\n#galleryLightbox{width:min(1120px,calc(100vw - 20px));max-height:calc(100dvh - 20px);background:#15191e;color:#f5eee3;border-color:#9c8261;overflow:auto}#galleryLightbox .gallery-light-body{display:flex;justify-content:center;align-items:center;padding:8px 12px;min-height:100px}#galleryFullImage{display:block;max-width:100%;max-height:calc(100dvh - 170px);width:auto;height:auto;object-fit:contain}#galleryLightbox .dialog-foot{background:#15191e;align-items:center;flex-wrap:wrap}#galleryLightIndex{margin-right:auto}#galleryLightbox button{color:#f5eee3;background:#303138;border-color:#79746d}#galleryLightbox button.danger{color:#ffb3ae}\n@media(max-width:1000px){.gallery-collage{grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:clamp(85px,13vw,150px)}.gallery-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.gallery-collage .gallery-photo img{max-height:clamp(90px,13vw,160px)}}\n@media(max-width:600px){.gallery-board{padding:15px 7px 20px;border-width:7px}.gallery-heading{margin-bottom:14px;padding:8px 17px;letter-spacing:1px}.gallery-collage{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:clamp(75px,24vw,142px);padding:5px 3px 15px}.gallery-collage .gallery-photo img{max-height:clamp(75px,24vw,140px)}#tcpdGallery .gallery-photo{padding:4px 4px 9px}.gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;padding:3px}#tcpdGallery .gallery-grid .gallery-photo{height:clamp(104px,29vw,165px)}.gallery-footer{gap:5px}.gallery-footer button{min-width:33px;padding:8px}}\n";style.textContent+="\n/* Native-resolution viewing is intentionally scrollable, not constrained by the thumbnail layout. */\n#galleryLightbox[open]{display:flex;flex-direction:column;width:calc(100vw - 24px);max-width:calc(100vw - 24px);height:calc(100vh - 30px);height:calc(100dvh - 30px);max-height:calc(100dvh - 30px);overflow:hidden;box-sizing:border-box}\n#galleryLightbox .dialog-head,#galleryLightbox .dialog-foot,#galleryLightMessage{flex:0 0 auto}\n#galleryLightbox .dialog-head,#galleryLightbox .dialog-foot{padding:9px 12px}\n#galleryLightbox .dialog-foot{position:static;gap:6px}\n#galleryLightbox #galleryLightViewport{display:block;flex:1 1 0;min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-x pan-y;padding:0;background:#0d1014}\n#galleryLightbox[data-gallery-mode=\"actual\"] #galleryFullImage{display:block;max-width:none!important;max-height:none!important;width:auto!important;height:auto!important;object-fit:initial;margin:auto}\n#galleryLightbox[data-gallery-mode=\"fit\"] #galleryLightViewport{display:flex;align-items:center;justify-content:center;overflow:hidden}\n#galleryLightbox[data-gallery-mode=\"fit\"] #galleryFullImage{display:block;max-width:100%!important;max-height:100%!important;width:auto!important;height:auto!important;object-fit:contain}\n#galleryLightbox #galleryLightDimensions{font-size:12px;white-space:nowrap;color:#cfc5b7}\n#galleryLightbox #galleryLightMessage:empty{display:none}\n@media(max-width:600px){#galleryLightbox .dialog-foot{justify-content:center}#galleryLightbox #galleryLightIndex{margin-right:0}#galleryLightbox button{font-size:12px}}\n";style.textContent+="\n/* V7.82: pinned detail pages, with a separate safe cell for every print. */\n.gallery-grid{position:relative;isolation:isolate;gap:8px 12px;padding:8px 12px 20px}\n.gallery-grid:before{content:'';pointer-events:none;position:absolute;inset:5% 0;background:repeating-linear-gradient(153deg,transparent 0 209px,#8e251b95 210px,#a52920 212px,transparent 214px 460px),repeating-linear-gradient(22deg,transparent 0 350px,#9e2b21b0 351px,#bd3b2b 353px,transparent 355px 720px);z-index:-1}\n.gallery-slot{display:grid;place-items:center;min-width:0;height:clamp(150px,14vw,218px);container-type:size}\n#tcpdGallery .gallery-grid .gallery-photo{width:auto;height:auto;max-width:90%;max-height:90%;padding:6px 6px 12px;overflow:visible;transform:translate(calc(var(--x)*.25),calc(var(--y)*.25)) rotate(var(--angle));justify-self:center;align-self:center}\n#tcpdGallery .gallery-grid .gallery-photo img{width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain}\n@supports(width:1cqw){\n#tcpdGallery .gallery-grid .gallery-photo{--safe-w:max(24px,min(calc(100cqw * var(--detail-scale)),calc(100cqw - 15cqh - 14px)));--safe-h:max(32px,min(calc(100cqh * var(--detail-scale)),calc(100cqh - 15cqw - 14px)));max-width:var(--safe-w);max-height:var(--safe-h)}\n#tcpdGallery .gallery-grid .gallery-photo img{max-width:max(12px,calc(var(--safe-w) - 12px));max-height:max(12px,calc(var(--safe-h) - 18px))}\n}\n@media(max-width:1000px){.gallery-slot{height:clamp(135px,19vw,190px)}}\n@media(max-width:600px){.gallery-grid{gap:4px 8px;padding:4px 6px 12px}.gallery-slot{height:clamp(118px,36vw,175px)}#tcpdGallery .gallery-grid .gallery-photo{padding:4px 4px 9px}}\n";style.textContent+="\n/* V7.83 shared corkboard style and batch actions. */\n.gallery-batch-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 12px;padding:10px;border:1px solid var(--line);background:var(--panel)}\n.gallery-batch-bar[hidden]{display:none!important}\n#gallerySelectedCount{font-weight:700;color:var(--gold)}\n#galleryBatchMessage{flex-basis:100%;font-size:13px;color:var(--muted)}\n#tcpdGallery .gallery-photo.gallery-selected{outline:3px solid #60c7df;outline-offset:2px;z-index:4}\n.gallery-select-mark{position:absolute;z-index:3;top:6px;left:6px;background:#1a303b;color:#fff;border:1px solid #b6eaff;border-radius:50%;width:28px;height:28px;display:grid;place-items:center;font-size:20px;font-weight:bold;line-height:1;pointer-events:none}\n#galleryPasteZone .gallery-queue{width:100%;max-height:230px;overflow:auto;display:grid;gap:5px;text-align:left}\n.gallery-queue-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px;border:1px solid var(--line);background:var(--panel2)}\n.gallery-queue-row span{min-width:0;overflow-wrap:anywhere;font-size:13px}\n.gallery-queue-row button{flex:none}\n#galleryLightbox .dialog-foot #galleryDownload{color:#fff0cd}\n";document.head.append(style);
  document.body.insertAdjacentHTML('beforeend','<dialog id="galleryShareDialog" aria-labelledby="galleryShareTitle"><header class="dialog-head"><h2 id="galleryShareTitle">分享圖片</h2></header><div class="dialog-body"><div id="galleryPasteZone" tabindex="0" aria-label="貼上圖片"><span id="galleryPasteHint">點選此區後貼上圖片，或選擇圖片檔案</span><div id="galleryQueue" class="gallery-queue" aria-label="待分享圖片"></div></div><div class="gallery-upload-actions"><button type="button" id="galleryPaste">貼上圖片</button><button type="button" id="galleryChoose">上傳圖片（可多選）</button><input id="galleryUploadFile" type="file" accept="image/png,.png" multiple hidden></div><p class="sub">僅支援 PNG 原圖，不壓縮。照片將公開顯示，請勿上傳私人資料。單張上限 10 MB。</p><p id="galleryShareMessage" class="sub" role="status"></p></div><footer class="dialog-foot"><button type="button" id="gallerySend" class="primary" disabled>分享圖片</button><button type="button" id="galleryCancel">取消</button></footer></dialog><dialog id="galleryLightbox" aria-label="原始照片"><header class="dialog-head"><h2>照片</h2><button type="button" id="galleryLightClose" aria-label="關閉">✕</button></header><div id="galleryLightViewport" class="gallery-light-body" tabindex="0" aria-label="原圖檢視區，可上下左右捲動"><img id="galleryFullImage" alt="完整原圖"></div><p id="galleryLightMessage" role="status" class="gallery-status"></p><footer class="dialog-foot"><span id="galleryLightIndex"></span><span id="galleryLightDimensions"></span><button type="button" id="galleryLightSize" aria-pressed="true">符合視窗</button><button type="button" id="galleryDownload">下載原圖</button><button type="button" id="galleryDelete" class="danger" hidden>刪除照片</button><button type="button" id="galleryLightPrev" aria-label="上一張">‹</button><button type="button" id="galleryLightNext" aria-label="下一張">›</button></footer></dialog>');
  $('galleryManage').onclick=()=>{if(!canDelete()||batchBusy)return;managing=!managing;selected.clear();if($('galleryBatchMessage'))$('galleryBatchMessage').textContent='';draw();sync()};$('galleryDownload').onclick=()=>void downloadOriginal();
  $('galleryShare').onclick=openShare;$('galleryCancel').onclick=()=>{if(!uploading)$('galleryShareDialog').close()};$('galleryShareDialog').addEventListener('cancel',e=>{if(uploading)e.preventDefault()});$('galleryShareDialog').addEventListener('close',clearPicked);
  $('galleryChoose').onclick=()=>$('galleryUploadFile').click();$('galleryUploadFile').onchange=()=>{const input=$('galleryUploadFile'),files=Array.from(input.files||[]);input.value='';if(files.length)void receive(files)};
  app.images.bindImagePaste({button:$('galleryPaste'),zone:$('galleryPasteZone'),scope:$('galleryShareDialog'),receive,report:s=>$('galleryShareMessage').textContent=s,isCurrent:()=>canShare()&&$('galleryShareDialog').open&&!uploading});
  $('gallerySend').onclick=()=>void send();$('galleryLightSize').onclick=()=>setLightMode($('galleryLightbox').dataset.galleryMode!=='actual');$('galleryLightClose').onclick=closeLight;$('galleryLightPrev').onclick=()=>moveLight(-1);$('galleryLightNext').onclick=()=>moveLight(1);$('galleryDelete').onclick=()=>void remove();
  $('galleryLightbox').addEventListener('cancel',e=>{if(deleting)e.preventDefault()});$('galleryLightbox').addEventListener('close',()=>{shown=null;$('galleryFullImage').removeAttribute('src')});$('galleryFullImage').addEventListener('load',()=>{const img=$('galleryFullImage');if(shown&&img.naturalWidth&&img.naturalHeight)$('galleryLightDimensions').textContent=img.naturalWidth+' × '+img.naturalHeight+' px';});$('galleryFullImage').addEventListener('error',()=>{if(shown)$('galleryLightMessage').textContent='原圖載入失敗，請關閉後重試。'});
  $('galleryLightbox').addEventListener('keydown',e=>{if($('galleryLightbox').dataset.galleryMode!=='fit'||e.target.closest('button,input'))return;if(e.key==='ArrowLeft'){e.preventDefault();moveLight(-1)}if(e.key==='ArrowRight'){e.preventDefault();moveLight(1)}});
  let old=size();window.addEventListener('resize',()=>{const n=size();if(n!==old){old=n;if(active())draw()}});window.addEventListener('online',()=>{sync();void refresh(true)});window.addEventListener('offline',sync);setInterval(()=>{if(active()&&!document.hidden&&!uploading&&!deleting&&!batchBusy)void refresh()},30000);
 }
 return Object.freeze({render,sync,bindEvents,editing:()=>uploading||selecting||deleting||batchBusy||downloading||managing||!!$('galleryShareDialog')?.open||!!$('galleryLightbox')?.open});
};
