"""Search full history and navigate DMs/channels with actual emulated touch."""
import os,pathlib,tempfile,subprocess,time,sqlite3
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3422'
def swipe(p,x,y,dx):
 c=p.context.new_cdp_session(p)
 c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
 for i in range(1,7):
  c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/6,'y':y}]});p.wait_for_timeout(35)
 c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});c.detach();p.wait_for_timeout(450)
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3422',NODE_ENV='test',BASE_URL=base);env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   a=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
   b=browser.new_context()
   for _ in range(100):
    try:
     if a.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   for ctx,name in [(a,'tester'),(b,'friend')]:
    assert ctx.request.post(base+'/api/register',data={'email':name+'@example.test','username':name,'password':'safe-test-pass'}).ok
   server_data=a.request.post(base+'/api/servers',data={'name':'Comunidade'}).json()
   cid=next(x['id'] for x in server_data['channels'] if x['type']=='text')
   uid=a.request.get(base+'/api/me').json()['id']
   assert a.request.post(base+'/api/social/request',data={'username':'friend'}).ok
   assert b.request.post(base+'/api/social/'+str(uid)+'/action',data={'action':'accept'}).ok
   # Insert test history only in isolated disposable SQLite, proving old messages are searched.
   with sqlite3.connect(d+'/data.db') as conn:
    conn.execute('INSERT INTO messages(cid,uid,text,att,fname,pinned,created) VALUES(?,?,?,?,?,?,?)',(cid,uid,'Arquivo antigo único','/uploads/historico.txt','historico.txt',1,1700000000000))
    conn.executemany('INSERT INTO messages(cid,uid,text,created) VALUES(?,?,?,?)',[(cid,uid,'Linha coletiva '+str(i),1700000000100+i) for i in range(120)])
   path=base+'/api/channels/'+str(cid)+'/search'
   assert b.request.get(path).status==403
   r=a.request.get(path+'?q=coletiva').json();assert len(r['items'])==30 and r['next']
   next_r=a.request.get(path+'?q=coletiva&before='+str(r['next'])).json();assert len(next_r['items'])==30 and next_r['items'][0]['id']<r['next']
   assert a.request.get(path+'?kind=files&q=historico').json()['items'][0]['fname']=='historico.txt'
   assert a.request.get(path+'?kind=pins').json()['items'][0]['text']=='Arquivo antigo único'
   p=a.new_page();p.set_default_timeout(8000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(base);p.wait_for_selector('.m')
   assert p.locator('#mh #social-open,#mh #evo-open,#mh #pins,#mobile-profile').count()==0
   p.click('#search');p.click('[data-search-kind=files]');p.fill('#query','historico');p.click('#channel-search-form button')
   p.wait_for_selector('#matches:has-text("historico.txt")')
   p.click('[data-search-kind=pins]');p.fill('#query','');p.click('#channel-search-form button')
   p.wait_for_selector('#matches:has-text("Arquivo antigo único")');p.click('[data-search-unpin]');p.wait_for_selector('#matches:has-text("Nenhum resultado")');p.click('#mo')
   p.wait_for_timeout(200);swipe(p,70,240,175);p.wait_for_selector('#side.open');assert p.locator('#rail > button').first.get_attribute('id')=='social-open'
   p.click('#social-open');p.wait_for_selector('#social-home:visible');assert not p.locator('#set').is_visible()
   p.wait_for_selector('[data-dm-peer]')
   p.screenshot(path=str(root.parent/'home-mobile-242.png'))
   p.click('[data-dm-peer]');p.wait_for_selector('#dm-compose:visible');p.fill('#dm-text','rascunho')
   swipe(p,90,300,170);p.wait_for_selector('.social-list:visible');assert not p.locator('#dm-compose').is_visible()
   p.click('[data-dm-peer]');p.wait_for_selector('#dm-compose:visible');assert p.input_value('#dm-text')=='rascunho'
   p.screenshot(path=str(root.parent/'dm-mobile-242.png'))
   p.click('#dm-back');p.click('#mb');p.click('[data-sv="1"]');p.click('[data-ch="'+str(cid)+'"]');p.wait_for_selector('#msgs:visible')
   assert not errors,errors
   print('OK C, chat separado, swipe DM/canal, rascunho, busca anterior a 100 mensagens, anexos, fixadas, paginação e acesso negado')
   browser.close()
 finally:server.terminate();server.wait(timeout=8)
