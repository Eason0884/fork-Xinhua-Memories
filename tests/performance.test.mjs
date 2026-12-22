import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const html=await readFile('index.html','utf8');
assert.match(html,/<source type="image\/avif" media="\(max-aspect-ratio: 3\/4\)" srcset="\.\/summer-tall\.avif">/);
assert.match(html,/summer-wide\.avif[\s\S]*<img src="\.\/summer.png" fetchpriority="high" alt="">/);
assert.equal(html.match(/fetchpriority="high"/g)?.length,1);
assert.match(html,/as="font"[^>]*cover\.woff2/);
assert.doesNotMatch(html,/as="font"[^>]*serif\.woff2/);
for(const [asset,limit] of Object.entries({'cover.woff2':9000,'summer-tall.avif':110000,'summer-wide.avif':220000,'summer-small.webp':35000})){
 const {size}=await stat(asset);
 assert(size>0&&size<=limit,asset+' exceeds the cover budget');
}

// Exercise the same API wrapper as the classic script with a fake clock and transport.
const app=await readFile('app.js','utf8');
const requests=[],handlers={},timers=new Set();
let now=0,answer=()=>Response.json([]);
const context={
 published:false,window:{},performance:{now:()=>now},
 addEventListener:(type,fn)=>{handlers[type]=fn},
 document:{addEventListener:(type,fn)=>{handlers[type]=fn}},
 setTimeout:fn=>{timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn),
 apiPath:path=>path,fetch:async(path,options)=>{requests.push([path,options.method]);return answer()}
};
const api=runInNewContext(app.slice(app.indexOf('const recentReads='),app.indexOf('const nav='))+'\napi',context);
async function countRequests(n,...paths){
 const before=requests.length;
 await Promise.all(paths.map(path=>api(path)));
 assert.equal(requests.length-before,n,paths.join(', '));
}
const board='board/t6';
await countRequests(2,board,board,'counts','counts');
await countRequests(0,board,'counts');
now+=8100;
await countRequests(1,board,'counts');
now+=12000;
await countRequests(1,'counts');
await countRequests(4,'board/photos','board/photos','board/wall','board/wall');
for(const method of ['POST','DELETE']){
 await api('notes',method,{});
 await countRequests(2,board,'counts');
}
handlers.pagehide();
assert.equal(timers.size,0);
answer=()=>Response.json({error:'retry'},{status:503});
await assert.rejects(api(board),/retry/);
answer=()=>Response.json([],{headers:{'X-Project99-Archive':'1'}});
assert((await api(board)).archiveOnly);
answer=()=>Response.json([]);
await countRequests(1,board);
context.document.hidden=true;
handlers.visibilitychange();
await countRequests(1,board);
await countRequests(8,...Array.from({length:8},(_,i)=>'board/c'+(i+1)));
assert(timers.size<=5);
handlers.pagehide();
assert.equal(timers.size,0);
console.log('PASS cover budget, deduplicated reads, expiry, privacy exclusions and write invalidation');
