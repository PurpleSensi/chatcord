import os,tempfile,subprocess,time,json,re,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
 env=os.environ.copy();env.update(PORT='3336',DATA_DIR=d,NODE_ENV='test',MAIL_TEST_SINK=d+'/mail',RESET_CODE_SECRET='test-only-secret-12345678901234567890');env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  time.sleep(1)
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
   page=browser.new_page(viewport={'width':1280,'height':800});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto('http://localhost:3336/');page.wait_for_selector('#af')
   page.screenshot(path=str(root.parent/'shots-v18/login.png'))
   page.click('#tg');page.fill('[name=email]','a@example.test');page.fill('[name=username]','w3');page.fill('[name=display]','W3');page.fill('[name=password]','old-password')
   page.screenshot(path=str(root.parent/'shots-v18/register.png'))
   page.click('#ab');page.wait_for_selector('#app:not([hidden])');assert page.locator('#mnm').inner_text().startswith('W3')
   page.click('#bset');page.wait_for_selector('#sb .profile-overview');page.screenshot(path=str(root.parent/'shots-v18/profile.png'))
   page.click('#settings-nav [data-sec=conta]');page.click('#edit-username');page.fill('#new-username','b2');page.fill('#username-password','old-password');page.click('#mo');page.wait_for_selector("#sb:has-text('@b2')")
   page.click('[data-sec=out]');page.wait_for_selector('#auth:not([hidden])');page.click('#fg');page.fill('[name=email]','a@example.test');page.click('#ab');page.wait_for_selector('#fcode:not([hidden])')
   code=re.search(r'\b\d{8}\b',json.loads(pathlib.Path(d+'/mail').read_text().splitlines()[-1])['text']).group()
   page.fill('[name=code]',code);page.fill('[name=password]','new-password');page.click('#ab');page.wait_for_selector("#fg:visible")
   page.fill('[name=password]','new-password');page.click('#ab');page.wait_for_selector('#app:not([hidden])')
   assert not errors,errors
   print('OK cadastro visual, edição de usuário e recuperação de senha na interface')
   browser.close()
 finally:
  server.terminate();server.wait(timeout=5)
