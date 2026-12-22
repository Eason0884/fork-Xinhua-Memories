'use strict';
// Copy to the isolated uniCloud function folder as index.js. auth.json stays outside Git.
const {createHmac,timingSafeEqual}=require('node:crypto');
const table='p99_notes';
const allowed=new Set(['book','sessions','github','design','visitor-auth','playlist']);
const reply=(statusCode,value)=>({mpserverlessComposedResponse:true,statusCode,
 headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(value)});
function verify(body,secret,now){
 if(typeof body!=='string'||body.length>7000000||typeof secret!=='string'||!/^[0-9a-f]{64}$/.test(secret))return;
 const {payload,mac}=JSON.parse(body);
 if(typeof payload!=='string'||typeof mac!=='string'||!/^[a-f0-9]{64}$/.test(mac))return;
 const expected=createHmac('sha256',secret).update(payload).digest();
 if(!timingSafeEqual(expected,Buffer.from(mac,'hex')))return;
 const req=JSON.parse(payload);
 if(Number.isSafeInteger(req.time)&&Math.abs(now-req.time)<90000)return req;
}
async function operate(cloud,req){
 const {op,key,rev,next,body}=req;
 const col=cloud.database().collection(table);
 const row=async id=>(await col.doc(id).get()).data[0];
 if(op==='ping')return {ok:Number.isSafeInteger((await col.count()).total)};
 if(allowed.has(key)){
  if(op==='read'){
   const doc=await row(key);
   return doc?{rev:doc.rev,body:doc.body}:{missing:true};
  }
  if(op==='write'&&typeof body==='string'&&/^[0-9a-f]{32}$/.test(next)){
   const value={rev:next,body};
   if(rev===null){
    try{await col.add({_id:key,...value});return {saved:true}}
    catch(e){if(await row(key))return {saved:false};throw e}
   }
   if(typeof rev==='string'&&/^[0-9a-f]{32}$/.test(rev)){
    const result=await col.where({_id:key,rev}).update(value);
    return {saved:result.updated===1};
   }
  }
 }
 if(/^photo-[1-9]\d{0,14}$/.test(key)){
  if(op==='upload'&&typeof body==='string'&&typeof req.thumb==='string'&&/^[0-9a-f]{32}$/.test(next)){
   if(await row(key))throw Error('duplicate');
   const send=async (suffix,data)=>{
    const file=await cloud.uploadFile({cloudPath:'project99/'+next+suffix+'.bin',fileContent:Buffer.from(data,'base64')});
    if(!file.fileID)throw Error('upload');
    return file.fileID;
   };
   const fileID=await send('',body);
   let thumbID;
   try{thumbID=await send('-thumb',req.thumb)}
   catch(error){await cloud.deleteFile({fileList:[fileID]});throw error}
   await col.add({_id:key,fileID,thumbID});
   return {ok:true};
  }
  const doc=await row(key);
  if(!doc)return {missing:true};
  if(op==='url'){
   const result=await cloud.getTempFileURL({fileList:[req.thumb?doc.thumbID:doc.fileID]});
   const url=result.fileList[0]?.tempFileURL;
   if(!url)throw Error('url');
   return {url};
  }
  if(op==='delete'){
   await cloud.deleteFile({fileList:[doc.fileID,doc.thumbID]});
   await col.doc(key).remove();
   return {ok:true};
  }
 }
 throw Error('invalid');
}
exports.handle=async(event,cloud,secret)=>{
 let req;
 try{
  const body=event.isBase64Encoded?Buffer.from(event.body,'base64').toString():event.body;
  req=verify(body,secret,Date.now());
 }catch{}
 if(!req)return reply(403,{error:'forbidden'});
 try{return reply(200,await operate(cloud,req))}
 catch{return reply(503,{error:'storage unavailable'})}
};
exports.main=async event=>exports.handle(event,uniCloud,require('./auth.json').secret);
