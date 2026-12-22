import {createHmac,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {clearExpired} from './activity.mjs';
import sharp from 'sharp';
import {request as httpsRequest,Agent} from 'node:https';
import {lookup} from 'node:dns/promises';

import {connect as tlsConnect} from 'node:tls';

// Race only the connection setup. No HTTP payload is sent on the losing sockets.
export function openChannel(options,complete,dial=tlsConnect,stagger=260){
 const {addresses,host}=options;
 const sockets=new Set(),timers=[];
 let done=false,failed=0;
 function finish(error,socket){
  if(done)return;
  done=true;
  for(const timer of timers)clearTimeout(timer);
  for(const candidate of sockets)if(candidate!==socket)candidate.destroy();
  complete(error,socket);
 }
 function start(index){
  if(done)return;
  const socket=dial({host:addresses[index%addresses.length].address,port:options.port||443,
   family:4,servername:host,rejectUnauthorized:true});
  sockets.add(socket);
  socket.once('error',error=>{
   sockets.delete(socket);
   if(++failed===3)finish(error);
  });
  socket.once('secureConnect',()=>finish(null,socket));
 }
 for(let i=1;i<3;i++)timers.push(setTimeout(()=>start(i),i*stagger));
 timers.push(setTimeout(()=>finish(Object.assign(Error('Cloud connection timeout'),{code:'ETIMEDOUT'})),2600));
 start(0);
}
class DirectAgent extends Agent{
 createConnection(options,callback){openChannel(options,callback)}
}
const agent=new DirectAgent({keepAlive:true,maxSockets:20,maxFreeSockets:4});
export async function transport(url,options){
 const host=new URL(url).hostname;
 const addresses=await lookup(host,{family:4,all:true});
 if(!addresses.length)throw Error('No cloud addresses');
 return tryAddresses(addresses,options.retryRead,options.signal,()=>send(url,options,addresses));
}
export async function tryAddresses(addresses,retryRead,signal,attempt){
 // Only retry a read or a failure before the HTTP request was sent.
 for(let i=0;i<2;i++){
  signal.throwIfAborted();
  try{return await attempt(addresses[i%addresses.length].address)}
  catch(error){
   if(i===1||(!error.beforeSend&&!retryRead)||!['ETIMEDOUT','ECONNRESET','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH'].includes(error.code))throw error;
  }
 }
}
function send(url,options,addresses){
 return new Promise((resolve,reject)=>{
  let sent=false;
  const req=httpsRequest(url,{agent,addresses,method:options.method||'GET',headers:options.headers,signal:options.signal},res=>{
   clearTimeout(timer);
   const parts=[];
   let size=0;
   res.on('error',reject);
   res.on('data',chunk=>{
    size+=chunk.length;
    if(size>8000000)res.destroy(Error('Cloud response too large'));
    else parts.push(chunk);
   });
   res.on('end',()=>{
    const raw=Buffer.concat(parts);
    resolve({ok:res.statusCode===200,json:()=>JSON.parse(raw.toString()),arrayBuffer:()=>raw});
   });
  });
  req.on('error',err=>{
   const type=['ENOTFOUND','EAI_AGAIN','ABORT_ERR','ETIMEDOUT','ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','CERT_HAS_EXPIRED'].includes(err.code)?err.code:'OTHER';
   reject(Object.assign(Error('Cloud transport failed'),{code:type,beforeSend:!sent}));
  });
  const expire=()=>req.destroy(Object.assign(Error('Cloud connection timeout'),{code:'ETIMEDOUT'}));
  let timer=setTimeout(expire,3100);
  req.once('close',()=>clearTimeout(timer));
  req.once('socket',socket=>{
   const transmit=()=>{
    if(req.destroyed)return;
    clearTimeout(timer);
    if(options.retryRead)timer=setTimeout(expire,4000);
    sent=true;
    req.end(options.body);
   };
   if(socket.connecting||socket.secureConnecting)socket.once('secureConnect',transmit);
   else transmit();
  });
 });
}

const revision=()=>randomBytes(16).toString('hex');
function need(value){
 if(!value)throw Error('Cloud storage operation failed');
}
export function connectCloud(config,master,request=transport){
 const [endpoint,secret]=config.trim().split('|');
 need(/^https:\/\/[a-z0-9-]+\.dev-hz\.cloudbasefunction\.cn\/p99-[0-9a-f]{30}$/i.test(endpoint));
 need(/^[a-f0-9]{64}$/.test(secret)&&/^[a-f0-9]{64}$/i.test(master?.trim()));
 // The function authenticates requests, but the key for data at rest stays in Vercel.
 const derive=label=>createHmac('sha256',Buffer.from(master.trim(),'hex')).update('project99/v1/'+label).digest();
 function seal(key,bytes){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',derive(key),iv);
  const data=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
 }
 function open(key,bytes){
  const decipher=createDecipheriv('aes-256-gcm',derive(key),bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
 }
 async function call(op,key,params={}){
  const payload=JSON.stringify({op,key,...params,time:Date.now()});
  const mac=createHmac('sha256',secret).update(payload).digest('hex');
  const res=await request(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({payload,mac}),
   signal:AbortSignal.timeout(12000),retryRead:op==='read'||op==='url',redirect:'error',cache:'no-store'});
  need(res.ok);
  const value=await res.json();
  need(value&&typeof value==='object'&&!value.error);
  return value;
 }
 async function read(key){
  const doc=await call('read',key);
  if(doc.missing===true)return null;
  need(/^[a-f0-9]{32}$/.test(doc.rev)&&typeof doc.body==='string');
  const data=gunzipSync(open(key+'/'+doc.rev,Buffer.from(doc.body,'base64')),{maxOutputLength:5000000});
  return {data:JSON.parse(data.toString()),etag:doc.rev};
 }
 async function write(key,value,etag=null){
  const next=revision();
  const body=seal(key+'/'+next,gzipSync(JSON.stringify(value)));
  const result=await call('write',key,{rev:etag,next,body});
  need(typeof result.saved==='boolean');
  return result.saved;
 }
 const db={
  async readVisitorApp(){return (await read('visitor-auth'))?.data||null},
  async createVisitorApp(app){return write('visitor-auth',app,null)},
  async readPlaylist(){
   const doc=await read('playlist');
   return doc?{...doc.data,etag:doc.etag}:{tracks:[],version:0,etag:null};
  },
  async savePlaylist({tracks,version,etag,managed,shelf}){
   return write('playlist',{tracks,version,managed,shelf},etag);
  },
  async readDesign(){
   const doc=await read('design');
   return doc?{...doc.data,etag:doc.etag}:{design:{elements:{},theme:{}},version:0,etag:null};
  },
  async saveDesign({design,version,etag}){
   return write('design',{design,version},etag);
  },
  async read(){
   const doc=await read('book');
   if(!doc)return {notes:[],rates:{}};
   need(Array.isArray(doc.data.notes)&&doc.data.rates);
   // Older deployments authorize image reads using only note.photos. Keep
   // hidden file references outside that list, and restore their order here.
   for(const note of doc.data.notes)if(note.board==='wall'&&note.held){
    for(const [index,p] of note.held)note.photos.splice(index,0,p);
    delete note.held;
   }
   return {...doc.data,etag:doc.etag};
  },
  async commit({notes,rates,etag,plan}){
   clearExpired(notes);
   const packed=notes.map(n=>{
    if(n.board!=='wall'||!n.photos.some(p=>p.hidden))return n;
    const held=[];
    const photos=n.photos.filter((p,i)=>{if(p.hidden)held.push([i,p]);return !p.hidden});
    return {...n,photos,held};
   });
   return write('book',{notes:packed,rates,plan},etag);
  },
  async upload(id,bytes){
   const key='photo-'+id;
   const preview=await sharp(bytes).resize(520,520,{fit:'inside',withoutEnlargement:true}).jpeg({quality:72}).toBuffer();
   need((await call('upload',key,{next:revision(),body:seal(key,bytes),thumb:seal(key+'/thumb',preview)})).ok);
   // Each encrypted file includes a 12-byte IV and a 16-byte authentication tag.
   return {storedBytes:bytes.length+preview.length+56};
  },
  async photo(id,thumb=false){
   const key='photo-'+id;
   const ref=await call('url',key,{thumb});
   if(ref.missing)return null;
   const url=new URL(ref.url);
   need(url.protocol==='https:'&&!url.username&&!url.password);
   const res=await request(url,{redirect:'error',retryRead:true,signal:AbortSignal.timeout(15000),cache:'no-store'});
   need(res.ok);
   return open(thumb?key+'/thumb':key,Buffer.from(await res.arrayBuffer()));
  },
  async discard(ids){
   for(const id of ids){
    const result=await call('delete','photo-'+id);
    need(result.ok||result.missing);
   }
  }
 };
 const auth={
  async read(){
   const doc=await read('sessions');
   if(!doc)return {list:[]};
   need(Array.isArray(doc.data));
   return {list:doc.data,etag:doc.etag};
  },
  async commit({list,etag}){return write('sessions',list,etag)}
 };
 const githubOptions={config:{
  async read(){
   const doc=await read('github');
   return doc?Buffer.from(doc.data,'base64'):null;
  },
  async create(bytes){need(await write('github',bytes.toString('base64')))}
 }};
 return {db,auth,githubOptions,rateKey:derive('rate').toString('hex')};
}

export function activeCloud(request){
 const {P99_CLOUD,P99_DATA_KEY}=process.env;
 return P99_CLOUD?connectCloud(P99_CLOUD,P99_DATA_KEY,request):null;
}
