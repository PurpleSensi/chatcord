// Preset themes only. Preview never changes the real interface until the server accepts.
const THEME_CHOICES=[
 ['graphite','Grafite','O visual padrão do Chatcord.',false],
 ['light','Porcelana','Superfícies claras e texto escuro.',true],
 ['midnight','Meia-noite','Tons escuros de azul e ardósia.',true],
 ['oled','Ébano','Preto profundo, ideal para telas OLED.',true],
 ['ocean','Maré','Azul petróleo e nuances do oceano.',true],
 ['forest','Floresta','Verdes profundos e discretos.',true],
 ['plum','Ameixa','Roxo suave em um fundo escuro.',true]
];
let themePreview='graphite',themeBusy=false;
const validTheme=mode=>THEME_CHOICES.some(t=>t[0]===mode)?mode:'graphite';
function activeTheme(){return actualTheme()}
function applyAccountTheme(){
 applyAppearance();const root=document.documentElement;root.dataset.theme=activeTheme();
 // Discard legacy custom properties and animation classes, including stored palettes.
 for(const k of ['ac','ac2','hi','menu','sel','btn','fx','glow','spd','rgbg'])root.style.removeProperty('--'+k);
 for(const k of ['btn','rail','tiles','logo'])root.classList.remove('rgb-'+k);
 document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--bg0').trim();
}
function themeUI(b){
 themePreview=activeTheme();
 b.innerHTML=`<section class="theme-page"><header class="theme-page-head"><p>Escolha um visual completo. Você pode experimentar qualquer tema antes de aplicar.</p></header>
 <div class="theme-preview" data-preview="${themePreview}" aria-label="Prévia com mensagens de exemplo"><div class="preview-top"><b>Chatcord</b><span>Prévia</span></div><div class="preview-layout"><div class="preview-rail"><span>C</span><span>J</span><span>+</span></div><div class="preview-body"><div class="preview-title"><b>Conversas</b><span>${ic('search',18)}</span></div><div class="preview-friend"><span class="preview-avatar" style="background:#326d76">L</span><div><b>Lia</b><small>Vamos entrar na sala?</small></div><time>Agora</time></div><div class="preview-friend"><span class="preview-avatar" style="background:#775e94">N</span><div><b>Nico</b><small>Enviei o arquivo para você.</small></div><time>12 min</time></div><div class="preview-friend"><span class="preview-avatar" style="background:#956c49">R</span><div><b>Rafa</b><small>Até mais!</small></div><time>1 h</time></div><div class="preview-composer">${ic('plus',16)} <span>Escrever mensagem</span><b>→</b></div></div></div></div>
 <div class="theme-picker" aria-label="Temas disponíveis">${THEME_CHOICES.map(([id,label,desc,paid])=>`<button type="button" class="theme-choice" data-theme-choice="${id}" aria-pressed="false"><span class="theme-swatch" data-preview="${id}"><i></i><i></i><i></i>${paid&&!S.me.premium?'<span class="theme-lock" aria-label="Premium">◆</span>':''}</span><span>${label}</span></button>`).join('')}</div>
 <div class="theme-footer"><div><h3 id="theme-name"></h3><p id="theme-description"></p><small id="theme-status" role="status"></small></div><div><button class="btn" id="theme-apply">Aplicar tema</button><button class="btn g" id="theme-plans" data-sec="prem" hidden>Ver planos</button></div></div></section>`;
 updateThemePreview();
}
function updateThemePreview(){
 const page=$('.theme-page');if(!page)return;const [id,label,desc,paid]=THEME_CHOICES.find(t=>t[0]===themePreview),locked=paid&&!S.me?.premium;
 page.querySelector('.theme-preview').dataset.preview=id;
 for(const btn of page.querySelectorAll('[data-theme-choice]')){const chosen=btn.dataset.themeChoice===id;btn.classList.toggle('selected',chosen);btn.setAttribute('aria-pressed',String(chosen))}
 $('#theme-name').textContent=label;$('#theme-description').textContent=desc;
 $('#theme-status').textContent=locked?'Disponível com Chatcord Premium.':activeTheme()===id?'Tema atual.':'Disponível em todos os seus dispositivos.';
 $('#theme-plans').hidden=!locked;const button=$('#theme-apply');button.textContent=locked?'Requer Premium':!appearance.system&&activeTheme()===id?'Tema aplicado':'Aplicar tema';button.disabled=themeBusy||locked||(!appearance.system&&activeTheme()===id);
}
document.addEventListener('click',async e=>{
 const choice=e.target.closest('[data-theme-choice]');if(choice&&!themeBusy){themePreview=validTheme(choice.dataset.themeChoice);updateThemePreview();return}
 if(!e.target.closest('#theme-apply')||themeBusy||$('#theme-apply').disabled)return;
 themeBusy=true;updateThemePreview();
 try{
  if(appearance.sync){S.me=await api('PATCH','/me',{theme:{mode:themePreview}})}else appearance.local=themePreview;appearance.system=false;saveAppearance();toast(appearance.sync?'Tema salvo na sua conta.':'Tema aplicado neste dispositivo.')
 }catch(err){toast(err.message);themeBusy=false;await refreshAccountTheme()}finally{themeBusy=false;updateThemePreview()}
});
let themeRefresh=false;
async function refreshAccountTheme(){
 if(!S.me||themeBusy||themeRefresh)return;
 themeRefresh=true;
 try{
  const m=await api('GET','/me');if(themeBusy)return;const old=activeTheme(),wasPremium=S.me.premium;
  Object.assign(S.me,{premium:m.premium,premium_until:m.premium_until,basic:m.basic,basic_until:m.basic_until,plan:m.plan,profile_options:m.profile_options,avatar:m.avatar,banner:m.banner,theme:m.theme});applyAccountTheme();
  if(old!==activeTheme()||wasPremium!==m.premium){if(!$('#set').hidden&&sec==='temas')themeUI($('#sb'));draw()}
 }catch{}finally{themeRefresh=false}
}
setInterval(()=>{if(!document.hidden)refreshAccountTheme()},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAccountTheme()});
