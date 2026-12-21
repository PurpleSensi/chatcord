"""V25.2 private conversation actions: privacy, history search, live sync, and UI."""
import os, pathlib, subprocess, tempfile, time, sqlite3, uuid
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3462'
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3462',NODE_ENV='test',BASE_URL=base)
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env)
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   a=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
   b=browser.new_context(viewport={'width':1280,'height':800})
   c=browser.new_context()
   for i in range(100):
    try:
     if a.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   def api(ctx,method,path,data=None,status=200):
    r=ctx.request.fetch(base+'/api'+path,method=method,data=data);assert r.status==status,(method,path,r.status,r.text())
    return r.json()
   for ctx,n in [(a,'rafa'),(b,'luna'),(c,'visitante')]:
    api(ctx,'POST','/register',{'email':n+'@example.test','username':n,'password':'safe-test-pass'})
    api(ctx,'PATCH','/me',{'display':n.capitalize()})
   aid=api(a,'GET','/me')['id'];bid=api(b,'GET','/me')['id']
   api(a,'POST','/social/request',{'username':'luna'});api(b,'POST',f'/social/{aid}/action',{'action':'accept'})
   # Insert old history in the disposable DB (including literal search wildcards).
   old=uuid.uuid4().hex
   with sqlite3.connect(d+'/data.db') as db:
    db.execute('insert into direct_messages(id,sender,recipient,text,created) values(?,?,?,?,?)',(old,bid,aid,'Arquivo antigo: planejamento 100% pronto.',1700000000000))
    db.executemany('insert into direct_messages(id,sender,recipient,text,created) values(?,?,?,?,?)',[(uuid.uuid4().hex,bid,aid,'planejamento linha '+str(i),1700000001000+i) for i in range(121)])
   api(a,'POST',f'/social/{bid}/messages',{'text':'Oi Luna! Vamos testar a nova versão do Chatcord?'})
   api(b,'POST',f'/social/{aid}/messages',{'text':'Sim! Vou salvar as informações importantes da conversa.'})
   api(a,'POST',f'/social/{bid}/messages',{'text':'Combinado, às 20h.'})
   latest=api(a,'GET',f'/social/{bid}/messages')[-1];mid=latest['id']
   api(c,'GET',f'/social/{aid}/search?q=planejamento',status=403)
   api(c,'POST',f'/social/saved/{mid}',{'on':True},404)
   api(c,'PATCH',f'/social/messages/{mid}',{'text':'intruso'},404)
   api(b,'PATCH',f'/social/messages/{mid}',{'text':'não é minha'},403)
   api(b,'DELETE',f'/social/messages/{mid}',status=403)
   api(a,'PATCH',f'/social/messages/{mid}',{'text':' '*2001},400)
   results=api(a,'GET',f'/social/{bid}/search?q=planejamento')
   assert len(results['items'])==30 and results['next']
   next_result=api(a,'GET',f'/social/{bid}/search?q=planejamento&before={results["next"]}')
   assert len(next_result['items'])==30 and not ({m['id'] for m in results['items']}&{m['id'] for m in next_result['items']})
   escaped=api(a,'GET',f'/social/{bid}/search?q=%25');assert [m['id'] for m in escaped['items']]==[old]
   api(a,'POST',f'/social/saved/{old}',{'on':True});api(a,'POST',f'/social/saved/{old}',{'on':True})
   assert [m['id'] for m in api(a,'GET','/social/saved')]==[old];assert api(b,'GET','/social/saved')==[]
   page=a.new_page();remote=b.new_page();errors=[]
   for pg,peer in [(page,bid),(remote,aid)]:
    pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(12000);pg.goto(base);pg.wait_for_selector('#app:visible')
    pg.evaluate('openHome()');pg.wait_for_selector(f'[data-dm-peer="{peer}"]');pg.click(f'[data-dm-peer="{peer}"]');pg.wait_for_selector(f'[data-dm-message="{mid}"]')
   page.click(f'[data-dm-menu="{mid}"]');page.wait_for_selector('[data-dm-edit]')
   page.click('[data-dm-edit]');page.fill('#dm-edit-text','Combinado, às 21h.');page.click('#mo')
   page.wait_for_selector(f'[data-dm-message="{mid}"]:has-text("às 21h")')
   remote.wait_for_selector(f'[data-dm-message="{mid}"]:has-text("às 21h")')
   assert 'editada' in remote.locator(f'[data-dm-message="{mid}"]').inner_text()
   page.click(f'[data-dm-menu="{mid}"]');page.click('[data-dm-save-action]');page.wait_for_selector(f'[data-dm-message="{mid}"] .dm-saved-mark')
   assert len(api(a,'GET','/social/saved'))==2 and api(b,'GET','/social/saved')==[]
   page.locator('#dm-log').evaluate('el=>el.scrollTop=el.scrollHeight')
   page.screenshot(path='/tmp/chatcord252-dm-mobile.png')
   page.click('#dm-search-open');page.fill('#dm-query','Arquivo antigo');page.click('#dm-search-form button')
   page.wait_for_selector('#dm-search-results:has-text("100% pronto")')
   assert page.locator('#dm-search-results [data-dm-result-save]').count()==1
   page.screenshot(path='/tmp/chatcord252-dm-search.png')
   page.click('#mo')
   # Same favorites panel for channels and private messages.
   page.click('#dm-back');page.evaluate("openDrawer()");page.click('[data-evo-launch="personal"]')
   page.wait_for_selector('#evo-body:has-text("Arquivo antigo")');assert 'Conversas privadas' in page.locator('#evo-body').inner_text()
   page.screenshot(path='/tmp/chatcord252-favorites.png')
   page.click('[data-evo-action="open-private"]');page.wait_for_selector('#dm-compose:visible')
   page.wait_for_selector(f'[data-dm-message="{mid}"]')
   page.click(f'[data-dm-menu="{mid}"]');page.click('[data-dm-delete]');page.click('#mc')
   assert page.locator(f'[data-dm-message="{mid}"]').count()==1
   page.click(f'[data-dm-menu="{mid}"]');page.click('[data-dm-delete]');page.click('#mo')
   page.wait_for_selector(f'[data-dm-message="{mid}"]',state='detached')
   remote.wait_for_selector(f'[data-dm-message="{mid}"]',state='detached')
   assert len(api(a,'GET','/social/saved'))==1
   for width in [320,390,768,1440]:
    page.set_viewport_size({'width':width,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   api(b,'POST',f'/social/{aid}/action',{'action':'block'})
   assert api(a,'GET','/social/saved')==[]
   api(a,'GET',f'/social/{bid}/search?q=planejamento',status=403)
   api(a,'POST',f'/social/saved/{old}',{'on':True},403)
   assert not errors,errors
   print('OK: conversa privada, edição/exclusão próprias, sync, busca paginada, favoritos privados e permissões')
   browser.close()
 finally:server.terminate();server.wait(timeout=8)
