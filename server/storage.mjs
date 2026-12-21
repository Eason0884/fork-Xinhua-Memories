import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';
const path='memory99/v1/book.json';
const privateRead={access:'private',useCache:false};
const privateWrite={access:'private',addRandomSuffix:false,allowOverwrite:false};
const photoKey=id=>'memory99/v1/photos/'+id+'.jpg';

export const storage={
 async read(){
  const file=await get(path,privateRead);
  if(!file)return {notes:[],rates:{}};
  if(file.statusCode!==200||!file.blob.etag)throw Error('Metadata read failed');
  const data=await new Response(file.stream).json();
  if(!Array.isArray(data.notes)||!data.rates)throw Error('Unknown metadata version');
  return {...data,etag:file.blob.etag};
 },
 async commit({notes,rates,etag}){
  const options={...privateWrite,contentType:'application/json'};
  if(etag){options.allowOverwrite=true;options.ifMatch=etag}
  try{
   await put(path,JSON.stringify({notes,rates}),options);
   return true;
  }catch(error){
   if(error instanceof BlobPreconditionFailedError||(!etag&&/already exists/i.test(error.message)))return false;
   throw error;
  }
 },
 async photo(id){
  const file=await get(photoKey(id),privateRead);
  if(file?.statusCode!==200)return null;
  return Buffer.from(await new Response(file.stream).arrayBuffer());
 },
 async upload(id,bytes){
  await put(photoKey(id),bytes,{...privateWrite,contentType:'image/jpeg'});
 },
 async discard(ids){
  if(ids.length)await del(ids.map(photoKey));
 }
};
