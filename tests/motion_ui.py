"""Browser integration: synthetic moving display capture, real peer connection and talk gate."""
import os,pathlib,tempfile,subprocess,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3353'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3353',NODE_ENV='test',BASE_URL=base)
 for k in ('DATABASE_URL','ICE_SERVERS','TURN_KEY_ID','TURN_KEY_API_TOKEN'):env.pop(k,None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,args=['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
   pages=[];ctxs=[];errors=[]
   for name,w,h in [('luna',1440,900),('sol',390,844)]:
    ctx=b.new_context(viewport={'width':w,'height':h},permissions=['microphone','camera']);ctxs.append(ctx)
    for _ in range(100):
     try:
      if ctx.request.get(base+'/api/build').ok:break
     except Exception:time.sleep(.1)
    assert ctx.request.post(base+'/api/register',data={'email':name+'@example.test','username':name,'password':'safe-test-pass'}).ok
    p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(16000);pages.append(p)
   assert ctxs[0].request.post(base+'/api/servers',data={'name':'Estúdio de movimento'}).ok
   code=ctxs[0].request.post(base+'/api/servers/1/invite',data={}).json()['code']
   assert ctxs[1].request.post(base+'/api/join/'+code,data={}).ok
   a,z=pages
   for p in pages:
    p.goto(base);p.wait_for_selector('#mt')
    if p==z:p.click('#mb')
    p.click('[data-ch="2"]');p.click('#vj')
    p.wait_for_selector('#vm')
   for p in pages:p.wait_for_function("()=>Object.values(V.pcs).some(x=>x.pc.connectionState==='connected')")
   a.evaluate("""()=>{pref.ptt=true;syncMotionPrefs();sendFlags();document.activeElement.blur()}""")
   assert a.evaluate('!V.loc.getAudioTracks()[0].enabled')
   a.keyboard.down('v');assert a.evaluate('V.loc.getAudioTracks()[0].enabled')
   a.keyboard.up('v');assert a.evaluate('!V.loc.getAudioTracks()[0].enabled')
   a.locator('#ptt-hold').hover();a.mouse.down();assert a.evaluate('V.loc.getAudioTracks()[0].enabled')
   a.mouse.up();assert a.evaluate('!V.loc.getAudioTracks()[0].enabled')
   a.click('#vm');assert a.evaluate('!V.loc.getAudioTracks()[0].enabled')
   a.click('#vm');a.evaluate('pref.ptt=false;syncMotionPrefs();sendFlags()')
   assert a.evaluate('V.loc.getAudioTracks()[0].enabled')
   # A visibly moving, 60 fps synthetic stream; not a claim about physical displays.
   a.evaluate("""()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const x=c.getContext('2d');let t=0;window.motionTimer=setInterval(()=>{x.fillStyle='#103040';x.fillRect(0,0,1280,720);x.fillStyle='#4ce9bd';x.fillRect((t++*37)%1180,300,100,100);x.fillStyle='white';x.font='70px sans-serif';x.fillText('Chatcord Motion '+t,40,120)},33);return c.captureStream(30)}}""")
   a.click('#vs');a.check('[name="quality"][value="motion"]');a.click('#mo')
   z.wait_for_function("()=>Array.from(document.querySelectorAll('.tile:has(.media-chip.screen) video')).some(v=>v.videoWidth>0)")
   a.wait_for_function("()=>Object.values(V.pcs).some(p=>p.pc.getSenders().some(s=>s.track?.kind==='video'&&s.getParameters().encodings[0]?.maxBitrate))")
   before=a.evaluate("Object.values(V.pcs).flatMap(p=>p.pc.getSenders()).find(s=>s.track?.kind==='video').getParameters().encodings[0].maxBitrate")
   a.click('#stream-settings');a.check('[name="quality"][value="economy"]');a.click('#mo')
   a.wait_for_function("()=>Object.values(V.pcs).flatMap(p=>p.pc.getSenders()).find(s=>s.track?.kind==='video').getParameters().encodings[0].maxBitrate<=650000")
   after=a.evaluate("Object.values(V.pcs).flatMap(p=>p.pc.getSenders()).find(s=>s.track?.kind==='video').getParameters().encodings[0].maxBitrate")
   assert after<before,(before,after)
   assert a.evaluate("!!V.scr&&V.loc.getAudioTracks()[0].enabled")
   z.click('#stream-settings');z.wait_for_function("()=>document.querySelector('#motion-stats .motion-metrics')!==null")
   if os.getenv('CHATCORD_SCREENSHOTS'):z.screenshot(path=os.getenv('CHATCORD_SCREENSHOTS')+'/motion-mobile.png')
   z.click('#mc')
   z.wait_for_function("()=>Object.values(V.pcs).some(p=>p.motion?.width>0&&p.motion?.fps>=0)")
   a.evaluate('pref.hidePreview=true;syncMotionPrefs()')
   assert a.evaluate("getComputedStyle(document.querySelector('.tile[data-s=scr] video')).visibility==='hidden'&&V.scr.getVideoTracks()[0].enabled")
   assert not errors,errors
   print('OK controle de qualidade em chamada:',before,'->',after,'bps; PTT por teclado e pressão, prévia e estatísticas em celular')
   a.click('#vs');a.evaluate('clearInterval(motionTimer)')
   z.wait_for_function("()=>!document.querySelector('.media-chip.screen')")
   b.close()
 finally:server.terminate();server.wait()
