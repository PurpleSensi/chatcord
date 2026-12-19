import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
const base='http://127.0.0.1:3216',data=mkdtempSync(join(tmpdir(),'chatcord-'));
const server=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:'3216',BASE_URL:base,DATA_DIR:data},stdio:['ignore','pipe','inherit']});
const cookies={},all=[];
async function api(user,method,path,body,status=200){
 const r=await fetch(base+'/api'+path,{method,headers:{'content-type':'application/json',cookie:cookies[user]||''},body:body&&JSON.stringify(body)});
 const cookie=r.headers.get('set-cookie');
 if(cookie)cookies[user]=cookie.split(';')[0];
 const out=await r.json();
 assert.equal(r.status,status,JSON.stringify(out).slice(0,150));return out
}
async function socket(user){
 const w=new WebSocket(base.replace('http:','ws:')+'/ws',{headers:{cookie:cookies[user]}});
 all.push(w);w.events=[];
 w.on('message',msg=>w.events.push(JSON.parse(msg)));
 w.post=o=>w.send(JSON.stringify(o));
 w.take=async (t,filter=()=>true)=>{
  for(let i=0;i<150;i++){
   const n=w.events.findIndex(e=>e.t===t&&filter(e));if(n>=0)return w.events.splice(n,1)[0];await wait(20);
  }
  throw Error('Evento ausente '+t)
 };
 w.id=(await w.take('hello')).id;
 return w
}
try{
 await once(server.stdout,'data');
 for(const user of ['alice','bruno','carla'])await api(user,'POST','/register',{username:user,email:user+'@example.test',password:'test-only'});
 const server1=await api('alice','POST','/servers',{name:'Teste'});
 const voice=server1.channels.find(c=>c.type==='voice').id;
 const {code}=await api('alice','POST','/servers/1/invite');
 await api('bruno','POST','/join/'+code,{});
 const a=await socket('alice'),b=await socket('bruno'),s=await socket('alice'),fake=await socket('bruno');
 const join={t:'vjoin',cid:voice};
 a.post(join);await a.take('peers');b.post(join);await b.take('peers');
 const screen={...join,screenOnly:true,parent:a.id};
 fake.post(screen);await fake.take('vend');
 s.post(screen);
 const {peers}=await s.take('peers');
 assert.deepEqual(peers.map(x=>x.id),[b.id]);
 assert.equal((await b.take('vpeer',e=>e.id===s.id)).screenOnly,true);
 assert.equal(a.events.some(e=>e.t==='vpeer'&&e.id===s.id),false);
 a.post({t:'vflags',muted:true,cam:true});
 await b.take('vstate',e=>e.occ[voice]?.length===2&&e.occ[voice].some(o=>o.screen&&o.cam&&o.muted));
 s.post({t:'sig',to:a.id,data:{bad:1}});
 s.post({t:'sig',to:b.id,data:{d:{type:'offer',sdp:'test'}}});
 assert.equal((await b.take('sig')).screenOnly,true);
 assert(!a.events.some(e=>e.t==='sig'));
 console.log('OK tela com sessão válida, sem eco e sem contar a pessoa duas vezes');
 const m=await api('bruno','POST','/channels/'+voice+'/messages',{text:'A pauta'});
 const pin='/messages/'+m.id+'/pin';
 await api('bruno','PATCH',pin,{pinned:true},403);
 await api('alice','PATCH',pin,{pinned:true});
 await b.take('pin',x=>x.pinned===1);
 assert.equal((await api('bruno','GET','/channels/'+voice+'/pins'))[0].text,'A pauta');
 await api('carla','GET','/channels/'+voice+'/pins',undefined,403);
 await api('alice','PATCH',pin,{pinned:false});
 assert.deepEqual(await api('alice','GET','/channels/'+voice+'/pins'),[]);
 console.log('OK chat na voz, fixar/desafixar e permissões');
 a.post({t:'vleave'});await s.take('vend');await b.take('vleave',e=>e.id===s.id);
 const s2=await socket('alice');s2.post(screen);await s2.take('vend');
 a.post(join);await a.take('peers');s2.post(screen);await s2.take('peers');
 await api('alice','POST','/servers/1/members/2/kick',{});
 await b.take('vend');await s2.take('vleave',e=>e.id===b.id);
 assert.equal((await api('alice','GET','/servers/1/voice'))[voice].length,1);
 console.log('OK sair, compartilhar de novo e expulsão durante a chamada');
}finally{
 for(const w of all)w.terminate();
 server.kill();await once(server,'exit');rmSync(data,{recursive:true,force:true});
}
