'use strict';
(()=>{
 const frame=$('designFrame'),select=$('designElement'),fields=$('designFields'),theme=$('designTheme');
 const props=[...fields.querySelectorAll('[data-prop]')],globals=[...theme.querySelectorAll('[data-theme]')];
 const defaults={teal:'#20675e',ink:'#17354a',muted:'#536d77',shade:0,blur:9,font:'default'};
 let surface,base,draft,version,selected='title',options=[],changes=[],epoch=0,working=false,picking=true;
 const status=text=>$('designStatus').textContent=text;
 const dirty=()=>!!draft&&JSON.stringify(base)!==JSON.stringify(draft);
 function refresh(){
  $('designPublish').disabled=working||!surface||!dirty();
  $('designUndo').disabled=working||!changes.length;
  $('designReset').disabled=working||!surface;
  $('designReload').disabled=working;
  fields.disabled=theme.disabled=working||!surface;
 }
 function info(){
  refresh();
  status(dirty()?'修改仅在预览中可见，发布后访客才能看到。':'当前线上版本 · '+version);
 }
 function panel(global){
  fields.hidden=global;theme.hidden=!global;
  $('designOne').setAttribute('aria-pressed',String(!global));
  $('designAll').setAttribute('aria-pressed',String(global));
 }
 function mode(pick){
  picking=pick;
  $('designPick').setAttribute('aria-pressed',String(pick));
  $('designBrowse').setAttribute('aria-pressed',String(!pick));
  surface?.pick(pick);
 }
 function fill(){
  const opt=options.find(i=>i.id===selected);
  if(!opt||!draft)return;
  select.value=selected;
  const v=draft.elements[selected]||{};
  $('designTextLabel').hidden=!opt.text;
  $('designText').value=v.text??opt.text;
  $('designText').placeholder=opt.text;
  $('designUrlLabel').hidden=!opt.url;
  $('designUrl').value=v.url??opt.url??'';
  $('designHide').hidden=['panel','dialog','menu','prefs','withdrawControl','postStyle','authorStyle','captionStyle'].includes(selected);
  for(const input of props){
   const key=input.dataset.prop;
   if(key==='hidden')input.checked=!!v.hidden;
   else input.value=v[key]??(key==='color'?'#ffffff':key==='background'?'#20675e':'');
  }
  for(const input of globals)input.value=draft.theme[input.dataset.theme]??defaults[input.dataset.theme];
  surface?.select(selected);
 }
 function choose(key){
  if(!options.some(item=>item.id===key))return;
  selected=key;panel(false);fill();
 }
 function list(items){
  const replace=!items.some(item=>item.id===selected);
  options=items;
  if(replace)selected=items[0]?.id;
  const key=items.map(i=>i.id).join('/');
  if(select.dataset.list!==key){
   select.dataset.list=key;
   select.replaceChildren(...items.map(i=>new Option(i.label,i.id)));
   select.value=selected;
   fill();
  }
  $('designPage').value=frame.contentWindow.location.hash.slice(1)||'home';
 }
 function mutate(apply,group=''){
  if(!draft||working||!surface)return;
  const last=changes.at(-1);
  if(!group||last?.group!==group||Date.now()-last.time>900){
   changes.push({prior:structuredClone(draft),group,time:Date.now()});
   if(changes.length>30)changes.shift();
  }else last.time=Date.now();
  apply();surface.apply(draft);info();
 }
 function property(k,value){
  if(!selected)return;
  mutate(()=>{
   const row=draft.elements[selected]??={};
   if(value==null||value===''||value===false)delete row[k];else row[k]=value;
   if(!Object.keys(row).length)delete draft.elements[selected];
  },selected+'.'+k);
 }
 $('designText').oninput=e=>{
  const raw=e.target.value.replace(/\r\n?/g,'\n');
  const value=raw.trim()?raw:'';
  property('text',value===options.find(i=>i.id===selected)?.text?'':value);
 };
 $('designUrl').oninput=e=>{
  const raw=e.target.value.trim();
  try{
   if(raw){
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password)throw Error();
   }
  }catch{status('请输入完整的 HTTPS 链接。');$('designPublish').disabled=true;return}
  property('url',raw===options.find(i=>i.id===selected)?.url?'':raw);
 };
 for(const input of [...props,...globals])input.oninput=()=>{
  if(!input.validity.valid){status('请在允许范围内填写。');return}
  const {prop,theme:key}=input.dataset;
  const raw=input.value;
  const value=input.type==='checkbox'?input.checked:raw!==''&&(input.type==='number'||prop==='weight')?Number(raw):raw;
  if(prop)property(prop,value);
  else mutate(()=>{if(value==='')delete draft.theme[key];else draft.theme[key]=value},'theme.'+key);
 };
 async function compress(file,logo){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20000000)throw Error('请选择 20 MB 内的 JPG、PNG 或 WebP。');
  const bitmap=await createImageBitmap(file);
  try{
   const canvas=document.createElement('canvas');
   const scale=Math.min(1,(logo?224:1920)/Math.max(bitmap.width,bitmap.height));
   for(let i=0;i<8;i++){
    canvas.width=Math.max(1,Math.round(bitmap.width*scale*.87**i));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale*.87**i));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',Math.max(.6,.89-.045*i));
    if(data.startsWith('data:image/webp;')&&data.length<(logo?47000:350000))return data;
   }
  }finally{bitmap.close()}
  throw Error('图片无法压缩到可发布的大小，请选择较小的图片。');
 }
 for(const input of theme.querySelectorAll('[data-image]'))input.onchange=async()=>{
  const key=input.dataset.image,file=input.files[0],current=epoch;
  if(!file)return;
  working=true;refresh();status('正在本机处理图片…');
  try{
   const data=await compress(file,key==='logo');
   if(current===epoch){working=false;mutate(()=>draft.theme[key]=data)}
  }catch(e){if(current===epoch)status(e.message)}
  finally{input.value='';if(current===epoch){working=false;refresh()}}
 };
 for(const button of theme.querySelectorAll('[data-clear-image]'))button.onclick=()=>mutate(()=>delete draft.theme[button.dataset.clearImage]);
 function clear(){
  epoch++;surface=base=draft=null;working=false;changes=[];options=[];selected='title';
  frame.onload=null;frame.removeAttribute('src');
  select.replaceChildren();select.removeAttribute('data-list');$('designPage').length=1;
  fields.querySelectorAll('input,textarea').forEach(input=>{if(input.type!=='color')input.value=''});
  refresh();
 }
 async function open(){
  clear();const current=epoch;working=true;refresh();status('正在载入网站…');
  try{
   const result=await api('design');
   if(epoch!==current)return;
   version=result.version;base=result.design;draft=structuredClone(base);
   frame.onload=()=>{
    if(epoch!==current||!frame.contentWindow.location.search.includes('preview=1'))return;
    surface=frame.contentWindow.projectSurface;
    working=false;refresh();
    if(!surface){status('预览加载失败，请重新载入。');return}
    $('designPage').length=1;
    for(const [k,name] of surface.pages)$('designPage').add(new Option(name,k));
    surface.connect(choose,list);surface.apply(draft);mode(true);panel(false);fill();info();
   };
   frame.src='./index.html?preview=1#home';
  }catch(e){if(epoch===current){working=false;refresh();status(e.message)}}
 }
 $('designTab').onclick=()=>{
  switchPanel(false,false,true);
  if(!surface&&!working)open();
 };
 $('designPage').onchange=e=>{
  if(!surface)return;
  const w=frame.contentWindow;
  for(const dialog of w.document.querySelectorAll('dialog[open]'))dialog.close();
  w.location.hash=e.target.value;
 };
 $('designOne').onclick=()=>panel(false);$('designAll').onclick=()=>panel(true);
 $('designPick').onclick=()=>mode(true);$('designBrowse').onclick=()=>mode(false);
 $('designSize').onclick=e=>e.target.setAttribute('aria-pressed',String(frame.classList.toggle('phone')));
 select.onchange=()=>choose(select.value);
 $('designClear').onclick=()=>{mutate(()=>delete draft.elements[selected]);fill()};
 $('designUndo').onclick=()=>{
  if(!changes.length||working)return;
  draft=changes.pop().prior;surface.apply(draft);fill();info();
 };
 $('designReset').onclick=()=>{
  if(confirm('在预览中恢复全站默认样式和文案？发布前仍可撤销。')){
   mutate(()=>draft={elements:{},theme:{}});fill();
  }
 };
 $('designReload').onclick=()=>{if(!dirty()||confirm('丢弃本次未发布的编辑，重新读取线上版本？'))open()};
 $('designPublish').onclick=async()=>{
  if(working||!dirty())return;
  if(new Blob([JSON.stringify(draft)]).size>490000){status('配置过大，请压缩图片或精简文字。');return}
  if(!confirm('将预览中的更改发布到互动网站？'))return;
  const current=epoch;
  working=true;refresh();status('正在发布…');
  try{
   const result=await api('design',{version,design:draft});
   try{localStorage.removeItem('p99.defaultDesign.v1')}catch{}
   if(current!==epoch)return;
   version=result.version;base=structuredClone(draft);
   status('已发布版本 '+version+'，本机重新打开可见，其他访客最多约 5 分钟后刷新可见。');
   if(changes.length)changes.at(-1).group='';
  }catch(e){if(current===epoch)status(e.message)}
  finally{if(current===epoch){working=false;refresh()}}
 };
 window.siteEditor={dirty,clear};
 refresh();
})();
