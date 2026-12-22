import assert from 'node:assert/strict';
import {once} from 'node:events';
import {request} from 'node:http';
import {makeServer} from './server.mjs';
const routes=new Map([['/api/studio',(req,res)=>{
 assert.equal(req.headers['x-vercel-forwarded-for'],'192.0.2.1');
 assert.equal(req.body.op,'test');
 res.end('ok');
}]]);
const server=makeServer(routes);
server.listen(0,'127.0.0.1');
await once(server,'listening');
function call(path,headers={},payload){
 return new Promise((resolve,reject)=>{
  const r=request({hostname:'127.0.0.1',port:server.address().port,path,method:payload?'POST':'GET',
   headers:{host:'xinhua-rev.cn','content-type':'application/json','x-project99-client':'192.0.2.1',
    'x-vercel-forwarded-for':'203.0.113.5',origin:'https://xinhua-rev.cn',...headers}},res=>{
   res.resume();
   res.on('end',()=>resolve(res.statusCode));
  });
  r.on('error',reject);
  r.end(payload);
 });
}
try{
 for(const path of ['/','/studio','/app.js','/network.js','/plane.svg'])assert.equal(await call(path),200);
 for(const path of ['/.env','/archive.json','/server/unicloud.mjs','/.git/config','/deploy/server.mjs'])assert.equal(await call(path),404);
 assert.equal(await call('/studio',{host:'invalid.example'}),400);
 assert.equal(await call('/api/studio',{origin:'https://other.example'},'{}'),403);
 assert.equal(await call('/api/studio',{},'{'),400);
 assert.equal(await call('/api/studio',{},'x'.repeat(16384)),413);
 assert.equal(await call('/api/studio',{},'{"op":"test"}'),200);
 assert.equal(await call('/courtyard.mp3',{range:'bytes=0-10'}),206);
 console.log('PASS self-hosted assets, isolation, request validation, trusted address and audio seeking');
}finally{server.close()}
