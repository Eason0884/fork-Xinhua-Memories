'use strict';
(()=>{
 const selected=new Map(),grid=$('wallCards'),message=$('wallMessage');
 let epoch=0,loading=false,page=0,pages=0,rows=[],filters={},controller;
 const url=id=>imageRoute('/api/studio?op=activityPhoto&id='+id);
 const all=()=>rows.length&&rows.every(p=>selected.has(p.id));
 function controls(){
  const n=selected.size,h=[...selected.values()].filter(p=>p.hidden).length;
  $('wallCount').textContent='已选 '+n+' 张';
  $('wallClear').disabled=$('wallZip').disabled=!n||loading;
  $('wallHide').disabled=n===h||loading;
  $('wallRestore').disabled=!h||loading;
  $('wallDelete').disabled=!n||n!==h||loading;
  $('wallSelect').textContent=all()?'取消本页':'全选本页';
  $('wallSelect').disabled=loading||!rows.length;
  $('wallPrev').disabled=loading||page===0;
  $('wallNext').disabled=loading||page+1>=pages;
  $('wallPager').hidden=pages<=1;
  $('wallReload').disabled=loading;
  $('wallFilters').inert=grid.inert=loading;
  for(const input of grid.querySelectorAll('input'))input.checked=selected.has(Number(input.value));
 }
 function clear(){
  epoch++;controller?.abort();loading=false;selected.clear();rows=[];page=pages=0;
  grid.replaceChildren();$('wallFilters').reset();filters={};
  message.textContent=$('wallTotals').textContent=$('wallPages').textContent='';
  controls();
 }
 function card(p){
  const item=element('article'),preview=element('button'),img=new Image();
  img.loading='lazy';img.alt=p.content.slice(0,50)||'校园照片';
  if(window.projectNetwork?.photo)img.dataset.cloudPhoto=url(p.id)+'&thumb=1';
  else img.src=url(p.id)+'&thumb=1';
  preview.append(img);
  preview.setAttribute('aria-label','查看大图 '+p.id);
  preview.onclick=()=>{
   if(window.projectNetwork?.photo)window.projectNetwork.photo($('full'),url(p.id));
   else $('full').src=url(p.id);
   $('large').showModal();
  };
  const label=element('label'),check=element('input');
  check.type='checkbox';check.value=p.id;
  check.setAttribute('aria-label','选择照片 '+p.id);
  check.onchange=()=>{
   message.textContent='';
   if(!check.checked)selected.delete(p.id);
   else if(selected.size>=50)message.textContent='单次最多选择 50 张。';
   else selected.set(p.id,p);
   controls();
  };
  label.append(check,p.hidden?'已下架':'公开中');
  const desc=element('p',p.content||'无说明');desc.title=p.content;
  item.append(preview,label,desc,element('small',(p.signature||'匿名')+' · '+fmt(p.stamp,true)),element('small','#'+p.id));
  return item;
 }
 async function load(index=0,success=''){
  const request=++epoch;
  loading=true;controls();message.textContent='正在读取照片…';
  try{
   const result=await api('wall',{...filters,page:index});
   if(request!==epoch)return;
   ({page,pages,items:rows}=result);
   $('wallTotals').textContent='公开 '+(result.total-result.hidden)+' 张 · 已下架 '+result.hidden+' 张 · 当前筛选 '+result.matches+' 张';
   $('wallPages').textContent=(page+1)+' / '+pages;
   grid.replaceChildren(...rows.map(card));
   message.textContent=success||(rows.length?'':'没有符合条件的照片。');
  }catch(e){if(request===epoch){rows=[];grid.replaceChildren();message.textContent=success+' '+e.message}}
  finally{if(request===epoch){loading=false;controls()}}
 }
 function search(){
  if(loading)return;
  selected.clear();filters={filter:$('wallFilter').value,search:$('wallQuery').value.trim()};load();
 }
 $('wallTab').onclick=()=>{switchPanel(false,false,false,false,true);search()};
 $('wallReload').onclick=$('wallFilter').onchange=search;
 $('wallFilters').onsubmit=e=>{e.preventDefault();search()};
 $('wallPrev').onclick=()=>load(page-1);
 $('wallNext').onclick=()=>load(page+1);
 $('wallClear').onclick=()=>{selected.clear();controls()};
 $('wallSelect').onclick=()=>{
  const deselect=all();
  for(const p of rows){
   if(deselect)selected.delete(p.id);
   else if(selected.size<50)selected.set(p.id,p);
  }
  message.textContent=!deselect&&!all()?'已选满 50 张。':'';
  controls();
 };
 async function change(action,label){
  const selection=[...selected.values()].filter(p=>p.hidden===(action!=='hide')).map(({id,version})=>({id,version}));
  const question=label+'所选的 '+selection.length+' 张照片？'+(action==='delete'?'原图和缩略图都会删除，无法恢复。若删完同一投稿的全部照片，说明也会删除。':'');
  if(!selection.length||loading||!confirm(question))return;
  const request=++epoch;
  loading=true;controls();message.textContent='正在处理…';
  try{
   const result=await api('moderate',{action,selection,confirmed:true});
   if(request!==epoch)return;
   selected.clear();
   if(action==='delete')currentUsage=null;
   await load(page,result.incomplete?'已移出照片墙，仍有 '+result.incomplete+' 张云文件未确认清理。':'已'+label+' '+result.count+' 张照片。');
  }catch(e){if(request===epoch){message.textContent=e.message;loading=false;controls()}}
 }
 $('wallHide').onclick=()=>change('hide','下架');
 $('wallRestore').onclick=()=>change('restore','恢复');
 $('wallDelete').onclick=()=>change('delete','永久删除');
 $('wallZip').onclick=async()=>{
  if(!selected.size||loading)return;
  const batch=++epoch,files=[];
  controller=new AbortController();loading=true;controls();
  try{
   for(const p of selected.values()){
    message.textContent='正在下载 '+(files.length+1)+' / '+selected.size;
    const res=await request(url(p.id),{signal:controller.signal,cache:'no-store'});
    if(!res.ok||!res.headers.get('content-type')?.includes('image/jpeg'))throw Error();
    const bytes=new Uint8Array(await res.arrayBuffer());
    if(batch!==epoch)return;
    files.push({name:'project99-'+p.id+'.jpg',bytes});
   }
   downloadFile(zip(files),'Project99-wall-'+files.length+'.zip');
   message.textContent='已打包 '+files.length+' 张照片。';
  }catch{if(batch===epoch)message.textContent='下载未完成，请刷新照片并确认登录状态。'}
  finally{if(batch===epoch){loading=false;controls()}}
 };
 // Store JPEG bytes without re-compression. Names contain only ASCII IDs.
 function zip(files){
  const table=Uint32Array.from({length:256},(_,c)=>{
   for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
   return c;
  });
  const chunks=[],central=[];
  let offset=0,size=0;
  for(const {name,bytes} of files){
   const file=new TextEncoder().encode(name);
   let crc=-1;
   for(const b of bytes)crc=(crc>>>8)^table[(crc^b)&255];
   const local=new DataView(new ArrayBuffer(30)),dir=new DataView(new ArrayBuffer(46));
   local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(12,33,true);
   local.setUint32(14,~crc,true);local.setUint32(18,bytes.length,true);local.setUint32(22,bytes.length,true);local.setUint16(26,file.length,true);
   dir.setUint32(0,0x02014b50,true);dir.setUint16(4,20,true);
   new Uint8Array(dir.buffer).set(new Uint8Array(local.buffer,4,26),6);
   dir.setUint32(42,offset,true);
   chunks.push(local,file,bytes);central.push(dir,file);
   offset+=30+file.length+bytes.length;size+=46+file.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
  end.setUint32(12,size,true);end.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end],{type:'application/zip'});
 }
 function openPhoto(id){
  switchPanel(false,false,false,false,true);
  $('wallQuery').value=String(id);
  search();
  $('wallQuery').focus({preventScroll:true});
  $('wallAdmin').scrollIntoView({block:'start'});
 }
 window.wallEditor={clear,openPhoto};
})();
