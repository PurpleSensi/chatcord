"""End-to-end V25 settings, account synchronization, profile, plan and DM tests."""
import os, tempfile, subprocess, pathlib, time, base64
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3457'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3457',NODE_ENV='test',BASE_URL=base,ADMIN_EMAIL='admin@example.test',ADMIN_PASSWORD='safe-test-pass')
 env.pop('DATABASE_URL',None)
 proc=subprocess.Popen(['node','server.js'],cwd=root,env=env)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   admin=browser.new_context();user=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);other=browser.new_context(viewport={'width':1280,'height':800})
   for _ in range(100):
    try:
     if admin.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   for c,n in [(admin,'admin'),(user,'testuser'),(other,'testfriend')]:
    assert c.request.post(base+'/api/register',data={'email':n+'@example.test','username':n,'password':'safe-test-pass'}).ok
   def api(c,method,path,data=None,status=200):
    r=c.request.fetch(base+'/api'+path,method=method,data=data)
    assert r.status==status,(method,path,r.status,r.text())
    return r.json()
   uid=api(user,'GET','/me')['id'];oid=api(other,'GET','/me')['id']
   def grant(tier,days):return api(admin,'POST',f'/admin/users/{uid}/premium',{'plan':tier,'days':days})
   api(user,'PATCH','/me',{'profile_options':{'decoration':'halo'}},403)
   api(user,'POST','/me/boosts',{'slot':1,'sid':1},403)
   sv=api(other,'POST','/servers',{'name':'Comunidade Teste'});sid=sv['id'];cid=sv['channels'][0]['id']
   inv=api(other,'POST',f'/servers/{sid}/invite')['code'];api(user,'POST','/join/'+inv)
   api(user,'PATCH',f'/servers/{sid}/profile',{'display':'Local'},403)
   api(user,'POST','/social/request',{'username':'testfriend'});api(other,'POST',f'/social/{uid}/action',{'action':'accept'})
   api(other,'POST',f'/social/{uid}/messages',{'text':'Mensagem de teste'})
   f=api(user,'GET','/social')['friends'][0];assert f['unread'] and f['last']['text']=='Mensagem de teste'
   page=user.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base);page.wait_for_selector('#app:visible')
   page.evaluate("openHome()");page.wait_for_selector('.dm-preview:visible')
   assert 'Mensagem de teste' in page.locator('.dm-preview').inner_text()
   page.evaluate("openSet('apar')");page.wait_for_selector('#ap-system')
   page.locator('#ap-system').check();page.emulate_media(color_scheme='light');page.wait_for_function("()=>document.documentElement.dataset.theme==='light'")
   page.locator('#ap-system').uncheck();page.wait_for_function("()=>document.documentElement.dataset.theme==='graphite'")
   page.click('#ap-plus');assert page.locator('#ap-zoom-value').inner_text()=='105%'
   page.locator('#ap-classic').check();assert page.locator('html').evaluate("el=>el.classList.contains('classic-chat')")
   page.locator('input[name=ap-preview][value=none]').check();page.click('#settings-close');assert page.locator('.dm-preview').count()==0
   page.evaluate("openSet('apar')");page.locator('input[name=ap-preview][value=unread]').check();page.click('#settings-close');page.wait_for_selector('.dm-preview')
   page.click(f'[data-dm-peer="{oid}"]');page.wait_for_selector('#dm-log .dm-item');page.wait_for_function("()=>socialData.friends.every(f=>!f.unread)")
   assert not api(user,'GET','/social')['friends'][0]['unread']
   page.evaluate("openSet('apar')");page.click('#ap-minus');page.click('#ap-reset');page.locator('#ap-classic').uncheck()
   grant('premium',30);page.evaluate('refreshAccountTheme()');page.wait_for_function("()=>S.me.premium===true")
   page.locator('#ap-sync').uncheck();page.click('[data-sec=temas]');page.click('[data-theme-choice=forest]');page.click('#theme-apply')
   page.wait_for_function("()=>document.documentElement.dataset.theme==='forest'");assert api(user,'GET','/me')['theme']['mode']=='graphite'
   page.click('#settings-back');page.locator('#ap-sync').check();page.wait_for_function("()=>appearance.sync===true");assert api(user,'GET','/me')['theme']['mode']=='forest'
   page.screenshot(path='/tmp/chatcord25-appearance.png')
   page.evaluate("openSet('perfil')");page.locator('[data-profile-field=pronouns]').fill('ele/dele');page.locator('[data-profile-field=bio]').fill('Meu perfil Chatcord');page.select_option('[data-profile-style=decoration]','halo');page.select_option('[data-profile-style=effect]','aurora');page.select_option('[data-profile-style=tag]',str(sid));page.click('#xp-save-profile');page.wait_for_function("()=>S.me.pronouns==='ele/dele'");assert api(other,'GET',f'/users/{uid}')['profile_options']['decoration']=='halo'
   page.screenshot(path='/tmp/chatcord25-profile.png')
   page.click('[data-sec=profilepreview]');page.select_option('[data-profile-style=frame]','jade');assert page.locator('.xp-frame-jade').count()==1
   assert api(user,'GET','/me')['profile_options'].get('frame')!='jade'
   page.click('#settings-back');page.click('[data-sec=serverprofile]');page.wait_for_selector('#xp-save-server');page.locator('[data-profile-field=display]').fill('Identidade local');page.click('#xp-save-server');page.wait_for_function("()=>document.querySelector('#xp-profile-preview').innerText.includes('Identidade local')")
   for _ in range(30):
    if api(other,'GET',f'/users/{uid}?server={sid}')['display']=='Identidade local':break
    time.sleep(.1)
   else:raise AssertionError('server profile not saved')
   assert api(other,'GET',f'/users/{uid}')['display']!='Identidade local'
   msg=api(user,'POST',f'/channels/{cid}/messages',{'text':'Olá, comunidade!'});assert msg['display']=='Identidade local'
   page.evaluate("openSet('prem')");page.wait_for_selector('.xp-plan-table');page.select_option('[data-boost-slot="1"]',str(sid));page.wait_for_function("()=>document.querySelector('[data-boost-slot=\"1\"]')?.value!==undefined");time.sleep(.3)
   assert api(user,'GET','/me/boosts')[0]['sid']==sid
   assert api(other,'GET','/servers')[0]['boosts']==1
   api(user,'POST','/me/boosts',{'slot':3,'sid':sid},400)
   page.screenshot(path='/tmp/chatcord25-plans.png')
   png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2Z0AAAAASUVORK5CYII=')
   r=user.request.post(base+'/api/upload',data=png,headers={'x-filename':'hello.png','Content-Type':'application/octet-stream'});assert r.ok,r.text()
   url=r.json()['url'];exp=api(user,'POST','/me/expressions',{'kind':'sticker','name':'Hello','url':url})
   tok='[[cc:sticker:'+url[9:]+']]'
   api(user,'POST',f'/channels/{cid}/messages',{'text':tok});api(other,'POST',f'/channels/{cid}/messages',{'text':tok},403)
   api(user,'POST',f'/social/{oid}/messages',{'text':tok})
   page.evaluate("openSet('expressions')");page.wait_for_selector('.xp-expression-list img')
   grant('basic',30);page.evaluate('refreshAccountTheme()');page.wait_for_function("()=>S.me.plan==='basic'")
   assert api(user,'GET','/me/boosts')==[]
   assert api(other,'GET',f'/users/{uid}?server={sid}')['display']!='Identidade local'
   assert api(user,'GET','/me')['profile_options']=={}
   assert api(user,'GET','/me/expressions')[0]['id']==exp['id']
   grant('basic',0);assert api(user,'GET','/me')['plan']=='free'
   api(user,'POST',f'/social/{oid}/messages',{'text':tok},403)
   # Zoom and settings don't overflow at common widths.
   page.evaluate("openHome();openSet('apar')")
   for width in [320,390,768,1440]:
    page.set_viewport_size({'width':width,'height':844})
    for zoom in [75,100,125]:
     page.evaluate(f'changeZoom({zoom})')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,zoom)
   assert not errors,errors
   print('OK aparência, zoom, DM não lida, sincronização, perfis, prévia, planos, boosts, expressões e revogação')
   browser.close()
 finally:proc.terminate();proc.wait(timeout=8)
