// Chatcord 16 — call controls, channel tools and drafts.
let joining=false;
const drafts=new Map();
const canChat=()=>!!S.cid&&(chn()?.type==='text'||V?.cid===S.cid);
function saveDraft(){
 if(!canChat())return;
 const text=$('#txt').value;
 if(text)drafts.set(S.cid,text);else drafts.delete(S.cid)
}
function restoreDraft(){ $('#txt').value=drafts.get(S.cid)||'' }
function occupant(o){
 return `<div class="vu"><span>${esc(o.name)}</span>${o.hand?'✋':o.deaf?ic('headphones',14):o.muted?ic('micoff',14):''}${o.cam?ic('cam',15):''}${o.screen?'<b>AO VIVO</b>':''}</div>`
}
function syncPanels(){
 const voice=!!V&&V.cid===S.cid,chat=!!(voice&&V.chat);
 $('#workspace').classList.toggle('split',chat);
 $('#conversation').hidden=voice&&!chat;
 $('#chat-title').hidden=!chat;
 $('#chat-toggle').hidden=!voice||homeActive;
 $('#chat-toggle').setAttribute('aria-pressed',String(chat));
 $('#chat-toggle').innerHTML=ic('chat',20)+(voice&&V.unread?`<b class="bg">${V.unread}</b>`:'');
 $('#search').hidden=homeActive||!canChat();
 $('#callbar').hidden=!V||(voice&&!homeActive);
 $('#voice-panel').hidden=!V;
 $('#user-voice-controls').hidden=!V;
 $('#ty').hidden=!canChat();
 if(!canChat())$('#rp').hidden=true;
 if(V)syncCall();
 navSyncMini();
}
function toggleChat(open){
 if(!V||V.cid!==S.cid)return;
 V.chat=open;V.unread=0;syncPanels();
 if(open){$('#msgs').scrollTop=1e9;loadMsgs().catch(e=>toast(e.message))}
}
function sendFlags(){
 if(!V)return;
 const flags={t:'vflags',hand:!!V.hand,muted:V.muted||V.deafened||(pref.ptt&&!V.pttHeld),deaf:V.deafened,cam:!!V.cam,screen:!!V.scr};
 const key=myId+JSON.stringify(flags);
 if(key!==V.flags&&wsend(flags))V.flags=key
}
function elapsed(){
 if(!V)return '';
 const total=Math.floor((Date.now()-V.started)/1000);
 return [Math.floor(total/60),total%60].map(v=>String(v).padStart(2,'0')).join(':')
}
function syncCall(){
 if(!V)return;
 const others=Object.values(V.pcs).filter(p=>!p.screenOnly);
 const count=others.filter(p=>p.pc.connectionState==='connected').length;
 const status=V.reconnecting?'Reconectando':others.length===0?'Aguardando companhia':count===others.length?'Voz conectada':count?'Conexão parcial':'Conectando';
 const live=!!V.scr||nativeShareActive;syncMotionPrefs();
 const quality=$('#connection');
 quality.textContent=elapsed();quality.title=status+' · Ver detalhes';
 quality.classList.toggle('pending',V.reconnecting||count!==others.length);
 const sub=$('.voice-head .call-help');
 const total=new Set(others.map(p=>p.uid)).size+1;
 if(sub)sub.textContent=status+' · '+total+(total===1?' pessoa':' pessoas');
 const line=$('#share-line');
 line.hidden=!V.scr&&nativePhase==='stopped';
 line.textContent=V.scr?'Você está compartilhando sua tela · '+ChatcordQuality.config(modeFor(V)).label:nativeMessage;
 const panel=$('#voice-panel');
 panel.hidden=false;
 const userControls=$('#user-voice-controls');userControls.hidden=false;
 userControls.innerHTML=`<button data-quick="vm" aria-label="Microfone" title="Microfone">${ic(V.muted||V.deafened?'micoff':'mic',18)}</button><button data-quick="vd" aria-label="Áudio" title="Áudio">${ic('headphones',18)}</button>`;
 panel.innerHTML=`<div class="vp-head"><button data-return class="vp-status" title="Voltar à chamada"><strong>${esc(status)}</strong><small>${esc(V.name)}</small></button><button data-quick="vl" title="Desconectar" aria-label="Desconectar">${ic('phone',18)}</button></div><div class="vp-actions"><button data-quick="vc" aria-label="Câmera" title="Câmera">${ic('cam',19)}</button><button data-quick="vs" aria-label="Compartilhar tela" title="Compartilhar tela">${ic('mon',19)}</button><button data-quick="vm" aria-label="Microfone" title="Microfone">${ic(V.muted||V.deafened?'micoff':'mic',19)}</button><button data-quick="vd" aria-label="Áudio" title="Áudio">${ic('headphones',19)}</button></div>`;
 const bar=$('#callbar');
 if(!bar.hidden){
  bar.innerHTML=`<button data-return><i></i><strong>${esc(V.name)}</strong> <small>${live?'Transmitindo':status}</small></button>
  ${live?'<button data-quick="vs" title="Parar transmissão">'+ic('mon')+'</button>':''}
  <button data-quick="vm" title="Microfone">${ic(V.muted||V.deafened?'micoff':'mic')}</button>
  <button data-quick="vd" title="Áudio" aria-pressed="${V.deafened}">${ic('headphones')}</button>
  <button data-quick="vl" title="Sair da chamada">${ic('phone')}</button>`;
 }
}
setInterval(()=>{if(V)$('#connection').textContent=elapsed()},1000)
function syncAudio(){
 if(!V)return;
 applyVoiceGate();
 for(const tile of document.querySelectorAll('.tile[data-p]')){
  const a=tile.querySelector('audio');
  a.muted=V.deafened;a.volume=Math.max(0,Math.min(1,(V.vol[tile.dataset.p]??1)*(pref.vol??1)));
 }
 ctl()
}
function toggleDeaf(){
 if(!V)return;
 V.deafened=!V.deafened;
 syncAudio();
 toast(V.deafened?'Escuta e microfone desligados':V.muted?'Som ligado. Microfone continua mudo.':'Som e microfone ligados')
}
async function toggleMic(){
 const call=V;if(!call||call.requestMic)return;
 if(call.deafened){call.deafened=false;call.muted=false}else call.muted=!call.muted;
 if(!call.muted&&!call.loc.getAudioTracks().some(t=>t.readyState==='live')){
  call.requestMic=true;
  try{
   const media=await navigator.mediaDevices.getUserMedia({audio:mic()});
   if(V!==call){media.getTracks().forEach(t=>t.stop());return}
   const track=media.getAudioTracks()[0];call.loc.addTrack(track);applyVoiceGate();addTr(call.loc,track);
   tile('me',call.loc,S.me.display+' (você)',true)
  }catch(e){call.muted=true;toast(callError(e))}finally{call.requestMic=false}
 }
 if(V===call)syncAudio()
}
async function toggleCamera(){
 const call=V;if(!call||call.cameraBusy)return;
 call.cameraBusy=true;
 try{
  if(call.cam){
   for(const t of call.cam.getTracks()){rmTr(t);call.loc.removeTrack(t);t.stop()}
   call.cam=null;
  }else{
   const stream=await navigator.mediaDevices.getUserMedia({video:{...(pref.cam?{deviceId:{exact:pref.cam}}:{facingMode:'user'}),width:{ideal:960},height:{ideal:540},frameRate:{ideal:24,max:30}}});
   if(V!==call){stream.getTracks().forEach(t=>t.stop());return}
   call.cam=stream;
   for(const t of stream.getTracks()){
    call.loc.addTrack(t);addTr(call.loc,t);
    t.onended=()=>{if(V===call&&call.cam===stream)toggleCamera()}
   }
  }
  tile('me',call.loc,S.me.display+' (você)',true);sendMediaState();ctl()
 }catch(e){toast(callError(e))}finally{call.cameraBusy=false}
}
function stopNative(){
 if(nativePhase!=='stopped')nativeBridgeSend('share-stop',V?.cid);
 nativeShareActive=false;nativePhase='stopped';nativeMessage='';if(V){ctl();retune()}
}
function stopDisplay(){
 if(!V?.scr)return;
 const s=V.scr;V.scr=null;
 for(const track of s.getTracks()){track.onended=null;rmTr(track);track.stop()}
 const d=$('.tile[data-s="scr"]');
 if(d&&document.pictureInPictureElement===d.querySelector('video'))document.exitPictureInPicture().catch(()=>{});
 if(d&&document.fullscreenElement===d)document.exitFullscreen().catch(()=>{});
 d?.remove();sendMediaState();ctl()
}
function chooseDisplay(){
 const call=V;
 if(!call||call.picking||call.reconnecting)return;
 const android=nativeBridge();
 const modes=qualityChoices(android);
 const current=selectedMode(android);
 modal('Transmitir tela',`<p class="muted">Sala · ${esc(call.name)}</p>
 ${qualityRadios(modes,current)}
 ${android?'<p class="muted">O Android transmite a imagem, não o áudio interno do aparelho.</p>':'<label class="muted"><input type="checkbox" id="evo-share-audio"> Compartilhar áudio do sistema/aba (quando suportado)</label>'}
 <p class="muted">Todos que entrarem na sala poderão assistir. Feche informações privadas antes de iniciar.</p>`,
 ()=>{
  if(V!==call||call.picking)return;
  const q=$('#md [name=quality]:checked').value;
  if(android){
   pref.mobileShare=q;applyPref();nativePhase='permission';nativeMessage='Aguardando autorização do Android…';ctl();
   if(!nativeBridgeSend('share-start',call.cid,q))stopNative();
  }else{
   pref.shareMode=q;call.shareMode=q;pref.q=motion.config(q).height;applyPref();startDisplay(call,!!document.getElementById("evo-share-audio")?.checked)
  }
 },'Continuar')
}
async function startDisplay(call,shareAudio=false){
 call.picking=true;
 try{
  const p=motion.config(modeFor(call)),fps=CAP.touch?Math.min(30,p.fps):p.fps;
  const s=await navigator.mediaDevices.getDisplayMedia({video:{height:{ideal:p.height,max:p.height},frameRate:{ideal:fps,max:fps}},audio:shareAudio});
  if(V!==call||call.reconnecting){s.getTracks().forEach(t=>t.stop());return}
  if(shareAudio&&!s.getAudioTracks().length)toast("A fonte escolhida não ofereceu áudio. Transmitindo somente a imagem.");
  call.scr=s;const screenTrack=s.getVideoTracks()[0];try{screenTrack.contentHint=p.hint}catch{};s.getTracks().forEach(t=>addTr(s,t));
  tile('scr',s,'Tela de '+S.me.display,true);
  s.getVideoTracks()[0].onended=()=>{if(V===call&&call.scr===s)stopDisplay()};
  sendMediaState();ctl()
 }catch(e){if(V===call&&call.scr)stopDisplay();toast(e.name==='NotAllowedError'?'Compartilhamento cancelado ou sem permissão.':callError(e))}
 finally{call.picking=false}
}
function listDialog(title,body){
 modal(title,body,()=>{},'Fechar');$('#mc').hidden=true
}
async function showPins(){
 const cid=S.cid,ms=await api('GET','/channels/'+cid+'/pins');
 if(cid!==S.cid)return;
 listDialog('Mensagens fixadas',`<div class="results">${ms.map(m=>`<article><b>${esc(m.display)}</b><p>${linkify(m.text||m.fname)}</p>${m.att?`<a href="${esc(m.att)}" download>Abrir anexo</a>`:''}
 ${can('delete_msg')?`<button class="btn g" data-unpin="${m.id}">Desafixar</button>`:''}</article>`).join('')||'<p class="muted">Nada fixado neste canal.</p>'}</div>`)
}
let searchSequence=0,searchKind='all',searchNext=null,searchQuery='';
function searchChannel(kind='all'){
 if(!canChat()||homeActive)return;
 searchKind=kind;searchQuery='';searchNext=null;
 listDialog('Pesquisar no canal',`<button class="btn g nav-switch-search" data-nav-action="search">${ic('search',16)} Busca geral</button><form id="channel-search-form" class="channel-search-form"><input id="query" type="search" maxlength="100" placeholder="Mensagem, pessoa ou arquivo" aria-label="Pesquisar"><button class="btn" type="submit">${ic('search',16)} Buscar</button></form><nav class="channel-search-tabs" aria-label="Filtrar pesquisa">${[['all','Mensagens'],['files','Anexos'],['pins','Fixadas']].map(([k,label])=>`<button data-search-kind="${k}" type="button">${label}</button>`).join('')}</nav><div class="results" id="matches" aria-live="polite"></div><button id="channel-search-more" class="btn g" type="button" hidden>Ver mais resultados</button>`);
 $('#query').value=searchQuery;runChannelSearch();
}
async function runChannelSearch(more=false){
 const cid=S.cid,results=$('#matches'),token=++searchSequence;if(!results)return;
 if(!more){searchQuery=$('#query').value.trim();searchNext=null;results.textContent='Buscando…'}
 const kind=searchKind,before=more?searchNext:null;
 for(const b of document.querySelectorAll('[data-search-kind]')){b.classList.toggle('on',b.dataset.searchKind===kind);b.setAttribute('aria-pressed',String(b.dataset.searchKind===kind))}
 $('#channel-search-more').hidden=true;
 try{
  const params=new URLSearchParams({kind,q:searchQuery});if(before)params.set('before',before);
  const data=await api('GET','/channels/'+cid+'/search?'+params);
  if(token!==searchSequence||!results.isConnected||$('#ov').hidden||cid!==S.cid||homeActive)return;
  const html=data.items.map(m=>`<article class="channel-search-hit"><div class="search-hit-author">${av(m)}<div><b>${esc(m.display)}</b><small>${new Date(m.created).toLocaleString('pt-BR')}${m.pinned?' · Fixada':''}</small></div></div>${m.text?`<p>${linkify(m.text)}</p>`:''}${m.att?`<a class="fc" href="${esc(m.att)}" download="${esc(m.fname||'arquivo')}">${ic('file',17)} ${esc(m.fname||'Abrir anexo')}</a>`:''}<div class="search-hit-actions">${S.msgs.some(x=>x.id===m.id)?`<button class="btn g" data-jump="${m.id}">Ir à mensagem</button>`:''}${m.pinned&&can('delete_msg')?`<button class="btn g" data-search-unpin="${m.id}">Desafixar</button>`:''}</div></article>`).join('');
  if(more)results.insertAdjacentHTML('beforeend',html);else results.innerHTML=html||'<p class="muted">Nenhum resultado encontrado.</p>';
  searchNext=data.next;$('#channel-search-more').hidden=!searchNext;
 }catch(e){if(token===searchSequence&&results.isConnected)results.textContent=e.message}
}
document.addEventListener('submit',e=>{if(e.target.id==='channel-search-form'){e.preventDefault();runChannelSearch()}});
document.addEventListener('click',async e=>{
 const kind=e.target.closest('[data-search-kind]'),unpin=e.target.closest('[data-search-unpin]');
 if(kind){searchKind=kind.dataset.searchKind;runChannelSearch()}
 if(e.target.closest('#channel-search-more'))runChannelSearch(true);
 if(unpin){try{await api('PATCH','/messages/'+unpin.dataset.searchUnpin+'/pin',{pinned:false});toast('Mensagem desafixada');runChannelSearch()}catch(err){toast(err.message)}}
});
function connectionPanel(){
 if(!V)return;
 const peers=Object.values(V.pcs);
 const names={connected:'Conectado',new:'Preparando',connecting:'Conectando',failed:'Falha na rede',disconnected:'Reconectando',closed:'Encerrado'};
 listDialog('Detalhes da chamada',`<p class="muted">${esc(V.name)} · ${elapsed()}</p>
 <div class="results"><article><b>Rede</b><p>${ICE_INFO.turn?'TURN disponível':'Sem retransmissor TURN'} · ${esc(ICE_INFO.source||'direta')}</p></article>
 ${peers.map(p=>`<article><b>${esc(p.name)}${p.screenOnly?' · Tela':''}</b><p>${esc(names[p.pc.connectionState]||'Aguardando')}</p></article>`).join('')}</div>`)
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const d=btn.dataset;
 try{
  if(btn.id==='chat-toggle')toggleChat(!V?.chat);
  if(btn.id==='close-chat')toggleChat(false);
  if(btn.id==='connection')connectionPanel();
  if(btn.id==='react'&&V){
   listDialog('Na chamada',`<div class="reactions">${['👏','🔥','💜','👍','😂','🎉'].map(icon=>`<button data-react="${icon}">${icon}</button>`).join('')}</div><button class="btn g" id="hand">✋ ${V.hand?'Abaixar a mão':'Levantar a mão'}</button>`)
  }
  if(d.react&&V){wsend({t:'react',emoji:d.react});$('#ov').hidden=true}
  if(btn.id==='hand'&&V){V.hand=!V.hand;sendFlags();$('#ov').hidden=true}
  if(btn.id==='search')searchChannel();
  
  if(d.pin||d.unpin){
   const id=+(d.pin||d.unpin),pinned=!d.unpin&&!S.msgs.find(m=>m.id===id)?.pinned;
   await api('PATCH','/messages/'+id+'/pin',{pinned});
   toast(pinned?'Mensagem fixada':'Mensagem desafixada');if(d.unpin)await showPins()
  }
  if(d.jump){
   $('#ov').hidden=true;
   if(V&&S.cid===V.cid&&!V.chat){V.chat=true;V.unread=0;syncPanels()}
   const msg=document.querySelector(`[data-msg="${Number(d.jump)}"]`);
   if(msg){msg.scrollIntoView({block:'center'});msg.classList.add('jumped');setTimeout(()=>msg.classList.remove('jumped'),2000)}
  }
  if(d.quick)document.getElementById(d.quick)?.click();
  if(btn.hasAttribute('data-return')&&V){
   const call=V;if(S.sid!==call.sid){saveDraft();S.sid=call.sid;S.cid=0;await loadSv();restoreDraft()}
   if(V===call)await openChan(call.cid)
  }
 }catch(e){toast(e.message)}
});
window.addEventListener('pagehide',()=>{if(V)vleave()});
document.addEventListener('click',e=>{
 const item=e.target.closest('.m');
 document.querySelectorAll('.m.actions').forEach(m=>m.classList.remove('actions'));
 if(item&&!e.target.closest('button,a,img'))item.classList.add('actions')
});
function showHands(people){
 const queue=people.filter(p=>p.hand).sort((a,b)=>a.hand-b.hand);
 const hands=$('#hands');
 hands.hidden=queue.length===0;
 hands.textContent='✋ '+queue.map(p=>p.name).join(' · ');
 hands.title=hands.textContent;
}
function showReaction(m){
 const bubble=document.createElement('span');
 bubble.textContent=m.emoji+' '+m.name;
 const layer=$('#burst');
 if(layer.children.length>=3)layer.firstChild.remove();
 layer.append(bubble);
 setTimeout(()=>bubble.remove(),2800)
}
