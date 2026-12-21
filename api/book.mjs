import {handle} from '../server/book-service.mjs';
import {storage} from '../server/storage.mjs';
import {activeCloud} from '../server/unicloud.mjs';
const cloud=activeCloud();
export default handle(cloud?.db??storage,cloud?.rateKey??process.env.BLOB_READ_WRITE_TOKEN,process.env.VERCEL==='1'?process.env.MEMORY99_STUDIO_KEY:undefined);
