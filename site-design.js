'use strict';
// All changes are applied to the visitor UI, never to arbitrary HTML or submitted text.
(()=>{
 if(mode!=='live')return;
 const preview=window.projectPreview;
 const root=document.documentElement;
 const fixed=[
  ['#logo','brand','左上角站名'],['.headline h1','title','封面标题'],['.headline h1 span','suffix','标题后缀'],
  ['.address','tagline','封面副标题'],['.coverLinks .enter:not(.repoLink)','enter','翻开回忆录'],
  ['.repoLink','repo','GitHub 按钮'],['.credit','credit','页脚署名'],['.credit a','author','维护者链接'],
  ['.settingsLaunch','settings','网页设置'],['footer a.tour','tour','校园漫游'],['.write','write','右上角投稿'],
  ['#musicLaunch','music','音乐入口'],['#book','panel','回忆录面板'],['nav','menu','导航胶囊'],
  ['.yearFolder[href="#y2026"]','folder','2026 届文件夹'],
  ...Object.keys(cohorts).filter(k=>k!=='y2026').map(k=>['.yearFolder[href="#'+k+'"]',digest('folder:'+k),pages[k]+'文件夹']),['#prefs','prefs','设置面板'],['#modal','dialog','对话框']
 ];
 const excluded='#musicRoom,#visitorAccount,.ghAuthor,.useGithub,script,style,svg,blockquote,.entry,.print,.viewer,figure,.upload,.thumbs,.error,.privacyText,.check,.progress,[role=status],#toast,#counter,#lens,#songStatus,#sizeValue,#prefsStatus,#shareStatus,#submitted,#uploads,#light,#view,option,output,time';
 const publishedImages=[['cover','#view img'],['logo','#logo img']].map(([k,sel])=>[k,$(sel),$(sel).getAttribute('src')]);
 const originals=new WeakMap(),styles=new WeakMap(),links=new WeakMap();
 let state={theme:{},elements:{}},items=new Map(),scheduled=false,selection='',picking=false,onPick,onChange;
 function digest(value){
  let n=2166136261;
  for(const ch of value)n=Math.imul(n^ch.codePointAt(0),16777619);
  return 'label.'+(n>>>0).toString(36);
 }
 function styleNode(el,v){
  if(!styles.has(el)&&!v)return;
  const rules={color:v?.color,backgroundColor:v?.background,fontSize:v?.size&&v.size+'px',
   fontWeight:v?.weight,borderRadius:v?.radius!=null?v.radius+'px':null,
   translate:v?.x||v?.y?(v.x||0)+'px '+(v.y||0)+'px':null};
  if(!styles.has(el))styles.set(el,Object.fromEntries(Object.keys(rules).map(k=>[k,el.style[k]])));
  for(const [prop,value] of Object.entries(rules))el.style[prop]=value??styles.get(el)[prop];
  el.toggleAttribute('data-design-hidden',!!v?.hidden);
 }
 function add(el,id,label,node,placeholder=false){
  if(!el)return;
  const original=node?originals.get(node):null;
  const text=original?.trim()||'';
  const v=state.elements[id];
  if(node){
   const multiline=v?.text?.includes('\n')??false;
   // Preserve author-entered breaks, not indentation from the HTML template.
   const next=multiline?v.text:v?.text?original.replace(text,()=>v.text):original;
   if(placeholder){if(el.placeholder!==next)el.placeholder=next}
   else{
    el.toggleAttribute('data-design-lines',multiline);
    if(node.data!==next)node.data=next;
   }
  }
  let url;
  if(el.matches('a[target="_blank"]')){
   if(!links.has(el))links.set(el,el.href);
   url=links.get(el);
   const href=v?.url&&/^https:\/\//i.test(v.url)?v.url:url;
   if(el.href!==href)el.href=href;
  }
  styleNode(el,v);
  if(preview){
   el.dataset.pickId=id;
   el.toggleAttribute('data-selected',id===selection);
   if(!el.closest('[hidden],dialog:not([open])')&&!items.has(id)){
    items.set(id,{id,label,text,url,el,placeholder});
   }
  }
 }
 function scan(){
  scheduled=false;
  items=new Map();
  const chosen=new Map();
  for(const [selector,key,label] of fixed){
   const el=$(selector);if(el)chosen.set(el,[key,label]);
  }
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT,{
   acceptNode:el=>el.matches(excluded)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
  });
  let el;
  while(el=walker.nextNode()){
   const preset=chosen.get(el);
   const placeholder=el.matches('input[placeholder],textarea[placeholder]');
   const node=placeholder?el:[...el.childNodes].find(n=>n.nodeType===3&&n.data.trim());
   if(!node&&!preset&&!el.matches('button[aria-label],a[aria-label]'))continue;
   if(node&&!originals.has(node))originals.set(node,placeholder?el.placeholder:node.data);
   const text=node?originals.get(node).trim():el.getAttribute('aria-label')||'';
   if(!preset&&(!text||text.length>500||/^\d+([ /个条]|$)/.test(text)&&!el.matches('.row b,.folderFace strong')))continue;
   const label=preset?.[1]||(placeholder?'输入提示 · ':'')+text.slice(0,36);
   const room=el.matches('.row b')?boards[el.closest('.row').hash.slice(1)]:null;
   const key=preset?.[0]||digest((room?.year&&room.year!=='y2026'?room.year+':':'')+(placeholder?'placeholder:':'')+text);
   add(el,key,label,node,placeholder);
  }
  // Archive entries have permanent negative IDs. Never put live submissions in site settings.
  if(preview||Object.keys(state.elements).some(k=>k.startsWith('archive.')))for(const el of $$('.entry[id^="n-"] > p')){
   const node=el.firstChild;
   if(!node||node.nodeType!==3)continue;
   if(!originals.has(node))originals.set(node,node.data);
   const id='archive.'+el.parentElement.id.slice(2);
   add(el,id,'原文档 · '+originals.get(node).slice(0,20),node);
   el.toggleAttribute('data-corrected',!!state.elements[id]?.text);
  }
  for(const [selector,key,label] of [
   ['.entry:not([id^="n-"]) > p','postStyle','新投稿正文样式'],
   ['.entry > .meta strong,.print .meta strong','authorStyle','投稿署名样式'],
   ['.print > p','captionStyle','照片说明样式'],
   ['.entry [data-act="reply"]','replyControl','回复按钮'],
   ['.entry [data-act="remove"],.print [data-act="remove"]','withdrawControl','撤回按钮']
  ]){
   if(!preview&&!state.elements[key])continue;
   for(const el of $$(selector)){
    const node=key.endsWith('Control')?[...el.childNodes].find(n=>n.nodeType===3&&n.data.trim()):null;
    if(node&&!originals.has(node))originals.set(node,node.data);
    add(el,key,label,node);
   }
  }
  tabs.forEach((tab,i)=>{
   labels[i].dataset.label=tab.textContent;
   labels[i].toggleAttribute('data-design-lines',tab.hasAttribute('data-design-lines'));
   labels[i].style.fontSize=tab.style.fontSize;
  });
  for(const row of $$('.directory .row')){
   const b=boards[row.hash.slice(1)];
   if(b)row.dataset.key=b.year?row.querySelector('b').textContent+' '+b.name:row.hash.slice(2)+' '+row.textContent+' '+b.name+' '+b.hint;
  }
  const brand=state.elements.brand?.text||($('.headline h1').textContent.trim()||title);
  const heading=book.querySelector('h2')?.textContent||pages[route];
  document.title=route==='home'?brand:(heading||'回忆录')+' · '+brand;
  queueMeasurement();
  onChange?.([...items.values()].map(({el,...value})=>value));
 }
 function queue(){
  if(!scheduled){scheduled=true;requestAnimationFrame(scan)}
 }
 function apply(design){
  state=design;
  const t=state.theme;
  for(const key of ['ink','teal','muted'])t[key]?root.style.setProperty('--'+key,t[key]):root.style.removeProperty('--'+key);
  root.style.setProperty('--site-shade',String((t.shade||0)/100));
  root.style.setProperty('--site-blur',(t.blur??9)+'px');
  root.dataset.siteFont=t.font||'default';
  for(const [k,img,original] of publishedImages){
   const src=t[k]||original;
   if(img.getAttribute('src')===src)continue;
   // A matching picture source takes precedence over img.src.
   if(k==='cover')for(const source of img.parentElement.querySelectorAll('source')){
    source.dataset.media??=source.media;
    source.media=t.cover?'not all':source.dataset.media;
   }
   img.setAttribute('src',src);
  }
  scan();
 }
 const observer=new MutationObserver(changes=>{
  // Search toggles one hidden attribute per thread. It doesn't change any labels.
  if(changes.some(c=>!c.target.closest?.('#musicRoom')&&(c.type==='childList'||!c.target.matches('.entry,.row'))))queue();
 });
 function watch(){
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
  addEventListener('hashchange',queue);
 }
 if(preview){
  root.dataset.preview='true';
  document.addEventListener('click',event=>{
   const target=event.target.closest('[data-pick-id]');
   if(picking&&target){
    event.preventDefault();event.stopImmediatePropagation();
    onPick?.(target.dataset.pickId);return;
   }
   if(event.target.closest('a[target="_blank"],[data-act="remove"],[type="submit"],#shareSite')){
    event.preventDefault();event.stopImmediatePropagation();
   }
  },true);
  document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
  window.projectSurface={
   connect(pick,change){onPick=pick;onChange=change;watch();scan()},
   apply,
   select(key){
    selection=key;
    for(const old of $$('[data-selected]'))old.removeAttribute('data-selected');
    items.get(key)?.el.setAttribute('data-selected','');
   },
   pick(value){picking=value;root.toggleAttribute('data-picking',value)},
   pages:[...Object.entries(pages),...Object.entries(boards).map(([k,b])=>[k,boardTitle(b)])]
  };
 }else{
  // Persist only the time that the server confirmed the default theme.
  // Never persist an edited page, uploaded cover, drafts or submission data here.
  const key='p99.defaultDesign.v1';
  try{
   const age=Date.now()-Number(localStorage.getItem(key));
   if(age>=0&&age<300000)return;
  }catch{}
  api('design').then(design=>{
   if(!design?.elements||!design.theme)return;
   if(!Object.keys(design.elements).length&&!Object.keys(design.theme).length){
    try{localStorage.setItem(key,String(Date.now()))}catch{}
    return;
   }
   if(Object.keys(design.elements).length)watch();
   apply(design);
  }).catch(()=>{}); // Keep the default page usable when configuration cannot be read.
 }
})();
