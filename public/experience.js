// Local appearance preferences are isolated per account. Account theme is separate.
const appearanceDefaults={system:false,sync:true,zoom:100,classic:false,previews:'all',local:'graphite'};
let appearanceOwner=0,appearance={...appearanceDefaults};
function loadAppearance(){
 if(!S.me||appearanceOwner===S.me.id)return;
 appearanceOwner=S.me.id;let saved={};try{saved=JSON.parse(localStorage.getItem('chatcord.appearance.'+appearanceOwner)||'{}')}catch{}
 appearance={...appearanceDefaults,...saved};appearance.zoom=Math.min(125,Math.max(75,Number(appearance.zoom)||100));
 if(!['all','unread','none'].includes(appearance.previews))appearance.previews='all';
}
function saveAppearance(){try{localStorage.setItem('chatcord.appearance.'+appearanceOwner,JSON.stringify(appearance))}catch{}applyAccountTheme();if(homeActive)renderContacts()}
function actualTheme(){
 loadAppearance();if(appearance.system)return matchMedia('(prefers-color-scheme: dark)').matches?'graphite':'light';
 const chosen=appearance.sync?S.me?.theme?.mode:appearance.local;
 return S.me?.premium?validTheme(chosen):'graphite';
}
function applyAppearance(){
 loadAppearance();const root=document.documentElement;
 root.style.setProperty('--ui-zoom',appearance.zoom/100);root.classList.toggle('classic-chat',!!appearance.classic);
 if(S.me&&!S.me.premium&&appearance.local!=='graphite'){appearance.local='graphite';try{localStorage.setItem('chatcord.appearance.'+appearanceOwner,JSON.stringify(appearance))}catch{}}
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(S.me&&appearance.system)applyAccountTheme()});
function appearanceUI(b){
 loadAppearance();const label=THEME_CHOICES.find(t=>t[0]===actualTheme())?.[1]||'Grafite';
 const toggle=(id,title,desc,checked)=>`<label class="xp-toggle"><span><strong>${title}</strong><small>${desc}</small></span><input type="checkbox" role="switch" id="${id}" ${checked?'checked':''}></label>`;
 b.innerHTML=`<section class="xp-page"><h2>Aparência</h2><p class="xp-intro">Ajuste o Chatcord para o seu dispositivo.</p>
 <h3>Tema</h3><div class="xp-panel">${toggle('ap-system','Acompanhar o dispositivo','Alterna entre Grafite e Porcelana conforme o sistema.',appearance.system)}
 <button class="xp-line" data-sec="temas"><span><strong>Escolher tema</strong><small>${appearance.system?'Automático':label}</small></span>${ic('next',20)}</button>
 ${toggle('ap-sync','Sincronizar tema','Use o mesmo tema salvo na conta em outros dispositivos.',appearance.sync)}</div>
 <h3>Escala da interface</h3><div class="xp-panel"><div class="xp-control"><div class="xp-between"><strong>Zoom</strong><output id="ap-zoom-value">${appearance.zoom}%</output></div><div class="xp-slider"><button type="button" id="ap-minus" class="ib" aria-label="Diminuir zoom">−</button><input id="ap-zoom" aria-label="Nível de zoom" type="range" min="75" max="125" step="5" value="${appearance.zoom}"><button type="button" id="ap-plus" class="ib" aria-label="Aumentar zoom">+</button></div><button class="btn g xp-reset" id="ap-reset">Restaurar zoom padrão</button></div>
 ${toggle('ap-classic','Texto de chat compacto','Reduz um pouco o tamanho do texto de mensagens.',appearance.classic)}</div>
 <h3>Prévias das conversas privadas</h3><div class="xp-panel">${[['all','Todas as mensagens'],['unread','Apenas conversas não lidas'],['none','Não mostrar prévias']].map(([v,l])=>`<label class="xp-toggle xp-radio"><span>${l}</span><input type="radio" name="ap-preview" value="${v}" ${appearance.previews===v?'checked':''}></label>`).join('')}</div></section>`;
}
function changeZoom(value){appearance.zoom=Math.min(125,Math.max(75,Number(value)||100));saveAppearance();if($('#ap-zoom'))$('#ap-zoom').value=appearance.zoom;if($('#ap-zoom-value'))$('#ap-zoom-value').textContent=appearance.zoom+'%'}
document.addEventListener('input',e=>{if(e.target.id==='ap-zoom')changeZoom(e.target.value)});
document.addEventListener('change',async e=>{
 const t=e.target;if(!S.me)return;
 if(t.id==='ap-system'){appearance.system=t.checked;saveAppearance();appearanceUI($('#sb'))}
 if(t.id==='ap-sync'){t.disabled=true;try{const chosen=appearance.sync?validTheme(S.me.theme?.mode):validTheme(appearance.local);if(t.checked){if(S.me.premium)S.me=await api('PATCH','/me',{theme:{mode:chosen}})}else appearance.local=chosen;appearance.sync=t.checked;saveAppearance()}catch(err){toast(err.message)}finally{if(sec==='apar')appearanceUI($('#sb'))}}
 if(t.id==='ap-classic'){appearance.classic=t.checked;saveAppearance()}
 if(t.name==='ap-preview'){appearance.previews=t.value;saveAppearance()}
});
function dmPreview(f){
 loadAppearance();if(!f.last||appearance.previews==='none'||(appearance.previews==='unread'&&!f.unread))return '';
 const content=String(f.last.text||'').replace(/\[\[cc:(emoji|sticker):[a-f0-9]{24}\.(?:png|jpg|gif|webp)\]\]/g,(_,k)=>k==='emoji'?'[Emoji]':'[Figurinha]');
 return `<small class="dm-preview ${f.unread?'unread':''}">${f.last.sender===S.me.id?'Você: ':''}${esc(content.slice(0,100))}</small>`;
}
const profileStyles={
 decoration:['Decoração de avatar',[['none','Sem decoração'],['halo','Halo solar'],['orbit','Órbita'],['spark','Lumina']]],
 effect:['Efeito de perfil',[['none','Sem efeito'],['aurora','Aurora'],['waves','Ondas'],['starlight','Céu noturno']]],
 frame:['Moldura de perfil',[['none','Sem moldura'],['silver','Prata'],['jade','Jade'],['violet','Violeta']]],
 plate:['Placa de identificação',[['none','Sem placa'],['slate','Ardósia'],['mint','Menta'],['amber','Âmbar']]],
 nameStyle:['Estilo do nome',[['none','Padrão'],['serif','Editorial'],['gradient','Degradê'],['mono','Monoespaçado']]]
};
const styling=(u,k)=>{const val=u?.profile_options?.[k];return profileStyles[k]?.[1].some(a=>a[0]===val)?val:'none'};
const hexColor=(v,def)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:def;
function styleName(u){return `<span class="xp-name xp-name-${styling(u,'nameStyle')} xp-plate-${styling(u,'plate')}">${esc(u.display)}</span>`}
function profileCard(u,extra=''){
 const opts=u.profile_options||{},primary=hexColor(opts.primary,hexColor(u.color,'#187f83')),accent=hexColor(opts.accent,'#8cdbd1');
 return `<div class="pc xp-profile xp-frame-${styling(u,'frame')} xp-effect-${styling(u,'effect')}" style="--profile-primary:${primary};--profile-accent:${accent}"><div class="bn" style="${u.banner?`background-image:url(${esc(u.banner)})`:'background-color:'+primary}"></div><div class="bd"><div class="xp-avatar-decor xp-decor-${styling(u,'decoration')}">${av(u,u.presence)}</div><h3>${styleName(u)} ${premiumBadge(u)}</h3><div class="muted">@${esc(u.username)}${u.pronouns?' · '+esc(u.pronouns):''}</div>${opts.tagLabel?`<span class="xp-tag">${esc(opts.tagLabel)}</span>`:''}${u.status?`<p>${esc(u.status)}</p>`:''}${u.bio?`<p class="xp-bio">${esc(u.bio)}</p>`:''}${extra}</div></div>`;
}
let premiumPreviewDraft=null,serverProfileDraft=null,serverProfileId=0,profileRequest=0;
function profileDraftUser(){return {...S.me,...draft,profile_options:draft.profile_options||S.me.profile_options||{}}}
function optionsForSave(options){const o={...options};delete o.tagLabel;return o}
function profileFields(d,{scope='main',preview=false}={}){
 const o=d.profile_options||{},editable=!!S.me.premium||preview,field=(k,l,v,max)=>`<label>${l}<input data-profile-field="${k}" maxlength="${max}" value="${esc(v||'')}"></label>`;
 return `<div class="xp-panel xp-form">${field('display','Nome exibido',d.display,32)}${field('pronouns','Pronomes',d.pronouns,40)}<label>Biografia<textarea data-profile-field="bio" rows="4" maxlength="300">${esc(d.bio||'')}</textarea><small><span id="xp-bio-count">${String(d.bio||'').length}</span>/300</small></label>
 ${scope==='main'&&!preview?field('status','Status personalizado',d.status,80)+`<label>Presença<select data-profile-field="presence">${[['online','Online'],['away','Ausente'],['busy','Ocupado']].map(([k,l])=>`<option value="${k}" ${d.presence===k?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
 ${!preview?`<label>Avatar <input type="file" data-profile-upload="avatar" accept="image/png,image/jpeg,image/webp,image/gif"></label><label>Banner <input type="file" data-profile-upload="banner" accept="image/png,image/jpeg,image/webp,image/gif"></label>`:''}</div>
 <h3>Personalização do perfil ${!editable?'<small class="xp-lock">Premium</small>':''}</h3><div class="xp-panel xp-form">${Object.entries(profileStyles).map(([k,[label,choices]])=>`<label>${label}<select data-profile-style="${k}" ${editable?'':'disabled'}>${choices.map(([v,l])=>`<option value="${v}" ${(o[k]||'none')===v?'selected':''}>${l}</option>`).join('')}</select></label>`).join('')}
 <label>Tag de servidor<select data-profile-style="tag" ${editable?'':'disabled'}><option value="0">Nenhuma</option>${S.sv.map(s=>`<option value="${s.id}" ${o.tag===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><div class="xp-color-pair"><label>Cor principal<input type="color" data-profile-style="primary" value="${hexColor(o.primary,hexColor(d.color,'#187f83'))}" ${editable?'':'disabled'}></label><label>Cor de destaque<input type="color" data-profile-style="accent" value="${hexColor(o.accent,'#8cdbd1')}" ${editable?'':'disabled'}></label></div></div>`;
}
function profileEditor(b){
 const d=profileDraftUser();b.innerHTML=`<section class="xp-page"><div class="xp-between"><h2>Editar perfil</h2><button class="btn" id="xp-save-profile">Salvar</button></div><nav class="xp-tabs"><button class="active" data-sec="perfil">Principal</button><button data-sec="serverprofile">Por servidor</button></nav><div id="xp-profile-preview">${profileCard(d)}</div>${profileFields(d)}<button class="btn g xp-wide" data-sec="profilepreview">Experimentar visual Premium</button></section>`;
}
function renderPremiumPreview(b){premiumPreviewDraft={...profileDraftUser(),premium:true,profile_options:{...profileDraftUser().profile_options}};if(!premiumPreviewDraft.profile_options.effect)premiumPreviewDraft.profile_options.effect='aurora';if(!premiumPreviewDraft.profile_options.decoration)premiumPreviewDraft.profile_options.decoration='halo';b.innerHTML=`<section class="xp-page"><h2>Experimente o Premium</h2><p class="xp-intro">Personalize esta prévia. Nenhuma alteração será salva na sua conta.</p><div id="xp-profile-preview">${profileCard(premiumPreviewDraft)}</div>${profileFields(premiumPreviewDraft,{preview:true})}<button class="btn xp-wide" data-sec="prem">Conhecer os planos</button></section>`}
async function renderServerProfiles(b){
 const id=++profileRequest;b.innerHTML=`<section class="xp-page"><h2>Perfis por servidor</h2><nav class="xp-tabs"><button data-sec="perfil">Principal</button><button class="active" data-sec="serverprofile">Por servidor</button></nav>${!S.me.premium?'<p>Personalize sua identidade em cada comunidade com Premium.</p><button class="btn" data-sec="prem">Ver planos</button>':!S.sv.length?'<p>Entre em um servidor para criar seu perfil local.</p>':`<label>Servidor<select id="xp-server-select">${S.sv.map(s=>`<option value="${s.id}" ${s.id===serverProfileId?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><div id="xp-server-fields">Carregando…</div>`}</section>`;
 if(!S.me.premium||!S.sv.length)return;serverProfileId=Number($('#xp-server-select').value);
 try{const data=await api('GET','/servers/'+serverProfileId+'/profile');if(id!==profileRequest||!b.isConnected||sec!=='serverprofile')return;serverProfileDraft={...data.base,...data.profile,profile_options:{...(data.profile?.profile_options||data.base.profile_options||{})}};if(!data.profile?.avatar)serverProfileDraft.avatar=data.base.avatar;if(!data.profile?.banner)serverProfileDraft.banner=data.base.banner;$('#xp-server-fields').innerHTML=`<div id="xp-profile-preview">${profileCard(serverProfileDraft)}</div>${profileFields(serverProfileDraft,{scope:'server'})}<div class="xp-between"><button class="btn g" id="xp-reset-server">Usar perfil principal</button><button class="btn" id="xp-save-server">Salvar perfil</button></div>`}catch(err){if(b.isConnected)$('#xp-server-fields').textContent=err.message}
}
function profileState(){return sec==='profilepreview'?premiumPreviewDraft:sec==='serverprofile'?serverProfileDraft:sec==='perfil'?draft:null}
function updateProfilePreview(){const d=sec==='profilepreview'?premiumPreviewDraft:sec==='serverprofile'?serverProfileDraft:profileDraftUser();if(d&&$('#xp-profile-preview'))$('#xp-profile-preview').innerHTML=profileCard(d);if($('#xp-bio-count'))$('#xp-bio-count').textContent=String(d.bio||'').length}
document.addEventListener('input',e=>{
 const t=e.target,k=t.dataset.profileField,style=t.dataset.profileStyle;if(!k&&!style)return;const state=profileState();if(!state)return;
 if(k)state[k]=t.value;
 else{const opts={...(state.profile_options||S.me.profile_options||{})};opts[style]=style==='tag'?Number(t.value):t.value;if(style==='tag'){opts.tagLabel=S.sv.find(s=>s.id===opts.tag)?.name||''}state.profile_options=opts}
 updateProfilePreview();
});
document.addEventListener('change',async e=>{
 const t=e.target;if(t.id==='xp-server-select'){serverProfileId=Number(t.value);renderServerProfiles($('#sb'));return}
 if(!t.dataset.profileUpload||!t.files[0])return;const state=profileState(),file=t.files[0];if(!state)return;
 try{if(file.size>4*1024*1024)throw Error('Imagem maior que 4 MB.');if(!S.me.premium&&file.type==='image/gif')throw Error('Avatar e banner animados exigem Premium.');state[t.dataset.profileUpload]=await up(file);if(state===profileState())updateProfilePreview()}catch(err){toast(err.message)}
});
async function plansUI(b){
 b.innerHTML='<section class="xp-page"><h2>Planos Chatcord</h2><p>Carregando benefícios…</p></section>';
 try{
 const [data,boosts]=await Promise.all([api('GET','/plans'),api('GET','/me/boosts')]);if(!b.isConnected||sec!=='prem')return;
 const m=S.me,current=m.plan||'free',date=current==='premium'?m.premium_until:m.basic_until;
 const yes='✓',no='—',rows=[['Expressões personalizadas',no,yes,yes],['Limite por arquivo',data.limits.free+' MB',data.limits.basic+' MB',data.limits.premium+' MB'],['Insígnia do plano',no,yes,yes],['Impulsos de servidor',no,no,'2'],['Avatar animado e perfis por servidor',no,no,yes],['Temas e estilos de perfil exclusivos',no,no,yes],['Transmissão em HD*',yes,yes,yes]];
 b.innerHTML=`<section class="xp-page"><div class="xp-plan-head"><span class="xp-plan-badge">${current==='premium'?'PREMIUM':current==='basic'?'BASIC':'LIVRE'}</span><h2>Mais espaço para ser você.</h2><p>${current==='free'?'Você usa o plano gratuito.':'Ativo até '+new Date(date).toLocaleDateString('pt-BR')}</p></div><h3>Compare os planos</h3><div class="xp-plan-table"><table><thead><tr><th>Benefício</th><th>Livre</th><th>Basic</th><th>Premium</th></tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((x,i)=>i===0?'<th>'+esc(x)+'</th>':'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table></div><p class="xp-note">* Qualidade de transmissão depende da rede e do dispositivo. Os limites de envio respeitam a capacidade configurada da hospedagem.</p><div class="xp-panel xp-control"><strong>Ativação do plano</strong><p>Basic e Premium são concedidos pela administração do Chatcord. Não há pagamento ou renovação automática.</p></div>${current!=='free'?'<button class="btn g xp-wide" data-sec="expressions">Minha biblioteca de expressões</button>':''}${current==='premium'?`<h3>Impulsos de servidor</h3><div class="xp-panel xp-form">${[1,2].map(slot=>`<label>Impulso ${slot}<select data-boost-slot="${slot}"><option value="0">Disponível</option>${S.sv.map(s=>`<option value="${s.id}" ${boosts.find(x=>x.slot===slot)?.sid===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`).join('')}</div>`:''}</section>`;
 }catch(err){if(b.isConnected)b.textContent=err.message}
}
async function expressionsUI(b){
 b.innerHTML='<section class="xp-page"><h2>Expressões</h2><p>Carregando…</p></section>';
 try{const list=await api('GET','/me/expressions');if(!b.isConnected||sec!=='expressions')return;
 b.innerHTML=`<section class="xp-page"><h2>Minha biblioteca</h2><p class="xp-intro">Use seus emojis e figurinhas em servidores e conversas privadas.</p>${(S.me.plan||'free')==='free'?'<button class="btn" data-sec="prem">Ver planos</button>':`<div class="xp-panel xp-form"><label>Nome<input id="xp-expression-name" maxlength="32"></label><label>Tipo<select id="xp-expression-kind"><option value="emoji">Emoji</option><option value="sticker">Figurinha</option></select></label><label>Imagem<input type="file" id="xp-expression-file" accept="image/png,image/jpeg,image/webp,image/gif"></label><button class="btn" id="xp-add-expression">Adicionar à biblioteca</button><small>${list.length}/24 · até 4 MB por imagem</small></div><div class="xp-expression-list">${list.map(x=>`<div><img src="${esc(x.url)}" alt=""><span>${esc(x.name)}</span><button class="btn g" data-remove-expression="${esc(x.id)}" aria-label="Remover ${esc(x.name)}">Remover</button></div>`).join('')}</div>`}</section>`;
 }catch(err){if(b.isConnected)b.textContent=err.message}
}
async function openExpressionPicker(targetId){
 if((S.me.plan||'free')==='free'){openSet('prem');return}
 try{const list=await api('GET','/me/expressions');modal('Minhas expressões',list.length?`<div class="xp-expression-picker">${list.map(x=>`<button type="button" data-expression-value="[[cc:${esc(x.kind)}:${esc(x.url.slice(9))}]]" data-expression-target="${targetId}"><img src="${esc(x.url)}" alt=""><small>${esc(x.name)}</small></button>`).join('')}</div>`:'<p>Adicione suas primeiras expressões na biblioteca.</p><button class="btn g" data-sec="expressions" id="xp-go-expressions">Abrir biblioteca</button>',()=>{},'Fechar')}catch(err){toast(err.message)}
}
function renderExpressionText(s){return s.replace(/\[\[cc:(emoji|sticker):([a-f0-9]{24}\.(?:png|jpg|gif|webp))\]\]/g,(_,kind,file)=>`<img class="xp-sent-${kind}" src="/uploads/${file}" alt="${kind==='emoji'?'Emoji personalizado':'Figurinha'}" loading="lazy">`)}
function settingsBack(){sec=({temas:'apar',profilepreview:'perfil',serverprofile:'perfil'})[sec]||'menu';drawSet()}
document.addEventListener('click',async e=>{
 const t=e.target.closest('button');if(!t)return;
 try{
 if(t.id==='ap-minus')changeZoom(appearance.zoom-5);if(t.id==='ap-plus')changeZoom(appearance.zoom+5);if(t.id==='ap-reset')changeZoom(100);
 if(t.id==='xp-save-profile'){t.disabled=true;const payload={...draft};if(payload.profile_options)payload.profile_options=optionsForSave(payload.profile_options);try{S.me=await api('PATCH','/me',payload);draft={};drawSet();draw();toast('Perfil salvo')}finally{t.disabled=false}}
 if(t.id==='xp-save-server'){t.disabled=true;try{const d=serverProfileDraft;await api('PATCH','/servers/'+serverProfileId+'/profile',{display:d.display,bio:d.bio,pronouns:d.pronouns,avatar:d.avatar||'',banner:d.banner||'',profile_options:optionsForSave(d.profile_options||{})});toast('Perfil do servidor salvo');if(sec==='serverprofile')await renderServerProfiles($('#sb'));await loadSv()}finally{t.disabled=false}}
 if(t.id==='xp-reset-server'){await api('PATCH','/servers/'+serverProfileId+'/profile',{reset:true});await renderServerProfiles($('#sb'));toast('Perfil principal restaurado')}
 if(t.id==='xp-add-expression'){const file=$('#xp-expression-file').files[0],name=$('#xp-expression-name').value.trim(),kind=$('#xp-expression-kind').value;if(!name||!file)throw Error('Informe o nome e escolha uma imagem.');if(file.size>4*1024*1024)throw Error('Imagem maior que 4 MB.');t.disabled=true;try{const url=await up(file);await api('POST','/me/expressions',{name,kind,url});toast('Expressão adicionada');expressionsUI($('#sb'))}finally{t.disabled=false}}
 if(t.dataset.removeExpression){await api('DELETE','/me/expressions/'+t.dataset.removeExpression);expressionsUI($('#sb'))}
 if(t.dataset.expressionPicker)openExpressionPicker(t.dataset.expressionPicker);
 if(t.dataset.expressionValue){const input=document.getElementById(t.dataset.expressionTarget);if(input){const value=(input.value+' '+t.dataset.expressionValue).trim();if(value.length>2000)throw Error('Mensagem muito longa.');input.value=value;$('#ov').hidden=true;input.focus()}}
 if(t.id==='xp-server-boost'){$('#ov').hidden=true;openSet('prem')}
 if(t.id==='xp-go-expressions'){$('#ov').hidden=true;openSet('expressions')}
 }catch(err){toast(err.message)}
});
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset.boostSlot)return;t.disabled=true;try{await api('POST','/me/boosts',{slot:Number(t.dataset.boostSlot),sid:Number(t.value)});await loadSv();toast('Impulso atualizado')}catch(err){toast(err.message)}finally{if(sec==='prem')plansUI($('#sb'))}});
