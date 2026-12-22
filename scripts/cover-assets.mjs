// Run with Node.js 24 after changing the original campus artwork.
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const image=sharp(root+'summer.png');
const {width,height}=await image.metadata();
// Use the same 57% horizontal anchor as object-position in portrait view.
// Keep the full height so tall, high-DPI phones retain the original detail.
const tall=Math.min(width,Math.ceil(height*.765/2)*2);
const left=Math.round((width-tall)*.57);
const avif={quality:54,effort:5};
await image.clone().extract({width:tall,height,top:0,left}).avif(avif).toFile(root+'summer-tall.avif');
await image.clone().avif(avif).toFile(root+'summer-wide.avif');
await image.clone().resize(440).webp({quality:70}).toFile(root+'summer-small.webp');
