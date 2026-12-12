const {contextBridge,ipcRenderer} = require('electron')
if(process.isMainFrame){
  contextBridge.exposeInMainWorld('desktopFiles',{
    receive(handler){ipcRenderer.once('open-file',(_,data)=>handler(data))}
  })
}
