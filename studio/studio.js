'use strict';
const $=id=>document.getElementById(id);
const labels={new:'待审核',accepted:'已采纳',modeled:'已建模',skipped:'暂不采用'};
const fmt=(stamp,short=false)=>new Date(stamp).toLocaleString('zh-CN',{dateStyle:short?'short':'medium',...(short?{}:{timeStyle:'short'}),timeZone:'Asia/Shanghai'});
const photoUrl=id=>`/api/studio?op=photo&id=${id}`;
const params=new URLSearchParams(location.search);
const signErrors={
 owner:'仅限 Foamfish01 账号，请切换 GitHub 账号后重试。',
 invalid:'授权已取消或已过期，请重试。',
 setup:'站主尚未完成 GitHub 登录配置。',
 service:'GitHub 授权未完成，请重新登录。',
 storage:'暂时无法读取登录配置，请稍后重新登录。',
 registration:'未能换取 GitHub 应用配置，请重新开始设置。',
 saveConfig:'未能确认配置已保存，请先尝试登录。',
 session:'已通过 GitHub 验证，登录会话未能保存，请重新登录。',
 configured:'已配置完成，请使用 GitHub 登录。'
};
if(location.hash||location.search)history.replaceState(null,'','/studio');
let items=[],visible=[],active=null,busy=false;
for(const [value,name] of Object.entries(labels)){
 for(const id of ['filter','stage'])$(id).add(new Option(name,value));
}
function locked(reason){
 switchPanel(false);
 $('logFilters').reset();
 $('desk').hidden=$('logout').hidden=true;
 $('gate').hidden=$('login').hidden=false;
 $('message').textContent=reason;

 if($('large').open)$('large').close();
 $('photo').removeAttribute('src');$('full').removeAttribute('src');
 $('library').replaceChildren();HTMLFormElement.prototype.reset.call($('edit'));
 for(const id of ['location','details','state','name','summary','count'])$(id).textContent='';
 $('find').value='';$('filter').value='';$('download').removeAttribute('href');
 active=null;items=[];visible=[];
}
async function api(op,body){
 const r=await fetch('/api/studio?op='+op,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await r.json();
 if(r.status===401)locked(data.error);
 if(!r.ok)throw Error(data.error||'请稍后重试。');
 return data;
}
function dirty(){
 return active&&($('place').value!==active.place||$('memo').value!==active.memo||$('stage').value!==active.stage);
}
function mayLeave(){return !busy&&(!dirty()||confirm('还没有保存修改，确定放弃吗？'))}
function editState(){
 const modified=dirty();
 $('state').textContent=modified?'有未保存的修改':active?.changed?'上次保存于 '+fmt(active.changed):'';
 $('save').disabled=$('reset').disabled=busy||!modified;
}
function select(item){
 active=item||null;
 $('edit').hidden=!active;
 $('empty').hidden=!!active;
 for(const row of $('library').children){
  if(row.dataset.id===String(active?.id))row.setAttribute('aria-current','true');
  else row.removeAttribute('aria-current');
 }
 if(!active){
  $('photo').removeAttribute('src');
  $('empty').querySelector('h2').textContent=items.length?'没有匹配的照片':'还没有建模投稿';
  $('empty').querySelector('p').textContent=items.length?'试试其他地点或处理状态。':'同学从「照片投稿」提交后，照片会出现在这里。';
  return;
 }
 const i=visible.indexOf(item);
 $('previous').disabled=i===0;
 $('next').disabled=i===visible.length-1;
 $('name').textContent=item.place||item.location;
 $('location').textContent=item.location;
 $('photo').src=photoUrl(item.id);
 $('photo').alt=item.location;
 $('details').textContent=`${fmt(item.stamp)} · ${Math.max(1,Math.round(item.size/1024))} KB`;
 $('download').href=photoUrl(item.id)+'&download=1';
 for(const id of ['place','memo','stage'])$(id).value=item[id];
 $('place').placeholder=item.location;
 editState();
}
function filter(keep=active?.id){
 const query=$('find').value.trim().toLowerCase();
 const status=$('filter').value;
 visible=items.filter(p=>(!status||p.stage===status)&&[p.place,p.location,p.memo].join(' ').toLowerCase().includes(query));
 $('summary').textContent=`${new Set(items.map(p=>p.batch)).size} 批投稿 · ${items.length} 张照片 · ${items.filter(p=>p.stage==='new').length} 张待审核`;
 $('count').textContent=`当前显示 ${visible.length} 张`;
 $('export').disabled=!visible.length;
 $('library').replaceChildren();
 for(const p of visible){
  const button=document.createElement('button');
  const img=document.createElement('img');
  const info=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');
  img.loading='lazy';img.alt='';img.src=photoUrl(p.id)+'&thumb=1';
  strong.textContent=p.place||p.location;
  small.textContent=labels[p.stage]+' · '+fmt(p.stamp,true);
  info.append(strong,small);button.append(img,info);button.dataset.id=p.id;
  button.onclick=()=>{if(p!==active&&mayLeave())select(p)};
  $('library').append(button);
 }
 select(visible.find(v=>v.id===keep)||visible[0]);
}
function setBusy(state){
 busy=state;
 for(const id of ['reload','find','filter','logout','place','memo','stage','modelsTab','activityTab'])$(id).disabled=state;

 if(state)$('save').disabled=$('reset').disabled=true;
}
async function enter(){
 setBusy(true);
 $('message').textContent='正在读取投稿…';
 try{
  items=(await api('list')).items;
  $('gate').hidden=true;$('desk').hidden=$('logout').hidden=false;
  filter();
 }catch(e){
  if($('desk').hidden){
   locked(signErrors[params.get('signin')]||e.message);
   if(params.has('setup')||['setup','registration'].includes(params.get('signin'))){
    try{
     const result=await api('manifest');
     $('manifest').value=JSON.stringify(result.manifest);
     $('setup').action=result.action;
     $('setup').hidden=false;
     $('github').hidden=true;
     $('message').textContent='首次连接 GitHub';
    }catch(err){$('message').textContent=err.message}
   }
  }
  else alert(e.message);
 }finally{setBusy(false)}
}

$('logout').onclick=async()=>{
 if(!mayLeave())return;
 switchPanel(false);
 setBusy(true);
 try{await api('logout',{});locked('已退出登录。')}
 catch(e){alert('未能确认退出，请重新尝试。')}
 finally{setBusy(false)}
};
$('reload').onclick=()=>{if(mayLeave())enter()};
let query='',status='';
function search(){
 if(!mayLeave()){$('find').value=query;$('filter').value=status;return}
 query=$('find').value;status=$('filter').value;filter();
}
$('find').oninput=$('filter').onchange=search;
function step(dir){
 if(!mayLeave())return;
 select(visible[visible.indexOf(active)+dir]);
 const el=$('library').querySelector('[aria-current]');
 if(el)$('library').scrollTop+=el.getBoundingClientRect().top-$('library').getBoundingClientRect().top;
}
$('previous').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('view').onclick=()=>{$('full').src=photoUrl(active.id);$('large').showModal()};
$('large').onclick=e=>{if(e.target===$('large'))$('large').close()};
$('photo').onerror=()=>{if(active&&$('photo').hasAttribute('src'))$('state').textContent='照片加载失败，可能已被撤回，请刷新。'};
$('edit').oninput=editState;
$('reset').onclick=()=>select(active);
$('edit').onsubmit=async e=>{
 e.preventDefault();
 if(!dirty()||busy)return;
 setBusy(true);$('state').textContent='正在保存…';
 try{
  const {item}=await api('save',{id:active.id,version:active.version,place:$('place').value,stage:$('stage').value,memo:$('memo').value});
  Object.assign(active,item);filter(item.id);
  $('state').textContent='修改已保存';
 }catch(e){$('state').textContent=e.message}
 finally{setBusy(false);$('save').disabled=$('reset').disabled=!dirty()}
};
function downloadFile(blob,name){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download=name;
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
$('download').onclick=async e=>{
 e.preventDefault();
 const item=active;
 try{
  const r=await fetch(photoUrl(item.id)+'&download=1',{cache:'no-store'});
  if(r.status===401){locked('登录已过期，请重新登录。');return}
  if(!r.ok||r.headers.get('content-type')!=='image/jpeg')throw Error();
  if(active===item)downloadFile(await r.blob(),'xinhua-'+item.id+'.jpg');
 }catch{$('state').textContent='未能下载，请刷新后重试。'}
};
$('export').onclick=()=>{
 const rows=visible.map(p=>({照片:`xinhua-${p.id}.jpg`,投稿时间:p.stamp,投稿原文:p.location,建模位置:p.place||p.location,状态:labels[p.stage],内部备注:p.memo}));
 downloadFile(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}),'新华建模照片位置-'+new Date().toISOString().slice(0,10)+'.json');
};
const kinds={note:'留言',reply:'回复',wall:'照片墙',photos:'建模投稿 · 私密'};
const logTime=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Shanghai'});
let logVersion=0,logPage=0,filters={},hideIP=()=>{};
function switchPanel(log){
 hideIP();
 logVersion++;
 filters={};
 $('events').replaceChildren();
 $('logStatus').textContent='';
 $('pager').hidden=true;
 $('models').hidden=log;
 $('activity').hidden=!log;
 $('modelsTab').setAttribute('aria-pressed',String(!log));
 $('activityTab').setAttribute('aria-pressed',String(log));
 if(log)searchLog();
}
function element(tag,text,style){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(style)el.className=style;
 return el;
}
function addressControl(item){
 if(!item.hasIP)return element('small','IP 未记录或已过期');
 const button=element('button','查看 IP','address');
 button.onclick=async()=>{
  const showing=button.getAttribute('aria-expanded')==='true';
  hideIP();
  if(showing)return;
  let timer;
  const close=()=>{
   clearTimeout(timer);
   button.textContent='查看 IP';
   button.setAttribute('aria-expanded','false');
   hideIP=()=>{};
  };
  hideIP=close;
  button.setAttribute('aria-expanded','true');
  button.textContent='读取中…';
  try{
   const {ip}=await api('address',{id:item.id});
   if(hideIP!==close)return;
   button.textContent='IP '+ip+' · 收起';
  }catch(e){
   if(hideIP!==close)return;
   button.textContent=e.message;
  }
  timer=setTimeout(close,15000);
 };
 return button;
}
function eventCard(item){
 const card=element('article'),head=element('div','','row');
 const board=item.board;
 const section=board.startsWith('c')?'2026 届 '+board.slice(1)+' 班':board.startsWith('t')?'话题 '+board.slice(1):board==='food'?'食堂专题':'';
 const visitor=element('button','匿名 '+item.visitor,'visitor');
 visitor.title='查看这个浏览器的投稿';
 visitor.onclick=()=>{$('logQuery').value=item.visitor;searchLog()};
 head.append(element('strong',[kinds[item.type],section].filter(Boolean).join(' · ')),visitor,element('time',logTime.format(new Date(item.stamp))));
 card.append(head);
 if(item.quote)card.append(element('blockquote',item.quote));
 if(item.content)card.append(element('p',item.content));
 if(item.photos.length){
  const details=element('details');
  details.append(element('summary','查看 '+item.photos.length+' 张照片'));
  const gallery=element('div','','gallery');
  for(const [index,p] of item.photos.entries()){
   const url='/api/studio?op=activityPhoto&id='+p.id;
   const view=element('button'),img=element('img');
   img.loading='lazy';
   img.alt='查看照片 '+(index+1);
   img.dataset.src=url+'&thumb=1';
   img.onerror=()=>{img.alt='图片不可用，请刷新'};
   view.append(img);
   if(p.location)view.append(element('small',p.location));
   view.onclick=()=>{$('full').src=url;$('large').showModal()};
   gallery.append(view);
  }
  details.ontoggle=()=>{
   if(details.open)for(const img of gallery.querySelectorAll('img:not([src])'))img.src=img.dataset.src;
  };
  details.append(gallery);
  card.append(details);
 }
 card.append(addressControl(item));
 return card;
}
async function loadLog(page){
 const version=++logVersion;
 hideIP();
 $('events').replaceChildren();
 $('pager').hidden=true;
 $('logStatus').textContent='正在读取…';
 try{
  const {items,total,pages}=await api('activity',{...filters,page});
  if(version!==logVersion)return;
  if(page&&page>=pages)return loadLog(Math.max(0,pages-1));
  logPage=page;
  $('logStatus').textContent=total?'共 '+total+' 条投稿':'没有符合条件的投稿';
  $('events').replaceChildren(...items.map(eventCard));
  $('page').textContent=(page+1)+' / '+pages;
  $('prevPage').disabled=page===0;
  $('nextPage').disabled=page+1>=pages;
  $('pager').hidden=pages<=1;
 }catch(e){if(version===logVersion)$('logStatus').textContent=e.message}
}
function searchLog(){
 filters={query:$('logQuery').value,kind:$('logKind').value,day:$('logDay').value};
 loadLog(0);
}
$('modelsTab').onclick=()=>switchPanel(false);
$('activityTab').onclick=()=>switchPanel(true);
$('logFilters').onsubmit=e=>{e.preventDefault();searchLog()};
$('logFilters').onreset=()=>setTimeout(()=>{if(!$('activity').hidden)searchLog()},0);
$('refreshLog').onclick=searchLog;
$('prevPage').onclick=()=>loadLog(logPage-1);
$('nextPage').onclick=()=>loadLog(logPage+1);
$('large').onclose=()=>$('full').removeAttribute('src');
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideIP()});
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=''}};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
enter();
