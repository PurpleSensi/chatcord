const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('chooser',{
  list:()=>ipcRenderer.invoke('picker-list'),
  choose:index=>ipcRenderer.send('picker-answer',index)
});
