// Build only public reading assets for a separate uniCloud hosting prefix.
import {mkdir,readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFile(join(root,name),'utf8');
const index=await read('index.html');
if(!index.includes('data-edition="archive"'))throw Error('Expected public reading edition');
const archive=JSON.parse(await read('archive.json'));
for(const section of Object.values(archive)){
 for(const item of section)for(const row of [item,...item.replies]){
  if(row.id>=0||row.stamp!=='archive'||row.photos.length||'owner' in row||'address' in row)throw Error('Unexpected record');
 }
}
if(!process.argv[2])throw Error('Specify a new output directory');
const out=resolve(process.argv[2]);
await mkdir(out); // Never overlay an existing site or a server directory.
const write=(name,value)=>writeFile(join(out,name),value,{flag:'wx'});
await write('index.html',index.replace('<title>Project99</title>','<title>Project99 · 阅读版</title><meta name="robots" content="noindex">')
 .replaceAll('summer.png','summer.webp').replace('翻开回忆录<svg','翻开回忆录 · 阅读版<svg'));
await write('book.css',(await read('book.css')).replaceAll('summer.png','summer.webp'));
await write('summer.webp',await sharp(join(root,'summer.png')).webp({quality:76}).toBuffer());
const assets=['network.js','app.js','settings.js','music.js','music.css','site-design.js','plane.svg','summer-tall.avif','summer-wide.avif','summer-small.webp','cover.woff2','serif.woff2','OFL.txt','archive.json','courtyard.mp3','rain.mp3','afterbell.mp3'];
for(const file of assets)await copyFile(join(root,file),join(out,file));
let bytes=0;
for(const file of ['index.html','book.css','summer.webp',...assets.filter(n=>!n.endsWith('.mp3')&&!n.endsWith('.txt')&&n!=='archive.json')]){
 bytes+=(await stat(join(out,file))).size;
}
console.log({homepageBytes:bytes,withArchiveBytes:bytes+(await stat(join(out,'archive.json'))).size});
