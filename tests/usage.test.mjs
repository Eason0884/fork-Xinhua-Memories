import assert from 'node:assert/strict';
import {resources,cleanReport,parseConsole} from '../studio/quotas.js';
import {parsePlan,usage} from '../server/usage.mjs';

const now=Date.UTC(2026,11,22,3);
const values={webCdn:1.2,webCapacity:3,cdn:8.5,origin:1,capacity:0.25,download:181,upload:37,calls:1234,compute:12.8,outbound:0,dbCapacity:2,reads:12004,writes:17500};
const sample=`资源周期 2026-12-22 至 2027-01-21
前端网页托管
CDN 流量 1.2 GB / 10 GB
网页托管容量 3GB天 / 310GB天
云存储 CDN 流量 8.5 GB / 10 GB
回源流量 1GB / 5GB
云存储容量 0.25 GB天 / 310 GB天
下载次数 181次/200万次
上传次数 37 次 / 100 万次
云函数调用次数 1,234次 / 300万次
资源使用量 12.8 GBs / 20万GBs
出网流量 0GB / 20GB
数据库容量 2 GB天 / 93 GB天
读操作量 12,004 RU/775万 RU
写操作量 1.75万 WU/465 万 WU`;
const report=parseConsole(sample);
assert.deepEqual(report,{start:'2026-12-22',end:'2027-01-21',values});
assert.equal(resources.length,13);
assert.equal(parseConsole('当前流量 80%'),null);
assert.equal(parseConsole('网页托管 CDN 流量 2GB/2GB'),null);
assert.equal(parseConsole('网页托管 CDN 流量 0GB/10GB').values.webCdn,0);
assert.equal(cleanReport({values:{cdn:-1}}),null);
assert.equal(cleanReport({start:'2026-11-31',end:'2026-12-20',values}),null);
assert.equal(cleanReport({values:{...values,password:'x'}}),null);
assert.equal(cleanReport({values:{webCdn:Infinity}}),null);
const plan=parsePlan({action:'report',source:'console',report:{...report,raw:'ignored'},expiry:'2027-01-22'},now);
assert.equal(plan.expiry,'2027-01-22');
assert.equal(plan.report.raw,undefined);
const after=parsePlan({action:'expiry',expiry:'2027-02-22'},now+120,plan);
assert.equal(after.report.time,now);
assert.equal(parsePlan({action:'renewal',expiry:'2027-04-22'},now+200,after).report.time,now);
assert.equal(usage({notes:[],plan:after},now).plan.report.values.webCdn,1.2);
console.log('PASS Standard plan, 13 units, two CDNs, date checks, partial data and renewal isolation');