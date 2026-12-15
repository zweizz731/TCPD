/* TCPD-V7.76 */
'use strict';

// Interview records live in this tab only, not in the personnel database or local storage.
const createInterview = app => {
  const {shared} = app;
  const {$} = app.core;
  const fields = ['name','date','bbcall','phone','language','hours','reason','score','notes'];
  const limits = {name:100,date:100,bbcall:100,phone:100,language:100,hours:300,reason:4000,notes:4000};
  const aliases = {
    name:['應徵者姓名','应征者姓名','應徵姓名','姓名'],
    date:['面試日期','面试日期'],
    bbcall:['BB CALL','BBCALL','BB Call號碼','BB CALL号码'],
    phone:['電話號碼','电话号码','電話','电话'],
    language:['母語','母语'],
    hours:['上班時間','上班时间'],
    reason:['申請原因','申请原因'],
    score:['綜合','综合','綜合評分','综合评分'],
    notes:['備註 / 面試官評語','备注 / 面试官评语','備註／面試官評語','面試官評語','面试官评语','備註','备注']
  };
  const normalizeLabel = s => s.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
  const aliasMap = new Map(Object.entries(aliases).flatMap(([key,values])=>values.map(v=>[normalizeLabel(v),key])));
  // Permit OCR-inserted spaces within labels, full-width punctuation, and multiple fields on one line.
  const literal = s => [...normalizeLabel(s)].map(ch=>ch.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('\\s*');
  const labels = [...aliasMap.keys()].sort((a,b)=>b.length-a.length).map(literal).join('|');
  const labelRE = new RegExp('(^|[\\n\\t ]|(?<=[：:]))('+labels+')\\s*[:：]\\s*','gim');
  function parseText(text) {
    const raw = String(text ?? '').replace(/\r\n?/g,'\n').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'');
    const clean = raw.replace(/^[ \t]*[【\[\(]?\s*(?:警察面試評分表|警察面试评分表|評分|评分)\s*[】\]\)]?[ \t]*$/gm,'');
    const matches = [...clean.matchAll(labelRE)], out = {};
    for (let i=0;i<matches.length;i++) {
      const m=matches[i], key=aliasMap.get(normalizeLabel(m[2]));
      let value=clean.slice(m.index+m[0].length,matches[i+1]?.index??clean.length).trim();
      value=value.replace(/^[ \t]*[【\[]\s*(?:評分|评分)\s*[】\]][ \t]*$/gm,'').trim();
      if (key==='score') {
        const score=value.match(/^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*10)?\s*$/);
        if(score&&Number(score[1])>=0&&Number(score[1])<=10)out.score=score[1];
      } else if (key&&value) {
        const v=value.slice(0,limits[key]);
        if (!out[key]) out[key]=v;
      }
    }
    return out;
  }
  function formatRecord(r) {
    return ['【警察面試評分表】','應徵者姓名 ：'+r.name,'面試日期：'+r.date,'BB CALL：'+r.bbcall,'電話號碼：'+r.phone,'母語：'+r.language,'上班時間：'+r.hours,'申請原因：'+r.reason,'','【評分】','綜合：'+r.score+'/10','備註 / 面試官評語：'+r.notes].join('\n');
  }
  // The OCR library runs inside a sandboxed, opaque-origin frame, without access to TCPD credentials.
  // Tesseract.js downloads pinned code and language models; the image is recognized inside the browser.
  function frameMain() {
    'use strict';
    const send=(type,extra={})=>parent.postMessage({interviewOCR:true,type,...extra},'*');
    let running=false;
    const script=document.createElement('script');
    script.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.0/dist/tesseract.min.js';
    script.referrerPolicy='no-referrer';
    script.onload=()=>send('ready');
    script.onerror=()=>send('error');
    document.head.append(script);
    addEventListener('message',async e=>{
      if(e.source!==parent||e.data?.type!=='recognize'||running)return;
      running=true;
      let worker;
      try {
        worker=await Tesseract.createWorker(['chi_tra','eng'],1,{
          workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.0/dist/worker.min.js',
          corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
          cacheMethod:'none',
          logger:m=>send('progress',{status:String(m.status||''),progress:Number(m.progress)||0}),
          errorHandler:()=>send('error')
        });
        const result=await worker.recognize(e.data.image);
        send('result',{text:String(result.data.text||'')});
      } catch {send('error');}
      finally {try{await worker?.terminate()}catch{}}
    });
  }
  function frameHTML() {
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\' blob: https://cdn.jsdelivr.net; worker-src blob:; connect-src https://cdn.jsdelivr.net; img-src blob: data:; style-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"></head><body><script>('+frameMain.toString()+')();<\/script></body></html>';
  }
  let records=[], epoch, job=null, imageURL=null, autoDate='';
  const authorized=()=>!!shared.isAdmin&&app.permissions.can('personnel');
  const dialog=()=>$('interviewDialog');
  const form=()=>$('interviewForm');
  const input=k=>form().elements.namedItem(k);
  const current=()=>dialog().open&&authorized()&&epoch===shared.accessEpoch;
  function status(text,error=false) {
    const el=$('interviewOCRStatus');el.textContent=text;el.classList.toggle('interview-status-error',error);
  }
  function busy(value) {
    $('interviewCancelOCR').hidden=!value;
    $('interviewPaste').disabled=value;
    $('interviewUpload').disabled=value;
    $('interviewSubmit').disabled=value;
  }
  function stopOCR() {
    const old=job;job=null;
    if(old){clearTimeout(old.timer);old.frame.remove();}
    busy(false);
  }
  function clearImage() {
    if(imageURL)URL.revokeObjectURL(imageURL);
    imageURL=null;
    const preview=$('interviewPreview');preview.removeAttribute('src');preview.hidden=true;
    $('interviewPasteHint').hidden=false;
    $('interviewRaw').value='';$('interviewRawPanel').hidden=true;$('interviewRawPanel').open=false;
    $('interviewFile').value='';
  }
  // Use the same Taiwan calendar as the personnel module, including around midnight.
  function fillToday(force=false) {
    const date=input('date');
    if(force||!date.value.trim()||date.value===autoDate) {
      autoDate=app.personnel.todayDate().replace(/-/g,'/');
      date.value=autoDate;
    }
  }
  function resetDraft() {
    stopOCR();clearImage();form().reset();fillToday(true);
    $('interviewFormStatus').textContent='';
    status('支援繁體中文及英文。辨識後請核對內容；也可以直接手動填寫。');
  }
  function clearAll() {
    if(dialog().open)dialog().close();
    resetDraft();records=[];renderRecords();
  }
  function sync() {
    const allowed=authorized();
    if(epoch!==shared.accessEpoch||!allowed){
      if(epoch!==undefined||records.length||dialog().open)clearAll();
      epoch=shared.accessEpoch;
    }
    $('interviewOpen').hidden=!(allowed&&shared.active==='officers'&&!$('mainAction').hidden);
  }
  function open() {
    sync();
    if(!authorized()||shared.active!=='officers'||$('interviewOpen').hidden)return;
    if(!dialog().open){fillToday();dialog().showModal();}
    renderRecords();
  }
  async function receive(source) {
    if(!current()||job)return;
    const startingEpoch=shared.accessEpoch;
    try {
      const file=await source;
      if(!current()||startingEpoch!==shared.accessEpoch||job)return;
      if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('請使用 PNG、JPG 或 WebP 圖片。');
      if(!file.size||file.size>15*1024*1024)throw Error('圖片大小須在 15 MB 以內。');
      clearImage();
      imageURL=URL.createObjectURL(file);
      $('interviewPreview').src=imageURL;$('interviewPreview').hidden=false;$('interviewPasteHint').hidden=true;
      const frame=document.createElement('iframe');
      frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('title','獨立圖片文字辨識');
      frame.referrerPolicy='no-referrer';frame.srcdoc=frameHTML();
      const snapshot=Object.fromEntries(fields.map(k=>[k,input(k).value]));
      job={frame,file,snapshot,sent:false,timer:setTimeout(()=>{
        if(job?.frame!==frame)return;stopOCR();status('辨識逾時，請重試或手動填寫。',true);
      },180000)};
      busy(true);status('正在載入文字辨識引擎及語言模型…');
      dialog().append(frame);
    } catch(e) {if(current())status(e.message||'無法讀取圖片，請手動填寫。',true);}
  }
  function handleMessage(e) {
    if(!job||e.source!==job.frame.contentWindow||!e.data?.interviewOCR)return;
    if(!current()){stopOCR();return;}
    const msg=e.data;
    if(msg.type==='ready'&&!job.sent){
      job.sent=true;job.frame.contentWindow.postMessage({type:'recognize',image:job.file},'*');
    } else if(msg.type==='progress'){
      const p=Math.max(0,Math.min(100,Math.round((Number(msg.progress)||0)*100)));
      status(msg.status==='recognizing text'?'正在辨識文字… '+p+'%':'正在準備辨識… '+p+'%');
    } else if(msg.type==='result'){
      const snapshot=job.snapshot, raw=String(msg.text??'').slice(0,50000);
      stopOCR();
      $('interviewRaw').value=raw;$('interviewRawPanel').hidden=!raw.trim();
      const parsed=parseText(raw);
      let filled=0;
      for(const k of fields){
        if(parsed[k]!==undefined && !snapshot[k].trim() && !input(k).value.trim()){
          input(k).value=parsed[k];filled++;
        }
      }
      status(filled?'辨識完成，已填入 '+filled+' 個空白欄位。請核對後送出。':'沒有可自動填入的空白欄位；請展開原始辨識文字或手動填寫。',!filled);
    } else if(msg.type==='error'){
      stopOCR();status('無法完成圖片辨識，請確認網路及圖片清晰度，或直接手動填寫。',true);
    }
  }
  async function copyText(text) {
    try {await navigator.clipboard.writeText(text);return true;}catch{}
    const el=document.createElement('textarea');
    el.value=text;el.style.position='absolute';el.style.opacity='0';dialog().append(el);el.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}el.remove();return ok;
  }
  function renderRecords() {
    const list=$('interviewList');list.replaceChildren();$('interviewCount').textContent=records.length+' 筆';
    if(!records.length){
      const p=document.createElement('p');p.className='sub';p.textContent='尚未送出面試表。';list.append(p);return;
    }
    records.forEach((record,i)=>{
      const article=document.createElement('article');article.className='interview-result';
      const head=document.createElement('div');head.className='interview-result-head';
      const title=document.createElement('strong');title.textContent=record.name||'未填姓名';
      const button=document.createElement('button');button.type='button';button.className='small';button.textContent='複製內容';
      button.addEventListener('click',async()=>{
        if(!current())return;
        const ok=await copyText(formatRecord(record));
        if(current()){$('interviewFormStatus').textContent=ok?'已複製原格式。':'無法自動複製，請選取下方內容手動複製。';button.textContent=ok?'已複製':'複製內容';}
      });
      const pre=document.createElement('pre');pre.textContent=formatRecord(record);
      head.append(title,button);article.append(head,pre);list.append(article);
    });
  }
  function submit(e) {
    e.preventDefault();
    if(!current()||job)return;
    const record=Object.fromEntries(fields.map(k=>[k,input(k).value.trim()]));
    if(!fields.some(k=>k!=='date'&&record[k])&&(!record.date||record.date===autoDate)){$('interviewFormStatus').textContent='請至少填寫一個面試欄位。';return;}
    if(record.score!==''&&(!Number.isFinite(Number(record.score))||Number(record.score)<0||Number(record.score)>10)){
      $('interviewFormStatus').textContent='綜合評分須介於 0 至 10 分。';return;
    }
    records.unshift(record);resetDraft();renderRecords();$('interviewList').scrollTop=0;
    $('interviewFormStatus').textContent='已送出，面試表顯示於下方。';
  }
  function bindEvents() {
    $('interviewOpen').addEventListener('click',open);
    $('interviewClose').addEventListener('click',()=>dialog().close());
    dialog().addEventListener('close',()=>{stopOCR();clearImage();status('可繼續手動輸入，或重新上傳圖片辨識。');});
    $('interviewReset').addEventListener('click',()=>{if(current())resetDraft();});
    $('interviewCancelOCR').addEventListener('click',()=>{stopOCR();status('已停止辨識，可手動填寫。');});
    $('interviewUpload').addEventListener('click',()=>{if(current()&&!job)$('interviewFile').click();});
    $('interviewFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)void receive(file);});
    app.images.bindImagePaste({button:$('interviewPaste'),zone:$('interviewPasteZone'),scope:dialog(),receive,report:m=>status(m,true),isCurrent:current});
    form().addEventListener('submit',submit);
    window.addEventListener('message',handleMessage);
    sync();
  }
  return Object.freeze({bindEvents,sync,parseText,formatRecord});
};
