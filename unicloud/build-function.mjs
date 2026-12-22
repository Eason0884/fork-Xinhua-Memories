import {build} from 'esbuild';
import {brotliCompressSync,constants} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv[2])throw Error('Specify target cloud function folder');
const out=resolve(process.argv[2]);
const pkg=JSON.parse(await readFile(join(out,'package.json'),'utf8'));
if(!/^p99-live(?:-[0-9]{4,14})?$/.test(pkg.name))throw Error('Unexpected function');
const result=await build({
 absWorkingDir:root,entryPoints:['unicloud/function.mjs'],bundle:true,platform:'node',format:'cjs',
 target:'node18',write:false,external:['./runtime.json','./auth.json'],
 alias:{sharp:'./unicloud/jpeg.mjs'},
 plugins:[{name:'native-cloud',setup(builder){
  builder.onResolve({filter:/^@vercel\/blob$/},()=>({path:'unused',namespace:'unused'}));
  builder.onLoad({filter:/.*/,namespace:'unused'},()=>({contents:
   "export function get(){throw Error('Blob not enabled')}export const put=get,del=get,BlobPreconditionFailedError=Error;"}));
  builder.onLoad({filter:/book-service\.mjs$/},async ({path})=>{
   const source=await readFile(path,'utf8');
   const src=source.replace("const original=JSON.parse(readFileSync('archive.json','utf8'));","import original from '../archive.json';");
   if(src===source)throw Error('Archive import changed');
   return {contents:src,loader:'js'};
  });
 }}]
});
const geo=join(root,'node_modules/ip2region/data');
for(const v of [4,6]){
 const db=await readFile(join(geo,'ip2region_v'+v+'.xdb'));
 await writeFile(join(out,'region'+v+'.bin'),brotliCompressSync(db,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}));
}
await writeFile(join(out,'LICENSE.ip2region.txt'),await readFile(join(geo,'LICENSE.ip2region.md')));
await writeFile(join(out,'index.js'),result.outputFiles[0].contents);
