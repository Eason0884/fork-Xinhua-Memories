import {createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const stretch=promisify(scrypt);
const ttl=1800;
export const passwordCookie='__Host-p99studio';
export function passwordGate(secret,verifier){
 const valid=/^[a-f\d]{96}$/i.test(verifier);
 const record=Buffer.from(valid?verifier:'','hex');
 const sign=input=>createHmac('sha256',secret).update('studio/v1/'+verifier+'/'+input).digest('hex');
 const attempts=new Map();
 let running=0;
 return {
  async login(req,res,send,time,setCookie){
   if(!valid)return send({error:'管理密码尚未配置。'},503);
   const password=req.body?.password;
   if(typeof password!=='string'||!password||password.length>256)return send({error:'请输入管理密码。'},400);
   for(const [id,entry] of attempts)if(entry.until<=time)attempts.delete(id);
   const id=sign('limit/'+(req.headers['x-vercel-forwarded-for']||'local'));
   const entry=attempts.get(id)||{count:0,until:time+300};
   if(entry.count>=5||running>=3||attempts.size>=1024){
    res.setHeader('Retry-After',String(entry.until-time));
    return send({error:'尝试次数过多，请稍后再试。'},429);
   }
   entry.count++;
   attempts.set(id,entry);
   running++;
   try{
    const hash=await stretch(password,record.subarray(0,16),32,{N:32768,r:8,p:1,maxmem:67108864});
    if(!timingSafeEqual(hash,record.subarray(16)))return send({error:'管理密码不正确。'},401);
    attempts.delete(id);
    const token=(time+ttl)+'.'+randomBytes(24).toString('hex');
    setCookie(token+'.'+sign(token),ttl);
    return send({ok:true});
   }finally{running--}
  },
  verify(cookie,time){
   if(!valid)return null;
   const match=cookie?.match(/(?:^|;\s*)__Host-p99studio=((\d{10})\.[0-9a-f]{48})\.([0-9a-f]{64})(?:;|$)/);
   if(!match||+match[2]<=time||+match[2]>time+ttl)return null;
   if(!timingSafeEqual(Buffer.from(match[3],'hex'),Buffer.from(sign(match[1]),'hex')))return null;
   return {revoked:sign('logout/'+match[1]),expires:+match[2]};
  }
 };
}
