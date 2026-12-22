import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {brotliCompressSync} from 'node:zlib';
import {storage,commitVersionedJson} from '../server/storage.mjs';
import {handle} from '../server/book-service.mjs';

// Exercise the installed Blob SDK, substituting its transport only. No live writes.
const {MockAgent,setGlobalDispatcher}=createRequire(import.meta.resolve('@vercel/blob'))('undici');
const agent=new MockAgent();
agent.disableNetConnect();
setGlobalDispatcher(agent);
process.env.BLOB_READ_WRITE_TOKEN='vercel_blob_rw_fixture_test';
process.env.VERCEL_BLOB_API_URL='https://mock.invalid';
process.env.VERCEL_BLOB_RETRIES='0';
const file='/memory99/v1/book.json';
let data={notes:[],rates:{}},revision=1,reads=0,writes=0,conflict=false;
const tag=()=>'"version-'+revision+'"';
const header=(headers,key)=>new Headers(headers).get(key);
agent.get('https://fixture.private.blob.vercel-storage.com')
 .intercept({path:file+'?cache=0',method:'GET'}).reply(({headers})=>{
  reads++;
  const plain=header(headers,'accept-encoding')==='identity';
  const json=JSON.stringify(data);
  return {statusCode:200,data:plain?json:brotliCompressSync(json),responseOptions:{headers:plain?
   {etag:tag()}:{etag:'W/'+tag(),'content-encoding':'br'}}};
 }).persist();
agent.get('https://mock.invalid').intercept({method:'PUT',path:/.*/}).reply(({headers,body})=>{
 writes++;
 if(conflict){
  conflict=false;
  data.notes.push({board:'t6',content:'Another visitor',id:77,photos:[],owner:'other',stamp:new Date().toISOString()});
  revision++;
 }
 if(header(headers,'x-if-match')!==tag())return {statusCode:412,data:{error:{code:'precondition_failed'}}};
 data=JSON.parse(body);
 revision++;
 return {statusCode:200,data:{etag:tag(),pathname:file.slice(1)}};
}).persist();

const serve=handle(storage,'fixture');
let cookie;
async function call(path,method='GET',body){
 const headers={cookie,host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'};
 const res={setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},end(value){this.result=JSON.parse(value)}};
 await serve({url:'/api/book?path='+path,headers,method,body},res);
 return {status:res.statusCode||200,result:res.result};
}
try{
 const parent=(await call('board/t6')).result[0].id;
 const payload={board:'t6',parent,content:'Sample reply'};
 const reply=await call('notes','POST',payload);
 assert.equal(reply.status,201,JSON.stringify({...reply.result,reads,writes}));
 assert.equal(writes,1);
 assert.equal(data.notes.length,1);
 data.notes[0].stamp='2001-02-03T00:00:00Z';
 data.notes[0].address='opaque-test-record';
 conflict=true;
 const next=await call('notes','POST',{...payload,content:'Second reply'});
 assert.equal(next.status,201);
 assert.equal(writes,3);
 assert.equal(data.notes.find(n=>n.id===reply.result.id).address,'opaque-test-record');
 assert.equal(data.notes.length,3);
 assert.equal(data.notes.filter(n=>n.id===77).length,1);
 assert.equal(data.notes.filter(n=>n.id===next.result.id).length,1);
 assert.equal((await call('notes/'+reply.result.id,'DELETE')).status,200);
 assert.deepEqual(data.notes.map(n=>n.id),[77,next.result.id]);
 const before=writes;
 await assert.rejects(commitVersionedJson(file.slice(1),data,'W/'+tag()),/validator/);
 assert.equal(writes,before);
 const busy=handle({...storage,commit:async()=>false},'fixture');
 const res={setHeader(){},end(body){this.result=JSON.parse(body)}};
 await busy({method:'POST',headers:{cookie,host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'},url:'/api/book?path=notes',body:payload},res);
 assert.equal(res.statusCode,409);
 assert.match(res.result.error,/未保存/);
 assert.deepEqual(data.notes.map(n=>n.id),[77,next.result.id]);
 console.log('PASS Blob SDK: anonymous archive reply, strong ETag, concurrent update, withdrawal');
}finally{await agent.close()}
