'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const book = $('#book'), modal = $('#modal');
const title = '留在马场道99号的回忆';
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
const classes = Array.from({length:13},(_,i)=>[`${i+1} 班`,`2026 届 ${i+1} 班，给那间熟悉的教室留句话吧。`]);
const boards = Object.fromEntries([prompts,classes].flatMap((group,k)=>group.map(([name,hint],i)=>[`${k?'c':'t'}${i+1}`,{name,hint}])));
boards.food={name:'食堂最好吃的饭',hint:'从文档开头的食堂专题，找找那一口熟悉的味道。'};
const published=document.documentElement.hasAttribute('data-archive');
let archive;
async function readArchive(path){
 if(!archive){
  const r=await fetch('./archive.json');
  if(!r.ok)throw Error('这次没有翻开回忆录，请重试。');
  archive=await r.json();
 }
 if(path==='counts')return Object.fromEntries(Object.entries(archive).map(([k,v])=>[k,v.length]));
 return archive[path.slice(6)]||[];
}
function draft(parent){
 const options=Object.entries(boards).map(([key,b])=>`<option value="${key}" ${key===route?'selected':''}>${b.name}</option>`).join('');
 popup('写在这台设备上',`<form id="draft"><select aria-label="选择话题或班级" ${parent?'disabled':''}>${options}</select>
 <textarea maxlength="2000" placeholder="从你还记得的那一刻写起……" aria-label="草稿"></textarea>
 <small>草稿只保存在当前浏览器，其他人看不到。每个话题和回复各存一份，清除网站数据后会丢失。</small>
 <p class="error" role="alert"></p><div class="bar"><button type="button" class="pale" id="erase">删除草稿</button><button type="submit" class="main">保存草稿</button></div></form>`);
 const form=$('#draft'),box=form.querySelector('textarea'),pick=form.querySelector('select');
 const key=()=>`xinhua-99:${pick.value}:${parent||'thread'}`;
 const status=form.querySelector('.error');
 const load=()=>{try{box.value=localStorage.getItem(key())||''}catch{status.textContent='浏览器禁止了本机存储，请先自行复制。'}};
 load();box.focus();
 let was=pick.value;
 pick.onchange=()=>{
  const next=pick.value;
  pick.value=was;
  if(box.value.trim()&&!store())return;
  was=next;pick.value=next;load();
 };
 function store(){
  try{if(box.value.trim())localStorage.setItem(key(),box.value);else localStorage.removeItem(key());return true}
  catch{status.textContent='无法保存，请先复制文字。';return false}
 }
 form.onsubmit=e=>{e.preventDefault();if(store()){modal.close();alertUser(box.value.trim()?'草稿已保存在当前浏览器':'已清除本机草稿')}};
 $('#erase').onclick=()=>{box.value='';if(store()){modal.close();alertUser('已删除本机草稿')}};
}
function photoGuide(){
 book.innerHTML=`<h2>校园照片投稿</h2><p class="sub">照片在互动版单独提交，仅供校园建模使用。</p>
 <div class="empty">${icon('photo')}<p>请为每张照片注明位置，避开人脸、证件和联系方式。</p>
 <a href="https://xinhua-memories.vercel.app/#photos" class="main">去互动版投稿</a></div>`;
}
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const safe = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const picker = '<input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple>';
let route='', generation=0, records=[], toastTimer;
let submissions=[], busy=false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
function alertUser(message){
 $('#toast').textContent=message;
 $('#toast').classList.add('show');
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2900);
}
function popup(label,content,zoom=false){
 modal.classList.toggle('zoom',zoom);
 modal.innerHTML=`<div class="line"><h2 id="modalTitle">${safe(label)}</h2><button class="round" data-act="close" aria-label="关闭">${icon('close')}</button></div>${content}`;
 modal.showModal();
}
async function api(url,method='GET',payload){
 if(published)return readArchive(url);
 let res;
 try {
  res=await fetch('/api/'+url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 } catch {throw Error('未连接到本机服务，请检查后重试')}
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'暂时无法完成，请重试');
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
function selectTab(){
 if(drag)return;
 const target=boards[route]?(route.startsWith('c')?'classes':'topics'):route;
 const origin=nav.getBoundingClientRect().left+nav.clientLeft;
 const rects=tabs.map(a=>a.getBoundingClientRect());
 tabs.forEach((a,i)=>{
  const left=rects[i].left-origin,width=rects[i].width;
  labels[i].style.left=left+'px';
  labels[i].style.width=width+'px';
  if(a.hash==='#'+target){
   a.setAttribute('aria-current','page');
   positionLens(left,width);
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
 drag={id:e.pointerId,type:e.pointerType,start,index:start,from:route,x:e.clientX,boxes,stops,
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
 positionLens(a.left-origin+t*(b.left-a.left),a.width+t*(b.width-a.width));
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
 if(tabs[start].hasPointerCapture(id))tabs[start].releasePointerCapture(id);
 if(active)selectTab();
 // Some touch browsers omit click after pointer capture. A tap in a
 // discussion should still lead back to its parent directory.
 else if(commit&&e.pointerType==='touch'&&boards[route]){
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
function directory(isClass,counts){
 const key=isClass?'c':'t';
 const heading=isClass?'班级专区':'回忆话题';
 const rows=Object.entries(boards).filter(([id])=>id[0]===key||(!isClass&&id==='food')).map(([id,b])=>
  `<a class="row" href="#${id}" data-key="${id.slice(1)} ${b.name} ${b.hint}">
    ${isClass?`<b>${b.name}</b>`:`<i>${id==='food'?'※':id.slice(1).padStart(2,'0')}</i>${b.name}`}
    <small>${counts[id]?counts[id]+' 条':''}</small>${icon('chev')}</a>`).join('');
 book.innerHTML=`<div class="line"><div><h2>${heading}</h2><p class="sub">${isClass?'2026 届，回自己的班里坐坐。':'18 个话题和 1 个食堂专题，来自 2026 届新华同学的接龙。'}</p></div>
 <label class="search">${icon('search')}<input type="search" aria-label="查找分区" placeholder="${isClass?'找班级':'搜索话题'}"></label></div>
 <div class="directory ${isClass?'classes':''}">${rows}</div><p class="sub" id="none" hidden>没找到匹配的${isClass?'班级':'话题'}，换个词试试。</p>`;
 $('.search input').oninput=e=>{
  const word=e.target.value.toLowerCase().replace(/\s/g,'');
  for(const a of $$('.row'))a.hidden=!a.dataset.key.toLowerCase().replace(/\s/g,'').includes(word);
  $('#none').hidden=!!$('.row:not([hidden])');
 };
}
const date = new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
function entry(n){
 const photos=n.photos.map(p=>`<figure><button data-act="zoom" data-id="${p.id}" aria-label="查看大图"><img loading="lazy" src="/api/photo/${p.id}" alt="${safe(p.location||'回忆配图')}"></button><figcaption>${safe(p.location)}</figcaption></figure>`).join('');
 const isPrivate=route==='photos';
 return `<article class="entry" id="n${n.id}"><div class="meta"><strong>${isPrivate?'仅供建模':n.mine?'匿名 · 我':'匿名'}</strong><time>${n.stamp==='archive'?'原文档':date.format(new Date(n.stamp))}</time>
 ${n.mine?`<button data-act="remove" data-id="${n.id}">撤回</button>`:''}
 ${!n.parent&&!isPrivate?`<button data-act="reply" data-id="${n.id}">${icon('reply')}${published?'写回复草稿':'回复'}</button>`:''}</div>
 ${n.content?`<p>${safe(n.content)}</p>`:''}${photos?`<div class="attachments">${photos}</div>`:''}
 ${n.replies.length?`<div class="answers">${n.replies.map(entry).join('')}</div>`:''}</article>`;
}
function thread(){
 const {name,hint}=boards[route],room=route[0]==='c';
 const write=`<button class="main" data-act="write">${icon('pen')}${published?'写草稿':'写回忆'}</button>`;
 book.innerHTML=`<a href="#${room?'classes':'topics'}" class="back">${icon('arrow')} ${room?'班级专区':'回忆话题'}</a>
 <div class="line"><div><h2>${room?'2026 届 ':''}${name}</h2><p class="sub">${hint}</p></div>${records.length?write:''}</div>
 ${records.length?records.map(entry).join(''):`<div class="empty">${icon('pen')}<p>${published?'原文档的这一页还是空白。':'这一页，等你写下第一句。'}</p>${write}</div>`}`;
 if(records.length){
  const area=document.createElement('div');
  area.className='line tools';
  area.innerHTML=`<div class="sub" role="status"></div><label class="search">${icon('search')}<input type="search" placeholder="搜索本页留言和回复" aria-label="搜索本页留言和回复"></label>`;
  book.querySelector('.line').after(area);
  const update=()=>{
   const input=area.querySelector('input').value.trim().toLowerCase();
   let found=0, replies=0;
   for(const item of records){
    const all=[item,...item.replies];
    const show=all.some(n=>n.content.toLowerCase().includes(input));
    $('#n'+item.id).hidden=!show;
    if(show){found++;replies+=item.replies.length}
   }
   area.querySelector('.sub').textContent=input?`找到 ${found} 组相关留言`:`${found} 条留言 · ${replies} 条回复`;
  };
  area.querySelector('input').oninput=update;
  update();
 }
}
async function render(reset=true,next=location.hash.slice(1)){
 const current=++generation;
 route=Object.hasOwn(boards,next)||['topics','classes','photos'].includes(next)?next:'home';
 if(published&&$('#openLive'))$('#openLive').href='https://xinhua-memories.vercel.app/#'+route;
 if(modal.open)modal.close();
 const index=route==='home';
 focusMode(false);
 $('#home').hidden=!index;
 book.hidden=index;
 document.body.classList.toggle('inside',!index);
 document.title= index?title:`${boards[route]?.name||({topics:'回忆话题',classes:'班级专区',photos:'照片投稿'})[route]} · ${title}`;
 selectTab();
 if(reset&&!drag)scrollTo(0,0);
 if(index)return;
 if(drag?.original&&route===drag.from){
  records=drag.original.records;
  book.replaceChildren(...drag.original.nodes);
  return;
 }
 if(reset){
  book.classList.remove('reveal');
  const heading={topics:'回忆话题',classes:'班级专区',photos:'校园照片投稿'}[route];
  book.innerHTML=(drag&&heading?'<h2>'+heading+'</h2>':'')+'<p role="status">正在翻页…</p>';
  if(!drag)book.focus({preventScroll:true});
  void book.offsetWidth;
  book.classList.add('reveal');
 }
 try{
  const group=['topics','classes'].includes(route);
  const data=await (group&&drag?(drag.counts??=api('counts')):api(group?'counts':'board/'+route));
  if(generation!==current)return;
  if(group)return directory(route==='classes',data);
  records=data;
  if(route==='photos')published?photoGuide():photosPage();
  else thread();
 }catch(e){
  if(generation===current)book.innerHTML=`<p>${safe(e.message)}</p><button class="pale" data-act="retry">重新加载</button>`;
 }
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
function compose(parent){
 if(published)return draft(parent);
 const reply=records.find(n=>n.id===parent);
 const options=Object.entries(boards).map(([key,b])=>`<option value="${key}" ${key===route?'selected':''}>${key==='food'?'专题':key[0]==='c'?'2026 届':'话题 '+key.slice(1)} · ${b.name}</option>`).join('');
 popup(reply?'匿名回复':'写一段回忆',`<form id="editor">
 ${reply?`<blockquote>${safe(reply.content.slice(0,90)||'一张回忆配图')}</blockquote>`:`<select aria-label="选择话题或班级" required><option value="">选择话题或班级</option>${options}</select>`}
 <textarea maxlength="2000" aria-label="正文" placeholder="${reply?'想接着说些什么？':'从你还记得的那一刻写起……'}"></textarea>
 <div class="bar"><button type="button" class="back" id="add">${icon('photo')}添加照片</button>${picker}<small id="counter">0 / 2000</small></div>
 <div class="thumbs"></div><small class="progress" role="status"></small>
 <small>匿名内容和配图对本机访客可见。请隐去姓名、正脸和联系方式。保留浏览器数据才能撤回。</small>
 <div class="error" role="alert"></div><div class="bar"><small>最多 3 张配图</small><button type="submit" class="main">${reply?'匿名回复':'匿名发布'}</button></div></form>`);
 const form=$('#editor'), field=form.querySelector('textarea'),items=[];
 field.oninput=()=>$('#counter').textContent=`${field.value.length} / 2000`;
 if(reply||boards[route])field.focus();
 else form.querySelector('select').focus();
 const paint=()=>{
  const tray=form.querySelector('.thumbs');
  tray.innerHTML=items.map(p=>`<button type="button" aria-label="移除照片"><img src="${p.data}" alt="配图">${icon('close')}</button>`).join('');
  [...tray.children].forEach((b,i)=>b.onclick=()=>{items.splice(i,1);paint()});
 };
 fileEvents(form,$('#add'),items,3,paint);
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!field.value.trim()&&!items.length){form.querySelector('.error').textContent='写几句话，或选一张照片。';field.focus();return}
  const board=reply?route:form.querySelector('select').value;
  await save(form,{board,parent,content:field.value,photos:items});
 };
}
function photosPage(){
 book.innerHTML=`<div class="line"><div><h2>校园照片投稿</h2><p class="sub">用你镜头里的细节，帮我们复原新华。室内外都可以，每张照片请写清位置。</p></div></div>
 <form id="photosForm"><button type="button" class="drop">${icon('photo')}选择或拖入照片<small>JPG、PNG、WebP · 每次最多 6 张，单张 25 MB 以内</small></button>${picker}
 <div id="uploads"></div><small class="progress" role="status"></small>
 <label class="check"><input type="checkbox" required>我有权提交这些照片，同意仅用于校园建模，不公开展示。</label>
 <div class="bar"><small>请避开正脸、证件、联系方式和敏感区域。</small><button type="submit" class="main">匿名提交</button></div>
 <div class="error" role="alert"></div></form>
 <h3 class="mine">我的投稿</h3>
 <p class="sub">仅当前浏览器可查看和撤回。清除浏览器数据会丢失撤回权限。</p>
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
  const {id}=await api('notes','POST',payload);
  if(payload.board==='photos')submissions=[];
  modal.close();
  if(route!==payload.board)location.hash=payload.board;
  else{
   await render(false);
   $('#n'+id)?.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});
  }
  alertUser(payload.board==='photos'?'已提交，仅供建模':payload.parent?'已匿名回复':'已匿名发布');
 } catch(e){form.querySelector('.error').textContent=e.message}
 finally{busy=false;button.disabled=false;button.textContent=old}
}
function removeEntry(id){
 const record=records.find(n=>n.id===id);
 const message=route==='photos'?'这一批照片和位置说明将一起删除。':record?.replies.length?'这条回忆下的回复也会一起删除。':'撤回后无法恢复。';
 popup('确定撤回吗？',`<p>${message}</p><div class="error" role="alert"></div><div class="actions"><button data-act="close" class="pale">取消</button><button class="main" id="confirm">确认撤回</button></div>`);
 $('#confirm').onclick=async()=>{
  try{await api('notes/'+id,'DELETE');modal.close();await render(false);alertUser('已撤回')}
  catch(e){$('#modal .error').textContent=e.message}
 };
}
function focusMode(on){
 document.body.classList.toggle('focus',on);
 for(const el of $$('header,.headline,.tour,.credit'))el.inert=on;
 const btn=$('[data-act=focus]');
 btn.innerHTML=icon(on?'exit':'expand');
 btn.title=on?'返回封面':'只看风景';
 btn.setAttribute('aria-label',btn.title);
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-act]');
 if(!trigger||busy)return;
 const id=Number(trigger.dataset.id);
 switch(trigger.dataset.act){
  case 'about':
   popup(title,`<p>天津市新华中学 2026 届的非官方回忆录。收录同学们共同写下的 18 个话题、食堂专题和 13 个班的文字记录。部分姓名和联系方式已做隐去处理。</p><p>${published?'这是公开阅读版，草稿仅保存在当前浏览器，暂不接收新投稿。':'本机体验版。回忆和回复保存在这台电脑上，照片投稿单独交给建模者。'}请只分享自己的故事，替同学保管好隐私。</p><small>由 <a href="https://github.com/Foamfish01" target="_blank" rel="noopener noreferrer">Foamfish01</a> 创建。封面基于 <a href="https://github.com/Foamfish01/Xinhua-Rebuild" target="_blank" rel="noopener noreferrer">Xinhua-Rebuild</a> 的新华楼模型创作，采用 AI 绘制，按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> 分享。</small>`);
   break;
  case 'focus':focusMode(!document.body.classList.contains('focus'));break;
  case 'retry':render();break;
  case 'close':modal.close();break;
  case 'write':compose();break;
  case 'reply':compose(id);break;
  case 'remove':removeEntry(id);break;
  case 'zoom':popup(trigger.querySelector('img').alt,`<img alt="照片大图" src="/api/photo/${id}">`,true);break;
 }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')focusMode(false)});
modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
modal.addEventListener('click',e=>{
 if(e.target!==modal||busy||$('#editor'))return;
 const b=modal.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
});
let dx=0,dy=0,x=0,y=0,raf=0;
function move(){
 x+=(dx-x)*.07;y+=(dy-y)*.07;
 $('#view').style.setProperty('--px',x+'px');
 $('#view').style.setProperty('--py',y+'px');
 raf=Math.abs(x-dx)+Math.abs(y-dy)>.08?requestAnimationFrame(move):0;
}
document.addEventListener('pointermove',e=>{
 if(reduce.matches||e.pointerType!=='mouse')return;
 const glass=e.target.closest('.glass');
 if(glass){
  const b=glass.getBoundingClientRect();
  glass.style.setProperty('--x',(e.clientX-b.left)+'px');
  glass.style.setProperty('--y',(e.clientY-b.top)+'px');
 }
 if(route!=='home'||modal.open)return;
 dx=(.5-e.clientX/innerWidth)*innerWidth*.012;
 dy=(.5-e.clientY/innerHeight)*innerHeight*.012;
 if(!raf)raf=requestAnimationFrame(move);
});
for(let i=0;i<20;i++){
 const s=document.createElement('i'),size=1+Math.random()*2;
 s.style.cssText=`left:${Math.random()*54}%;top:${15+Math.random()*76}%;width:${size}px;height:${size}px;animation-delay:-${Math.random()*20}s;animation-duration:${7+Math.random()*9}s`;
 $('#light').append(s);
}
addEventListener('hashchange',()=>{finishDrag();render()});
addEventListener('resize',()=>{if(drag)finishDrag();else selectTab()});
document.fonts.ready.then(selectTab);
render();
