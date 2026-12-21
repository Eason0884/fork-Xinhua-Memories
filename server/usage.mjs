export const limits={pictures:650_000_000,records:3000,metadata:2_500_000};
export function usage({notes,plan=null},time){
 const files=notes.flatMap(n=>n.photos);
 const measured=files.filter(p=>Number.isSafeInteger(p.storedBytes));
 return {time,plan,limits,records:notes.length,metadata:Buffer.byteLength(JSON.stringify(notes)),
  pictures:files.reduce((s,p)=>s+p.size,0),files:files.length,
  stored:files.reduce((s,p)=>s+(p.storedBytes??p.size),0),partial:measured.length!==files.length,
  privateFiles:notes.filter(n=>n.board==='photos').reduce((s,n)=>s+n.photos.length,0)};
}
export function parsePlan(body,time){
 const {expiry,storage,cdn,transfer}=body;
 if(typeof expiry!=='string'||(expiry&&(!/^20\d\d-\d\d-\d\d$/.test(expiry)||!Number.isFinite(Date.parse(expiry))||new Date(expiry).toISOString().slice(0,10)!==expiry)))return null;
 if(![storage,cdn,transfer].every(n=>n===null||(Number.isFinite(n)&&n>=0&&n<=1e9)))return null;
 if(storage===0||cdn===0||(!cdn&&transfer!==null))return null;
 return {expiry,storage,cdn,transfer,updated:time};
}
