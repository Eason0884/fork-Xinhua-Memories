import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const assets=['network.js','app.js','settings.js','music.js','music.css','site-design.js','book.css','summer.png','plane.svg','summer-tall.avif','summer-wide.avif','summer-small.webp','cover.woff2','serif.woff2','OFL.txt',
 'courtyard.mp3','rain.mp3','afterbell.mp3'];
const studio=['studio.html','studio.js','quotas.js','music-admin.js','wall-admin.js','site-editor.js','studio.css'];

// The archive is read by the server function. Only browser assets belong in dist.
export async function build(out=join(root,'dist')){
 const html=await readFile(join(root,'index.html'),'utf8');
 const marker='data-edition="archive"';
 if(html.split(marker).length!==2)throw Error('Expected one archive marker in index.html');
 await mkdir(out,{recursive:true});
 const allowed=new Set(['index.html',...assets,...studio]);
 for(const item of await readdir(out,{withFileTypes:true})){
  if(!item.isFile()||!allowed.has(item.name))throw Error('Unexpected build output: '+item.name);
 }
 for(const name of assets)await copyFile(join(root,name),join(out,name));
 for(const name of studio)await copyFile(join(root,'studio',name),join(out,name));
 await writeFile(join(out,'index.html'),html.replace(marker,'data-edition="live"'));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await build();
