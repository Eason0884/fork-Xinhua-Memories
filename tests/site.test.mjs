import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {build} from '../scripts/build.mjs';
import {entryVersion} from '../scripts/web-entry.mjs';

for(const name of ['network.js','api/standby.mjs','app.js','settings.js','studio/studio.js','studio/quotas.js','site-design.js','studio/site-editor.js','studio/music-admin.js','studio/wall-admin.js','music.js','api/book.mjs','api/studio.mjs']){
 execFileSync(process.execPath,['--check',name]);
}
const archive=JSON.parse(await readFile('archive.json','utf8'));
assert.equal(Object.keys(archive).length,32);
for(const [key,notes] of Object.entries(archive)){
 assert.match(key,/^(?:food|c(?:[1-9]|1[0-3])|t(?:[1-9]|1[0-8]))$/);
 for(const n of notes)for(const item of [n,...n.replies]){
  assert(item.id<0&&item.stamp==='archive'&&item.photos.length===0);
 }
}
// Require the public domain to open the same generation as the checked-in HTML.
const {redirects,rewrites}=JSON.parse(await readFile('vercel.json','utf8'));
const {site}=JSON.parse(await readFile('unicloud/site.json','utf8'));
for(const [sources,file,stylesheet,entry] of [
 [['/','/index.html'],'index.html','book.css','index.html'],
 [['/studio','/studio.html'],'studio/studio.html','studio.css','studio.html']
]){
 const html=await readFile(file,'utf8');
 const {version,matches}=entryVersion(html,stylesheet);
 assert(matches(html));
 assert(!matches(html.replace(stylesheet+'?v='+version,stylesheet+'?v=stale')));
 for(const source of sources){
  const [current,explicit]=redirects.filter(rule=>rule.source===source);
  assert.deepEqual(current.missing,[{type:'query',key:'v'}]);
  assert.equal(current.destination,site+entry+'?v='+version);
  assert.equal(current.permanent,false);
  assert.equal(explicit.destination,site+entry);
  assert(!explicit.missing&&!explicit.has);
 }
}
assert.equal(rewrites.find(rule=>rule.source==='/previous')?.destination,'/index.html');
const tmp=await mkdtemp(join(tmpdir(),'project99-'));
try{
 await build(tmp);
 const html=await readFile('index.html','utf8');
 assert.match(html,/data-edition="archive"/);
 assert.match(html,/id="openLive"/);
 assert.match(html,/id="shuffle"/);
 assert.match(html,/id="arrowUp"/);
 assert.doesNotMatch(html,/随机选一条|随机回忆/);
 const cover=html.split('<div class="coverLinks">')[1].split('</div>')[0];
 assert.match(cover,/href="#topics".*翻开回忆录[\s\S]*class="enter glass repoLink" href="https:\/\/github\.com\/Foamfish01\/Xinhua-Memories" target="_blank" rel="noopener noreferrer"/);
 assert.match(cover,/aria-label="[^"]*GitHub[^"]*"/);
 const css=await readFile(join(tmp,'book.css'),'utf8');
 assert.match(css,/\[data-design-lines\][^{]*#lens span\[data-design-lines\]\{[^}]*white-space:pre-line/);
 assert.match(css,/#backToTop\{[^}]*position:fixed/);
 const app=await readFile(join(tmp,'app.js'),'utf8');
 assert.doesNotMatch(app,/早期投稿和照片暂未恢复|撤回在原域名提交的内容|网站已换用新存储|为处理违规投稿，站主/);
 assert.match(app,/草稿只保存在当前浏览器，其他人看不到。每个话题和回复各存一份，清除网站数据后会丢失。/);
 assert.match(app,/class="privacyText" hidden/);
 assert.match(app,/class="directoryTools"/);
 assert.match(app,/class="randomInline"/);
 assert.match(app,/data-act="random"/);
 assert.match(app,/随机回忆/);
 assert.match(app,/data-act="randomJump"/);
 assert.match(app,/id="backToTop"/);
 assert.match(app,/data-act="backToTop"/);
 assert(app.includes("api(startedAt==='topics'?'random':'random/'+startedAt)"));
 assert.doesNotMatch(app,/随机读一条/);
 assert.doesNotMatch(app,/randomEntry/);
 assert.equal(await readFile(join(tmp,'index.html'),'utf8'),html.replace('data-edition="archive"','data-edition="live"'));
 const media=['courtyard.mp3','rain.mp3','afterbell.mp3'];
 for(const name of ['network.js','app.js','settings.js','music.js','music.css','book.css',...media])assert.deepEqual(await readFile(join(tmp,name)),await readFile(name));
 assert.deepEqual((await readdir(tmp)).sort(),['OFL.txt','network.js','app.js','settings.js','music.js','music.css','book.css','index.html','plane.svg','summer-tall.avif','summer-wide.avif','summer-small.webp','cover.woff2','serif.woff2','studio.css','studio.html','studio.js','quotas.js','music-admin.js','wall-admin.js','site-editor.js','site-design.js','summer.png',...media].sort());
}finally{
 await rm(tmp,{recursive:true});
}
console.log('PASS shared UI, archive-only data and interactive build contents');
