// Run behind deploy/Caddyfile on the same machine. No public listener.
import {createServer} from 'node:http';
import {isIP} from 'node:net';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {handle} from '../server/book-service.mjs';
import {activeCloud} from '../server/unicloud.mjs';
import {studioHost} from '../server/github.mjs';

const policies=JSON.parse(readFileSync('vercel.json','utf8')).headers.find(h=>h.source==='/(.*)').headers;
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',mp3:'audio/mpeg'};
const reject=(res,status)=>{res.statusCode=status;res.end()};
export function makeServer(routes){
 const files=new Map(['index.html','studio.html','studio.js','studio.css','app.js','network.js','settings.js','book.css','plane.svg','serif.woff2','summer.png','courtyard.mp3','rain.mp3','afterbell.mp3'].map(file=>['/'+file,readFileSync('dist/'+file)]));
 return createServer({requestTimeout:45000,headersTimeout:12000},async(req,res)=>{
  try{
   for(const {key,value} of policies)res.setHeader(key,value);
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Cache-Control','private, no-store');
   if(req.headers.host!==studioHost||!req.url.startsWith('/')||req.url.startsWith('//'))return reject(res,400);
   const url=new URL(req.url,'https://'+studioHost);
   if(url.origin!=='https://'+studioHost)return reject(res,400);
   const route=routes.get(url.pathname);
   if(route){
    if(!['POST','GET','DELETE'].includes(req.method))return reject(res,405);
    const address=req.headers['x-project99-client'];
    if(!isIP(address||''))return reject(res,400);
    req.headers['x-vercel-forwarded-for']=address;
    req.headers['x-forwarded-for']=address;
    if(req.method==='POST'){
     if(req.headers.origin!==url.origin)return reject(res,403);
     if(req.headers['content-type']?.split(';')[0]!=='application/json')return reject(res,415);
     const limit=url.pathname==='/api/studio'||url.searchParams.has('op')?16384:4200000;
     if(Number(req.headers['content-length'])>=limit)return reject(res,413);
     const chunks=[];
     let size=0;
     for await(const chunk of req){
      size+=chunk.length;
      if(size>=limit)return reject(res,413);
      chunks.push(chunk);
     }
     try{req.body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return reject(res,400)}
    }
    await route(req,res);
    return;
   }
   if(!['GET','HEAD'].includes(req.method))return reject(res,405);
   const path=url.pathname==='/'?'/index.html':url.pathname==='/studio'?'/studio.html':url.pathname;
   let data=files.get(path);
   if(!data)return reject(res,404);
   const ext=path.split('.').pop();
   res.setHeader('Content-Type',types[ext]);
   if(path.startsWith('/studio'))res.setHeader('X-Robots-Tag','noindex, nofollow');
   if(ext!=='html')res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
   if(ext==='mp3'){
    res.setHeader('Accept-Ranges','bytes');
    if(req.headers.range){
     const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
     const start=Number(m?.[1]),end=Math.min(data.length-1,m?.[2]?Number(m[2]):data.length-1);
     if(!m||start>end){res.setHeader('Content-Range','bytes */'+data.length);return reject(res,416)}
     res.statusCode=206;
     res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+data.length);
     data=data.subarray(start,end+1);
    }
   }
   res.setHeader('Content-Length',data.length);
   res.end(req.method==='HEAD'?undefined:data);
  }catch{
   if(!res.headersSent)reject(res,500);
   else res.destroy();
  }
 });
}
export async function production(){
 const cloud=activeCloud();
 if(!cloud||!/^[a-f0-9]{64}$/i.test(process.env.MEMORY99_STUDIO_KEY||'')||
    !/^[a-f0-9]{96}$/i.test(process.env.P99_STUDIO_VERIFIER||''))throw Error('Project99 settings incomplete');
 const {default:studio}=await import('../api/studio.mjs');
 const {default:standby}=await import('../api/standby.mjs');
 return makeServer(new Map([
  ['/api/book',handle(cloud.db,cloud.rateKey,process.env.MEMORY99_STUDIO_KEY)],
  ['/api/studio',studio],['/api/standby',standby]
 ]));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=await production();
 server.listen(3099,'127.0.0.1');
}
