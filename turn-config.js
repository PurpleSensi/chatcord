// Short-lived TURN credentials, isolated per authenticated user.
// A bounded cache avoids calling the provider on every reconnect.
export function makeTurnConfig({env=process.env, fetcher=globalThis.fetch, clock=Date.now, logger=console}={}) {
 const cache=new Map(), pending=new Map();
 let retryAt=0, lastFailure=null, failures=0;
 const DEFAULT=[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
 const isTurn=x=>(Array.isArray(x?.urls)?x.urls:[x?.urls]).some(y=>typeof y==='string'&&/^turns?:/i.test(y))&&typeof x?.username==='string'&&typeof x?.credential==='string';
 const fallback=()=>{let custom;try{const raw=JSON.parse(env.ICE_SERVERS||'null');if(Array.isArray(raw)&&raw.length&&raw.length<=8&&raw.every(x=>x&&typeof x==='object'&&(typeof x.urls==='string'||Array.isArray(x.urls))))custom=raw}catch{}
  return custom?{ice:custom,turn:custom.some(isTurn),source:'ICE_SERVERS'}:{ice:DEFAULT,turn:false,source:'STUN'}};
 const usable=(entry,minimum)=>entry&&entry.expires-clock()>minimum;
 const result=entry=>({...entry.value,ttl:Math.max(1,Math.floor((entry.expires-clock())/1000))});
 function remember(uid,entry){cache.delete(uid);cache.set(uid,entry);for(const [id,e] of cache){if(e.expires<=clock()||cache.size>256)cache.delete(id);else break}}
 const failure=(errorCode,warning,transient=false)=>({errorCode,warning,transient});
 async function request(id,secret){
  let last;
  for(let attempt=0;attempt<2;attempt++){
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),3200);
   try{
    const response=await fetcher('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(id)+'/credentials/generate-ice-servers',{
     method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({ttl:3600}),signal:ac.signal});
    if(response.ok){
     const data=await response.json();
     if(Array.isArray(data.iceServers)&&data.iceServers.some(isTurn))return {value:{ice:data.iceServers,turn:true,source:'Cloudflare'},expires:clock()+3600000};
     last=failure('TURN_INVALID_RESPONSE','A Cloudflare não retornou servidores TURN completos.');
    }else{
     const s=response.status;
     last=failure('TURN_HTTP_'+s,s===404?'Cloudflare TURN: chave não encontrada. Confira o UID da chave TURN.':s===401||s===403?'Cloudflare TURN: acesso negado. Confira o Secret da chave.':'Cloudflare TURN respondeu HTTP '+s+'.',s===429||s>=500);
     // Discard provider error response body promptly.
     await response.body?.cancel().catch(()=>{});
    }
   }catch{last=failure('TURN_NETWORK','Não foi possível consultar o provedor TURN. Tente novamente em instantes.',true)}
   finally{clearTimeout(timer)}
   if(!last.transient)break;
   if(attempt===0)await new Promise(r=>setTimeout(r,250));
  }
  return {failure:last};
 }
 return async function config(uid){
  const backup=fallback(),id=(env.TURN_KEY_ID||'').trim(),secret=(env.TURN_KEY_API_TOKEN||'').trim();
  const withFailure=f=>({...backup,errorCode:f.errorCode,warning:f.warning});
  if(Boolean(id)!==Boolean(secret))return withFailure(failure('TURN_INCOMPLETE','Configure UID e Secret da mesma chave TURN.'));
  if(!id)return {...backup,errorCode:backup.turn?null:'TURN_NOT_CONFIGURED',warning:backup.turn?'':'Sem servidor TURN. Configure as credenciais no Render.'};
  if(!/^[a-f0-9]{32}$/i.test(id))return withFailure(failure('TURN_INVALID_ID','TURN_KEY_ID deve conter o UID de 32 caracteres hexadecimais da chave TURN.'));
  const prior=cache.get(uid);
  if(usable(prior,300000)){remember(uid,prior);return result(prior)}
  if(pending.has(uid))return pending.get(uid);
  if(clock()<retryAt&&lastFailure)return usable(prior,90000)?result(prior):withFailure(lastFailure);
  if(pending.size>=4)return usable(prior,90000)?result(prior):withFailure(failure('TURN_BUSY','Configuração de rede ocupada. Tente novamente em instantes.'));
  const job=(async()=>{
   const current=await request(id,secret);
   if(current.value){remember(uid,current);failures=0;retryAt=0;lastFailure=null;return result(current)}
   lastFailure=current.failure;failures=Math.min(failures+1,4);
   retryAt=clock()+Math.min(60000,5000*2**failures);
   logger.warn('[TURN]',lastFailure.errorCode);
   if(usable(prior,90000))return result(prior);
   return withFailure(lastFailure);
  })();
  pending.set(uid,job);
  try{return await job}finally{pending.delete(uid)}
 };
}
