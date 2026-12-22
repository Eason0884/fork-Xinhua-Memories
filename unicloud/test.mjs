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
async function githubRequest(url,params){
 if(url.includes('/app-manifests/'))return {owner:{id:198755113},client_id:'fixture-client',client_secret:'fixture-secret',permissions:{}};
 if(url.endsWith('/access_token')){
  assert.equal(params.body.get('client_id'),'fixture-client');
  assert.equal(params.body.get('code_verifier').length,43);
  return {access_token:'fixture-token'};
 }
 assert.equal(url,'https://api.github.com/user');
 assert.equal(params.headers.Authorization,'Bearer fixture-token');
 return {id:778811,login:'fixture-user',name:'测试昵称'};
}
const run=application(cloud,{githubRequest,dataKey:bytes(),studioKey:bytes(),origin,verifier,customOrigins:['https://campus.test']});
async function call(path,method='GET',body,session,owner=visitor,site=origin){
 const res=await run({httpMethod:'POST',headers:{origin:site},body:JSON.stringify({path,method,body,visitor:owner,session})},{CLIENTIP:'120.24.78.68'});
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
assert.equal((await call(admin+'usage'))[0],401);
const report={values:{webCdn:1,cdn:8.2,calls:9}};
const quota={action:'report',version:null,source:'console',report,expiry:'2027-01-22'};
assert.equal((await call(admin+'plan','POST',quota))[0],401);
const [,usage]=await call(admin+'plan','POST',quota,session);
assert.equal(usage.resources.length,13);
assert.equal(usage.plan.report.values.cdn,8.2);
assert.equal((await call(admin+'plan','POST',quota,session))[0],409);
const renewal={version:usage.plan.updated,action:'renewal',expiry:'2027-02-22'};
assert.equal((await call(admin+'plan','POST',renewal,session))[1].plan.report.time,usage.plan.report.time);
assert.equal((await call(admin+'list','GET',null,session))[1].usage.plan.expiry,'2027-02-22');
assert.equal((await call(admin+'design'))[0],401);
const addSong={action:'add',version:0,id:'1337',title:'校园测试',artist:'测试',duration:150,cover:''};
assert.equal((await call(admin+'playlist','POST',addSong))[0],401);
assert.equal((await call(admin+'trackInfo','POST',{link:'1337'}))[0],401);
const ids=async()=> (await call(book+'playlist'))[1].map(t=>t.id);
assert.deepEqual(await ids(),['courtyard','rain','afterbell']);
assert.equal((await call(admin+'playlist','POST',addSong,session))[0],200);
assert.equal((await call(admin+'playlist','POST',addSong,session))[0],409);
assert.equal((await call(admin+'playlist','GET',null,session))[1].version,1);
assert.deepEqual(await ids(),['courtyard','rain','afterbell','1337']);
assert.equal((await call(admin+'playlist','POST',{action:'remove',id:'1337',version:1},session))[0],200);
assert.deepEqual(await ids(),['courtyard','rain','afterbell']);
let ver=2;
const editTrack=async(action,id,fields={})=>assert.equal((await call(admin+'playlist','POST',{action,id,version:ver++,...fields},session))[0],200);
await editTrack('move','rain',{to:0});
await editTrack('rename','rain',{title:'雨声',artist:'校园'});
assert.equal((await call(book+'playlist'))[1][0].title,'雨声');
for(const id of await ids())await editTrack('remove',id);
assert.deepEqual(await ids(),[]);
await editTrack('restore','rain');
assert.deepEqual(await ids(),['rain']);
assert.equal((await call(book+'playlist'))[1][0].title,'雨声');
const design={theme:{teal:'#186760'},elements:{title:{text:'演示站点'},tagline:{text:'第一行\n\n第二段 <原样显示>'},repo:{url:'https://github.com/'}}};
assert.equal((await call(admin+'design','POST',{design,version:0}))[0],401);
assert.equal((await call(admin+'design','POST',{design,version:0},session))[0],200);
assert.equal((await call(admin+'design','POST',{design,version:0},session))[0],409);
assert.equal((await call(admin+'design','GET',null,session))[1].version,1);
assert.deepEqual((await call(book+'design'))[1],design);
assert.equal(JSON.stringify([...rows]).includes('演示站点'),false);
for(const bad of [{url:'javascript:false'},{html:'<div>'},{size:300},{color:'url(foo)'}]){
 const invalid={theme:{},elements:{title:bad}};
 assert.equal((await call(admin+'design','POST',{version:1,design:invalid},session))[0],400);
}
assert.equal((await call(admin+'visitorSetup','POST',{action:'begin'}))[0],401);
const setup=(await call(admin+'visitorSetup','POST',{action:'begin'},session))[1];
assert.equal(setup.manifest.redirect_url,origin+'/studio.html');
assert.deepEqual(setup.manifest.default_permissions,{});
const finish={action:'finish',state:setup.state,code:'fixture'};
assert.equal((await call(admin+'visitorSetup','POST',{...finish,state:'invalid'},session))[0],400);
assert.equal((await call(admin+'visitorSetup','POST',finish,session))[1].ready,true);
const flow=(await call(book+'visitorLogin','POST',{action:'begin'}))[1];
assert.equal(new URL(flow.url).searchParams.get('redirect_uri'),origin+'/index.html');
const loginBody={action:'finish',state:flow.state,code:'visitor'};
assert.equal((await call(book+'visitorLogin','POST',loginBody,null,bytes()))[0],400);
const result=(await call(book+'visitorLogin','POST',loginBody))[1];
assert.equal(result.profile.name,'测试昵称');
assert(!JSON.stringify(result).includes('fixture-secret'));
const memory={board:'t6',content:'sample',githubToken:result.token};
assert.equal((await call(book+'notes','POST',memory,null,bytes()))[0],401);
const noteId=(await call(book+'notes','POST',memory))[1].id;
const signed=(await call(book+'board/t6'))[1].at(-1);
assert.deepEqual(signed.github,result.profile);
assert.equal(signed.signature,'测试昵称');
assert(!JSON.stringify(signed).includes(result.token));
assert.equal((await call(book+'notes/'+noteId,'DELETE'))[0],200);
const anonymous={board:'t6',content:'plain',github:result.profile};
const plainId=(await call(book+'notes','POST',anonymous))[1].id;
assert.equal((await call(book+'board/t6'))[1].at(-1).github,undefined);
assert.equal((await call(book+'notes/'+plainId,'DELETE'))[0],200);
const data='data:image/jpeg;base64,'+jpeg.encode({data:Buffer.alloc(640*480*4,200),width:640,height:480}).data.toString('base64');
assert.equal((await call(admin+'wall','POST',{}))[0],401);
assert.equal((await call(admin+'moderate','POST',{}))[0],401);
for(const board of ['photos','wall','c1']){
 const [created,note]=await call(book+'notes','POST',{board,content:'sample',auditNotice:'submission',permission:true,publicWall:true,photos:[{location:'sample',data}]});
 assert.equal(created,201);
 const list=(await call(book+'board/'+board))[1];
 const id=list.find(row=>row.id===note.id).photos[0].id;
 assert.equal((await call(book+'photo/'+id,'GET',null,null,bytes()))[0],board==='photos'?404:200);
 const picture=(await call(admin+'activityPhoto&id='+id+'&thumb=1','GET',null,session))[1];
 assert(jpeg.decode(Buffer.from(picture.jpeg,'base64')).width>0);
 assert.equal((await call(admin+'activity','POST',{},session))[1].total,1);
 const logQuery={withAddresses:true};
 assert.equal((await call(admin+'activity','POST',logQuery))[0],401);
 const logged=(await call(admin+'activity','POST',logQuery,session))[1].items[0];
 assert.equal(logged.id,note.id);
 assert.match(logged.region,/广东省.*深圳市/);
 assert(Number.isFinite(Date.parse(logged.stamp)));
 const addr=admin+'address';
 assert.equal((await call(addr,'POST',{id:note.id}))[0],401);
 assert.match((await call(addr,'POST',{id:note.id},session))[1].region,/广东省.*深圳市/);
 const wall=async()=> (await call(admin+'wall','POST',{},session))[1];
 const change=async(action,version,confirmed=false)=> (await call(admin+'moderate','POST',{action,selection:[{id,version}],confirmed},session))[0];
 assert.equal((await wall()).total,board==='wall'?1:0);
 assert.equal(await change('hide',0),board==='wall'?200:409);
 if(board==='wall'){
  assert.equal((await wall()).hidden,1);
  assert.equal((await call(book+'board/wall','GET',null,null,bytes()))[1].length,0);
  assert.equal((await call(book+'photo/'+id,'GET',null,null,bytes()))[0],404);
  assert.equal((await call(book+'photo/'+id+'&thumb=1','GET',null,null,bytes()))[0],404);
  assert.equal((await call(book+'board/wall'))[1][0].photos[0].hidden,true);
  assert.equal(await change('restore',0),409);
  assert.equal(await change('restore',1),200);
  assert.equal((await call(book+'photo/'+id,'GET',null,null,bytes()))[0],200);
  assert.equal(await change('delete',2,true),409);
  assert.equal(await change('hide',2),200);
  assert.equal(await change('delete',3),400);
  assert.equal(await change('delete',3,true),200);
  assert.equal((await wall()).total,0);
  assert.equal(files.size,0);
  continue;
 }
 assert.equal((await call(book+'notes/'+note.id,'DELETE',null,null,bytes()))[0],404);
 assert.equal((await call(book+'notes/'+note.id,'DELETE'))[0],200);
 assert.equal(files.size,0);
}
assert.equal((await call(admin+'logout','POST',{},session))[0],200);
assert.equal((await call(admin+'list','GET',null,session))[0],401);
console.log('PASS isolated native function, login, wall, private access, JPEG, activity, withdrawal and revocation');
