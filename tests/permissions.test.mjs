import assert from 'node:assert/strict';
import sharp from 'sharp';
import {handle} from '../server/book-service.mjs';
let state={notes:[],rates:{},etag:0};
const pics=new Map();
const db={
 async read(){return structuredClone(state)},
 async commit(data){if(data.etag!==state.etag)return false;state={...structuredClone(data),etag:data.etag+1};return true},
 async upload(id,data){pics.set(id,data)},
 async discard(ids){ids.forEach(id=>pics.delete(id))},
 async photo(id){return pics.get(id)}
};
const app=handle(db,'unit-test');
function visitor(){
 let cookie;
 return async(path,method='GET',body,origin='https://example.com')=>{
  const headers={cookie,origin,host:'example.com','content-type':'application/json'};
  const req={method,headers,body,url:'/api/book?path='+path};
  let result;
  const res={setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},end(data){result=Buffer.isBuffer(data)?data:JSON.parse(data)}};
  await app(req,res);
  return {result,status:res.statusCode||200};
 };
}
const a=visitor(),b=visitor();
const old=(await a('board/t6')).result;
assert.equal(old.length,44);
const note={board:'t6',content:'test'};
const first=await Promise.all([a('notes','POST',{...note,signature:'  标记  '}),b('notes','POST',{...note,signature:'  '})]);
assert.deepEqual(first.map(r=>r.status),[201,201]);
assert.equal(state.notes.length,2);
const parent=first[0].result.id;
const ordered=(await b('board/t6')).result;
assert.deepEqual(ordered.slice(0,old.length),old);
assert.deepEqual(ordered.slice(old.length).map(n=>n.id),state.notes.map(n=>n.id));
assert.equal(ordered.find(n=>n.id===parent).signature,'标记');
assert.equal(ordered.find(n=>n.id===first[1].result.id).signature,undefined);
for(const signature of ['<x>','a'.repeat(21),'a\nb','123@site.com',123])
 assert.equal((await b('notes','POST',{...note,signature})).status,400);
assert.equal((await b('notes/'+parent,'DELETE')).status,404);
assert.equal((await b('notes','POST',{...note,parent})).status,201);
assert.equal((await a('notes','POST',{...note,parent:old[0].id,signature:'回复者'})).status,201);
assert.equal((await b('board/t6')).result[0].replies.at(-1).signature,'回复者');
assert.equal((await b('notes','POST',{...note,parent:old[0].id,board:'c1'})).status,409);
assert.equal((await b('notes','POST',note,'https://not-the-site.test')).status,403);
assert.equal((await a('notes/'+parent,'DELETE')).status,200);
assert.equal(state.notes.length,2);
const sample=await sharp({create:{width:40,height:20,channels:3,background:'blue'}}).withMetadata().jpeg().toBuffer();
const photo={data:'data:image/jpeg;base64,'+sample.toString('base64'),location:'操场'};
const entry={board:'photos',photos:[photo],permission:true};
assert.equal((await a('notes','POST',{...entry,permission:false})).status,400);
assert.equal((await a('notes','POST',{...entry,photos:[{...photo,location:''}]})).status,400);
const post=await a('notes','POST',entry);
assert.equal(post.status,201);
const id=(await a('board/photos')).result[0].photos[0].id;
assert.equal((await b('board/photos')).result.length,0);
assert.equal((await b('photo/'+id)).status,404);
const wall={board:'wall',photos:[photo],publicWall:true,content:'校园的春天'};
assert.equal((await b('notes','POST',{...wall,publicWall:false,permission:true})).status,400);
assert.equal((await b('notes','POST',{...wall,photos:[]})).status,400);
assert.equal((await b('notes','POST',{...wall,parent:post.result.id})).status,400);
const shared=await b('notes','POST',wall);
assert.equal(shared.status,201);
const cards=(await a('board/wall')).result;
assert.equal(cards.length,1);
assert.equal(cards[0].mine,false);
assert.equal(cards[0].content,wall.content);
const publicId=cards[0].photos[0].id;
assert.notEqual(publicId,id);
assert.equal((await a('photo/'+publicId)).status,200);
assert.equal((await a('notes/'+shared.result.id,'DELETE')).status,404);
assert.equal((await b('notes/'+shared.result.id,'DELETE')).status,200);
assert.equal((await a('photo/'+publicId)).status,404);
assert.equal((await a('board/wall')).result.length,0);
assert.equal((await a('board/photos')).result.length,1);
assert.equal((await sharp((await a('photo/'+id)).result).metadata()).exif,undefined);
assert.equal((await a('notes/'+post.result.id,'DELETE')).status,200);
assert.equal(pics.size,0);
assert.equal((await a('photo/'+id)).status,404);
assert.equal((await a('board/photos')).result.length,0);
console.log('PASS concurrent insert, reply, old archive, origin, owner, photos, EXIF, deletion');

{
const author=visitor(),reader=visitor();
const initial=(await reader('counts')).result;
for(const year of [2027,2028])for(let i=1;i<=13;i++){
 const board='c'+year+String(i).padStart(2,'0');
 assert.equal(initial[board],0);
 assert.deepEqual((await reader('board/'+board)).result,[]);
}
const created=await author('notes','POST',{board:'c202701',content:'first class'});
assert.equal(created.status,201);
const parent=created.result.id;
for(const board of ['c1','c202702','c202801']){
 assert.equal((await author('notes','POST',{board,parent,content:'wrong class'})).status,409);
 assert(!(await reader('board/'+board)).result.some(n=>n.id===parent));
}
assert.equal((await author('notes','POST',{board:'c202701',parent,content:'reply'})).status,201);
assert.equal((await reader('board/c202701')).result[0].replies[0].content,'reply');
assert.equal((await author('notes','POST',{board:'c202813',content:'last class'})).status,201);
const after=(await reader('counts')).result;
assert.deepEqual(after,{...initial,c202701:1,c202813:1});
for(const board of ['c202601','c202700','c202814','c202901']){
 assert.equal((await reader('board/'+board)).status,400);
 assert.equal((await author('notes','POST',{board,content:'invalid'})).status,400);
}
assert.equal((await author('notes/'+parent,'DELETE')).status,200);
assert.deepEqual((await reader('board/c202701')).result,[]);
console.log('PASS cohort class isolation, counts, replies, invalid rooms and withdrawal');
}

const offline=handle({async read(){throw Error('simulated outage')}},'test');
async function unavailable(path){
 const headers={};let data;
 const res={setHeader(k,v){headers[k]=v},end(raw){data=JSON.parse(raw)}};
 await offline({method:'GET',url:'/api/book?path='+path,headers:{}},res);
 return {data,headers,code:res.statusCode};
}
const fallback=await unavailable('board/t6');
assert.equal(fallback.headers['X-Project99-Archive'],'1');
assert.equal(fallback.data.length,44);
assert.equal((await unavailable('board/photos')).code,503);
assert.equal((await unavailable('board/wall')).code,503);
console.log('PASS archive-only fallback and unavailable photo reporting');
