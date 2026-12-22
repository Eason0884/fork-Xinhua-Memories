'use strict';
// Reads can fall back. A write is always sent once, via the last working route.
(()=>{
 let alternateUntil=0;
 const other=url=>url.replace(/^\/api\/(book|studio)\?/,'/api/standby?');
 const preferred=url=>Date.now()<alternateUntil?other(url):url;
 async function request(url,options={}){
  const op=new URL(url,location.origin).searchParams.get('op');
  if(op==='login'||op==='shell'||!url.startsWith('/api/'))return fetch(url,options);
  const primary=preferred(url);
  const canRetry=(!options.method||options.method==='GET')||
   (options.method==='POST'&&url.startsWith('/api/studio?')&&['activity','address'].includes(op));
  if(!canRetry||other(url)===url)return fetch(primary,options);
  const secondary=primary===url?other(url):url;
  const stops=[new AbortController(),new AbortController()];
  const cancel=()=>stops.forEach(c=>c.abort());
  const signal=options.signal;
  if(signal?.aborted)throw signal.reason;
  signal?.addEventListener('abort',cancel,{once:true});
  let wake,timer;
  const delayed=new Promise(resolve=>{wake=resolve;timer=setTimeout(resolve,1500)});
  const attempt=async (path,index)=>{
   try{
    const response=await fetch(path,{...options,signal:stops[index].signal});
    if(response.status>=500||response.headers.get('X-Project99-Archive')==='1')throw response;
    return {response,index,path};
   }catch(e){wake();throw e}
  };
  const deadline=setTimeout(cancel,10500);
  try{
   const winner=await Promise.any([attempt(primary,0),delayed.then(()=>attempt(secondary,1))]);
   stops[1-winner.index].abort();
   if(winner.response.ok)alternateUntil=winner.path===url?0:Date.now()+60000;
   return winner.response;
  }catch(group){
   const responses=group.errors.filter(e=>e instanceof Response);
   const archived=responses.find(r=>r.headers.get('X-Project99-Archive')==='1');
   if(archived)return archived;
   if(responses.length)return responses[0];
   throw group.errors[0];
  }finally{
   clearTimeout(timer);clearTimeout(deadline);
   signal?.removeEventListener('abort',cancel);
  }
 }
 // Retry only images from the site's own photo endpoints, once per failed URL.
 const tried=new WeakMap();
 document.addEventListener('error',event=>{
  const img=event.target;
  if(!(img instanceof HTMLImageElement)||!img.getAttribute('src'))return;
  const url=new URL(img.src);
  if(url.origin!==location.origin||!['/api/book','/api/studio','/api/standby'].includes(url.pathname))return;
  const admin=['photo','activityPhoto'].includes(url.searchParams.get('op'));
  if(!admin&&!url.searchParams.get('path')?.startsWith('photo/'))return;
  if(tried.get(img)===url.href){tried.delete(img);return}
  url.pathname=url.pathname==='/api/standby'?(admin?'/api/studio':'/api/book'):'/api/standby';
  tried.set(img,url.href);
  event.stopImmediatePropagation();
  img.src=url.href;
 },true);
 window.projectNetwork={request,preferred};
})();
