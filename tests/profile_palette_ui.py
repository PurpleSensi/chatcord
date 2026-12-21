"""V25.2 regression: editable dual-color profiles, contrast, presets and persistence."""
import os, pathlib, subprocess, tempfile, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3461'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3461',NODE_ENV='test',BASE_URL=base,ADMIN_EMAIL='admin@example.test',ADMIN_PASSWORD='safe-test-pass')
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env)
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   admin=browser.new_context(); user=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); viewer=browser.new_context()
   for i in range(100):
    try:
     if admin.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   def api(c,method,path,data=None,status=200):
    r=c.request.fetch(base+'/api'+path,method=method,data=data)
    assert r.status==status,(path,r.status,r.text())
    return r.json()
   for c,n in [(admin,'admin'),(user,'paletteuser'),(viewer,'paletteviewer')]:
    api(c,'POST','/register',{'email':n+'@example.test','username':n,'password':'safe-test-pass'})
   uid=api(user,'GET','/me')['id']
   api(user,'PATCH','/me',{'profile_options':{'primary':'#abcdef'}},403)
   api(user,'PATCH','/me',{'profile_options':{'nameColor':'#ffffff'}},403)
   page=user.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base);page.wait_for_selector('#app:visible')
   page.evaluate("openSet('perfil')")
   assert page.locator('[data-simple-color=primary]').is_disabled()
   page.click('[data-sec=profilepreview]');page.click('[data-palette-pair="1"]');page.click('.xp-advanced summary');page.click('#xp-apply-collection')
   assert page.locator('.xp-frame-violet').count()==1
   assert api(user,'GET','/me')['profile_options']=={}
   api(admin,'POST',f'/admin/users/{uid}/premium',{'plan':'premium','days':30})
   page.evaluate('refreshAccountTheme()');page.wait_for_function('()=>S.me.premium')
   page.evaluate("openSet('perfil')")
   api(user,'PATCH','/me',{'profile_options':{'primary':'#123456;display:none'}},400)
   api(user,'PATCH','/me',{'profile_options':{'primary':['#123456']}},400)
   api(user,'PATCH','/me',{'profile_options':{'cardFinish':'unknown'}},400)
   card=page.locator('#xp-profile-preview .xp-profile')
   assert not page.locator('#xp-hex').is_visible()
   page.locator('[data-simple-color=primary]').fill('#203f70')
   assert card.evaluate("e=>e.style.getPropertyValue('--profile-primary')")=='#203f70'
   assert page.locator('[data-simple-hex=primary]').inner_text()=='#203F70'
   page.click('.xp-advanced summary');assert page.locator('#xp-hex').is_visible()
   page.click('[data-palette-target=primary]');page.fill('#xp-hex','#203F70')
   assert card.evaluate("e=>e.style.getPropertyValue('--profile-primary')")=='#203f70'
   bg1=card.evaluate("e=>getComputedStyle(e).backgroundImage")
   page.click('[data-palette-target=accent]');page.fill('#xp-hex','#F0A4B1')
   assert card.evaluate("e=>e.style.getPropertyValue('--profile-accent')")=='#f0a4b1'
   assert card.evaluate("e=>getComputedStyle(e).backgroundImage")!=bg1
   # Validate the base gradient has readable text on both ends; sample intermediates too.
   assert page.evaluate("""()=>['#ffffff','#080811','#ff0000','#00ff00','#0000ff','#d5b7ff'].every(a=>['#ffffff','#000000','#ffff00','#6600cc'].every(b=>['none','dark','light'].every(t=>{const p=profilePalette({profile_options:{primary:a,accent:b,profileTone:t}});return Array.from({length:11},(_,i)=>mixProfile(p.a,p.b,i/10)).every(c=>profileContrast(p.ink,c)>=4.5)})))""")
   page.fill('#xp-hex','#oops');assert page.locator('#xp-hex').get_attribute('aria-invalid')=='true'
   page.click('#xp-save-profile');assert api(user,'GET','/me')['profile_options']=={}
   page.click('[data-palette-swatch="#78c5b6"]')
   assert page.locator('#xp-hex').input_value()=='#78C5B6'
   page.locator('#xp-hue').fill('170')
   assert page.locator('#xp-hue-value').inner_text()=='170°'
   page.click('[data-palette-pair="2"]');page.click('#xp-apply-collection')
   page.click('#xp-swap-colors')
   assert card.evaluate("e=>e.style.getPropertyValue('--profile-primary')")=='#eac69a'
   page.click('[data-palette-target=nameColor]');page.fill('#xp-hex','#FFFFFF')
   page.select_option('[data-profile-style=profileTone]','dark')
   page.select_option('[data-profile-style=cardFinish]','vertical')
   page.select_option('[data-profile-style=nameEffect]','underline')
   page.select_option('[data-profile-style=bannerPosition]','top')
   page.click('#xp-save-profile');page.wait_for_function("()=>S.me.profile_options.cardFinish==='vertical'")
   o=api(viewer,'GET',f'/users/{uid}')['profile_options']
   assert o['primary']=='#eac69a' and o['accent']=='#9b523e' and o['nameColor']=='#ffffff' and o['frame']=='copper' and o['nameEffect']=='underline',o
   page.reload();page.wait_for_selector('#app:visible');page.evaluate("openSet('perfil')")
   assert page.locator('[data-simple-hex=accent]').inner_text()=='#9B523E'
   assert not page.locator('#xp-hex').is_visible()
   # Confirm actual remote user card uses the same new style.
   remote=viewer.new_page();remote.goto(base);remote.wait_for_selector('#app:visible')
   assert remote.evaluate("""async id=>{const u=await api('GET','/users/'+id); const holder=document.createElement('div');holder.innerHTML=profileCard(u);document.body.append(holder);const card=holder.firstChild;const ok=card.classList.contains('xp-finish-vertical')&&card.style.getPropertyValue('--profile-accent')==='#9b523e'&&card.querySelector('.xp-name-effect-underline');holder.remove();return !!ok}""",uid)
   for width in [320,390,768,1440]:
    page.set_viewport_size({'width':width,'height':844})
    assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"),width
    assert page.locator('.xp-palette').evaluate("e=>e.scrollWidth<=e.clientWidth+2"),width
    page.locator('#sb').evaluate('e=>e.scrollTop=0')
    if width in (390,1440):page.screenshot(path=f'/tmp/chatcord252-profile-{width}.png')
   sv=api(viewer,'POST','/servers',{'name':'Teste de cores'});sid=sv['id']
   inv=api(viewer,'POST',f'/servers/{sid}/invite')['code'];api(user,'POST','/join/'+inv)
   page.reload();page.wait_for_selector('#app:visible');page.evaluate("openSet('serverprofile')");page.wait_for_selector('#xp-save-server')
   page.click('[data-palette-pair="4"]');page.click('#xp-save-server')
   page.wait_for_function("()=>serverProfileDraft?.profile_options.primary==='#184e3a'")
   for _ in range(30):
    if api(viewer,'GET',f'/users/{uid}?server={sid}')['profile_options'].get('accent')=='#a7c979':break
    time.sleep(.15)
   else:raise AssertionError('Server palette not saved')
   assert api(viewer,'GET',f'/users/{uid}')['profile_options']['accent']=='#9b523e'
   page.evaluate("openSet('perfil')");page.click('#xp-reset-styles');page.click('#xp-save-profile');page.wait_for_function("()=>Object.keys(S.me.profile_options).length===0")
   assert api(user,'GET','/me')['profile_options']=={}
   assert not errors,errors
   print('OK: paleta, HEX, HSL, cores duplas, contraste, coleções, prévia livre, persistência, perfis locais e responsividade')
   browser.close()
 finally:server.terminate();server.wait(timeout=8)
