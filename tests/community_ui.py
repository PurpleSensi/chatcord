"""Exercise the social hub on desktop and mobile using real browser sessions."""
import os,pathlib,tempfile,subprocess
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3348'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3348',NODE_ENV='test',ADMIN_EMAIL='admin@example.test',ADMIN_PASSWORD='password123')
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   errors=[]
   contexts=[browser.new_context(viewport={'width':w,'height':h}) for w,h in [(1440,900),(390,844)]]
   import time
   for _ in range(50):
    try:
     if contexts[0].request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   for ctx,name in zip(contexts,['admin','beta']):
    r=ctx.request.post(base+'/api/register',data={'email':name+'@example.test','username':name,'password':'password123'})
    assert r.ok,r.text()
   assert contexts[0].request.post(base+'/api/servers',data={'name':'Estúdio Chatcord'}).ok
   code=contexts[0].request.post(base+'/api/servers/1/invite',data={}).json()['code']
   assert contexts[1].request.post(base+'/api/join/'+code,data={}).ok
   assert contexts[0].request.post(base+'/api/channels/1/messages',data={'text':'Olá a todos'}).ok
   pages=[c.new_page() for c in contexts]
   for p in pages:
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base);p.locator('.m').wait_for()
    if p==pages[1]:p.click('#mb')
    p.click('#social-open');p.wait_for_selector('#social-home:visible')
   a,b=pages
   a.click('.social-heading [data-home-filter=add]');a.fill('#friend-name','beta');a.click('#friend-request button')
   b.click('.social-tabs [data-home-filter=pending]');b.get_by_role('button',name='Aceitar',exact=True).click()
   a.click('.social-tabs [data-home-filter=friends]');b.click('.social-tabs [data-home-filter=friends]');a.get_by_role('button',name='Conversar',exact=True).click()
   b.get_by_role('button',name='Conversar',exact=True).click()
   a.fill('#dm-text','Oi, tudo certo?');a.click('#dm-compose button[type=submit]');b.locator('#dm-log').get_by_text('Oi, tudo certo?',exact=True).wait_for()
   b.fill('#dm-text','Tudo ótimo!');b.click('#dm-compose button[type=submit]');a.locator('#dm-log').get_by_text('Tudo ótimo!',exact=True).wait_for()
   for p,label in zip(pages,['social-desktop','social-mobile']):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if os.getenv('CHATCORD_SCREENSHOTS'):p.screenshot(path=os.getenv('CHATCORD_SCREENSHOTS')+'/'+label+'.png')
    if p==b:p.click('#mb')
    p.click('[data-sv="1"]')
    if p==b:p.click('[data-ch="1"]')
    p.wait_for_selector('.m:visible')
   b.locator('.m').hover();b.locator('[data-message-react]').click()
   b.locator('[data-reaction="👍"]').click();a.locator('.reaction-chip').wait_for()
   assert a.locator('.reaction-chip span').inner_text().strip()=='1'
   assert not errors,errors
   print('OK interface de amizades, DM em tempo real e reações em desktop e celular')
   browser.close()
 finally:server.terminate();server.wait()
