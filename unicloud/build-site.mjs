import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import sharp from 'sharp';
import {transform} from 'esbuild';
const [dest,endpoint]=process.argv.slice(2);
if(!dest||!/^https:\/\/[a-z0-9-]+\.dev-hz\.cloudbasefunction\.cn\/p99-live-[a-f0-9]+$/.test(endpoint))throw Error('Invalid output or endpoint');
const client='network-'+endpoint.split('-').at(-1)+'.js';
const out=resolve(dest);
await mkdir(out);
const read=name=>readFile(name,'utf8');
async function write(file,data){
 // Keep classic-script globals shared by app, settings and the visual editor.
 if(/\.(js|css)$/.test(file)){
  const loader=file.endsWith('.css')?'css':'js';
  data=(await transform(data,{loader,minify:true,target:['es2020','safari14'],charset:'utf8',legalComments:'inline'})).code;
 }
 await writeFile(join(out,file),data,{flag:'wx'});
}
function replace(src,a,b){
 if(!src.includes(a))throw Error('Missing build marker '+a);
 return src.replaceAll(a,()=>b);
}
const policy='<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; connect-src '+new URL(endpoint).origin+'; img-src \'self\' data: blob: https://avatars.githubusercontent.com https://*.music.126.net; media-src \'self\' blob: https://music.163.com https://*.music.163.com https://*.music.126.net; style-src \'self\' \'unsafe-inline\'; object-src \'none\'; base-uri \'none\'; form-action https://github.com">';
for(const file of ['index.html','book.css','studio/studio.html','studio/studio.css']){
 let text=(await read(file)).replace('network.js',client).replaceAll('summer.png','summer.webp').replace('<head>','<head>'+policy+'<link rel="preconnect" crossorigin href="'+new URL(endpoint).origin+'">');
 if(file==='index.html')text=replace(text,'data-edition="archive"','data-edition="live"');
 if(file.startsWith('studio/')){
  text=text.replaceAll('url(/','url(./').replaceAll("url('/","url('./").replaceAll('href="/#','href="./index.html#').replaceAll('href="/"','href="./index.html"').replaceAll('href="/','href="./').replaceAll('src="/','src="./');
 }
 await write(file.split('/').pop(),text);
}
let app=await read('app.js');
app=replace(app,'src="${previewPath(', 'data-cloud-photo="${previewPath(');
app=replace(app,'src="${photoSource(', 'data-cloud-photo="${photoSource(');
app=replace(app,'image.src=photoSource(photo.id);','window.projectNetwork.photo(image,photoSource(photo.id));');
app=replace(app,"if(wall)location.href='https://xinhua-rev.cn/#wall';","if(wall)location.hash='wall';");
await write('app.js',app);
let studio=await read('studio/studio.js');
studio=replace(studio,"history.replaceState(null,'','/studio')","history.replaceState(null,'',location.pathname)");
studio=replace(studio,"$('photo').removeAttribute('src')","window.projectNetwork.photo($('photo'),null)");
studio=replace(studio,"$('full').removeAttribute('src')","window.projectNetwork.photo($('full'),null)");
studio=replace(studio,"$('photo').src=photoUrl(item.id);","window.projectNetwork.photo($('photo'),photoUrl(item.id));");
studio=replace(studio,"img.src=photoUrl(p.id)+'&thumb=1';","window.projectNetwork.photo(img,photoUrl(p.id)+'&thumb=1');");
studio=replace(studio,"$('full').src=photoUrl(active.id);","window.projectNetwork.photo($('full'),photoUrl(active.id));");
studio=replace(studio,"$('full').src=url;","window.projectNetwork.photo($('full'),url);");
studio=replace(studio,"img.src=img.dataset.src;","window.projectNetwork.photo(img,img.dataset.src);");
studio=replace(studio,"if(active&&$('photo').hasAttribute('src'))","if(active)");
studio=replace(studio,"$('download').href=photoUrl(item.id)+'&download=1';","$('download').href='#download';");
await write('studio.js',studio);
await write('quotas.js',await read('studio/quotas.js'));
await write('wall-admin.js',await read('studio/wall-admin.js'));
await write('music-admin.js',await read('studio/music-admin.js'));
for(const asset of ['music.js','music.css'])await write(asset,await read(asset));
await write('site-editor.js',await read('studio/site-editor.js'));
await write('site-design.js',await read('site-design.js'));
const network=replace(await read('unicloud/browser.js'),'__CLOUD_ENDPOINT__',JSON.stringify(endpoint));
await write(client,network);
await write('network.js',network); // Earlier HTML may still be cached.
await write('summer.webp',await sharp('summer.png').webp({quality:76}).toBuffer());
await write('settings.js',replace(await read('settings.js'),"const url='https://xinhua-rev.cn/'+hash;","const url=new URL('./index.html'+hash,location.href).href;"));
await mkdir(join(out,'studio'));
await write('studio/index.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../studio.html"><title>投稿管理 · Project99</title><a href="../studio.html">打开管理页</a></html>');
for(const file of ['plane.svg','OFL.txt','serif.woff2','summer-tall.avif','summer-wide.avif','summer-small.webp','cover.woff2','courtyard.mp3','rain.mp3','afterbell.mp3'])await copyFile(file,join(out,file));
