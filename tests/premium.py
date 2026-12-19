import os,json,time,tempfile,subprocess,urllib.request,urllib.error,http.cookiejar,pathlib,sqlite3
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
 env=os.environ.copy();env.update(PORT='3341',DATA_DIR=d,NODE_ENV='test');env.pop('DATABASE_URL',None)
 p=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 def client():return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 admin,user=client(),client();base='http://127.0.0.1:3341/api'
 def req(c,path,data=None,method=None,headers=None):
  raw=data if isinstance(data,bytes) else json.dumps(data).encode() if data is not None else None
  h={'Content-Type':'application/json'};h.update(headers or {})
  try:
   with c.open(urllib.request.Request(base+path,data=raw,headers=h,method=method),timeout=5) as r:return r.status,json.load(r)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 try:
  for _ in range(100):
   try:
    if req(admin,'/build')[0]==200:break
   except Exception:time.sleep(.1)
  else:raise RuntimeError('Servidor não iniciou')
  assert req(admin,'/register',{'email':'admin@example.test','username':'admin','password':'password123'})[0]==200
  assert req(user,'/register',{'email':'user@example.test','username':'user','password':'password123'})[0]==200
  uid=req(user,'/me')[1]['id']
  assert req(user,'/admin/users')[0]==403
  assert req(user,f'/admin/users/{uid}/premium',{'days':30})[0]==403
  assert req(user,'/report',{'target':'usuário 1','reason':'teste'})[0]==200
  rid=req(admin,'/admin/reports')[1][0]['id']
  assert req(user,f'/admin/reports/{rid}/state',{'state':'resolved'})[0]==403
  assert req(admin,f'/admin/reports/{rid}/state',{'state':'resolved'})[0]==200
  assert req(admin,'/admin/reports')[1][0]['state']=='resolved'
  gif=b'GIF89a'+bytes(40)
  st,up=req(user,'/upload',gif,headers={'x-filename':'avatar.gif','Content-Type':'application/octet-stream'});assert st==200,(st,up)
  assert req(user,'/me',{'avatar':up['url']},method='PATCH')[0]==400
  assert req(admin,f'/admin/users/{uid}/premium',{'days':30})[0]==200
  assert req(user,'/me')[1]['premium'] is True
  assert req(user,'/me',{'avatar':up['url']},method='PATCH')[0]==200
  assert req(admin,f'/admin/users/{uid}/premium',{'days':0})[0]==200
  assert req(user,'/me')[1]['avatar']==''
  assert req(admin,f'/admin/users/{uid}/premium',{'days':30})[0]==200
  assert req(user,'/me',{'avatar':up['url']},method='PATCH')[0]==200
  with sqlite3.connect(d+'/data.db') as db:db.execute('update users set premium_until=1 where id=?',(uid,))
  p.terminate();p.wait();p=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(100):
   try:
    if req(user,'/build')[0]==200:break
   except Exception:time.sleep(.1)
  me=req(user,'/me')[1];assert me['premium'] is False and me['avatar']==''
  assert len(req(admin,'/admin/audit')[1])>=4
  print('OK acesso administrativo, denúncia, ativação/revogação/expiração e bloqueio de GIF')
 finally:
  p.terminate();p.wait(timeout=5)
