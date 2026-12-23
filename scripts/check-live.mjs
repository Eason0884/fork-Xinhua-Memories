// Direct HTTPS checks. Never log request bodies, site records or credentials.
import {request} from 'node:https';
import {readFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {entryVersion} from './web-entry.mjs';

const {site,endpoint}=JSON.parse(await readFile(new URL('../unicloud/site.json',import.meta.url),'utf8'));
const origin=new URL(site).origin;
const client='network-'+endpoint.split('-').at(-1)+'.js';

const home=entryVersion(await readFile(new URL('../index.html',import.meta.url),'utf8'),'book.css');
const studio=entryVersion(await readFile(new URL('../studio/studio.html',import.meta.url),'utf8'),'studio.css');
const homeURL=site+'index.html?v='+home.version,studioURL=site+'studio.html?v='+studio.version;

function check(name,url,validate,path,expectedRedirect){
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
     // Never follow an unexpected Location. The approved destination is checked separately.
     ok=expectedRedirect
      ?res.statusCode===307&&res.headers.location===expectedRedirect
      :res.statusCode===200&&(!path||res.headers['access-control-allow-origin']===origin)&&validate(body);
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
  check('域名入口','https://xinhua-rev.cn/',null,null,homeURL),
  check('后台入口','https://xinhua-rev.cn/studio',null,null,studioURL),
  check('首页',homeURL,body=>home.matches(body)&&body.includes(client)&&body.includes('Project99')&&body.includes('data-edition="live"')),
  check('管理页',studioURL,body=>studio.matches(body)&&body.includes(client)&&body.includes('id="login"')),
  check('网页接口配置',site+client,body=>body.includes(endpoint)),
  check('网站编辑配置',endpoint,body=>!!JSON.parse(body).elements,'/api/book?path=design'),
  check('分区计数',endpoint,body=>Number.isInteger(JSON.parse(body).t1),'/api/book?path=counts'),
  check('后台健康检查',endpoint,body=>JSON.parse(body).ok===true,'/api/studio?op=health')
 ]);
 return results.every(Boolean);
}
if(!await round()){
 await pause(process.env.GITHUB_EVENT_NAME==='push'?80000:20000);
 if(!await round()){
  console.error('Project99 连续两轮检查失败，请核对网页托管和云函数状态。');
  process.exitCode=1;
 }
}
