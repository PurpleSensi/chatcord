import {installEvolution} from './evolution-server.js';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {makeTurnConfig} from './turn-config.js';
import {mailProviderReady,sendMail} from './mail-provider.js';import {PostgresSync} from './postgres.js';import {DatabaseSync} from 'node:sqlite';import {WebSocketServer} from 'ws';import zlib from 'node:zlib';
const PORT=process.env.PORT||3000,ROOT=process.cwd(),BASE=process.env.BASE_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:'+PORT;
const DATA=path.resolve(process.env.DATA_DIR||ROOT),UP=path.join(DATA,'uploads');
// Configurable safety limit. Unlimited payloads cannot be safely hosted by Node/Neon.
// Use object storage for larger files and set MAX_UPLOAD_MB based on hosting quotas.
const MAX_UPLOAD_MB=Math.min(100,Math.max(1,Number(process.env.MAX_UPLOAD_MB)||25));
const MAX_UPLOAD_BYTES=Math.floor(MAX_UPLOAD_MB*1024*1024);
fs.mkdirSync(UP,{recursive:true});
if(process.env.NODE_ENV==='production'&&!process.env.DATABASE_URL)throw new Error('DATABASE_URL necessária em produção para manter contas e mensagens');
const db=process.env.DATABASE_URL?new PostgresSync():new DatabaseSync(path.join(DATA,'data.db'));
db.exec(`PRAGMA journal_mode=WAL;
create table if not exists users(id integer primary key,email text unique,username text unique,display text,hash text,bio text default '',status text default '',presence text default 'online',avatar text default '',banner text default '',color text default '#8b5cff',admin int default 0,suspended int default 0,verified int default 0,hide_online int default 0,created int);
create table if not exists sessions(token text primary key,uid int,exp int);
create table if not exists tokens(token text primary key,uid int,kind text,exp int);
create table if not exists password_resets(uid int primary key,digest text,exp bigint,attempts int);
create table if not exists servers(id integer primary key,name text,icon text default '',banner text default '',descr text default '',owner int,created int);
create table if not exists members(sid int,uid int,role text default 'member',primary key(sid,uid));
create table if not exists bans(sid int,uid int,primary key(sid,uid));
create table if not exists channels(id integer primary key,sid int,name text,type text,cat text default 'Geral');
create table if not exists messages(id integer primary key,cid int,uid int,text text,att text default '',created int);
create table if not exists invites(code text primary key,sid int);
create table if not exists reports(id integer primary key,uid int,target text,reason text,created int);
create table if not exists friendships(a int,b int,requested_by int,state text,created bigint,primary key(a,b));
create table if not exists user_blocks(uid int,target int,primary key(uid,target));
create table if not exists direct_messages(id text primary key,sender int,recipient int,text text,created bigint);
create table if not exists message_reactions(mid int,uid int,emoji text,primary key(mid,uid,emoji));
create index if not exists dm_sender_recipient on direct_messages(sender,recipient,created);
create table if not exists admin_audit(id integer primary key,actor int,action text,target text,created bigint);
create table if not exists upload_meta(id text primary key,filename text,mime text,bytes int,created bigint);
create table if not exists upload_parts(id text,seq int,data text,primary key(id,seq));`);
for(const x of ["alter table reports add column evidence text default ''","alter table users add column premium_until bigint default 0","alter table reports add column state text default 'open'","alter table reports add column resolved_by int default 0","alter table reports add column resolved_at bigint default 0","alter table messages add column pinned int default 0","alter table users add column theme text default '{}'","alter table messages add column reply int default 0","alter table messages add column edited int default 0","alter table messages add column fname text default ''"])try{db.exec(x)}catch{}
const RL=new Map(),IP=r=>process.env.TRUST_PROXY?String(r.headers['x-forwarded-for']||'').split(',')[0].trim():r.socket.remoteAddress;
function rate(k,b,max,ms){const id=b+k,a=(RL.get(id)||[]).filter(t=>t>Date.now()-ms);if(a.length>=max)throw {c:429,m:'Muitas requisições. Aguarde um instante.'};a.push(Date.now());RL.set(id,a)}
const ok=(k,b,m,ms)=>{try{rate(k,b,m,ms);return true}catch{return false}};
setInterval(()=>{for(const [k,a] of RL)if(!a.some(t=>t>Date.now()-36e5))RL.delete(k)},6e5).unref();
const HX=/^#[0-9a-f]{6}$/i,cl=(v,a,b,d)=>Math.min(b,Math.max(a,Number.isFinite(+v)?+v:d));
function cleanTheme(t){t=t&&typeof t==='object'?t:{};const o={};for(const k of ['ac','ac2','btn','hi','menu','sel'])if(HX.test(t[k])||(k==='menu'||k==='sel')&&t[k]==='')o[k]=t[k];
 o.mode=['light','dark'].includes(t.mode)?t.mode:'dark';o.fx=cl(t.fx,0,100,0);o.rgb=t.rgb?1:0;o.speed=cl(t.speed,1,30,6);o.glow=cl(t.glow,0,100,50);
 o.cols=(Array.isArray(t.cols)?t.cols:[]).filter(c=>HX.test(c)).slice(0,6);o.rgbOn=(Array.isArray(t.rgbOn)?t.rgbOn:[]).filter(k=>['btn','rail','tiles','logo'].includes(k));
 o.combos=(Array.isArray(t.combos)?t.combos:[]).slice(0,8).map(c=>{const r={n:String(c&&c.n||'Combinação').slice(0,20)};for(const k of ['ac','ac2','btn','hi','menu','sel'])if(HX.test(c&&c[k]))r[k]=c[k];return r});return o}
const q=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a),now=()=>Date.now();
const ERR=(m,c=400)=>{throw {c,m}},need=u=>u||ERR('Faça login',401);
const hashPw=(p,s=crypto.randomBytes(16).toString('hex'))=>s+':'+crypto.scryptSync(p,s,64).toString('hex');
const check=(p,h)=>{const [s,x]=h.split(':');return crypto.timingSafeEqual(Buffer.from(x,'hex'),crypto.scryptSync(p,s,64))};
const img=s=>/^\/uploads\/[\w.-]+$/.test(s||'')?s:'';
const premium=u=>Number(u?.premium_until||0)>now();
const pub=u=>u&&{premium:premium(u),id:u.id,username:u.username,display:u.display,bio:u.bio,status:u.status,presence:u.hide_online?'offline':u.presence,avatar:u.avatar,banner:u.banner,color:u.color};
const meOf=u=>({...pub(u),presence:u.presence,email:u.email,admin:u.admin,verified:u.verified,hide_online:u.hide_online,premium_until:Number(u.premium_until||0),theme:JSON.parse(u.theme||'{}')});
const cookies=r=>Object.fromEntries((r.headers.cookie||'').split(';').filter(Boolean).map(c=>c.trim().split('=')));
const auth=r=>{const t=cookies(r).s,s=t&&one('select uid from sessions where token=? and exp>?',t,now());return s&&one('select * from users where id=? and suspended=0',s.uid)||null};
const tok=(kind,uid,ttl)=>{const t=crypto.randomBytes(24).toString('hex');run('insert into tokens values(?,?,?,?)',t,uid,kind,now()+ttl);return t};
const session=(res,uid,rem,req)=>{const t=crypto.randomBytes(32).toString('hex');run('insert into sessions values(?,?,?)',t,uid,now()+(rem?30:1)*864e5);
 run('delete from evo_session_info where uid=? and id not in (select id from evo_session_info where uid=? order by created desc limit 100)',uid,uid);const ua=String(req?.headers['user-agent']||'');const device=/Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iOS':/Electron/i.test(ua)?'Chatcord PC':/Windows/i.test(ua)?'Windows':/Macintosh/i.test(ua)?'Mac':'Navegador';run('insert into evo_session_info values(?,?,?,?)',crypto.createHash('sha256').update(t).digest('hex'),uid,device,now());
 res.setHeader('set-cookie',`s=${t}; HttpOnly; SameSite=Lax; Path=/${rem?'; Max-Age=2592000':''}${process.env.HTTPS==='1'?'; Secure':''}`)};
const PERM={owner:['edit','channels','kick','ban','role','invite','delete_msg','delete'],admin:['edit','channels','kick','ban','role','invite','delete_msg'],mod:['kick','delete_msg','invite'],member:['invite']};
const RANK={owner:3,admin:2,mod:1,member:0};
const roleOf=(uid,sid)=>one('select role from members where uid=? and sid=?',uid,sid)?.role;
const can=(uid,sid,a)=>PERM[roleOf(uid,sid)]?.includes(a)||ERR('Sem permissão',403);
const srv=id=>({...one('select * from servers where id=?',id),channels:q('select id,name,type,cat from channels where sid=? order by id',id)});
const chan=id=>one('select * from channels where id=?',id)||ERR('Canal não encontrado',404);
const R=[],route=(m,p,f)=>R.push([m,new RegExp('^'+p.replace(/:(\w+)/g,'(?<$1>[^/]+)')+'$'),f]);
const J=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
// Bound in-flight payloads. Release the slot for all errors and disconnects.
let uploadsInFlight=0, bodiesInFlight=0;
async function body(r,isUpload){
 const limit=isUpload?MAX_UPLOAD_BYTES:1024*1024;
 if(Number(r.headers['content-length'])>limit){r.resume();ERR('Arquivo ou requisição muito grande',413)}
 const chunks=[];let n=0;
 for await(const chunk of r){n+=chunk.length;if(n>limit)ERR('Arquivo ou requisição muito grande',413);chunks.push(chunk)}
 return Buffer.concat(chunks,n);
}
route('GET','/api/upload-config',()=>({maxBytes:MAX_UPLOAD_BYTES,maxMB:MAX_UPLOAD_MB,storage:process.env.DATABASE_URL?'postgres':'local',note:'Anexos sem limite exigem armazenamento de objetos e cotas de provedor.'}));
route('GET','/api/build',()=>({version:'24.2',androidScreenShareProtocol:3,uploadMaxBytes:MAX_UPLOAD_BYTES}));
const tries=new Map();
const testMail=()=>process.env.NODE_ENV==='test'&&!!process.env.MAIL_TEST_SINK;
const emailReady=()=>testMail()||mailProviderReady();
async function mail(to,subject,text){
 if(testMail()){fs.appendFileSync(process.env.MAIL_TEST_SINK,JSON.stringify({to,subject,text})+'\n',{mode:0o600});return true}
 return sendMail(to,subject,text);
}
const recoveryReady=()=>emailReady()&&String(process.env.RESET_CODE_SECRET||'').length>=32;
const codeHash=(uid,code)=>crypto.createHmac('sha256',process.env.RESET_CODE_SECRET).update(String(uid)+':'+code).digest('hex');
// ---- auth
route('POST','/api/register',({b,res,req})=>{const email=String(b.email||'').trim(),username=String(b.username||'').trim(),password=String(b.password||'');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))ERR('E-mail inválido');
 if(!/^[a-z0-9_.]{2,32}$/i.test(username))ERR('Usuário: 2 a 32 letras, números, pontos ou sublinhados.');
 if(password.length<8||password.length>256)ERR('A senha precisa ter entre 8 e 256 caracteres.');
 if(one('select 1 from users where email=? or username=?',email.toLowerCase(),username.toLowerCase()))ERR('E-mail ou usuário já cadastrado');
 const first=!process.env.DATABASE_URL&&!one('select 1 from users');
 const id=run('insert into users(email,username,display,hash,admin,created) values(?,?,?,?,?,?)',email.toLowerCase(),username.toLowerCase(),String(b.display||username).trim().slice(0,32)||username,hashPw(password),first?1:0,now()).lastInsertRowid;
 if(emailReady())void mail(email,'Confirme seu e-mail',`${BASE}/api/verify?token=${tok('verify',id,2592e5)}`);session(res,id,false,req);return{ok:true}});
route('GET','/api/verify',({url,res})=>{const t=one("select * from tokens where token=? and kind='verify' and exp>?",url.searchParams.get('token'),now());
 if(t){run('update users set verified=1 where id=?',t.uid);run('delete from tokens where token=?',t.token)}res.writeHead(302,{location:'/?verified='+(t?1:0)});res.end()});
route('POST','/api/login',({b,res,req})=>{const ip=IP(req),rec=(tries.get(ip)||[]).filter(x=>x>now()-6e5);
 if(rec.length>=10)ERR('Muitas tentativas. Aguarde alguns minutos.',429);
 const u=one('select * from users where email=?',String(b.email||'').toLowerCase());
 if(!u||!check(String(b.password||''),u.hash)){rec.push(now());tries.set(ip,rec);ERR('E-mail ou senha incorretos',401)}
 if(u.suspended)ERR('Conta suspensa',403);session(res,u.id,!!b.remember,req);return{ok:true}});
route('POST','/api/logout',({req,res})=>{const token=cookies(req).s||'';run('delete from sessions where token=?',token);run('delete from evo_session_info where id=?',crypto.createHash('sha256').update(token).digest('hex'));for(const w of socks.values())if(w.sessionToken===token)w.close(4001,'Sessão encerrada');res.setHeader('set-cookie','s=; Max-Age=0; Path=/');return{ok:true}});
route('POST','/api/forgot',async({b,req})=>{
 if(!recoveryReady())ERR('A recuperação por e-mail ainda não foi configurada pelo administrador.',503);
 const email=String(b.email||'').trim().toLowerCase().slice(0,254);
 rate(IP(req),'recovery-request-ip',80,15*60e3);rate(email,'recovery-request-account',3,15*60e3);
 const u=one('select * from users where email=?',email);
 if(u){
  const code=String(crypto.randomInt(0,100000000)).padStart(8,'0'),digest=codeHash(u.id,code);
  run('delete from password_resets where uid=?',u.id);
  run('insert into password_resets(uid,digest,exp,attempts) values(?,?,?,?)',u.id,digest,now()+10*60e3,0);
  const sent=await mail(u.email,'Código para recuperar sua senha Chatcord',`Seu código é ${code}. Ele expira em 10 minutos. Se você não solicitou, ignore este e-mail.`);
  if(!sent)run('delete from password_resets where uid=? and digest=?',u.id,digest);
 }
 return {ok:true};
});
route('POST','/api/reset',({b,req})=>{
 if(!recoveryReady())ERR('A recuperação por e-mail ainda não foi configurada pelo administrador.',503);
 const email=String(b.email||'').trim().toLowerCase().slice(0,254),code=String(b.code||'').trim(),password=String(b.password||'');
 rate(IP(req),'recovery-attempt-ip',100,15*60e3);rate(email,'recovery-attempt-account',8,15*60e3);
 if(password.length<8||password.length>256)ERR('A senha precisa ter entre 8 e 256 caracteres.');
 const u=one('select * from users where email=?',email);
 if(!u||!/^\d{8}$/.test(code))ERR('Código inválido ou expirado.');
 const n=run('update password_resets set attempts=attempts+1 where uid=? and exp>? and attempts<5',u.id,now());
 if(!n.changes)ERR('Código inválido ou expirado.');
 const row=one('select digest from password_resets where uid=?',u.id),digest=codeHash(u.id,code);
 if(!row||!crypto.timingSafeEqual(Buffer.from(row.digest,'hex'),Buffer.from(digest,'hex')))ERR('Código inválido ou expirado.');
 const used=run('delete from password_resets where uid=? and digest=? and exp>?',u.id,digest,now());
 if(!used.changes)ERR('Código inválido ou expirado.');
 run('update users set hash=? where id=?',hashPw(password),u.id);
 run('delete from sessions where uid=?',u.id);run('delete from evo_session_info where uid=?',u.id);for(const w of socks.values())if(w.u.id===u.id)w.close(4001,'Sessão encerrada');
 for(const w of socks.values())if(w.u?.id===u.id)w.close(4001,'Sessão encerrada');
 return{ok:true};
});
// ---- perfil
route('GET','/api/me',({u})=>meOf(need(u)));
function isAnimated(ext,data){
 if(ext==='gif')return true;
 if(ext==='webp'){if(data.length<12||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP')return true;
  for(let i=12;i+8<=data.length;){const type=data.toString('ascii',i,i+4),len=data.readUInt32LE(i+4);if(i+8+len>data.length)return true;if(type==='ANIM'||type==='ANMF'||(type==='VP8X'&&len>0&&(data[i+8]&2)))return true;i+=8+len+(len%2)}return false;}
 if(ext==='png'){for(let i=8;i+12<=data.length;){const len=data.readUInt32BE(i),type=data.toString('ascii',i+4,i+8);if(i+12+len>data.length)return true;if(type==='acTL')return true;if(type==='IEND')return false;i+=12+len}return true;}
 return ext!=='jpg';
}
function checkProfileImage(value,u){
 const url=img(value);if(!value)return '';if(!url)ERR('Imagem de perfil inválida.');
 const id=url.slice(9);let data;
 if(process.env.DATABASE_URL){const m=one('select bytes from upload_meta where id=?',id);if(!m||m.bytes>4*1024*1024)ERR('Imagem de perfil não encontrada ou maior que 4 MB.');const parts=[];for(let i=0;i*256*1024<m.bytes;i++){const p=one('select data from upload_parts where id=? and seq=?',id,i);if(!p)ERR('Imagem incompleta.');parts.push(Buffer.from(p.data,'base64'))}data=Buffer.concat(parts)}
 else {const f=path.join(UP,id);if(!fs.existsSync(f)||fs.statSync(f).size>4*1024*1024)ERR('Imagem de perfil não encontrada ou maior que 4 MB.');data=fs.readFileSync(f)}
 const ext=id.split('.').pop();if(!['png','jpg','gif','webp'].includes(ext))ERR('Use uma imagem válida.');
 // GIF requires Premium; WebP animation uses ANIM/ANMF chunks, APNG acTL.
 if(!premium(u)&&isAnimated(ext,data))ERR('Imagens animadas exigem Chatcord Premium. Use PNG, JPG ou WebP estático.');
 return url;
}
function clearRestrictedProfile(u){for(const k of ['avatar','banner'])if(u[k])try{checkProfileImage(u[k],u)}catch(e){if((e.m||e.message||'').includes('Imagens animadas exigem'))run(`update users set ${k}='' where id=?`,u.id);else console.warn('Não foi possível verificar imagem de perfil:',e.m||e.message)}}
function expirePremium(){for(const u of q('select * from users where premium_until>0 and premium_until<=?',now())){clearRestrictedProfile(u);run('update users set premium_until=0 where id=?',u.id)}}
expirePremium();setInterval(()=>{try{expirePremium()}catch(e){console.error('Falha ao atualizar benefícios:',e.message)}},60000).unref();
route('PATCH','/api/me',({u,b})=>{need(u);for(const k of ['avatar','banner'])if(k in b)b[k]=checkProfileImage(b[k],u);const F={display:s=>String(s).trim().slice(0,32)||u.username,bio:s=>String(s).slice(0,300),status:s=>String(s).slice(0,80),presence:s=>['online','away','busy'].includes(s)?s:'online',color:s=>/^#[0-9a-f]{6}$/i.test(s)?s:'#8b5cff',avatar:img,banner:img,hide_online:s=>s?1:0,theme:s=>JSON.stringify(cleanTheme(s))};
 for(const k in b)if(F[k])run(`update users set ${k}=? where id=?`,F[k](b[k]),u.id);return meOf(one('select * from users where id=?',u.id))});
route('POST','/api/me/username',({u,b,req})=>{
 need(u);rate(u.id,'username-change',5,3600e3);
 if(!check(String(b.password||''),u.hash))ERR('Senha atual incorreta.');
 const name=String(b.username||'').trim().toLowerCase();
 if(!/^[a-z0-9_.]{2,32}$/.test(name))ERR('Usuário: 2 a 32 letras, números, pontos ou sublinhados.');
 if(one('select id from users where username=? and id<>?',name,u.id))ERR('Nome de usuário já está em uso.');
 run('update users set username=? where id=?',name,u.id);return meOf(one('select * from users where id=?',u.id));
});
route('POST','/api/me/password',({u,b})=>{need(u);if(!check(String(b.old||''),u.hash))ERR('Senha atual incorreta');if(String(b.password||'').length<8)ERR('A nova senha precisa ter 8 caracteres ou mais');run('update users set hash=? where id=?',hashPw(b.password),u.id);return{ok:true}});
route('POST','/api/me/delete',({u,b,res})=>{need(u);if(!check(String(b.password||''),u.hash))ERR('Senha incorreta');
 for(const s of q('select id from servers where owner=?',u.id))delSrv(s.id);
 run('delete from friendships where a=? or b=?',u.id,u.id);run('delete from user_blocks where uid=? or target=?',u.id,u.id);run('delete from direct_messages where sender=? or recipient=?',u.id,u.id);run('delete from message_reactions where uid=?',u.id);
 for(const t of ['members','bans','sessions','tokens','password_resets'])run(`delete from ${t} where uid=?`,u.id);run('delete from users where id=?',u.id);res.setHeader('set-cookie','s=; Max-Age=0; Path=/');return{ok:true}});
route('GET','/api/users/:id',({u,p})=>{need(u);return pub(one('select * from users where id=?',+p.id))||ERR('Não encontrado',404)});
const MAG=[['png',[0x89,0x50,0x4e,0x47]],['jpg',[0xff,0xd8,0xff]],['gif',[0x47,0x49,0x46,0x38]]],FILES=['pdf','txt','zip','docx','xlsx','pptx','mp3','wav','mp4','webm','csv'];
route('POST','/api/upload',async({u,req,raw})=>{need(u);rate(u.id,'up',20,6e4);if(!raw.length||raw.length>MAX_UPLOAD_BYTES)ERR(`Arquivo vazio ou maior que ${MAX_UPLOAD_MB} MB`);
 let name='arquivo';try{name=decodeURIComponent(String(req.headers['x-filename']||'arquivo'))}catch{}name=name.replace(/[^\w.\- ]/g,'_').slice(0,80);let ext=(name.split('.').pop()||'').toLowerCase();
 const mg=MAG.find(([,m])=>m.every((b,i)=>raw[i]===b))?.[0]||(raw.subarray(0,4).toString()==='RIFF'&&raw.subarray(8,12).toString()==='WEBP'?'webp':null),isImg=!!mg;
 if(isImg){if(raw.length>MAX_UPLOAD_BYTES)ERR(`Imagem maior que ${MAX_UPLOAD_MB} MB`);ext=mg}else if(!FILES.includes(ext))ERR('Tipo de arquivo não permitido');
 const n=crypto.randomBytes(12).toString('hex')+'.'+ext;
 // Render free has ephemeral disk. On Neon, store chunks in Postgres so attachments survive redeploys.
 if(process.env.DATABASE_URL){
  const mime={png:'image/png',jpg:'image/jpeg',gif:'image/gif',webp:'image/webp',pdf:'application/pdf',mp4:'video/mp4',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',webm:'video/webm'}[ext]||'application/octet-stream';
  run('insert into upload_meta(id,filename,mime,bytes,created) values(?,?,?,?,?)',n,name,mime,raw.length,now());
  try{for(let off=0,seq=0;off<raw.length;off+=256*1024,seq++){run('insert into upload_parts(id,seq,data) values(?,?,?)',n,seq,raw.subarray(off,off+256*1024).toString('base64'));await new Promise(r=>setImmediate(r))}}
  catch(e){run('delete from upload_parts where id=?',n);run('delete from upload_meta where id=?',n);throw e}
 }else fs.writeFileSync(path.join(UP,n),raw);
 return{url:'/uploads/'+n,name,img:isImg}});
// ---- servidores
const delSrv=id=>{endVoice(w=>w.vsid===id);run('delete from evo_directory where sid=?',id);run('delete from evo_events where sid=?',id);for(const t of ['members','bans','channels','invites'])run(`delete from ${t} where sid=?`,id);run('delete from messages where cid not in (select id from channels)');run('delete from servers where id=?',id)};
route('GET','/api/servers',({u})=>q('select sid from members where uid=?',need(u).id).map(r=>({...srv(r.sid),role:roleOf(u.id,r.sid)})));
route('POST','/api/servers',({u,b})=>{need(u);const n=String(b.name||'').trim().slice(0,40);if(!n)ERR('Dê um nome ao servidor');
 const id=run('insert into servers(name,icon,banner,descr,owner,created) values(?,?,?,?,?,?)',n,img(b.icon),img(b.banner),String(b.descr||'').slice(0,200),u.id,now()).lastInsertRowid;
 run("insert into members values(?,?,'owner')",id,u.id);run("insert into channels(sid,name,type,cat) values(?,'geral','text','Texto'),(?,'Sala 1','voice','Voz')",id,id);return{...srv(id),role:'owner'}});
route('PATCH','/api/servers/:id',({u,p,b})=>{need(u);can(u.id,+p.id,'edit');const F={name:s=>String(s).trim().slice(0,40)||'Servidor',descr:s=>String(s).slice(0,200),icon:img,banner:img};
 for(const k in b)if(F[k])run(`update servers set ${k}=? where id=?`,F[k](b[k]),+p.id);push(+p.id,{t:'refresh'});return{ok:true}});
route('DELETE','/api/servers/:id',({u,p})=>{need(u);can(u.id,+p.id,'delete');push(+p.id,{t:'refresh'});delSrv(+p.id);return{ok:true}});
route('POST','/api/servers/:id/transfer',({u,p,b})=>{need(u);can(u.id,+p.id,'delete');if(!roleOf(+b.uid,+p.id))ERR('Membro não encontrado');
 run("update members set role='admin' where sid=? and uid=?",+p.id,u.id);run("update members set role='owner' where sid=? and uid=?",+p.id,+b.uid);run('update servers set owner=? where id=?',+b.uid,+p.id);push(+p.id,{t:'refresh'});return{ok:true}});
route('POST','/api/servers/:id/channels',({u,p,b})=>{need(u);can(u.id,+p.id,'channels');const n=String(b.name||'').trim().toLowerCase().replace(/\s+/g,'-').slice(0,30);if(!n)ERR('Dê um nome ao canal');
 run('insert into channels(sid,name,type,cat) values(?,?,?,?)',+p.id,n,b.type==='voice'?'voice':'text',String(b.cat||'Geral').slice(0,30));push(+p.id,{t:'refresh'});return{ok:true}});
route('DELETE','/api/channels/:id',({u,p})=>{need(u);const c=chan(p.id);can(u.id,c.sid,'channels');endVoice(w=>w.vc===c.id);run('delete from messages where cid=?',c.id);run('delete from channels where id=?',c.id);push(c.sid,{t:'refresh'});return{ok:true}});
route('POST','/api/servers/:id/invite',({u,p})=>{need(u);can(u.id,+p.id,'invite');const c=crypto.randomBytes(4).toString('hex');run('insert into invites values(?,?)',c,+p.id);return{code:c,url:new URL('/invite/'+c,BASE).toString()}});
route('POST','/api/join/:code',({u,p})=>{need(u);const i=one('select * from invites where code=?',p.code)||ERR('Convite inválido',404);
 if(one('select 1 from bans where sid=? and uid=?',i.sid,u.id))ERR('Você foi banido deste servidor',403);run("insert or ignore into members values(?,?,'member')",i.sid,u.id);push(i.sid,{t:'refresh'});return{...srv(i.sid),role:roleOf(u.id,i.sid)}});
route('GET','/api/servers/:id/members',({u,p})=>{need(u);if(!roleOf(u.id,+p.id))ERR('Sem acesso',403);const on=new Set([...socks.values()].map(w=>w.u.id));
 return q('select u.id,u.username,u.display,u.avatar,u.color,u.status,u.presence,u.hide_online,u.premium_until,m.role from members m join users u on u.id=m.uid where m.sid=?',+p.id).map(x=>({...x,presence:x.hide_online||!on.has(x.id)?'offline':x.presence,hide_online:undefined,premium:premium(x),premium_until:undefined}))});
route('POST','/api/servers/:sid/members/:uid/:act',({u,p,b})=>{need(u);const sid=+p.sid,t=+p.uid,tr=roleOf(t,sid),mr=roleOf(u.id,sid);if(!tr)ERR('Membro não encontrado',404);
 if(tr==='owner')ERR('Não é possível agir sobre o dono',403);if(mr!=='owner'&&RANK[mr]<=RANK[tr])ERR('Cargo insuficiente',403);
 if(p.act==='kick'){can(u.id,sid,'kick');run('delete from members where sid=? and uid=?',sid,t)}
 else if(p.act==='ban'){can(u.id,sid,'ban');run('delete from members where sid=? and uid=?',sid,t);run('insert or ignore into bans values(?,?)',sid,t)}
 else if(p.act==='role'){can(u.id,sid,'role');if(!['admin','mod','member'].includes(b.role))ERR('Cargo inválido');run('update members set role=? where sid=? and uid=?',b.role,sid,t)}
 else ERR('Ação inválida');if(['kick','ban'].includes(p.act))endVoice(w=>w.vsid===sid&&w.u.id===t);push(sid,{t:'refresh'});return{ok:true}});
// ---- mensagens
const MSG='select m.id,m.cid,m.text,m.att,m.fname,m.reply,m.edited,m.pinned,m.created,u.id uid,u.display,u.username,u.avatar,u.color,u.premium_until,r.text rtext,ru.display rname from messages m join users u on u.id=m.uid left join messages r on r.id=m.reply left join users ru on ru.id=r.uid';
route('GET','/api/channels/:id/messages',({u,p})=>{need(u);const c=chan(p.id);if(!roleOf(u.id,c.sid))ERR('Sem acesso',403);const rows=q(MSG+' where m.cid=? order by m.id desc limit 100',c.id).reverse();const rr=q('select r.mid,r.emoji,count(*) n,max(case when r.uid=? then 1 else 0 end) mine from message_reactions r join messages m on m.id=r.mid where m.id in (select id from messages where cid=? order by id desc limit 100) group by r.mid,r.emoji',u.id,c.id);const by=new Map();for(const x of rr){if(!by.has(x.mid))by.set(x.mid,[]);by.get(x.mid).push({emoji:x.emoji,count:Number(x.n),mine:!!x.mine})}return rows.map(x=>({...x,premium:premium(x),premium_until:undefined,reactions:by.get(x.id)||[]}))});
// Search complete channel history, including message text, authors, attachments and pins.
route('GET','/api/channels/:id/search',({u,p,url})=>{
 need(u);rate(u.id,'channel-search',60,60000);const c=chan(p.id);if(!roleOf(u.id,c.sid))ERR('Sem acesso',403);
 const kind=url.searchParams.get('kind')||'all',term=String(url.searchParams.get('q')||'').trim().slice(0,100),before=Number(url.searchParams.get('before')||0);
 if(!['all','files','pins'].includes(kind)||!Number.isSafeInteger(before)||before<0)ERR('Filtro inválido');
 let sql=MSG+' where m.cid=?',args=[c.id];
 if(kind==='files')sql+=" and m.att is not null and m.att<>''";
 if(kind==='pins')sql+=' and m.pinned=1';
 if(before){sql+=' and m.id<?';args.push(before)}
 if(term){const pattern='%'+term.replace(/[!%_]/g,x=>'!'+x)+'%';sql+=" and (lower(m.text) like lower(?) escape '!' or lower(m.fname) like lower(?) escape '!' or lower(u.display) like lower(?) escape '!' or lower(u.username) like lower(?) escape '!')";args.push(pattern,pattern,pattern,pattern)}
 const rows=q(sql+' order by m.id desc limit 31',...args),items=rows.slice(0,30);
 return{items:items.map(x=>({...x,premium:premium(x),premium_until:undefined})),next:rows.length>30?items[items.length-1].id:null};
});
route('GET','/api/channels/:id/pins',({u,p})=>{
 need(u);const c=chan(p.id);if(!roleOf(u.id,c.sid))ERR('Sem acesso',403);
 return q(MSG+' where m.cid=? and m.pinned=1 order by m.id desc limit 50',c.id).map(x=>({...x,premium:premium(x),premium_until:undefined}));
});
route('PATCH','/api/messages/:id/pin',({u,p,b})=>{
 need(u);rate(u.id,'pin',15,60000);
 const msg=one('select m.id,m.cid,m.pinned,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+p.id)||ERR('Mensagem não encontrada',404);
 can(u.id,msg.sid,'delete_msg');
 const pin=b.pinned===true?1:0;
 if(pin&&!msg.pinned&&one('select count(*) as n from messages where cid=? and pinned=1',msg.cid).n>=50)ERR('Até 50 mensagens fixadas por canal.');
 run('update messages set pinned=? where id=?',pin,msg.id);
 push(msg.sid,{t:'pin',id:msg.id,cid:msg.cid,pinned:pin});return {ok:true};
});
route('DELETE','/api/messages/:id',({u,p})=>{need(u);const m=one('select m.*,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+p.id)||ERR('Não encontrada',404);
 if(m.uid!==u.id)can(u.id,m.sid,'delete_msg');else if(!roleOf(u.id,m.sid))ERR('Sem acesso',403);run('delete from message_reactions where mid=?',m.id);run('delete from messages where id=?',m.id);push(m.sid,{t:'del',id:m.id,cid:m.cid});return{ok:true}});
const EMOJI=['👍','❤️','😂','🔥','🎉','👀','💯','🙌'];
route('POST','/api/messages/:id/reaction',({u,p,b})=>{need(u);rate(u.id,'reaction',30,60000);const m=one('select m.id,m.cid,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+p.id)||ERR('Mensagem não encontrada',404);if(!roleOf(u.id,m.sid))ERR('Sem acesso',403);if(!EMOJI.includes(b.emoji))ERR('Reação inválida');if(b.on===false)run('delete from message_reactions where mid=? and uid=? and emoji=?',m.id,u.id,b.emoji);else run('insert or ignore into message_reactions values(?,?,?)',m.id,u.id,b.emoji);push(m.sid,{t:'reaction_changed',cid:m.cid});return{ok:true}});
route('POST','/api/messages/:id/report',({u,p,b})=>{need(u);rate(u.id,'report',10,3600000);const m=one('select m.id,m.uid,m.text,m.fname,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+p.id)||ERR('Mensagem não encontrada',404);if(!roleOf(u.id,m.sid))ERR('Sem acesso',403);const reason=String(b.reason||'').trim().slice(0,500);if(!reason)ERR('Informe o motivo');run('insert into reports(uid,target,reason,evidence,created) values(?,?,?,?,?)',u.id,'mensagem '+m.id+' · usuário '+m.uid,reason,String(m.text||m.fname||'').slice(0,2000),now());return{ok:true}});
// ---- amizades e mensagens privadas. Conversas somente após aceitação bilateral.
const peerPair=(u,t)=>[Math.min(u,t),Math.max(u,t)];
const blockBetween=(a,b)=>!!one('select 1 from user_blocks where (uid=? and target=?) or (uid=? and target=?)',a,b,b,a);
const socialPush=(a,b,type)=>{for(const w of socks.values())if(!w.screenOnly&&(w.u.id===a||w.u.id===b))send(w,{t:type})};
const targetUser=id=>one('select * from users where id=? and suspended=0',id)||ERR('Usuário não encontrado',404);
function friendAccess(u,id){const target=targetUser(id);const pair=peerPair(u.id,id);if(blockBetween(u.id,id)||!one("select 1 from friendships where a=? and b=? and state='accepted'",...pair))ERR('A conversa exige uma amizade ativa.',403);return target}
route('GET','/api/social',({u})=>{need(u);const rows=q('select f.*,v.id,v.username,v.display,v.avatar,v.color,v.presence,v.hide_online,v.premium_until from friendships f join users v on v.id=case when f.a=? then f.b else f.a end where (f.a=? or f.b=?) and v.suspended=0 order by f.created desc limit 300',u.id,u.id,u.id);return{friends:rows.map(x=>({...pub(x),state:x.state,incoming:x.requested_by!==u.id})),blocked:q('select v.id,v.username,v.display from user_blocks b join users v on v.id=b.target where b.uid=? order by v.username',u.id)}});
route('POST','/api/social/request',({u,b})=>{need(u);rate(u.id,'friend',15,3600000);const t=one('select * from users where username=? and suspended=0',String(b.username||'').trim().toLowerCase().replace(/^@/,''));if(!t||t.id===u.id||blockBetween(u.id,t.id))ERR('Não foi possível enviar o pedido. Confira o nome.');const pair=peerPair(u.id,t.id);const prior=one('select state from friendships where a=? and b=?',...pair);if(prior)ERR('Já existe uma amizade ou um pedido.');run('insert or ignore into friendships values(?,?,?,?,?)',...pair,u.id,'pending',now());socialPush(u.id,t.id,'social_changed');return{ok:true}});
route('POST','/api/social/:id/action',({u,p,b})=>{need(u);rate(u.id,'friend-action',30,60000);const id=+p.id;if(!Number.isSafeInteger(id)||id===u.id)ERR('Conta inválida');targetUser(id);const pair=peerPair(u.id,id),f=one('select * from friendships where a=? and b=?',...pair);if(b.action==='accept'){if(!f||f.state!=='pending'||f.requested_by===u.id||blockBetween(u.id,id))ERR('Pedido não encontrado',404);run("update friendships set state='accepted' where a=? and b=? and state='pending' and requested_by<>?",...pair,u.id)}else if(b.action==='remove'){run('delete from friendships where a=? and b=?',...pair)}else if(b.action==='block'){run('insert or ignore into user_blocks values(?,?)',u.id,id);run('delete from friendships where a=? and b=?',...pair)}else if(b.action==='unblock'){run('delete from user_blocks where uid=? and target=?',u.id,id)}else ERR('Ação inválida');socialPush(u.id,id,'social_changed');return{ok:true}});
route('GET','/api/social/:id/messages',({u,p})=>{need(u);const id=+p.id;friendAccess(u,id);return q('select id,sender,recipient,text,created from direct_messages where (sender=? and recipient=?) or (sender=? and recipient=?) order by created desc,id desc limit 100',u.id,id,id,u.id).reverse()});
route('POST','/api/social/:id/messages',({u,p,b})=>{need(u);rate(u.id,'dm',12,10000);const id=+p.id;friendAccess(u,id);const text=String(b.text||'').trim().slice(0,2000);if(!text)ERR('Escreva uma mensagem');run('insert into direct_messages values(?,?,?,?,?)',crypto.randomBytes(16).toString('hex'),u.id,id,text,now());socialPush(u.id,id,'dm_changed');return{ok:true}});
route('POST','/api/report',({u,b})=>{need(u);rate(u.id,'report',10,3600000);const target=String(b.target||'').trim().slice(0,100),reason=String(b.reason||'').trim().slice(0,500);if(!target||!reason)ERR('Informe o alvo e o motivo da denúncia.');run('insert into reports(uid,target,reason,created) values(?,?,?,?)',u.id,target,reason,now());return{ok:true}});
// ---- admin da plataforma
const adm=u=>need(u).admin?u:ERR('Acesso negado',403);
route('GET','/api/admin/stats',({u})=>{adm(u);const c=t=>one(`select count(*) n from ${t}`).n;return{users:c('users'),servers:c('servers'),channels:c('channels'),messages:c('messages'),reports:c('reports'),online:new Set([...socks.values()].map(w=>w.u.id)).size}});
route('GET','/api/admin/users',({u})=>{adm(u);return q('select id,email,username,display,admin,suspended,verified,created,premium_until from users order by id')});
route('POST','/api/admin/users/:id/suspend',({u,p,b})=>{adm(u);const t=one('select id,admin from users where id=?',+p.id)||ERR('Conta não encontrada',404);if(t.admin)ERR('Não é possível suspender administradores');run('update users set suspended=? where id=?',b.on?1:0,+p.id);if(b.on){run('delete from sessions where uid=?',+p.id);for(const w of socks.values())if(w.u.id===+p.id)w.close()}run('insert into admin_audit(actor,action,target,created) values(?,?,?,?)',u.id,b.on?'suspensão':'reativação',String(p.id),now());return{ok:true}});
route('POST','/api/admin/users/:id/premium',({u,p,b})=>{adm(u);const id=Number(p.id),target=one('select id from users where id=?',id);if(!target)ERR('Usuário não encontrado',404);const days=Number(b.days);if(!Number.isInteger(days)||days<0||days>3650)ERR('Informe entre 0 e 3650 dias.');const until=days?now()+days*86400000:0;run('update users set premium_until=? where id=?',until,id);if(!days)clearRestrictedProfile(one('select * from users where id=?',id));run('insert into admin_audit(actor,action,target,created) values(?,?,?,?)',u.id,days?'premium concedido: '+days+' dias':'premium removido',String(id),now());return{ok:true,premium_until:until}});
route('POST','/api/admin/reports/:id/state',({u,p,b})=>{adm(u);if(!['open','resolved','dismissed'].includes(b.state))ERR('Estado inválido');const r=one('select id from reports where id=?',+p.id);if(!r)ERR('Denúncia não encontrada',404);run('update reports set state=?,resolved_by=?,resolved_at=? where id=?',b.state,b.state==='open'?0:u.id,b.state==='open'?0:now(),+p.id);run('insert into admin_audit(actor,action,target,created) values(?,?,?,?)',u.id,'denúncia: '+b.state,String(p.id),now());return{ok:true}});
route('GET','/api/admin/audit',({u})=>{adm(u);return q('select a.*,u.username from admin_audit a left join users u on u.id=a.actor order by a.id desc limit 100')});
route('GET','/api/admin/servers',({u})=>{adm(u);return q('select s.id,s.name,s.created,u.username owner,(select count(*) from members where sid=s.id) members from servers s left join users u on u.id=s.owner order by s.id')});
route('DELETE','/api/admin/servers/:id',({u,p})=>{adm(u);push(+p.id,{t:'refresh'});delSrv(+p.id);run('insert into admin_audit(actor,action,target,created) values(?,?,?,?)',u.id,'servidor excluído',String(p.id),now());return{ok:true}});
route('GET','/api/admin/reports',({u})=>{adm(u);return q('select r.*,u.username from reports r left join users u on u.id=r.uid order by r.id desc limit 200')});
route('GET','/api/health',()=>({ok:true,service:'chatcord',database:process.env.DATABASE_URL?'postgres':'sqlite'}));
function saveMessage(uid,m){rate(uid,'msg',8,1e4);const c=chan(m.cid);if(!roleOf(uid,c.sid))ERR('Sem acesso ao canal',403);if(!['text','voice'].includes(c.type))ERR('Canal não aceita mensagens',400);
 const text=String(m.text||'').slice(0,2000).trim(),att=img(m.att),fname=att?String(m.fname||'').replace(/[^\w.\- ]/g,'_').slice(0,80):'';
 if(att&&process.env.DATABASE_URL&&!one('select id from upload_meta where id=?',att.slice('/uploads/'.length)))ERR('Anexo não encontrado',404);
 if(!text&&!att)ERR('Escreva uma mensagem',400);
 let rep=+m.reply||0;if(rep&&!one('select 1 from messages where id=? and cid=?',rep,c.id))rep=0;
 const id=run('insert into messages(cid,uid,text,att,fname,reply,created) values(?,?,?,?,?,?,?)',c.id,uid,text,att,fname,rep,now()).lastInsertRowid;
 const item=one(MSG+' where m.id=?',id);const out={...item,premium:premium(item),premium_until:undefined,reactions:[]};push(c.sid,{t:'msg',m:out});return out;
}
route('POST','/api/channels/:id/messages',({u,p,b})=>saveMessage(need(u).id,{...b,cid:+p.id}));
// Only authenticated clients can obtain short-lived TURN credentials.
const turnConfig=makeTurnConfig();
route('GET','/api/config',async({u,res})=>{
 need(u);rate(u.id,'ice',15,6e4);res.setHeader('cache-control','no-store');return turnConfig(u.id);
});
route('GET','/api/servers/:id/voice',({u,p})=>{need(u);if(!roleOf(u.id,+p.id))ERR('Sem acesso',403);return occOf(+p.id)});
// ---- http
const MT={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.webm':'video/webm','.mp4':'video/mp4','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};
const CSP="default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'";
const gz=new Map(),IMG=new Set(['.png','.jpg','.gif','.webp']);
function serve(req,res,p){
 // Invitation deep links are loaded by the web app (also in WebView and Electron).
 if(/^\/invite\/[a-f0-9]{8}$/.test(p))p='/';
 const isUpload=p.startsWith('/uploads/');
 const relative=isUpload?p.slice('/uploads/'.length):(p==='/'?'index.html':p.slice(1));
 if(!relative||relative.includes('\\')||relative.split('/').some(x=>x==='..'||x==='.'||x==='')||relative.includes('\0')){res.writeHead(404);return res.end('404')}
 if(isUpload&&process.env.DATABASE_URL){
  const id=relative; if(!/^[a-f0-9]{24}\.[a-z0-9]{2,6}$/.test(id)){res.writeHead(404);return res.end('404')}
  const meta=one('select * from upload_meta where id=?',id);if(!meta){res.writeHead(404);return res.end('404')}
  const parts=()=>q('select data,seq from upload_parts where id=? and seq>=? order by seq limit 2',id,offset);let offset=0;
  const h={'content-type':meta.mime,'x-content-type-options':'nosniff','cache-control':'private, max-age=86400','content-disposition':/^image\//.test(meta.mime)?'inline':'attachment; filename="'+String(meta.filename||'arquivo').replace(/["\\\r\n]/g,'_')+'"'};
  res.writeHead(200,{...h,'content-length':meta.bytes});
  let bytes=0;
  function next(){
   if(res.destroyed)return;
   try{
    const batch=parts();if(!batch.length)return res.destroy();
    for(const part of batch){
     const chunk=Buffer.from(part.data,'base64');bytes+=chunk.length;offset=part.seq+1;
     const ok=res.write(chunk);
     if(bytes>=meta.bytes)return res.end();
     if(!ok){res.once('drain',next);return}
    }
    setImmediate(next);
   }catch{res.destroy()}
  }
  return next();
 }
 const base=isUpload?UP:path.join(ROOT,'public');
 const f=path.resolve(base,relative);
 if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end('404')}
 const e=path.extname(f),up=isUpload,h={'content-type':MT[e]||'application/octet-stream','x-content-type-options':'nosniff','content-security-policy':CSP,'referrer-policy':'same-origin','permissions-policy':'camera=(self), microphone=(self), display-capture=(self)','cache-control':up?'private, max-age=3600':'no-cache'};
 if(up&&!IMG.has(e))h['content-disposition']='attachment';
 if(!up&&/gzip/.test(req.headers['accept-encoding']||'')&&['.html','.js','.css','.svg'].includes(e)){const k=f+fs.statSync(f).mtimeMs;if(!gz.has(k))gz.set(k,zlib.gzipSync(fs.readFileSync(f)));h['content-encoding']='gzip';res.writeHead(200,h);return res.end(gz.get(k))}
 res.writeHead(200,h);fs.createReadStream(f).pipe(res)}
const server=http.createServer(async(req,res)=>{
 let uploadSlot=false,bodySlot=false;
 try {
  const url=new URL(req.url,'http://x');
  if(!url.pathname.startsWith('/api/')){try{return serve(req,res,decodeURIComponent(url.pathname))}catch{if(!res.headersSent)res.writeHead(400);return res.end()}}
  rate(IP(req),'api',400,6e4);
  res.setHeader('cache-control','no-store');
  for(const [m,re,f] of R){if(m!==req.method)continue;const g=re.exec(url.pathname);if(!g)continue;
   if(m!=='GET'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)ERR('Origem inválida',403);
   const upload=url.pathname==='/api/upload'&&m==='POST';
   const u=auth(req);
   if(upload){need(u);if(uploadsInFlight>=1){res.setHeader('retry-after','3');ERR('Outro envio em andamento. Tente novamente em instantes.',503)}uploadsInFlight++;uploadSlot=true}
   else if(m!=='GET'){if(bodiesInFlight>=8){res.setHeader('retry-after','2');ERR('Servidor ocupado. Tente novamente em instantes.',503)}bodiesInFlight++;bodySlot=true}
   if(m==='GET'&&(Number(req.headers['content-length'])>0||req.headers['transfer-encoding'])){req.resume();ERR('GET não aceita corpo',400)}
   const raw=m==='GET'?Buffer.alloc(0):await body(req,upload);let b={};if(!upload&&raw.length)try{b=JSON.parse(raw)}catch{ERR('JSON inválido')}
   const out=await f({req,res,u,p:g.groups||{},b,raw,url});if(out!==undefined&&!res.destroyed)J(res,200,out);return
  }
  if(!res.destroyed)J(res,404,{error:'Não encontrado'});
 }catch(e){
  if(!req.complete&&!req.destroyed)req.resume();
  if(!res.headersSent&&!res.destroyed)J(res,e.c||500,{error:e.m||'Erro interno'});
  else if(!res.destroyed)res.destroy();
  if(!e.c&&e.code!=='ECONNRESET')console.error(e)
 }finally{if(uploadSlot)uploadsInFlight--;if(bodySlot)bodiesInFlight--}
});
server.requestTimeout=120000;
server.headersTimeout=15000;
// ---- WebSocket (mensagens em tempo real e sinalização WebRTC)
const wss=new WebSocketServer({noServer:true,maxPayload:64*1024}),socks=new Map();
const send=(ws,o)=>{if(ws.readyState!==1)return;if(ws.bufferedAmount>512*1024){ws.terminate();return}ws.send(JSON.stringify(o),e=>{if(e&&ws.readyState!==3)ws.terminate()})};
function push(sid,o){const ids=new Set(q('select uid from members where sid=?',sid).map(r=>r.uid));for(const w of socks.values())if(!w.screenOnly&&ids.has(w.u.id))send(w,o)}
const pres=uid=>{for(const r of q('select sid from members where uid=?',uid))push(r.sid,{t:'pres'})};
// A screen transport is a child of a particular signed-in voice connection.
const summary=w=>({id:w.id,name:w.u.display,uid:w.u.id,screenOnly:!!w.screenOnly});
const pair=(a,b)=>a!==b && a.vc && b.vc===a.vc && b.vsid===a.vsid &&
 !(a.screenOnly && b.screenOnly) && !((a.screenOnly||b.screenOnly) && a.u.id===b.u.id);
function occOf(sid){
 const rooms={};
 for(const w of socks.values()){
  if(!w.vc || w.vsid!==sid || w.screenOnly)continue;
  const room=rooms[w.vc]??=[];
  const item=room.find(o=>o.uid===w.u.id);
  if(item){item.hand ||= w.flags.hand;item.screen ||= !!w.child||w.flags.screen;item.cam ||= w.flags.cam;item.muted &&= w.flags.muted;item.deaf &&= w.flags.deaf}
  else room.push({uid:w.u.id,name:w.u.display,...w.flags,screen:!!w.child||w.flags.screen});
 }
 return rooms;
}
const vstate=sid=>{if(sid)push(sid,{t:'vstate',sid,occ:occOf(sid)})};
function leaveV(ws){
 if(!ws.vc)return;
 const sid=ws.vsid;
 if(ws.child){const child=ws.child;send(child,{t:'vend',m:'Chamada encerrada.'});leaveV(child);child.close(1000,'End')}
 if(ws.parent?.child===ws)ws.parent.child=null;
 for(const w of socks.values())if(pair(ws,w))send(w,{t:'vleave',id:ws.id,cid:ws.vc});
 ws.vc=0;ws.vsid=0;ws.parent=null;ws.screenOnly=false;ws.flags={};
 vstate(sid);
}
function endVoice(predicate){
 for(const w of socks.values())if(w.vc && predicate(w)){send(w,{t:'vend',m:'Acesso à sala encerrado.'});leaveV(w)}
}
function joinVoice(ws,m){
 const c=chan(m.cid);
 if(!roleOf(ws.u.id,c.sid)||c.type!=='voice')ERR('Sala indisponível',403);
 const screenOnly=m.screenOnly===true;
 rate(ws.u.id,screenOnly?'screen':'vj',15,60000);
 const parent=screenOnly?socks.get(m.parent):null;
 if(screenOnly&&(!parent||parent===ws||parent.u.id!==ws.u.id||parent.vc!==c.id||
    parent.vsid!==c.sid||parent.screenOnly||parent.child||parent.readyState!==1))ERR('Volte à sala de voz e tente novamente.',403);
 leaveV(ws);
 ws.vc=c.id;ws.vsid=c.sid;ws.screenOnly=screenOnly;ws.parent=parent;
 ws.flags={hand:0,muted:false,deaf:false,cam:false,screen:false};
 if(parent)parent.child=ws;
 const peers=[];
 for(const w of socks.values())if(pair(w,ws)){
  peers.push(summary(w));
  send(w,{t:'vpeer',...summary(ws),cid:c.id});
 }
 send(ws,{t:'peers',peers,cid:c.id});
 vstate(c.sid);
}
setInterval(()=>{
 for(const w of socks.values()){
  if(w.alive===false){w.terminate();continue}
  w.alive=false;w.ping();
 }
},30000).unref();
server.on('upgrade',(req,sock,head)=>{
 sock.on('error',()=>sock.destroy());
 try{
  const u=auth(req);if(!u||new URL(req.url,'http://x').pathname!=='/ws'||(req.headers.origin&&req.headers.origin!==BASE&&new URL(req.headers.origin).host!==req.headers.host)){sock.destroy();return}
  wss.handleUpgrade(req,sock,head,ws=>{
   ws.u=u;ws.sessionToken=cookies(req).s;ws.alive=true;ws.on('error',()=>ws.terminate());ws.on('pong',()=>ws.alive=true);ws.id=crypto.randomBytes(6).toString('hex');socks.set(ws.id,ws);
   ws.on('message',d=>{try{onMsg(ws,JSON.parse(d))}catch(e){if(e&&e.m)send(ws,{t:'err',m:e.m})}});
   ws.on('close',()=>{try{leaveV(ws)}catch(e){console.warn('[WS] Erro ao atualizar sala:',e.message||'indisponível')}finally{socks.delete(ws.id)}try{pres(ws.u.id)}catch(e){console.warn('[WS] Presença indisponível')}});
   try{send(ws,{t:'hello',id:ws.id});pres(u.id)}catch{ws.close(1011,'Temporariamente indisponível')}
  })
 }catch(e){console.warn('[WS] Falha de conexão:',e.message||'indisponível');sock.destroy()}
});
function onMsg(ws,m){const uid=ws.u.id;
 if(m.t==='msg'){saveMessage(uid,m)}
 else if(m.t==='edit'){rate(uid,'edit',10,1e4);const g=one('select m.*,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+m.id),text=String(m.text||'').slice(0,2000).trim();
  if(!g||g.uid!==uid||!text||!roleOf(uid,g.sid))return;run('update messages set text=?,edited=1 where id=?',text,g.id);push(g.sid,{t:'edit',id:g.id,cid:g.cid,text})}
 else if(m.t==='typing'){const c=chan(m.cid);if(!roleOf(uid,c.sid)||!ok(uid,'typ',3,5e3))return;for(const w of socks.values())if(w!==ws&&roleOf(w.u.id,c.sid))send(w,{t:'typing',cid:c.id,uid,name:ws.u.display})}
 else if(m.t==='vjoin'){try{joinVoice(ws,m)}catch(e){send(ws,{t:'vend',m:e.m||'Não foi possível entrar.'})}}
 else if(m.t==='vflags'&&ws.vc&&!ws.screenOnly&&ok(uid,'flags',30,10000)){
  const flags={hand:m.hand?(ws.flags.hand||Date.now()):0,muted:!!m.muted,deaf:!!m.deaf,cam:!!m.cam,screen:!!m.screen};
  if(JSON.stringify(ws.flags)!==JSON.stringify(flags)){ws.flags=flags;vstate(ws.vsid)}
 }
 else if(m.t==='react'&&ws.vc&&!ws.screenOnly&&['👏','🔥','💜','👍','😂','🎉'].includes(m.emoji)&&ok(uid,'react',5,8000)){
  for(const peer of socks.values())if(!peer.screenOnly&&peer.vc===ws.vc)
   send(peer,{t:'react',cid:ws.vc,name:ws.u.display,emoji:m.emoji});
 }
 else if(m.t==='vleave')leaveV(ws);
 else if(m.t==='vmute'){const w=socks.get(m.to);if(w&&w.vc&&w.vc===ws.vc&&RANK[roleOf(uid,ws.vsid)]>=1&&RANK[roleOf(uid,ws.vsid)]>RANK[roleOf(w.u.id,ws.vsid)])send(w,{t:'forcemute',by:ws.u.display})}
 else if(m.t==='sig'){const w=socks.get(m.to);if(!w||!pair(ws,w))return;const dat=m.data;if(!dat||typeof dat!=='object'||JSON.stringify(dat).length>32000)return;send(w,{t:'sig',from:ws.id,name:ws.u.display,uid,cid:ws.vc,screenOnly:!!ws.screenOnly,data:dat})}}
installEvolution({db,q,one,run,route,need,ERR,roleOf,can,chan,srv,push,rate,now,cookies,socks,MSG});
server.listen(PORT,()=>console.log(`Chatcord rodando em ${BASE}\nA primeira conta cadastrada vira administradora da plataforma.`));
