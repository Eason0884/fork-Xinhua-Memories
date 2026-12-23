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
 for(const id of ['reload','find','filter','logout','place','memo','stage','modelsTab','wallTab','activityTab','usageTab','designTab','musicTab'])$(id).disabled=state;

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
  if(returnParams.get('usage')==='1')switchPanel(false,true);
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
  if(result.usage&&currentUsage===prior&&($('usage').hidden||!prior))renderUsage(result.usage);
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
let logVersion=0,logPage=0,filters={},showAddresses=true;
function switchPanel(log,cloud=false,designer=false,music=false,wall=false){
 if(!wall)window.wallEditor?.clear();
 $('wallAdmin').hidden=!wall;
 $('wallTab').setAttribute('aria-pressed',String(wall));
 if(!music)window.playlistEditor?.hide();
 $('musicAdmin').hidden=!music;
 $('musicTab').setAttribute('aria-pressed',String(music));
 $('designer').hidden=!designer;
 $('designTab').setAttribute('aria-pressed',String(designer));
 logVersion++;
 filters={};
 $('events').replaceChildren();
 $('logStatus').textContent='';
 $('pager').hidden=true;
 $('models').hidden=log||cloud||designer||music||wall;
 $('usage').hidden=!cloud;
 $('usageTab').setAttribute('aria-pressed',String(cloud));
 $('activity').hidden=!log;
 $('modelsTab').setAttribute('aria-pressed',String(!log&&!cloud&&!designer&&!music&&!wall));
 $('activityTab').setAttribute('aria-pressed',String(log));
 if(log)searchLog();
}
function element(tag,text,style){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(style)el.className=style;
 return el;
}
$('toggleLogAddresses').onclick=()=>{
 showAddresses=!showAddresses;
 $('toggleLogAddresses').textContent=showAddresses?'隐藏 IP 和地区':'显示 IP 和地区';
 loadLog(logPage);
};
async function locateModel(id){
 if(!id||!mayLeave())return;
 const version=logVersion;
 if(!items.some(p=>p.id===id))await enter();
 if(version!==logVersion)return;
 if(!items.some(p=>p.id===id)){
  $('logStatus').textContent='暂时无法找到该建模照片，请刷新日志确认是否已撤回。';
  return;
 }
 query=$('find').value='';status=$('filter').value='';
 switchPanel(false);
 filter(id);
 $('view').focus({preventScroll:true});
 $('view').scrollIntoView({block:'center'});
}
function logLink(item,text,photo){
 const privatePhoto=item.board==='photos';
 const link=element(privatePhoto?'button':'a',text,'logLink');
 if(privatePhoto){
  link.type='button';
  link.onclick=()=>locateModel(photo||item.photos[0]?.id);
 }else{
  link.href='./index.html#'+item.board+'/post/'+item.id+(photo?'/photo/'+photo:'');
  link.target='_blank';link.rel='noopener noreferrer';
 }
 return link;
}
function eventCard({ip,region,...item}){
 const card=element('article'),head=element('div','','row');
 const board=item.board;
 const room=/^c(?:(\d{4})(\d{2})|(\d{1,2}))$/.exec(board);
 const section=room?(room[1]||'2026')+' 届 '+Number(room[2]||room[3])+' 班':board.startsWith('t')?'话题 '+board.slice(1):board==='food'?'食堂专题':'';
 const visitor=element('button','匿名 '+item.visitor,'visitor');
 visitor.title='查看这个浏览器的投稿';
 visitor.onclick=()=>{$('logQuery').value=item.visitor;searchLog()};
 const jump=logLink(item,[kinds[item.type],section].filter(Boolean).join(' · '));
 jump.append(element('span',item.board==='photos'?'查看投稿 →':'查看原文 ↗'));
 head.append(jump,visitor,element('time',logTime.format(new Date(item.stamp))));
 card.append(head);
 if(item.quote||item.signature||item.content){
  const body=logLink(item,'');
  body.classList.add('logBody');
  if(item.quote)body.append(element('span',item.quote,'logQuote'));
  if(item.signature)body.append(element('strong',(item.github?'GitHub @'+item.github+' · ':'署名 · ')+item.signature));
  if(item.content)body.append(element('span',item.content,'logText'));
  card.append(body);
 }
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
   const tile=element('div','','logPhoto');
   tile.append(view,logLink(item,item.board==='photos'?'查看建模投稿 →':'定位这张照片 ↗',p.id));
   if(item.board==='wall'){
    const manage=element('button','管理此图 →','logLink');
    manage.onclick=()=>window.wallEditor.openPhoto(p.id);
    tile.append(manage);
   }
   gallery.append(tile);
  }
  details.ontoggle=()=>{
   if(details.open)for(const img of gallery.querySelectorAll('img:not([src])'))img.src=img.dataset.src;
  };
  details.append(gallery);
  card.append(details);
 }
 if(showAddresses)card.append(element('small',ip?'IP '+ip+' · 网络地区 '+(region||'未知'):item.hasIP?'IP 读取失败':'未留存 IP','logAddress'));
 return card;
}
async function loadLog(page){
 const version=++logVersion;
 $('events').replaceChildren();
 $('pager').hidden=true;
 $('logStatus').textContent='正在读取…';
 try{
  const {items,total,pages}=await api('activity',{...filters,page,withAddresses:showAddresses});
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
let currentUsage=null,usageVersion=0,reportSource='manual';
const dayMs=86400000;
const num=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:6});
function resetUsage(){
 usageVersion++;
 currentUsage=null;
 $('planForm').reset();$('reportForm').reset();
 $('planDetails').open=$('reportDetails').open=false;
 for(const id of ['cloudStats','siteStats','quotaGroups','usageFields'])$(id).replaceChildren();
 for(const id of ['cloudAlert','checked','usageStatus','planStatus','reportStatus','reportMessage','parseStatus'])$(id).textContent='';
 $('consoleText').value='';
 $('calendar').hidden=$('cloudAlert').hidden=true;
 lockUsage(true);
}
function lockUsage(locked){
 for(const id of ['savePlan','saveReport','syncUsage'])$(id).disabled=locked;
}
function bytes(n){
 if(n<1000)return n+' B';
 if(n<1e6)return (n/1000).toFixed(1)+' KB';
 return (n/1e6).toFixed(2)+' MB';
}
function putReport(report,source){
 reportSource=source;
 $('cycleStart').value=report?.start||'';
 $('cycleEnd').value=report?.end||'';
 for(const [key] of currentUsage.resources)$('u-'+key).value=report?.values[key]??'';
}
function renderUsage(data){
 if(!data.resources){$('usageStatus').textContent='请刷新页面以获取新版用量配置。';return}
 currentUsage=data;
 const {time,limits,files,privateFiles,partial,resources}=data;
 const plan=data.plan||{};
 const report=plan.report;
 const alerts=[];
 const day=new Date(time+8*3600000).toISOString().slice(0,10);
 const stale=!!report&&(report.end?day>report.end||day<report.start:time-report.time>=31*dayMs);
 const cloud=$('cloudStats'),site=$('siteStats'),groups=$('quotaGroups'),fields=$('usageFields');
 for(const el of [cloud,site,groups,fields])el.replaceChildren();
 $('checked').textContent='站内统计更新于 '+logTime.format(time)+' · 北京时间';
 for(const id of ['usageStatus','planStatus','parseStatus','reportMessage'])$(id).textContent='';
 $('expiry').value=plan.expiry||'';
 $('consoleText').value='';
 lockUsage(false);
 function reading(group,title,value,hint,ratio,alert){
  const warn=ratio>=.8;
  const card=element('article','',warn?'warn':'');
  card.append(element('span',title),element('strong',value));
  if(Number.isFinite(ratio)){
   const bar=element('progress');
   bar.max=1;bar.value=Math.min(ratio,1);bar.setAttribute('aria-label',title);
   card.append(bar);
   hint=(ratio>0&&ratio<.001?'<0.1':Math.floor(1000*ratio+1e-9)/10)+'% · '+hint;
  }
  if(warn)alerts.push(alert||title+'达到网站上限的 '+Math.floor(100*ratio)+'%');
  card.append(element('small',hint));
  group.append(card);
 }
 const days=plan.expiry?(Date.parse(plan.expiry)-Date.parse(day))/dayMs:null;
 $('calendar').hidden=!(days>0);
 const due=days===null?'未设置':days<0?'已过登记日期':days===0?'今天到期':'还剩 '+days+' 天';
 reading(cloud,'续费倒计时',due,plan.expiry?'到期日 '+plan.expiry+(plan.verified?' · 已同步':''):'请填写官方到期日',days!==null&&days<=14?Infinity:null,'服务空间'+due+'，请核对续费状态');
 reading(cloud,'投稿文件占用',(partial?'至少 ':'')+bytes(data.stored),'关联的加密原图和缩略图 · 不含其他文件');
 const known=stale||!report?[]:resources.filter(([key])=>report.values[key]!=null);
 const peak=known.sort(([a,,,x],[b,,,y])=>report.values[b]/y-report.values[a]/x)[0];
 reading(cloud,'最高用量占比',peak?num(Number((report.values[peak[0]]/peak[3]*100).toFixed(2)))+'%':'待同步',peak?peak[1]+' · '+peak[2]+'（共核对 '+known.length+' 项）':'来自 uniCloud 总览');
 const source={manual:'手动登记',console:'控制台同步',paste:'总览导入'};
 const period=report?.end?report.start+' 至 '+report.end:'未登记资源周期';
 $('reportStatus').textContent=report?(stale?'上一期记录已停用，请同步本期数据。':'')+period+' · '+source[report.source]+'于 '+logTime.format(report.time)+'（北京时间）':plan.transfer!=null?'旧版 CDN 记录为 '+plan.transfer+' GB，未区分托管和存储。请重新同步。':'已载入标准版额度，待同步官方已用量。';
 if(stale)alerts.push('用量记录不在当前资源周期，请重新同步');
 else if(report&&time-report.time>=7*dayMs)alerts.push('云端用量已有 7 天未核对');
 const sections=new Map();
 for(const [key,group,title,max,unit] of resources){
  if(!sections.has(group)){
   const section=element('section','', 'quotaSection');
   section.append(element('h3',group));
   sections.set(group,section);
   groups.append(section);
  }
  const used=stale?null:report?.values[key],has=used!=null;
  const cap=(max>=10000&&max%10000===0?num(max/10000)+' 万':num(max)+' ')+unit;
  const value=has?num(used)+' / '+num(max)+' '+unit:cap;
  const hint=!has?'本期额度 · 已用待同步':(used>max?'已超过 ': '剩余 ')+num(Math.abs(max-used))+' '+unit;
  reading(sections.get(group),title,value,hint,has?used/max:null,group+' · '+title+(used>=max?'已达到额度':'用量已达 80%'));
  const label=element('label',group+' · '+title+'（'+unit+'）'),input=element('input');
  input.type='number';input.step='any';input.min='0';input.max='10000000000000';input.id='u-'+key;input.placeholder='额度 '+cap;
  label.append(input);fields.append(label);
 }
 putReport(stale?null:report,'manual');
 reading(site,'照片原图 · '+files+' 张',bytes(data.pictures)+' / '+bytes(limits.pictures),'建模 '+privateFiles+' 张，公开配图 '+(files-privateFiles)+' 张',data.pictures/limits.pictures);
 reading(site,'投稿条数',data.records+' / '+limits.records,'含留言、回复和照片投稿',data.records/limits.records);
 reading(site,'投稿记录大小',bytes(data.metadata)+' / '+bytes(limits.metadata),'包含文字、照片信息和审核备注',data.metadata/limits.metadata);
 $('cloudAlert').textContent=alerts.join('。')||'尚未设置 uniCloud 到期提醒，点击登记到期日';
 $('cloudAlert').hidden=!!plan.expiry&&!alerts.length;
}
async function refreshUsage(){
 const request=++usageVersion;
 $('refreshUsage').disabled=true;lockUsage(true);
 $('usageStatus').textContent='正在读取站内统计和上次同步记录…';
 try{
  const next=await api('usage');
  if(request===usageVersion)renderUsage(next);
 }catch(e){if(request===usageVersion)$('usageStatus').textContent='读取失败，显示的可能是上次统计。请重试或前往官方控制台核对。'}
 finally{$('refreshUsage').disabled=false;if(request===usageVersion)lockUsage(!currentUsage)}
}
$('usageTab').onclick=$('cloudAlert').onclick=()=>{
 switchPanel(false,true);
 if(!currentUsage&&!$('refreshUsage').disabled)refreshUsage();
};
$('refreshUsage').onclick=refreshUsage;
async function saveUsage(body,status){
 if(!currentUsage||$('refreshUsage').disabled)return;
 const request=++usageVersion;
 body.version=currentUsage.plan?.updated??null;
 lockUsage(true);$('refreshUsage').disabled=true;
 $(status).textContent='正在保存…';
 try{
  const next=await api('plan',body);
  if(request!==usageVersion)return;
  renderUsage(next);
  $(status).textContent=body.action==='renewal'?'已同步标准版到期日。官方总览未返回可确认的用量，原记录已保留。':body.source==='console'?'同步完成，已保存到云端。':'已保存';
  if(body.action==='report')$('reportDetails').open=false;
 }catch(e){if(request===usageVersion)$(status).textContent=e.message}
 finally{$('refreshUsage').disabled=false;if(request===usageVersion)lockUsage(false)}
}
$('planForm').onsubmit=event=>{
 event.preventDefault();
 saveUsage({action:'expiry',expiry:$('expiry').value},'planStatus');
};
$('reportForm').oninput=()=>{reportSource='manual'};
$('reportForm').onsubmit=event=>{
 event.preventDefault();
 const values={};
 for(const [key] of currentUsage.resources){
  const input=$('u-'+key);
  if(input.value!=='')values[key]=input.valueAsNumber;
 }
 if(!Object.keys(values).length){$('reportMessage').textContent='请填写至少一项用量。';return}
 saveUsage({action:'report',source:reportSource,report:{values,start:$('cycleStart').value,end:$('cycleEnd').value}},'usageStatus');
};
$('clearReport').onclick=()=>{
 if(!currentUsage)return;
 putReport(null,'manual');$('consoleText').value=$('parseStatus').textContent=$('reportMessage').textContent='';
};
$('parseUsage').onclick=async()=>{
 if(!currentUsage)return;
 const version=usageVersion;
 try{
  const {parseConsole}=await import('./quotas.js?v=1222p');
  if(version!==usageVersion)return;
  const report=parseConsole($('consoleText').value);
  if(!report)throw Error();
  putReport(report,'paste');
  $('parseStatus').textContent='已识别 '+Object.keys(report.values).length+' 项，请核对后保存。';
  $('consoleText').value='';
 }catch{$('parseStatus').textContent='未能识别，请复制含项目名、已用量和额度的总览文字。'}
};
$('syncUsage').onclick=async()=>{
 if(!currentUsage)return;
 if(typeof window.syncProject99Usage!=='function'){
  $('reportDetails').open=true;
  $('usageStatus').textContent='当前浏览器未连接本机同步工具。请用「Project99 用量同步」快捷方式打开后台，或在下方粘贴总览。';
  $('reportDetails').scrollIntoView({block:'nearest'});return;
 }
 const version=usageVersion;
 $('usageStatus').textContent='请在官方窗口完成登录，正在核对服务空间和标准版用量…';
 $('refreshUsage').disabled=true;lockUsage(true);
 let result;
 try{result=await window.syncProject99Usage()}catch{}
 $('refreshUsage').disabled=false;
 if(version!==usageVersion)return;
 lockUsage(false);
 if(!result?.report&&result?.expiry){
  await saveUsage({action:'renewal',expiry:result.expiry},'usageStatus');
  if(result.verify&&currentUsage){
   const link=element('a','前往 DCloud 核对手机号 ↗','quotaLink');
   link.href='https://dev.dcloud.net.cn/pages/user/info';link.target='_blank';link.rel='noopener noreferrer';
   $('usageStatus').append(' 控制台要求重新核验手机号实名信息，核对后请重试。 ',link);
  }
  return;
 }
 if(!result?.report){$('usageStatus').textContent='未获取到可核对的总览，请检查官网登录状态或手动导入。已保留上次记录。';return}
 const count=Object.keys(result.report.values).length;
 if(count<currentUsage.resources.length&&!confirm('本次只识别出 '+count+' 项。保存后，其他未识别的用量将留空，是否继续？')){$('usageStatus').textContent='已取消，保留上次记录。';return}
 await saveUsage({action:'report',source:'console',report:result.report,expiry:result.expiry},'usageStatus');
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
window.onbeforeunload=e=>{if(dirty()||window.siteEditor?.dirty()){e.preventDefault();e.returnValue=''}};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
startStudio();
