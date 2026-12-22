// Loaded only when a listener opens the music panel. Closing it keeps the same audio element.
const campus=[
 {id:'courtyard',title:'天井的风',duration:50,artist:'校园轻音乐'},
 {id:'rain',title:'雨落马场道',duration:61,artist:'校园轻音乐'},
 {id:'afterbell',title:'放学以后',duration:39,artist:'校园轻音乐'}
];
const clock=t=>Number.isFinite(t)&&t>=0?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'–:––';
const remote=t=>/^[1-9]\d{0,14}$/.test(t.id);
const stream=t=>remote(t)?'https://music.163.com/song/media/outer/url?id='+t.id+'.mp3':t.url||'./'+t.id+'.mp3';
export function createRoom(loadPlaylist){
 const room=document.createElement('dialog');
 room.id='musicRoom';
 room.setAttribute('aria-labelledby','musicLabel');
 room.innerHTML=`<div class="musicHeader">
 <h2 id="musicLabel"><svg><use href="#music"/></svg>校园点歌台</h2>
 <button type="button" class="bubble glass" id="leaveMusic" aria-label="关闭音乐面板" autofocus><svg><use href="#close"/></svg></button>
</div>
<div class="musicBody">
 <section class="deck" aria-label="正在播放">
  <div class="turntable" aria-hidden="true"><div class="vinyl"><div class="recordLabel"><img alt="" referrerpolicy="no-referrer"></div></div><div class="arm"><i></i></div></div>
  <h3 id="songName"></h3><p id="songArtist"></p>
  <div class="timeline"><time id="elapsed">0:00</time><input type="range" id="songSeek" min="0" max="1" value="0" step="0.1" aria-label="播放进度" disabled><time id="total">–:––</time></div>
  <div class="transport">
   <button id="songMode" aria-label="列表循环" title="列表循环"><svg viewBox="0 0 24 24"><path d="m15 2 4 4-4 4M5 15H4a2 2 0 0 1-2-2v-3a4 4 0 0 1 4-4h13M9 22l-4-4 4-4m10-5h1a2 2 0 0 1 2 2v3a4 4 0 0 1-4 4H5"/></svg></button>
   <button id="prevSong" aria-label="上一首"><svg><use href="#skip"/></svg></button>
   <button id="toggleSong" aria-label="播放"><svg><use href="#play"/></svg></button>
   <button id="nextSong" aria-label="下一首"><svg><use href="#skip"/></svg></button>
   <button id="muteSong" aria-label="静音"><svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9z"/><path class="sound" d="M16 8q4 4 0 8m3-11q7 7 0 14"/><path class="silence" d="m17 10 5 5m-5 0 5-5"/></svg></button>
  </div>
  <p role="status" id="songStatus"></p>
 </section>
 <section class="queue" aria-label="歌单">
  <div class="queueHead"><h3>播放列表 <span id="songCount"></span></h3>
   <button id="localSong" title="只在本机播放，不会上传"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>本机选歌</button>
   <input hidden type="file" id="audioFile" accept="audio/*">
  </div>
  <p id="queueNote" role="status"></p>
  <div id="playlist"></div>
 </section>
</div>`;
 document.body.append(room);
 const el=id=>room.querySelector('#'+id),audio=new Audio();
 audio.preload='none';
 const toggle=el('toggleSong'),status=el('songStatus'),seek=el('songSeek');
 const indicator=document.getElementById('nowPlaying'),cover=room.querySelector('.recordLabel img');
 const queue=el('playlist'),notice=el('queueNote');
 const empty={id:'empty',title:'暂无歌曲',artist:'可选择本机音乐',duration:0};
 let tracks=loadPlaylist?[]:campus.slice(),active=tracks[0]||empty,local=null,touched=false,playingURL='',request=0,watchdog,failed=false;
 let fetching=false,lastRead=0,rows=new Map();
 function sync(){
  const playing=!audio.paused&&!failed;
  toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');
  toggle.setAttribute('aria-label',playing?'暂停':'播放');
  document.body.classList.toggle('playing',playing);
  room.classList.toggle('spinning',playing);
  indicator.hidden=!playingURL;
  indicator.setAttribute('aria-label',(playing?'正在播放 ':'已暂停 ')+active.title+'，打开音乐播放器');
  for(const [id,row] of rows)row.setAttribute('aria-current',String(id===active.id));
 }
 function progress(){
  if(!room.open)return;
  const duration=playingURL&&Number.isFinite(audio.duration)?audio.duration:0;
  const now=playingURL?audio.currentTime:0;
  seek.disabled=duration<=0;
  seek.max=duration||1;
  seek.value=now;
  seek.style.setProperty('--played',(duration?now/duration*100:0)+'%');
  el('elapsed').textContent=clock(now);
  el('total').textContent=clock(duration||active.duration);
  seek.setAttribute('aria-valuetext',clock(now)+' / '+clock(duration||active.duration));
  const durationNode=rows.get(active.id)?.querySelector('time');
  if(duration&&durationNode)durationNode.textContent=clock(duration);
 }
 function show(){
  for(const control of [toggle,el('prevSong'),el('nextSong')])control.disabled=!tracks.length;
  el('songName').textContent=active.title;
  el('songArtist').textContent=active.artist||(remote(active)?'网易云音乐':'本机音乐');
  room.dataset.track=active.id;
  cover.hidden=!active.cover;
  if(active.cover)cover.src=active.cover;else cover.removeAttribute('src');
  cover.onerror=()=>{cover.hidden=true};
  sync();progress();
 }
 function draw(){
  rows.clear();
  const fragment=document.createDocumentFragment();
  tracks.forEach((track,i)=>{
   const row=document.createElement('button');
   row.className='songRow';
   row.innerHTML='<span class="songNumber"></span><span class="songArt"></span><span class="songInfo"><strong></strong><small></small></span><time></time>';
   row.querySelector('.songNumber').textContent=String(i+1).padStart(2,'0');
   row.querySelector('strong').textContent=track.title;
   row.querySelector('small').textContent=track.artist||(remote(track)?'网易云音乐':'本机音乐');
   row.querySelector('time').textContent=track.duration?clock(track.duration):'';
   const art=row.querySelector('.songArt');
   art.dataset.art=track.id;
   if(track.cover){
    const thumb=new Image();
    thumb.alt='';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';
    thumb.onerror=()=>thumb.remove();thumb.src=track.cover;art.append(thumb);
   }
   row.onclick=()=>choose(track);
   rows.set(track.id,row);fragment.append(row);
  });
  queue.replaceChildren(fragment);
  el('songCount').textContent=tracks.length;
  show();
 }
 function fail(){
  if(!playingURL||failed)return;
  failed=true;clearTimeout(watchdog);
  audio.pause();sync();
  status.textContent='这首歌暂时无法播放，请换一首。';
  if(remote(active)){
   const link=document.createElement('a');
   link.textContent='去网易云听 ↗';link.target='_blank';link.rel='noopener noreferrer';
   link.href='https://music.163.com/song?id='+active.id;
   status.append(' ',link);
  }
 }
 function stop(){
  request++;clearTimeout(watchdog);playingURL='';failed=false;
  audio.pause();audio.removeAttribute('src');audio.load();status.textContent='';
 }
 async function play(){
  if(!tracks.length)return;
  touched=true;
  const n=++request,url=stream(active);
  if(playingURL!==url||failed){
   playingURL=url;failed=false;audio.src=url;
  }
  clearTimeout(watchdog);
  status.textContent='正在载入…';
  watchdog=setTimeout(()=>{if(n===request)fail()},14000);
  try{await audio.play()}catch(error){
   if(n!==request||error.name==='AbortError')return;
   if(error.name==='NotAllowedError'){
    clearTimeout(watchdog);status.textContent='请轻点播放继续。';sync();
   }else fail();
  }
 }
 function choose(track){
  if(active.id===track.id&&!audio.paused){audio.pause();return}
  if(active.id!==track.id){stop();active=track;show()}
  play();
 }
 function step(delta){
  if(!tracks.length)return;
  const i=tracks.findIndex(t=>t.id===active.id);
  const next=tracks[(i+delta+tracks.length)%tracks.length];
  if(next.id===active.id){audio.currentTime=0;play()}else choose(next);
  if(room.open)rows.get(next.id)?.scrollIntoView({block:'nearest'});
 }
 toggle.onclick=()=>audio.paused?play():audio.pause();
 el('prevSong').onclick=()=>step(-1);
 el('nextSong').onclick=()=>step(1);
 el('songMode').onclick=()=>{
  audio.loop=!audio.loop;
  const button=el('songMode');
  button.setAttribute('aria-pressed',String(audio.loop));
  button.title=audio.loop?'单曲循环':'列表循环';
  button.setAttribute('aria-label',button.title);status.textContent=button.title;
 };
 el('muteSong').onclick=()=>{
  audio.muted=!audio.muted;
  el('muteSong').setAttribute('aria-pressed',String(audio.muted));
  el('muteSong').setAttribute('aria-label',audio.muted?'恢复声音':'静音');
 };
 seek.oninput=()=>{if(!seek.disabled){audio.currentTime=Number(seek.value);progress()}};
 audio.onplaying=()=>{
  if(failed||audio.paused)return;
  clearTimeout(watchdog);sync();
  status.textContent=remote(active)&&audio.duration<=60?'当前音频较短，可能是试听片段。':'';
 };
 audio.onplay=sync;
 audio.onpause=()=>{clearTimeout(watchdog);sync();if(!failed)status.textContent=''};
 audio.onended=()=>{if(!audio.loop&&!failed)step(1)};
 audio.onerror=()=>{if(audio.error&&playingURL)fail()};
 audio.ontimeupdate=audio.ondurationchange=progress;
 const input=el('audioFile');
 el('localSong').onclick=()=>input.click();
 input.onchange=()=>{
  const file=input.files[0];input.value='';
  if(!file)return;
  if(local){if(active===local)stop();URL.revokeObjectURL(local.url)}
  local={id:'local',title:file.name,artist:'本机音乐 · 仅自己可听',url:URL.createObjectURL(file)};
  tracks=[local,...tracks.filter(t=>t.id!=='local')];stop();active=local;draw();play();
 };
 async function refresh(){
  if(!loadPlaylist||fetching||Date.now()-lastRead<30000)return;
  fetching=true;notice.textContent='同步歌单中…';
  try{
   const data=await loadPlaylist();
   if(!Array.isArray(data))throw Error();
   tracks=[...(local?[local]:[]),...data.filter(t=>t.title&&(remote(t)||campus.some(c=>c.id===t.id)))];
   const prior=tracks.find(t=>t.id===active.id);
   if(!prior)stop();
   active=touched&&prior?prior:tracks[0]||empty;lastRead=Date.now();
   notice.textContent='';draw();
  }catch{notice.textContent='暂时无法同步，已保留可用曲目。'}
  finally{fetching=false}
 }
 addEventListener('storage',e=>{if(e.key==='p99.playlist.changed'){lastRead=0;if(room.open)refresh()}});
 el('leaveMusic').onclick=()=>room.close();
 room.onclick=e=>{
  if(e.target!==room)return;
  const b=room.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)room.close();
 };
 addEventListener('hashchange',()=>room.close());
 draw();
 return {open(){room.showModal();progress();refresh()}};
}
