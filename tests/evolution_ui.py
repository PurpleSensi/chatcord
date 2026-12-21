"""End to end UI test with fake microphone, two local accounts."""
import os,pathlib,tempfile,subprocess,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3324'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ, DATA_DIR=d, PORT='3324', NODE_ENV='test', BASE_URL=base)
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
   pages=[];ctxs=[];errors=[]
   for name,w,h in [('alice',1440,900),('bruno',390,844)]:
    ctx=b.new_context(viewport={'width':w,'height':h},permissions=['microphone']);ctxs.append(ctx)
    for _ in range(80):
     try:
      if ctx.request.get(base+'/api/build').ok:break
     except Exception: time.sleep(.15)
    assert ctx.request.post(base+'/api/register',data={'email':name+'@example.test','username':name,'password':'safe-test-pass'}).ok
    p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(12000);pages.append(p)
   srv=ctxs[0].request.post(base+'/api/servers',data={'name':'Clube Evolution'}).json()
   cid=next(c['id'] for c in srv['channels'] if c['type']=='text')
   code=ctxs[0].request.post(base+'/api/servers/1/invite',data={}).json()['code']
   assert ctxs[1].request.post(base+'/api/join/'+code,data={}).ok
   assert ctxs[0].request.post(base+'/api/channels/'+str(cid)+'/messages',data={'text':'Mensagem de teste'}).ok
   a,z=pages
   for p in pages:
    p.goto(base);p.wait_for_selector('#mt')
    if p==z:p.click('#mb')
    p.click('[data-ch="'+str(cid)+'"]')
    if p==z:p.click('#mb')
    p.click('#evo-open');p.wait_for_selector('#evo-dialog[open]')
    p.wait_for_selector('#evo-poll')
   a.click('#evo-close');a.click('#search');a.fill('#query','teste');a.click('#channel-search-form button');a.wait_for_selector('#matches:has-text("Mensagem de teste")');a.click('#mo');a.locator('.m').first.hover();a.click('[data-evo-save]');a.click('#social-open');a.click('[data-evo-launch=personal]');a.wait_for_selector('#evo-body:has-text("Mensagem de teste")');a.click('#evo-close');a.click('[data-sv="1"]');a.click('[data-ch="1"]');a.click('#evo-open')
   a.click('[data-evo-tab="polls"]');a.fill('[name=question]','Melhor jogo?');a.fill('[name=options]','A\nB');a.click('#evo-poll button');a.wait_for_selector('#evo-body:has-text("Melhor jogo?")')
   z.click('[data-evo-tab="polls"]');z.wait_for_selector('#evo-body:has-text("Melhor jogo?")');z.locator('[data-evo-action="vote"]').first.click();z.wait_for_selector('#evo-body:has-text("1 voto(s)")')
   a.click('[data-evo-tab="voice"]');a.click('[data-evo-action="record"]');a.wait_for_selector('[data-evo-action="stop"]');time.sleep(1.5);a.click('[data-evo-action="stop"]');a.wait_for_selector('#evo-preview');a.click('[data-evo-action="send-voice"]')
   a.wait_for_selector('#evo-body:has-text("Mensagem de voz")')
   a.click('#evo-close');z.click('#evo-close')
   z.wait_for_selector('#msgs audio.evo-audio');assert z.locator('#msgs audio.evo-audio').count()==1
   assert not errors,errors
   print('OK UI PC/celular: central, pesquisa, favorito, enquete e áudio gravado/enviado')
   b.close()
 finally:
  server.terminate(); server.wait(timeout=8)
