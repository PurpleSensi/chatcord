const {app, BrowserWindow, shell, session, desktopCapturer, dialog, Menu} = require('electron');
const APP_URL = 'https://chatcord1.onrender.com/';
const ORIGIN = new URL(APP_URL).origin;
let win;
function trusted(url){try{return new URL(url).origin===ORIGIN}catch{return false}}
app.whenReady().then(()=>{
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>{
    callback(trusted(contents.getURL()) && ['media','microphone','camera','notifications','fullscreen','display-capture'].includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((contents,permission,origin)=>{
    return origin===ORIGIN && ['media','microphone','camera','notifications','fullscreen','display-capture'].includes(permission);
  });
  session.defaultSession.setDisplayMediaRequestHandler(async (request,callback)=>{
    try{
      if(!trusted(request.frame.url)){callback({});return;}
      const sources=await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}});
      if(!sources.length){callback({});return;}
      const selected=dialog.showMessageBoxSync(win,{type:'question',title:'Compartilhar tela — Chatcord',message:'Selecione o que deseja compartilhar',buttons:[...sources.map(x=>x.name),'Cancelar'],cancelId:sources.length,noLink:true});
      if(selected>=0 && selected<sources.length)callback({video:sources[selected]});else callback({});
    }catch(e){console.error('Captura de tela:',e);callback({});}
  },{useSystemPicker:true});
  win=new BrowserWindow({width:1360,height:820,minWidth:380,minHeight:520,backgroundColor:'#18191f',autoHideMenuBar:true,show:false,webPreferences:{preload:__dirname+'/preload.cjs',contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,backgroundThrottling:false}});
  win.once('ready-to-show',()=>win.show());
  win.webContents.setWindowOpenHandler(({url})=>{if(trusted(url)){win.loadURL(url)}else if(/^https:\/\//.test(url))shell.openExternal(url);return {action:'deny'}});
  win.webContents.on('will-navigate',(event,url)=>{if(!trusted(url)){event.preventDefault();if(/^https:\/\//.test(url))shell.openExternal(url)}});
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  win.webContents.on('render-process-gone',()=>{dialog.showMessageBox(win,{type:'warning',message:'A janela teve um problema. Reinicie o Chatcord.'})});
  win.loadURL(APP_URL);
  win.on('closed',()=>win=null);
  Menu.setApplicationMenu(null);
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
