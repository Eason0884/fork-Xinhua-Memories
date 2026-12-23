// Node 24, JDK 21, Android SDK platform 34 and build tools 35.0.0. No Gradle download.
import {spawnSync} from 'node:child_process';
import {copyFile,cp,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve,basename,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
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
const {site}=JSON.parse(await readFile(join(root,'unicloud/site.json'),'utf8'));
const revision=(await readFile(join(root,'index.html'),'utf8')).match(/app\.js\?v=([a-zA-Z0-9]+)/)[1];
const url=new URL('index.html?v='+revision,site);
if(url.protocol!=='https:'||!url.hostname.endsWith('.cloudstatic.cn'))throw Error('Unexpected live origin');
await writeFile(join(tmp,'AppSite.java'),'package io.github.foamfish01.project99;\nfinal class AppSite { static final String LIVE = '+JSON.stringify(url.href)+'; }\n');
await cp(join(dir,'assets'),join(tmp,'assets'),{recursive:true});
run(process.execPath,['scripts/build-reader.mjs',join(tmp,'assets','reader')],root);
run(tool('aapt2'),['compile','--dir',join(dir,'res'),'-o','resources.zip']);
run(tool('aapt2'),['link','-I',platform,'--manifest',manifest,'-o','base.apk','resources.zip']);
await mkdir(join(tmp,'classes'));
run('javac',['-encoding','UTF-8','-source','8','-target','8','-bootclasspath',join(tools,'core-lambda-stubs.jar')+delimiter+platform,'-d','classes',join(dir,'src','MainActivity.java'),'AppSite.java']);
const files=(await readdir(join(tmp,'classes'),{recursive:true})).filter(f=>f.endsWith('.class')).map(f=>join('classes',f));
run('java',['-cp',join(tools,'lib','d8.jar'),'com.android.tools.r8.D8','--release','--min-api','26','--lib',platform,'--output','.',...files]);
// Adding nested assets with aapt2 -A on Windows can produce backslashes.
run('jar',['--update','--file','base.apk','classes.dex','assets']);
const entries=spawnSync('jar',['tf','base.apk'],{cwd:tmp,encoding:'utf8'}).stdout.split(/\r?\n/);
for(const f of await readdir(join(tmp,'assets','reader'))){
 if(!entries.includes('assets/reader/'+f))throw Error('Invalid Android asset path: '+f);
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
