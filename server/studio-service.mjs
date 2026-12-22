import { createHash,randomBytes } from 'node:crypto';
import {storage,readVersionedJson,commitVersionedJson} from './storage.mjs';
import {githubFlow,studioHost as host} from './github.mjs';
import {wallPage,moderate} from './wall.mjs';
import {regionFor} from './region.mjs';
import {usage,parsePlan} from './usage.mjs';
import sharp from 'sharp';
import {activityPage,readAddress} from './activity.mjs';
import {lookupSong,playlistView,changePlaylist} from './playlist.mjs';
import {validDesign} from './design.mjs';
import {passwordGate,passwordCookie} from './studio-password.mjs';

const sessionsPath='memory99/v1/studio/session-list.json';
const cookieName='__Host-m99github';
const lifetime=8*3600;
const hash=value=>createHash('sha256').update(value).digest('hex');
const stages=['new','accepted','modeled','skipped'];
const sessions={
 async read(){
  const obj=await readVersionedJson(sessionsPath);
  return obj?{list:obj.data,etag:obj.etag}:{list:[]};
 },
 async commit({list,etag}){
  return commitVersionedJson(sessionsPath,list,etag);
 }
};
class StudioError extends Error{
 constructor(code,message){super(message);this.code=code}
}
function check(condition,code=400,message='请检查填写的内容。'){
 if(!condition)throw new StudioError(code,message);
}
async function update(store,change){
 for(let n=0;n<4;n++){
  const data=await store.read();
  const result=change(data);
  if(await store.commit(data))return result;
 }
 throw new StudioError(409,'数据正在变化，请刷新后重试。');
}
const pictures=data=>data.notes.filter(n=>n.board==='photos').flatMap(n=>n.photos.map(p=>({photo:p,stamp:n.stamp,batch:n.id})));
function brief({photo:p,stamp,batch}){
 const r=p.review||{};
 return {id:p.id,stamp,batch,location:p.location,size:p.size,place:r.place||'',memo:r.memo||'',stage:r.stage||'new',version:r.version||0,changed:r.changed||null};
}
function byId(data,id){
 const found=pictures(data).find(item=>item.photo.id===id);
 check(found,404,'这张照片已撤回或不存在。');
 return found;
}
// Return only availability. Never cache or return the underlying data.
function monitor(db,auth,now){
 let pending,recent;
 return async function health(){
  if(recent&&now()-recent.time<15000)return recent.ok;
  if(!pending)pending=Promise.all([db.read(),auth.read()]).then(([book,sessions])=>
   Array.isArray(book.notes)&&Array.isArray(sessions.list)
  ).catch(()=>false).then(ok=>{
   recent={ok,time:now()};
   pending=null;
   return ok;
  });
  return pending;
 };
}
export function makeStudio({visitors,db=storage,auth=sessions,key=process.env.MEMORY99_STUDIO_KEY,githubOptions,verifier,now=Date.now}={}){
 const health=monitor(db,auth,now);
 const secret=(key||'').trim();
 const passwords=verifier===undefined?null:passwordGate(secret,verifier);
 const oauth=githubFlow(Buffer.from(secret,'hex'),githubOptions);
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('X-Content-Type-Options','nosniff');
  const send=(value,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value))};
  const setCookie=(id,age)=>res.setHeader('Set-Cookie',(passwords?passwordCookie:cookieName)+'='+id+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict');
  try{
   check(/^[0-9a-f]{64}$/i.test(secret),503,'后台暂时不可用。');
   const {headers,method,body}=req;
   const params=new URL(req.url,'https://'+host).searchParams;
   const op=params.get('op')||'list';
   const time=Math.floor(now()/1000);
   check(headers.host===host,403,'请从回忆录正式站登录。');
   if(method!=='GET'){
    check(method==='POST'&&headers.origin==='https://'+host&&(!headers['sec-fetch-site']||headers['sec-fetch-site']==='same-origin'),403,'请求来源无效。');
    check(headers['content-type']?.split(';')[0]==='application/json'&&Number(headers['content-length']||0)<(op==='design'?505000:16384));
   }
   if(op==='health'&&method==='GET'&&passwords){
    const ok=/^[a-f\d]{96}$/i.test(verifier)&&await health();
    return send({ok},ok?200:503);
   }
   let snapshot;
   if(passwords){
    if(op==='login'&&method==='POST')return await passwords.login(req,res,send,time,setCookie);
    const token=passwords.verify(headers.cookie,time);
    if(op==='logout'&&method==='POST'){
     setCookie('',0);
     if(token)await update(auth,state=>{
      state.list=state.list.filter(s=>s.expires>time&&s.revoked!==token.revoked);
      state.list.push(token);
     });
     return send({ok:true});
    }
    check(token,401,'请输入管理密码。');
    // A signed cookie may open the shell. No data leaves until revocation is checked.
    if(op==='shell'&&method==='GET')return send({ok:true});
    const reading=(method==='GET'&&['list','usage','photo','activityPhoto'].includes(op))||
     (method==='POST'&&['activity','address','wall'].includes(op));
    const [sessions,data]=await Promise.all([auth.read(),reading?db.read():null]);
    check(!sessions.list.some(s=>s.revoked===token.revoked),401,'登录已失效，请重新登录。');
    snapshot=data;
   }else{
   if(await oauth(req,res,send,async state=>{
    const token=randomBytes(32).toString('hex');
    await update(auth,record=>{
     record.list=record.list.filter(s=>s.expires>time);
     check(!record.list.some(s=>s.ticket===hash(state)),401,'授权请求已使用。');
     record.list.push({ticket:hash(state),session:hash(token),expires:time+lifetime});
    });
    return cookieName+'='+token+'; Path=/; Max-Age='+lifetime+'; Secure; HttpOnly; SameSite=Strict';
   }))return;
   const raw=headers.cookie?.match(/(?:^|;\s*)__Host-m99github=([a-f0-9]{64})(?:;|$)/)?.[1];
   const idHash=raw&&hash(raw);
   if(op==='logout'&&method==='POST'){
    if(raw)await update(auth,state=>{
     state.list=state.list.filter(s=>s.expires>time);
     for(const item of state.list)if(item.session===idHash)item.session=null;
    });
    setCookie('',0);return send({ok:true});
   }
   check(raw&&(await auth.read()).list.some(s=>s.expires>time&&s.session===idHash),401,'请先登录投稿后台。');
   }
   if(op==='visitorSetup'&&visitors){
    try{return send(await visitors.configure(req.siteOrigin,headers.cookie,method==='POST'?body:null))}
    catch(e){return send({error:e.visitorError?e.message:'无法连接 GitHub，请稍后再试。'},400)}
   }
   if(op==='trackInfo'&&method==='POST'){
    const song=await lookupSong(body?.link).catch(()=>null);
    check(song,400,'请粘贴网易云音乐的单曲链接或歌曲 ID。短链接打不开时请改用完整链接。');
    return send(song);
   }
   if(op==='playlist'){
    check(db.readPlaylist&&db.savePlaylist,503,'歌单存储未连接。');
    const stored=await db.readPlaylist(),current=playlistView(stored);
    const {etag}=stored;
    if(method==='GET')return send(current);
    check(body?.version===current.version,409,'歌单已变动，请刷新歌单再试。');
    const next=changePlaylist(current,body,check);
    check(await db.savePlaylist({...next,etag}),409,'歌单已变动，请刷新歌单再试。');
    return send(next);
   }
   if(op==='design'){
    check(db.readDesign&&db.saveDesign,503,'此环境没有连接网站编辑存储。');
    const {version,design,etag}=await db.readDesign();
    if(method==='GET')return send({version,design});
    check(validDesign(body?.design),400,'请检查文字长度、HTTPS 链接、图片大小和样式设置。');
    check(body.version===version,409,'网站已在其他窗口发布过，请重新载入后核对。');
    const next={version:version+1,design:body.design};
    check(await db.saveDesign({...next,etag}),409,'版本冲突，请重新载入后核对。');
    return send({version:next.version});
   }
   if(op==='list'&&method==='GET'){
    const data=(snapshot??await db.read());
    const items=pictures(data).map(brief).sort((a,b)=>b.stamp.localeCompare(a.stamp));
    return send({items,usage:usage(data,now())});
   }
   if(op==='usage'&&method==='GET')return send(usage((snapshot??await db.read()),now()));
   if(op==='plan'&&method==='POST'){
    const result=await update(db,data=>{
     check((data.plan?.updated??null)===body?.version,409,'套餐信息已更改，请刷新后重试。');
     const plan=parsePlan(body||{},now(),data.plan);
     check(plan,400,'请核对日期、统计周期和各项用量。');
     data.plan=plan;
     return usage(data,now());
    });
    return send(result);
   }
   if(op==='wall'&&method==='POST')return send(wallPage((snapshot??await db.read()).notes,body||{},check));
   if(op==='moderate'&&method==='POST'){
    const ids=await update(db,data=>moderate(data,body||{},check));
    let incomplete=0;
    if(body.action==='delete'){
     for(let i=0;i<ids.length;i+=4){
      const batch=await Promise.allSettled(ids.slice(i,i+4).map(id=>db.discard([id])));
      incomplete+=batch.filter(r=>r.status==='rejected').length;
     }
    }
    return send({count:ids.length,incomplete});
   }
   if(op==='activity'&&method==='POST'){
    const {kind='',day='',query='',page=0}=body||{};
    check(['','note','reply','wall','photos'].includes(kind)&&typeof day==='string'&&(!day||/^\d{4}-\d\d-\d\d$/.test(day)));
    check(typeof query==='string'&&query.length<=100&&Number.isSafeInteger(page)&&page>=0&&page<3000);
    return send(activityPage(((snapshot??await db.read())).notes,secret,now(),{kind,day,query,page,lookupRegion:body?.withAddresses===true?regionFor:null}));
   }
   if(op==='address'&&method==='POST'){
    check(Number.isSafeInteger(body?.id));
    const note=((snapshot??await db.read())).notes.find(n=>n.id===body.id);
    const ip=readAddress(note,secret,now());
    check(ip,404,'IP 未记录、已过期或投稿已撤回。');
    return send({ip,region:regionFor(ip)});
   }
   if((op==='photo'||op==='activityPhoto')&&method==='GET'){
    const id=Number(params.get('id'));
    const data=(snapshot??await db.read());
    if(op==='photo')byId(data,id);
    else check(data.notes.some(n=>n.photos.some(p=>p.id===id)),404,'照片已撤回或暂时不可用。');
    const bytes=await db.photo(id,params.has('thumb'));
    check(bytes,404,'照片已撤回或暂时不可用。');
    res.setHeader('Content-Type','image/jpeg');
    res.setHeader('Content-Disposition',(params.has('download')?'attachment':'inline')+'; filename="xinhua-'+id+'.jpg"');
    return res.end(params.has('thumb')?await sharp(bytes).resize(170,140,{fit:'cover'}).jpeg({quality:75}).toBuffer():bytes);
   }
   if(op==='save'&&method==='POST'){
    const {id,version,place,memo,stage}=body||{};
    check(Number.isSafeInteger(id)&&Number.isSafeInteger(version)&&typeof place==='string'&&place.length<=120&&typeof memo==='string'&&memo.length<=1500&&stages.includes(stage));
    const item=await update(db,data=>{
     const found=byId(data,id);
     check(brief(found).version===version,409,'另一窗口已更新这张照片。请复制尚未保存的备注，再刷新查看。');
     found.photo.review={place:place.trim(),memo:memo.trim(),stage,version:version+1,changed:new Date(now()).toISOString()};
     return brief(found);
    });
    return send({item});
   }
   return send({error:'不支持此操作。'},404);
  }catch(error){
   if(error instanceof StudioError)return send({error:error.message},error.code);
   console.error('Studio operation failed',error?.name,error?.code||'');
   return send({error:'云端暂时不可用，请稍后再试。'},503);
  }
 };
}
