import {randomBytes,createHash,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {playlistView} from './playlist.mjs';
import {limits} from './usage.mjs';
import sharp from 'sharp';
import {attachAddress} from './activity.mjs';

const original=JSON.parse(readFileSync('archive.json','utf8'));
// The KDocs archive stays unchanged. Each new class starts its own empty thread.
const sections={...original};
for(const year of [2027,2028]){
 for(let n=1;n<=13;n++)sections['c'+year+String(n).padStart(2,'0')]=[];
}
const key=()=>randomBytes(6).readUIntBE(0,6)+1;
const sha=s=>createHash('sha256').update(s).digest('hex');
const locationOnly='photos';
const isRandomPath=path=>path==='random'||path.startsWith('random/');

class RequestError extends Error{
 constructor(status,reason){super(reason);this.status=status}
}
function requireValue(ok,reason='请检查填写的内容。',status=400){
 if(!ok)throw new RequestError(status,reason);
}
function text(raw,limit,required=false){
 requireValue(typeof raw==='string'&&raw.length<=limit&&(!required||raw.trim()));
 requireValue(!/(?:^|\D)1[3-9]\d{9}(?:\D|$)|\S+@\S+\.\w+/.test(raw),'请先去掉电话和邮箱。');
 return raw.trim();
}
function identity(req,res,secret){
 let id=req.headers.cookie?.match(/(?:^|;\s*)__Host-m99=([0-9a-f]{64})(?:;|$)/)?.[1];
 if(!id){
  id=randomBytes(32).toString('hex');
  res.setHeader('Set-Cookie','__Host-m99='+id+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000');
 }
 const ip=req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'local';
 const bucket=createHmac('sha256',secret).update(new Date().toISOString().slice(0,10)+'/'+ip.split(',')[0].trim()).digest('hex').slice(0,24);
 return {owner:sha(id),bucket};
}
function present(notes,board,owner){
 const visible=notes.filter(n=>n.board===board&&(board!==locationOnly||owner===n.owner))
  .map(n=>board==='wall'?{...n,photos:n.photos.filter(p=>!p.hidden||owner===n.owner)}:n)
  .filter(n=>board!=='wall'||n.photos.length);
 const card=n=>({id:n.id,parent:n.parent,content:n.content,...(n.github?{github:n.github}:{}),...(n.signature?{signature:n.signature}:{}),stamp:n.stamp,mine:n.owner===owner,photos:n.photos.map(({id,location,hidden})=>({id,location,...(hidden?{hidden:true}:{})})),replies:[]});
 const roots=visible.filter(n=>!n.parent).map(card);
 const page=board===locationOnly||board==='wall'?roots.reverse():structuredClone(original[board]||[]).concat(roots);
 const byId=new Map(page.map(n=>[n.id,n]));
 for(const n of visible)if(n.parent)byId.get(n.parent)?.replies.push(card(n));
 return page;
}
// “随机选一条”只出现在回忆话题目录和话题页。
// 不传 scope 时在全部话题（含食堂专题）里随机；传入 scope 时只在该话题里随机。
// 回复、班级专区、照片墙和私密建模投稿都不参与；返回的字段只供弹窗显示。
// 阅读版在 app.js 的 readArchive('random') 里使用同一规则，修改时请两边一起看。
export function pickRandomMemory(archive,notes,scope='',random=Math.random){
 const isTopic=board=>typeof board==='string'&&(board==='food'||board.startsWith('t'));
 const inScope=board=>isTopic(board)&&(!scope||board===scope);
 const readable=item=>typeof item.content==='string'&&item.content.trim();
 const card=(board,item)=>({
  board,
  id:item.id,
  content:item.content,
  ...(item.github?{github:item.github}:{}),
  ...(item.signature?{signature:item.signature}:{}),
  stamp:item.stamp,
  photos:(item.photos||[]).map(({id,location})=>({id,location}))
 });
 const pool=[];
 for(const [board,items] of Object.entries(archive)){
  if(!inScope(board))continue;
  for(const item of items)if(readable(item))pool.push(card(board,item));
 }
 for(const item of notes){
  if(!item.parent&&inScope(item.board)&&readable(item))pool.push(card(item.board,item));
 }
 if(!pool.length)return null;
 return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
}
async function prepare(item,privateMode){
 const location=text(item?.location??'',120,privateMode);
 requireValue(typeof item?.data==='string'&&item.data.startsWith('data:image/jpeg;base64,'),'请选择有效的照片。');
 try{
  const data=Buffer.from(item.data.slice(23),'base64');
  if(data[0]!==255||data[1]!==216)throw Error();
  const size=privateMode?3200:2000;
  const bytes=await sharp(data,{limitInputPixels:11500000,failOn:'error'})
   .rotate().resize(size,size,{fit:'inside',withoutEnlargement:true}).jpeg({quality:89}).toBuffer();
  return {id:key(),location,size:bytes.length,bytes};
 }catch{throw new RequestError(400,'无法读取照片，请换一张图片。')}
}
function validate(input){
 const board=input?.board,priv=board===locationOnly;
 requireValue(typeof board==='string'&&(Object.hasOwn(sections,board)||priv||board==='wall'));
 const files=input.photos??[],parent=input.parent??null;
 requireValue(Array.isArray(files)&&files.length<=(priv?6:3));
 requireValue(!priv||(input.permission===true&&files.length>0),'请授权照片仅供建模使用。');
 if(board==='wall'){
  requireValue(parent===null&&files.length>0,'请至少选择一张照片。');
  requireValue(input.publicWall===true,'请确认照片可以公开展示。');
 }
 requireValue(parent===null||(!priv&&Number.isSafeInteger(parent)&&parent!==0));
 const content=text(input.content??'',2000,!files.length);
 const signature=priv?'':text(input.signature??'',20);
 requireValue(!/[<>\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(signature),'署名请使用单行文字，不含特殊控制字符。');
 return {board,parent,content,files,priv,signature};
}
function approve(data,n,bucket){
 const now=Date.now();
 for(const k of Object.keys(data.rates))if(now-data.rates[k].start>600000)delete data.rates[k];
 const rate=data.rates[bucket]??={start:now,n:0};
 requireValue(++rate.n<=24,'提交较多，请过几分钟再试。',429);
 if(n.parent){
  const rows=n.parent<0?sections[n.board]:data.notes;
  requireValue(rows.some(r=>r.id===n.parent&&!r.parent&&(n.parent<0||n.board===r.board)),'原留言已撤回。',409);
 }
 const recent=data.notes.filter(r=>now-Date.parse(r.stamp)<60000&&r.owner===n.owner);
 requireValue(recent.length<8,'一分钟内发布较多，请稍后再试。',429);
 const used=data.notes.concat(n).reduce((sum,r)=>sum+r.photos.reduce((a,p)=>a+p.size,0),0);
 requireValue(used<limits.pictures&&data.notes.length<limits.records&&Buffer.byteLength(JSON.stringify(data.notes))<limits.metadata,'存储空间已满，请联系维护者。',507);
}
async function create(db,input,{owner,bucket},address,studioKey,visitors){
 const {board,parent,content,files,priv,signature}=validate(input);
 const note={id:key(),owner,board,parent,content,...(signature?{signature}:{}),stamp:new Date().toISOString(),photos:[]};
 if(!priv&&input.githubToken){
  requireValue(visitors,'当前未启用 GitHub 登录。',401);
  try{note.github=visitors.author(owner,input.githubToken);note.signature=note.github.name}
  catch{throw new RequestError(401,'GitHub 登录已过期，请重新登录或选择其他署名方式。')}
 }
 if(input.auditNotice===true||input.auditNotice==='submission')attachAddress(note,address,studioKey);
 const pictures=[];
 let data=await db.read();
 approve(structuredClone(data),note,bucket);
 for(const file of files){
  const {bytes,...meta}=await prepare(file,priv);
  pictures.push({id:meta.id,bytes});
  note.photos.push(meta);
 }
 const uploaded=[];
 let uncertain=false;
 try{
  for(let attempt=0;attempt<4;attempt++){
   if(attempt)data=await db.read();
   approve(data,note,bucket);
   if(attempt===0)for(const [index,{id,bytes}] of pictures.entries()){
    const result=await db.upload(id,bytes);
    uploaded.push(id);
    if(result?.storedBytes)note.photos[index].storedBytes=result.storedBytes;
   }
   data.notes.push(note);
   uncertain=true;
   if(await db.commit(data))return {id:note.id};
   uncertain=false;
  }
  throw new RequestError(409,'这次提交未保存，输入内容仍在。请稍后重新提交。');
 }catch(error){
  // An interrupted response may have committed; never remove its photos blindly.
  if(!uncertain&&uploaded.length)await db.discard(uploaded);
  throw error;
 }
}
async function remove(db,id,owner){
 for(let attempt=0;attempt<4;attempt++){
  const data=await db.read();
  const target=data.notes.find(n=>n.id===id&&n.owner===owner);
  requireValue(target,'找不到可撤回的内容。',404);
  const dropped=data.notes.filter(n=>n.id===id||n.parent===id);
  data.notes=data.notes.filter(n=>n.id!==id&&n.parent!==id);
  if(await db.commit(data)){
   const ids=dropped.flatMap(n=>n.photos.map(p=>p.id));
   if(ids.length)await db.discard(ids);
   return {ok:true};
  }
 }
 throw new RequestError(409,'这次撤回未完成，请稍后重试。');
}
export function handle(db,secret,studioKey,visitors){
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  const send=(data,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data))};
  try{
   requireValue(secret,'投稿服务未连接。',503);
   const path=new URL(req.url,'https://localhost').searchParams.get('path')||'';
   const {method,headers}=req;
   if(method!=='GET'){
    requireValue(headers.origin==='https://'+headers.host,'请从本站提交。',403);
    requireValue(!headers['sec-fetch-site']||headers['sec-fetch-site']==='same-origin','请从本站提交。',403);
   }
   const user=identity(req,res,secret);
   if(method==='POST'&&path==='visitorLogin'&&visitors){
    try{return send(await visitors.login(req.siteOrigin,user.owner,req.body))}
    catch(e){return send({error:e.visitorError?e.message:'暂时无法连接 GitHub，请稍后再试。'},400)}
   }
   if(method==='POST'&&path==='notes'){
    requireValue(headers['content-type']?.split(';')[0]==='application/json');
    requireValue(Number(headers['content-length']||0)<4200000,'请分批提交照片。',413);
    return send(await create(db,req.body,user,headers['x-vercel-forwarded-for'],studioKey,visitors),201);
   }
   if(method==='DELETE'&&/^notes\/[1-9]\d{0,14}$/.test(path))return send(await remove(db,Number(path.slice(6)),user.owner));
   requireValue(method==='GET','请求无效。',405);
   if(path==='playlist')return send(playlistView(db.readPlaylist?await db.readPlaylist():{}).tracks);
   if(path==='design'){
    const design=db.readDesign?(await db.readDesign()).design:{elements:{},theme:{}};
    return send(design);
   }
   let notes;
   try{({notes}=await db.read())}
   catch(error){
    // Public archival sections remain readable. Never treat unavailable photos as empty.
    if(path!=='counts'&&!isRandomPath(path)&&!(path.startsWith('board/')&&Object.hasOwn(sections,path.slice(6))))throw error;
    console.error('Archive fallback',error?.code||'cloud');
    res.setHeader('X-Project99-Archive','1');
    notes=[];
   }
   if(isRandomPath(path)){
    const scope=path.startsWith('random/')?path.slice(7):'';
    const memory=pickRandomMemory(original,notes,scope);
    requireValue(memory,'暂时没有可随机阅读的内容。',404);
    return send(memory);
   }
   if(path==='counts'){
    const counts=Object.fromEntries(Object.entries(sections).map(([b,items])=>[b,items.length]));
    for(const n of notes)if(!n.parent&&Object.hasOwn(counts,n.board))counts[n.board]++;
    return send(counts);
   }
   if(path.startsWith('board/')){
    const b=path.slice(6);
    requireValue(b===locationOnly||b==='wall'||Object.hasOwn(sections,b));
    return send(present(notes,b,user.owner));
   }
   if(/^photo\/[1-9]\d{0,14}$/.test(path)){
    const id=Number(path.slice(6));
    const visible=notes.some(n=>(n.board!==locationOnly||n.owner===user.owner)&&n.photos.some(p=>p.id===id&&(!p.hidden||n.owner===user.owner)));
    if(visible){
     const thumb=new URL(req.url,'https://localhost').searchParams.has('thumb');
     const bytes=await db.photo(id,thumb);
     if(bytes){res.setHeader('Content-Type','image/jpeg');return res.end(bytes)}
    }
   }
   return send({error:'找不到这条记录。'},404);
  }catch(e){
   if(e instanceof RequestError)return send({error:e.message},e.status);
   console.error('Memory service operation failed',e?.name,e?.code||'');
   return send({error:'云端暂时无法读写，请稍后再试。'},503);
  }
 };
}
