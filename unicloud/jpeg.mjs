// Node-only JPEG conversion for uniCloud, without a platform-specific native module.
import jpeg from 'jpeg-js';
export default function image(bytes){
 let side=3200,quality=89;
 return {
  rotate(){return this}, // The browser applies orientation before encoding JPEG.
  resize(w,h){side=Math.min(w,h);return this},
  jpeg(opts){quality=opts.quality;return this},
  async toBuffer(){
   const pic=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:11.5,maxMemoryUsageInMB:240,tolerantDecoding:false});
   const scale=Math.min(1,side/Math.max(pic.width,pic.height));
   if(scale===1)return jpeg.encode(pic,quality).data;
   const width=Math.max(1,Math.round(pic.width*scale)),height=Math.max(1,Math.round(pic.height*scale));
   const data=Buffer.alloc(width*height*4);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const from=(Math.floor(y/scale)*pic.width+Math.floor(x/scale))*4;
    const dest=(y*width+x)*4;
    for(let k=0;k<4;k++)data[dest+k]=pic.data[from+k];
   }
   return jpeg.encode({width,height,data},quality).data;
  }
 };
}
