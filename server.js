import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {PostgresSync} from './postgres.js';import {DatabaseSync} from 'node:sqlite';import {WebSocketServer} from 'ws';
const PORT=process.env.PORT||3000,ROOT=process.cwd(),BASE=process.env.BASE_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:'+PORT;
const DATA=path.resolve(process.env.DATA_DIR||ROOT);
const UP=path.join(DATA,'uploads');
fs.mkdirSync(UP,{recursive:true});
const db=process.env.DATABASE_URL?new PostgresSync():new DatabaseSync(path.join(DATA,'data.db'));
if(process.env.NODE_ENV==='production'&&!process.env.DATABASE_URL)throw new Error('Configure DATABASE_URL');
if(process.env.NODE_ENV==='production' && (!BASE.startsWith('https://') || process.env.HTTPS!=='1' || !process.env.ADMIN_EMAIL)) throw new Error('Configure BASE_URL HTTPS=1 ADMIN_EMAIL');
db.exec(`PRAGMA journal_mode=WAL;
create table if not exists users(id integer primary key,email text unique,username text unique,display text,hash text,bio text default '',status text default '',presence text default 'online',avatar text default '',banner text default '',color text default '#8b5cff',admin int default 0,suspended int default 0,verified int default 0,hide_online int default 0,created int);
create table if not exists sessions(token text primary key,uid int,exp int);
create table if not exists tokens(token text primary key,uid int,kind text,exp int);
create table if not exists servers(id integer primary key,name text,icon text default '',banner text default '',descr text default '',owner int,created int);
create table if not exists members(sid int,uid int,role text default 'member',primary key(sid,uid));
create table if not exists bans(sid int,uid int,primary key(sid,uid));
create table if not exists channels(id integer primary key,sid int,name text,type text,cat text default 'Geral');
create table if not exists messages(id integer primary key,cid int,uid int,text text,att text default '',created int);
create table if not exists invites(code text primary key,sid int);
create table if not exists reports(id integer primary key,uid int,target text,reason text,created int);`);
const q=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a),now=()=>Date.now();
const ERR=(m,c=400)=>{throw {c,m}},need=u=>u||ERR('Faça login',401);
const hashPw=(p,s=crypto.randomBytes(16).toString('hex'))=>s+':'+crypto.scryptSync(p,s,64).toString('hex');
const check=(p,h)=>{const [s,x]=h.split(':');return crypto.timingSafeEqual(Buffer.from(x,'hex'),crypto.scryptSync(p,s,64))};
const img=s=>/^\/uploads\/[\w.-]+$/.test(s||'')?s:'';
const pub=u=>u&&{id:u.id,username:u.username,display:u.display,bio:u.bio,status:u.status,presence:u.hide_online?'offline':u.presence,avatar:u.avatar,banner:u.banner,color:u.color};
const meOf=u=>({...pub(u),presence:u.presence,email:u.email,admin:u.admin,verified:u.verified,hide_online:u.hide_online});
const cookies=r=>Object.fromEntries((r.headers.cookie||'').split(';').filter(Boolean).map(c=>c.trim().split('=')));
const auth=r=>{const t=cookies(r).s,s=t&&one('select uid from sessions where token=? and exp>?',t,now());return s&&one('select * from users where id=? and suspended=0',s.uid)||null};
const tok=(kind,uid,ttl)=>{const t=crypto.randomBytes(24).toString('hex');run('insert into tokens values(?,?,?,?)',t,uid,kind,now()+ttl);return t};
const session=(res,uid,rem)=>{const t=crypto.randomBytes(32).toString('hex');run('insert into sessions values(?,?,?)',t,uid,now()+(rem?30:1)*864e5);
 res.setHeader('set-cookie',`s=${t}; HttpOnly; SameSite=Lax; Path=/${rem?'; Max-Age=2592000':''}${process.env.HTTPS?'; Secure':''}`)};
const PERM={owner:['edit','channels','kick','ban','role','invite','delete_msg','delete'],admin:['edit','channels','kick','ban','role','invite','delete_msg'],mod:['kick','delete_msg','invite'],member:['invite']};
const RANK={owner:3,admin:2,mod:1,member:0};
const roleOf=(uid,sid)=>one('select role from members where uid=? and sid=?',uid,sid)?.role;
const can=(uid,sid,a)=>PERM[roleOf(uid,sid)]?.includes(a)||ERR('Sem permissão',403);
const srv=id=>({...one('select * from servers where id=?',id),channels:q('select id,name,type,cat from channels where sid=? order by id',id)});
const chan=id=>one('select * from channels where id=?',id)||ERR('Canal não encontrado',404);
const R=[],route=(m,p,f)=>R.push([m,new RegExp('^'+p.replace(/:(\w+)/g,'(?<$1>[^/]+)')+'$'),f]);
const J=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
const body=r=>new Promise(res=>{const c=[];let n=0;r.on('data',d=>{n+=d.length;if(n>9e6)r.destroy();else c.push(d)});r.on('end',()=>res(Buffer.concat(c)))});
const tries=new Map(),mail=(to,s,l)=>{if(process.env.NODE_ENV!=='production') console.log(`[E-MAIL para ${to}] ${s}: ${l}`)};
const limits=new Map(); function limit(key,max,ms=60000){const t=now();let v=limits.get(key);if(!v||v.until<t){v={n:0,until:t+ms};limits.set(key,v)}if(++v.n>max)ERR('Muitas tentativas',429)}
setInterval(()=>{for(const [k,v] of limits)if(v.until<now())limits.delete(k);try{run('delete from sessions where exp<?',now());run('delete from tokens where exp<?',now())}catch(e){console.error('Falha na limpeza de sessões')}},60000).unref();
// Endpoint de prontidão com verificação do banco; não expõe credenciais nem dados de usuários.
route('GET','/api/health',()=>{one('select 1 as ok');return {ok:true,service:'chatcord',version:'3.0.0'}});
// ---- auth
route('POST','/api/register',({b,res})=>{const {email='',username='',password=''}=b;
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))ERR('E-mail inválido');
 if(!/^[a-z0-9_.]{3,20}$/i.test(username))ERR('Usuário: 3 a 20 letras, números, _ ou .');
 if(typeof password!=='string'||password.length<8||password.length>128)ERR('A senha precisa ter 8 caracteres ou mais');
 if(one('select 1 from users where email=? or username=?',email.toLowerCase(),username.toLowerCase()))ERR('E-mail ou usuário já cadastrado');
 const first=!process.env.ADMIN_EMAIL&&!one('select 1 from users');
 if(process.env.ADMIN_EMAIL && email.toLowerCase()===process.env.ADMIN_EMAIL.toLowerCase()) ERR('Cadastro administrativo reservado',403);
 const id=run('insert into users(email,username,display,hash,admin,created) values(?,?,?,?,?,?)',email.toLowerCase(),username.toLowerCase(),username,hashPw(password),first?1:0,now()).lastInsertRowid;
 mail(email,'Confirme seu e-mail',`${BASE}/api/verify?token=${tok('verify',id,2592e5)}`);session(res,id,false);return{ok:true}});
route('GET','/api/verify',({url,res})=>{const t=one("select * from tokens where token=? and kind='verify' and exp>?",url.searchParams.get('token'),now());
 if(t){run('update users set verified=1 where id=?',t.uid);run('delete from tokens where token=?',t.token)}res.writeHead(302,{location:'/?verified='+(t?1:0)});res.end()});
route('POST','/api/login',({b,res,req})=>{const ip=req.socket.remoteAddress,rec=(tries.get(ip)||[]).filter(x=>x>now()-6e5);
 if(rec.length>=10)ERR('Muitas tentativas. Aguarde alguns minutos.',429);
 const u=one('select * from users where email=?',String(b.email||'').toLowerCase());
 if(!u||!check(String(b.password||''),u.hash)){rec.push(now());tries.set(ip,rec);ERR('E-mail ou senha incorretos',401)}
 if(u.suspended)ERR('Conta suspensa',403);session(res,u.id,!!b.remember);return{ok:true}});
route('POST','/api/logout',({req,res})=>{run('delete from sessions where token=?',cookies(req).s||'');res.setHeader('set-cookie','s=; Max-Age=0; Path=/');return{ok:true}});
route('POST','/api/forgot',({b})=>{if(process.env.NODE_ENV==='production')ERR('Recuperação por e-mail ainda indisponível',503);const u=one('select * from users where email=?',String(b.email||'').toLowerCase());
 if(u)mail(u.email,'Redefinir senha',`${BASE}/?reset=${tok('reset',u.id,36e5)}`);return{ok:true}});
route('POST','/api/reset',({b})=>{const t=one("select * from tokens where token=? and kind='reset' and exp>?",String(b.token||''),now());
 if(!t)ERR('Link inválido ou expirado');if(String(b.password||'').length<8)ERR('A senha precisa ter 8 caracteres ou mais');
 run('update users set hash=? where id=?',hashPw(b.password),t.uid);run('delete from tokens where token=?',t.token);run('delete from sessions where uid=?',t.uid);return{ok:true}});
// ---- perfil
route('GET','/api/rtc-config',({u})=>{need(u);
 const iceServers=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
 if(process.env.TURN_URLS&&process.env.TURN_USERNAME&&process.env.TURN_PASSWORD)
   iceServers.push({urls:process.env.TURN_URLS.split(',').map(x=>x.trim()).filter(Boolean),username:process.env.TURN_USERNAME,credential:process.env.TURN_PASSWORD});
 return {iceServers,turnConfigured:iceServers.length>1};
});
route('GET','/api/me',({u})=>meOf(need(u)));
route('PATCH','/api/me',({u,b})=>{need(u);const F={display:s=>String(s).trim().slice(0,32)||u.username,bio:s=>String(s).slice(0,300),status:s=>String(s).slice(0,80),presence:s=>['online','away','busy'].includes(s)?s:'online',color:s=>/^#[0-9a-f]{6}$/i.test(s)?s:'#8b5cff',avatar:img,banner:img,hide_online:s=>s?1:0};
 for(const k in b)if(Object.hasOwn(F,k))run(`update users set ${k}=? where id=?`,F[k](b[k]),u.id);return meOf(one('select * from users where id=?',u.id))});
route('POST','/api/me/password',({u,b})=>{need(u);if(!check(String(b.old||''),u.hash))ERR('Senha atual incorreta');if(String(b.password||'').length<8)ERR('A nova senha precisa ter 8 caracteres ou mais');run('update users set hash=? where id=?',hashPw(b.password),u.id);return{ok:true}});
route('POST','/api/me/delete',({u,b,res})=>{need(u);if(!check(String(b.password||''),u.hash))ERR('Senha incorreta');
 for(const s of q('select id from servers where owner=?',u.id))delSrv(s.id);
 for(const t of ['members','bans','sessions','tokens'])run(`delete from ${t} where uid=?`,u.id);run('delete from users where id=?',u.id);res.setHeader('set-cookie','s=; Max-Age=0; Path=/');return{ok:true}});
route('GET','/api/users/:id',({u,p})=>{need(u);return pub(one('select * from users where id=?',+p.id))||ERR('Não encontrado',404)});
route('POST','/api/upload',({u,req,raw})=>{need(u);if(process.env.NODE_ENV==='production')ERR('Anexos desativados nesta versão de testes',403);const ext={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp'}[req.headers['content-type']];
 if(!ext)ERR('Use PNG, JPG, GIF ou WEBP');if(!raw.length||raw.length>8e6)ERR('Arquivo vazio ou maior que 8 MB');
 const n=crypto.randomBytes(12).toString('hex')+'.'+ext;fs.writeFileSync(path.join(UP,n),raw);return{url:'/uploads/'+n}});
// ---- servidores
const delSrv=id=>{for(const t of ['members','bans','channels','invites'])run(`delete from ${t} where sid=?`,id);run('delete from messages where cid not in (select id from channels)');run('delete from servers where id=?',id)};
route('GET','/api/servers',({u})=>q('select sid from members where uid=?',need(u).id).map(r=>({...srv(r.sid),role:roleOf(u.id,r.sid)})));
route('POST','/api/servers',({u,b})=>{need(u);const n=String(b.name||'').trim().slice(0,40);if(!n)ERR('Dê um nome ao servidor');
 const id=run('insert into servers(name,icon,banner,descr,owner,created) values(?,?,?,?,?,?)',n,img(b.icon),img(b.banner),String(b.descr||'').slice(0,200),u.id,now()).lastInsertRowid;
 run("insert into members values(?,?,'owner')",id,u.id);run("insert into channels(sid,name,type,cat) values(?,'geral','text','Texto'),(?,'Sala 1','voice','Voz')",id,id);return{...srv(id),role:'owner'}});
route('PATCH','/api/servers/:id',({u,p,b})=>{need(u);can(u.id,+p.id,'edit');const F={name:s=>String(s).trim().slice(0,40)||'Servidor',descr:s=>String(s).slice(0,200),icon:img,banner:img};
 for(const k in b)if(Object.hasOwn(F,k))run(`update servers set ${k}=? where id=?`,F[k](b[k]),+p.id);push(+p.id,{t:'refresh'});return{ok:true}});
route('DELETE','/api/servers/:id',({u,p})=>{need(u);can(u.id,+p.id,'delete');push(+p.id,{t:'refresh'});delSrv(+p.id);return{ok:true}});
route('POST','/api/servers/:id/transfer',({u,p,b})=>{need(u);can(u.id,+p.id,'delete');if(!roleOf(+b.uid,+p.id))ERR('Membro não encontrado');
 run("update members set role='admin' where sid=? and uid=?",+p.id,u.id);run("update members set role='owner' where sid=? and uid=?",+p.id,+b.uid);run('update servers set owner=? where id=?',+b.uid,+p.id);push(+p.id,{t:'refresh'});return{ok:true}});
route('POST','/api/servers/:id/channels',({u,p,b})=>{need(u);can(u.id,+p.id,'channels');const n=String(b.name||'').trim().toLowerCase().replace(/\s+/g,'-').slice(0,30);if(!n)ERR('Dê um nome ao canal');
 run('insert into channels(sid,name,type,cat) values(?,?,?,?)',+p.id,n,b.type==='voice'?'voice':'text',String(b.cat||'Geral').slice(0,30));push(+p.id,{t:'refresh'});return{ok:true}});
route('DELETE','/api/channels/:id',({u,p})=>{need(u);const c=chan(p.id);can(u.id,c.sid,'channels');run('delete from messages where cid=?',c.id);run('delete from channels where id=?',c.id);push(c.sid,{t:'refresh'});return{ok:true}});
route('POST','/api/servers/:id/invite',({u,p})=>{need(u);can(u.id,+p.id,'invite');const c=crypto.randomBytes(4).toString('hex');run('insert into invites values(?,?)',c,+p.id);return{code:c}});
route('POST','/api/join/:code',({u,p})=>{need(u);const i=one('select * from invites where code=?',p.code)||ERR('Convite inválido',404);
 if(one('select 1 from bans where sid=? and uid=?',i.sid,u.id))ERR('Você foi banido deste servidor',403);run("insert or ignore into members values(?,?,'member')",i.sid,u.id);push(i.sid,{t:'refresh'});return{...srv(i.sid),role:roleOf(u.id,i.sid)}});
route('GET','/api/servers/:id/members',({u,p})=>{need(u);if(!roleOf(u.id,+p.id))ERR('Sem acesso',403);const on=new Set([...socks.values()].map(w=>w.u.id));
 return q('select u.id,u.username,u.display,u.avatar,u.color,u.status,u.presence,u.hide_online,m.role from members m join users u on u.id=m.uid where m.sid=?',+p.id).map(x=>({...x,presence:x.hide_online||!on.has(x.id)?'offline':x.presence,hide_online:undefined}))});
route('POST','/api/servers/:sid/members/:uid/:act',({u,p,b})=>{need(u);const sid=+p.sid,t=+p.uid,tr=roleOf(t,sid),mr=roleOf(u.id,sid);if(!tr)ERR('Membro não encontrado',404);
 if(tr==='owner')ERR('Não é possível agir sobre o dono',403);if(mr!=='owner'&&RANK[mr]<=RANK[tr])ERR('Cargo insuficiente',403);
 if(p.act==='kick'){can(u.id,sid,'kick');run('delete from members where sid=? and uid=?',sid,t)}
 else if(p.act==='ban'){can(u.id,sid,'ban');run('delete from members where sid=? and uid=?',sid,t);run('insert or ignore into bans values(?,?)',sid,t)}
 else if(p.act==='role'){can(u.id,sid,'role');if(!['admin','mod','member'].includes(b.role))ERR('Cargo inválido');run('update members set role=? where sid=? and uid=?',b.role,sid,t)}
 else ERR('Ação inválida');push(sid,{t:'refresh'});return{ok:true}});
// ---- mensagens
const MSG='select m.id,m.cid,m.text,m.att,m.created,u.id uid,u.display,u.username,u.avatar,u.color from messages m join users u on u.id=m.uid';
route('GET','/api/channels/:id/messages',({u,p})=>{need(u);const c=chan(p.id);if(!roleOf(u.id,c.sid))ERR('Sem acesso',403);return q(MSG+' where m.cid=? order by m.id desc limit 100',c.id).reverse()});
// Entrega confiável: salva no banco primeiro e só então confirma ao cliente.
function saveMessage(u,cid,textValue,attValue){
 const c=chan(cid);
 if(!roleOf(u.id,c.sid) || c.type!=='text') ERR('Sem acesso ao canal',403);
 const text=String(textValue??'').trim().slice(0,2000),att=img(attValue);
 if(!text&&!att)ERR('Mensagem vazia');
 const created=now();
 const id=run('insert into messages(cid,uid,text,att,created) values(?,?,?,?,?)',c.id,u.id,text,att,created).lastInsertRowid;
 const author=one('select id,display,username,avatar,color from users where id=?',u.id);
 const m={id,cid:c.id,text,att,created,uid:u.id,display:author.display,username:author.username,avatar:author.avatar,color:author.color};
 try{push(c.sid,{t:'msg',m})}catch(e){console.error('Broadcast falhou (mensagem foi salva):',e.message)}
 return m;
}
route('POST','/api/channels/:id/messages',({u,p,b,req})=>{need(u);limit('msg:'+u.id,35,10000);return saveMessage(u,+p.id,b.text,b.att)});
route('DELETE','/api/messages/:id',({u,p})=>{need(u);const m=one('select m.*,c.sid from messages m join channels c on c.id=m.cid where m.id=?',+p.id)||ERR('Não encontrada',404);
 if(m.uid!==u.id)can(u.id,m.sid,'delete_msg');run('delete from messages where id=?',m.id);push(m.sid,{t:'del',id:m.id,cid:m.cid});return{ok:true}});
route('POST','/api/report',({u,b})=>{need(u);run('insert into reports(uid,target,reason,created) values(?,?,?,?)',u.id,String(b.target||'').slice(0,100),String(b.reason||'').slice(0,500),now());return{ok:true}});
// ---- admin da plataforma
const adm=u=>need(u).admin?u:ERR('Acesso negado',403);
route('GET','/api/admin/stats',({u})=>{adm(u);const c=t=>one(`select count(*) n from ${t}`).n;return{users:c('users'),servers:c('servers'),channels:c('channels'),messages:c('messages'),reports:c('reports'),online:new Set([...socks.values()].map(w=>w.u.id)).size}});
route('GET','/api/admin/users',({u})=>{adm(u);return q('select id,email,username,display,admin,suspended,verified,created from users order by id')});
route('POST','/api/admin/users/:id/suspend',({u,p,b})=>{adm(u);if(+p.id===u.id)ERR('Você não pode suspender a si mesmo');run('update users set suspended=? where id=?',b.on?1:0,+p.id);if(b.on){run('delete from sessions where uid=?',+p.id);for(const w of socks.values())if(w.u.id===+p.id)w.close()}return{ok:true}});
route('GET','/api/admin/servers',({u})=>{adm(u);return q('select s.id,s.name,s.created,u.username owner,(select count(*) from members where sid=s.id) members from servers s left join users u on u.id=s.owner order by s.id')});
route('DELETE','/api/admin/servers/:id',({u,p})=>{adm(u);push(+p.id,{t:'refresh'});delSrv(+p.id);return{ok:true}});
route('GET','/api/admin/reports',({u})=>{adm(u);return q('select r.*,u.username from reports r left join users u on u.id=r.uid order by r.id desc limit 200')});
// ---- http
const MT={'.json':'application/json;charset=utf-8','.webmanifest':'application/manifest+json','.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml'};
const CSP="default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'";
function serve(res,p){const upload=p.startsWith('/uploads/');const root=upload?UP:path.join(ROOT,'public');const rel=upload?p.slice(9):p==='/'?'index.html':p.slice(1);const f=path.resolve(root,rel);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()||(upload&&!/^[a-f0-9]{24}\.(png|jpg|gif|webp)$/.test(rel))){res.writeHead(404);return res.end('404')}
 res.writeHead(200,{'content-type':MT[path.extname(f)]||'application/octet-stream','x-content-type-options':'nosniff','content-security-policy':CSP,'cache-control':'no-store'});fs.createReadStream(f).pipe(res)}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://x');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Permissions-Policy','camera=(self), microphone=(self), display-capture=(self)');if(process.env.HTTPS==='1')res.setHeader('Strict-Transport-Security','max-age=31536000');
 if(!url.pathname.startsWith('/api/'))return serve(res,decodeURIComponent(url.pathname));
 if(req.method!=='GET'){limit('http:'+req.socket.remoteAddress,300);if(['/api/register','/api/forgot','/api/reset'].includes(url.pathname))limit(url.pathname+req.socket.remoteAddress,10,600000)}
 for(const [m,re,f] of R){if(m!==req.method)continue;const g=re.exec(url.pathname);if(!g)continue;
  if(m!=='GET'&&req.headers.origin&&req.headers.origin!==((process.env.BASE_URL||process.env.RENDER_EXTERNAL_URL)?new URL(BASE).origin:'http://'+req.headers.host))ERR('Origem inválida',403);
  const raw=await body(req);let b={};if(!(req.headers['content-type']||'').startsWith('image/')&&raw.length)try{b=JSON.parse(raw)}catch{ERR('JSON inválido')}
  const out=await f({req,res,u:auth(req),p:g.groups||{},b,raw,url});if(out!==undefined)J(res,200,out);return}
  J(res,404,{error:'Não encontrado'})}catch(e){J(res,e.c||500,{error:e.m||'Erro interno'});if(!e.c)console.error(e)}});
// ---- WebSocket (mensagens em tempo real e sinalização WebRTC)
const wss=new WebSocketServer({noServer:true,maxPayload:65536}),socks=new Map();
const send=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
function push(sid,o){const ids=new Set(q('select uid from members where sid=?',sid).map(r=>r.uid));for(const w of socks.values())if(ids.has(w.u.id)&&auth(w.req))send(w,o)}
const leaveV=ws=>{if(ws.vc){for(const w of socks.values())if(w!==ws&&w.vc===ws.vc)send(w,{t:'vleave',id:ws.id});ws.vc=0}};
server.on('upgrade',(req,sock,head)=>{let u;try{u=auth(req)}catch{sock.destroy();return}if(!u||new URL(req.url,'http://x').pathname!=='/ws'||(req.headers.origin&&req.headers.origin!==((process.env.BASE_URL||process.env.RENDER_EXTERNAL_URL)?new URL(BASE).origin:'http://'+req.headers.host))){sock.destroy();return}
 wss.handleUpgrade(req,sock,head,ws=>{ws.u=u;ws.req=req;ws.id=crypto.randomBytes(6).toString('hex');socks.set(ws.id,ws);send(ws,{t:'hello',id:ws.id});
  ws.on('message',d=>{try{onMsg(ws,JSON.parse(d))}catch(e){send(ws,{t:'error',message:e.m||'Falha ao processar a ação'});if(!e.c)console.error('WS',e)}});ws.on('close',()=>{leaveV(ws);socks.delete(ws.id)})})});
function onMsg(ws,m){
 if(!auth(ws.req)){ws.close(1008);return}limit('ws:'+ws.id,120);if(ws.vc){const c=one('select * from channels where id=?',ws.vc);if(!c||!roleOf(ws.u.id,c.sid))leaveV(ws)}
 if(m.t==='msg'){send(ws,{t:'ack',m:saveMessage(ws.u,+m.cid,m.text,m.att)})}
 else if(m.t==='vjoin'){const c=chan(m.cid);if(!roleOf(ws.u.id,c.sid)||c.type!=='voice')return;leaveV(ws);ws.vc=c.id;const peers=[];
  for(const w of socks.values())if(w!==ws&&w.vc===c.id){peers.push({id:w.id,name:w.u.display});send(w,{t:'peerjoin',id:ws.id,name:ws.u.display})}send(ws,{t:'peers',peers,cid:c.id})}
 else if(m.t==='vleave')leaveV(ws);
 else if(m.t==='sig'){const w=socks.get(m.to);if(w&&w.vc&&w.vc===ws.vc&&auth(w.req)&&roleOf(w.u.id,chan(w.vc).sid))send(w,{t:'sig',from:ws.id,name:ws.u.display,data:m.data})}}
if(process.argv.includes('--create-admin')||process.env.ADMIN_PASSWORD){const email=process.env.ADMIN_EMAIL,password=process.env.ADMIN_PASSWORD;if(!email||!password||password.length<16)throw new Error('ADMIN_EMAIL e ADMIN_PASSWORD (16+ caracteres)');if(!one('select 1 from users where email=? or username=?',email.toLowerCase(),'chatcord_admin'))run('insert into users(email,username,display,hash,admin,verified,created) values(?,?,?,?,1,1,?)',email.toLowerCase(),'chatcord_admin','Administrador',hashPw(password),now());console.log('Administrador criado');if(process.argv.includes('--create-admin'))process.exit(0)}
server.listen(PORT,()=>console.log(`Chatcord rodando em ${BASE}\nA primeira conta cadastrada vira administradora da plataforma.`));
