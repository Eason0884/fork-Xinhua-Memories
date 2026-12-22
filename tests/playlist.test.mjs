import assert from 'node:assert/strict';
import {parseSong,lookupSong,updatePlaylist} from '../server/playlist.mjs';
for(const link of ['1337','https://music.163.com/#/song?id=1337','分享单曲 https://y.music.163.com/m/song?id=1337&userid=111 (来自网易云音乐)','https://music.163.com/song/media/outer/url?id=1337.mp3']){
 assert.equal(parseSong(link)?.id,'1337');
}
for(const input of ['https://music.163.com/playlist?id=123','https://music.163.com.x.invalid/song?id=1','https://music.163.com@x.invalid/song?id=1','https://x.invalid?id=4','0','001','http://localhost/123','data:text/html,hi']){
 assert.equal(parseSong(input),null);
}
const calls=[];
const info=await lookupSong('分享 https://163cn.tv/abc987',async(url,opts)=>{
 calls.push(url);
 if(calls.length===1){assert.equal(opts.redirect,'manual');return Response.redirect('https://y.music.163.com/m/song?id=1337')}
 assert.equal(opts.redirect,'error');
 return new Response('<meta property="og:audio" content="https://music.163.com/song?id=1337"><meta property="og:title" content="A &amp; B"><meta property="og:music:artist" content="校园"><meta property="og:image" content="http://p1.music.126.net/abcd/1122.jpg">');
});
assert.deepEqual(calls,['https://163cn.tv/abc987','https://music.163.com/song?id=1337']);
assert.deepEqual(info,{id:'1337',title:'A & B',artist:'校园',cover:'https://p1.music.126.net/abcd/1122.jpg?param=384y384'});
assert.equal(await lookupSong('https://163cn.tv/abc987',()=>Response.redirect('https://x.invalid/song?id=1')),null);
const check=(v,_code,m)=>assert(v,m);
const song={action:'add',...info,duration:170};
const tracks=updatePlaylist([],song,check);
for(const props of [{duration:0},{duration:null},{title:' '},{id:'abc'},{artist:1},{title:'x'.repeat(91)}])assert.throws(()=>updatePlaylist([],{...song,...props},check));
assert.throws(()=>updatePlaylist(tracks,song,check));
assert.equal(updatePlaylist([],{...song,cover:'https://x.invalid/photo.png'},check)[0].cover,'');
const more=updatePlaylist(tracks,{...song,id:'45'},check);
assert.deepEqual(updatePlaylist(more,{id:'45',action:'move',to:0},check).map(t=>t.id),['45','1337']);
assert.deepEqual(updatePlaylist(more,{id:'45',action:'remove'},check),tracks);
assert.equal(updatePlaylist(tracks,{...song,action:'rename',title:'雨点'},check)[0].title,'雨点');
assert.equal(tracks[0].title,'A & B');
console.log('PASS NetEase link parsing, metadata, allowlist, song validation and playlist operations');
