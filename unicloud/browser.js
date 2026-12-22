'use strict';
(()=>{
 const endpoint=__CLOUD_ENDPOINT__;
 const localKey='project99.visitor.v1',sessionKey='project99.studio.v1';
 let visitor,session;
 try{visitor=localStorage.getItem(localKey)}catch{}
 if(!/^[a-f0-9]{64}$/.test(visitor||'')){
  visitor=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
  try{localStorage.setItem(localKey,visitor)}catch{}
 }
 try{session=sessionStorage.getItem(sessionKey)}catch{}
 function remember(value){
  session=value;
  try{value?sessionStorage.setItem(sessionKey,value):sessionStorage.removeItem(sessionKey)}catch{}
 }
 async function request(path,options={}){
  if(!/^\/api\/(book|studio)\?/.test(path))throw Error('Invalid route');
  const admin=path.startsWith('/api/studio?');
  const op=new URL(path,location.origin).searchParams.get('op');
  const packet={path,method:options.method||'GET',body:options.body?JSON.parse(options.body):undefined};
  if(admin)packet.session=session;
  else packet.visitor=visitor;
  if(admin&&op==='logout')remember(null);
  const r=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
   referrerPolicy:'no-referrer',signal:options.signal||(AbortSignal.timeout?.(45000)),
   headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(packet)});
  const payload=await r.json().catch(()=>null);
  if(!payload||typeof payload!=='object'||payload.errCode||payload.errorCode)
   return Response.json({error:'当前无法连接云端，请稍后重试。'},{status:503});
  if(admin&&r.status===401&&session===packet.session)remember(null);
  if(admin&&op==='login'&&r.ok&&payload.session){remember(payload.session);delete payload.session}
  if(payload.jpeg){
   const s=atob(payload.jpeg),bytes=new Uint8Array(s.length);
   for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
   return new Response(bytes,{headers:{'Content-Type':'image/jpeg'}});
  }
  const headers={'Content-Type':'application/json'};
  if(payload.archiveOnly)headers['X-Project99-Archive']='1';
  return new Response(JSON.stringify(payload.archiveOnly?payload.records:payload),{status:r.status,headers});
 }
 const pending=new WeakMap();
 const visible='IntersectionObserver' in window?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){
   visible.unobserve(e.target);
   pending.get(e.target)?.();
  }
 },{rootMargin:'260px'}):null;
 function photo(img,path){
  visible?.unobserve(img);
  pending.delete(img);
  if(img.src?.startsWith('blob:'))URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  if(!path)return;
  const load=async()=>{
   try{
    const r=await request(path);
    if(!r.ok||r.headers.get('content-type')!=='image/jpeg')throw Error('unavailable');
    const file=await r.blob();
    if(pending.get(img)===load&&img.isConnected)img.src=URL.createObjectURL(file);
   }catch{
    if(pending.get(img)===load)img.dispatchEvent(new Event('error'));
   }
  };
  pending.set(img,load);
  if(img.loading==='lazy'&&visible)visible.observe(img);
  else load();
 }
 function visit(node,added){
  if(node.nodeType!==1)return;
  const imgs=node.matches('img')?[node]:node.querySelectorAll('img');
  for(const img of imgs){
   if(!added&&!img.isConnected&&pending.has(img))photo(img,null);
   if(added&&img.dataset.cloudPhoto&&!pending.has(img))photo(img,img.dataset.cloudPhoto);
  }
 }
 new MutationObserver(changes=>{
  for(const c of changes){
   for(const n of c.removedNodes)visit(n,false);
   for(const n of c.addedNodes)visit(n,true);
  }
 }).observe(document.documentElement,{subtree:true,childList:true});
 window.projectNetwork={request,preferred:url=>url,photo};
})();
