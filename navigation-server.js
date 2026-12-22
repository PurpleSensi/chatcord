// Account-scoped search and read cursors. All results are restricted by current membership / friendship.
export function installNavigation({db,q,one,run,route,need,ERR,rate,roleOf,chan,now}){
 db.exec(`
 create table if not exists nav_started(uid int primary key, started bigint not null);
 create table if not exists nav_reads(uid int,cid int,read_at bigint not null,primary key(uid,cid));
 create index if not exists nav_messages_cid_created on messages(cid,created);
 `);
 const auth=(u,key,max=60)=>{const id=need(u).id;rate(id,'nav-'+key,max,60000);return id};
 const friendJoin=" join friendships f on f.a=case when d.sender<d.recipient then d.sender else d.recipient end and f.b=case when d.sender<d.recipient then d.recipient else d.sender end and f.state='accepted' ";
 const noBlock=" and not exists(select 1 from user_blocks b where (b.uid=d.sender and b.target=d.recipient) or (b.uid=d.recipient and b.target=d.sender))";
 const begin=id=>{run('insert into nav_started(uid,started) values(?,?) on conflict(uid) do nothing',id,now());return Number(one('select started from nav_started where uid=?',id).started)};
 const read=(uid,cid,at)=>run('insert into nav_reads(uid,cid,read_at) values(?,?,?) on conflict(uid,cid) do update set read_at=case when excluded.read_at>nav_reads.read_at then excluded.read_at else nav_reads.read_at end',uid,cid,at);
 route('GET','/api/navigation/search',({u,url})=>{
  const id=auth(u,'search'),s=String(url.searchParams.get('q')||'').trim().slice(0,100),type=url.searchParams.get('type')||'all';
  if(!['all','places','people','messages','files','links','pins','favorites'].includes(type))ERR('Filtro inválido');
  if(s.length<2&&!['files','links','pins','favorites'].includes(type))return {places:[],people:[],messages:[],privateMessages:[]};
  const pat='%'+s.replace(/[!%_]/g,c=>'!'+c)+'%';
  const places=['all','places'].includes(type)?q("select c.id,c.name,c.type,c.sid,s.name server from channels c join servers s on s.id=c.sid join members a on a.sid=s.id and a.uid=? where lower(c.name) like lower(?) escape '!' or lower(s.name) like lower(?) escape '!' order by s.name,c.name limit 30",id,pat,pat):[];
  const people=['all','people'].includes(type)?q("select v.id,v.display,v.username from friendships f join users v on v.id=case when f.a=? then f.b else f.a end where (f.a=? or f.b=?) and f.state='accepted' and v.suspended=0 and not exists(select 1 from user_blocks b where (b.uid=? and b.target=v.id) or (b.uid=v.id and b.target=?)) and (lower(v.display) like lower(?) escape '!' or lower(v.username) like lower(?) escape '!') order by v.display limit 25",id,id,id,id,id,pat,pat):[];
  const extra={files:" and coalesce(m.att,'')<>''",links:" and (m.text like '%https://%' or m.text like '%http://%')",pins:" and m.pinned<>0",favorites:" and exists(select 1 from evo_favorites f where f.uid=a.uid and f.mid=m.id)"}[type]||'';
  const messages=['places','people'].includes(type)?[]:q("select m.id,m.cid,m.text,m.att,m.fname,m.created,c.sid,c.name channel,s.name server,v.display from messages m join channels c on c.id=m.cid join servers s on s.id=c.sid join members a on a.sid=c.sid and a.uid=? join users v on v.id=m.uid where (lower(coalesce(m.text,'')) like lower(?) escape '!' or lower(coalesce(m.fname,'')) like lower(?) escape '!')"+extra+" order by m.created desc,m.id desc limit 30",id,pat,pat);
  const dmExtra=type==='links'?" and (d.text like '%https://%' or d.text like '%http://%')":type==='favorites'?" and exists(select 1 from dm_favorites f2 where f2.uid=? and f2.mid=d.id)":"";
  const privateMessages=['all','messages','links','favorites'].includes(type)?q("select d.id,d.text,d.created,v.id peer,v.display from direct_messages d"+friendJoin+" join users v on v.id=case when d.sender=? then d.recipient else d.sender end where (d.sender=? or d.recipient=?) and v.suspended=0"+noBlock+" and lower(d.text) like lower(?) escape '!'"+dmExtra+" order by d.created desc,d.id desc limit 30",id,id,id,pat,...(type==='favorites'?[id]:[])):[];
  return {places,people,messages,privateMessages};
 });
 route('GET','/api/navigation/activity',({u})=>{
  const id=auth(u,'activity',120),started=begin(id);
  const channels=q("select c.id,c.sid,c.name,s.name server,count(*) count,max(m.created) latest from messages m join channels c on c.id=m.cid join servers s on s.id=c.sid join members a on a.sid=c.sid and a.uid=? left join nav_reads r on r.uid=a.uid and r.cid=c.id where m.uid<>a.uid and m.created>coalesce(r.read_at,?) group by c.id,c.sid,c.name,s.name order by max(m.created) desc limit 100",id,started);
  const dms=q("select v.id,v.display,count(*) count,max(d.created) latest from direct_messages d"+friendJoin+" join users v on v.id=d.sender left join dm_reads r on r.uid=d.recipient and r.peer=d.sender where d.recipient=? and v.suspended=0 and d.created>coalesce(r.read_at,0)"+noBlock+" group by v.id,v.display order by max(d.created) desc limit 100",id);
  const requests=q("select v.id,v.display,v.username,f.created latest from friendships f join users v on v.id=f.requested_by where (f.a=? or f.b=?) and f.requested_by<>? and f.state='pending' and v.suspended=0 order by f.created desc limit 100",id,id,id);
  return {channels,dms,requests};
 });
 route('POST','/api/navigation/read',({u,b})=>{
  const id=auth(u,'read',240),cid=Number(b.cid),at=Number(b.created),c=chan(cid);
  if(!roleOf(id,c.sid))ERR('Sem acesso',403);
  if(!Number.isSafeInteger(at)||at<0||at>now())ERR('Data inválida');
  begin(id);read(id,cid,at);return {ok:true};
 });
 route('POST','/api/navigation/read-all',({u})=>{
  const id=auth(u,'read-all',10);begin(id);
  run("insert into nav_reads(uid,cid,read_at) select a.uid,c.id,max(m.created) from members a join channels c on c.sid=a.sid join messages m on m.cid=c.id where a.uid=? group by a.uid,c.id on conflict(uid,cid) do update set read_at=case when excluded.read_at>nav_reads.read_at then excluded.read_at else nav_reads.read_at end",id);
  run("insert into dm_reads(uid,peer,read_at) select d.recipient,d.sender,max(d.created) from direct_messages d"+friendJoin+" where d.recipient=?"+noBlock+" group by d.recipient,d.sender on conflict(uid,peer) do update set read_at=case when excluded.read_at>dm_reads.read_at then excluded.read_at else dm_reads.read_at end",id);
  return {ok:true};
 });
}
