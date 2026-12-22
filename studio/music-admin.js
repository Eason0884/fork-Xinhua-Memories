'use strict';
(()=>{
 const form=$('addSong'),link=$('songLink'),title=$('adminSongTitle'),artist=$('adminSongArtist');
 const submit=$('checkSong'),notice=$('trackNotice'),list=$('adminTracks');
 let snapshot=null,epoch=0,writing=false,checking=false,playing=null,lookup=null;
 const say=(text,error=false)=>{
  notice.textContent=text;
  notice.toggleAttribute('data-error',error);
 };
 function lock(){
  for(const input of form.elements)input.disabled=checking||writing||!snapshot;
  $('reloadSongs').disabled=checking||writing;
  list.inert=checking||writing;
  submit.textContent=checking?'正在检测…':writing?'正在保存…':'检测并加入';
 }
 function stop(){
  playing?.();
  playing=null;
 }
 // A successful metadata response is not a playback test. Require the media
 // clock to advance and a finite duration before starting a playlist write.
 function listen(id,probe,button){
  stop();
  return new Promise((resolve,reject)=>{
   const audio=new Audio();
   let ended=false;
   const timeout=setTimeout(()=>finish('连接超时，未确认可以播放。'),15000);
   function finish(error,duration){
    if(ended)return;
    ended=true;clearTimeout(timeout);
    audio.onerror=audio.ontimeupdate=audio.onended=null;
    audio.pause();audio.removeAttribute('src');audio.load();
    if(button)button.textContent='试听';
    playing=null;
    if(error)reject(Error(error));else resolve(duration);
   }
   playing=()=>finish(probe?'已取消检测。':null);
   audio.onerror=()=>finish('歌曲无法播放，请检查文件、版权或网络。');
   audio.onended=()=>finish(probe?'音频过短，未加入。':null);
   audio.ontimeupdate=()=>{
    if(ended||audio.paused||audio.currentTime<.35||!Number.isFinite(audio.duration)||audio.duration<1)return;
    clearTimeout(timeout);
    if(probe)finish(null,Math.round(audio.duration));
    else say('正在试听，点「停止」结束。');
   };
   if(button)button.textContent='停止';
   audio.volume=.5;
   audio.src=/^\d+$/.test(id)?'https://music.163.com/song/media/outer/url?id='+id+'.mp3':'./'+id+'.mp3';
   audio.play().catch(e=>finish(e.name==='NotAllowedError'?'浏览器要求手动播放，请再点一次检测。':'这首歌目前无法播放。'));
  });
 }
 function button(text,fn){
  const b=element('button',text);b.type='button';b.onclick=fn;return b;
 }
 function draw(){
  const tracks=snapshot.tracks;
  $('adminTrackCount').textContent=tracks.length+' 首';
  list.replaceChildren();
  const shelf=$('campusShelf');
  shelf.replaceChildren();
  for(const t of snapshot.shelf||[])shelf.append(button('恢复《'+t.title+'》',()=>save({action:'restore',id:t.id},'已加回公开歌单。')));
  shelf.hidden=!shelf.childElementCount;
  if(!tracks.length)list.append(element('p','歌单为空，可以恢复内置曲或添加网易云歌曲。','help'));
  tracks.forEach((t,i)=>{
   const row=element('div','','adminTrack'),info=element('div','','trackInfo'),actions=element('div','','trackActions');
   const image=new Image();
   image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';
   image.onerror=()=>{image.onerror=null;image.src='./summer-small.webp'};
   image.src=t.cover||'./summer-small.webp';
   const summary=element('div');
   summary.append(element('strong',t.title),element('small',[t.artist,Math.floor(t.duration/60)+':'+String(t.duration%60).padStart(2,'0'),/^\d+$/.test(t.id)?'网易云 · ID '+t.id:'内置曲'].filter(Boolean).join(' · ')));
   info.append(image,summary);
   const preview=button('试听',async()=>{
    if(preview.textContent==='停止'){stop();say('已停止试听。');return}
    const current=epoch;
    say('正在连接…');
    try{await listen(t.id,false,preview)}catch(e){if(current===epoch)say(e.message,true)}
   });
   const move=(offset,text)=>{
    const b=button(text,()=>save({action:'move',id:t.id,to:i+offset},'已更新播放顺序。'));
    b.disabled=!tracks[i+offset];return b;
   };
   const rename=button('编辑',()=>{
    stop();
    const fields=element('form','','trackEdit');
    const make=(caption,value)=>{
     const label=element('label',caption),field=element('input');
     field.value=value;field.maxLength=90;
     label.append(field);fields.append(label);
     return field;
    };
    const name=make('歌名',t.title),who=make('歌手',t.artist);name.required=true;
    fields.append(element('button','保存','primary'),button('取消',draw));
    fields.onsubmit=e=>{e.preventDefault();save({action:'rename',id:t.id,title:name.value.trim(),artist:who.value.trim()},'已更新歌曲信息。')};
    row.replaceChildren(fields);name.focus();
   });
   const remove=button('移除',()=>{
    if(confirm('从公开歌单移除《'+t.title+'》？'))save({action:'remove',id:t.id},'歌曲已移除。');
   });
   actions.append(preview,move(-1,'上移'),move(1,'下移'),rename,remove);
   row.append(info,actions);list.append(row);
  });
 }
 async function save(change,message){
  if(!snapshot||writing||checking)return;
  const current=epoch;
  stop();writing=true;lock();
  try{
   const updated=await api('playlist',{...change,version:snapshot.version});
   if(current!==epoch)return;
   snapshot=updated;
   if(change.action==='add'){form.reset();lookup=null}
   try{localStorage.setItem('p99.playlist.changed',String(Date.now()))}catch{}
   say(message);draw();
  }catch(e){if(current===epoch)say(e.message,true)}
  finally{if(current===epoch){writing=false;lock()}}
 }
 function hide(){
  epoch++;stop();writing=checking=false;
 }
 function clear(){
  hide();snapshot=lookup=null;form.reset();list.replaceChildren();say('');
  $('adminTrackCount').textContent='';$('campusShelf').replaceChildren();
 }
 async function open(){
  hide();
  switchPanel(false,false,false,true);
  const current=epoch;
  snapshot=null;lock();list.replaceChildren();$('campusShelf').replaceChildren();say('正在读取歌单…');
  try{
   const data=await api('playlist');
   if(current!==epoch)return;
   snapshot=data;draw();say('');
  }catch(e){if(current===epoch)say(e.message,true)}
  finally{if(current===epoch)lock()}
 }
 link.oninput=()=>{lookup=null;title.value=artist.value='';say('')};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(checking||writing||!snapshot)return;
  const current=epoch;
  checking=true;stop();lock();
  try{
   say('正在识别网易云歌曲…');
   if(!lookup||lookup.link!==link.value){
    const data=await api('trackInfo',{link:link.value.trim()});
    if(current!==epoch)return;
    lookup={...data,link:link.value};
   }
   if(snapshot.tracks.some(t=>t.id===lookup.id))throw Error('这首歌已经在歌单里了。');
   if(!title.value.trim())title.value=lookup.title||link.value.match(/《([^》]{1,90})》/)?.[1]||'网易云单曲 '+lookup.id;
   if(!artist.value.trim())artist.value=lookup.artist;
   if(document.hidden)throw Error('请回到当前页面重新检测。');
   say('正在试听《'+title.value.trim()+'》…');
   const duration=await listen(lookup.id,true);
   if(current!==epoch)return;
   checking=false;
   await save({action:'add',id:lookup.id,title:title.value.trim(),artist:artist.value.trim(),duration,cover:lookup.cover},
    '已实际播放并加入公开歌单。'+(duration<=60?'音频不超过一分钟，可能是试听片段。':''));
  }catch(e){if(current===epoch)say(e.message,true)}
  finally{if(current===epoch){checking=false;lock()}}
 };
 window.playlistEditor={hide,clear};
 $('musicTab').onclick=$('reloadSongs').onclick=open;
 addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
})();
