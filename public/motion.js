// Quality settings, live telemetry and picture-in-picture. All measurements stay in the client.
const motion=ChatcordQuality;
const shareMode=()=>motion.profiles[pref.shareMode]?pref.shareMode:'auto';
const nativeV22=()=>nativeBridge()&&Number(window.ChatcordNativeVersion)>=22;
let motionRunning=false;
function modeFor(call){return call?.shareMode||shareMode()}
function mediaKind(call,sender){return sender.track?.kind==='audio'?'audio':call.scr?.getTracks().includes(sender.track)?'screen':'camera'}
async function tunePeer(call,p){
 if(V!==call||p.screenOnly||p.pc.signalingState==='closed')return;
 const count=Object.values(call.pcs).filter(x=>!x.screenOnly).length;
 for(const sender of p.pc.getSenders()){
  if(!sender.track)continue;
  const kind=mediaKind(call,sender),mobile=CAP.touch&&innerWidth<=900||CAP.os==='Android'||CAP.os==='iOS';
  const cap=motion.capFor(modeFor(call),kind,count,!!call.scr||nativeShareActive,p.qualityState?.level||0,mobile,sender.track.getSettings?.()||{});
  await motion.tune(sender,cap)
 }
}
function retune(){const call=V;if(call)for(const p of Object.values(call.pcs))tunePeer(call,p).catch(()=>{})}
function measured(value,fmt){return Number.isFinite(value)?fmt(value):'—'}
function netName(m){
 if(!m)return 'Medindo';
 if((m.loss??0)>=.08||(m.rtt??0)>=.65)return 'Instável';
 if((m.loss??0)>=.025||(m.rtt??0)>=.3)return 'Regular';
 return Number.isFinite(m.rtt)||Number.isFinite(m.loss)?'Boa':'Medindo';
}
function metricRows(p){
 const m=p.motion;if(!m)return '<p class="muted">Aguardando medições da conexão…</p>';
 return '<div class="motion-metrics"><span>Latência <b>'+measured(m.rtt,n=>Math.round(n*1000)+' ms')+'</b></span><span>Perda <b>'+measured(m.loss,n=>(100*n).toFixed(1)+'%')+'</b></span><span>Recebendo <b>'+measured(m.rx,n=>Math.round(n/1000)+' kb/s')+'</b></span><span>Enviando <b>'+measured(m.tx,n=>Math.round(n/1000)+' kb/s')+'</b></span><span>Vídeo <b>'+(m.width?m.width+' × '+m.height:'—')+'</b></span><span>Quadros <b>'+measured(m.fps,n=>Math.round(n)+' fps')+'</b></span></div>';
}
function motionUI(){
 if(!V)return;
 const peers=Object.values(V.pcs),connected=peers.filter(p=>p.pc.connectionState==='connected');
 const grades=connected.map(p=>netName(p.motion));
 const grade=grades.includes('Instável')?'Instável':grades.includes('Regular')?'Regular':grades.includes('Boa')?'Boa':'Medindo';
 const label=$('#connection');if(label){label.dataset.net=grade;label.setAttribute('aria-label','Detalhes da chamada: '+grade)}
 const q=$('#stream-settings');if(q){q.title='Qualidade e estatísticas · '+grade;q.setAttribute('aria-label',q.title)}
 if(!$('#ov').hidden&&$('#motion-stats')){
  $('#motion-stats').innerHTML=peers.map(p=>'<article><h4>'+esc(p.name)+(p.screenOnly?' · Tela':'')+' <span class="net-pill">'+esc(netName(p.motion))+'</span></h4>'+metricRows(p)+'</article>').join('')||'<p class="muted">Aguardando participantes.</p>';
 }
}
async function pollMotion(){
 const call=V;if(!call||motionRunning)return;motionRunning=true;
 try{
  await Promise.all(Object.values(call.pcs).map(async p=>{
   if(p.pc.connectionState!=='connected')return;
   try{
    const r=await p.pc.getStats();if(V!==call)return;
    const m=motion.metrics(r,p.motion?.next);p.motion=m;
    const sharing=!!call.scr||nativeShareActive,mobile=CAP.touch&&innerWidth<=900||CAP.os==='Android'||CAP.os==='iOS';
    const kind=sharing?'screen':'camera',budget=motion.capFor(modeFor(call),kind,Object.values(call.pcs).filter(x=>!x.screenOnly).length,sharing,0,mobile).bps;
    // A manual profile remains a ceiling; the connection is always allowed to downgrade.
    const cap=budget*[1,.75,.5,.32][p.qualityState?.level||0];
    p.qualityState=motion.step(p.qualityState||{},m,cap);
    await tunePeer(call,p)
   }catch{}
  }));
  if(V===call)motionUI()
 }finally{motionRunning=false}
}
setInterval(pollMotion,4000);
function qualityChoices(android){return android?(nativeV22()?[['auto','Automático','960 × 540 máx. • até 24 fps'],['economy','Econômico','800 × 448 máx. • até 12 fps'],['balanced','Equilibrado','960 × 540 máx. • até 24 fps'],['motion','Fluido','960 × 540 máx. • até 30 fps'],['detail','Detalhado','1280 × 720 máx. • até 20 fps']]:[['economy','Econômico','Até 800 px • 8 fps'],['balanced','Equilibrado','Até 1280 px • 15 fps']]):[['auto','Automático','720p • até 30 fps'],['economy','Econômico','480p • até 15 fps'],['balanced','Equilibrado','720p • até 30 fps'],['motion','Fluido',CAP.touch?'720p • até 30 fps':'720p • até 60 fps'],['detail','Detalhado','1080p • até 30 fps']]}
function qualityRadios(modes,current){return '<div class="quality-choices">'+modes.map(([id,title,detail])=>'<label><input type="radio" name="quality" value="'+id+'" '+(id===current?'checked':'')+'><span>'+title+'<small>'+detail+'</small></span></label>').join('')+'</div>'}
function selectedMode(android){const modes=qualityChoices(android),saved=android?pref.mobileShare:shareMode();return modes.some(m=>m[0]===saved)?saved:android&&!nativeV22()?'economy':'auto'}
function selectQuality(call,q){
 if(V!==call)return;
 const android=nativeBridge();
 if(android){pref.mobileShare=q;if(nativeV22()&&nativeShareActive)nativeBridgeSend('share-quality',call.cid,q)}
 else{pref.shareMode=q;call.shareMode=q;pref.q=motion.config(q).height;for(const p of Object.values(call.pcs))p.qualityState={};
  const track=call.scr?.getVideoTracks()[0];
  if(track){try{track.contentHint=motion.config(q).hint}catch{};const fps=motion.config(q).fps;void track.applyConstraints?.({frameRate:{ideal:CAP.touch?Math.min(fps,30):fps,max:CAP.touch?Math.min(fps,30):fps}}).catch(()=>{});}
  retune()
 }
 applyPref();toast('Qualidade: '+(motion.config(q).label))
}
function streamQualityPanel(){
 const call=V;if(!call)return;
 const android=nativeBridge(),modes=qualityChoices(android),current=selectedMode(android);
 modal('Qualidade da transmissão',qualityRadios(modes,current)+'<p class="muted">Metas de qualidade: o Chatcord ajusta a taxa conforme a conexão. A qualidade real depende da rede e do aparelho.'+(android&&!nativeV22()?' Neste APK, altere a qualidade antes de iniciar.':' Altere sem sair da chamada.')+'</p><h3>Conexão em tempo real</h3><div id="motion-stats" class="results"></div>',()=>{const q=$('#md [name=quality]:checked')?.value;if(q)selectQuality(call,q)},'Aplicar');
 motionUI();pollMotion()
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='stream-settings'){streamQualityPanel();return}
 if(b.hasAttribute('data-pip')){
  const v=b.closest('.tile')?.querySelector('video');if(!v||!v.videoWidth)return toast('Aguarde a imagem chegar.');
  try{if(document.pictureInPictureElement===v)await document.exitPictureInPicture();else if(v.requestPictureInPicture)await v.requestPictureInPicture()}catch{toast('Janela flutuante indisponível neste navegador.')}
 }
});
// Push-to-talk is a device preference; manual mute and deafen always override it.
function applyVoiceGate(){
 if(!V)return;
 const enabled=!V.muted&&!V.deafened&&(!pref.ptt||!!V.pttHeld);
 for(const t of V.loc.getAudioTracks())t.enabled=enabled;
 const b=$('#ptt-hold');
 if(b){b.setAttribute('aria-pressed',String(!!V.pttHeld&&enabled));b.textContent=V.muted||V.deafened?'Microfone silenciado':V.pttHeld?'Falando…':'Mantenha pressionado para falar';b.disabled=V.muted||V.deafened}
}
function syncMotionPrefs(){
 const b=$('#ptt-hold');if(b)b.hidden=!V||!pref.ptt;
 document.body.classList.toggle('hide-own-preview',!!pref.hidePreview);
 applyVoiceGate()
}
function holdToTalk(pressed,source){
 if(!V||!pref.ptt)return;
 if(!pressed&&source&&V.pttSource!==source)return;
 if(pressed&&(V.muted||V.deafened))return;
 V.pttHeld=pressed;V.pttSource=pressed?source:null;applyVoiceGate();sendFlags()
}
const pttButton=$('#ptt-hold');
pttButton.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();try{pttButton.setPointerCapture(e.pointerId)}catch{}holdToTalk(true,'pointer')});
for(const event of ['pointerup','pointercancel','lostpointercapture'])pttButton.addEventListener(event,()=>holdToTalk(false,'pointer'));
pttButton.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)holdToTalk(true,'button')}});
pttButton.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();holdToTalk(false,'button')}});
pttButton.addEventListener('blur',()=>holdToTalk(false,'button'));
document.addEventListener('keydown',e=>{if(!V||!pref.ptt||e.code!=='KeyV'||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target.closest?.('input,textarea,select,button,[contenteditable=true]')||!$('#ov').hidden||!$('#set').hidden)return;e.preventDefault();holdToTalk(true,'key')});
document.addEventListener('keyup',e=>{if(e.code==='KeyV')holdToTalk(false,'key')});
window.addEventListener('blur',()=>holdToTalk(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)holdToTalk(false)});
document.addEventListener('change',e=>{
 if(e.target.id==='ptt-enabled'){pref.ptt=e.target.checked;if(V){V.pttHeld=false;V.pttSource=null}applyPref();syncMotionPrefs();sendFlags()}
 if(e.target.id==='hide-preview'){pref.hidePreview=e.target.checked;applyPref();syncMotionPrefs()}
});
document.body.classList.toggle('hide-own-preview',!!pref.hidePreview);
