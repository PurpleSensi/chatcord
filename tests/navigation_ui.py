"""Touch navigation, menu search, profile, sessions and responsive layout."""
import os,pathlib,tempfile,subprocess,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
base='http://127.0.0.1:3421'
def swipe(p,x,y,dx,dy):
 c=p.context.new_cdp_session(p)
 c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
 for i in range(1,7):
  c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/6,'y':y+dy*i/6}]})
  p.wait_for_timeout(35)
 c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 c.detach()
 p.wait_for_timeout(450)
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3421',NODE_ENV='test',BASE_URL=base)
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
   errors=[]
   ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
   for _ in range(100):
    try:
     if ctx.request.get(base+'/api/build').ok:break
    except Exception:time.sleep(.1)
   assert ctx.request.post(base+'/api/register',data={'email':'nav@example.test','username':'navuser','display':'Navegante','password':'safe-test-pass'}).ok
   assert ctx.request.post(base+'/api/servers',data={'name':'Comunidade de teste'}).ok
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(7000)
   p.goto(base);p.wait_for_selector('#mt:has-text("#")')
   swipe(p,80,300,175,0);p.wait_for_selector('#side.open');p.click('#channels-close');p.wait_for_timeout(200);
   p.click('#bmem');p.wait_for_selector('#mem:visible');p.wait_for_selector('#mem-total:has-text("1 pessoa")')
   swipe(p,190,150,155,0);p.wait_for_selector('#mem',state='hidden')
   p.click('#bmem');p.click('#mem-close');p.wait_for_selector('#mem',state='hidden');p.wait_for_timeout(200)
   p.click('#bmem');p.click('#members-backdrop',position={'x':10,'y':300});p.wait_for_selector('#mem',state='hidden');p.wait_for_timeout(200)
   p.click('#bmem');p.wait_for_timeout(200);p.evaluate('history.back()');p.wait_for_selector('#mem',state='hidden')
   p.click('#mb');p.wait_for_selector('#side.open');swipe(p,245,74,-170,0);p.wait_for_selector('#side',state='hidden')
   p.click('#mb');p.click('#channels-close');p.wait_for_selector('#side',state='hidden');p.wait_for_timeout(200)
   p.click('#mb');p.click('#mav');p.wait_for_selector('#sb .profile-overview:visible')
   p.screenshot(path=str(root.parent/'mobile-profile-241.png'))
   p.click('#settings-back');p.wait_for_selector('#settings-nav:visible');p.screenshot(path=str(root.parent/'mobile-settings-241.png'))
   p.fill('#settings-query','video');assert p.locator('[data-setting-item]:visible').count()==1
   p.click('[data-sec=voz]:visible');p.wait_for_selector('#sb:has-text("Voz e vídeo")');assert not p.locator('#settings-nav').is_visible()
   p.click('#settings-back');p.click('#settings-nav [data-sec=sessions]');p.wait_for_selector('.session-current')
   p.wait_for_timeout(200);p.evaluate('history.back()');p.wait_for_selector('#settings-nav:visible')
   p.click('#settings-close');p.wait_for_selector('#set',state='hidden');p.wait_for_timeout(200)
   p.click('#search');p.wait_for_selector('#modal-heading:visible')
   box=p.locator('#modal-heading').bounding_box();swipe(p,box['x']+40,box['y']+8,0,130);p.wait_for_selector('#ov',state='hidden')
   p.click('#mb');p.click('#evo-open');p.wait_for_selector('#evo-dialog[open]');p.wait_for_timeout(250)
   box=p.locator('.evo-head').bounding_box();swipe(p,box['x']+50,box['y']+8,0,120);p.wait_for_selector('#evo-dialog',state='hidden')
   for width in [320,390,768,1440]:
    p.set_viewport_size({'width':width,'height':844});p.wait_for_timeout(200)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    if width<=700:
     assert p.locator('#main').bounding_box()['width']==width
     p.click('#mb');p.click('#mav');p.click('#settings-back');assert p.locator('#settings-nav').is_visible()
    elif width<=1180:
     p.click('#bmem');p.click('#mem-close');p.wait_for_timeout(200)
     p.click('#bset')
    else:
     assert p.locator('#mem').is_visible();p.click('#bset')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    p.click('#settings-close');p.wait_for_timeout(200)
   assert not errors,errors
   print('OK gestos reais emulados, fechar, voltar, pesquisa, perfil, sessões e 320/390/768/1440 px')
   browser.close()
 finally:
  server.terminate();server.wait(timeout=8)
