import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const html=await readFile('index.html','utf8');
assert.match(html,/<source type="image\/avif" media="\(max-aspect-ratio: 3\/4\)" srcset="\.\/summer-tall\.avif">/);
assert.match(html,/summer-wide\.avif[\s\S]*<img src="\.\/summer.png" fetchpriority="high" alt="">/);
assert.equal(html.match(/fetchpriority="high"/g)?.length,1);
assert.match(html,/as="font"[^>]*cover\.woff2/);
assert.doesNotMatch(html,/as="font"[^>]*serif\.woff2/);
for(const [asset,limit] of Object.entries({'cover.woff2':9000,'summer-tall.avif':110000,'summer-wide.avif':220000,'summer-small.webp':35000})){
 const {size}=await stat(asset);
 assert(size>0&&size<=limit,asset+' exceeds the cover budget');
}

// Exercise the same API wrapper as the classic script with a fake clock and transport.
const app=await readFile('app.js','utf8');
const requests=[],handlers={},timers=new Set();
let now=0,answer=()=>Response.json([]);
const context={
 published:false,window:{},performance:{now:()=>now},
 addEventListener:(type,fn)=>{handlers[type]=fn},
 document:{addEventListener:(type,fn)=>{handlers[type]=fn}},
 setTimeout:fn=>{timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn),
 apiPath:path=>path,fetch:async(path,options)=>{requests.push([path,options.method]);return answer()}
};
const api=runInNewContext(app.slice(app.indexOf('const recentReads='),app.indexOf('const nav='))+'\napi',context);
async function countRequests(n,...paths){
 const before=requests.length;
 await Promise.all(paths.map(path=>api(path)));
 assert.equal(requests.length-before,n,paths.join(', '));
}
const board='board/t6';
await countRequests(2,board,board,'counts','counts');
await countRequests(0,board,'counts');
now+=8100;
await countRequests(1,board,'counts');
now+=12000;
await countRequests(1,'counts');
await countRequests(4,'board/photos','board/photos','board/wall','board/wall');
for(const method of ['POST','DELETE']){
 await api('notes',method,{});
 await countRequests(2,board,'counts');
}
handlers.pagehide();
assert.equal(timers.size,0);
answer=()=>Response.json({error:'retry'},{status:503});
await assert.rejects(api(board),/retry/);
answer=()=>Response.json([],{headers:{'X-Project99-Archive':'1'}});
assert((await api(board)).archiveOnly);
answer=()=>Response.json([]);
await countRequests(1,board);
context.document.hidden=true;
handlers.visibilitychange();
await countRequests(1,board);
await countRequests(8,...Array.from({length:8},(_,i)=>'board/c'+(i+1)));
assert(timers.size<=5);
handlers.pagehide();
assert.equal(timers.size,0);
console.log('PASS cover budget, deduplicated reads, expiry, privacy exclusions and write invalidation');

// Run the real refraction builder with an in-memory canvas. Check that only the
// perimeter bends, all three maps are reused, and light mode allocates nothing.
{
 const maps=[],filters=new Map(),surface={surface:'lite'};
 const defs={querySelector:id=>filters.get(id.slice(1)),append:node=>filters.set(node.id,node)};
 const ctx={
  createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
  putImageData:map=>maps.push(map)
 };
 const document={
  documentElement:{dataset:surface,style:{setProperty(){}}},
  createElement:()=>({getContext:()=>ctx,toDataURL:()=>'data:,'}),
  createElementNS:()=>({setAttribute(k,v){this[k]=v},append(){}})
 };
 const install=runInNewContext(app.slice(app.indexOf('function installRefraction()'),app.indexOf('let pointer=null'))+'\ninstallRefraction',{
  document,$:()=>defs,window:{CSS:{supports:()=>true}},matchMedia:()=>({matches:false})
 });
 install();
 assert.equal(maps.length,0);
 surface.surface='clear';
 install();
 install();
 assert.equal(maps.length,3);
 assert.equal(filters.size,3);
 for(const {width:w,height:h,data} of maps){
  assert(w*h<=432*48);
  const channel=(x,y,i)=>data[4*(w*y+x)+i];
  assert(channel(1,h/2,0)>128&&channel(w-2,h/2,0)<128);
  assert(channel(w/2,1,1)>128&&channel(w/2,h-2,1)<128);
  assert.equal(channel(w/2,h/2,0),128);
  assert.equal(channel(w/2,h/2,1),128);
 }
 console.log('PASS bounded, reusable glass maps, neutral centres and light mode');
}

// The range previews every step without a storage write on each input event.
{
 const settings=await readFile('settings.js','utf8');
 const defaultValue=html.match(/id="rimStrength"[^>]*value="(\d+)"/)?.[1];
 assert.equal(defaultValue,'30');
 for(const initial of [undefined,-1,101,'50',0,22,100]){
  const vars={},writes=[],controls={rimStrength:{defaultValue,setAttribute(){}},readSize:{min:13,max:23}};
  const byId=id=>controls[id]??={};
  const options=(name,list)=>list.map(value=>({dataset:{[name]:value},setAttribute(key,value){this[key]=value}}));
  const buttons={
   '[data-glass]':options('glass',['auto','clear','lite']),
   '[data-density]':options('density',['tight','medium','loose']),
   '[data-theme]':options('theme',['system','light','dark']),
  };
  controls.preferences={querySelectorAll:selector=>buttons[selector]};
  const previous={font:18,density:'tight',glass:'lite',rim:initial};
  const storedTheme=new Map([[0,'light'],[22,'dark'],[100,'system'],[-1,'bad']]).get(initial);
  const dark={matches:true,addEventListener(type,listener){this.change=listener}};
  const document={getElementById:byId,querySelector:()=>null,documentElement:{dataset:{},style:{setProperty:(k,v)=>vars[k]=v}}};
  runInNewContext(settings.slice(0,settings.indexOf(' let opening=false'))+'})();',{
   document,matchMedia:query=>query.includes('color-scheme')?dark:{matches:true,addEventListener(){}},ambient(){},
   localStorage:{getItem:()=>JSON.stringify({...previous,theme:storedTheme}),setItem:(key,val)=>writes.push(JSON.parse(val))}
  });
  assert.equal(controls.rimValue.value,([0,22,100].includes(initial)?initial:30)+'%');
  controls.rimStrength.valueAsNumber=44;
  controls.rimStrength.oninput();
  assert.equal(vars['--rim-strength'],'0.44');
  assert.equal(controls.rimValue.value,'44%');
  assert.equal(writes.length,0);
  controls.rimStrength.onchange();
  const theme=storedTheme==='light'||storedTheme==='dark'?storedTheme:'system';
  assert.deepEqual(writes,[{...previous,rim:44,theme}]);
  const dataset=document.documentElement.dataset;
  assert.equal(dataset.theme,theme==='light'?'light':'dark');
  dark.matches=false;
  dark.change();
  assert.equal(dataset.theme,theme==='dark'?'dark':'light');
  assert.equal(writes.length,1);
  const [system,light,night]=buttons['[data-theme]'];
  night.onclick();
  assert.equal(dataset.theme,'dark');
  assert.equal(writes.at(-1).theme,'dark');
  assert.equal(night['aria-pressed'],'true');
  light.onclick();
  dark.matches=true;
  dark.change();
  assert.equal(dataset.theme,'light');
  assert.equal(light['aria-pressed'],'true');
  controls.resetReading.onclick();
  assert.equal(writes.at(-1).rim,30);
  assert.equal(writes.at(-1).theme,'system');
  assert.equal(dataset.theme,'dark');
  assert.equal(system['aria-pressed'],'true');
 }
 console.log('PASS reading settings preview, system appearance, overrides, storage and reset');
}
