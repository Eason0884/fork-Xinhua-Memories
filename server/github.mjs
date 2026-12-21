import {randomBytes,createHash,createHmac,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {get,put} from '@vercel/blob';

const owner=198755113; // Foamfish01's GitHub account; never infer the owner from the first visitor.
export const studioHost='xinhua-rev.cn';
const base='https://'+studioHost;
const callback=base+'/api/studio';
const configPath='memory99/v1/studio/github-config.bin';
const flowCookie='__Host-m99flow';
const mac=(key,text)=>createHmac('sha256',key).update(text).digest('base64url');
const random=()=>randomBytes(32).toString('base64url');
function guard(condition,code='invalid'){
 if(!condition)throw Object.assign(new Error('GitHub sign-in failed'),{publicCode:code});
}
function encrypt(data,key){
 const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
 const raw=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),raw]);
}
function decrypt(data,key){
 const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
 cipher.setAuthTag(data.subarray(12,28));
 return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString());
}
const store={
 async read(){
  const file=await get(configPath,{access:'private',useCache:false});
  if(!file)return null;
  guard(file.statusCode===200,'service');
  return Buffer.from(await new Response(file.stream).arrayBuffer());
 },
 async create(bytes){
  await put(configPath,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream'});
 }
};
async function github(url,init={}){
 const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(16000),headers:{Accept:'application/json','User-Agent':'Xinhua-Memories-Studio',...init.headers}});
 guard(r.ok,'service');
 const body=await r.json();
 guard(!body.error,'service');
 return body;
}
function bounce(res,url){
 res.statusCode=303;res.setHeader('Location',url);res.end();
}
function cookie(value,ttl=600){
 return flowCookie+'='+value+'; Secure; Path=/; HttpOnly; SameSite=Lax; Max-Age='+ttl;
}
export function githubFlow(secret,{config=store,request=github,clock=Date.now}={}){
 const key=createHash('sha256').update('app-config/v1').update(secret).digest();
 function start(res,type){
  const nonce=random();
  const stamp=clock();
  const state=type+'.'+stamp+'.'+mac(secret,'flow:'+type+':'+stamp+':'+nonce);
  res.setHeader('Set-Cookie',cookie(nonce));
  return {state,verifier:mac(secret,'pkce:'+nonce)};
 }
 function authorize(res,client){
  const {state,verifier}=start(res,'login');
  const params=new URLSearchParams({client_id:client.id,redirect_uri:callback,state,code_challenge_method:'S256',
   code_challenge:createHash('sha256').update(verifier).digest('base64url')});
  bounce(res,'https://github.com/login/oauth/authorize?'+params);
 }
 return async function route(req,res,send,onLogin){
  const params=new URL(req.url,base).searchParams;
  const op=params.get('op');
  if(req.method!=='GET'||!(['github','manifest','configured'].includes(op)||params.has('code')||params.has('error')))return false;
  let stage='storage';
  try{
   const cipher=await config.read();
   stage='service';
   if(op==='configured'){send({ready:!!cipher});return true}
   if(op==='manifest'){
    guard(!cipher,'configured');
    const {state}=start(res,'setup');
    send({action:'https://github.com/settings/apps/new?state='+state,manifest:{
     name:'Project99 Studio '+randomBytes(4).toString('hex'),url:base+'/',redirect_url:callback,callback_urls:[callback],
     hook_attributes:{url:base+'/api/studio?op=disabled',active:false},public:false,
     description:'Sign in to the private Xinhua Memories photo studio as Foamfish01.',
     default_permissions:{},default_events:[],request_oauth_on_install:false
    }});return true;
   }
   if(op==='github'){
    guard(cipher,'setup');authorize(res,decrypt(cipher,key));return true;
   }
   const code=params.get('code'),state=params.get('state')||'';
   const nonce=req.headers.cookie?.match(/(?:^|;\s*)__Host-m99flow=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
   guard(nonce&&code&&/^[A-Za-z0-9_-]{5,256}$/.test(code)&&/^(setup|login)\.\d{13}\.[A-Za-z0-9_-]{43}$/.test(state));
   const [type,stamp,signature]=state.split('.');
   guard(clock()>=+stamp-5000&&clock()-Number(stamp)<600000&&timingSafeEqual(Buffer.from(signature),Buffer.from(mac(secret,'flow:'+type+':'+stamp+':'+nonce))));
   if(type==='setup'){
    guard(!cipher,'configured');
    stage='registration';
    const info=await request('https://api.github.com/app-manifests/'+encodeURIComponent(code)+'/conversions',{method:'POST'});
    guard(info.owner?.id===owner,'owner');
    guard(info.client_id&&info.client_secret&&Object.keys(info.permissions||{}).every(k=>k==='metadata'&&info.permissions[k]==='read'),'service');
    const app={id:info.client_id,secret:info.client_secret};
    stage='saveConfig';
    await config.create(encrypt(app,key));
    authorize(res,app);return true;
   }
   guard(cipher,'setup');
   const app=decrypt(cipher,key);
   const token=await request('https://github.com/login/oauth/access_token',{method:'POST',body:new URLSearchParams({
    code,client_id:app.id,client_secret:app.secret,redirect_uri:callback,code_verifier:mac(secret,'pkce:'+nonce)
   })});
   guard(token.access_token,'service');
   const user=await request('https://api.github.com/user',{headers:{Authorization:'Bearer '+token.access_token}});
   guard(user.id===owner,'owner');
   stage='session';
   const session=await onLogin(state);
   res.setHeader('Set-Cookie',[cookie('',0),session]);
   bounce(res,'/studio');
  }catch(error){
   const reason=error.publicCode||stage;
   if(op==='configured'||op==='manifest'){
    send({error:reason==='configured'?'已完成配置，请刷新登录。':'暂时无法读取登录配置，请稍后刷新。'},reason==='configured'?409:503);return true;
   }
   res.setHeader('Set-Cookie',cookie('',0));bounce(res,'/studio?signin='+reason);
  }
  return true;
 };
}
