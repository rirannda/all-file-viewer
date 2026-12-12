const {app,BrowserWindow,Menu,protocol,session} = require('electron')
const {readFile,stat} = require('node:fs/promises')
const path = require('node:path')
const root = path.join(__dirname,'dist')
const home = 'afv://viewer/index.html'
const testing = process.env.AFV_SELF_TEST === '1'
const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
  '.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json',
  '.webmanifest':'application/manifest+json','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8'
}
protocol.registerSchemesAsPrivileged([{
  scheme:'afv',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}
}])
app.setName('all-file-viewer')
let win
async function resource(request){
  try {
    const url = new URL(request.url)
    const name = decodeURIComponent(url.pathname.slice(1))
    if(url.host!=='viewer'||request.method!=='GET'||!name||name.split('/').some(p=>!p||p==='.'||p==='..')||
       /[\\:\0]/.test(name)) throw Error()
    const file = path.resolve(root,name)
    if(!file.startsWith(root+path.sep)) throw Error()
    return new Response(await readFile(file),{headers:{
      'Content-Type':types[path.extname(file)]||'application/octet-stream',
      'X-Content-Type-Options':'nosniff'
    }})
  }catch{
    return new Response('Not found',{status:404})
  }
}
async function openArgument(){
  const arg = process.argv[app.isPackaged?1:2]
  if(!arg || arg.startsWith('-'))return
  const filename = path.resolve(arg)
  const info = await stat(filename)
  if(info.isFile() && info.size<=128*1024*1024 && win.webContents.getURL()===home){
    win.webContents.send('open-file',{name:path.basename(filename),bytes:await readFile(filename)})
  }
}
app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null)
  protocol.handle('afv',resource)
  session.defaultSession.setPermissionCheckHandler(()=>false)
  session.defaultSession.setPermissionRequestHandler((_,__,reply)=>reply(false))
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,reply)=>reply({cancel:true}))
  win = new BrowserWindow({
    width:1130,height:840,minWidth:430,minHeight:520,show:!testing,
    title:'all-file-viewer',backgroundColor:'#f5f8f9',icon:path.join(root,'icon.png'),
    webPreferences:{
      preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,
      webSecurity:true,backgroundThrottling:!testing
    }
  })
  const page=win.webContents
  page.setWindowOpenHandler(()=>({action:'deny'}))
  page.on('will-navigate',e=>e.preventDefault())
  page.on('will-attach-webview',e=>e.preventDefault())
  if(testing)page.on('console-message',event=>console.log(event.message))
  await win.loadURL(home)
  if(testing){
    const report=await page.executeJavaScript('('+smoke.toString()+')()')
    console.log('Smoke tests passed:',report)
    app.exit(0)
  }else openArgument().catch(()=>{})
}).catch(e=>{console.error(e);app.exit(1)})
app.on('window-all-closed',()=>app.quit())

// Executed only in the CI build, against the bundled, offline examples.
async function smoke(){
  const $=s=>document.querySelector(s)
  const samples=[...document.querySelectorAll('.sample')]
  if(samples.length!==9||!window.desktopFiles)throw Error('Home or preload unavailable')
  const media=await (await fetch('demo/checks.json')).json()
  const passed=[]
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  async function waitFor(ext,check){
    for(let i=0;i<350;i++){
      if(check())return
      if($('#stage .note b'))break
      await sleep(100)
    }
    throw Error(ext+' '+$('#stage').textContent)
  }
  for(const [ext,selector] of [['py','pre .hljs-number'],['csv','table td'],['dxf','frame'],['glb','frame'],
    ['pdf','canvas'],['docx','canvas'],['doc','canvas'],['odt','canvas'],['typ','canvas'],
    ['gpx','special'],['mxl','special'],['kif','special'],['npz','special'],...media]){
    if(ext==='odt'||ext==='doc'||selector==='special'||['images','audio','video'].includes(selector)){
      const response=await fetch('demo/house.'+ext)
      if(!response.ok)throw Error('Missing fixture: '+ext)
      const transfer=new DataTransfer()
      transfer.items.add(new File([await response.blob()],'house.'+ext))
      $('#picker').files=transfer.files
      $('#picker').dispatchEvent(new Event('change'))
    }else samples.find(b=>b.textContent.endsWith('.'+ext)).click()
    await waitFor(ext,()=>{
      const frame=$('iframe')?.contentDocument
      if(selector==='frame')return frame?.querySelector('#toolbar:not([hidden])')
      if(selector==='special')return frame?.body?.dataset.state==='ready'
      if(selector==='images')return $('#stage .sheet')
      if(selector==='audio'||selector==='video')return $('#stage '+selector)?.readyState>=2
      return $(selector)
    })
    if(selector==='images'){
      const pic=$('#stage .sheet')
      if(!(pic.naturalWidth||pic.width))throw Error('No image '+ext)
      if(['heic','heif','wbmp','dng'].includes(ext)){
        if(pic.width!==400||pic.height!==240)throw Error('Wrong dimensions '+ext)
        const px=pic.getContext('2d').getImageData(0,0,400,240).data
        let lo=255,hi=0
        for(let j=0;j<px.length;j+=4)if(px[j+3]){
          lo=Math.min(lo,px[j]);hi=Math.max(hi,px[j])
        }
        if(hi-lo<60)throw Error('Blank preview '+ext)
      }
    }
    if(selector==='video'){
      const movie=$('#stage video')
      if(movie.videoWidth!==400||movie.videoHeight!==240||movie.duration<2)throw Error('Missing frames '+ext)
      movie.muted=true
      await movie.play()
      await waitFor(ext,()=>movie.currentTime>.1)
      movie.pause()
      movie.currentTime=1.5
      await waitFor(ext,()=>!movie.seeking&&movie.readyState>=2&&Math.abs(movie.currentTime-1.5)<.15)
    }
    console.log('Passed '+ext)
    passed.push(ext)
    $('#brand').click()
  }
  return passed.join(', ')
}
