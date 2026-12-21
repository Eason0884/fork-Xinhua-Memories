'use strict';
(()=>{
 const byId=id=>document.getElementById(id);
 const panel=byId('preferences'),root=document.documentElement;
 const key='project99.reading.v1';
 const size=byId('readSize'),compact=matchMedia('(max-width:760px)');
 const choices=[...panel.querySelectorAll('[data-density]')];
 let font=null,density='medium';
 try{
  const stored=JSON.parse(localStorage.getItem(key));
  if(Number.isInteger(stored?.font)&&stored.font>=+size.min&&stored.font<=+size.max)font=stored.font;
  if(choices.some(b=>b.dataset.density===stored?.density))density=stored.density;
 }catch{}
 function apply(save=false){
  const value=font??(compact.matches?15:16);
  root.style.setProperty('--read-size',value+'px');
  root.dataset.spacing=density;
  size.value=value;
  byId('smaller').disabled=value<=+size.min;
  byId('larger').disabled=value>=+size.max;
  byId('sizeValue').value=value+' px';
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.density===density));
  if(save){
   try{localStorage.setItem(key,JSON.stringify({font,density}))}
   catch{byId('prefsStatus').textContent='仅本次打开有效'}
  }
 }
 size.oninput=()=>{font=+size.value;apply(true)};
 byId('smaller').onclick=()=>{size.stepDown();size.oninput()};
 byId('larger').onclick=()=>{size.stepUp();size.oninput()};
 for(const b of choices)b.onclick=()=>{density=b.dataset.density;apply(true)};
 byId('resetReading').onclick=()=>{font=null;density='medium';apply(true)};
 compact.addEventListener('change',()=>apply());
 apply();

 const player=new Audio(),list=byId('track'),toggle=byId('toggleSong');
 const songStatus=byId('songStatus'),indicator=byId('nowPlaying');
 player.preload='none';
 player.loop=true;
 let fileUrl='',loadedTrack='';
 function updatePlayer(){
  const playing=!player.paused;
  toggle.setAttribute('aria-label',playing?'暂停':'播放');
  toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');
  indicator.hidden=!playing;
  document.body.classList.toggle('playing',playing);
  const name=list.selectedOptions[0].textContent;
  indicator.setAttribute('aria-label','正在播放 '+name+'，打开网页设置');
  songStatus.textContent=(playing?'循环播放中':'已暂停')+(list.value==='local'?' · 仅在本机播放':' · 切换栏目不中断');
 }
 player.onplay=player.onpause=updatePlayer;
 async function playSelected(){
  const src=list.value==='local'?fileUrl:'./'+list.value+'.mp3';
  if(loadedTrack!==src){
   loadedTrack=src;
   player.src=src;
  }
  try{await player.play()}
  catch(error){
   if(error.name==='AbortError'||loadedTrack!==src)return;
   updatePlayer();
   songStatus.textContent='未能播放，请重新点播放或换一首歌。';
  }
 }
 toggle.onclick=()=>player.paused?playSelected():player.pause();
 list.onchange=playSelected;
 byId('nextSong').onclick=()=>{
  list.selectedIndex=(list.selectedIndex+1)%list.options.length;
  playSelected();
 };
 const input=byId('audioFile');
 byId('localSong').onclick=()=>input.click();
 input.onchange=()=>{
  const file=input.files[0];
  if(!file)return;
  input.value='';
  const previous=fileUrl;
  fileUrl=URL.createObjectURL(file);
  let option=list.querySelector('[value="local"]');
  if(!option){option=new Option('','local');list.add(option)}
  option.textContent=file.name;
  list.value='local';
  playSelected();
  if(previous)URL.revokeObjectURL(previous);
 };

 const feedback=byId('shareStatus'),fallback=byId('shareLink');
 byId('shareSite').onclick=async()=>{
  // Share only the public section, never a query string or a local draft.
  const hash=/^#(c\d+|t\d+|food)$/.test(location.hash)?location.hash:'';
  const url='https://xinhua-rev.cn/'+hash;
  feedback.textContent='';
  fallback.hidden=true;
  if(navigator.share){
   try{await navigator.share({title:document.title,url});return}
   catch(error){if(error.name==='AbortError')return}
  }
  try{
   await navigator.clipboard.writeText(url);
   feedback.textContent='链接已复制，可以粘贴给同学了。';
  }catch{
   feedback.textContent='请复制下方链接分享给同学。';
   fallback.value=url;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
  }
 };
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-act="settings"]')||panel.open)return;
  feedback.textContent='';
  fallback.hidden=true;
  panel.showModal();
  panel.scrollTop=0;
 });
 byId('closePrefs').onclick=()=>panel.close();
 panel.onclick=e=>{
  if(e.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
 };
 window.addEventListener('hashchange',()=>panel.close());
})();
