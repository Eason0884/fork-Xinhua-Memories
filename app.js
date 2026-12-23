'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const book = $('#book'), modal = $('#modal');
const title='Project99';
const cohorts={y2026:13,y2027:13,y2028:13};
const isYear=key=>Object.hasOwn(cohorts,key);
const pages={topics:'回忆话题',classes:'班级专区',...Object.fromEntries(Object.keys(cohorts).map(key=>[key,key.slice(1)+' 届'])),wall:'照片墙',photos:'建模投稿'};
const prompts = [
 ['那些集体活动中的事','军训、学农、运动会……哪一次让你觉得，幸好我们在一起？'],
 ['想对大学说的话','在走进下一座校园之前，你想先和它说些什么？'],
 ['最难忘的题目或考试','统练、月考，或是高考。现在还记得哪道题？'],
 ['最激动、最快乐的一刻','读到这句话时，脑海里最先浮现的画面是什么？'],
 ['想对老师说的话','如果下课铃刚刚响起，你想走上讲台说些什么？'],
 ['食堂美味和神级外卖','现在回去吃午饭，你会直奔哪个窗口？'],
 ['写给高中的自己','如果能往过去传一张纸条，你会写下什么？'],
 ['和朋友说的第一句话','那时候，你知道你们后来会这么熟吗？'],
 ['最难忘的一堂课','是哪个瞬间，让你一直记得那节课？'],
 ['如果重回高中','还坐在原来的座位上，你会做出什么新决定？'],
 ['你和那个 TA 的近况','那段故事后来怎么样了？记得替彼此保密。'],
 ['校园人物和经典语录','哪句话一说出口，大家就知道是谁说的？请用化名。'],
 ['相册中的校园一隅','一扇窗、一片云，或者你最喜欢的那栋楼。'],
 ['照片背后的故事','快门按下去的前一秒，发生了什么？'],
 ['寒假返校与寄语','假期想回新华看看吗？有什么话想留给学弟学妹？'],
 ['那些课间的瞬间','从下课铃到预备铃，那十分钟你在哪里？'],
 ['毕业后才发现的新华习惯','离开马场道以后，有哪个小习惯一直跟着你？'],
 ['还想和这届同学一起做的事','要是明天全班又到齐了，我们先去做什么？']
];
const boards=Object.fromEntries(prompts.map(([name,hint],i)=>['t'+(i+1),{name,hint}]));
// Keep 2026 links and drafts intact. Later cohorts use cYYYYNN.
for(const [year,count] of Object.entries(cohorts)){
 for(let number=1;number<=count;number++){
  const id=year==='y2026'?'c'+number:'c'+year.slice(1)+String(number).padStart(2,'0');
  const name=number+' 班';
  boards[id]={year,number,name,hint:pages[year]+' '+name+'，给那间熟悉的教室留句话吧。'};
 }
}
const inGroup=group=>Object.entries(boards).filter(([,b])=>(b.year||'topics')===group);
const boardTitle=(b,separator=' ')=>(b.year?pages[b.year]+separator:'')+b.name;
boards.food={name:'食堂最好吃的饭',hint:'从文档开头的食堂专题，找找那一口熟悉的味道。'};
// GitHub Pages serves the archive by default. Only the other two builds opt in.
const mode=document.documentElement.dataset.edition;
window.projectPreview=window.parent!==window&&new URLSearchParams(location.search).get('preview')==='1';
const local=mode==='local';
const published=!local&&mode!=='live';
const privacyLink=mode==='live'?'<button type="button" class="privacyLink" data-act="privacy" aria-expanded="false">隐私说明</button>':'';
const privacyText=mode==='live'?'<small class="privacyText" hidden>处理违规投稿时，站主可在投稿保留期间查看匿名浏览器编号、提交时间、加密保存的 IP 和网络出口地区。编号、IP 和地区不公开，撤回后随投稿删除。</small>':'';
const apiPath=path=>local?'/api/'+path:'/api/book?path='+encodeURIComponent(path);
const photoSource=id=>window.projectNetwork?.preferred(apiPath('photo/'+id))||apiPath('photo/'+id);
const previewPath=id=>photoSource(id)+(mode==='live'?'&thumb=1':'');
if(!published){
 const write=document.createElement('button');
 write.className='glass write';
 write.dataset.act='write';
 write.setAttribute('aria-label','写回忆');
 write.append($('#openLive svg'),'写回忆');
 $('#openLive').replaceWith(write);
}
let archive;
async function readArchive(path){
 if(!archive){
  archive=fetch('./archive.json').then(r=>{
   if(!r.ok)throw Error('这次没有翻开回忆录，请重试。');
   return r.json();
  }).catch(error=>{archive=null;throw error});
 }
 const data=await archive;
 if(path==='counts')return Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]));
 if(path==='random'||path.startsWith('random/')){
  // 阅读版没有服务端，沿用互动版的规则：
  // 大类在全部话题（含食堂专题）里挑选，小类只挑当前话题；回复和班级等不参与。
  // 云端对应逻辑在 server/book-service.mjs 的 pickRandomMemory，修改时请两边一起看。
  const scope=path.startsWith('random/')?path.slice(7):'';
  const pool=[];
  for(const [board,items] of Object.entries(data)){
   if(board!=='food'&&!board.startsWith('t'))continue;
   if(scope&&board!==scope)continue;
   for(const item of items){
    if(typeof item.content==='string'&&item.content.trim()){
     pool.push({board,id:item.id,content:item.content,...(item.github?{github:item.github}:{}),...(item.signature?{signature:item.signature}:{}),stamp:item.stamp,photos:(item.photos||[]).map(({id,location})=>({id,location}))});
    }
   }
  }
  if(!pool.length)throw Error('暂时没有可随机阅读的内容。');
  return pool[Math.floor(Math.random()*pool.length)];
 }
 return data[path.slice(6)]||[];
}
function draft(parent,board){
 popup('写在这台设备上',`<form id="draft"><p>${boardTitle(boards[board],' · ')}</p>
 <textarea maxlength="2000" placeholder="从你还记得的那一刻写起……" aria-label="草稿"></textarea>
 <small>草稿只保存在当前浏览器，其他人看不到。每个话题和回复各存一份，清除网站数据后会丢失。</small>
 <p class="error" role="alert"></p><div class="bar"><button type="button" class="pale" id="erase">删除草稿</button><button type="submit" class="main">保存草稿</button></div></form>`);
 const form=$('#draft'),box=form.querySelector('textarea'),key=`xinhua-99:${board}:${parent||'thread'}`;
 const status=form.querySelector('.error');
 try{box.value=localStorage.getItem(key)||''}catch{status.textContent='浏览器禁止了本机存储，请先自行复制。'}
 box.focus();
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   if(box.value.trim())localStorage.setItem(key,box.value);else localStorage.removeItem(key);
   modal.close();alertUser(box.value.trim()?'草稿已保存在当前浏览器':'已清除本机草稿');
  }catch{status.textContent='无法保存，请先复制文字。'}
 };
 $('#erase').onclick=()=>{box.value='';form.requestSubmit()};
}
function photoGuide(){
 book.innerHTML=`<h2>建模投稿</h2><p class="sub">照片在互动版单独提交，仅供校园建模使用。</p>
 <div class="empty">${icon('photo')}<p>请为每张照片注明位置，避开人脸、证件和联系方式。</p>
 <a href="https://xinhua-rev.cn/#photos" class="main">去互动版投稿</a></div>`;
}
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const safe = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const picker = '<input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple>';
let route='', generation=0, records=[], toastTimer, jumpToPost=null;
let submissions=[], busy=false, randomTarget=null;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
function alertUser(message){
 $('#toast').textContent=message;
 $('#toast').classList.add('show');
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2900);
}
function popup(label,content,zoom=false){
 const step=modal.open;
 modal.classList.toggle('zoom',zoom);
 modal.innerHTML=`<div class="line"><h2 id="modalTitle">${safe(label)}</h2><button class="${zoom?'glass bubble':'round'}" data-act="close" aria-label="关闭">${icon('close')}</button></div>${content}`;
 modal.showModal();
 if(step&&!reduce.matches&&modal.animate){
  modal.animate([{opacity:.7,translate:'0 6px'},{opacity:1,translate:'0 0'}],
   {duration:200,easing:'ease-out'});
 }
}
// Only cache successful public text threads and counts, within this open tab.
// Never retain modeling submissions, photo data, admin requests or failed reads.
const recentReads=new Map();
function forgetReads(){
 for(const item of recentReads.values())clearTimeout(item.timer);
 recentReads.clear();
}
addEventListener('pagehide',forgetReads);
document.addEventListener('visibilitychange',()=>{if(document.hidden)forgetReads()});
async function api(url,method='GET',payload){
 if(method!=='GET'){
  forgetReads();
  try{return await send(url,method,payload)}
  finally{forgetReads()}
 }
 const counts=url==='counts';
 if(published||window.projectPreview||(!counts&&!/^board\/(?:food|[tc]\d+)$/.test(url)))return send(url,method);
 const old=recentReads.get(url);
 if(old&&old.until>performance.now())return old.result;
 if(old)clearTimeout(old.timer);
 if(recentReads.size>=5){
  const first=recentReads.keys().next().value;
  clearTimeout(recentReads.get(first).timer);
  recentReads.delete(first);
 }
 const ttl=counts?20000:8000;
 const item={until:performance.now()+ttl};
 function drop(){
  if(recentReads.get(url)===item)recentReads.delete(url);
  clearTimeout(item.timer);
 }
 item.timer=setTimeout(drop,ttl);
 item.result=send(url,method).then(data=>{
  if(!data||data.archiveOnly)drop();
  return data;
 },error=>{drop();throw error});
 recentReads.set(url,item);
 return item.result;
}
async function send(url,method,payload){
 if(method!=='GET'&&window.projectPreview)throw Error('预览模式不会提交或撤回内容。');
 if(published)return readArchive(url);
 let res;
 try {
  res=await (window.projectNetwork?.request||fetch)(apiPath(url),{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 } catch {throw Error('无法连接到回忆录，请检查网络后重试。')}
 if(res.status===413)throw Error('这组照片太大，请分批提交。');
 const data=await res.json().catch(()=>{throw Error('服务器暂时未响应，请重试。')});
 if(!res.ok)throw Error(data.error||'暂时无法完成，请重试');
 if(res.headers.get('X-Project99-Archive')==='1')Object.defineProperty(data,'archiveOnly',{value:true});
 return data;
}
const nav=$('nav'),lens=$('#lens'),tabs=$$('nav a');
lens.setAttribute('aria-hidden','true');
const labels=tabs.map(a=>{
 a.draggable=false;
 const span=document.createElement('span');
 span.dataset.label=a.textContent;
 lens.append(span);
 return span;
});
let drag=null,blockClick=false;
function positionLens(left,width){
 lens.style.setProperty('--left',left+'px');
 lens.style.width=width+'px';
}
let tabLayout;
function selectTab(measure=false){
 if(drag)return;
 const target=isYear(route)||boards[route]?.year?'classes':boards[route]?'topics':route;
 if(measure||!tabLayout){
  const origin=nav.getBoundingClientRect().left+nav.clientLeft;
  tabLayout=tabs.map(a=>{
   const rect=a.getBoundingClientRect();
   return {left:rect.left-origin,width:rect.width};
  });
  tabLayout.forEach(({left,width},i)=>{
   labels[i].style.left=left+'px';
   labels[i].style.width=width+'px';
  });
 }
 tabs.forEach((a,i)=>{
  if(a.hash==='#'+target){
   a.setAttribute('aria-current','page');
   positionLens(tabLayout[i].left,tabLayout[i].width);
  }else a.removeAttribute('aria-current');
 });
}
nav.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||drag)return;
 blockClick=false;
 const a=e.target.closest('a[aria-current]');
 if(!a||busy||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 const boxes=tabs.map(tab=>tab.getBoundingClientRect());
 const start=tabs.indexOf(a);
 const grab=(e.clientX-boxes[start].left)/boxes[start].width;
 // Keep the same point under the finger even as the pill changes width.
 const stops=boxes.map(b=>b.left+grab*b.width);
 drag={id:e.pointerId,type:e.pointerType,start,index:start,from:route,x:e.clientX,lastX:e.clientX,boxes,stops,
  origin:nav.getBoundingClientRect().left+nav.clientLeft};
 a.setPointerCapture(e.pointerId);
});
function showDragPage(index){
 const next=index===drag.start?drag.from:tabs[index].hash.slice(1);
 if(next===route)return;
 // Preserve the original form and search if dragged back.
 if(route===drag.from&&!book.hidden&&!book.querySelector(':scope > [role=status]')){
  drag.original={nodes:[...book.childNodes],records};
 }
 render(true,next);
}
function moveLens(){
 const {x,boxes,stops,origin}=drag;
 drag.frame=0;
 let i=0;
 while(i<stops.length-2&&x>stops[i+1])i++;
 const t=Math.max(0,Math.min(1,(x-stops[i])/(stops[i+1]-stops[i])));
 const a=boxes[i],b=boxes[i+1];
 // Expand only the clip, so the dark text stays exactly over the tab labels.
 const left=a.left+t*(b.left-a.left),width=a.width+t*(b.width-a.width);
 const pull=reduce.matches?0:Math.min(3,Math.abs(x-drag.lastX)*.14);
 drag.lastX=x;
 positionLens(left-origin-pull,width+pull*2);
 if(!reduce.matches)lens.style.setProperty('--glint',Math.max(0,Math.min(100,Math.round(100*(x-left)/width)))+'%');
 const index=x<(a.right+b.left)/2?i:i+1;
 if(index===drag.index)return;
 drag.index=index;
 clearTimeout(drag.timer);
 // Skip loading intermediate pages on a fast sweep across the whole bar.
 drag.timer=setTimeout(()=>showDragPage(index),80);
}
nav.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 if(!drag.active){
  if(Math.abs(e.clientX-drag.x)<4)return;
  drag.active=true;
  nav.classList.add('dragging');
 }
 drag.x=e.clientX;
 if(!drag.frame)drag.frame=requestAnimationFrame(moveLens);
});
function finishDrag(e,commit=false){
 if(!drag||(e&&drag.id!==e.pointerId))return;
 cancelAnimationFrame(drag.frame);
 if(drag.active&&commit){
  drag.x=e.clientX;
  moveLens();
 }
 clearTimeout(drag.timer);
 if(drag.active){
  blockClick=true;
  const index=commit?drag.index:drag.start;
  if(index!==drag.start)history.pushState(null,'',tabs[index].hash);
  showDragPage(index);
  if(index!==drag.start){
   scrollTo(0,0);
   tabs[index].focus({preventScroll:true});
  }
 }
 const {start,id,active,boxes}=drag;
 drag=null;
 nav.classList.remove('dragging');
 lens.style.removeProperty('--glint');
 if(tabs[start].hasPointerCapture(id))tabs[start].releasePointerCapture(id);
 if(active)selectTab(true);
 // Some touch browsers omit click after pointer capture. A tap in a
 // discussion should still lead back to its parent directory.
 else if(commit&&e.pointerType==='touch'&&(boards[route]||isYear(route))){
  const b=boxes[start];
  if(e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom){
   blockClick=true;
   location.hash=tabs[start].hash;
  }
 }
}
nav.addEventListener('contextmenu',e=>{if(drag?.type==='touch')e.preventDefault()});
nav.addEventListener('pointerup',e=>finishDrag(e,true));
nav.addEventListener('pointercancel',finishDrag);
nav.addEventListener('lostpointercapture',finishDrag);
nav.addEventListener('click',e=>{
 if(blockClick&&e.detail)e.preventDefault();
 blockClick=false;
},true);
window.addEventListener('blur',()=>finishDrag());
window.addEventListener('keydown',e=>{if(e.key==='Escape')finishDrag()});
function yearsPage(){
 book.innerHTML=`<h2>班级专区</h2><p class="sub">选择毕业年份，回到自己的班级。</p>
 <div class="years">${Object.entries(cohorts).map(([year,count])=>`<a class="yearFolder" href="#${year}">
  <span class="folio" aria-hidden="true"><i></i><i></i><i></i></span>
  <span class="folderFace"><strong>${pages[year]}</strong><span>${count} 个班级 ${icon('arrow')}</span></span>
 </a>`).join('')}</div>`;
}
function directory(group){
 const isClass=isYear(group),heading=pages[group];
 const rows=inGroup(group).map(([id,b])=>
  `<a class="row" href="#${id}" data-key="${b.year?b.name:id.slice(1)+' '+b.name+' '+b.hint}">
    ${isClass?`<b>${b.name}</b>`:`<i>${id==='food'?'※':id.slice(1).padStart(2,'0')}</i>${b.name}`}
    <small></small>${icon('chev')}</a>`).join('');
 const search=`<label class="search">${icon('search')}<input type="search" aria-label="查找分区" placeholder="${isClass?'找班级':'搜索话题'}"></label>`;
 const tools=isClass?search:`<div class="directoryTools">${search}<button type="button" class="pale" data-act="random" aria-haspopup="dialog" title="随机选一条" aria-label="随机选一条">${icon('shuffle')}随机选一条</button></div>`;
 book.innerHTML=`${isClass?`<a class="back" href="#classes">${icon('arrow')} 班级专区</a>`:''}<div class="line"><div><h2>${heading}</h2><p class="sub">${isClass?heading+'，回自己的班里坐坐。':'18 个话题和 1 个食堂专题，来自 2026 届新华同学的接龙。'}</p></div>
 ${tools}</div>
 <div class="directory ${isClass?'classes':''}">${rows}</div><p class="sub" id="none" hidden>没找到匹配的${isClass?'班级':'话题'}，换个词试试。</p>`;
 $('.search input').oninput=e=>{
  const word=e.target.value.toLowerCase().replace(/\s/g,'');
  for(const a of $$('.row'))a.hidden=!a.dataset.key.toLowerCase().replace(/\s/g,'').includes(word);
  $('#none').hidden=!!$('.row:not([hidden])');
 };
}
const date = new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
function byline(n){
 return (n.github?githubBadge(n.github):n.signature?'<bdi>'+safe(n.signature)+'</bdi>':'匿名')+(n.mine?' · 我':'');
}
function entry(n){
 const photos=n.photos.map(p=>`<figure><button data-act="zoom" data-id="${p.id}" aria-label="查看大图"><img loading="lazy" src="${previewPath(p.id)}" alt="${safe(p.location||'回忆配图')}"></button><figcaption>${safe(p.location)}</figcaption></figure>`).join('');
 const isPrivate=route==='photos';
 const estimate=n.replies.length?' style="--estimate:'+(96+n.replies.length*76)+'px"':'';
 return `<article class="entry" id="n${n.id}"${estimate}><div class="meta"><strong>${isPrivate?'仅供建模':byline(n)}</strong><time>${n.stamp==='archive'?'原文档':date.format(new Date(n.stamp))}</time>
 ${n.mine?`<button data-act="remove" data-id="${n.id}">撤回</button>`:''}
 ${!n.parent&&!isPrivate?`<button data-act="reply" data-id="${n.id}">${icon('reply')}${published?'写回复草稿':'回复'}</button>`:''}</div>
 ${n.content?`<p>${safe(n.content)}</p>`:''}${photos?`<div class="attachments">${photos}</div>`:''}
 ${n.replies.length?`<div class="answers">${n.replies.map(entry).join('')}</div>`:''}</article>`;
}
function randomMemoryBody(memory){
 const when=memory.stamp==='archive'?'原文档':date.format(new Date(memory.stamp));
 const photos=(memory.photos||[]).map(p=>`<figure><img loading="lazy" decoding="async" src="${previewPath(p.id)}" alt="${safe(p.location||'回忆配图')}"><figcaption>${safe(p.location)}</figcaption></figure>`).join('');
 return `<article class="entry">
  <div class="meta"><strong>${byline(memory)}</strong><time>${when}</time></div>
  <p>${safe(memory.content)}</p>${photos?`<div class="attachments">${photos}</div>`:''}
 </article>`;
}
async function openRandom(button){
 const inside=!!$('#randomMemory');
 const startedAt=route;
 button.disabled=true;
 try{
  const memory=await api(startedAt==='topics'?'random':'random/'+startedAt);
  // 只接受能直接显示的公开记录，避免异常响应破坏弹窗。
  if(route!==startedAt)return;
  if(!memory||!Object.hasOwn(boards,memory.board)||!Number.isSafeInteger(memory.id)||typeof memory.content!=='string'||!memory.content.trim()||typeof memory.stamp!=='string'){
   throw Error('暂时没有可随机阅读的内容。');
  }
  randomTarget={board:memory.board,id:memory.id};
  if(inside){
   if(modal.open&&$('#randomMemory'))$('#randomMemory').innerHTML=randomMemoryBody(memory);
  }else{
   // 等待期间如果用户已经打开了其他弹窗，就不要把它覆盖掉。
   if(document.querySelector('dialog[open]'))return;
   popup('随机选一条', `<div class="randomMemory" id="randomMemory">${randomMemoryBody(memory)}</div>
   <div class="actions randomActions"><button type="button" class="pale" data-act="randomJump">查看原评论</button><button type="button" class="main" data-act="random">${icon('shuffle')}再选一条</button></div>`);
  }
 }catch(error){
  if(route===startedAt&&(!inside||modal.open))alertUser(error.message);
 }finally{
  button.disabled=false;
 }
}
async function jumpToRandom(){
 const target=randomTarget;
 if(!target)return;
 jumpToPost=target;
 if(route!==target.board)location.hash=target.board;
 else await render(false);
}
function syncBackTop(){
 const button=$('#backToTop');
 if(button)button.hidden=scrollY<320;
}
function thread(){
 const {name,hint,year}=boards[route];
 const write=`<button class="main" data-act="writeHere">${icon('pen')}${published?'写草稿':'写回忆'}</button>`;
 const random=year?'':`<button class="randomInline" data-act="random" aria-haspopup="dialog" title="随机选一条" aria-label="随机选一条">${icon('shuffle')}随机选一条</button>`;
 const backTop=year?'':`<button type="button" id="backToTop" class="glass circle" data-act="backToTop" aria-label="回到顶端" title="回到顶端" hidden>${icon('arrowUp')}</button>`;
 book.innerHTML=`<div class="threadTop"><a href="#${year||'topics'}" class="back">${icon('arrow')} ${pages[year||'topics']}</a>
 <div class="threadActions">${random}
  <button data-act="settings" aria-haspopup="dialog">${icon('sliders')}网页设置</button>
 </div></div>
 <div class="line"><div><h2>${year?pages[year]+' ':''}<span>${name}</span></h2><p class="sub">${hint}</p></div>${records.length?write:''}</div>
 ${records.length?records.map(entry).join(''):`<div class="empty">${icon('pen')}<p>${published?(year&&year!=='y2026'?'去互动版查看班级留言，也可以先在这里写草稿。':'原文档的这一页还是空白。'):'这一页，等你写下第一句。'}</p>${write}</div>`}
 ${backTop}`;
 syncBackTop();
 if(records.length){
  const area=document.createElement('div');
  area.className='line tools';
  area.innerHTML=`<div class="sub" role="status"></div><label class="search">${icon('search')}<input type="search" placeholder="搜索正文、回复或署名" aria-label="搜索正文、回复或署名"></label>`;
  book.querySelector('.line').after(area);
  const box=area.querySelector('input'),status=area.querySelector('.sub');
  const list=records;
  const summary=list.length+' 条留言 · '+list.reduce((count,n)=>count+n.replies.length,0)+' 条回复';
  status.textContent=summary;
  let index,frame;
  function update(){
   frame=0;
   if(!area.isConnected)return;
   const input=box.value.trim().toLowerCase();
   // Build the index only for readers who search. Keep replies with their author.
   index??=list.map(item=>({
    el:document.getElementById('n'+item.id),
    text:[item,...item.replies].flatMap(n=>[n.content,n.signature,n.github?.name,n.github?.login]).join('\n').toLowerCase()
   }));
   const extra=new Set();
   if(input)for(const text of book.querySelectorAll('p[data-corrected]')){
    if(text.textContent.toLowerCase().includes(input))extra.add(text.closest('#book > .entry'));
   }
   let found=0;
   for(const {el,text} of index){
    const show=!input||text.includes(input)||extra.has(el);
    if(el.hidden===show)el.hidden=!show;
    if(show)found++;
   }
   status.textContent=input?'找到 '+found+' 组相关留言':summary;
  }
  box.oninput=()=>{if(!frame)frame=requestAnimationFrame(update)};
 }
}
let pageMotion;
function openPage(from){
 pageMotion?.cancel();
 if(!reduce.matches&&!drag&&book.animate){
  // Same order as the rail. Enter a thread to the left, back out to the right.
  const rank=key=>tabs.findIndex(a=>a.hash==='#'+(isYear(key)||boards[key]?.year?'classes':boards[key]?'topics':key));
  const depth=key=>boards[key]?2:isYear(key)?1:0;
  const dir=from&&from!=='home'?Math.sign(rank(route)-rank(from)||depth(route)-depth(from)):0;
  const start=dir?'translate3d('+dir*18+'px,0,0)':'translate3d(0,14px,0) scale(.988)';
  pageMotion=book.animate([{opacity:.45,transform:start},{opacity:1,transform:'none'}],
   {duration:330,easing:'cubic-bezier(.17,.84,.22,1)'});
 }
 if(!drag)queueMicrotask(()=>{if(!book.hidden&&!modal.open)book.focus({preventScroll:true})});
}
// Only animate the leading items of a new section, never recycled posts or drag previews.
function revealSection(){
 if(reduce.matches||drag||!book.animate)return;
 const list=book.querySelector('.years,.directory,.wallGrid')||book;
 let count=0;
 for(const item of list.children){
  if(list===book&&!item.matches('.entry,.empty,.wallEmpty,.drop'))continue;
  const folder=item.matches('.yearFolder');
  item.animate([{opacity:.25,translate:'0 '+(folder?16:8)+'px'},{opacity:1,translate:'0 0'}],
   {duration:folder?410:265,delay:count*(folder?54:22),easing:'cubic-bezier(.2,.82,.22,1)',fill:'backwards'});
  if(++count===6)break;
 }
}
function pendingPage(){
 const board=boards[route];
 const heading=board?boardTitle(board):pages[route];
 const parent=board?.year||'topics';
 // Display navigation immediately, even on a slow data connection.
 book.innerHTML=(board?`<div class="threadTop"><a href="#${parent}" class="back">${icon('arrow')} ${pages[parent]}</a></div>`:'')+
  '<h2>'+safe(heading)+'</h2>'+(board?'<p class="sub">'+safe(board.hint)+'</p>':'')+
  '<div role="status" class="pendingPage"><span>正在翻页…</span><i></i><i></i><i></i></div>';
}
// Match only public sections and numeric post IDs. Never turn a hash into an API path.
function logTarget(fragment){
 const match=/^(c\d+|t\d+|food|wall)\/post\/([1-9]\d{0,14})(?:\/photo\/([1-9]\d{0,14}))?$/.exec(fragment);
 if(!match||!(match[1]==='wall'||Object.hasOwn(boards,match[1])))return null;
 return {board:match[1],id:match[2],photo:match[3]};
}
function locateEntry(target,current){
 const node=document.getElementById('n'+target.id);
 if(!node||!book.contains(node)){
  const message=document.createElement('p');
  message.className='sub missingPost';
  message.setAttribute('role','status');
  message.textContent='这条内容已撤回、已下架或暂时不可见。';
  (book.querySelector('.line')||book.firstElementChild)?.after(message);
  return;
 }
 const ownPhoto=[...node.querySelectorAll('[data-act="zoom"],[data-act="wall-view"]')].find(button=>
  button.closest('article')===node&&(target.board==='wall'?wallPictures[button.dataset.id]?.id:Number(button.dataset.id))===Number(target.photo));
 node.tabIndex=-1;
 node.classList.add('locatedPost');
 // Allow pending page focus and the visual editor's text replacements to finish.
 requestAnimationFrame(()=>{
  if(current!==generation||!node.isConnected||drag)return;
  node.focus({preventScroll:true});
  const align=()=>{
   const area=node.getBoundingClientRect();
   node.scrollIntoView({block:area.height>innerHeight*.8?'start':'center',behavior:'instant'});
  };
  align();
  requestAnimationFrame(()=>{
   if(current!==generation||!node.isConnected||drag||modal.open)return;
   align();
   if(target.photo){
    if(ownPhoto)ownPhoto.click();
    else alertUser('这张照片已下架或暂时不可见。');
   }
  });
  setTimeout(()=>node.classList.remove('locatedPost'),5500);
 });
}
async function render(reset=true,next=location.hash.slice(1)){
 const current=++generation,from=route;
 const target=logTarget(next);
 if(target)next=target.board;
 route=Object.hasOwn(boards,next)||Object.hasOwn(pages,next)?next:'home';
 if(published&&$('#openLive'))$('#openLive').href='https://xinhua-rev.cn/#'+route;
 if(modal.open)modal.close();
 const index=route==='home';
 $('#home').hidden=!index;
 book.hidden=index;
 document.body.classList.toggle('inside',!index);
 document.title= index?title:`${boards[route]?boardTitle(boards[route]):pages[route]} · ${title}`;
 selectTab();
 if(reset&&!drag)scrollTo(0,0);
 if(index){pageMotion?.cancel();return}
 if(drag?.original&&route===drag.from){
  records=drag.original.records;
  book.replaceChildren(...drag.original.nodes);
  return;
 }
 const group=route==='topics'||isYear(route);
 if(reset){
  if(!group&&route!=='classes'&&!(published&&route==='wall'))pendingPage();
  openPage(from);
 }
 try{
  if(route==='classes'){yearsPage();if(reset)revealSection();return}
  if(route==='wall'&&published){wallPage([]);if(reset)revealSection();return}
  if(group){
   directory(route);
   if(reset)revealSection();
   const counts=await api('counts').catch(()=>null);
   if(generation!==current||!counts||counts.archiveOnly)return;
   for(const row of book.querySelectorAll('.directory a.row')){
    const count=counts[row.hash.slice(1)];
    row.querySelector('small').textContent=count?count+' 条':'';
   }
   return;
  }
  const data=await api('board/'+route);
  if(generation!==current)return;
  records=data;
  if(route==='wall')wallPage(records);
  else if(route==='photos')published?photoGuide():photosPage();
  else thread();
  if(reset&&!target&&!jumpToPost)revealSection();
  if(jumpToPost?.board===route){
   const node=$('#n'+jumpToPost.id);
   jumpToPost=null;
   node?.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});
  }
  else if(reset&&target&&!data.archiveOnly)locateEntry(target,current);
  if(mode==='live'&&data.archiveOnly){
   const notice=document.createElement('p');
   notice.className='sub';
   notice.textContent='云端连接超时，当前只显示原共享文档。';
   const retry=document.createElement('button');
   retry.dataset.act='retry';retry.className='pale';retry.textContent='重新加载投稿';
   notice.append(retry);
   (book.querySelector('.line')||book.firstElementChild)?.after(notice);
  }
 }catch(e){
  if(generation===current)book.innerHTML=`<p>${safe(e.message)}</p><button class="pale" data-act="retry">重新加载</button>`;
 }
}
async function fitBatch(files){
 if(!files.length)return files;
 const max=3880000;
 if(files.reduce((s,p)=>s+p.data.length,0)<=max)return files;
 const out=[];
 for(const photo of files){
  const bytes=Uint8Array.from(atob(photo.data.split(',')[1]),c=>c.charCodeAt(0));
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  const canvas=document.createElement('canvas');
  let data;
  try{
   for(let step=0;step<9;step++){
    const scale=.87**step;
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    data=canvas.toDataURL('image/jpeg',Math.max(.76,.88-step*.025));
    if(data.length<=max/files.length)break;
   }
  }finally{bitmap.close()}
  if(data.length>max/files.length)throw Error('这组照片太大，请分批提交。');
  out.push({...photo,data});
 }
 return out;
}
async function convert(files,limit,existing){
 if(existing+files.length>limit)throw Error(`每次最多选择 ${limit} 张`);
 const out=[];
 for(const file of files){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024)throw Error('请选择 25 MB 以内的 JPG、PNG 或 WebP 照片');
  let bitmap;
  try {bitmap=await createImageBitmap(file)}catch{throw Error('图片读取失败，请换张照片试试')}
  const ratio=Math.min(1,(limit===6?3200:2000)/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  out.push({data:canvas.toDataURL('image/jpeg',.9),location:''});
 }
 return out;
}
function fileEvents(form,button,items,limit,paint){
 const input=form.querySelector('[type=file]');
 const error=form.querySelector('.error');
 const send=form.querySelector('[type=submit]');
 button.onclick=()=>input.click();
 const add=async files=>{
  if(!files.length||button.disabled)return;
  error.textContent='';button.disabled=send.disabled=true;
  const status=form.querySelector('.progress');
  status.textContent='正在处理照片…';
  try{items.push(...await convert([...files],limit,items.length));paint()}
  catch(e){error.textContent=e.message}
  finally{status.textContent='';button.disabled=send.disabled=false;input.value=''}
 };
 input.onchange=()=>add(input.files);
 button.ondragover=e=>{e.preventDefault();button.classList.add('drag')};
 button.ondragleave=()=>button.classList.remove('drag');
 button.ondrop=e=>{e.preventDefault();button.classList.remove('drag');add(e.dataTransfer.files)};
}
function chooseDestination(step='start',draftState){
 const isClass=isYear(step);
 const back=step==='start'?'':isClass?'classes':'start';
 const menu=[
  ['classes','班级专区','按毕业届别和班级投稿','folder'],
  ['topics','回忆话题','18 个话题和食堂专题','pen'],
  ['wall','照片墙','分享可以公开展示的照片','photo']
 ];
 let options;
 if(step==='start')options=menu;
 else if(step==='classes')options=Object.entries(cohorts).map(([year,count])=>[year,pages[year],count+' 个班级','folder']);
 else options=inGroup(step).map(([id,b])=>[id,b.name]);
 const buttons=options.map(([key,name,note,symbol])=>`<button type="button" data-pick="${key}">
  ${symbol?`<i>${icon(symbol)}</i>`:''}<span>${name}${note?`<small>${note}</small>`:''}</span>${icon('chev')}</button>`).join('');
 popup(isClass?pages[step]+' · 选择班级':({start:'写回忆',classes:'选择毕业届别',topics:'选择回忆话题'})[step],
  `${back?`<button type="button" class="back" id="up">${icon('arrow')} ${isClass?'选择毕业届别':'选择投稿位置'}</button>`:''}
  <div class="choices ${isClass?'chooseClass':''}">${buttons}</div>`);
 modal.scrollTop=0;
 if(back)$('#up').onclick=()=>chooseDestination(back,draftState);
 $('.choices').onclick=e=>{
  const key=e.target.closest('[data-pick]')?.dataset.pick;
  if(!key)return;
  if(Object.hasOwn(boards,key)||key==='wall')compose(null,key,draftState);
  else chooseDestination(key,draftState);
 };
}
function compose(parent,board,state={}){
 const wall=board==='wall';
 if(published){
  if(wall)location.href='https://xinhua-rev.cn/#wall';
  else draft(parent,board);
  return;
 }
 refreshUser();
 const profile=githubUser?.profile;
 const reply=parent?records.find(n=>n.id===parent):null;
 const name=wall?'照片墙':(boards[board].year?'班级专区 · '+pages[boards[board].year]+' · ':'回忆话题 · ')+'<span>'+safe(boards[board].name)+'</span>';
 popup(reply?'回复回忆':wall?'投稿到照片墙':'写一段回忆',`<form id="editor">
 ${reply?`<blockquote>${safe((document.getElementById('n'+reply.id)?.querySelector(':scope > p')?.textContent||reply.content).slice(0,90)||'一张回忆配图')}</blockquote>`:`<button type="button" class="destination" id="changeBoard">${icon('arrow')}<span>${name}</span><small>更改</small></button>`}
 ${wall?`<button type="button" class="drop" id="add">${icon('photo')}选择或拖入照片<small>JPG、PNG、WebP · 最多 3 张</small></button>`:''}
 ${picker}<div class="thumbs"></div><small class="progress" role="status"></small>
 ${profile?'<label class="useGithub"><input type="checkbox" id="useGithub" checked>'+githubBadge(profile)+'<small>使用此身份</small></label>':''}
 <div class="signRow"><label class="signature">署名<input type="text" name="signature" maxlength="20" autocomplete="off" placeholder="选填，留空即匿名"></label>${liveSignIn&&!profile?'<button class="pale" id="loginInline" type="button">GitHub 登录</button>':''}</div>
 <textarea maxlength="2000" aria-label="${wall?'照片说明':'正文'}" placeholder="${reply?'想接着说些什么？':wall?'照片拍在哪里？有什么故事？（选填）':'从你还记得的那一刻写起……'}"></textarea>
 <div class="bar">${wall?'<small>说明将和照片一起展示</small>':`<button type="button" class="back" id="add">${icon('photo')}添加照片</button>`}<small id="counter"></small></div>
 ${wall?`<label class="check"><input type="checkbox" required>我有权公开分享这些照片，已征得出镜者同意，并确认在照片墙公开展示。</label><small>请避开正脸、姓名和联系方式。仅供校园复原的照片请去「建模投稿」。</small>`:local?'<small>内容仅对本机访客可见，请勿填写个人信息。</small>':'<small>文字、配图和所填署名将公开。建议用昵称，请隐去正脸及联系方式，确认有权分享。保留浏览器数据才能撤回。</small>'} ${privacyLink}
 ${privacyText}
 <div class="error" role="alert"></div><div class="bar"><small>${wall?'公开展示 · 最多 3 张':'最多 3 张配图'}</small><button type="submit" class="main">${reply?'匿名回复':wall?'发布到照片墙':'匿名发布'}</button></div></form>`);
 modal.scrollTop=0;
 const form=$('#editor'),field=form.querySelector('textarea'),items=state.items||[];
 const signature=form.elements.signature,send=form.querySelector('[type=submit]');
 const asGithub=$('#useGithub');
 if(asGithub){
  asGithub.checked=state.asGithub!==false;
  asGithub.onchange=()=>signature.oninput();
 }
 const draftState=()=>({text:field.value,items,signature:signature.value,asGithub:asGithub?.checked});
 if($('#loginInline'))$('#loginInline').onclick=()=>startVisitor($('#loginInline'),async()=>{
  if($('#add').disabled)throw Error('照片正在处理中，请稍候。');
  return {...draftState(),board,parent,items:await fitBatch(items)};
 });
 signature.value=state.signature||'';
 signature.oninput=()=>{
  form.querySelector('.signRow').hidden=!!asGithub?.checked;
  if(!busy)send.textContent=wall?'发布到照片墙':(asGithub?.checked||signature.value.trim()?'署名':'匿名')+(reply?'回复':'发布');
 };
 signature.oninput();
 field.value=state.text||'';
 field.oninput=()=>$('#counter').textContent=`${field.value.length} / 2000`;
 field.oninput();
 if(!reply)$('#changeBoard').onclick=()=>{
  if(!busy&&!$('#add').disabled)chooseDestination(wall?'start':boards[board].year||'topics',draftState());
 };
 if(!wall)field.focus();
 const paint=()=>{
  const tray=form.querySelector('.thumbs');
  tray.innerHTML=items.map((p,i)=>`<button type="button" aria-label="移除照片 ${i+1}"><img src="${p.data}" alt="配图">${icon('close')}</button>`).join('');
  [...tray.children].forEach((b,i)=>b.onclick=()=>{items.splice(i,1);paint()});
 };
 paint();
 fileEvents(form,$('#add'),items,3,paint);
 form.onsubmit=async e=>{
  e.preventDefault();
  if(wall&&!items.length){form.querySelector('.error').textContent='请至少选择一张照片。';return}
  if(!field.value.trim()&&!items.length){form.querySelector('.error').textContent='写几句话，或选一张照片。';field.focus();return}
  await save(form,{board,parent,content:field.value,...(asGithub?.checked?{githubToken:githubUser.token}:{signature:signature.value.trim()}),photos:items,publicWall:wall&&form.querySelector('[type=checkbox]').checked});
 };
}
let wallPictures=[];
function wallPage(notes){
 wallPictures=[];
 const cards=notes.map(n=>{
  const photos=n.photos.map(p=>{
   const index=wallPictures.push({id:p.id,caption:[n.content,n.signature&&'— '+n.signature].filter(Boolean).join(' ')})-1;
   return `<button data-act="wall-view" data-id="${index}" aria-label="查看照片 ${index+1}">${p.hidden?'<span class="hiddenPrint">已下架 · 仅自己可见</span>':''}<img src="${previewPath(p.id)}" alt="${safe(n.content.slice(0,80)||'校园照片')}" loading="lazy" decoding="async"></button>`;
  }).join('');
  return `<article id="n${n.id}" class="print"><div class="prints set${n.photos.length}">${photos}</div>
   ${n.content?`<p>${safe(n.content)}</p>`:''}<div class="meta"><strong>${byline(n)}</strong><time>${date.format(new Date(n.stamp))}</time>${n.mine?`<button data-act="remove" data-id="${n.id}">撤回</button>`:''}</div></article>`;
 }).join('');
 const post=`<button class="main" data-act="wall-post">${icon('photo')}${published?'去互动版看照片':'投稿照片'}</button>`;
 book.innerHTML=`<div class="line"><div><h2>照片墙</h2><p class="sub">${published?'公开照片在互动版浏览和投稿。':'这里的照片公开可见。建模投稿不会出现在这里。'}</p></div>${cards?post:''}</div>
 ${cards?`<div class="wallGrid">${cards}</div>`:`<div class="wallEmpty"><span class="polaroid" aria-hidden="true"></span><h3>${published?'翻开校园相册':'留下第一张校园照片'}</h3>${post}</div>`}`;
}
function viewWall(index){
 if(!wallPictures[index])return;
 popup('照片墙',`<div class="viewer"><img alt="校园照片"><div class="viewerBar">
 <button class="glass bubble" aria-label="上一张" id="previous">${icon('chev')}</button>
 <span role="status"></span><button class="glass bubble" aria-label="下一张" id="nextPhoto">${icon('chev')}</button></div><p></p></div>`,true);
 const viewer=$('.viewer'),image=viewer.querySelector('img'),total=wallPictures.length;
 function show(delta){
  index=(index+delta+total)%total;
  const photo=wallPictures[index];
  image.style.setProperty('--slide',delta*24+'px');
  image.src=photoSource(photo.id);
  viewer.querySelector('p').textContent=photo.caption;
  viewer.querySelector('[role=status]').textContent=`${index+1} / ${total}`;
 }
 show(0);
 $('.viewerBar').hidden=total<2;
 $('#previous').onclick=()=>show(-1);
 $('#nextPhoto').onclick=()=>show(1);
 let start;
 image.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
 image.ontouchend=e=>{
  if(!start)return;
  const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
  if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))show(dx<0?1:-1);
  start=null;
 };
}
modal.addEventListener('keydown',e=>{
 if(!$('.viewer'))return;
 if(e.key==='ArrowLeft')$('#previous').click();
 if(e.key==='ArrowRight')$('#nextPhoto').click();
});
function photosPage(){
 book.innerHTML=`<div class="line"><div><h2>建模投稿</h2><p class="sub">照片仅交给校园建模者，不上照片墙。请写清每张照片的位置和朝向。</p></div></div>
 <form id="photosForm"><button type="button" class="drop">${icon('photo')}选择或拖入照片<small>JPG、PNG、WebP · 每次最多 6 张，单张 25 MB 以内</small></button>${picker}
 <div id="uploads"></div><small class="progress" role="status"></small>
 <label class="check"><input type="checkbox" required>我有权提交这些照片，同意仅用于校园建模，不公开展示。</label>
 ${privacyText}
 <div class="bar"><small>请避开正脸、证件、联系方式和敏感区域。 ${privacyLink}</small><button type="submit" class="main">匿名提交</button></div>
 <div class="error" role="alert"></div></form>
 <h3 class="mine">我的投稿</h3>
 <p class="sub">${local?'照片仅保存在本机。':'照片仅供建模者使用。'}你可在当前浏览器查看和撤回，清除浏览器数据后将失去撤回权限。</p>
 <div id="submitted">${records.map(entry).join('')||'<p class="sub">还没有提交过照片。</p>'}</div>`;
 const form=$('#photosForm'),uploads=$('#uploads');
 const paint=()=>{
  uploads.innerHTML=submissions.map((p,i)=>`<div class="upload"><img src="${p.data}" alt="照片 ${i+1}"><label>照片 ${i+1} 的位置<input required maxlength="120" placeholder="如：教学楼天井，朝向架空廊" value="${safe(p.location)}"></label><button type="button" class="round" aria-label="移除照片">${icon('close')}</button></div>`).join('');
  [...uploads.children].forEach((row,i)=>{
   row.querySelector('input').oninput=e=>submissions[i].location=e.target.value;
   row.querySelector('button').onclick=()=>{submissions.splice(i,1);paint()};
  });
 };
 paint();
 fileEvents(form,$('.drop'),submissions,6,paint);
 form.onsubmit=e=>{
  e.preventDefault();
  const error=form.querySelector('.error');
  if(!submissions.length){error.textContent='请先选择照片。';return}
  if(submissions.some(p=>!p.location.trim())){error.textContent='每张照片都需要填写位置。';return}
  save(form,{board:'photos',photos:submissions,permission:form.querySelector('[type=checkbox]').checked});
 };
}
async function save(form,payload){
 if(busy)return;
 busy=true;
 const button=form.querySelector('[type=submit]'),old=button.textContent;
 button.textContent='正在保存…';
 button.disabled=true;
 try{
  const photos=local?payload.photos:await fitBatch(payload.photos);
  const {id}=await api('notes','POST',{...payload,photos,...(mode==='live'?{auditNotice:'submission'}:{})});
  if(payload.board==='photos')submissions=[];
  modal.close();
  jumpToPost={board:payload.board,id};
  if(route!==payload.board)location.hash=payload.board;
  else await render(false);
  alertUser(payload.board==='photos'?'已提交，仅供建模':'已'+(payload.githubToken||payload.signature?'署名':'匿名')+(payload.parent?'回复':'发布'));
 } catch(e){form.querySelector('.error').textContent=e.message}
 finally{busy=false;button.disabled=false;button.textContent=old}
}
function removeEntry(id){
 const record=records.find(n=>n.id===id);
 const message=route==='wall'?'本次投稿的照片和说明会一起从照片墙撤下。':route==='photos'?'这一批照片和位置说明将一起删除。':record?.replies.length?'这条回忆下的回复也会一起删除。':'撤回后无法恢复。';
 popup('确定撤回吗？',`<p>${message}</p><div class="error" role="alert"></div><div class="actions"><button data-act="close" class="pale">取消</button><button class="main" id="confirm">确认撤回</button></div>`);
 $('#confirm').onclick=async()=>{
  try{await api('notes/'+id,'DELETE');modal.close();await render(false);alertUser('已撤回')}
  catch(e){$('#modal .error').textContent=e.message}
 };
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-act]');
 if(!trigger||busy)return;
 const id=Number(trigger.dataset.id);
 switch(trigger.dataset.act){
  case 'privacy':{
   const text=trigger.closest('form').querySelector('.privacyText');
   text.hidden=!text.hidden;
   trigger.setAttribute('aria-expanded',String(!text.hidden));
   break;
  }
  case 'about':
   popup(title,`<p>天津市新华中学的非官方回忆录。原文档收录了 2026 届同学写下的 18 个话题、食堂专题和 13 个班的文字记录。班级专区现已开放 2026、2027 和 2028 届。部分姓名和联系方式已做隐去处理。</p><p>${published?'这是公开阅读版，草稿仅保存在当前浏览器，暂不接收新投稿。':local?'本机体验版，投稿仅保存在本机。':'新留言和回复对访客公开，照片投稿单独交给建模者。'}请只分享自己的故事，替同学保管好隐私。</p><small>由 <a href="https://github.com/Foamfish01" target="_blank" rel="noopener noreferrer">Foamfish01</a> 创建。封面基于 <a href="https://github.com/Foamfish01/Xinhua-Rebuild" target="_blank" rel="noopener noreferrer">Xinhua-Rebuild</a> 的新华楼模型创作，采用 AI 绘制，按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> 分享。</small>`);
   break;
  case 'random':openRandom(trigger);break;
  case 'randomJump':jumpToRandom();break;
  case 'backToTop':scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});break;
  case 'retry':forgetReads();render();break;
  case 'close':modal.close();break;
  case 'writeHere':if(Object.hasOwn(boards,route))compose(null,route);break;
  case 'write':chooseDestination();break;
  case 'wall-post':compose(null,'wall');break;
  case 'wall-view':viewWall(id);break;
  case 'reply':compose(id,route);break;
  case 'remove':removeEntry(id);break;
  case 'zoom':popup(trigger.querySelector('img').alt,`<img alt="照片大图" src="${photoSource(id)}">`,true);break;
 }
});
modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
modal.addEventListener('click',e=>{
 if(e.target!==modal||busy||$('#editor'))return;
 const b=modal.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
});
const scenery=$('#view img'),lights=$('#light');
// Three small normal maps bend the backdrop at the rim, never the text.
// Reuse them across controls and sizes. No image capture or per-frame canvas.
function installRefraction(){
 const defs=$('svg.icons defs');
 if(!defs||defs.querySelector('#glass-rail')||document.documentElement.dataset.surface!=='clear'||
    !window.CSS?.supports('backdrop-filter','url("#rim") blur(2px)')||matchMedia('(forced-colors: active)').matches)return;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return;
 const svg=(name,attrs)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  return node;
 };
 const h=48,r=h/2;
 for(const [name,w,scale] of [['orb',48,18],['pill',148,22],['rail',432,26]]){
  const map=ctx.createImageData(w,h);
  for(let y=0;y<h;y++){
   for(let x=0;x<w;x++){
    // Vector from the capsule's central segment to this pixel.
    const u=x+.5,v=y+.5-r,dx=u-Math.max(r,Math.min(w-r,u));
    const length=Math.hypot(dx,v),depth=Math.max(0,r-length);
    // The curved edge samples inward, flattening smoothly over the centre.
    const slope=-126*Math.max(0,1-depth/10)**2/(length||1);
    const p=(y*w+x)*4;
    map.data[p]=128+dx*slope;
    map.data[p+1]=128+v*slope;
    map.data[p+3]=255;
   }
  }
  canvas.width=w;canvas.height=h;
  ctx.putImageData(map,0,0);
  const id='glass-'+name,area={x:0,y:0,width:'100%',height:'100%'};
  const filter=svg('filter',{id,...area,'color-interpolation-filters':'sRGB'});
  filter.append(svg('feImage',{...area,href:canvas.toDataURL(),preserveAspectRatio:'none',result:'normals'}),
   svg('feDisplacementMap',{in:'SourceGraphic',in2:'normals',scale,xChannelSelector:'R',yChannelSelector:'G'}));
  defs.append(filter);
  document.documentElement.style.setProperty('--'+id,'url("#'+id+'")');
 }
}
let pointer=null,raf=0,lastFrame=0,x=0,y=0;
function move(now){
 raf=0;
 const sample=pointer;
 pointer=null;
 if(reduce.matches||document.hidden||drag)return;
 const paused=modal.open||$('#preferences').open||$('#musicRoom')?.open;
 // Read geometry once per frame, then update only the two visible effects.
 const b=sample?.glass?.getBoundingClientRect();
 const parallax=!paused&&route==='home'&&document.documentElement.dataset.surface!=='lite';
 if(sample&&parallax){
  targetX=(innerWidth/2-sample.x)*.012;
  targetY=(innerHeight/2-sample.y)*.012;
 }
 if(b){
  sample.glass.style.setProperty('--x',(sample.x-b.left)+'px');
  sample.glass.style.setProperty('--y',(sample.y-b.top)+'px');
 }
 if(!parallax)return;
 const elapsed=lastFrame?Math.min(48,now-lastFrame):16;
 lastFrame=now;
 const factor=1-Math.exp(-elapsed/135);
 x+=(targetX-x)*factor;
 y+=(targetY-y)*factor;
 scenery.style.setProperty('--px',x.toFixed(2)+'px');
 scenery.style.setProperty('--py',y.toFixed(2)+'px');
 if(Math.abs(targetX-x)+Math.abs(targetY-y)>.06)raf=requestAnimationFrame(move);
 else lastFrame=0;
}
let targetX=0,targetY=0;
document.addEventListener('pointermove',e=>{
 if(e.pointerType!=='mouse'||reduce.matches||drag)return;
 aimLight(e);
},{passive:true});
function aimLight(e){
 const glass=e.target.closest('.glass,.folderFace,.main,.pale,.round,.choices button,.destination');
 if(!glass&&(route!=='home'||document.documentElement.dataset.surface==='lite'||modal.open||$('#preferences').open||$('#musicRoom')?.open))return;
 pointer={x:e.clientX,y:e.clientY,glass};
 if(!raf)raf=requestAnimationFrame(move);
}
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary&&!reduce.matches&&!drag&&e.target.closest('button,a'))aimLight(e);
},{passive:true});
function ambient(){
 lights.replaceChildren();
 if(reduce.matches||document.documentElement.dataset.surface==='lite'){
  if(reduce.matches)pageMotion?.cancel();
  cancelAnimationFrame(raf);
  pointer=null;
  raf=x=y=targetX=targetY=lastFrame=0;
  scenery.style.removeProperty('--px');
  scenery.style.removeProperty('--py');
  return;
 }
 const dots=document.createDocumentFragment();
 const count=matchMedia('(pointer:coarse)').matches?9:16;
 for(let i=0;i<count;i++){
  const s=document.createElement('i'),size=1+Math.random()*2;
  s.style.cssText=`left:${Math.random()*54}%;top:${15+Math.random()*76}%;width:${size}px;height:${size}px;animation-delay:-${Math.random()*20}s;animation-duration:${7+Math.random()*9}s`;
  dots.append(s);
 }
 lights.append(dots);
}
reduce.addEventListener?.('change',ambient);
addEventListener('hashchange',()=>{finishDrag();render()});
addEventListener('scroll',syncBackTop,{passive:true});
let measureFrame=0;
function queueMeasurement(){
 if(!measureFrame)measureFrame=requestAnimationFrame(()=>{measureFrame=0;selectTab(true)});
}
addEventListener('resize',()=>{if(drag)finishDrag();queueMeasurement()});
if('ResizeObserver' in window){
 const observer=new ResizeObserver(queueMeasurement);
 for(const el of [nav,...tabs])observer.observe(el);
}
document.fonts.ready.then(queueMeasurement);
// GitHub sign-in is optional and never grants administrative permissions.
const visitorSession='p99.github.session.v1',visitorFlow='p99.github.return.v1';
let githubUser=null;
const liveSignIn=mode==='live'&&!!window.projectNetwork?.photo&&!window.projectPreview;
function githubAvatar(id){
 return '<img class="ghAvatar" loading="lazy" referrerpolicy="no-referrer" alt="" src="https://avatars.githubusercontent.com/u/'+Number(id)+'?s=72&amp;v=4">';
}
function githubBadge(profile){
 return '<span class="ghAuthor" title="GitHub · @'+safe(profile.login)+'">'+githubAvatar(profile.id)+'<bdi>'+safe(profile.name)+'</bdi><small>GitHub</small></span>';
}
function refreshUser(){
 const account=$('#visitorAccount');
 if(!account)return;
 if(githubUser?.expires<=Date.now())githubUser=null;
 const profile=githubUser?.profile;
 account.innerHTML=profile?githubAvatar(profile.id):$('.repoLink svg').outerHTML+'<span>登录</span>';
 account.title=profile?'GitHub · '+profile.name+'，点击退出':'使用 GitHub 登录';
 account.setAttribute('aria-label',account.title);
 account.classList.toggle('signed',!!profile);
}
async function startVisitor(button,editor){
 if(button.disabled||busy||!liveSignIn)return;
 if(!editor&&submissions.length){alertUser('先完成建模投稿，避免丢失已选照片。');return}
 button.disabled=true;
 try{
  const data=await api('visitorLogin','POST',{action:'begin'});
  if(new URL(data.url).origin!=='https://github.com')throw Error('授权地址异常。');
  const draft=editor?await editor():null;
  try{sessionStorage.setItem(visitorFlow,JSON.stringify({state:data.state,route,draft,time:Date.now()}))}
  catch{throw Error('浏览器无法暂存当前草稿，请保存内容后从页面顶部登录。')}
  location.assign(data.url);
 }catch(e){
  const error=editor&&$('#editor .error');
  if(error)error.textContent=e.message;else alertUser(e.message);
  button.disabled=false;
 }
}
async function openBook(){
 if(!liveSignIn&&!window.projectPreview){await render();return}
 const account=document.createElement('button');
 account.id='visitorAccount';
 account.className='glass';
 const wrap=document.createElement('div');
 wrap.className='headerActions';
 const write=$('header .write');
 write.before(wrap);wrap.append(account,write);
 if(window.projectPreview){refreshUser();await render();return}
 try{
  const saved=JSON.parse(sessionStorage.getItem(visitorSession));
  if(saved?.expires>Date.now()&&saved?.token&&saved?.profile?.login)githubUser=saved;
 }catch{}
 account.onclick=()=>{
  refreshUser();
  if(!githubUser)return startVisitor(account);
  if(confirm('退出 GitHub 登录？已发布的署名会保留。')){
   githubUser=null;
   try{sessionStorage.removeItem(visitorSession)}catch{}
   refreshUser();alertUser('已退出 GitHub 登录');
  }
 };
 refreshUser();
 const query=new URLSearchParams(location.search);
 if(!query.has('code')&&!query.has('error')){await render();return}
 history.replaceState(null,'',location.pathname);
 let flow;
 try{flow=JSON.parse(sessionStorage.getItem(visitorFlow));sessionStorage.removeItem(visitorFlow)}catch{}
 if(!flow||flow.state!==query.get('state')||Date.now()-flow.time>600000){
  await render();alertUser('授权已过期，请重新登录。');return;
 }
 history.replaceState(null,'',location.pathname+'#'+flow.route);
 account.disabled=true;
 const ready=render();
 let message;
 try{
  if(!query.get('code'))throw Error('已取消 GitHub 登录。');
  const data=await api('visitorLogin','POST',{action:'finish',code:query.get('code'),state:flow.state});
  sessionStorage.setItem(visitorSession,JSON.stringify(data));
  githubUser=data;message='已登录 GitHub · '+data.profile.name;
 }catch(e){message=e.message}
 account.disabled=false;refreshUser();
 await ready;
 const d=flow.draft;
 if(d&&(Object.hasOwn(boards,d.board)||d.board==='wall')){
  if(!d.parent||records.some(n=>n.id===d.parent))compose(d.parent,d.board,d);
  else{popup('回复草稿','<p>未能打开原留言，请先复制草稿。</p><textarea readonly></textarea>');$('#modal textarea').value=d.text}
 }
 alertUser(message);
}
openBook();
