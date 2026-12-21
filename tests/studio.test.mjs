import {makeStudio} from '../server/studio-service.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {handle} from '../server/book-service.mjs';
const host='xinhua-memories.vercel.app';
const key=randomBytes(32);
let time=Date.now();
const db={
 notes:[{board:'photos',id:8,owner:'private-owner',photos:[{id:1,location:'操场',size:500}],stamp:'2026-12-21T00:00:00Z'},
 {board:'t1',id:22,photos:[{id:2,location:''}]}],rates:{},list:[],
 async read(){return structuredClone({notes:this.notes,list:this.list,rates:this.rates})},
 async commit(value){Object.assign(this,value);return true},
 async photo(){return Buffer.from('example')}
};
let encrypted,account=198755113;
const githubOptions={clock:()=>time,config:{read:async()=>encrypted,create:async data=>{encrypted=data}},request:async(url,opts)=>{
 if(url.includes('/conversions'))return {owner:{id:account},client_id:'id',client_secret:'sampleSecret',permissions:{metadata:'read'}};
 if(url.includes('access_token')){assert.equal(opts.body.get('client_secret'),'sampleSecret');assert(opts.body.get('code_verifier'));return {access_token:'mock'}}
 assert.equal(url,'https://api.github.com/user');
 return {id:account};
}};
const handler=makeStudio({key:key.toString('hex'),db,auth:db,githubOptions,now:()=>time});
let cookie='';
async function run(op,body,access=cookie,origin='https://'+host){
 const req={url:'/api/studio?op='+op,method:body?'POST':'GET',headers:{host,'content-type':'application/json',origin,cookie:access},body};
 let output,url;
 const res={statusCode:200,setHeader(k,v){
  if(k==='Set-Cookie')cookie=[v].flat().map(c=>c.split(';')[0]).join('; ');
  if(k==='Location')url=v;
 },end(d){output=!d?null:Buffer.isBuffer(d)?d:JSON.parse(d)}};
 await handler(req,res);
 return {status:res.statusCode,output,url};
}
const stateOf=url=>new URL(url).searchParams.get('state');
const callback=state=>run('return&code=test_example&state='+state);
async function login(){return callback(stateOf((await run('github')).url))}
assert.equal((await run('list')).status,401);
assert.equal((await run('photo&id=1')).status,401);
assert.equal((await run('login',{code:'wrong'})).status,401);
assert.equal((await run('login',{code:'former-method'})).status,401);
const setup=(await run('manifest')).output;
assert.equal(setup.manifest.public,false);
assert.equal((await callback(stateOf(setup.action)+'x')).url,'/studio?signin=invalid');
account=42;
assert.equal((await callback(stateOf((await run('manifest')).output.action))).url,'/studio?signin=owner');
assert(!encrypted);
account=198755113;
const authURL=(await callback(stateOf((await run('manifest')).output.action))).url;
assert(!encrypted.toString().includes('sampleSecret'));
time+=650000;
assert.equal((await callback(stateOf(authURL))).url,'/studio?signin=invalid');
account=42;
assert.equal((await login()).url,'/studio?signin=owner');
assert.equal((await run('list')).status,401);
account=198755113;
assert.equal((await login()).url,'/studio');
const items=(await run('list')).output.items;
assert.equal(items.length,1);
assert.equal(items[0].id,1);
assert(!JSON.stringify(items).includes('private-owner'));
assert.equal((await run('photo&id=1')).status,200);
assert.equal((await run('photo&id=2')).status,404);
const review={id:1,version:0,memo:'private only',place:'新华楼',stage:'accepted'};
assert.equal((await run('save',review)).status,200);
assert.equal((await run('save',review)).status,409);
assert.equal(db.notes[0].photos[0].location,'操场');
assert.equal((await run('list')).output.items[0].memo,review.memo);
const saved=cookie;
assert.equal((await run('logout',{})).status,200);
assert.equal((await run('list',undefined,saved)).status,401);
assert.equal((await login()).url,'/studio');
db.notes.shift();
assert.equal((await run('save',review)).status,404);
assert.equal((await run('photo&id=1')).status,404);
time+=8*3600*1000;
assert.equal((await run('list')).status,401);
console.log('PASS authorization, GitHub ID checks, expiry, logout, photo scope, preserved source, conflict and withdrawal');
