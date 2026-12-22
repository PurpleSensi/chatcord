// Chatcord V26: navigation tools. Preferences are scoped to the signed-in account on this device.
let navUid=0,navPrefs={},navActivity={channels:[],dms:[],requests:[]},navReadCache=new Map(),navActivityTimer,navActivityBusy=false,navSeq=0,navSearchTimer,navMode='',navResults=[],navQuery='',navType='all',navMiniHidden=false,navMiniTrack=null,navMiniCall=null;
const navIcons={bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',star:'<path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.6l6.2-.9Z"/>',folder:'<path d="M3 7V5h7l2 2h9v13H3Z"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',chevron:'<path d="m9 18 6-6-6-6"/>'};
function ni(n,size=21){return navIcons[n]?'<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+navIcons[n]+'</svg>':ic(n,size)}
function navEnsure(){
 if(!S.me||navUid===S.me.id)return;navUid=S.me.id;
 let p={};try{p=JSON.parse(localStorage.getItem('cc-nav26-'+navUid)||'{}')||{}}catch{}
 navPrefs={favorites:[],mutedChannels:[],mutedServers:[],order:[],folders:[],recent:[],collapsed:{},compact:false};
 for(const k of Object.keys(navPrefs)){if(Array.isArray(navPrefs[k])&&Array.isArray(p[k]))navPrefs[k]=p[k].slice(0,300);else if(k==='collapsed'&&p[k]&&typeof p[k]==='object')navPrefs[k]=p[k];else if(k==='compact')navPrefs[k]=p[k]===true}
 navReadCache.clear();$('#app').classList.toggle('nav-compact',navPrefs.compact);
}
function navSave(){try{localStorage.setItem('cc-nav26-'+navUid,JSON.stringify(navPrefs))}catch{}}
function navToggle(key,id){navEnsure();navPrefs[key]=navPrefs[key].includes(id)?navPrefs[key].filter(x=>x!==id):[...navPrefs[key],id];navSave();draw();navUpdateChrome()}
function navMuted(cid){navEnsure();const s=S.sv.find(x=>x.channels.some(c=>c.id===cid));return navPrefs.mutedChannels?.includes(cid)||navPrefs.mutedServers?.includes(s?.id)}
function navRemember(kind,id){navEnsure();if(!id)return;navPrefs.recent=[{kind,id},...navPrefs.recent.filter(x=>x.kind!==kind||x.id!==id)].slice(0,15);navSave()}
function navChannel(id){for(const s of S.sv){const c=s.channels.find(c=>c.id===id);if(c)return{...c,sid:s.id,server:s.name}}return null}
function navReadVisible(){if(!S.me||document.hidden||homeActive||!canChat()||!$('#set').hidden||!$('#ov').hidden||$('#nav26-dialog')?.open||$('#conversation').hidden||!S.msgs.length)return;const cid=S.cid,at=Math.max(0,...S.msgs.filter(m=>m.cid===cid).map(m=>Number(m.created)));if(!at||at<=(navReadCache.get(cid)||0))return;navReadCache.set(cid,at);api('POST','/navigation/read',{cid,created:at}).then(navScheduleActivity).catch(()=>{if(navReadCache.get(cid)===at)navReadCache.delete(cid)})}
function navScheduleActivity(){clearTimeout(navActivityTimer);navActivityTimer=setTimeout(navRefreshActivity,450)}
async function navRefreshActivity(){
 if(!S.me||document.hidden)return;if(navActivityBusy){navScheduleActivity();return}navActivityBusy=true;
 try{navActivity=await api('GET','/navigation/activity');const counts=new Map(navActivity.channels.map(x=>[Number(x.id),Number(x.count)]));for(const id of Object.keys(S.un)){if(!counts.has(Number(id)))delete S.un[id]}navUpdateChrome();if(navMode==='activity'&&$('#nav26-dialog').open)navRenderActivity()}catch{if(navMode==='activity'&&$('#nav26-dialog').open)$('#nav26-content').innerHTML='<p class="nav-empty">Não foi possível carregar a atividade. <button class="btn g" data-nav-action="activity">Tentar novamente</button></p>'}finally{navActivityBusy=false}
}
function navUpdateChrome(){
 if(!S.me)return;navEnsure();
 const global=$('#mh [data-nav-action=search]');if(global)global.hidden=!homeActive&&canChat();
 const total=navActivity.channels.filter(x=>!navMuted(Number(x.id))).reduce((n,x)=>n+Number(x.count),0)+navActivity.dms.reduce((n,x)=>n+Number(x.count),0)+navActivity.requests.length;
 for(const b of document.querySelectorAll('[data-nav-badge]')){b.hidden=!total;b.textContent=total>99?'99+':String(total)}
 const counts=new Map(navActivity.channels.map(x=>[Number(x.id),Number(x.count)]));
 for(const b of document.querySelectorAll('#chs [data-ch]')){const id=Number(b.dataset.ch),n=navMuted(id)?0:Math.max(0,counts.get(id)||0,S.un[id]||0);let badge=b.querySelector('.bg');if(n&&!badge){badge=document.createElement('b');badge.className='bg';b.append(badge)}if(badge){badge.hidden=!n;badge.textContent=n>99?'99+':String(n)}}
 for(const b of document.querySelectorAll('#rail [data-sv]')){const sv=S.sv.find(s=>s.id===Number(b.dataset.sv)),un=sv?.channels.reduce((n,c)=>n+(navMuted(c.id)?0:Math.max(0,counts.get(c.id)||0,S.un[c.id]||0)),0)||0;let dot=b.querySelector('.nav-server-unread');if(un&&!dot){dot=document.createElement('i');dot.className='nav-server-unread';dot.setAttribute('aria-label','Mensagens não lidas');b.append(dot)}if(dot)dot.hidden=!un}

 for(const b of document.querySelectorAll('#nav-bottom [data-nav-action]')){const a=b.dataset.navAction,current=a==='servers'&&!homeActive||a==='conversations'&&homeActive&&socialFilter==='conversations'||a==='friends'&&homeActive&&socialFilter!=='conversations';b.classList.toggle('selected',current);if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
}
function navOrdered(){navEnsure();return S.sv.slice().sort((a,b)=>{const pos=s=>{const i=navPrefs.order.indexOf(s.id);return i<0?10000+S.sv.indexOf(s):i};return pos(a)-pos(b)})}
function navServerButton(x){return '<button type="button" class="sv" draggable="true" data-sv="'+x.id+'" title="'+esc(x.name+(navPrefs.mutedServers.includes(x.id)?' · silenciado':''))+'" aria-label="'+esc(x.name)+'">'+(x.icon?'<img src="'+esc(x.icon)+'" alt="">':esc(x.name[0].toUpperCase()))+'</button>'}
function navRailMarkup(){
 const ordered=navOrdered(),seen=new Set(),out=[];
 for(const s of ordered){if(seen.has(s.id))continue;const f=navPrefs.folders.find(f=>Array.isArray(f.ids)&&f.ids.includes(s.id));if(!f){out.push(navServerButton(s));continue}const list=ordered.filter(x=>f.ids.includes(x.id));for(const x of list)seen.add(x.id);out.push('<button class="nav-folder" data-nav-folder="'+esc(f.id)+'" title="'+esc(f.name)+'" aria-label="'+esc(f.name)+'" aria-expanded="'+!f.closed+'">'+ni('folder',20)+'<small>'+list.length+'</small></button>');if(!f.closed)out.push('<div class="nav-folder-group">'+list.map(navServerButton).join('')+'</div>')}
 return out.join('')+'<button class="sv" id="addsv" title="Criar ou entrar" aria-label="Criar ou entrar em servidor">'+ic('plus',22)+'</button><button class="sv nav-organize" data-nav-action="organize" title="Organizar servidores" aria-label="Organizar servidores">'+ni('folder',21)+'</button>';
}
function navChannels(s){
 navEnsure();
 const item=c=>'<div class="nav-channel-row '+(navMuted(c.id)?'nav-muted':'')+'"><button class="ch '+(c.id===S.cid?'on':'')+'" data-ch="'+c.id+'">'+ic(c.type==='text'?'hash':'vol',16)+'<span style="flex:1;text-align:left">'+esc(c.name)+'</span>'+(S.un[c.id]&&!navMuted(c.id)?'<b class="bg">'+S.un[c.id]+'</b>':'')+(navPrefs.favorites.includes(c.id)?ni('star',12):'')+'</button><button class="nav-channel-more" data-nav-channel="'+c.id+'" aria-label="Opções de '+esc(c.name)+'">···</button></div>';
 const favorites=s.channels.filter(c=>navPrefs.favorites.includes(c.id));let html=favorites.length?'<div class="cat nav-favorite-heading">'+ni('star',14)+' Favoritos</div>'+favorites.map(item).join(''):'';
 for(const k of [...new Set(s.channels.map(c=>c.cat))]){const key=s.id+':'+k,closed=!!navPrefs.collapsed[key];html+='<button class="cat nav-category" data-nav-category="'+esc(key)+'" aria-expanded="'+!closed+'">'+esc(k)+ni('chevron',14)+'</button>';if(!closed)html+=s.channels.filter(c=>c.cat===k).map(c=>item(c)+(c.type==='voice'?(S.occ[c.id]||[]).map(occupant).join(''):'')).join('')}
 return html+(can('channels')?'<button class="ch" id="addch">'+ic('plus',16)+' Novo canal</button>':'');
}
function navHome(filter){openHome();socialFilter=filter;renderContacts();navUpdateChrome()}
async function navGo(kind,id,mid){
 if(kind==='dm'){navHome('conversations');openPrivateChat(id);await refreshSocial();navRemember('dm',id)}
 else if(kind==='channel'){const c=navChannel(id);if(!c)throw Error('Canal indisponível. Atualize seus servidores.');const f=navPrefs.folders.find(f=>f.ids.includes(c.sid));if(f?.closed){f.closed=false;navSave()}
  if(S.sid!==c.sid){if(!homeActive)saveDraft();leaveHome();S.sid=c.sid;S.cid=0;S.msgs=[];await loadSv(true)}await openChan(id);navRemember('channel',id)}
 else if(kind==='requests'){navHome('pending');return}
 if(mid){const el=[...document.querySelectorAll(kind==='dm'?'[data-dm-message]':'[data-msg]')].find(e=>(e.dataset.dmMessage||e.dataset.msg)===String(mid));if(el){el.scrollIntoView({block:'center'});el.classList.add('nav-highlight');setTimeout(()=>el.classList.remove('nav-highlight'),3000)}else toast('Mensagem anterior ao histórico carregado. O texto está disponível na busca.')}
}
function navOpen(mode,title){navMode=mode;const d=$('#nav26-dialog');$('#nav26-title').textContent=title;$('#nav26-content').innerHTML='';if(!d.open)d.showModal()}
function navClose(){const d=$('#nav26-dialog');if(d.open)d.close();navMode='';navSeq++;clearTimeout(navSearchTimer);navReadVisible()}
function navSearch(){
 navOpen('search','Busca geral');navQuery='';navType='all';
 $('#nav26-content').innerHTML='<label class="nav-search-input">'+ni('search')+'<input id="nav26-q" type="search" maxlength="100" placeholder="Canais, amigos, mensagens…" aria-label="Buscar em todo o Chatcord"></label><div class="nav-filters">'+[['all','Tudo'],['places','Canais'],['people','Amigos'],['messages','Mensagens'],['files','Anexos'],['links','Links'],['pins','Fixadas'],['favorites','Favoritas']].map(([k,l])=>'<button data-nav-filter="'+k+'" aria-pressed="'+(k==='all')+'">'+l+'</button>').join('')+'</div><div id="nav26-results" aria-live="polite"></div>';navRenderRecent();$('#nav26-q').focus()
}
function navResult(kind,id,title,sub,mid='',body=''){return '<button class="nav-result" data-nav-go="'+kind+'" data-nav-id="'+id+'" data-nav-mid="'+esc(mid)+'"><span class="nav-result-icon">'+ni(kind==='dm'?'chat':kind==='requests'?'users':'hash',19)+'</span><span><strong>'+esc(title)+'</strong><small>'+esc(sub||'')+'</small>'+(body?'<span class="nav-result-text">'+esc(String(body).slice(0,240))+'</span>':'')+'</span>'+ni('chevron',16)+'</button>'}
function navRenderRecent(){
 const seq=navSeq;
 const render=friends=>{if(navMode!=='search'||navSeq!==seq||!$('#nav26-results'))return;const out=[];for(const r of navPrefs.recent){if(r.kind==='channel'){const c=navChannel(r.id);if(c)out.push(navResult('channel',c.id,c.name,c.server))}else if(r.kind==='dm'){const f=friends.find(f=>f.id===r.id&&f.state==='accepted');if(f)out.push(navResult('dm',f.id,f.display,'Mensagem privada'))}}
 $('#nav26-results').innerHTML='<h3>Recentes</h3>'+(out.join('')||'<p class="nav-empty">Digite pelo menos dois caracteres para procurar. As conversas e canais visitados aparecem aqui.</p>')};
 render(socialData?.friends||[]);if(navPrefs.recent.some(r=>r.kind==='dm'))api('GET','/social').then(d=>render(d.friends)).catch(()=>{});
}
async function navRunSearch(){
 const input=$('#nav26-q');if(!input||navMode!=='search')return;const seq=++navSeq,q=input.value.trim(),type=navType;
 if(q.length<2&&!['files','links','pins','favorites'].includes(type)){navRenderRecent();return}$('#nav26-results').innerHTML='<p class="nav-empty">Buscando…</p>';
 try{const r=await api('GET','/navigation/search?q='+encodeURIComponent(q)+'&type='+type);if(seq!==navSeq||navMode!=='search')return;const parts=[['Canais',r.places.map(x=>navResult('channel',x.id,x.name,x.server))],['Amigos',r.people.map(x=>navResult('dm',x.id,x.display,'@'+x.username))],['Mensagens nos canais',r.messages.map(x=>navResult('channel',x.cid,x.channel,x.server+' · '+x.display,x.id,(x.text||'')+(x.fname?' · '+x.fname:'')))],['Mensagens privadas',r.privateMessages.map(x=>navResult('dm',x.peer,x.display,'Mensagem privada',x.id,x.text))]];
 $('#nav26-results').innerHTML=parts.filter(p=>p[1].length).map(([t,a])=>'<h3>'+t+'</h3>'+a.join('')).join('')||'<p class="nav-empty">Nenhum resultado encontrado.</p>'}catch(e){if(seq===navSeq&&navMode==='search')$('#nav26-results').textContent=e.message}
}
function navRenderActivity(){
 const n=navActivity,c=n.channels.filter(x=>!navMuted(Number(x.id))),muted=n.channels.length-c.length,rows=[...c.map(x=>({when:x.latest,html:navResult('channel',x.id,x.name,x.server+' · '+x.count+' não lida(s)')})),...n.dms.map(x=>({when:x.latest,html:navResult('dm',x.id,x.display,x.count+' mensagem(ns) não lida(s)')})),...n.requests.map(x=>({when:x.latest,html:navResult('requests',x.id,x.display,'Pedido de amizade recebido')}))].sort((a,b)=>Number(b.when)-Number(a.when));
 $('#nav26-content').innerHTML='<div class="nav-activity-heading"><span>'+rows.length+' atualização(ões)</span><button class="btn g" data-nav-action="read-all">Marcar mensagens lidas</button></div>'+(rows.map(x=>x.html).join('')||'<p class="nav-empty">Você está em dia.</p>')+(muted?'<details class="nav-muted-list"><summary>'+muted+' canal(is) silenciado(s)</summary>'+n.channels.filter(x=>navMuted(Number(x.id))).map(x=>navResult('channel',x.id,x.name,x.server+' · '+x.count+' não lida(s)')).join('')+'</details>':'');
}
function navShowActivity(){navOpen('activity','Atividade');navRenderActivity();navRefreshActivity()}
function navChannelMenu(id){const c=navChannel(id);if(!c)return;navOpen('channel','Opções de '+c.name);$('#nav26-content').innerHTML='<button class="nav-menu-row" data-nav-toggle="favorites" data-nav-id="'+id+'">'+ni('star')+(navPrefs.favorites.includes(id)?'Remover dos favoritos':'Adicionar aos favoritos')+'</button><button class="nav-menu-row" data-nav-toggle="mutedChannels" data-nav-id="'+id+'">'+ni('bell')+(navPrefs.mutedChannels.includes(id)?'Ativar notificações':'Silenciar canal')+'</button>'}
function navOrganize(){navOpen('organize','Organizar servidores');$('#nav26-content').innerHTML='<div class="nav-organize-head"><input id="nav-folder-name" maxlength="30" placeholder="Nome da pasta" aria-label="Nome da pasta"><button class="btn g" data-nav-action="new-folder">Criar pasta</button></div>'+navPrefs.folders.map(f=>'<div class="nav-folder-entry">'+ni('folder')+'<strong>'+esc(f.name)+'</strong><button class="ib" data-nav-delete-folder="'+esc(f.id)+'" aria-label="Excluir pasta '+esc(f.name)+'">'+ic('x')+'</button></div>').join('')+navOrdered().map(s=>'<div class="nav-server-row"><strong>'+esc(s.name)+'</strong><select aria-label="Pasta de '+esc(s.name)+'" data-nav-assign="'+s.id+'"><option value="">Sem pasta</option>'+navPrefs.folders.map(f=>'<option value="'+esc(f.id)+'" '+(f.ids.includes(s.id)?'selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select><div><button class="ib" data-nav-move="-1" data-nav-id="'+s.id+'" aria-label="Subir '+esc(s.name)+'">↑</button><button class="ib" data-nav-move="1" data-nav-id="'+s.id+'" aria-label="Descer '+esc(s.name)+'">↓</button><button class="ib" data-nav-toggle="mutedServers" data-nav-id="'+s.id+'" aria-label="'+(navPrefs.mutedServers.includes(s.id)?'Ativar notificações':'Silenciar servidor')+'" aria-pressed="'+navPrefs.mutedServers.includes(s.id)+'">'+ni('bell',18)+'</button></div></div>').join('')+'<label class="nav-compact-toggle"><input type="checkbox" id="nav-compact" '+(navPrefs.compact?'checked':'')+'> Modo compacto de mensagens</label>'}
function navOrder(id,target){const a=navOrdered().map(x=>x.id),i=a.indexOf(id);if(i<0||target<0||target>=a.length)return;a.splice(i,1);a.splice(target,0,id);navPrefs.order=a;navSave();draw()}
function navSyncMini(){
 const box=$('#nav-mini'),video=$('#nav-mini-video');if(!box)return;
 if(V!==navMiniCall){navMiniCall=V;navMiniHidden=false}
 const tiles=V&&!$('#callbar').hidden?[...document.querySelectorAll('#tiles .tile.video-active')]:[];
 const tile=tiles.find(t=>t.querySelector('.media-chip.screen'))||tiles[0],track=tile?.querySelector('video')?.srcObject?.getVideoTracks().find(t=>t.readyState==='live'&&!t.muted);
 if(!track||navMiniHidden){box.hidden=true;if(navMiniTrack){video.srcObject=null;navMiniTrack=null}}
 else{box.hidden=false;if(navMiniTrack!==track){video.srcObject=new MediaStream([track]);navMiniTrack=track;video.play().catch(()=>{})}$('#nav-mini-label').textContent=tile.querySelector(':scope > span')?.textContent||V.name}
 const bar=$('#callbar');if(!track)bar.querySelector('[data-nav-action=mini-toggle]')?.remove();if(track&&!bar.querySelector('[data-nav-action="mini-toggle"]'))bar.insertAdjacentHTML('beforeend','<button data-nav-action="mini-toggle" title="Janela de vídeo" aria-label="Alternar janela de vídeo">'+ni('mon',18)+'</button>');
}
function navInit(){
 navEnsure();navRefreshActivity();setInterval(()=>{if(!document.hidden){navReadVisible();navRefreshActivity()}},30000);setInterval(()=>{if(V||navMiniTrack)navSyncMini()},700);
}
$('#mh').querySelector('.mh-spacer').insertAdjacentHTML('afterend','<button class="ib nav-header" data-nav-action="search" title="Busca geral (Ctrl+K)" aria-label="Busca geral">'+ni('search')+'</button><button class="ib nav-header" data-nav-action="activity" title="Atividade" aria-label="Atividade">'+ni('bell')+'<b class="nav-badge" data-nav-badge hidden></b></button>');
$('#main').insertAdjacentHTML('beforeend','<nav id="nav-bottom" aria-label="Navegação principal">'+[['servers','grid','Servidores'],['conversations','chat','Conversas'],['friends','users','Amigos'],['activity','bell','Atividade'],['profile','profile','Perfil']].map(([k,i,l])=>'<button data-nav-action="'+k+'">'+ni(i)+'<span>'+l+'</span>'+(k==='activity'?'<b class="nav-badge" data-nav-badge hidden></b>':'')+'</button>').join('')+'</nav>');
document.body.insertAdjacentHTML('beforeend','<dialog id="nav26-dialog" aria-labelledby="nav26-title"><header><h2 id="nav26-title"></h2><button class="ib" data-nav-action="close" aria-label="Fechar">'+ic('x')+'</button></header><div id="nav26-content"></div></dialog><aside id="nav-mini" aria-label="Janela de vídeo da chamada" hidden><video id="nav-mini-video" muted autoplay playsinline></video><div><button data-return id="nav-mini-label" aria-label="Voltar à chamada"></button><button class="ib" data-nav-action="mini-toggle" aria-label="Ocultar vídeo">'+ic('x',16)+'</button></div></aside>');
$('#nav26-dialog').addEventListener('cancel',e=>{e.preventDefault();navClose()});
$('#nav26-dialog').addEventListener('click',e=>{if(e.target===$('#nav26-dialog'))navClose()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){navReadVisible();navScheduleActivity()}});
document.addEventListener('keydown',e=>{if(S.me&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();navSearch()}});
document.addEventListener('input',e=>{if(e.target.id==='nav26-q'){navSeq++;clearTimeout(navSearchTimer);navSearchTimer=setTimeout(navRunSearch,300)}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.navAssign){const id=Number(t.dataset.navAssign);for(const f of navPrefs.folders){f.ids=f.ids.filter(x=>x!==id);if(f.id===t.value)f.ids.push(id)}navSave();draw();navOrganize()}if(t.id==='nav-compact'){navPrefs.compact=t.checked;navSave();$('#app').classList.toggle('nav-compact',t.checked)}});
document.addEventListener('click',async e=>{
 const entry=e.target.closest('.contact-entry');if(entry&&socialFilter==='conversations'&&!e.target.closest('button')){entry.querySelector('[data-dm-peer]')?.click();return}
 const b=e.target.closest('button');if(!b||!S.me)return;try{
 if(b.dataset.navAction){const a=b.dataset.navAction;
 if(a==='close')navClose();else if(a==='search'){$('#ov').hidden=true;navSearch();}else if(a==='activity')navShowActivity();else if(a==='servers'){openDrawer()}else if(a==='conversations')navHome('conversations');else if(a==='friends')navHome('friends');else if(a==='profile')openSet('overview');else if(a==='organize')navOrganize();else if(a==='mini-toggle'){navMiniHidden=!navMiniHidden;navSyncMini()}else if(a==='read-all'){b.disabled=true;try{await api('POST','/navigation/read-all');await navRefreshActivity();if(homeActive)refreshSocial().catch(()=>{})}finally{b.disabled=false}}else if(a==='new-folder'){const name=$('#nav-folder-name').value.trim();if(!name)return;if(navPrefs.folders.length>=30)throw Error('Limite de 30 pastas.');navPrefs.folders.push({id:'f'+Date.now(),name,ids:[],closed:false});navSave();draw();navOrganize()}}
 if(b.dataset.navFilter){navType=b.dataset.navFilter;for(const x of document.querySelectorAll('[data-nav-filter]'))x.setAttribute('aria-pressed',String(x===b));navRunSearch()}
 if(b.dataset.navGo){const kind=b.dataset.navGo,id=Number(b.dataset.navId),mid=b.dataset.navMid;navClose();await navGo(kind,id,mid)}
 if(b.dataset.navCategory){const k=b.dataset.navCategory;navPrefs.collapsed[k]=!navPrefs.collapsed[k];navSave();draw()}
 if(b.dataset.navChannel)navChannelMenu(Number(b.dataset.navChannel));
 if(b.dataset.navToggle){navToggle(b.dataset.navToggle,Number(b.dataset.navId));if(navMode==='organize')navOrganize();else navClose()}
 if(b.dataset.navFolder){const f=navPrefs.folders.find(x=>x.id===b.dataset.navFolder);if(f){f.closed=!f.closed;navSave();draw()}}
 if(b.dataset.navDeleteFolder){navPrefs.folders=navPrefs.folders.filter(f=>f.id!==b.dataset.navDeleteFolder);navSave();draw();navOrganize()}
 if(b.dataset.navMove){const id=Number(b.dataset.navId);navOrder(id,navOrdered().findIndex(x=>x.id===id)+Number(b.dataset.navMove));navOrganize()}
 }catch(err){toast(err.message)}
});
let navDragging=0;
$('#rail').addEventListener('dragstart',e=>{const b=e.target.closest('[data-sv]');if(b){navDragging=Number(b.dataset.sv);e.dataTransfer.setData('text/plain',String(navDragging));e.dataTransfer.effectAllowed='move'}});
$('#rail').addEventListener('dragover',e=>{if(navDragging&&e.target.closest('[data-sv]')){e.preventDefault();e.dataTransfer.dropEffect='move'}});
$('#rail').addEventListener('drop',e=>{const b=e.target.closest('[data-sv]');if(navDragging&&b){e.preventDefault();e.stopPropagation();navOrder(navDragging,navOrdered().findIndex(x=>x.id===Number(b.dataset.sv)));navDragging=0}});
$('#rail').addEventListener('dragend',()=>navDragging=0);
document.addEventListener('contextmenu',e=>{const b=e.target.closest('[data-ch]');if(b){e.preventDefault();navChannelMenu(Number(b.dataset.ch))}});
// Long press is an alternative to the visible options button, without intercepting scrolling.
let navHold=null,navSuppressClick=0;
function navCancelHold(){if(navHold)clearTimeout(navHold.timer);navHold=null}
document.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')return;const b=e.target.closest('[data-ch]');if(!b)return;navCancelHold();
 const state={x:e.clientX,y:e.clientY,id:Number(b.dataset.ch),timer:0};
 state.timer=setTimeout(()=>{if(navHold!==state||!b.isConnected)return;navSuppressClick=Date.now()+700;navCancelHold();navChannelMenu(state.id)},550);navHold=state;
},{passive:true});
document.addEventListener('pointermove',e=>{if(navHold&&Math.hypot(e.clientX-navHold.x,e.clientY-navHold.y)>12)navCancelHold()},{passive:true});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,navCancelHold,{passive:true});
document.addEventListener('click',e=>{if(Date.now()<navSuppressClick&&e.target.closest('[data-ch]')){e.preventDefault();e.stopImmediatePropagation()}},true);
