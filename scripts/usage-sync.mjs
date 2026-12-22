// On-demand desktop helper for the owner's dedicated Edge profile.
// No DCloud credentials or account identifiers are sent to the site.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseConsole,validDate,resources} from '../studio/quotas.js';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const {site}=JSON.parse(await readFile(new URL('../unicloud/site.json',import.meta.url),'utf8'));
const id=new URL(site).hostname.match(/^(env-[a-z0-9-]+)-static\.normal\.cloudstatic\.cn$/)?.[1];
const base='https://unicloud.dcloud.net.cn';
const studio=new URL('studio.html',site);
const profile=process.argv[2];
if(!id||!profile||studio.protocol!=='https:')throw Error('Missing space or dedicated Edge profile');
const inspect=process.argv.includes('--read-only');
const ctx=await chromium.launchPersistentContext(resolve(profile),{
 channel:'msedge',headless:inspect,viewport:{width:1360,height:850},locale:'zh-CN',timezoneId:'Asia/Shanghai',
 args:['--no-proxy-server','--disable-sync','--disable-save-password-bubble']
});
const wait=ms=>new Promise(done=>setTimeout(done,ms));
async function collect(page){
 let verify=false;
 // Check only the status of the console's own requests. No session replay.
 page.on('response',async res=>{
  if(new URL(res.url()).origin!==base||!['xhr','fetch'].includes(res.request().resourceType())||!res.headers()['content-type']?.includes('json'))return;
  const result=(await res.json().catch(()=>null))?.data?.data;
  if(result?.ret===1099&&/实名/.test(result.desc||''))verify=true;
 });
 await page.goto(base+'/',{waitUntil:'commit',timeout:20000}).catch(()=>{});
 const deadline=Date.now()+(inspect?22500:150000);
 let expiry;
 for(;Date.now()<deadline&&!page.isClosed();){
  await wait(650);
  if(new URL(page.url()).origin!==base)continue;
  const row=await page.evaluate(({id,base})=>{
   if(location.origin!==base)return null;
   const cell=[...document.querySelectorAll('span,div,uni-text,uni-view,td')].find(n=>n.innerText?.trim()===id&&n.getClientRects().length);
   for(let n=cell;n&&n!==document.body;n=n.parentElement){
    const text=n.innerText;
    if(text.length>1400||new Set(text.match(/env-[a-z0-9-]{6,}/gi)).size>1)break;
    if(!text.includes('支付宝云')||!text.includes('标准版'))continue;
    const until=text.match(/(20\d\d-\d\d-\d\d)(?:\s+\d\d:\d\d:\d\d)?\s*到期/)?.[1];
    if(!until)continue;
    const link=[...n.querySelectorAll('a,button,uni-button,uni-text,span,uni-view')].find(el=>el.innerText?.trim()==='详情'&&el.getClientRects().length);
    if(link)link.click();
    return {expiry:until,clicked:!!link};
   }
  },{id,base}).catch(()=>null);
  if(!row||!validDate(row.expiry))continue;
  expiry=row.expiry;
  if(!row.clicked)await page.goto(base+'/pages/overview/overview?pageid='+id,{waitUntil:'commit'});
  break;
 }
 if(!expiry)return null;
 const limit=Date.now()+18000;
 let best=null;
 while(Date.now()<limit&&!page.isClosed()){
  await wait(750);
  if(verify)return {expiry,verify:true};
  for(const tab of ctx.pages().filter(tab=>tab.url().startsWith(base+'/pages/overview/overview'))){
   const text=await tab.evaluate(({base,id})=>{
    if(location.origin!==base||location.pathname!=='/pages/overview/overview'||new URL(location.href).searchParams.get('pageid')!==id)return '';
    const s=document.body.innerText;
    if(!s.includes(id)||!s.includes('支付宝云'))return '';
    return s.split('云函数/云对象')[0].slice(0,31000);
   },{base,id}).catch(()=>'');
   const report=parseConsole(text);
   if(!report)continue;
   const count=Object.keys(report.values).length;
   if(count>=resources.length)return {expiry,report};
   if(count>=2&&(!best||count>Object.keys(best.values).length))best=report;
  }
 }
 return {expiry,report:best,verify};
}
const page=ctx.pages()[0]||await ctx.newPage();
if(inspect){
 try{console.log(JSON.stringify(await collect(page)))}finally{await ctx.close()}
}else{
 let pending=false;
 await page.exposeBinding('syncProject99Usage',async({frame})=>{
  const u=new URL(frame.url());
  if(pending||frame!==page.mainFrame()||u.origin!==studio.origin||u.pathname!==studio.pathname)return null;
  pending=true;
  let portal;
  try{
   portal=await ctx.newPage();
   await portal.bringToFront();
   return await collect(portal);
  }catch{return null}
  finally{
   pending=false;
   await portal?.close().catch(()=>{});
   if(!page.isClosed())await page.bringToFront().catch(()=>{});
  }
 });
 page.on('close',()=>ctx.close().catch(()=>{}));
 await page.goto(studio.href+'?usage=1',{waitUntil:'domcontentloaded',timeout:30000});
}
