// Alipay Cloud Standard. Individual resources reset on the space's resource cycle.
// https://doc.dcloud.net.cn/uniCloud/price.html#支付宝云
export const resources=[
 ['webCdn','网页托管','CDN 流量',10,'GB'],
 ['webCapacity','网页托管','托管容量',310,'GB·天'],
 ['cdn','云存储','CDN 流量',10,'GB'],
 ['origin','云存储','CDN 回源流量',5,'GB'],
 ['capacity','云存储','存储容量',310,'GB·天'],
 ['download','云存储','下载次数',2000000,'次'],
 ['upload','云存储','上传次数',1000000,'次'],
 ['calls','云函数','调用次数',3000000,'次'],
 ['compute','云函数','资源使用量',200000,'GBs'],
 ['outbound','云函数','出网流量',20,'GB'],
 ['dbCapacity','云数据库','数据库容量',93,'GB·天'],
 ['reads','云数据库','读操作量',7750000,'RU'],
 ['writes','云数据库','写操作量',4650000,'WU']
];

export function validDate(s){
 return typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}
export function cleanReport(value){
 if(!value||!value.values||typeof value.values!=='object'||Array.isArray(value.values))return null;
 const {start='',end=''}=value;
 if((start!==''||end!=='')&&(!validDate(start)||!validDate(end)||end<start||Date.parse(end)-Date.parse(start)>32*86400000))return null;
 const values={};
 for(const [key,n] of Object.entries(value.values)){
  if(!resources.some(([id])=>id===key)||!Number.isFinite(n)||n<0||n>1e13)return null;
  values[key]=n;
 }
 if(!Object.keys(values).length)return null;
 return {start,end,values};
}

// Parse visible "used / quota" pairs only. Never accept percentages, dashboard
// chart ticks, or a quota for the other CDN as evidence of consumption.
function amount(number,label,unit){
 const value=Number(number);
 const name=label.toUpperCase().replace(/[·*]/g,'').replace('日','天');
 if(!name)return value;
 if(unit==='GB'||unit==='GB·天'){
  if(unit==='GB'&&name.endsWith('天'))return NaN;
  const power=['B','KB','MB','GB','TB'].indexOf(name.replace(/天$/,''));
  return power<0?NaN:value*1024**(power-3);
 }
 const multiple=name.startsWith('万')?10000:1;
 const suffix=name.replace(/^万/,'');
 if(suffix&&suffix!==unit.toUpperCase())return NaN;
 return value*multiple;
}
function field(label){
 if(/回源/.test(label))return 'origin';
 if(/出网|外网出/.test(label))return 'outbound';
 if(/云函数.*资源|资源使用量|资源用量|计算量/.test(label))return 'compute';
 if(/调用次数|调用量/.test(label))return 'calls';
 if(/读操作|读取用量/.test(label))return 'reads';
 if(/写操作|写入用量/.test(label))return 'writes';
 if(/上传/.test(label))return 'upload';
 if(/下载/.test(label))return 'download';
 if(/容量|存储空间/.test(label)){
  if(/数据库/.test(label))return 'dbCapacity';
  if(/托管|静态网站/.test(label))return 'webCapacity';
  if(/存储/.test(label))return 'capacity';
 }
 if(/流量|CDN/i.test(label))return /托管|网站|静态网页/.test(label)?'webCdn':'cdn';
}
export function parseConsole(raw){
 if(!raw||raw.length>32000)return null;
 const text=raw.normalize('NFKC').replace(/(?<=\d),(?=\d{3}\b)/g,'').replace(/\s+/g,'').replace(/[／]/g,'/');
 const d=text.match(/(?:资源|计费|用量)周期.{0,8}?(20\d\d-\d\d-\d\d).{1,16}?(20\d\d-\d\d-\d\d)/);
 const pattern=/(\d+(?:\.\d+)?)(万?(?:GB[·*]?[天日]|GBs|[TGMK]?B|次|RU|WU)|万)?\/(\d+(?:\.\d+)?)(万?(?:GB[·*]?[天日]|GBs|[TGMK]?B|次|RU|WU)|万)?/gi;
 const pairs=[...text.matchAll(pattern)].filter(m=>m[2]||m[4]);
 const values={},ambiguous=new Set();
 let group='';
 for(const [i,m] of pairs.entries()){
  const prev=pairs[i-1],before=text.slice(prev?prev.index+prev[0].length:0,m.index).slice(-42);
  const after=text.slice(m.index+m[0].length,pairs[i+1]?.index).slice(0,25);
  const heading=before.match(/网页托管|网站托管|云存储|云函数|云数据库/g)?.at(-1);
  if(heading)group=heading;
  let key=field(before);
  if(!key&&/容量/.test(before))key=field(group+before);
  if(key==='cdn'&&/托管/.test(group)&&!/云存储/.test(before))key='webCdn';
  const matches=resources.filter(([,group,title,max,unit])=>amount(m[3],m[4]||m[2],unit)===max);
  const pick=matches.find(([k])=>k===key)||matches.find(([k])=>k===field(after));
  if(!pick||/[<>约]/.test(before.at(-1)||''))continue;
  const [id,,,,unit]=pick;
  const n=amount(m[1],m[2]||m[4],unit);
  if(!Number.isFinite(n))continue;
  if(id in values&&values[id]!==n)ambiguous.add(id);
  values[id]=Number(n.toPrecision(10));
 }
 for(const id of ambiguous)delete values[id];
 return cleanReport({start:d?.[1],end:d?.[2],values});
}
