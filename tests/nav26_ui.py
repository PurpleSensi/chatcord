"""Navigation V26: authenticated search, activity, touch navigation, local preferences and video preview."""
import os,pathlib,tempfile,subprocess,time,sqlite3
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3461'
shots=pathlib.Path(os.getenv('NAV26_SHOTS',tempfile.gettempdir()))
shots.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3461',NODE_ENV='test',BASE_URL=base);env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
   a=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,permissions=['microphone','camera'])
   b=browser.new_context();c=browser.new_context()
   for _ in range(100):
    try:
     if a.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   def req(ctx,method,path,data=None,code=200):
    r=ctx.request.fetch(base+'/api'+path,method=method,data=data)
    assert r.status==code,(method,path,r.status,r.text())
    return r.json()
   for ctx,name,display in [(a,'alice','Alice'),(b,'bruno','Bruno'),(c,'carol','Carol')]:
    req(ctx,'POST','/register',{'email':name+'@example.test','username':name,'display':display,'password':'safe-test-pass'})
   uid=req(a,'GET','/me')['id'];bid=req(b,'GET','/me')['id'];cid3=req(c,'GET','/me')['id']
   s=req(a,'POST','/servers',{'name':'Comunidade'});sid=s['id'];cid=next(x['id'] for x in s['channels'] if x['type']=='text');voice=next(x['id'] for x in s['channels'] if x['type']=='voice')
   s2=req(a,'POST','/servers',{'name':'Projetos'});s3=req(c,'POST','/servers',{'name':'Privado'})
   secret=next(x['id'] for x in s3['channels'] if x['type']=='text')
   req(a,'POST','/social/request',{'username':'bruno'});req(b,'POST',f'/social/{uid}/action',{'action':'accept'})
   req(c,'POST','/social/request',{'username':'alice'})
   req(a,'GET','/navigation/activity')
   time.sleep(.05)
   with sqlite3.connect(d+'/data.db') as conn:
    conn.execute('INSERT INTO members(sid,uid,role) VALUES(?,?,?)',(sid,bid,'member'))
    conn.execute('INSERT INTO messages(cid,uid,text,att,fname,pinned,created) VALUES(?,?,?,?,?,?,?)',(cid,bid,'Reunião amanhã às 20h','/uploads/guia.pdf','guia.pdf',1,int(time.time()*1000)))
    conn.execute('INSERT INTO messages(cid,uid,text,created) VALUES(?,?,?,?)',(secret,cid3,'segredo reunião',int(time.time()*1000)))
   req(b,'POST',f'/social/{uid}/messages',{'text':'Reunião confirmada!'})
   r=req(a,'GET','/navigation/search?q=reunião');assert len(r['messages'])==1 and len(r['privateMessages'])==1,r
   assert not req(c,'GET','/navigation/search?q=guia')['messages']
   assert req(a,'GET','/navigation/search?type=files')['messages'][0]['fname']=='guia.pdf'
   assert not req(a,'GET','/navigation/search?q=segredo')['messages']
   assert req(a,'GET','/navigation/search?type=pins')['messages'][0]['fname']=='guia.pdf'
   assert req(a,'GET','/navigation/search?type=people&q=bru')['people'][0]['id']==bid
   req(c,'POST','/navigation/read',{'cid':cid,'created':1},403)
   act=req(a,'GET','/navigation/activity');assert act['channels'][0]['id']==cid and act['dms'][0]['id']==bid and act['requests'][0]['id']==cid3,act
   p=a.new_page();p.set_default_timeout(8500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base);p.wait_for_selector('#msgs .m');p.wait_for_selector('#nav-bottom:visible')
   p.click('#nav-bottom [data-nav-action=conversations]');p.wait_for_selector('[data-dm-peer]');p.screenshot(path=str(shots/'cc26-mobile.png'))
   p.click('#mh [data-nav-action=search]');p.fill('#nav26-q','reunião');p.wait_for_selector('.nav-result:has-text("Reunião confirmada")');p.screenshot(path=str(shots/'cc26-search.png'))
   p.click('.nav-result:has-text("Reunião confirmada")');p.wait_for_selector('#dm-log:has-text("Reunião confirmada")');p.click('#dm-back')
   p.click('#nav-bottom [data-nav-action=activity]');p.wait_for_selector('.nav-result:has-text("Pedido de amizade recebido")');p.screenshot(path=str(shots/'cc26-activity.png'));p.click('[data-nav-action=read-all]');p.wait_for_timeout(500);p.click('[data-nav-action=close]')
   act=req(a,'GET','/navigation/activity');assert not act['channels'] and not act['dms'] and len(act['requests'])==1,act
   p.click('#nav-bottom [data-nav-action=servers]');p.click(f'[data-sv="{sid}"]');p.click(f'[data-nav-channel="{cid}"]');p.click('[data-nav-toggle=favorites]');p.wait_for_selector('.nav-favorite-heading');p.click('[data-nav-category]');assert p.locator(f'[data-ch="{cid}"]').count()==1
   p.click('[data-nav-category]');p.locator(f'[data-nav-channel="{cid}"]').first.click();p.click('[data-nav-toggle=mutedChannels]');assert p.evaluate('navMuted('+str(cid)+')');p.click('[data-nav-action=organize]');p.fill('#nav-folder-name','Trabalho');p.click('[data-nav-action=new-folder]');folder=p.locator(f'[data-nav-assign="{sid}"] option').nth(1).get_attribute('value');p.select_option(f'[data-nav-assign="{sid}"]',folder);p.click(f'[data-nav-move="-1"][data-nav-id="{s2["id"]}"]');assert p.evaluate('navPrefs.order[0]')==s2['id'];p.check('#nav-compact');p.click('[data-nav-action=close]');assert p.locator('.nav-folder-group').count()==1;p.screenshot(path=str(shots/'cc26-folders.png'));p.set_viewport_size({'width':320,'height':700});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.set_viewport_size({'width':390,'height':844})
   p.reload();p.wait_for_selector('#nav-bottom:visible');assert p.evaluate('navPrefs.compact && navPrefs.favorites.includes('+str(cid)+') && navPrefs.folders[0].name==="Trabalho"')
   p.click('#nav-bottom [data-nav-action=servers]');p.click(f'[data-ch="{voice}"]');p.click('#vj');p.wait_for_selector('#voice:visible')
   # Use a genuine local camera capture while in a live call; verify the duplicate uses video only.
   p.click('#vc');p.wait_for_selector('#tiles .tile.video-active')
   p.click('#nav-bottom [data-nav-action=conversations]');p.wait_for_selector('#nav-mini:visible');assert p.evaluate('$("#nav-mini-video").srcObject.getAudioTracks().length===0 && $("#nav-mini-video").srcObject.getVideoTracks().length===1')
   p.screenshot(path=str(shots/'cc26-mini.png'));p.click('#nav-mini-label');p.wait_for_selector('#voice:visible');p.wait_for_selector('#nav-mini',state='hidden');p.click('#vl')
   desk=browser.new_context(viewport={'width':1280,'height':800},storage_state=a.storage_state()).new_page()
   desk.on('pageerror',lambda e:errors.append(str(e)));desk.goto(base);desk.wait_for_selector('#msgs .m');desk.click('#search');desk.click('.nav-switch-search');desk.wait_for_selector('#nav26-q');desk.click('[data-nav-action=close]');desk.keyboard.press('Control+k');desk.fill('#nav26-q','reunião');desk.wait_for_selector('.nav-result:has-text("Reunião confirmada")');desk.screenshot(path=str(shots/'cc26-desktop.png'))
   assert not errors,errors
   print('OK V26 search, membership and DM isolation, activity, mark read, navigation, favorites, folders, compact persistence, actual local call preview without audio duplication, desktop Ctrl+K')
   browser.close()
 finally:
  server.terminate();server.wait(timeout=8)
