// Direct HTTPS checks. Never log request bodies, site records or credentials.
import {request} from 'node:https';
import {readFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';

const {site,endpoint}=JSON.parse(await readFile(new URL('../unicloud/site.json',import.meta.url),'utf8'));
const origin=new URL(site).origin;
const client='network-'+endpoint.split('-').at(-1)+'.js';

function check(name,url,validate,path){
 const start=Date.now();
 const payload=path?JSON.stringify({path}):null;
 return new Promise(resolve=>{
  let done=false;
  const finish=(status,ok=false)=>{
   if(done)return;
   done=true;
   console.log(name,status,Date.now()-start+'ms');
   resolve(ok);
  };
  const req=request(url,{
   agent:false,family:4,signal:AbortSignal.timeout(15000),method:path?'POST':'GET',
   headers:path?{Origin:origin,'Content-Type':'text/plain;charset=UTF-8','Content-Length':Buffer.byteLength(payload)}:{}
  },res=>{
   let body='';
   res.setEncoding('utf8');
   res.on('data',chunk=>{body+=chunk;if(body.length>400000)res.destroy()});
   res.on('error',()=>finish('interrupted'));
   res.on('end',()=>{
    let ok=false;
    try{
     ok=res.statusCode===200&&(!path||res.headers['access-control-allow-origin']===origin)&&validate(body);
    }catch{}
    finish(ok?'ok':'unavailable '+res.statusCode,ok);
   });
  });
  req.on('error',e=>finish(e.code||'network'));
  req.end(payload);
 });
}
async function round(){
 const results=await Promise.all([
  check('首页',site+'index.html',body=>body.includes(client)&&body.includes('Project99')&&body.includes('data-edition="live"')),
  check('管理页',site+'studio.html',body=>body.includes(client)&&body.includes('id="login"')),
  check('网页接口配置',site+client,body=>body.includes(endpoint)),
  check('网站编辑配置',endpoint,body=>!!JSON.parse(body).elements,'/api/book?path=design'),
  check('分区计数',endpoint,body=>Number.isInteger(JSON.parse(body).t1),'/api/book?path=counts'),
  check('后台健康检查',endpoint,body=>JSON.parse(body).ok===true,'/api/studio?op=health')
 ]);
 return results.every(Boolean);
}
if(!await round()){
 await pause(20000);
 if(!await round()){
  console.error('Project99 连续两轮检查失败，请核对网页托管和云函数状态。');
  process.exitCode=1;
 }
}
