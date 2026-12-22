import {isIP} from 'node:net';
import {readFileSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import {join} from 'node:path';

// Only loaded on an authenticated IP reveal. No address cache or remote lookup.
const databases=new Map();
function data(family){
 if(!databases.has(family)){
  const db=typeof __dirname==='string'
   ?brotliDecompressSync(readFileSync(join(__dirname,'region'+family+'.bin')),{maxOutputLength:45000000})
   :readFileSync(join(process.cwd(),'node_modules/ip2region/data/ip2region_v'+family+'.xdb'));
  if(db.readUInt16LE(0)!==3||db.readUInt16LE(16)!==family)throw Error('Unexpected XDB');
  databases.set(family,db);
 }
 return databases.get(family);
}
function addressBytes(ip){
 if(isIP(ip)===4)return Buffer.from(ip.split('.').map(Number));
 if(isIP(ip)!==6||ip.includes('%'))return null;
 const raw=ip.replace(/\d+\.\d+\.\d+\.\d+$/,v=>{
  const b=addressBytes(v);
  return b.toString('hex',0,2)+':'+b.toString('hex',2);
 });
 const halves=raw.split('::').map(s=>s?s.split(':'):[]);
 const [a,b=[]]=halves;
 const full=[...a,...Array(8-a.length-b.length).fill('0'),...b];
 const bytes=Buffer.from(full.map(v=>v.padStart(4,'0')).join(''),'hex');
 return bytes.toString('hex',0,12)==='00000000000000000000ffff'?bytes.subarray(12):bytes;
}
export function regionFor(ip){
 try{
  const bytes=addressBytes(ip);
  if(!bytes)return null;
  const v4=bytes.length===4;
  const hex=bytes.toString('hex');
  if(v4?/^(00|0a|7f|a9fe|ac1[0-9a-f]|c0a8|c00002|c63364|cb0071|64[4-7][0-9a-f]|[ef])/.test(hex)
    :!/^([23])/.test(hex)||hex.startsWith('20010db8'))return null;
  const db=data(v4?4:6),width=bytes.length,size=width*2+6;
  const start=db.readUInt32LE(8),end=db.readUInt32LE(12);
  // XDB v3 stores IPv4 bounds as little-endian integers and IPv6 in network order.
  const compare=offset=>v4?bytes.readUInt32BE(0)-db.readUInt32LE(offset):bytes.compare(db,offset,offset+width);
  let left=0,right=(end-start)/size;
  while(left<=right){
   const mid=Math.floor((left+right)/2),pos=start+mid*size;
   if(compare(pos)<0)right=mid-1;
   else if(compare(pos+width)>0)left=mid+1;
   else{
    const index=pos+2*width,offset=db.readUInt32LE(index+2);
    const parts=db.toString('utf8',offset,offset+db.readUInt16LE(index)).split('|').slice(0,3);
    const labels=parts.filter(v=>v&&!/^(0|reserved|unknown|内网IP|局域网)$/i.test(v));
    return [...new Set(labels)].join(' · ')||null;
   }
  }
 }catch{/* A failed lookup must not block a valid address reveal. */}
 return null;
}
