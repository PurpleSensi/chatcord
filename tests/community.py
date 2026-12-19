"""Social and moderation authorization test in a disposable database."""
import os, pathlib, subprocess, tempfile, time, json, urllib.request, urllib.error, http.cookiejar
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
 env=dict(os.environ,DATA_DIR=d,PORT='3347',NODE_ENV='test',ADMIN_EMAIL='admin@example.test',ADMIN_PASSWORD='password123')
 env.pop('DATABASE_URL',None)
 server=subprocess.Popen(['node','server.js'],cwd=root,env=env,stdout=subprocess.DEVNULL)
 def client():return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 a,b,c=client(),client(),client()
 def req(user,path,data=None):
  try:
   r=user.open(urllib.request.Request('http://127.0.0.1:3347/api'+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'}),timeout=5)
   return r.status,json.load(r)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 def ok(user,path,data=None):
  status,body=req(user,path,data);assert status==200,(path,status,body);return body
 try:
  for _ in range(100):
   try:
    if req(a,'/build')[0]==200:break
   except OSError:time.sleep(.1)
  ids=[]
  for client_,name in [(a,'admin'),(b,'beta'),(c,'gamma')]:
   ok(client_,'/register',{'email':name+'@example.test','username':name,'password':'password123'})
   ids.append(ok(client_,'/me')['id'])
  aid,bid,cid=ids
  assert req(a,f'/social/{bid}/messages')[0]==403
  ok(a,'/social/request',{'username':'@beta'})
  assert ok(b,'/social')['friends'][0]['incoming']
  assert req(a,f'/social/{bid}/action',{'action':'accept'})[0]==404
  assert req(c,f'/social/{bid}/messages')[0]==403
  ok(b,f'/social/{aid}/action',{'action':'accept'})
  assert ok(a,'/social')['friends'][0]['state']=='accepted'
  ok(a,f'/social/{bid}/messages',{'text':'Olá privado!'})
  assert ok(b,f'/social/{aid}/messages')[0]['text']=='Olá privado!'
  assert req(c,f'/social/{aid}/messages')[0]==403
  ok(b,f'/social/{aid}/action',{'action':'block'})
  assert req(a,f'/social/{bid}/messages',{'text':'não'} )[0]==403
  assert req(a,'/social/request',{'username':'beta'})[0]==400
  assert ok(b,'/social')['blocked'][0]['id']==aid
  ok(b,f'/social/{aid}/action',{'action':'unblock'})
  assert req(a,f'/social/{bid}/messages')[0]==403
  s=ok(a,'/servers',{'name':'Comunidade'})
  invite=ok(a,'/servers/1/invite',{})['code']
  ok(b,'/join/'+invite,{})
  ok(a,'/channels/1/messages',{'text':'Mensagem de teste'})
  mid=ok(a,'/channels/1/messages')[0]['id']
  path=f'/messages/{mid}/reaction'
  assert req(c,path,{'emoji':'👍'})[0]==403
  ok(a,path,{'emoji':'👍'});ok(a,path,{'emoji':'👍'});ok(b,path,{'emoji':'👍'})
  r=ok(a,'/channels/1/messages')[0]['reactions'][0]
  assert r=={'emoji':'👍','count':2,'mine':True},r
  ok(b,path,{'emoji':'👍','on':False})
  assert ok(b,'/channels/1/messages')[0]['reactions']==[{'emoji':'👍','count':1,'mine':False}]
  assert req(c,f'/messages/{mid}/report',{'reason':'teste'})[0]==403
  ok(b,f'/messages/{mid}/report',{'reason':'teste'})
  assert req(b,'/admin/reports')[0]==403
  assert ok(a,'/admin/reports')[0]['evidence']=='Mensagem de teste'
  print('OK amizades, autorização, DM, bloqueios, reações idempotentes e evidência de denúncia')
 finally:server.terminate();server.wait()
