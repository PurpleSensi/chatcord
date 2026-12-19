const {app, BrowserWindow, shell, session, desktopCapturer, dialog, Menu, ipcMain} = require('electron');
const APP_URL = 'https://chatcord1.onrender.com/';
const ORIGIN = new URL(APP_URL).origin;
app.setName('Chatcord');
if(process.platform==='win32')app.setAppUserModelId('com.chatcord.desktop');
let win, choosing=false;
function selectSource(sources){
 return new Promise(resolve=>{
  const view=new BrowserWindow({parent:win,modal:true,width:800,height:580,minWidth:420,minHeight:360,
   autoHideMenuBar:true,backgroundColor:'#191a21',webPreferences:{contextIsolation:true,nodeIntegration:false,
   sandbox:true,preload:__dirname+'/picker.cjs'}});
  let selected=null;
  const handler=(e,n)=>{
   if(e.sender!==view.webContents||e.senderFrame!==view.webContents.mainFrame)return;
   selected=Number.isInteger(n)&&n>=0?sources[n]:null;view.close();
  };
  ipcMain.handle('picker-list',e=>{
   if(e.sender!==view.webContents||e.senderFrame!==view.webContents.mainFrame)return [];
   return sources.map(x=>({name:x.name,image:x.thumbnail.toDataURL()}));
  });
  ipcMain.on('picker-answer',handler);
  view.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  view.webContents.on('will-navigate',e=>e.preventDefault());
  view.once('closed',()=>{
   ipcMain.removeHandler('picker-list');ipcMain.removeListener('picker-answer',handler);
   resolve(selected);
  });
  view.loadFile(__dirname+'/picker.html').catch(()=>{if(!view.isDestroyed())view.close()});
 });
}
function trusted(url){try{return new URL(url).origin===ORIGIN}catch{return false}}
app.whenReady().then(()=>{
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>{
    callback(!!contents && trusted(contents.getURL()) && (!details.requestingUrl||trusted(details.requestingUrl)) && ['media','microphone','camera','notifications','fullscreen','display-capture'].includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((contents,permission,origin)=>{
    return trusted(origin) && ['media','microphone','camera','notifications','fullscreen','display-capture'].includes(permission);
  });
  session.defaultSession.setDisplayMediaRequestHandler(async (request,callback)=>{
    if(choosing||!win||!request.frame||request.frame!==win.webContents.mainFrame||
       !trusted(request.frame.url)||!request.videoRequested){callback({});return}
    choosing=true;
    let chosen;
    try{
      const items=await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:320,height:180}});
      if(items.length&&win)chosen=await selectSource(items);
      if(!win||win.isDestroyed()||request.frame!==win.webContents.mainFrame||!trusted(win.webContents.getURL()))chosen=null;
    }catch{chosen=null}finally{choosing=false}
    callback(chosen?{video:chosen}:{});
  },{useSystemPicker:true});
  win=new BrowserWindow({icon:__dirname+'/assets/chatcord.ico',width:1360,height:820,minWidth:380,minHeight:520,backgroundColor:'#18191f',autoHideMenuBar:true,show:false,webPreferences:{preload:__dirname+'/preload.cjs',contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,backgroundThrottling:false}});
  win.once('ready-to-show',()=>win.show());
  win.webContents.setWindowOpenHandler(({url})=>{if(trusted(url)){win.loadURL(url)}else if(/^https:\/\//.test(url))shell.openExternal(url);return {action:'deny'}});
  win.webContents.on('will-navigate',(event,url)=>{if(!trusted(url)){event.preventDefault();if(/^https:\/\//.test(url))shell.openExternal(url)}});
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  win.webContents.on('render-process-gone',()=>{dialog.showMessageBox(win,{type:'warning',message:'A janela teve um problema. Reinicie o Chatcord.'})});
  win.webContents.on('before-input-event',(e,key)=>{
    if(key.type==='keyDown'&&key.key==='F11'&&win){e.preventDefault();win.setFullScreen(!win.isFullScreen())}
  });
  const load=()=>win?.loadURL(APP_URL).catch(async()=>{
    if(!win||win.isDestroyed())return;
    const {response}=await dialog.showMessageBox(win,{type:'warning',message:'Não foi possível conectar ao Chatcord.',buttons:['Tentar novamente','Fechar'],cancelId:1});
    if(response===0)load();else win?.close();
  });
  load();
  win.on('closed',()=>win=null);
  Menu.setApplicationMenu(null);
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
