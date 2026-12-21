// Community home and direct messages. Independent of the account settings.
const CHAT_EMOJI=['👍','❤️','😂','🔥','🎉','👀','💯','🙌'];
function reactionHTML(m){return m.reactions?.length?`<div class="message-reactions">${m.reactions.map(r=>`<button type="button" class="reaction-chip ${r.mine?'chosen':''}" data-reaction="${esc(r.emoji)}" data-reaction-id="${m.id}" aria-pressed="${!!r.mine}">${esc(r.emoji)} <span>${Number(r.count)}</span></button>`).join('')}</div>`:''}
async function refreshChannelReactions(){const cid=S.cid,ms=await api('GET','/channels/'+cid+'/messages');if(cid!==S.cid||!canChat())return;const reactions=new Map(ms.map(m=>[m.id,m.reactions]));for(const m of S.msgs)if(reactions.has(m.id))m.reactions=reactions.get(m.id);drawMsgs(true)}
let homeActive=false,socialPeer=0,socialSequence=0,socialFilter='friends',socialData=null;
const privateDrafts=new Map();
// Keep the home button and server buttons alive during presence/call updates.
let railSignature='';
function drawRail(){
 const rail=$('#rail'),signature=JSON.stringify(S.sv.map(x=>[x.id,x.name,x.icon]));
 if(!$('#social-open')||signature!==railSignature){
  const prior=rail.scrollTop,existing=$('#social-open')||document.createElement('button');
  existing.type='button';existing.className='sv home-button';existing.id='social-open';existing.title='Conversas e amigos';existing.setAttribute('aria-label','Conversas e amigos');
  if(!existing.firstChild)existing.innerHTML='<img src="/icon-192.png" alt="">';
  rail.replaceChildren(existing);
  rail.insertAdjacentHTML('beforeend',S.sv.map(x=>`<button type="button" class="sv" data-sv="${x.id}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${x.icon?`<img src="${esc(x.icon)}" alt="">`:esc(x.name[0].toUpperCase())}</button>`).join('')+`<button type="button" class="sv" id="addsv" title="Criar ou entrar" aria-label="Criar ou entrar em servidor">${ic('plus',22)}</button>`);rail.scrollTop=prior;railSignature=signature;
 }
 for(const button of rail.querySelectorAll('.sv')){const active=button.id==='social-open'?homeActive:!homeActive&&Number(button.dataset.sv)===S.sid;button.classList.toggle('on',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')}
}
function syncHomeChrome(){
 $('#app').classList.toggle('home-active',homeActive);
 $('#social-home').hidden=!homeActive;
 $('#workspace').hidden=homeActive;
 $('#home-side-title').hidden=!homeActive;
 $('#sh').hidden=homeActive;
 $('#chs').hidden=homeActive;
 $('#server-actions').hidden=homeActive||!cur();
 $('#home-nav').hidden=!homeActive;
 $('#bmem').hidden=homeActive;
 $('#search').hidden=homeActive||!canChat();
 if(homeActive){$('#mt').textContent='Conversas';closeMembers()}
}
function openHome(){
 const wasHome=homeActive;savePrivateDraft();
 if(!wasHome){saveDraft();homeActive=true;socialPeer=0;socialFilter='friends';socialUI($('#social-home'))}
 else {socialPeer=0;socialFilter='friends';$('#contact-search').value='';socialSequence++;$('#social-home').classList.remove('dm-open');renderContacts()}
 closeDrawer();closeMembers();$('#set').hidden=true;draw();refreshSocial().catch(e=>{const contacts=$('#social-contacts');if(homeActive&&contacts){contacts.textContent=e.message;const retry=document.createElement('button');retry.className='btn g';retry.textContent='Tentar novamente';retry.onclick=()=>openHome();contacts.append(retry)}})
}
function savePrivateDraft(){if(socialPeer&&$('#dm-text'))privateDrafts.set(socialPeer,$('#dm-text').value)}
function leaveHome(){
 if(!homeActive)return;
 savePrivateDraft();homeActive=false;socialSequence++;$('#social-home').classList.remove('dm-open');syncHomeChrome();
}
function openPrivateChat(id){
 savePrivateDraft();const old=socialPeer;socialPeer=id;renderContacts();
 if(old!==id&&$('#dm-text'))$('#dm-text').value=privateDrafts.get(id)||'';
 $('#social-home').classList.add('dm-open');
}
function closePrivateChat(){
 savePrivateDraft();socialPeer=0;socialSequence++;$('#social-home').classList.remove('dm-open');renderContacts();refreshSocial().catch(e=>toast(e.message))
}
const filters=[['friends','users','Amigos'],['pending','chat','Pedidos'],['add','plus','Adicionar amigo'],['blocked','shield','Bloqueados']];
function socialUI(b){
 b.classList.remove('dm-open');
 $('#home-nav').innerHTML=`<button class="ch" data-evo-launch="personal">${ic('grid',18)}<span>Ferramentas pessoais</span></button>`;
 b.innerHTML=`<div class="social-grid"><section class="social-list"><header class="social-heading"><h2>Amigos</h2><button class="btn" data-home-filter="add">${ic('plus',17)} Adicionar</button></header><nav class="social-tabs" aria-label="Lista de amigos">${filters.filter(f=>f[0]!=='add').map(([k,icon,label])=>`<button data-home-filter="${k}">${label}<span data-home-count="${k}"></span></button>`).join('')}</nav><div class="contact-search" id="contact-search-wrap">${ic('search',17)}<input id="contact-search" type="search" placeholder="Buscar pessoas" aria-label="Buscar pessoas"></div><div id="social-add" hidden><h3>Adicionar amigo</h3><form id="friend-request" class="inline-form"><input id="friend-name" aria-label="Nome de usuário" placeholder="@nome de usuário" maxlength="33" required><button class="btn" type="submit">Enviar pedido</button></form></div><div id="social-contacts" aria-live="polite">Carregando…</div><div id="social-blocked" hidden></div></section><section class="social-chat"><header class="dm-header"><button id="dm-back" class="ib" aria-label="Voltar para amigos">${ic('back',22)}</button><div id="dm-avatar"></div><h3 id="dm-title">Mensagens privadas</h3></header><div id="dm-log" role="log" aria-live="polite"><p class="muted">Selecione um amigo para conversar.</p></div><form id="dm-compose" class="inline-form" hidden><input id="dm-text" aria-label="Mensagem privada" maxlength="2000" placeholder="Escreva uma mensagem" required><button class="ib xp-expression-button" type="button" data-expression-picker="dm-text" aria-label="Emojis e figurinhas">☺</button><button class="btn" type="submit">Enviar</button></form></section></div>`;
 socialData=null;renderContacts();
}
const socialButton=(id,action,label)=>`<button type="button" class="btn g" data-social-id="${id}" data-social-action="${action}">${label}</button>`;
function renderContacts(){
 if(!homeActive||!$('#social-contacts'))return;
 for(const b of document.querySelectorAll('[data-home-filter]')){const selected=b.dataset.homeFilter===socialFilter;b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected))}
 $('#social-add').hidden=socialFilter!=='add';$('#contact-search-wrap').hidden=socialFilter==='add';
 $('#social-blocked').hidden=socialFilter!=='blocked';
 $('#social-contacts').hidden=['add','blocked'].includes(socialFilter);
 if(!socialData)return;
 const {friends,blocked}=socialData,accepted=friends.filter(f=>f.state==='accepted'),pending=friends.filter(f=>f.state!=='accepted');
 for(const [k,n] of [['friends',accepted.length],['pending',pending.length],['blocked',blocked.length]]){const count=$('[data-home-count="'+k+'"]');if(count)count.textContent=n?' '+n:''}
 const query=$('#contact-search').value.trim().toLocaleLowerCase().replace(/^@/,'');const matches=f=>!query||[f.display,f.username].some(v=>String(v||'').toLocaleLowerCase().includes(query));const list=(socialFilter==='pending'?pending:accepted.slice().sort((a,b)=>(b.last?.created||0)-(a.last?.created||0))).filter(matches);
 $('#social-contacts').innerHTML=list.map(f=>`<article class="contact-entry ${socialPeer===f.id?'selected':''}"><div class="contact-name">${av(f,f.presence)}<div><strong>${esc(f.display)} ${premiumBadge(f)}</strong><small>@${esc(f.username)}${f.unread?' · <span class="xp-unread-dot" aria-label="Mensagem não lida"></span>':''}</small>${dmPreview(f)}</div></div><div class="contact-actions">${f.state==='accepted'?`<button class="btn g" data-dm-peer="${f.id}">${ic('chat',15)} Conversar</button><button class="btn g contact-more" data-contact-menu="${f.id}" aria-label="Mais ações" title="Mais ações">···</button>`:f.incoming?`${socialButton(f.id,'accept','Aceitar')}${socialButton(f.id,'remove','Recusar')}`:`<small>Pedido enviado</small>${socialButton(f.id,'remove','Cancelar')}`}${f.state!=='accepted'?socialButton(f.id,'block','Bloquear'):''}</div></article>`).join('')||`<p class="social-empty">${query?'Nenhuma pessoa encontrada.':socialFilter==='pending'?'Nenhum pedido pendente.':'Sua lista está vazia. Adicione um amigo para começar.'}</p>`;
 $('#social-blocked').innerHTML=blocked.filter(matches).map(f=>`<article class="contact-entry"><strong>@${esc(f.username)}</strong>${socialButton(f.id,'unblock','Desbloquear')}</article>`).join('')||'<p class="social-empty">'+(query?'Nenhuma pessoa encontrada.':'Ninguém bloqueado.')+'</p>';
}
async function refreshSocial(){
 const token=++socialSequence,contacts=$('#social-contacts');if(!homeActive||!contacts)return;
 const data=await api('GET','/social');if(token!==socialSequence||!contacts.isConnected||!homeActive)return;
 const changedContacts=JSON.stringify(socialData)!==JSON.stringify(data);socialData=data;if(changedContacts)renderContacts();
 const selected=data.friends.find(f=>f.id===socialPeer&&f.state==='accepted'),log=$('#dm-log');
 if(!selected){socialPeer=0;$('#social-home').classList.remove('dm-open');$('#dm-avatar').innerHTML='';$('#dm-title').textContent='Mensagens privadas';$('#dm-compose').hidden=true;log.innerHTML='<p class="muted">Selecione um amigo para conversar.</p>';delete log.dataset.peer;return}
 const current=selected.id,changed=log.dataset.peer!==String(current);
 if(changed){$('#dm-text').value=privateDrafts.get(current)||'';log.dataset.peer=String(current);log.innerHTML='<p class="muted">Carregando conversa…</p>'}
 $('#dm-avatar').innerHTML=av(selected,selected.presence);$('#dm-title').textContent=selected.display;$('#dm-compose').hidden=false;
 const messages=await api('GET','/social/'+current+'/messages');
 if(token!==socialSequence||!log.isConnected||socialPeer!==current||!homeActive)return;
 const last=log.scrollHeight-log.scrollTop-log.clientHeight<70;
 log.innerHTML=messages.map(m=>`<article class="dm-item ${m.sender===S.me.id?'mine':''}"><small>${m.sender===S.me.id?'Você':esc(selected.display)} · ${new Date(m.created).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</small><p>${linkify(m.text)}</p></article>`).join('')||'<p class="muted">Comece a conversa com uma mensagem.</p>';
 if(changed||last)log.scrollTop=log.scrollHeight;
 if(selected.unread&&!document.hidden){const at=Math.max(0,...messages.filter(m=>m.sender===current).map(m=>Number(m.created)));if(at){await api('POST','/social/'+current+'/read',{created:at});if(token===socialSequence&&homeActive&&socialPeer===current){selected.unread=false;renderContacts()}}}
}
document.addEventListener('click',e=>{
 const item=e.target.closest('[data-home-filter]');
 if(item&&homeActive){socialFilter=item.dataset.homeFilter;$('#contact-search').value='';closeDrawer();if(innerWidth<=700&&socialPeer)closePrivateChat();renderContacts();if(socialFilter==='add')$('#friend-name')?.focus()}
 if(e.target.closest('#dm-back'))closePrivateChat();
 const menu=e.target.closest('[data-contact-menu]');
 if(menu&&homeActive){const friend=socialData?.friends.find(f=>f.id===Number(menu.dataset.contactMenu));if(friend)listDialog('Ações de amizade',`<p>${esc(friend.display)} · @${esc(friend.username)}</p><div class="friend-menu">${socialButton(friend.id,'remove','Remover amigo')}${socialButton(friend.id,'block','Bloquear usuário')}</div>`)}

});
document.addEventListener('submit',async e=>{
 if(!['friend-request','dm-compose'].includes(e.target.id))return;e.preventDefault();const form=e.target,btn=form.querySelector('button[type=submit]');if(btn.disabled)return;btn.disabled=true;
 try{
  if(form.id==='friend-request'){await api('POST','/social/request',{username:$('#friend-name').value});if(form.isConnected)$('#friend-name').value='';socialFilter='pending';renderContacts();toast('Pedido de amizade enviado')}
  else{const peer=socialPeer;if(!peer)return;const text=$('#dm-text').value;await api('POST','/social/'+peer+'/messages',{text});privateDrafts.delete(peer);if(socialPeer===peer&&$('#dm-text')?.value===text)$('#dm-text').value=''}
  if(homeActive)await refreshSocial()
 }catch(err){toast(err.message)}finally{btn.disabled=false}
});
document.addEventListener('input',e=>{if(e.target.id==='contact-search'){renderContacts();return}if(e.target.id==='admin-search'){const q=e.target.value.toLocaleLowerCase().trim();for(const row of document.querySelectorAll('.admin-users tr'))row.hidden=!(row.textContent||'').toLocaleLowerCase().includes(q)}});
document.addEventListener('keydown',e=>{if(e.target.id==='mav'&&['Enter',' '].includes(e.key)){e.preventDefault();openSet('overview')}});
setInterval(()=>{if(S.me&&homeActive&&!document.hidden)refreshSocial().catch(()=>{})},12000);
