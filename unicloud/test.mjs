import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomBytes,scryptSync} from 'node:crypto';
import {resolve} from 'node:path';
import jpeg from 'jpeg-js';
const {application}=createRequire(import.meta.url)(resolve(process.argv[2],'index.js'));
const bytes=()=>randomBytes(32).toString('hex');
const files=new Map(),rows=new Map();
const collection={
 doc(id){return {async get(){return {data:rows.has(id)?[structuredClone(rows.get(id))]:[]}},async remove(){rows.delete(id)}}},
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
 async deleteFile({fileList}){for(const id of fileList)files.delete(id)}
};
globalThis.fetch=async url=>new Response(files.get(url.pathname.slice(1)));
const password=bytes(),salt=randomBytes(16),visitor=bytes(),origin='https://local.test';
const verifier=Buffer.concat([salt,scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:67108864})]).toString('hex');
const run=application(cloud,{dataKey:bytes(),studioKey:bytes(),origin,verifier,customOrigins:['https://campus.test']});
async function call(path,method='GET',body,session,owner=visitor,site=origin){
 const res=await run({httpMethod:'POST',headers:{origin:site},body:JSON.stringify({path,method,body,visitor:owner,session})},{CLIENTIP:'192.0.2.1'});
 return [res.statusCode,JSON.parse(res.body)];
}
const book='/api/book?path=',admin='/api/studio?op=';
assert.equal((await call(book+'counts','GET',null,null,visitor,'https://other.test'))[0],403);
const alternate=await run({httpMethod:'POST',headers:{origin:'https://campus.test'},body:JSON.stringify({path:book+'counts'})},{});
assert.equal(alternate.statusCode,200);
assert.equal(alternate.headers['Access-Control-Allow-Origin'],'https://campus.test');
assert.equal((await call(admin+'list'))[0],401);
assert.equal((await call(admin+'login','POST',{password:'invalid'}))[0],401);
const [,login]=await call(admin+'login','POST',{password});
const session=login.session;
assert(session);
assert.equal((await call(admin+'list','GET',null,session))[0],200);
const data='data:image/jpeg;base64,'+jpeg.encode({data:Buffer.alloc(640*480*4,200),width:640,height:480}).data.toString('base64');
for(const board of ['photos','wall','c1']){
 const [created,note]=await call(book+'notes','POST',{board,content:'sample',auditNotice:true,permission:true,publicWall:true,photos:[{location:'sample',data}]});
 assert.equal(created,201);
 const list=(await call(book+'board/'+board))[1];
 const id=list[0].photos[0].id;
 assert.equal((await call(book+'photo/'+id,'GET',null,null,bytes()))[0],board==='photos'?404:200);
 const picture=(await call(admin+'activityPhoto&id='+id+'&thumb=1','GET',null,session))[1];
 assert(jpeg.decode(Buffer.from(picture.jpeg,'base64')).width>0);
 assert.equal((await call(admin+'activity','POST',{},session))[1].total,1);
 assert.equal((await call(book+'notes/'+note.id,'DELETE',null,null,bytes()))[0],404);
 assert.equal((await call(book+'notes/'+note.id,'DELETE'))[0],200);
 assert.equal(files.size,0);
}
assert.equal((await call(admin+'logout','POST',{},session))[0],200);
assert.equal((await call(admin+'list','GET',null,session))[0],401);
console.log('PASS isolated native function, login, wall, private access, JPEG, activity, withdrawal and revocation');
