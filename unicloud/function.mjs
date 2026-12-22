import {visitorLogin} from '../server/visitor-github.mjs';
import {handle} from '../server/book-service.mjs';
import {makeStudio} from '../server/studio-service.mjs';
import {connectCloud} from '../server/unicloud.mjs';
import gateway from '../server/cloud-gateway.cjs';
import {randomBytes} from 'node:crypto';
import {isIP} from 'node:net';

// The same versioned, encrypted storage format is used on both deployments.
// The gateway is invoked locally. Only encrypted cloud files need a download.
export function application(cloud,config){
 const secret=randomBytes(32).toString('hex');
 const internal='https://internal.dev-hz.cloudbasefunction.cn/p99-'+secret.slice(0,30);
 const store=connectCloud(internal+'|'+secret,config.dataKey,async(url,options)=>{
  if(url instanceof URL){
   if(url.protocol!=='https:')throw Error('Invalid media source');
   return fetch(url,{redirect:'error',signal:options.signal});
  }
  if(url!==internal)throw Error('Unexpected request');
  const response=await gateway.handle({body:options.body},cloud,secret);
  return {ok:response.statusCode===200,json:()=>JSON.parse(response.body)};
 });
 const visitors=visitorLogin({secret:config.studioKey,read:store.db.readVisitorApp,create:store.db.createVisitorApp,
  origins:[config.origin,...(config.customOrigins||[])],request:config.githubRequest});
 const studio=makeStudio({visitors,...store,key:config.studioKey,verifier:config.verifier});
 const book=handle(store.db,store.rateKey,config.studioKey,visitors);
 const allowedOrigins=new Set([config.origin,...(config.customOrigins||[])]);
 return async(event,context)=>{
  const origin=event.headers?.origin||event.headers?.Origin;
  function reply(statusCode,value){
   return {mpserverlessComposedResponse:true,statusCode,headers:{
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':allowedOrigins.has(origin)?origin:config.origin,'Vary':'Origin'
   },body:JSON.stringify(value)};
  }
  const reject=(status,error)=>reply(status,{error});
  if(event.httpMethod!=='POST'||!origin||!allowedOrigins.has(origin))return reject(403,'请从官网访问。');
  try{
   const raw=event.isBase64Encoded?Buffer.from(event.body,'base64').toString():event.body;
   if(typeof raw!=='string'||Buffer.byteLength(raw)>4250000)return reject(413,'请分批提交。');
   const {path,method='GET',body,visitor,session}=JSON.parse(raw);
   if(typeof path!=='string'||path.length>300||!/^\/api\/(studio|book)\?/.test(path)||
      !['GET','POST','DELETE'].includes(method))return reject(400,'请求无效。');
   const admin=path.startsWith('/api/studio?');
   if(admin&&raw.length>(path==='/api/studio?op=design'?510000:24000))return reject(413,'请求过大。');
   const cookie=admin?
    (typeof session==='string'&&/^[\da-f.]{124}$/.test(session)?'__Host-p99studio='+session:''):
    (typeof visitor==='string'&&/^[a-f0-9]{64}$/.test(visitor)?'__Host-m99='+visitor:'');
   const ip=typeof context?.CLIENTIP==='string'&&isIP(context.CLIENTIP)?context.CLIENTIP:undefined;
   const headers={host:'xinhua-rev.cn',origin:'https://xinhua-rev.cn',cookie,
    'content-type':'application/json','content-length':String(Buffer.byteLength(JSON.stringify(body??null))),
    'x-vercel-forwarded-for':ip};
   const sent={};let output;
   const res={statusCode:200,setHeader(k,v){sent[k.toLowerCase()]=v},end(value){output=value}};
   await (admin?studio:book)({method,url:path,headers,body,siteOrigin:origin},res);
   if(Buffer.isBuffer(output))return reply(res.statusCode,{jpeg:output.toString('base64')});
   const data=JSON.parse(output);
   const token=sent['set-cookie']?.match(/^__Host-p99studio=([a-f0-9.]+);/);
   if(admin&&res.statusCode===200&&token)data.session=token[1];
   if(sent['x-project99-archive'])return reply(200,{archiveOnly:true,records:data});
   return reply(res.statusCode,data);
  }catch{return reject(503,'云端暂时不可用，请稍后重试。')}
 };
}
let service;
export async function main(event,context){
 if(!service)service=application(uniCloud,require('./runtime.json'));
 return service(event,context);
}
