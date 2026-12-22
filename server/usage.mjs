import {resources,validDate,cleanReport} from '../studio/quotas.js';
export const limits={pictures:650_000_000,records:3000,metadata:2_500_000};
export function usage({notes,plan=null},time){
 const files=notes.flatMap(n=>n.photos);
 const measured=files.filter(p=>Number.isSafeInteger(p.storedBytes));
 return {time,plan,limits,resources,records:notes.length,metadata:Buffer.byteLength(JSON.stringify(notes)),
  pictures:files.reduce((s,p)=>s+p.size,0),files:files.length,
  stored:files.reduce((s,p)=>s+(p.storedBytes??p.size),0),partial:measured.length!==files.length,
  privateFiles:notes.filter(n=>n.board==='photos').reduce((s,n)=>s+n.photos.length,0)};
}
export function parsePlan(body,time,prior=null){
 const updated=Math.max(time,(prior?.updated??0)+1);
 if(body.action==='renewal'&&validDate(body.expiry))return {...prior,expiry:body.expiry,verified:time,updated};
 if(body.action==='expiry'){
  if(body.expiry!==''&&!validDate(body.expiry))return null;
  return {...prior,expiry:body.expiry,verified:null,updated};
 }
 if(body.action==='report'){
  const values=cleanReport(body.report);
  if(!values||!['manual','console','paste'].includes(body.source))return null;
  const renewal=body.source==='console'&&validDate(body.expiry)?{expiry:body.expiry,verified:time}:{};
  return {...prior,...renewal,report:{...values,source:body.source,time},updated};
 }
 if(body.action!==undefined)return null;
 // Older management pages may still submit the original four fields.
 const {expiry,storage,cdn,transfer}=body;
 if(expiry!==''&&!validDate(expiry))return null;
 if(![storage,cdn,transfer].every(n=>n===null||(Number.isFinite(n)&&n>=0&&n<=1e9)))return null;
 if(storage===0||cdn===0||(!cdn&&transfer!==null))return null;
 return {...prior,expiry,storage,cdn,transfer,verified:null,updated};
}
