// Only explicit public wall submissions are eligible for moderation.
export function wallPage(notes,{filter='',search='',page=0},check){
 check(['','shown','hidden'].includes(filter)&&typeof search==='string'&&search.length<=120&&Number.isSafeInteger(page)&&page>=0);
 const items=[],needle=search.trim().toLowerCase();
 let total=0,hidden=0;
 for(const n of notes){
  if(n.board!=='wall')continue;
  for(const p of n.photos){
   total++;
   if(p.hidden)hidden++;
   if(filter&&filter!==(p.hidden?'hidden':'shown'))continue;
   if(needle&&![n.content,n.signature,n.github?.login,p.location,String(p.id)].some(s=>s?.toLowerCase().includes(needle)))continue;
   items.push({id:p.id,batch:n.id,stamp:n.stamp,signature:n.signature||n.github?.login||'',content:n.content,
    hidden:!!p.hidden,version:p.wallVersion||0});
  }
 }
 items.sort((a,b)=>Date.parse(b.stamp)-Date.parse(a.stamp));
 const pages=Math.ceil(items.length/24);
 page=Math.min(page,Math.max(0,pages-1));
 return {total,hidden,matches:items.length,pages,page,items:items.slice(page*24,page*24+24)};
}

export function moderate(data,{action,selection,confirmed},check){
 check(['hide','restore','delete'].includes(action)&&Array.isArray(selection)&&selection.length>=1&&selection.length<=50);
 check(action!=='delete'||confirmed===true,400,'请确认永久删除。');
 const photos=new Map();
 for(const n of data.notes)if(n.board==='wall')for(const p of n.photos)photos.set(p.id,p);
 const ids=new Set();
 for(const row of selection){
  check(Number.isSafeInteger(row?.id)&&!ids.has(row.id));
  const p=photos.get(row.id);
  check(p&&row.version===(p.wallVersion||0)&&!!p.hidden===(action!=='hide'),409,'照片状态已变化，请刷新后重新选择。');
  ids.add(row.id);
 }
 if(action==='delete'){
  data.notes=data.notes.filter(n=>{
   if(n.board!=='wall')return true;
   n.photos=n.photos.filter(p=>!ids.has(p.id));
   return n.photos.length>0;
  });
 }else for(const id of ids){
  const p=photos.get(id);
  p.hidden=action==='hide';p.wallVersion=(p.wallVersion||0)+1;
 }
 return [...ids];
}
