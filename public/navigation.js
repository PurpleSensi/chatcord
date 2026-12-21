// Chatcord mobile navigation: keep actual features accessible without stacked menus.
const settingGroups=[
 ['Sua conta',[['overview','user','Meu perfil'],['conta','shield','Conta e senha'],['sessions','mon','Sessões e dispositivos'],['priv','shield','Privacidade']]],
 ['Preferências',[['apar','palette','Tema, cores e aparência'],['voz','headphones','Voz e vídeo'],['sis','mon','Dispositivo e diagnóstico']]],
 ['Benefícios',[['prem','grid','Chatcord Premium']]],
 ['Administração',[['adm','shield','Painel da plataforma']]],
 ['Sessão',[['out','logout','Sair da conta']]]
];
function settingsShell(m){
 const menu=sec==='menu',set=$('#set');
 set.classList.toggle('settings-menu',menu);
 set.classList.toggle('settings-detail',!menu);
 set.setAttribute('aria-label','Configurações do Chatcord');
 const groups=settingGroups.map(([label,items])=>{
  const actual=items.filter(([k])=>k!=='adm'||m.admin);
  return actual.length?'<section class="setting-group"><h6>'+label+'</h6><div class="setting-items">'+actual.map(([k,icon,label])=>`<button type="button" data-setting-item data-sec="${k}" class="${sec===k?'on':''} ${k==='out'?'danger-setting':''}" ${sec===k?'aria-current="page"':''}>${ic(icon,20)}<span>${label}</span>${ic('next',16)}</button>`).join('')+'</div></section>':'';
 }).join('');
 set.innerHTML=`<header id="settings-top"><div class="settings-title">${menu?'':`<button id="settings-back" class="ib" data-sec="back" aria-label="Voltar às configurações">${ic('back',22)}</button>`}<strong>${esc(SEC[sec]||'Configurações')}</strong></div><button class="ib" id="settings-close" data-sec="x" aria-label="Fechar configurações" title="Fechar configurações">${ic('x',22)}</button></header><nav id="settings-nav" aria-label="Seções de configurações"><button class="settings-account" data-sec="overview">${av(m,m.presence)}<span><strong>${esc(m.display)}</strong><small>@${esc(m.username)}</small></span>${ic('next',16)}</button><div class="settings-search">${ic('search',19)}<input id="settings-query" type="search" placeholder="Buscar configuração" aria-label="Buscar configuração"></div>${groups}<p id="settings-empty" hidden>Nenhuma configuração encontrada.</p></nav><div id="sb" tabindex="-1"></div>`;
}
function renderProfileOverview(b,m){
 const presence=({online:'Online',away:'Ausente',busy:'Ocupado',offline:'Offline'})[m.presence]||'Online';
 b.innerHTML=`<div class="profile-overview"><div class="profile-cover" style="${m.banner?`background-image:url(${esc(m.banner)})`:`background-color:${esc(m.color||'#187f83')}`}"></div><div class="profile-main">${av(m,m.presence)}<div class="profile-identity"><h2>${esc(m.display)} ${premiumBadge(m)}</h2><span>@${esc(m.username)}</span><small>${presence}</small></div><button class="btn profile-edit" data-sec="perfil">${ic('edit',17)} Editar perfil</button>${m.status?`<div class="profile-detail"><h3>Status</h3><p>${esc(m.status)}</p></div>`:''}${m.bio?`<div class="profile-detail"><h3>Sobre mim</h3><p>${esc(m.bio)}</p></div>`:''}</div></div><div class="profile-links">${[['conta','shield','Conta e segurança'],['sessions','mon','Sessões conectadas'],['prem','grid',m.premium?'Premium ativo':'Chatcord Premium'],['priv','user','Privacidade']].map(([k,icon,label])=>`<button data-sec="${k}">${ic(icon,20)}<span>${label}</span>${ic('next',16)}</button>`).join('')}</div>`;
}
async function renderSettingsSessions(b){
 b.innerHTML='<h2>Dispositivos conectados</h2><p class="muted">Carregando sessões…</p>';
 try{
  const list=await api('GET','/evolution/sessions');
  if(!b.isConnected||sec!=='sessions')return;
  b.innerHTML='<h2>Dispositivos conectados</h2><p class="muted">Encerre os acessos que você não reconhece.</p><div class="session-list">'+list.map(s=>`<article class="session-item">${ic('mon',24)}<div><strong>${esc(s.device)}</strong><small>${s.current?'Dispositivo atual · ':''}Expira em ${new Date(s.exp).toLocaleDateString('pt-BR')}</small></div>${s.current?'<span class="session-current">Atual</span>':`<button class="btn g" data-session-revoke="${esc(s.id)}">Encerrar</button>`}</article>`).join('')+'</div>';
 }catch(e){if(b.isConnected)b.innerHTML='<h2>Dispositivos conectados</h2><p>'+esc(e.message)+'</p><button class="btn g" data-sec="sessions">Tentar novamente</button>'}
}
document.addEventListener('input',e=>{
 if(e.target.id!=='settings-query')return;
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),q=norm(e.target.value);
 let count=0;
 for(const group of document.querySelectorAll('.setting-group')){
  let n=0;for(const item of group.querySelectorAll('[data-setting-item]')){item.hidden=!norm(item.textContent).includes(q);if(!item.hidden)n++}
  group.hidden=!n;count+=n;
 }
 $('#settings-empty').hidden=count>0;
});
document.addEventListener('click',e=>{
 const item=e.target.closest('[data-session-revoke]');if(!item)return;
 modal('Encerrar sessão','<p>O outro dispositivo precisará entrar novamente. Continuar?</p>',async()=>{await api('DELETE','/evolution/sessions/'+encodeURIComponent(item.dataset.sessionRevoke));if(sec==='sessions')await renderSettingsSessions($('#sb'));toast('Sessão encerrada')},'Encerrar');
});
// Explicit exit, backdrop, keyboard and gestures all use the same close functions.
function topMobileLayer(){
 if($('#evo-dialog')?.open)return 'tools';
 if(!$('#ov').hidden)return 'modal';
 if(!$('#set').hidden)return sec==='menu'?'settings':'setting-page';
 if($('#app').classList.contains('sm'))return 'members';
 if($('#side').classList.contains('open'))return 'channels';
 if(innerWidth<=700&&homeActive&&$('#social-home').classList.contains('dm-open'))return 'private';
 return '';
}
function closeMobileLayer(layer=topMobileLayer()){
 switch(layer){
  case 'tools':$('#evo-close')?.click();break;
  case 'modal':$('#ov').hidden=true;break;
  case 'setting-page':sec='menu';drawSet();break;
  case 'settings':$('#set').hidden=true;break;
  case 'members':closeMembers();break;
  case 'channels':closeDrawer();break;
  case 'private':closePrivateChat();break;
  case 'channel-swipe':openDrawer();break;
  default:return false;
 }return true;
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&topMobileLayer()&& !$('#evo-dialog')?.open){e.preventDefault();closeMobileLayer()}
});
// Back in Android WebView and mobile browsers exits the current overlay first.
// One history entry, reused for nested screens; normal navigation resumes when clear.
let backInFlight=false;
const historyKey='chatcordPanel';
function syncPanelHistory(){
 if(innerWidth>1180||backInFlight)return;
 const active=!!topMobileLayer(),marked=history.state?.[historyKey]===true;
 if(active&&!marked)history.pushState({...history.state,[historyKey]:true},'');
 else if(!active&&marked){backInFlight=true;history.back()}
}
if(history.state?.[historyKey]){const state={...history.state};delete state[historyKey];history.replaceState(state,'')}
addEventListener('popstate',()=>{
 if(backInFlight)backInFlight=false;else if(innerWidth<=1180)closeMobileLayer();
 queueMicrotask(syncPanelHistory);
});
new MutationObserver(syncPanelHistory).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden','class','open']});
addEventListener('resize',syncPanelHistory);

let gesture=null,blockClickUntil=0;
function resetGesture(){
 if(!gesture)return;
 for(const el of gesture.elements){el.style.removeProperty('transform');el.style.removeProperty('transition')}
 gesture=null;
}
document.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'||innerWidth>1180||!e.isPrimary||e.target.closest('input, textarea, select, [contenteditable], audio, video'))return;
 let layer=topMobileLayer();let axis='x',sign=1,elements=[];
 if(layer==='members'&&e.target.closest('#mem'))elements=[$('#mem')];
 else if(layer==='channels'&&e.target.closest('#side,#rail')){elements=[$('#side'),$('#rail')];sign=-1}
 else if(innerWidth<=700&&layer==='modal'&&e.target.closest('#modal-heading')){axis='y';elements=[$('#md')]}
 else if(innerWidth<=700&&layer==='tools'&&e.target.closest('.evo-head')){axis='y';elements=[$('#evo-dialog')]}
 else if(innerWidth<=700&&['settings','setting-page'].includes(layer)&&e.target.closest('#settings-top')){elements=[$('#set')]}
 else if(innerWidth<=700&&layer==='private'&&e.target.closest('#dm-log,.dm-header')){elements=[$('.social-chat')]}
 else if(innerWidth<=700&&!layer&&!homeActive&&e.target.closest('#msgs,#mh,.voice-head')&&!e.target.closest('button,a,[data-msg-more]')){layer='channel-swipe';elements=[$('#main')]}
 if(!elements.length)return;
 resetGesture();gesture={layer,axis,sign,elements,id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),distance:0,dragging:false};
},{capture:true});
document.addEventListener('pointermove',e=>{
 const g=gesture;if(!g||e.pointerId!==g.id)return;
 const x=e.clientX-g.x,y=e.clientY-g.y,d=(g.axis==='x'?x:y)*g.sign,c=Math.abs(g.axis==='x'?y:x);
 if(!g.dragging){if(c>16&&c>Math.abs(d)){resetGesture();return}if(d<11||d<c*1.4)return;g.dragging=true}
 g.distance=Math.max(0,g.layer==='channel-swipe'?Math.min(d,130):d);
 for(const el of g.elements){el.style.transition='none';el.style.transform=`translate${g.axis.toUpperCase()}(${g.distance*g.sign}px)`}
},{capture:true});
document.addEventListener('pointerup',e=>{
 const g=gesture;if(!g||e.pointerId!==g.id)return;
 const threshold=Math.min(76,Math.max(48,g.elements[0].offsetWidth*.24)),finish=g.dragging&&(g.distance>=threshold||(g.distance>=38&&g.distance/(performance.now()-g.start)>.45));
 const layer=g.layer; if(g.dragging)blockClickUntil=performance.now()+350;resetGesture();if(finish&&(topMobileLayer()===layer||(layer==='channel-swipe'&&!topMobileLayer())))closeMobileLayer(layer);
},{capture:true});
document.addEventListener('pointercancel',resetGesture,{capture:true});
document.addEventListener('click',e=>{if(performance.now()<blockClickUntil&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation()}},{capture:true});
