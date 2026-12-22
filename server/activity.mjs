import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';

const ttl=7*86400000;
const derive=(secret,purpose)=>createHmac('sha256',Buffer.from(secret,'hex')).update('project99/activity/'+purpose).digest();
const binding=n=>Buffer.from(n.id+'/'+n.stamp);
const current=(n,now)=>n.addressRetention==='submission'||now<Date.parse(n.stamp)+ttl;

// Only accept a single platform address. Older clients did not show the notice.
export function attachAddress(note,address,secret){
 const key=secret?.trim();
 if(!/^[a-f0-9]{64}$/i.test(key)||typeof address!=='string'||address.includes('%')||!isIP(address))return;
 const iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',derive(key,'ip'),iv);
 cipher.setAAD(binding(note));
 note.address=Buffer.concat([iv,cipher.update(address),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}

export function clearExpired(notes,now=Date.now()){
 for(const n of notes)if(n.address&&!current(n,now))delete n.address;
}

export function readAddress(note,key,now){
 if(!note?.address||!current(note,now))return null;
 try{
  const data=Buffer.from(note.address,'base64url');
  const cipher=createDecipheriv('aes-256-gcm',derive(key,'ip'),data.subarray(0,12));
  cipher.setAAD(binding(note));
  cipher.setAuthTag(data.subarray(-16));
  const ip=Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString();
  return isIP(ip)?ip:null;
 }catch{return null}
}

// Build a view of current submissions. No second copy of withdrawn content.
export function activityPage(notes,key,now,{kind='',day='',query='',page=0,lookupRegion}){
 const size=20,needle=query.trim().toLowerCase();
 const found=[];
 const parents=new Map(notes.map(n=>[n.id,n]));
 for(const n of notes){
  const type=n.board==='photos'?'photos':n.board==='wall'?'wall':n.parent?'reply':'note';
  if(kind&&type!==kind)continue;
  if(day&&new Date(Date.parse(n.stamp)+8*3600000).toISOString().slice(0,10)!==day)continue;
  const visitor=n.owner?derive(key,'visitor/'+n.owner).toString('hex').slice(0,12).toUpperCase():'未知';
  if(needle&&![visitor,n.content,n.signature,n.github?.login,...n.photos.map(p=>p.location)].some(s=>s?.toLowerCase().includes(needle)))continue;
  found.push({n,visitor,type});
 }
 found.reverse().sort((a,b)=>Date.parse(b.n.stamp)-Date.parse(a.n.stamp));
 const items=found.slice(page*size,(page+1)*size).map(({n,visitor,type})=>{
  const {id,stamp,board,content,parent}=n;
  const source=parents.get(parent);
  const quote=parent?(parent<0?'原文档留言':source?.content?.slice(0,120)||'图片留言'):'';
  const ip=lookupRegion&&readAddress(n,key,now);
  return {id,stamp,board,content,...(ip?{ip,region:lookupRegion(ip)}:{}),...(n.signature?{signature:n.signature}:{}),...(n.github?{github:n.github.login}:{}),quote,type,visitor,hasIP:!!n.address&&current(n,now),
   photos:n.photos.map(({id,location})=>({id,location}))};
 });
 return {items,total:found.length,pages:Math.ceil(found.length/size)};
}
