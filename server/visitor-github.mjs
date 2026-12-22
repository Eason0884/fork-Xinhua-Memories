import {randomBytes,createHmac,createHash,timingSafeEqual} from 'node:crypto';

const owner=198755113;
const lifespan=7*24*3600*1000;
const sign=(key,value)=>createHmac('sha256',key).update(value).digest('base64url');
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const random=()=>randomBytes(24).toString('base64url');
const need=(condition,message='授权无效或已过期，请重新登录 GitHub。')=>{
 if(!condition)throw Object.assign(new Error(message),{visitorError:true});
};
async function github(url,init={}){
 const res=await fetch(url,{...init,signal:AbortSignal.timeout(14000),redirect:'error',
  headers:{Accept:'application/json','User-Agent':'Project99-Visitor-Login',...init.headers}});
 need(res.ok,'GitHub 未能完成授权，请稍后重试。');
 const data=await res.json();
 need(!data.error);
 return data;
}
export function visitorLogin({secret,read,create,origins,request=github,clock=Date.now}){
 const key=sign(secret,'project99/visitor-auth/v1');
 function issue(kind,binding,claims){
  const body=encode({...claims,iat:clock()});
  return body+'.'+sign(key,kind+'|'+binding+'|'+body);
 }
 function verify(kind,binding,token,ttl=600000){
  need(typeof token==='string'&&token.length<=2048&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token));
  const [body,sig]=token.split('.');
  need(timingSafeEqual(Buffer.from(sig),Buffer.from(sign(key,kind+'|'+binding+'|'+body))));
  const claims=JSON.parse(Buffer.from(body,'base64url'));
  need(claims.iat<=clock()+5000&&claims.iat+ttl>clock());
  return claims;
 }
 function stateFor(kind,binding,origin){
  return issue(kind,binding+'|'+origin,{nonce:random()});
 }
 function validate(kind,binding,origin,{state,code}){
  verify(kind,binding+'|'+origin,state);
  need(typeof code==='string'&&/^[a-zA-Z0-9_-]{5,256}$/.test(code));
 }
 return {
  async configure(origin,session,body){
   need(origins.includes(origin)&&session);
   const current=await read();
   if(!body||current)return {ready:!!current};
   if(body.action==='begin'){
    const state=stateFor('setup',session,origin);
    return {state,manifest:{
     name:'Project99 Login '+randomBytes(4).toString('hex'),url:origin+'/',
     redirect_url:origin+'/studio.html',callback_urls:origins.map(o=>o+'/index.html'),
     hook_attributes:{url:origin+'/index.html',active:false},public:true,
     description:'使用 GitHub 公开头像和昵称在 Project99 留言。无需访问仓库或邮箱。',
     default_permissions:{},default_events:[],request_oauth_on_install:false
    }};
   }
   need(body.action==='finish');
   validate('setup',session,origin,body);
   const app=await request('https://api.github.com/app-manifests/'+body.code+'/conversions',{method:'POST'});
   need(app.owner?.id===owner,'请用项目维护者的 GitHub 账号创建应用。');
   need(app.client_id&&app.client_secret&&Object.entries(app.permissions||{}).every(([k,v])=>k==='metadata'&&v==='read'));
   need(await create({id:app.client_id,secret:app.client_secret}),'登录应用已配置，请刷新。');
   return {ready:true};
  },
  async login(origin,binding,body){
   need(origins.includes(origin));
   const app=await read();
   need(app,'站主尚未启用 GitHub 登录，可先匿名或手动署名。');
   const redirect_uri=origin+'/index.html';
   if(body?.action==='begin'){
    const state=stateFor('login',binding,origin);
    const verifier=sign(key,'pkce|'+state);
    const params=new URLSearchParams({client_id:app.id,redirect_uri,state,code_challenge_method:'S256',
     code_challenge:createHash('sha256').update(verifier).digest('base64url')});
    return {state,url:'https://github.com/login/oauth/authorize?'+params};
   }
   need(body?.action==='finish');
   validate('login',binding,origin,body);
   const result=await request('https://github.com/login/oauth/access_token',{method:'POST',body:new URLSearchParams({
    client_id:app.id,client_secret:app.secret,code:body.code,redirect_uri,code_verifier:sign(key,'pkce|'+body.state)
   })});
   need(result.access_token);
   const user=await request('https://api.github.com/user',{headers:{Authorization:'Bearer '+result.access_token}});
   need(Number.isSafeInteger(user.id)&&user.id>0&&/^[a-z0-9-]{1,39}$/i.test(user.login));
   const display=String(user.name||'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,'').trim();
   const name=display&&!/@|1[3-9]\d{9}/.test(display)?Array.from(display).slice(0,40).join(''):user.login;
   const profile={id:user.id,login:user.login,name};
   return {profile,expires:clock()+lifespan,token:issue('visitor',binding,profile)};
  },
  author(binding,token){
   const {id,login,name}=verify('visitor',binding,token,lifespan);
   return {id,login,name};
  }
 };
}
