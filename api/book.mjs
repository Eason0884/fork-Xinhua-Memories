import {handle} from '../server/book-service.mjs';
import {storage} from '../server/storage.mjs';
export default handle(storage,process.env.BLOB_READ_WRITE_TOKEN,process.env.VERCEL==='1'?process.env.MEMORY99_STUDIO_KEY:undefined);
