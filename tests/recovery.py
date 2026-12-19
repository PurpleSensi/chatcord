import json, os, re, subprocess, tempfile, time, urllib.request, urllib.error, http.cookiejar, pathlib, sqlite3
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
 env=os.environ.copy(); env.update(PORT='3335',DATA_DIR=d,NODE_ENV='test',MAIL_TEST_SINK=d+'/mailbox',RESET_CODE_SECRET='test-only-secret-12345678901234567890')
 env.pop('DATABASE_URL',None)
 p=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 base='http://127.0.0.1:3335/api'; jar=http.cookiejar.CookieJar();cli=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
 def req(path,data=None,method=None):
  raw=None if data is None else json.dumps(data).encode(); q=urllib.request.Request(base+path,data=raw,headers={'Content-Type':'application/json'},method=method)
  try:
   with cli.open(q,timeout=4) as r:return r.status,json.load(r)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 try:
  for _ in range(80):
   try:
    if req('/build')[0]==200:break
   except Exception:time.sleep(.1)
  else:raise RuntimeError('server did not start')
  assert req('/register',{'email':'a@example.test','username':'w3','display':'Jogador','password':'old-password'})[0]==200
  assert req('/me')[1]['display']=='Jogador'
  assert req('/me/username',{'username':'abc','password':'wrong'})[0]==400
  assert req('/me/username',{'username':'abc','password':'old-password'})[1]['username']=='abc'
  assert req('/forgot',{'email':'nobody@example.test'})==(200,{'ok':True})
  assert req('/forgot',{'email':'a@example.test'})==(200,{'ok':True})
  lines=[json.loads(x) for x in pathlib.Path(d+'/mailbox').read_text().splitlines()]
  code=re.search(r'\b\d{8}\b',lines[-1]['text']).group()
  data={'email':'a@example.test','code':'00000000' if code!='00000000' else '11111111','password':'new-password'}
  assert req('/reset',data)[0]==400
  data['code']=code
  assert req('/reset',data)[0]==200
  assert req('/me')[0]==401
  assert req('/reset',data)[0]==400
  assert req('/login',{'email':'a@example.test','password':'old-password'})[0]==401
  assert req('/login',{'email':'a@example.test','password':'new-password'})[0]==200
  print('OK usuário sem sublinhado, perfil, senha, código único e encerramento de sessão')
  assert req('/forgot',{'email':'a@example.test'})[0]==200
  code=re.search(r'\b\d{8}\b',json.loads(pathlib.Path(d+'/mailbox').read_text().splitlines()[-1])['text']).group()
  with sqlite3.connect(d+'/data.db') as db:db.execute('update password_resets set exp=1')
  assert req('/reset',{'email':'a@example.test','code':code,'password':'another-password'})[0]==400
  print('OK código expirado rejeitado')
  assert req('/register',{'email':'b@example.test','username':'bb','password':'test-password'})[0]==200
  assert req('/forgot',{'email':'b@example.test'})[0]==200
  code=re.search(r'\b\d{8}\b',json.loads(pathlib.Path(d+'/mailbox').read_text().splitlines()[-1])['text']).group()
  wrong='00000000' if code!='00000000' else '11111111'
  for _ in range(5):assert req('/reset',{'email':'b@example.test','code':wrong,'password':'test-password'})[0]==400
  assert req('/reset',{'email':'b@example.test','code':code,'password':'test-password'})[0]==400
  print('OK bloqueio após cinco tentativas erradas')
 finally:
  p.terminate();p.wait(timeout=5)
