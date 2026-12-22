// No credentials or submission data. Use a fresh direct HTTPS connection per check.
import {get} from 'node:https';
import {setTimeout as pause} from 'node:timers/promises';

function check(path,valid){
 const started=Date.now();
 return new Promise(resolve=>{
  const finish=(status,ok=false)=>{
   console.log(path,status,Date.now()-started+'ms');
   resolve(ok);
  };
  const req=get('https://xinhua-rev.cn'+path,{agent:false,family:4,signal:AbortSignal.timeout(13000)},res=>{
   let body='';
   res.setEncoding('utf8');
   res.on('data',chunk=>{
    if(body.length>400000)res.destroy();
    else body+=chunk;
   });
   res.on('error',()=>finish('interrupted'));
   res.on('end',()=>{
    if(res.headers['x-project99-archive']==='1')return finish('archive only');
    let ok=false;
    try{ok=res.statusCode===200&&valid(body)}catch{}
    finish(ok?'ok':'unavailable '+res.statusCode,ok);
   });
  });
  req.on('error',e=>finish(e.code||'network'));
 });
}
async function read(name,query,validate){
 if(await check('/api/'+name+'?'+query,validate))return true;
 return check('/api/standby?'+query,validate);
}
async function round(){
 const results=await Promise.all([
  check('/',body=>body.includes('Project99')&&body.includes('data-edition="live"')),
  check('/studio',body=>body.includes('id="login"')),
  read('book','path=counts',body=>Number.isInteger(JSON.parse(body).t1)),
  read('studio','op=health',body=>JSON.parse(body).ok===true)
 ]);
 return results.every(Boolean);
}
if(!await round()){
 await pause(20000);
 if(!await round()){
  console.error('Project99 连续两轮检查失败。请查看上面的首页、后台和云端读取状态。');
  process.exitCode=1;
 }
}
