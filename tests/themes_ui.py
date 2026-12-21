"""Premium authority, persisted preset, legacy migration and mobile/desktop Home."""
import os, tempfile, subprocess, pathlib, sqlite3, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3423'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3423',NODE_ENV='test',BASE_URL=base,ADMIN_EMAIL='admin@example.test',ADMIN_PASSWORD='safe-test-pass')
 env.pop('DATABASE_URL',None)
 proc=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   admin=browser.new_context();user=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
   for _ in range(100):
    try:
     if admin.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   for c,n in [(admin,'admin'),(user,'themeuser')]:
    assert c.request.post(base+'/api/register',data={'email':n+'@example.test','username':n,'password':'safe-test-pass'}).ok
   uid=user.request.get(base+'/api/me').json()['id']
   patch=lambda t:user.request.patch(base+'/api/me',data={'theme':t})
   grant=lambda days:admin.request.post(base+f'/api/admin/users/{uid}/premium',data={'days':days})
   assert patch({'mode':'light'}).status==403
   assert patch({'mode':'graphite','btn':'#ff0000','rgb':1}).status==400
   with sqlite3.connect(d+'/data.db') as conn:conn.execute("update users set theme=? where id=?",('{"mode":"light","btn":"#ff0000","rgb":1}',uid))
   assert user.request.get(base+'/api/me').json()['theme']=={'mode':'graphite'}
   page=user.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base);page.wait_for_selector('#social-home:visible')
   # New account without any servers: Home is reachable and the sole friend navigation.
   assert page.locator('[data-home-filter]').count()==4
   assert page.locator('#social-open').count()==1
   page.click('#mb');page.wait_for_selector('#social-open:visible')
   page.evaluate("window.initialC=document.querySelector('#social-open');draw();draw()")
   assert page.evaluate("window.initialC===document.querySelector('#social-open')")
   page.click('#social-open');page.wait_for_selector('.social-list:visible')
   page.click('[data-home-filter=add]');page.wait_for_selector('#friend-name:visible')
   page.click('[data-home-filter=friends]');page.wait_for_selector('#social-contacts:visible')
   page.click('#mb');page.click('#bset');page.click('[data-sec=apar]');page.click('[data-sec=temas]');page.wait_for_selector('.theme-page:visible')
   assert page.locator('#sb input[type=color],#sb #rg,#sb #fx,#sb #sp').count()==0
   assert page.locator('[data-theme-choice]').count()==7
   page.click('[data-theme-choice=light]');assert not page.locator('#theme-apply').is_enabled()
   assert page.locator('.theme-preview').get_attribute('data-preview')=='light'
   assert page.locator('html').get_attribute('data-theme')=='graphite'
   assert grant(30).ok
   page.evaluate('refreshAccountTheme()');page.wait_for_function("()=>S.me.premium===true")
   page.click('[data-theme-choice=oled]');page.click('#theme-apply');page.wait_for_function("()=>document.documentElement.dataset.theme==='oled'")
   assert user.request.get(base+'/api/me').json()['theme']=={'mode':'oled'}
   page.screenshot(path='/tmp/chatcord-theme-mobile.png')
   page.reload();page.wait_for_selector('#social-home:visible');assert page.locator('html').get_attribute('data-theme')=='oled'
   for width in [320,390,768,1024,1440]:
    page.set_viewport_size({'width':width,'height':844});page.wait_for_timeout(120)
    if width<=700:page.click('#mb')
    page.click('#bset');page.click('[data-sec=apar]');page.click('[data-sec=temas]');page.wait_for_selector('.theme-page:visible')
    page.click('[data-theme-choice=light]');page.click('#theme-apply');page.wait_for_function("()=>document.documentElement.dataset.theme==='light'")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if width==1440:page.screenshot(path='/tmp/chatcord-theme-desktop.png')
    page.click('[data-theme-choice=plum]');page.click('#theme-apply');page.wait_for_function("()=>document.documentElement.dataset.theme==='plum'")
    page.click('#settings-close')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert grant(0).ok
   page.evaluate('refreshAccountTheme()');page.wait_for_function("()=>document.documentElement.dataset.theme==='graphite'")
   assert user.request.get(base+'/api/me').json()['theme']=={'mode':'graphite'}
   assert patch({'mode':'plum'}).status==403
   assert not errors,errors
   print('OK Premium no servidor, validação de dados antigos, prévia, sincronização, revogação, botão C estável e 320/390/768/1024/1440 px')
   browser.close()
 finally:proc.terminate();proc.wait(timeout=8)
