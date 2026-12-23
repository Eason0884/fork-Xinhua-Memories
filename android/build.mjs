// Node 24, JDK 21, Android SDK platform 34 and build tools 35.0.0. No Gradle download.
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve,basename,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {createHash} from 'node:crypto';

const dir=fileURLToPath(new URL('./',import.meta.url)),root=resolve(dir,'..');
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT;
const store=process.env.P99_KEYSTORE;
if(!sdk||!store||!process.env.P99_STORE_PASSWORD)throw Error('Set ANDROID_HOME, P99_KEYSTORE and P99_STORE_PASSWORD');
const tools=join(sdk,'build-tools','35.0.0'),platform=join(sdk,'platforms','android-34','android.jar');
const tool=name=>join(tools,name+(process.platform==='win32'?'.exe':''));
const out=resolve(process.argv[2]||join(dir,'build'));
await mkdir(out,{recursive:true});
const tmp=await mkdtemp(join(out,'build-'));
const run=(bin,args,cwd=tmp,signing=false)=>{
 const env={...process.env};
 if(!signing)delete env.P99_STORE_PASSWORD;
 const r=spawnSync(bin,args,{stdio:'inherit',cwd,env});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(basename(bin)+' exited with '+r.status);
};
const manifest=join(dir,'AndroidManifest.xml');
const version=(await readFile(manifest,'utf8')).match(/android:versionName="([0-9.]+)"/)[1];
const apk=join(out,'Project99-'+version+'.apk');
const {site,endpoint}=JSON.parse(await readFile(join(root,'unicloud/site.json'),'utf8'));
const revision=version;
const url=new URL('index.html?v='+revision,site);
if(url.protocol!=='https:'||!url.hostname.endsWith('.cloudstatic.cn'))throw Error('Unexpected live origin');
await writeFile(join(tmp,'AppSite.java'),'package io.github.foamfish01.project99;\nfinal class AppSite { static final String LIVE = '+JSON.stringify(url.href)+', ORIGIN = '+JSON.stringify(url.origin)+', API = '+JSON.stringify(endpoint)+'; }\n');
if(!/^https:\/\/[a-z0-9-]+\.dev-hz\.cloudbasefunction\.cn\/p99-live-[a-f0-9]+$/.test(endpoint))throw Error('Invalid cloud endpoint');
const assets=join(tmp,'assets');
await mkdir(assets);
const names=['archive.json','courtyard.mp3','afterbell.mp3','rain.mp3','OFL.txt'];
for(const name of names)await copyFile(join(root,name),join(assets,name));
const app=await readFile(join(root,'app.js'),'utf8');
const catalog=[...app.split('const prompts = [')[1].split('];')[0].matchAll(/\['([^']+)','([^']+)'\]/g)].map(m=>[m[1],m[2]]);
if(catalog.length!==18)throw Error('Check topic list');
catalog.push(['食堂最好吃的饭','说说你最想念的那一口。']);
await writeFile(join(assets,'topics.json'),JSON.stringify(catalog));
await sharp(join(root,'summer.png')).resize({width:1200,withoutEnlargement:true}).webp({quality:88}).toFile(join(assets,'campus.webp'));
run(tool('aapt2'),['compile','--dir',join(dir,'res'),'-o','resources.zip']);
run(tool('aapt2'),['link','-I',platform,'--manifest',manifest,'-o','base.apk','resources.zip']);
await mkdir(join(tmp,'classes'));
run('javac',['-encoding','UTF-8','-source','8','-target','8','-bootclasspath',join(tools,'core-lambda-stubs.jar')+delimiter+platform,'-d','classes',...(await readdir(join(dir,'src'))).filter(n=>n.endsWith('.java')).map(n=>join(dir,'src',n)),'AppSite.java']);
const files=(await readdir(join(tmp,'classes'),{recursive:true})).filter(f=>f.endsWith('.class')).map(f=>join('classes',f));
run('java',['-cp',join(tools,'lib','d8.jar'),'com.android.tools.r8.D8','--release','--min-api','26','--lib',platform,'--output','.',...files]);
// Adding nested assets with aapt2 -A on Windows can produce backslashes.
run('jar',['--update','--no-compress','--file','base.apk','classes.dex','assets']);
const entries=spawnSync('jar',['tf','base.apk'],{cwd:tmp,encoding:'utf8'}).stdout.split(/\r?\n/);
if(entries.some(n=>/\.(html|js|css)$/.test(n)))throw Error('Unexpected web content');
for(const f of await readdir(assets)){
 if(!entries.includes('assets/'+f))throw Error('Invalid Android asset path: '+f);
}
run(tool('zipalign'),['-f','4','base.apk','aligned.apk']);
const sign=['-jar',join(tools,'lib','apksigner.jar')];
run('java',[...sign,'sign','--ks',resolve(store),'--ks-key-alias','project99','--ks-pass','env:P99_STORE_PASSWORD','--key-pass','env:P99_STORE_PASSWORD','--out','signed.apk','aligned.apk'],tmp,true);
run('java',[...sign,'verify','--verbose','--print-certs','signed.apk']);
run(tool('zipalign'),['-c','4','signed.apk']);
await copyFile(join(tmp,'signed.apk'),apk);
const digest=createHash('sha256').update(await readFile(apk)).digest('hex');
await writeFile(apk+'.sha256',digest+'  '+basename(apk)+'\n');
console.log(apk,digest);
