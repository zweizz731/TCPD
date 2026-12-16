// TCPD V7.80 gallery: public, bounded sharing; admin-only deletion.
const base=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const bucket='tcpd-gallery';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const answer=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const serviceHeaders={apikey:service,Authorization:'Bearer '+service};
const rpc=async(name:string,args:Record<string,unknown>)=>{
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{...serviceHeaders,'Content-Type':'application/json'},body:JSON.stringify(args)});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(e.message||'Database operation failed');}return r.json();
};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const extension=(mime:string)=>({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[mime]);
const paths=(id:string,mime:string)=>[id+'/original.'+extension(mime),id+'/thumb.jpg'];
async function kind(f:File){
 const b=new Uint8Array(await f.slice(0,16).arrayBuffer());
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';
 return '';
}
async function upload(path:string,file:File,mime:string){
 const r=await fetch(base+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{...serviceHeaders,'Content-Type':mime,'Cache-Control':'max-age=31536000','x-upsert':'false'},body:file});
 if(!r.ok)throw Error('Image upload failed');
}
async function removeFiles(list:string[]){
 const r=await fetch(base+'/storage/v1/object/'+bucket,{method:'DELETE',headers:{...serviceHeaders,'Content-Type':'application/json'},body:JSON.stringify({prefixes:list})});
 if(!r.ok)throw Error('Image removal failed');
}
async function isAdmin(req:Request){
 const authorization=req.headers.get('Authorization'), apikey=req.headers.get('apikey');
 if(!authorization?.startsWith('Bearer ')||!apikey)return false;
 // Existing server-side permission endpoint checks the admin allowlist, including revoked access.
 const r=await fetch(base+'/rest/v1/rpc/tcpd_permissions',{method:'POST',headers:{Authorization:authorization,apikey,'Content-Type':'application/json'},body:'{}'});
 return r.ok;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return answer(405,{error:'Method not allowed'});
 if(!req.headers.get('apikey'))return answer(401,{error:'Missing API key'});
 const op=new URL(req.url).searchParams.get('op');
 if(op==='delete'){
  try{
   if(!await isAdmin(req))return answer(403,{error:'需要管理員權限'});
   const {id}=await req.json();
   if(typeof id!=='string'||!uuid.test(id))return answer(400,{error:'照片識別碼無效'});
   const row=await rpc('tcpd_gallery_get',{p_id:id});
   if(!row)return answer(404,{error:'找不到照片'});
   await removeFiles(paths(id,row.mime));
   await rpc('tcpd_gallery_remove',{p_id:id});
   return answer(200,{ok:true});
  }catch{return answer(500,{error:'刪除失敗，請重新整理後再試'});}
 }
 if(op!=='share')return answer(400,{error:'Unknown operation'});
 let id:string|null=null, mime='';
 try{
  const declared=Number(req.headers.get('content-length')||0);
  if(declared>10500000)return answer(413,{error:'單張原圖上限 10 MB'});
  const data=await req.formData(),original=data.get('original'),thumb=data.get('thumbnail');
  const width=Number(data.get('width')),height=Number(data.get('height'));
  if(!(original instanceof File)||!(thumb instanceof File)||original.size<1||original.size>10000000||thumb.size<1||thumb.size>200000||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>12000||height>12000||width*height>40000000)return answer(400,{error:'圖片大小或解析度超出限制'});
  mime=await kind(original);
  if(!extension(mime)||original.type!==mime||await kind(thumb)!=='image/jpeg')return answer(400,{error:'僅支援 PNG、JPG、WebP 圖片'});
  id=await rpc('tcpd_gallery_reserve',{p_mime:mime,p_bytes:original.size,p_thumb_bytes:thumb.size,p_width:width,p_height:height});
  if(typeof id!=='string'||!uuid.test(id))throw Error('Invalid reservation');
  const [originalPath,thumbPath]=paths(id,mime);
  await upload(originalPath,original,mime);
  await upload(thumbPath,thumb,'image/jpeg');
  if(!await rpc('tcpd_gallery_finish',{p_id:id}))throw Error('Publishing failed');
  return answer(200,{ok:true,id});
 }catch(e){
  if(id&&uuid.test(id)){
   try{await removeFiles(paths(id,mime));await rpc('tcpd_gallery_remove',{p_id:id});}catch{/* keep reservation so storage quota cannot be bypassed */}
  }
  const message=e instanceof Error?e.message:'';
  if(message.includes('GALLERY_CAPACITY'))return answer(409,{error:'照片牆容量已達保護上限（900 MB 或 2,500 張）'});
  if(message.includes('GALLERY_DAILY_LIMIT'))return answer(429,{error:'最近 24 小時分享已達 60 張，請稍後再試'});
  return answer(500,{error:'分享失敗，請重新整理後再試'});
 }
});