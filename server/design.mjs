// Only inert, bounded values can be published. No HTML, scripts or selectors.
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const color=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
const range=(min,max)=>value=>Number.isInteger(value)&&value>=min&&value<=max;
const text=value=>typeof value==='string'&&value.trim().length>0&&value.length<=500&&!/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(value);
const url=value=>{
 try{
  const parsed=new URL(value);
  return typeof value==='string'&&value.length<=512&&parsed.protocol==='https:'&&!parsed.username&&!parsed.password;
 }catch{return false}
};
function picture(value){
 if(typeof value!=='string'||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return false;
 const bytes=Buffer.from(value.slice(23),'base64');
 return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)===bytes.length-8;
}
const props={text,color,background:color,size:range(10,160),weight:range(300,900),radius:range(0,100),
 x:range(-100,100),y:range(-100,100),url,hidden:v=>typeof v==='boolean'};
const theme={cover:picture,logo:picture,ink:color,teal:color,muted:color,shade:range(0,75),blur:range(0,30),
 font:v=>['serif','sans','default'].includes(v)};
const matches=(obj,spec)=>plain(obj)&&Object.entries(obj).every(([k,v])=>Object.hasOwn(spec,k)&&spec[k](v));
export function validDesign(value){
 if(!plain(value)||Object.keys(value).some(k=>!['theme','elements'].includes(k))||
    !matches(value.theme,theme)||!plain(value.elements)||Buffer.byteLength(JSON.stringify(value))>490000)return false;
 const entries=Object.entries(value.elements);
 return entries.length<=1600&&entries.every(([key,v])=>/^[a-z][a-z0-9._-]{0,79}$/i.test(key)&&
   !Object.hasOwn(Object.prototype,key)&&matches(v,props));
}
