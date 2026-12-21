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
 decoration:['Decoração de avatar',[['none','Sem decoração'],['halo','Halo solar'],['orbit','Órbita'],['spark','Lumina'],['prism','Prisma'],['bloom','Flor de mar'],['eclipse','Eclipse']]],
 effect:['Efeito de perfil',[['none','Sem efeito'],['aurora','Aurora'],['waves','Ondas'],['starlight','Céu noturno'],['glow','Luz difusa'],['mesh','Trama fina']]],
 frame:['Moldura de perfil',[['none','Sem moldura'],['silver','Prata'],['jade','Jade'],['violet','Violeta'],['copper','Cobre'],['spectrum','Espectro']]],
 plate:['Placa de identificação',[['none','Sem placa'],['slate','Ardósia'],['mint','Menta'],['amber','Âmbar'],['glass','Cristal'],['ink','Tinta']]],
 nameStyle:['Estilo do nome',[['none','Padrão'],['serif','Editorial'],['gradient','Degradê'],['mono','Monoespaçado'],['rounded','Arredondado'],['spaced','Espaçado']]],
 nameEffect:['Acabamento do nome',[['none','Natural'],['glow','Brilho suave'],['shadow','Sombra discreta'],['underline','Sublinhado']]],
 cardFinish:['Composição de cores',[['none','Degradê suave'],['vertical','Degradê vertical'],['split','Duas zonas'],['solid','Cor primária']]],
 profileTone:['Contraste do perfil',[['none','Automático'],['dark','Escuro'],['light','Claro']]],
 bannerPosition:['Posição do banner',[['none','Centralizado'],['top','Superior'],['bottom','Inferior']]]
};
const styling=(u,k)=>{const val=u?.profile_options?.[k];return profileStyles[k]?.[1].some(a=>a[0]===val)?val:'none'};
const hexColor=(v,def)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():def;
const rgbHex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const makeHex=rgb=>'#'+rgb.map(x=>Math.round(Math.max(0,Math.min(255,x))).toString(16).padStart(2,'0')).join('');
function mixProfile(a,b,t){const x=rgbHex(a),y=rgbHex(b);return makeHex(x.map((v,i)=>v+(y[i]-v)*t))}
function luminance(h){return rgbHex(h).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)}
function profileContrast(a,b){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function readableColor(color,backgrounds,ink,min=4.5){for(let i=0;i<=20;i++){const c=mixProfile(color,ink,i/20);if(backgrounds.every(bg=>profileContrast(c,bg)>=min))return c}return ink}
function profilePalette(u){
 const o=u.profile_options||{},primary=hexColor(o.primary,hexColor(u.color,'#187f83')),accent=hexColor(o.accent,'#8cdbd1');
 const custom=!!(hexColor(o.primary,null)||hexColor(o.accent,null)),chosen=styling(u,'profileTone'),light=chosen==='light'||(chosen==='none'&&custom&&luminance(mixProfile(primary,accent,.5))>.48);
 const ink=light?'#172230':'#f4f7fb',base=light?'#f7f9fc':'#101721';
 const surface=c=>readableColor(mixProfile(c,base,.30),[ink],base,7);
 const a=surface(primary),b=surface(accent);
 const muted=readableColor(mixProfile(ink,base,.32),[a,b],ink);
 const name=readableColor(hexColor(o.nameColor,accent),[a,b],ink);
 const name2=readableColor(primary,[a,b],ink);
 return {primary,accent,custom,light,ink,base,a,b,muted,name,name2};
}
function styleName(u,p=null){
 const o=u.profile_options||{},c=hexColor(o.nameColor,null),has=c||styling(u,'nameStyle')==='gradient',prim=hexColor(o.primary,hexColor(u.color,'#187f83')),acc=hexColor(o.accent,'#8cdbd1');
 const a=p?p.name:readableColor(c||acc,['#202731'],'#fffefe'),b=p?p.name2:readableColor(prim,['#202731'],'#fffefe');
 const al=readableColor(c||acc,['#f7f9fc'],'#15202b'),bl=readableColor(prim,['#f7f9fc'],'#15202b');
 return `<span class="xp-name xp-name-${styling(u,'nameStyle')} xp-name-effect-${styling(u,'nameEffect')} xp-plate-${styling(u,'plate')}${has?' xp-name-custom':''}" style="--name-ink:${a};--name-end:${b};--name-light:${al};--name-light-end:${bl}">${esc(u.display)}</span>`;
}
function profileCard(u,extra=''){
 const opts=u.profile_options||{},p=profilePalette(u),tinted=p.custom||styling(u,'profileTone')!=='none';
 const colors=`--profile-primary:${p.primary};--profile-accent:${p.accent};--profile-a:${p.a};--profile-b:${p.b};--profile-ink:${p.ink};--profile-muted:${p.muted};--profile-name:${p.name};--profile-base:${p.base}`;
 return `<div class="pc xp-profile xp-frame-${styling(u,'frame')} xp-effect-${styling(u,'effect')} xp-finish-${styling(u,'cardFinish')} ${tinted?'xp-tinted':''} ${p.light?'xp-card-light':''}" style="${colors}"><div class="bn xp-banner-${styling(u,'bannerPosition')}" style="${u.banner?`background-image:url(${esc(u.banner)})`:''}"></div><div class="bd"><div class="xp-avatar-decor xp-decor-${styling(u,'decoration')}">${av(u,u.presence)}</div><h3>${styleName(u,tinted?p:null)} ${premiumBadge(u)}</h3><div class="muted">@${esc(u.username)}${u.pronouns?' · '+esc(u.pronouns):''}</div>${opts.tagLabel?`<span class="xp-tag">${esc(opts.tagLabel)}</span>`:''}${u.status?`<p>${esc(u.status)}</p>`:''}${u.bio?`<p class="xp-bio">${esc(u.bio)}</p>`:''}${extra}</div></div>`;
}
const profileCollections=[
 ['Maré profunda','#15515e','#78c5b6',{decoration:'bloom',frame:'jade',effect:'waves',nameStyle:'gradient'}],
 ['Íris noturna','#32265c','#a68bdb',{decoration:'prism',frame:'violet',effect:'starlight',nameStyle:'serif'}],
 ['Areia e cobre','#9b523e','#eac69a',{decoration:'halo',frame:'copper',effect:'glow',nameStyle:'rounded'}],
 ['Geada','#d3e8f3','#759fcd',{decoration:'orbit',frame:'silver',effect:'mesh',nameStyle:'spaced'}],
 ['Floresta','#184e3a','#a7c979',{decoration:'bloom',frame:'jade',effect:'aurora',nameStyle:'rounded'}],
 ['Obsidiana','#262834','#9a9dac',{decoration:'eclipse',frame:'silver',effect:'mesh',nameStyle:'mono'}],
 ['Crepúsculo','#743456','#eaa5a0',{decoration:'spark',frame:'copper',effect:'glow',nameStyle:'gradient'}],
 ['Atlântico','#183b78','#70a8e3',{decoration:'orbit',frame:'spectrum',effect:'waves',nameStyle:'gradient'}]
];
const profileSwatches=['#111722','#414852','#8b94a5','#f5f7fa','#573b36','#bc5748','#e69b73','#f3cb80','#9bbc76','#387d5b','#17666b','#78c5b6','#aacce6','#3976c7','#25407b','#6a59ae','#a68bdb','#aa527e','#f2a8bc','#eac69a','#33545d','#db6860','#b6dba6','#c9b8ef'];
const colorKeys=[['primary','Primária'],['accent','Secundária'],['nameColor','Nome']];
let paletteTarget='primary';
function profileColor(u,key){const p=profilePalette(u);return key==='primary'?p.primary:key==='accent'?p.accent:hexColor(u.profile_options?.nameColor,p.accent)}
function hexHsl(hex){let [r,g,b]=rgbHex(hex).map(v=>v/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,l=(hi+lo)/2,h=0,s=0;if(d){s=d/(1-Math.abs(2*l-1));h=hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4;h=(h*60+360)%360}return [Math.round(h),Math.round(s*100),Math.round(l*100)]}
function hslHex(h,s,l){s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))};return makeHex([f(0),f(8),f(4)])}
function paletteEditor(d,editable){
 const p=profilePalette(d),color=profileColor(d,paletteTarget),[h,s,l]=hexHsl(color),disabled=editable?'':'disabled';
 const tile=(key,label)=>`<button type="button" class="xp-color-tile" data-palette-target="${key}" aria-pressed="${key===paletteTarget}" ${disabled}><span class="xp-color-sample" style="--swatch:${profileColor(d,key)}"></span><strong>${label}</strong><small>${profileColor(d,key).toUpperCase()}</small></button>`;
 const direct=(key,label)=>`<label class="xp-direct-color"><span class="xp-direct-swatch" style="--swatch:${profileColor(d,key)}"><input type="color" data-simple-color="${key}" aria-label="Cor ${label.toLowerCase()}" value="${profileColor(d,key)}" ${disabled}></span><span><strong>${label}</strong><small data-simple-hex="${key}">${profileColor(d,key).toUpperCase()}</small></span></label>`;
 return `<div class="xp-panel xp-palette xp-palette-simple">${!editable?'<div class="xp-palette-lock">Personalização de cores disponível no Premium.</div>':''}
 <div class="xp-direct-colors">${direct('primary','Primária')}${direct('accent','Secundária')}</div>
 ${editable?`<div class="xp-collections"><strong>Combinações prontas</strong><div class="xp-collection-grid">${profileCollections.map(([name,a,b],i)=>`<button type="button" data-palette-pair="${i}" aria-label="Paleta ${name}"><span style="--pa:${a};--pb:${b}"></span><small>${name}</small></button>`).join('')}</div></div>
 <div class="xp-palette-actions"><button type="button" class="btn g" id="xp-swap-colors">Inverter</button><button type="button" class="btn g" id="xp-reset-colors">Restaurar</button></div>
 <details class="xp-advanced"><summary>Mais opções de cores <span aria-hidden="true">⌄</span></summary><div class="xp-advanced-body">
 <div class="xp-color-tiles">${colorKeys.map(([k,label])=>tile(k,label)).join('')}</div>
 <div class="xp-palette-strip" id="xp-palette-strip" style="--pa:${p.primary};--pb:${p.accent};--pi:${p.ink};--sa:${p.a};--sb:${p.b}"><span>Faixa do perfil</span><b>Fundo do cartão</b></div>
 <div class="xp-picker"><div class="xp-picker-top"><label for="xp-hex">Código HEX</label><div class="xp-hex-row"><input id="xp-native-color" type="color" aria-label="Seletor de cor do dispositivo" value="${color}"><input id="xp-hex" aria-label="Código HEX" maxlength="7" spellcheck="false" value="${color.toUpperCase()}"><button type="button" class="xp-text-button" id="xp-color-clear">Padrão</button></div><small id="xp-hex-error" role="status"></small></div>
 <label class="xp-range-label">Matiz <output id="xp-hue-value">${h}°</output><input type="range" id="xp-hue" min="0" max="359" value="${h}" aria-label="Matiz"></label><label class="xp-range-label">Saturação <output id="xp-saturation-value">${s}%</output><input type="range" id="xp-saturation" min="0" max="100" value="${s}" aria-label="Saturação"></label><label class="xp-range-label">Luminosidade <output id="xp-lightness-value">${l}%</output><input type="range" id="xp-lightness" min="0" max="100" value="${l}" aria-label="Luminosidade"></label>
 <div class="xp-swatches" aria-label="Cores sugeridas">${profileSwatches.map(c=>`<button type="button" data-palette-swatch="${c}" aria-label="Cor ${c.toUpperCase()}" title="${c.toUpperCase()}" style="--swatch:${c}" aria-pressed="${c===color}"></button>`).join('')}</div>
 <button type="button" class="btn g xp-wide" id="xp-apply-collection" disabled>Aplicar coleção completa</button><small id="xp-collection-label">Escolha uma paleta para combinar estilos e cores.</small></div></div></details>`:''}</div>`;
}
let selectedCollection=-1;
function renderProfileStudio(d,fields,footer=''){return `<div class="xp-studio"><aside class="xp-preview-column"><div class="xp-preview-heading"><strong>Prévia ao vivo</strong><span>Seu cartão de perfil</span></div><div id="xp-profile-preview">${profileCard(d)}</div></aside><div class="xp-studio-fields">${fields}${footer}</div></div>`}
let premiumPreviewDraft=null,serverProfileDraft=null,serverProfileId=0,profileRequest=0;
function profileDraftUser(){return {...S.me,...draft,profile_options:draft.profile_options||S.me.profile_options||{}}}
function optionsForSave(options){const o={...options};delete o.tagLabel;return o}
function profileFields(d,{scope='main',preview=false}={}){
 const o=d.profile_options||{},editable=!!S.me.premium||preview,field=(k,l,v,max)=>`<label>${l}<input data-profile-field="${k}" maxlength="${max}" value="${esc(v||'')}"></label>`;
 return `<div class="xp-palette-heading"><h3>Paleta de perfil</h3><button type="button" class="xp-text-button" id="xp-preview-jump">Ver cartão</button></div>${paletteEditor(d,editable)}<h3>Identidade</h3><div class="xp-panel xp-form">${field('display','Nome exibido',d.display,32)}${field('pronouns','Pronomes',d.pronouns,40)}<label>Biografia<textarea data-profile-field="bio" rows="4" maxlength="300">${esc(d.bio||'')}</textarea><small><span id="xp-bio-count">${String(d.bio||'').length}</span>/300</small></label>
 ${scope==='main'&&!preview?field('status','Status personalizado',d.status,80)+`<label>Presença<select data-profile-field="presence">${[['online','Online'],['away','Ausente'],['busy','Ocupado']].map(([k,l])=>`<option value="${k}" ${d.presence===k?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
 ${!preview?`<label>Avatar <input type="file" data-profile-upload="avatar" accept="image/png,image/jpeg,image/webp,image/gif"></label><label>Banner <input type="file" data-profile-upload="banner" accept="image/png,image/jpeg,image/webp,image/gif"></label>`:''}</div>
 <h3>Personalização do perfil ${!editable?'<small class="xp-lock">Premium</small>':''}</h3><div class="xp-panel xp-form">${Object.entries(profileStyles).map(([k,[label,choices]])=>`<label>${label}<select data-profile-style="${k}" ${editable?'':'disabled'}>${choices.map(([v,l])=>`<option value="${v}" ${(o[k]||'none')===v?'selected':''}>${l}</option>`).join('')}</select></label>`).join('')}
 <label>Tag de servidor<select data-profile-style="tag" ${editable?'':'disabled'}><option value="0">Nenhuma</option>${S.sv.map(s=>`<option value="${s.id}" ${o.tag===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><button type="button" class="btn g" id="xp-reset-styles" ${editable?"":"disabled"}>Restaurar personalização</button></div>`;
}
function profileEditor(b){
 const d=profileDraftUser();paletteTarget="primary";selectedCollection=-1;b.innerHTML=`<section class="xp-page xp-profile-page"><div class="xp-editor-head"><nav class="xp-tabs"><button class="active" data-sec="perfil">Principal</button><button data-sec="serverprofile">Por servidor</button></nav><button class="btn" id="xp-save-profile">Salvar</button></div>${renderProfileStudio(d,profileFields(d),'<button class="btn g xp-wide" data-sec="profilepreview">Experimentar visual Premium</button>')}</section>`;refreshPalette();
}
function renderPremiumPreview(b){paletteTarget='primary';selectedCollection=-1;premiumPreviewDraft={...profileDraftUser(),premium:true,profile_options:{...profileDraftUser().profile_options}};if(!premiumPreviewDraft.profile_options.effect)premiumPreviewDraft.profile_options.effect='aurora';if(!premiumPreviewDraft.profile_options.decoration)premiumPreviewDraft.profile_options.decoration='halo';b.innerHTML=`<section class="xp-page xp-profile-page"><h2>Experimente o Premium</h2><p class="xp-intro">Personalize esta prévia. Nenhuma alteração será salva na sua conta.</p>${renderProfileStudio(premiumPreviewDraft,profileFields(premiumPreviewDraft,{preview:true}),'<button class="btn xp-wide" data-sec="prem">Conhecer os planos</button>')}</section>`;refreshPalette()}
async function renderServerProfiles(b){
 paletteTarget='primary';selectedCollection=-1;const id=++profileRequest;b.innerHTML=`<section class="xp-page xp-profile-page"><h2>Perfis por servidor</h2><nav class="xp-tabs"><button data-sec="perfil">Principal</button><button class="active" data-sec="serverprofile">Por servidor</button></nav>${!S.me.premium?'<p>Personalize sua identidade em cada comunidade com Premium.</p><button class="btn" data-sec="prem">Ver planos</button>':!S.sv.length?'<p>Entre em um servidor para criar seu perfil local.</p>':`<label>Servidor<select id="xp-server-select">${S.sv.map(s=>`<option value="${s.id}" ${s.id===serverProfileId?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><div id="xp-server-fields">Carregando…</div>`}</section>`;
 if(!S.me.premium||!S.sv.length)return;serverProfileId=Number($('#xp-server-select').value);
 try{const data=await api('GET','/servers/'+serverProfileId+'/profile');if(id!==profileRequest||!b.isConnected||sec!=='serverprofile')return;serverProfileDraft={...data.base,...data.profile,profile_options:{...(data.profile?.profile_options||data.base.profile_options||{})}};if(!data.profile?.avatar)serverProfileDraft.avatar=data.base.avatar;if(!data.profile?.banner)serverProfileDraft.banner=data.base.banner;$('#xp-server-fields').innerHTML=`${renderProfileStudio(serverProfileDraft,profileFields(serverProfileDraft,{scope:'server'}),'<div class="xp-between"><button class="btn g" id="xp-reset-server">Usar perfil principal</button><button class="btn" id="xp-save-server">Salvar perfil</button></div>')}`;refreshPalette()}catch(err){if(b.isConnected)$('#xp-server-fields').textContent=err.message}
}
function profileState(){return sec==='profilepreview'?premiumPreviewDraft:sec==='serverprofile'?serverProfileDraft:sec==='perfil'?draft:null}
function updateProfilePreview(){const d=sec==='profilepreview'?premiumPreviewDraft:sec==='serverprofile'?serverProfileDraft:profileDraftUser();if(d&&$('#xp-profile-preview'))$('#xp-profile-preview').innerHTML=profileCard(d);if(d&&$('#xp-bio-count'))$('#xp-bio-count').textContent=String(d.bio||'').length}
function currentProfileDraft(){return sec==='perfil'?profileDraftUser():profileState()}
function editPaletteAllowed(){return !!profileState()&&(!!S.me?.premium||sec==='profilepreview')}
function changeProfileOptions(changes,remove=[]){
 if(!editPaletteAllowed())return;const state=profileState(),o={...(state.profile_options||S.me.profile_options||{}),...changes};
 for(const k of remove)delete o[k];state.profile_options=o;
 document.querySelectorAll('[data-profile-style]').forEach(el=>{el.value=o[el.dataset.profileStyle]??(el.dataset.profileStyle==='tag'?'0':'none')});
 updateProfilePreview();
}
function setPaletteHex(hex,keepHex=false,keepSliders=false){
 const color=hexColor(hex,null);if(!color||!editPaletteAllowed())return;changeProfileOptions({[paletteTarget]:color});refreshPalette(keepHex,keepSliders)
}
function refreshPalette(keepHex=false,keepSliders=false){
 const d=currentProfileDraft(),strip=$('#xp-palette-strip');if(!d)return;
 for(const el of document.querySelectorAll('[data-simple-color]')){const key=el.dataset.simpleColor,c=profileColor(d,key);if(el.value!==c)el.value=c;el.parentElement.style.setProperty('--swatch',c);document.querySelector('[data-simple-hex="'+key+'"]').textContent=c.toUpperCase()}
 if(!strip)return;
 const p=profilePalette(d),color=profileColor(d,paletteTarget);
 for(const [k,v] of Object.entries({pa:p.primary,pb:p.accent,pi:p.ink,sa:p.a,sb:p.b}))strip.style.setProperty('--'+k,v);
 for(const tile of document.querySelectorAll('[data-palette-target]')){const k=tile.dataset.paletteTarget,c=profileColor(d,k);tile.setAttribute('aria-pressed',String(k===paletteTarget));tile.querySelector('.xp-color-sample').style.setProperty('--swatch',c);tile.querySelector('small').textContent=c.toUpperCase()}
 if(!$('#xp-hex'))return;
 if(!keepHex){$('#xp-hex').value=color.toUpperCase();$('#xp-hex').removeAttribute('aria-invalid');$('#xp-hex-error').textContent=''}
 $('#xp-native-color').value=color;
 const hsl=keepSliders?['hue','saturation','lightness'].map(k=>Number($('#xp-'+k).value)):hexHsl(color);
 ['hue','saturation','lightness'].forEach((k,i)=>{if(!keepSliders)$('#xp-'+k).value=hsl[i];$('#xp-'+k+'-value').textContent=hsl[i]+(i===0?'°':'%')});
 $('#xp-saturation').style.background=`linear-gradient(90deg,hsl(${hsl[0]} 0% ${hsl[2]}%),hsl(${hsl[0]} 100% ${hsl[2]}%))`;
 $('#xp-lightness').style.background=`linear-gradient(90deg,#000,hsl(${hsl[0]} ${hsl[1]}% 50%),#fff)`;
 document.querySelectorAll('[data-palette-swatch]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.paletteSwatch===color)));
 document.querySelectorAll('[data-palette-pair]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.palettePair)===selectedCollection)));
 $('#xp-apply-collection').disabled=selectedCollection<0;
 $('#xp-collection-label').textContent=selectedCollection<0?'Escolha uma paleta para combinar estilos e cores.':'Coleção selecionada: '+profileCollections[selectedCollection][0];
}
document.addEventListener('input',e=>{
 const t=e.target;if(!editPaletteAllowed())return;
 if(t.dataset.simpleColor){paletteTarget=t.dataset.simpleColor;selectedCollection=-1;setPaletteHex(t.value);return}
 if(t.id==='xp-hex'){const color=t.value.startsWith('#')?t.value:'#'+t.value;if(hexColor(color,null)){t.removeAttribute('aria-invalid');$('#xp-hex-error').textContent='';selectedCollection=-1;setPaletteHex(color,true)}else{t.setAttribute('aria-invalid','true');$('#xp-hex-error').textContent='Use seis dígitos hexadecimais, como #187F83.'}}
 if(t.id==='xp-native-color'){selectedCollection=-1;setPaletteHex(t.value)}
 if(['xp-hue','xp-saturation','xp-lightness'].includes(t.id)){selectedCollection=-1;setPaletteHex(hslHex(Number($('#xp-hue').value),Number($('#xp-saturation').value),Number($('#xp-lightness').value)),false,true)}
});
document.addEventListener('change',e=>{if(e.target.id==='xp-hex'&&hexColor(e.target.value.startsWith('#')?e.target.value:'#'+e.target.value,null))refreshPalette()});
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;if(t.id==='xp-preview-jump'){$('#xp-profile-preview')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});return}if(!editPaletteAllowed())return;const d=currentProfileDraft();
 if(t.dataset.paletteTarget){paletteTarget=t.dataset.paletteTarget;refreshPalette()}
 if(t.dataset.paletteSwatch){selectedCollection=-1;setPaletteHex(t.dataset.paletteSwatch)}
 if(t.dataset.palettePair!==undefined){const i=Number(t.dataset.palettePair),p=profileCollections[i];if(!p)return;selectedCollection=i;changeProfileOptions({primary:p[1],accent:p[2]});refreshPalette()}
 if(t.id==='xp-apply-collection'&&selectedCollection>=0){const p=profileCollections[selectedCollection];changeProfileOptions({primary:p[1],accent:p[2],...p[3],profileTone:'none',cardFinish:'none'},['nameColor']);refreshPalette()}
 if(t.id==='xp-color-clear'){selectedCollection=-1;changeProfileOptions({},[paletteTarget]);refreshPalette()}
 if(t.id==='xp-swap-colors'){selectedCollection=-1;changeProfileOptions({primary:profileColor(d,'accent'),accent:profileColor(d,'primary')});refreshPalette()}
 if(t.id==='xp-reset-colors'){selectedCollection=-1;changeProfileOptions({},['primary','accent','nameColor']);refreshPalette()}
 if(t.id==='xp-reset-styles'){selectedCollection=-1;changeProfileOptions({},Object.keys(d.profile_options||{}));refreshPalette()}
});
function validPaletteInput(){if($('#xp-hex')?.getAttribute('aria-invalid')==='true'){toast('Corrija o código HEX antes de salvar.');$('.xp-advanced').open=true;$('#xp-hex').focus();return false}return true}
document.addEventListener('input',e=>{
 const t=e.target,k=t.dataset.profileField,style=t.dataset.profileStyle;if(!k&&!style)return;const state=profileState();if(!state)return;
 if(k)state[k]=t.value;
 else{const opts={...(state.profile_options||S.me.profile_options||{})};opts[style]=style==='tag'?Number(t.value):t.value;if(style==='tag'){opts.tagLabel=S.sv.find(s=>s.id===opts.tag)?.name||''}state.profile_options=opts}
 updateProfilePreview();refreshPalette();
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
 if(t.id==='xp-save-profile'){if(!validPaletteInput())return;t.disabled=true;const payload={...draft};if(payload.profile_options)payload.profile_options=optionsForSave(payload.profile_options);try{S.me=await api('PATCH','/me',payload);draft={};drawSet();draw();toast('Perfil salvo')}finally{t.disabled=false}}
 if(t.id==='xp-save-server'){if(!validPaletteInput())return;t.disabled=true;try{const d=serverProfileDraft;await api('PATCH','/servers/'+serverProfileId+'/profile',{display:d.display,bio:d.bio,pronouns:d.pronouns,avatar:d.avatar||'',banner:d.banner||'',profile_options:optionsForSave(d.profile_options||{})});toast('Perfil do servidor salvo');if(sec==='serverprofile')await renderServerProfiles($('#sb'));await loadSv()}finally{t.disabled=false}}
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
