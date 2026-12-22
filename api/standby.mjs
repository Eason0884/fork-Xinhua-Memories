// A second server entry point uses the runtime's standard fetch implementation.
// It shares the same database, authorization and validation as the primary handlers.
import {activeCloud} from '../server/unicloud.mjs';
import {makeStudio} from '../server/studio-service.mjs';
import {handle} from '../server/book-service.mjs';

async function standard(url,{retryRead,...options}){
 return fetch(url,{...options,redirect:'error',signal:AbortSignal.any([options.signal,AbortSignal.timeout(retryRead?5500:12000)])});
}
const cloud=activeCloud(standard);
const studio=cloud&&makeStudio({...cloud,verifier:(process.env.P99_STUDIO_VERIFIER||'').trim()});
const book=cloud&&handle(cloud.db,cloud.rateKey,process.env.MEMORY99_STUDIO_KEY);
export default function standby(req,res){
 const params=new URL(req.url,'https://xinhua-rev.cn').searchParams;
 res.setHeader('Cache-Control','private, no-store');
 if(!cloud){res.statusCode=503;return res.end('{}')}
 if(params.has('path')&&!params.has('op'))return book(req,res);
 // Password verification stays on the original endpoint with its rate limiter.
 if(!params.has('path')&&['health','list','usage','photo','activityPhoto','activity','address','logout','save','plan'].includes(params.get('op')))return studio(req,res);
 res.statusCode=404;
 res.end('{}');
}
