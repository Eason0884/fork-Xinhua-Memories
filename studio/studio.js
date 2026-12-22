'use strict';
const $=id=>document.getElementById(id);
const labels={new:'待审核',accepted:'已采纳',modeled:'已建模',skipped:'暂不采用'};
const fmt=(stamp,short=false)=>new Date(stamp).toLocaleString('zh-CN',{dateStyle:short?'short':'medium',...(short?{}:{timeStyle:'short'}),timeZone:'Asia/Shanghai'});
const request=window.projectNetwork?.request||fetch;
const imageRoute=url=>window.projectNetwork?.preferred(url)||url;
const photoUrl=id=>imageRoute(`/api/studio?op=photo&id=${id}`);
const visitorSetupKey='p99.visitor.registration';
const returnParams=new URLSearchParams(location.search);
let setupReturn=returnParams.has('code')||returnParams.has('error');
async function visitorConfiguration(finish=false){
 const label=$('registrationStatus'),button=$('registerVisitor');
 button.disabled=true;
 try{
  let body;
  if(finish){
   const state=sessionStorage.getItem(visitorSetupKey);
   if(!state||returnParams.get('state')!==state||!returnParams.get('code'))throw Error('已取消或授权过期，请重新启用。');
   body={action:'finish',code:returnParams.get('code'),state};
  }
  const config=await api('visitorSetup',body);
  label.textContent=config.ready?'已启用 GitHub 访客登录。':'请使用 Foamfish01 在 GitHub 上确认创建登录应用。无需授予仓库读写或邮箱权限。';
  button.hidden=config.ready;button.disabled=false;
  if(finish)sessionStorage.removeItem(visitorSetupKey);
 }catch(e){label.textContent=e.message;button.disabled=false}
}
$('visitorRegistration').ontoggle=()=>{
 if($('visitorRegistration').open&&!setupReturn&&!$('registrationStatus').textContent)visitorConfiguration();
};
$('registerVisitor').onclick=async()=>{
 const button=$('registerVisitor');button.disabled=true;
 try{
  if(!mayLeave()||(window.siteEditor?.dirty()&&!confirm('前往 GitHub 会丢弃未发布的修改。继续吗？'))){button.disabled=false;return}
  const result=await api('visitorSetup',{action:'begin'});
  if(result.ready){await visitorConfiguration();return}
  sessionStorage.setItem(visitorSetupKey,result.state);
  const form=document.createElement('form'),input=document.createElement('input');
  form.method='POST';form.action='https://github.com/settings/apps/new?state='+encodeURIComponent(result.state);
  input.type='hidden';input.name='manifest';input.value=JSON.stringify(result.manifest);
  form.append(input);document.body.append(form);form.submit();
 }catch(e){$('registrationStatus').textContent=e.message;button.disabled=false}
};
if(location.hash||location.search)history.replaceState(null,'','/studio');
let items=[],visible=[],active=null,busy=false,previewTimer;
const rows=new WeakMap();
for(const [value,name] of Object.entries(labels)){
 for(const id of ['filter','stage'])$(id).add(new Option(name,value));
}
function locked(reason){
 sessionVersion++;listVersion++;clearTimeout(previewTimer);
 window.siteEditor?.clear();
 window.playlistEditor?.clear();
 resetUsage();
 switchPanel(false);
 $('logFilters').reset();
 $('desk').hidden=$('logout').hidden=true;
 $('password').value='';
 $('gate').hidden=$('login').hidden=false;
 $('message').textContent=reason;

 if($('large').open)$('large').close();
 $('photo').removeAttribute('src');$('full').removeAttribute('src');
 $('library').replaceChildren();HTMLFormElement.prototype.reset.call($('edit'));
 for(const id of ['location','details','state','name','summary','count'])$(id).textContent='';
 $('find').value='';$('filter').value='';$('download').removeAttribute('href');
 active=null;items=[];visible=[];
}
let sessionVersion=0;
async function api(op,body){
 const version=sessionVersion;
 const read=['list','activity','usage','address','shell'].includes(op);
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),read?9000:45000);
 try{
  const r=await request('/api/studio?op='+op,{cache:'no-store',signal:controller.signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({error:'服务器暂时未响应，请稍后再试。'}));
  if(version!==sessionVersion)throw Error('登录状态已变化。');
  if(r.status===401)locked(data.error);
  if(!r.ok||data.error)throw Error(data.error||'请稍后重试。');
  return data;
 }catch(e){
  if(controller.signal.aborted)throw Error(read?'读取超时，请刷新重试。':'未能确认操作结果，请刷新核对。');
  throw e;
 }finally{clearTimeout(timer)}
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
 const prior=active;
 active=item||null;
 $('edit').hidden=!active;
 $('empty').hidden=!!active;
 rows.get(prior)?.removeAttribute('aria-current');
 rows.get(active)?.setAttribute('aria-current','true');
 if(!active){
  clearTimeout(previewTimer);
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
 if(prior!==item){
  clearTimeout(previewTimer);
  $('photo').removeAttribute('src');
  // Don't download intermediate originals while stepping or typing quickly.
  previewTimer=setTimeout(()=>{if(active===item)$('photo').src=photoUrl(item.id);},150);
 }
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
 const library=$('library'),fragment=document.createDocumentFragment();
 const shown=new Set(visible);
 // Keep matching images mounted while filtering. A new list uses new item
 // objects, so a refresh or logout releases all previous photo URLs.
 const rebuild=items.length!==library.childElementCount||items.some(p=>!rows.has(p));
 for(const p of items){
  let button=rows.get(p);
  if(!button){
   button=document.createElement('button');
   const img=document.createElement('img');
   const info=document.createElement('span');
   img.loading='lazy';img.decoding='async';img.alt='';img.src=photoUrl(p.id)+'&thumb=1';
   info.append(document.createElement('strong'),document.createElement('small'));
   button.append(img,info);button.dataset.id=p.id;
   button.onclick=()=>{if(p!==active&&mayLeave())select(p)};
   rows.set(p,button);
  }
  if(rebuild)fragment.append(button);
  if(button.hidden===shown.has(p))button.hidden=!button.hidden;
  if(rebuild||p===active){
   button.querySelector('strong').textContent=p.place||p.location;
   button.querySelector('small').textContent=labels[p.stage]+' · '+fmt(p.stamp,true);
  }
 }
 if(rebuild)library.replaceChildren(fragment);
 select(visible.find(v=>v.id===keep)||visible[0]);
}
function setBusy(state){
 busy=state;
 for(const id of ['reload','find','filter','logout','place','memo','stage','modelsTab','activityTab','usageTab','designTab','musicTab'])$(id).disabled=state;

 if(state)$('save').disabled=$('reset').disabled=true;
}
let listVersion=0;
function listBusy(loading){
 for(const id of ['reload','find','filter','place','memo','stage'])$(id).disabled=loading;
 if(loading)$('save').disabled=$('reset').disabled=true;
 else editState();
}
async function enter(signed=false){
 const version=++listVersion;
 if(signed){
  $('gate').hidden=true;
  $('desk').hidden=$('logout').hidden=false;
  if(setupReturn){
   $('visitorRegistration').open=true;
   $('registrationStatus').textContent='正在确认 GitHub 应用…';
   setupReturn=false;void visitorConfiguration(true);
  }
  $('empty').hidden=$('edit').hidden=true;
 }
 listBusy(true);
 $('summary').textContent='正在读取投稿…';
 const prior=currentUsage;
 try{
  const result=await api('list');
  if(version!==listVersion)return;
  items=result.items;
  if(result.usage&&currentUsage===prior&&$('usage').hidden)renderUsage(result.usage);
  filter();
 }catch(e){
  if(version===listVersion)$('summary').textContent=(items.length?'刷新失败，仍显示上次列表。':'投稿读取失败。')+'请点刷新重试，其他栏目仍可使用。';
 }finally{if(version===listVersion)listBusy(false)}
}
async function startStudio(){
 if(window.projectNetwork?.hasSession?.()===false){locked('请输入管理密码。');return}
 try{await api('shell');await enter(true)}
 catch(e){locked(e.message)}
}
$('login').onsubmit=async e=>{
 e.preventDefault();
 if(busy||$('loginButton').disabled)return;
 const field=$('password');
 $('loginButton').disabled=true;
 $('message').textContent='正在验证…';
 try{
  await api('login',{password:field.value});
  field.value='';
  void enter(true);
 }catch(error){
  $('message').textContent=error.message;
  field.focus();
 }finally{$('loginButton').disabled=false}
};

$('logout').onclick=async()=>{
 if(!mayLeave()||(window.siteEditor?.dirty()&&!confirm('网站修改尚未发布，确定退出吗？')))return;
 locked('正在退出登录…');
 setBusy(true);
 $('loginButton').disabled=true;
 try{await api('logout',{});locked('已退出登录。')}
 catch(e){locked('本页已锁定，未能确认云端退出。请关闭浏览器。')}
 finally{setBusy(false);$('loginButton').disabled=false}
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
  const r=await request('/api/studio?op=photo&id='+item.id+'&download=1',{cache:'no-store'});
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
function switchPanel(log,cloud=false,designer=false,music=false){
 if(!music)window.playlistEditor?.hide();
 $('musicAdmin').hidden=!music;
 $('musicTab').setAttribute('aria-pressed',String(music));
 $('designer').hidden=!designer;
 $('designTab').setAttribute('aria-pressed',String(designer));
 hideIP();
 logVersion++;
 filters={};
 $('events').replaceChildren();
 $('logStatus').textContent='';
 $('pager').hidden=true;
 $('models').hidden=log||cloud||designer||music;
 $('usage').hidden=!cloud;
 $('usageTab').setAttribute('aria-pressed',String(cloud));
 $('activity').hidden=!log;
 $('modelsTab').setAttribute('aria-pressed',String(!log&&!cloud&&!designer&&!music));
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
 if(item.signature)card.append(element('strong',(item.github?'GitHub @'+item.github+' · ':'署名 · ')+item.signature));
 if(item.content)card.append(element('p',item.content));
 if(item.photos.length){
  const details=element('details');
  details.append(element('summary','查看 '+item.photos.length+' 张照片'));
  const gallery=element('div','','gallery');
  for(const [index,p] of item.photos.entries()){
   const url=imageRoute('/api/studio?op=activityPhoto&id='+p.id);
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
let currentUsage=null,usageVersion=0;
const planKeys=['expiry','storage','cdn','transfer'];
function resetUsage(){
 usageVersion++;
 currentUsage=null;
 $('planForm').reset();
 $('planDetails').open=false;
 $('cloudStats').replaceChildren();
 $('siteStats').replaceChildren();
 for(const id of ['cloudAlert','checked','usageStatus','planStatus'])$(id).textContent='';
 $('calendar').hidden=$('cloudAlert').hidden=true;
 $('savePlan').disabled=true;
}
function bytes(n){
 if(n<1000)return n+' B';
 if(n<1e6)return (n/1000).toFixed(1)+' KB';
 return (n/1e6).toFixed(2)+' MB';
}
const dayMs=86400000;
function renderUsage(data){
 currentUsage=data;
 const {time,limits,files,privateFiles,partial}=data;
 const plan=data.plan||{};
 const alerts=[];
 const day=new Date(time+8*3600000).toISOString().slice(0,10);
 const cloud=$('cloudStats'),site=$('siteStats');
 cloud.replaceChildren();site.replaceChildren();
 $('checked').textContent='支付宝云 · 网站统计更新于 '+logTime.format(time)+'（北京时间）';
 $('usageStatus').textContent=$('planStatus').textContent='';
 $('savePlan').disabled=false;
 for(const id of planKeys)$(id).value=plan[id]??'';
 function reading(group,title,value,hint,ratio,alert){
  const warn=ratio>=.8;
  const card=element('article','',warn?'warn':'');
  card.append(element('span',title),element('strong',value));
  if(Number.isFinite(ratio)){
   const bar=element('progress');
   bar.max=1;bar.value=Math.min(ratio,1);bar.setAttribute('aria-label',title);
   card.append(bar);
   hint=Math.floor(100*ratio)+'% · '+hint;
  }
  if(warn)alerts.push(alert||title+'达到网站上限的 '+Math.floor(100*ratio)+'%');
  card.append(element('small',hint));
  group.append(card);
 }
 const days=plan.expiry?(Date.parse(plan.expiry)-Date.parse(day))/dayMs:null;
 $('calendar').hidden=!(days>0);
 const due=days===null?'未设置':days<0?'已过登记日期':days===0?'今天到期':'还剩 '+days+' 天';
 reading(cloud,'续费倒计时',due,plan.expiry||'请填写官方到期日',days!==null&&days<=14?Infinity:null,'服务空间'+due+'，请核对续费状态');
 const measured=(partial?'至少 ':'')+bytes(data.stored);
 reading(cloud,'投稿文件占用',measured,plan.storage?'额度 '+plan.storage+' GB（按十进制估算）':'尚未填写云存储额度',plan.storage?data.stored/(plan.storage*1e9):null,'投稿文件已用至少 80% 的登记额度，请核对存储容量');
 reading(cloud,'CDN 流量 · 手动记录',plan.transfer==null?'未登记':plan.transfer+' / '+plan.cdn+' GB',plan.transfer==null?(plan.cdn?'额度 '+plan.cdn+' GB':'等待核对账单'):'记录于 '+logTime.format(plan.updated),plan.transfer==null?null:plan.transfer/plan.cdn,'登记的 CDN 已用量达到 80% 或以上，请核对本期流量');
 if(plan.transfer!=null&&time-plan.updated>=7*dayMs)alerts.push('流量记录已有 7 天未核对');
 reading(site,'照片原图 · '+files+' 张',bytes(data.pictures)+' / '+bytes(limits.pictures),'建模 '+privateFiles+' 张，公开配图 '+(files-privateFiles)+' 张',data.pictures/limits.pictures);
 reading(site,'投稿条数',data.records+' / '+limits.records,'含留言、回复和照片投稿',data.records/limits.records);
 reading(site,'投稿记录大小',bytes(data.metadata)+' / '+bytes(limits.metadata),'包含文字、照片信息和审核备注',data.metadata/limits.metadata);
 $('cloudAlert').textContent=alerts.join('。')||'尚未设置 uniCloud 到期提醒，点击填写套餐信息';
 $('cloudAlert').hidden=!!plan.expiry&&!alerts.length;
}
async function refreshUsage(){
 const request=++usageVersion;
 $('refreshUsage').disabled=true;
 $('usageStatus').textContent='正在读取云端统计…';
 try{
  const next=await api('usage');
  if(request===usageVersion)renderUsage(next);
 }catch(e){if(request===usageVersion)$('usageStatus').textContent='读取失败，显示的可能是上次统计。请重试或前往官方控制台核对。'}
 finally{$('refreshUsage').disabled=false}
}
$('usageTab').onclick=$('cloudAlert').onclick=()=>{
 switchPanel(false,true);
 if(!currentUsage&&!$('refreshUsage').disabled)refreshUsage();
 if(!currentUsage?.plan?.expiry)$('planDetails').open=true;
};
$('refreshUsage').onclick=refreshUsage;
$('planForm').onsubmit=async event=>{
 event.preventDefault();
 if(!currentUsage||$('refreshUsage').disabled)return;
 const request=++usageVersion;
 const body={version:currentUsage.plan?.updated??null,expiry:$('expiry').value};
 for(const id of planKeys.slice(1))body[id]=$(id).value===''?null:$(id).valueAsNumber;
 $('savePlan').disabled=$('refreshUsage').disabled=true;
 $('planStatus').textContent='正在保存…';
 try{
  const next=await api('plan',body);
  if(request!==usageVersion)return;
  renderUsage(next);
  $('planStatus').textContent='已保存';
 }catch(e){if(request===usageVersion)$('planStatus').textContent=e.message}
 finally{$('refreshUsage').disabled=false;if(request===usageVersion)$('savePlan').disabled=false}
};
$('calendar').onclick=()=>{
 const plan=currentUsage?.plan;
 if(!plan?.expiry)return;
 const stamp=date=>new Date(date).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 const due=Date.parse(plan.expiry)+2*3600000;
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Project99//uniCloud//CN','BEGIN:VEVENT',
 'UID:p99-'+plan.expiry+'@xinhua-rev.cn','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(due),'DTEND:'+stamp(due+1800000),
 'SUMMARY:Project99 uniCloud 到期日 · 核对续费','URL:https://unicloud.dcloud.net.cn/'];
 for(const d of [14,3,1])lines.push('BEGIN:VALARM','TRIGGER:-P'+d+'D','ACTION:DISPLAY','DESCRIPTION:请核对 Project99 续费','END:VALARM');
 lines.push('END:VEVENT','END:VCALENDAR','');
 downloadFile(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}),'Project99-'+plan.expiry+'.ics');
};
$('modelsTab').onclick=()=>switchPanel(false);
$('activityTab').onclick=()=>switchPanel(true);
$('logFilters').onsubmit=e=>{e.preventDefault();searchLog()};
$('logFilters').onreset=()=>setTimeout(()=>{if(!$('activity').hidden)searchLog()},0);
$('refreshLog').onclick=searchLog;
$('prevPage').onclick=()=>loadLog(logPage-1);
$('nextPage').onclick=()=>loadLog(logPage+1);
$('large').onclose=()=>$('full').removeAttribute('src');
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideIP()});
window.onbeforeunload=e=>{if(dirty()||window.siteEditor?.dirty()){e.preventDefault();e.returnValue=''}};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
startStudio();
