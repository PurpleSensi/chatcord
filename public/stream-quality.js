// Chatcord Motion. Per-peer ceilings complement WebRTC's own congestion controller.
(function(root){
 'use strict';
 const profiles={
  auto:{label:'Automático',height:720,fps:30,bps:1800000,hint:'motion'},
  economy:{label:'Econômico',height:480,fps:15,bps:650000,hint:'motion'},
  balanced:{label:'Equilibrado',height:720,fps:30,bps:1800000,hint:'motion'},
  motion:{label:'Fluido',height:720,fps:60,bps:3000000,hint:'motion'},
  detail:{label:'Detalhado',height:1080,fps:30,bps:3200000,hint:'detail'}
 };
 const levels=[1,.75,.5,.32];
 function config(mode){return profiles[mode]||profiles.auto}
 function step(state,metrics,cap){
  const loss=metrics.loss,rtt=metrics.rtt,available=metrics.available;
  const bad=(Number.isFinite(loss)&&loss>=.08)||(Number.isFinite(rtt)&&rtt>=.65)||(Number.isFinite(available)&&available>0&&available<cap*.7);
  const good=!bad&&(Number.isFinite(loss)||Number.isFinite(rtt)||Number.isFinite(available))&&(!Number.isFinite(loss)||loss<.025)&&(!Number.isFinite(rtt)||rtt<.3)&&(!Number.isFinite(available)||available===0||available>cap*1.35);
  const n={level:Math.min(3,Math.max(0,state.level||0)),bad:bad?(state.bad||0)+1:0,good:good?(state.good||0)+1:0};
  if(n.bad>=2){n.level=Math.min(3,n.level+1);n.bad=0;n.good=0}
  if(n.good>=4){n.level=Math.max(0,n.level-1);n.bad=0;n.good=0}
  return n;
 }
 function capFor(mode,kind,count,hasScreen,level=0,mobile=false,settings={}){
  const p=config(mode),budget=Math.max(220000,Math.floor((mobile?3200000:6000000)/Math.max(1,count)));
  if(kind==='audio')return {bps:64000,kind,priority:'high'};
  let cap=kind==='screen'?p.bps:(hasScreen?420000:1100000);
  if(mobile)cap=Math.min(cap,2000000);
  cap=Math.min(cap,budget*(hasScreen?(kind==='screen'?.75:.25):.92));
  const factor=levels[level]||1;
  const bps=Math.max(150000,Math.round(cap*factor/1000)*1000);
  const target=kind==='screen'?p.height:(hasScreen?360:720);
  const short=Math.min(settings.width||target,settings.height||target);
  const chosen=Math.max(240,target*(level>=2?.65:1));
  const scale=Math.max(1,Math.round(short/chosen*100)/100);
  return {kind,bps,fps:kind==='screen'?Math.min(p.fps,mobile?30:60,level===3?15:level===2?24:60):hasScreen?15:24,scale,priority:kind==='screen'?'medium':'low',hint:kind==='screen'?p.hint:'motion'};
 }
 function metrics(report,previous=new Map()){
  const next=new Map();let available=null,rtt=null,loss=null,rx=0,tx=0,fps=null,width=null,height=null,quality=null;
  let pair=null,selected=null;
  for(const r of report.values()){
   if(r.type==='transport'&&r.selectedCandidatePairId)selected=r.selectedCandidatePairId;
   if(r.type==='candidate-pair'&&r.state==='succeeded'&&(r.nominated||r.selected))pair=r;
  }
  if(selected&&report.get)pair=report.get(selected)||pair;
  if(pair){if(Number.isFinite(pair.availableOutgoingBitrate))available=pair.availableOutgoingBitrate;if(Number.isFinite(pair.currentRoundTripTime))rtt=pair.currentRoundTripTime}
  for(const r of report.values()){
   if(r.type==='remote-inbound-rtp'){
    if(Number.isFinite(r.fractionLost))loss=Math.max(loss??0,r.fractionLost);
    if(Number.isFinite(r.roundTripTime))rtt=Math.max(rtt??0,r.roundTripTime);
   }
   if(r.type!=='inbound-rtp'&&r.type!=='outbound-rtp')continue;
   const incoming=r.type==='inbound-rtp',video=(r.kind||r.mediaType)==='video',bytes=incoming?r.bytesReceived:r.bytesSent,frames=incoming?r.framesDecoded:r.framesEncoded,old=previous.get(r.id);
   next.set(r.id,{bytes,frames,at:r.timestamp,lost:r.packetsLost,received:r.packetsReceived});
   if(old&&r.timestamp>old.at){
    const dt=(r.timestamp-old.at)/1000;
    if(Number.isFinite(bytes)&&Number.isFinite(old.bytes)&&bytes>=old.bytes){if(incoming)rx+=(bytes-old.bytes)*8/dt;else tx+=(bytes-old.bytes)*8/dt}
    if(incoming&&Number.isFinite(r.packetsLost)&&Number.isFinite(old.lost)&&Number.isFinite(r.packetsReceived)&&Number.isFinite(old.received)){
     const l=Math.max(0,r.packetsLost-old.lost),total=l+Math.max(0,r.packetsReceived-old.received);
     if(total>0)loss=Math.max(loss??0,l/total);
    }
   }
   if(video&&(incoming||width===null)){
    const f=Number.isFinite(r.framesPerSecond)?r.framesPerSecond:old&&Number.isFinite(frames)&&Number.isFinite(old.frames)&&r.timestamp>old.at?(frames-old.frames)*1000/(r.timestamp-old.at):null;
    if(Number.isFinite(f)){fps=Math.max(fps??0,Math.max(0,f))}
    if(r.frameWidth&&r.frameHeight&&r.frameWidth*r.frameHeight>(width||0)*(height||0)){width=r.frameWidth;height=r.frameHeight}
   }
   if(video&&!incoming&&r.qualityLimitationReason&&r.qualityLimitationReason!=='none')quality=r.qualityLimitationReason;
  }
  return {next,available,rtt,loss,rx,tx,fps,width,height,quality};
 }
 const applied=new WeakMap(),busy=new WeakSet();
 async function tune(sender,c){
  if(!sender?.track||busy.has(sender))return false;
  const signature=JSON.stringify(c);if(applied.get(sender)===signature)return true;
  busy.add(sender);
  try{
   if(c.hint&&'contentHint' in sender.track)try{sender.track.contentHint=c.hint}catch{}
   const set=async extended=>{
    const p=sender.getParameters();if(!p.encodings?.length)return false;
    for(const enc of p.encodings){
     enc.maxBitrate=c.bps;
     if(extended){enc.priority=c.priority;enc.networkPriority=c.priority;if(c.kind!=='audio'){enc.maxFramerate=c.fps;enc.scaleResolutionDownBy=c.scale}}
    }
    if(extended&&c.kind!=='audio')p.degradationPreference=c.hint==='detail'?'maintain-resolution':'maintain-framerate';
    await sender.setParameters(p);return true
   };
   let ok=false;
   try{ok=await set(true)}catch{try{ok=await set(false)}catch{}}
   if(ok)applied.set(sender,signature);return ok
  }finally{busy.delete(sender)}
 }
 root.ChatcordQuality={profiles,config,step,capFor,metrics,tune};
})(globalThis);
