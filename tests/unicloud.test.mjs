import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
import {handle} from '../server/book-service.mjs';
import {EventEmitter} from 'node:events';
import {connectCloud,tryAddresses,openChannel} from '../server/unicloud.mjs';
import gateway from '../server/cloud-gateway.cjs';

const bytes=()=>randomBytes(32).toString('hex');
const network=[{address:'192.0.2.1'},{address:'192.0.2.2'}];
for(const [beforeSend,read,canRetry] of [[true,false,true],[false,false,false],[false,true,true]]){
 const attempts=[];
 const operation=tryAddresses(network,read,new AbortController().signal,async address=>{
  attempts.push(address);
  if(attempts.length===1)throw Object.assign(Error('test'),{code:'ETIMEDOUT',beforeSend});
  return 'ok';
 });
 if(canRetry)assert.equal(await operation,'ok');
 else await assert.rejects(operation);
 assert.deepEqual(attempts,network.slice(0,canRetry?2:1).map(n=>n.address));
}
const candidates=[];
let deliveries=0;
await new Promise((resolve,reject)=>{
 openChannel({host:'test.invalid',addresses:network},(error,socket)=>{
  if(error)return reject(error);
  deliveries++;
  assert.equal(socket,candidates[1]);
  assert.equal(candidates[0].destroyed,true);
  resolve();
 },options=>{
  assert.equal(options.servername,'test.invalid');
  assert.equal(options.rejectUnauthorized,true);
  const socket=new EventEmitter();
  socket.destroy=()=>{socket.destroyed=true};
  candidates.push(socket);
  if(candidates.length===2)queueMicrotask(()=>socket.emit('secureConnect'));
  return socket;
 },5);
});
candidates[0].emit('secureConnect');
assert.equal(deliveries,1);
const secret=bytes(),master=bytes();
const endpoint='https://test.dev-hz.cloudbasefunction.cn/p99-'+bytes().slice(0,30);
const files=new Map(),rows=new Map();
const collection={
 async count(){return {total:rows.size}},
 doc(id){
  return {async get(){return {data:rows.has(id)?[structuredClone(rows.get(id))]:[]}},async remove(){rows.delete(id)}};
 },
 async add(doc){if(rows.has(doc._id))throw Error('duplicate');rows.set(doc._id,doc)},
 where({_id,rev}){return {async update(change){
  if(rows.get(_id)?.rev!==rev)return {updated:0};
  Object.assign(rows.get(_id),change);return {updated:1};
 }}}
};
const cloud={
 database:()=>({collection:name=>{assert.equal(name,'p99_notes');return collection}}),
 async uploadFile({cloudPath,fileContent}){files.set(cloudPath,fileContent);return {fileID:cloudPath}},
 async getTempFileURL({fileList}){return {fileList:fileList.map(id=>({tempFileURL:'https://test.invalid/'+id}))}},
 async deleteFile({fileList}){for(const key of fileList)files.delete(key)}
};
const mock=async(url,options)=>{
 if(url instanceof URL)return new Response(files.get(url.pathname.slice(1)));
 assert.equal(url,endpoint);
 const response=await gateway.handle({body:options.body},cloud,secret);
 return new Response(response.body,{status:response.statusCode});
};
const config=endpoint+'|'+secret;
const {db,auth,githubOptions,rateKey}=connectCloud(config,master,mock);
assert.equal((await gateway.handle({body:'{}'},cloud,secret)).statusCode,403);
await assert.rejects(connectCloud(endpoint+'|'+bytes(),master,mock).db.read());
assert.equal(await githubOptions.config.read(),null);
const saved=Buffer.from('synthetic');
await githubOptions.config.create(saved);
await assert.rejects(githubOptions.config.create(Buffer.from('replace')));
assert.deepEqual(await githubOptions.config.read(),saved);
assert.deepEqual(await auth.read(),{list:[]});
assert(await auth.commit({list:[{session:'example'}]}));
assert(!await auth.commit({list:[]}));
assert.equal((await auth.read()).list[0].session,'example');
const service=handle(db,rateKey,master);
function visitor(){
 let cookie;
 return async(path,body,method=body?'POST':'GET')=>{
  const req={url:'/api/book?path='+path,body,method,headers:{cookie,host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'}};
  let result;
  const res={setHeader(name,value){if(name==='Set-Cookie')cookie=value.split(';')[0]},end(value){result=Buffer.isBuffer(value)?value:JSON.parse(value)}};
  await service(req,res);
  return [res.statusCode??200,result];
 };
}
const a=visitor(),b=visitor(),message='Test note';
const pair=await Promise.all([a('notes',{board:'t2',content:message}),b('notes',{board:'c1',content:message})]);
assert.deepEqual(pair.map(r=>r[0]),[201,201]);
assert.equal((await db.read()).notes.length,2);
const [randomStatus,randomPick]=await a('random');
assert.equal(randomStatus,200);
assert.equal(typeof randomPick.content,'string');
assert(Array.isArray(randomPick.photos));
assert.equal(Object.hasOwn(randomPick,'owner'),false);
assert.match(randomPick.board,/^(?:food|t(?:[1-9]|1[0-8]))$/);
assert(Number.isSafeInteger(randomPick.id));
assert(!JSON.stringify([...rows.values()]).includes(message));
await assert.rejects(connectCloud(config,bytes(),mock).db.read());
const first=await db.read(),second=await db.read();
first.notes[0].stamp='2001-02-03T00:00:00Z';
first.notes[0].address='opaque-test-record';
first.plan={expiry:'2027-02-28'};assert(await db.commit(first));assert(!await db.commit(second));
assert.equal((await db.read()).notes[0].address,'opaque-test-record');
const jpeg=await sharp({create:{width:900,height:540,channels:3,background:'green'}}).jpeg().toBuffer();
const picture={location:'fixture',data:'data:image/jpeg;base64,'+jpeg.toString('base64')};
for(const board of ['photos','wall']){
 const [status,post]=await a('notes',{board,permission:true,publicWall:true,photos:[picture]});
 assert.equal(status,201);
 const id=(await a('board/'+board))[1][0].photos[0].id;
 assert.equal(files.size,2);
 const record=await db.read();
 assert.equal(record.plan.expiry,first.plan.expiry);
 assert.equal(record.notes.at(-1).photos[0].storedBytes,[...files.values()].reduce((total,file)=>total+file.length,0));
 for(const file of files.values())assert(!file.includes(jpeg.subarray(0,12)));
 assert.equal((await b('photo/'+id+'&thumb=1'))[0],board==='photos'?404:200);
 assert.equal((await sharp((await a('photo/'+id+'&thumb=1'))[1]).metadata()).width,520);
 assert.equal((await sharp((await a('photo/'+id))[1]).metadata()).width,900);
 assert.equal((await b('notes/'+post.id,null,'DELETE'))[0],404);
 assert.equal((await a('notes/'+post.id,null,'DELETE'))[0],200);
 assert.equal((await a('photo/'+id))[0],404);
 assert.equal(files.size,0);
}
console.log('PASS uniCloud auth, encrypted metadata, CAS, uploads, public and private previews, withdrawal');
