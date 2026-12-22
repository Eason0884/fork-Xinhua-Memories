import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const src=await readFile('network.js','utf8');
function create(route){
 const window={},calls=[];
 runInNewContext(src,{window,document:{addEventListener(){}},location:{origin:'https://local.test'},URL,AbortController,Response,
  setTimeout:(fn,t)=>setTimeout(fn,t===1500?8:t),clearTimeout,
  fetch:async(url,opts)=>{calls.push(url);return route(url,opts)}});
 return {...window.projectNetwork,calls};
}
const list='/api/studio?op=list',save='/api/studio?op=save',alt='/api/standby?op=list';
for(const kind of ['fail','archive','hang','throw']){
 const client=create((url,{signal})=>{
  if(url===alt)return new Response('live');
  if(kind==='fail')return new Response('',{status:503});
  if(kind==='archive')return new Response('old',{headers:{'X-Project99-Archive':'1'}});
  if(kind==='hang')return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  throw Error('offline');
 });
 assert.equal(await (await client.request(list)).text(),'live');
 assert.deepEqual(client.calls,[list,alt]);
 assert.equal(client.preferred(save),'/api/standby?op=save');
}
for(const [url,method,status] of [[list,'GET',401],[list,'GET',403],[save,'POST',503],['/api/book?path=notes','POST',503],['/api/book?path=notes/9','DELETE',503]]){
 const client=create(()=>new Response('',{status}));
 assert.equal((await client.request(url,{method})).status,status);
 assert.deepEqual(client.calls,[url]);
}
console.log('PASS slow reads, unavailable storage, archive fallback, permissions and no replay of writes');
