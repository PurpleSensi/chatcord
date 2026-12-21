"""Run with Python, Playwright and Chromium. Starts a disposable, local server."""
import os, time, tempfile, subprocess, shutil, pathlib, sys
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3321'
root=pathlib.Path(__file__).resolve().parents[1]
screens=os.getenv("CHATCORD_SCREENSHOTS")
def shot(p,name):
 if screens: p.screenshot(path=screens+'/'+name+'.png')
def until(p,expr):
 for i in range(120):
  if p.evaluate(expr):return
  p.wait_for_timeout(100)
 raise AssertionError(expr)
def run(browser):
 errors=[]
 def account(name,width,height):
  c=browser.new_context(viewport={'width':width,'height':height},permissions=['microphone','camera'])
  def post(path,data):
   r=c.request.post(base+'/api'+path,data=data)
   assert r.ok, (r.status,r.text())
   return r.json()
  post('/register',{'email':name.lower()+'@example.test','username':name,'password':'test-pass-local'})
  p=c.new_page()
  p.set_default_timeout(11000)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:print('WARN',m.text[:130]) if m.type in ('warning','error') else None)
  return p,post
 a,pa=account('Kryzium',1440,900)
 b,pb=account('Julia',390,844)
 s=pa('/servers',{'name':'Estúdio Chatcord'})
 pb('/join/'+pa('/servers/1/invite',{})['code'],{})
 for name in ('avisos','ideias','música'):pa('/servers/1/channels',{'type':'text','name':name,'cat':'Texto'})
 pa('/servers/1/channels',{'type':'voice','name':'Conversa','cat':'Voz'})
 pa('/channels/1/messages',{'text':'Bem-vindos ao nosso servidor! Vamos testar a nova sala?'})
 pb('/channels/1/messages',{'text':'Já entrei. A gente pode revisar a apresentação juntos.'})
 for p in (a,b):
  p.goto(base);p.wait_for_selector('.m');until(p,'!!myId')
 try:
  a.fill('#txt','A reunião começa às 19h.');a.press('#txt','Enter')
  b.wait_for_selector('.m:nth-child(3)');a.wait_for_timeout(200)
  assert a.locator('.m').count()==3 and b.locator('.m').count()==3
  a.locator('.m').last.hover();a.locator('[data-pin]').last.click()
  b.wait_for_selector('.m.pinned');b.click('#search');b.click('[data-search-kind=pins]');b.wait_for_selector('#md article');b.click('#mo')
  b.click('#search');b.fill('#query','reunião');b.click('#channel-search-form button');b.click('[data-jump]');b.wait_for_selector('.jumped')
  print('OK texto sem duplicidade, busca, pin e sincronização')
  shot(a,'desktop');shot(b,'mobile')
  a.fill('#txt','rascunho');a.click('[data-ch="3"]');a.click('[data-ch="1"]');assert a.input_value('#txt')=='rascunho'
  for p in (a,b):
   if p==b:p.click('#mb')
   p.click('[data-ch="2"]');p.click('#vj');p.wait_for_selector('#vm')
  for p in (a,b):until(p,"Object.values(V.pcs).some(p=>p.pc.connectionState==='connected')")
  print('OK voz WebRTC 2 contas')
  a.click('#vm');a.click('#vd');a.locator('.tile[data-p]').first.click()
  assert a.evaluate("!V.loc.getAudioTracks()[0].enabled&&document.querySelector('.tile[data-p] audio').muted")
  a.click('#vd');assert not a.evaluate('V.loc.getAudioTracks()[0].enabled')
  a.click('#vm');assert a.evaluate('V.loc.getAudioTracks()[0].enabled')
  print('OK silenciar e ensurdecer preservam a escolha de microfone')
  a.click('#react');a.click('#hand');b.wait_for_selector('#hands');assert 'Kryzium' in b.inner_text('#hands')
  b.click('#react');b.click('[data-react="👏"]');a.wait_for_selector('#burst span')
  a.click('#react');a.click('#hand');b.wait_for_selector('#hands',state='hidden')
  print('OK reações e fila na chamada')
  a.click('#chat-toggle');a.fill('#txt','Oi da sala!');a.press('#txt','Enter')
  b.wait_for_selector('#chat-toggle b');b.click('#chat-toggle');b.wait_for_selector('#msgs .m')
  b.fill('#txt','Estou ouvindo bem.');b.press('#txt','Enter');a.wait_for_selector('#msgs .m:nth-child(2)')
  a.set_input_files('#fl',{'name':'notas.txt','mimeType':'text/plain','buffer':b'Chatcord'})
  b.wait_for_selector('.fc');shot(a,'call');shot(b,'chat')
  b.click('#close-chat');a.click('#close-chat');shot(b,'call-mobile')
  print('OK chat na chamada e anexos')
  a.click('#vc');b.wait_for_selector('.tile.video-active video')
  a.click('#vs');a.click('#mo');b.wait_for_selector('.media-chip.screen')
  until(b,"document.querySelectorAll('.tile.video-active').length===2")
  b.locator('.tile:has(.media-chip.screen) [data-focus]').click()
  b.wait_for_selector('.tile.focused')
  assert b.locator('.tile:visible').count()==1
  b.locator('.tile.focused [data-full]').click()
  until(b,"!!document.fullscreenElement")
  b.evaluate("document.exitFullscreen()")
  shot(b,'stream-mobile');shot(a,'screen')
  a.click('#vs');until(b,"!document.querySelector('.media-chip.screen')");a.click('#vc')
  until(b,"!document.querySelector('.tile.video-active')")
  print('OK câmera e tela simultâneas, foco e encerramento')
  a.click('[data-ch="1"]');a.click('[data-quick=vm]');assert a.evaluate("V.muted")
  a.click('[data-return]');a.wait_for_selector('#vm')
  for w,h in [(320,640),(390,844),(768,1024),(1024,720),(1440,900)]:
   a.set_viewport_size({'width':w,'height':h});a.wait_for_timeout(180)
   assert a.evaluate("['#main','#ctl','#workspace'].every(s=>{const d=document.querySelector(s);return d.scrollWidth<=d.clientWidth+1})"),(w,h)
   shot(a,'responsive'+str(w))
  # Check bridge request, state transitions and cancellation without using a device.
  b.evaluate("window.captured=[]; window.ChatcordNative={postMessage:text=>captured.push(JSON.parse(text))}")
  b.click('#vs');b.click('#mo')
  assert b.evaluate("captured[0].quality==='economy'&&captured[0].channel===V.cid&&captured[0].parent===myId")
  b.evaluate("window.dispatchEvent(new CustomEvent('chatcord-native-screen',{detail:{phase:'live',sharing:true,message:'Ao vivo'}}))")
  b.wait_for_selector('#share-line')
  b.click('#vs')
  assert b.evaluate("captured[1].type==='share-stop'")
  b.evaluate("window.dispatchEvent(new CustomEvent('chatcord-native-screen',{detail:{phase:'stopped',sharing:false}}))")
  print('OK solicitação e parada pela ponte Android simulada')
  b.click('#vl');until(a,"Object.keys(V.pcs).length===0")
  a.click('#vl')
  assert not errors,errors
  print('OK barra persistente, retorno, cinco larguras e saída')
 except:
  for name,p in [('a',a),('b',b)]:
   print(name, p.evaluate("({toast:document.querySelector('#toast').textContent,cid:S.cid,call:V?.cid,web:ws?.readyState,pc:V&&Object.values(V.pcs).map(p=>[p.pc.connectionState,p.pc.signalingState,p.pc.iceGatheringState,p.pc.localDescription?.type,p.pc.remoteDescription?.type,p.pc.localDescription?.sdp.includes('a=candidate:')])})"))
   shot(p,'fail'+name)
  print('Errors',errors);raise
if __name__=='__main__':
 with tempfile.TemporaryDirectory() as data:
  env=dict(os.environ,DATA_DIR=data,BASE_URL=base,PORT='3321',NODE_ENV='test')
  for k in ('DATABASE_URL','TURN_KEY_ID','TURN_KEY_API_TOKEN','ICE_SERVERS'):env.pop(k,None)
  server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
  try:
   with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,args=['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--auto-select-desktop-capture-source=Entire screen'])
    run(b);b.close()
  finally:server.terminate();server.wait()
