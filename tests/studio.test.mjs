import {makeStudio} from '../server/studio-service.mjs';
import {createHmac,randomBytes,scryptSync} from 'node:crypto';
import assert from 'node:assert/strict';
import {handle} from '../server/book-service.mjs';
import {attachAddress,readAddress} from '../server/activity.mjs';
const host='xinhua-rev.cn';
const key=randomBytes(32);
let time=Date.now();
const db={
 notes:[{board:'photos',id:8,owner:'private-owner',photos:[{id:1,location:'操场',size:500}],stamp:'2026-12-21T00:00:00Z'},
 {board:'t1',id:22,stamp:'2026-12-20T16:00:00Z',photos:[{id:2,location:'',size:120}]}],rates:{},list:[],
 async read(){return structuredClone({notes:this.notes,plan:this.plan,list:this.list,rates:this.rates})},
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
let handler=makeStudio({key:key.toString('hex'),db,auth:db,githubOptions,now:()=>time});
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
const readConfig=githubOptions.config.read;
githubOptions.config.read=async()=>{throw Error('temporary')};
assert.equal((await run('github')).url,'/studio?signin=storage');
assert.equal((await run('configured')).status,503);
assert.equal((await run('manifest')).status,503);
githubOptions.config.read=readConfig;
assert.equal((await run('configured')).output.ready,false);
assert.equal((await run('list')).status,401);
assert.equal((await run('activity',{})).status,401);
assert.equal((await run('address',{id:8})).status,401);
assert.equal((await run('activityPhoto&id=1')).status,401);
assert.equal((await run('photo&id=1')).status,401);
assert.equal((await run('login',{code:'wrong'})).status,401);
assert.equal((await run('login',{code:'former-method'})).status,401);
const setup=(await run('manifest')).output;
assert.notEqual(setup.manifest.name,(await run('manifest')).output.manifest.name);
assert.equal(setup.manifest.redirect_url,'https://xinhua-rev.cn/api/studio');
assert.deepEqual(setup.manifest.callback_urls,[setup.manifest.redirect_url]);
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
const stats=(await run('usage')).output;
assert.equal(stats.files,2);
assert.equal(stats.pictures,620);
assert.equal(stats.privateFiles,1);
assert.equal(stats.partial,true);
assert(!JSON.stringify(stats).includes('private-owner'));
const plan={expiry:'2027-02-28',cdn:2,transfer:1.7,storage:5,version:null};
assert.equal((await run('usage',undefined,'')).status,401);
assert.equal((await run('plan',plan,'')).status,401);
assert.equal((await run('plan',{...plan,expiry:'2027-02-29'})).status,400);
assert.equal((await run('plan',{...plan,cdn:null})).status,400);
assert.equal((await run('plan',plan)).status,200);
assert.equal((await run('plan',plan)).status,409);
assert.equal((await run('list')).output.usage.plan.transfer,1.7);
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
assert.equal((await run('activity',{},cookie,'https://example.org')).status,403);
assert.equal((await run('activity',{page:-1})).status,400);
assert.equal((await run('activityPhoto&id=2')).status,200);
assert.equal((await run('activityPhoto&id=1')).status,200);
assert.equal((await run('address',{id:8})).status,404);
const historic=(await run('activity',{day:'2026-12-21'})).output;
assert.equal(historic.total,2);
assert(historic.items.every(row=>!row.hasIP));
assert(!/private-owner|private only|review/.test(JSON.stringify(historic)));

const secret=key.toString('hex'), book=handle(db,'unit-test',secret);
async function submit(path,method,body,address){
 const req={method,body,url:'/api/book?path='+path,headers:{host,origin:'https://'+host,'content-type':'application/json',
  cookie:'__Host-m99='+'a'.repeat(64),'x-vercel-forwarded-for':address,'x-forwarded-for':'192.0.2.2'}};
 let result;
 const res={setHeader(){},end(s){result=JSON.parse(s)}};
 await book(req,res);
 assert.equal(res.statusCode,method==='POST'?201:200);
 return result;
}
const note={board:'c1',content:'example',auditNotice:true,ip:'192.0.2.3'};
const first=await submit('notes','POST',note,'203.0.113.42');
const second=await submit('notes','POST',{...note,parent:first.id,content:'response'},'2001:db8::a');
const raw=db.notes.find(n=>n.id===first.id);
assert(raw.address&&!JSON.stringify(db.notes).includes('203.0.113.42'));
const feed=await submit('board/c1','GET');
assert(!/address|hasIP|visitor|owner|203\.0\.113/.test(JSON.stringify(feed[0])));
const result=(await run('activity',{kind:'reply',query:'RESPONSE'})).output;
assert.equal(result.total,1);
const row=result.items[0];
assert.equal(row.quote,note.content);
assert(row.hasIP);
assert.equal((await run('activity',{query:row.visitor})).output.total,2);
assert(!JSON.stringify(result).includes(raw.owner)&&!JSON.stringify(result).includes('2001:db8'));
assert.equal((await run('address',first)).output.ip,'203.0.113.42');
assert.equal((await run('address',second)).output.ip,'2001:db8::a');
assert.equal(readAddress({...raw,id:second.id},secret),null);
// A legacy record with no retention flag stays readable after other writes.
const legacy={...raw,id:103,stamp:'2001-02-03T00:00:00.000Z',content:'old entry'};
delete legacy.addressRetention;
attachAddress(legacy,'203.0.113.55',secret);
db.notes.push(legacy);
const retained=await submit('notes','POST',{...note,auditNotice:'submission',content:'retained'},'203.0.113.15');
const savedNote=structuredClone(db.notes.find(n=>n.id===retained.id));
assert.equal(readAddress(savedNote,secret),'203.0.113.15');
assert.equal((await run('address',{id:legacy.id})).output.ip,'203.0.113.55');
const oldLog=(await run('activity',{day:'2001-02-03',withAddresses:true})).output;
assert.equal(oldLog.items[0].ip,'203.0.113.55');
assert.equal(oldLog.items[0].hasIP,true);
await submit('notes/'+legacy.id,'DELETE');
assert.equal((await run('address',{id:legacy.id})).status,404);
const listed=(await run('activity',{withAddresses:true,query:'retained'})).output;
assert.equal(listed.items.length,1);
assert.equal(listed.items[0].ip,'203.0.113.15');
assert.equal(listed.items[0].stamp,savedNote.stamp);
assert(!/addressRetention|203\.0\.113/.test(JSON.stringify(await submit('board/c1','GET'))));
await submit('notes/'+retained.id,'DELETE');
assert.equal((await run('activity',{withAddresses:true,query:'retained'})).output.total,0);
for(const [auditNotice,ip] of [[false,'192.0.2.1'],[true,undefined],[true,'192.0.2.1, 192.0.2.2'],[true,'unknown']]){
 const item=await submit('notes','POST',{...note,auditNotice},ip);
 assert.equal((await run('address',item)).status,404);
}
await submit('notes/'+first.id,'DELETE');
assert.equal((await run('address',second)).status,404);
assert.equal((await run('activity',{kind:'reply'})).output.total,0);
const saved=cookie;
assert.equal((await run('logout',{})).status,200);
assert.equal((await run('list',undefined,saved)).status,401);
assert.equal((await run('activity',{withAddresses:true},saved)).status,401);
assert.equal((await login()).url,'/studio');
db.notes.shift();
assert.equal((await run('activityPhoto&id=1')).status,404);
assert.equal((await run('save',review)).status,404);
assert.equal((await run('photo&id=1')).status,404);
time+=8*3600*1000;
assert.equal((await run('list')).status,401);
console.log('PASS authorization, GitHub ID checks, expiry, logout, photo scope, preserved source, conflict and withdrawal');
const password=randomBytes(20).toString('hex'),salt=randomBytes(16);
const verifier=Buffer.concat([salt,scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:67108864})]).toString('hex');
const passwordMode=v=>makeStudio({key:key.toString('hex'),db,auth:db,verifier:v,now:()=>time});
handler=passwordMode('');
assert.equal((await run('login',{password})).status,503);
handler=passwordMode(verifier);
assert.deepEqual((await run('health',undefined,'')).output,{ok:true});
assert.equal((await run('list',undefined,'')).status,401);
assert.equal((await run('github')).status,401);
assert.equal((await run('manifest')).status,401);
assert.equal((await run('login',{password},'','https://example.org')).status,403);
assert.equal((await run('login',{password})).status,200);
const originalSession=cookie;
assert.equal((await run('shell',undefined,'')).status,401);
assert.deepEqual((await run('shell')).output,{ok:true});
assert.equal((await run('activity',{})).status,200);
assert.equal((await run('list',undefined,cookie+'1')).status,401);
assert.equal((await run('logout',{})).status,200);
assert.equal((await run('list',undefined,originalSession)).status,401);
for(let i=0;i<5;i++)assert.equal((await run('login',{password:'wrong'})).status,401);
assert.equal((await run('login',{password})).status,429);
time+=301000;
assert.equal((await run('login',{password})).status,200);
time+=1800000;
assert.equal((await run('list')).status,401);
console.log('PASS password verification, cooldown, origin, session tampering, revocation and expiry');
