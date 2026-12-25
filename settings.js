'use strict';
(()=>{
 const byId=id=>document.getElementById(id);
 const panel=byId('preferences'),root=document.documentElement;
 const key='project99.reading.v1';
 const size=byId('readSize'),compact=matchMedia('(max-width:760px)');
 const choices=[...panel.querySelectorAll('[data-density]')];
 const finishes=[...panel.querySelectorAll('[data-glass]')];
 const themes=[...panel.querySelectorAll('[data-theme]')];
 const solid=matchMedia('(prefers-reduced-transparency: reduce)');
 const dark=matchMedia('(prefers-color-scheme: dark)');
 const themeColor=document.querySelector('meta[name="theme-color"]');
 const rimControl=byId('rimStrength'),rimValue=byId('rimValue');
 const defaultRim=Number(rimControl?.defaultValue??30);
 let font=null,density='medium',glass='auto',rim=defaultRim,theme='system';
 try{
  const stored=JSON.parse(localStorage.getItem(key));
  if(Number.isInteger(stored?.font)&&stored.font>=+size.min&&stored.font<=+size.max)font=stored.font;
  if(choices.some(b=>b.dataset.density===stored?.density))density=stored.density;
  if(finishes.some(b=>b.dataset.glass===stored?.glass))glass=stored.glass;
  if(['system','light','dark'].includes(stored?.theme))theme=stored.theme;
  if(Number.isInteger(stored?.rim)&&stored.rim>=0&&stored.rim<=100)rim=stored.rim;
 }catch{}
 function applyGlass(){
  const surface=glass==='auto'?(solid.matches?'lite':'clear'):glass;
  if(root.dataset.surface===surface)return;
  root.dataset.surface=surface;
  ambient();
  if(surface==='clear')requestAnimationFrame(()=>{
   try{installRefraction()}catch{ /* Native blur remains if canvas readback is disabled. */ }
  });
 }
 solid.addEventListener?.('change',applyGlass);
 function applyTheme(){
  const night=theme==='dark'||(theme==='system'&&dark.matches);
  root.dataset.theme=night?'dark':'light';
  if(themeColor)themeColor.content=night?'#0c1a27':'#14374f';
  for(const b of themes)b.setAttribute('aria-pressed',String(b.dataset.theme===theme));
 }
 dark.addEventListener?.('change',applyTheme);
 function paintRim(){
  if(!rimControl)return; // Earlier cached HTML has no rim control.
  root.style.setProperty('--rim-strength',String(rim/100));
  rimControl.value=rim;
  rimControl.setAttribute('aria-valuetext',rim+'%');
  rimValue.value=rim+'%';
 }
 function persist(){
  try{localStorage.setItem(key,JSON.stringify({font,density,glass,rim,theme}))}
  catch{byId('prefsStatus').textContent='仅本次打开有效'}
 }
 function apply(save=false){
  const value=font??(compact.matches?15:16);
  root.style.setProperty('--read-size',value+'px');
  root.dataset.spacing=density;
  size.value=value;
  byId('smaller').disabled=value<=+size.min;
  byId('larger').disabled=value>=+size.max;
  byId('sizeValue').value=value+' px';
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.density===density));
  for(const b of finishes)b.setAttribute('aria-pressed',String(b.dataset.glass===glass));
  applyGlass();
  applyTheme();
  paintRim();
  if(save)persist();
 }
 if(rimControl){
  // Update the CSS immediately, but only write to local storage on commit.
  rimControl.oninput=()=>{rim=rimControl.valueAsNumber;paintRim()};
  rimControl.onchange=()=>{rimControl.oninput();persist()};
 }
 size.oninput=()=>{font=+size.value;apply(true)};
 byId('smaller').onclick=()=>{size.stepDown();size.oninput()};
 byId('larger').onclick=()=>{size.stepUp();size.oninput()};
 for(const b of choices)b.onclick=()=>{density=b.dataset.density;apply(true)};
 for(const b of finishes)b.onclick=()=>{glass=b.dataset.glass;apply(true)};
 for(const b of themes)b.onclick=()=>{theme=b.dataset.theme;applyTheme();persist()};
 byId('resetReading').onclick=()=>{font=null;density='medium';glass='auto';rim=defaultRim;theme='system';apply(true)};
 compact.addEventListener('change',()=>apply());
 apply();

 let opening=false,room;
 async function openMusic(trigger){
  if(opening)return;
  if(room){room.open();return}
  opening=true;
  trigger.setAttribute('aria-busy','true');
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href='./music.css?v=1223b';
  const styles=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject});
  document.head.append(link);
  try{
   const [module]=await Promise.all([import('./music.js?v=1222r'),styles]);
   room=module.createRoom(mode==='live'?()=>api('playlist'):null);
   if(!document.querySelector('dialog[open]'))room.open();
  }catch{
   link.remove();
   alertUser('音乐暂时无法打开，请重试。');
  }finally{
   opening=false;
   trigger.removeAttribute('aria-busy');
  }
 }
 document.addEventListener('click',e=>{
  const trigger=e.target.closest('[data-act="music"]');
  if(!trigger)return;
  if(panel.open)panel.close();
  openMusic(trigger);
 });

 const feedback=byId('shareStatus'),fallback=byId('shareLink');
 byId('shareSite').onclick=async()=>{
  // Share only the public section, never a query string or a local draft.
  const hash=/^#(c\d+|t\d+|food|wall)(?:\/post\/[1-9]\d{0,14}(?:\/photo\/[1-9]\d{0,14})?)?$/.test(location.hash)?location.hash:'';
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
