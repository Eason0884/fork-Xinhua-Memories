import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';
import {clearExpired} from './activity.mjs';
const path='memory99/v1/book.json';
const privateRead={access:'private',useCache:false};
const privateWrite={access:'private',addRandomSuffix:false,allowOverwrite:false};
const photoKey=id=>'memory99/v1/photos/'+id+'.jpg';

// Compressed GETs can carry a weak W/ ETag that cannot satisfy If-Match.
// Read the body and the strong validator together, never from separate requests.
export async function readVersionedJson(key){
 const file=await get(key,{...privateRead,headers:{'accept-encoding':'identity'}});
 if(!file)return null;
 if(file.statusCode!==200||!file.blob.etag)throw Error('Metadata read failed');
 return {data:await new Response(file.stream).json(),etag:file.blob.etag};
}
export async function commitVersionedJson(key,data,etag){
 // Do not strip W/ or fall back to an unconditional overwrite.
 if(etag?.startsWith('W/'))throw Error('Strong metadata validator unavailable');
 const options={...privateWrite,contentType:'application/json'};
 if(etag){options.allowOverwrite=true;options.ifMatch=etag}
 try{
  await put(key,JSON.stringify(data),options);
  return true;
 }catch(error){
  if(error instanceof BlobPreconditionFailedError||(!etag&&/already exists/i.test(error.message)))return false;
  throw error;
 }
}

export const storage={
 async read(){
  const file=await readVersionedJson(path);
  if(!file)return {notes:[],rates:{}};
  const {data,etag}=file;
  if(!Array.isArray(data.notes)||!data.rates)throw Error('Unknown metadata version');
  return {...data,etag};
 },
 async commit({notes,rates,etag}){
  clearExpired(notes);
  return commitVersionedJson(path,{notes,rates},etag);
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
