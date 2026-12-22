// The database stores song identifiers, never a playable file or an arbitrary URL.
const idPattern=/^[1-9]\d{0,14}$/;
const safeLabel=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s);
function artwork(raw){
 if(typeof raw!=='string'||raw.length>320)return '';
 const match=raw.match(/^https?:\/\/(p\d+\.music\.126\.net\/[\w=-]+\/\d+\.(?:jpg|jpeg|png|webp))(?:\?[^#]*)?$/i);
 return match?'https://'+match[1]+'?param=384y384':'';
}
function label(value,size){
 return (value||'').replace(/&(?:amp|lt|gt|quot|#39|apos);/g,k=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&apos;':"'"}[k]))
  .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ').trim().slice(0,size);
}
export function parseSong(input){
 if(typeof input!=='string'||input.length>1200)return null;
 const raw=input.trim();
 if(idPattern.test(raw))return {id:raw};
 const match=raw.match(/https?:\/\/[^\s<>"，。）》]+/i);
 if(!match)return null;
 try{
  const u=new URL(match[0]);
  if(u.username||u.password||u.port)return null;
  if(u.hostname==='163cn.tv'&&/^\/[a-zA-Z0-9_-]{3,40}\/?$/.test(u.pathname))return {short:u.pathname};
  if(!['music.163.com','y.music.163.com','m.music.163.com'].includes(u.hostname))return null;
  const route=u.hash.startsWith('#/')?new URL(u.hash.slice(1),u.origin):u;
  if(!/^\/(?:m\/|mobile\/)?song(?:\/media\/outer\/url)?\/?$/.test(route.pathname))return null;
  const id=route.searchParams.get('id')?.replace(/\.mp3$/i,'');
  return idPattern.test(id)?{id}:null;
 }catch{return null}
}
export async function lookupSong(input,request=fetch){
 let song=parseSong(input);
 const signal=AbortSignal.timeout(6000);
 if(song?.short){
  // Resolve only the official short-link host. Never follow a supplied destination.
  const res=await request('https://163cn.tv'+song.short,{signal,redirect:'manual'});
  await res.body?.cancel();
  song=parseSong(res.headers.get('location'));
 }
 if(!song?.id)return null;
 const {id}=song;
 const info={id,title:'',artist:'',cover:''};
 try{
  const res=await request('https://music.163.com/song?id='+id,{signal,redirect:'error',headers:{Accept:'text/html'}});
  if(!res.ok)return info;
  const html=await res.text();
  const values={};
  for(const [_,k,v] of html.matchAll(/<meta\b[^>]*\bproperty=["']og:(title|music:artist|image|audio)["'][^>]*\bcontent=["']([^"']*)["']/gi))values[k]=v;
  if(parseSong(values.audio)?.id!==id)return info;
  info.title=label(values.title,90);
  info.artist=label(values['music:artist'],90);
  info.cover=artwork(values.image);
 }catch{} // Missing metadata doesn't prevent a real playback test.
 return info;
}
const campus=[
 {id:'courtyard',title:'天井的风',duration:50,artist:'校园轻音乐'},
 {id:'rain',title:'雨落马场道',duration:61,artist:'校园轻音乐'},
 {id:'afterbell',title:'放学以后',duration:39,artist:'校园轻音乐'}
];
export function playlistView({tracks=[],version=0,managed=false,shelf=[]}={}){
 // Legacy lists contained only NetEase tracks. A managed empty list must stay empty.
 if(!managed)tracks=[...tracks,...campus.filter(c=>!tracks.some(t=>t.id===c.id))];
 const removed=campus.filter(c=>!tracks.some(t=>t.id===c.id)).map(c=>shelf.find(t=>t.id===c.id)||c);
 return {tracks,version,shelf:removed,managed:true};
}
export function changePlaylist(current,body,check){
 const {tracks,shelf,version}=current;
 if(body.action==='restore'){
  const song=shelf.find(t=>t.id===body.id);
  check(song,409,'该曲目已经在歌单中。');
  return playlistView({tracks:[...tracks,song],version:version+1,shelf,managed:true});
 }
 const next=updatePlaylist(tracks,body,check);
 return playlistView({tracks:next,version:version+1,shelf:[...shelf,...tracks],managed:true});
}
export function updatePlaylist(tracks,body,check){
 const {action,id}=body;
 check(typeof id==='string'&&(idPattern.test(id)||(action!=='add'&&campus.some(t=>t.id===id))),400,'无效的歌曲编号。');
 const index=tracks.findIndex(t=>t.id===id);
 const next=tracks.slice();
 if(action==='add'||action==='rename'){
  check(safeLabel(body.title,90)&&body.title.trim()&&safeLabel(body.artist,90),400,'请检查歌名和歌手。');
  const names={title:body.title.trim(),artist:body.artist.trim()};
  if(action==='add'){
   check(index<0,409,'这首歌已在歌单中。');
   check(tracks.filter(t=>idPattern.test(t.id)).length<100,400,'歌单已满，请先移除部分歌曲。');
   check(Number.isSafeInteger(body.duration)&&body.duration>0&&body.duration<=86400,400,'请先完成播放检测。');
   next.push({id,...names,cover:artwork(body.cover),duration:body.duration});
  }else{
   check(index>=0,404,'这首歌已移除。');
   next[index]={...next[index],...names};
  }
 }else{
  check(index>=0,404,'这首歌已移除。');
  if(action==='remove')next.splice(index,1);
  else{
   check(action==='move'&&Number.isInteger(body.to)&&body.to>=0&&body.to<next.length);
   next.splice(body.to,0,...next.splice(index,1));
  }
 }
 return next;
}
