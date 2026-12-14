import {iconPNG} from './bitmap.js'
import {MiB,decode,size} from './helpers.js'
function error(userMessage){return Object.assign(Error(userMessage),{userMessage})}
function check(file,limit){
  if(file.size>limit*MiB)throw error('このプレビューは '+limit+' MiB までです。')
}
function timeout(promise,limit=45000){
  let id
  return Promise.race([promise,new Promise((_,reject)=>{
    id=setTimeout(()=>reject(error('読み込みがタイムアウトしました。')),limit)
  })]).finally(()=>clearTimeout(id))
}
async function buffer(path){
  const r=await fetch(path)
  if(!r.ok)throw error('必要なファイルを取得できません。通信状況を確認してください。')
  return r.arrayBuffer()
}
export async function showFrame(ui,special=false){
  const {file,ext,display,dispose,active}=ui
  check(file,32)
  const bytes=await file.arrayBuffer()
  if(!active())return
  const frame=ui.el('iframe')
  frame.title=special?'専用プレビュー':'図面・3Dプレビュー'
  function transfer(e){
    if(e.source!==frame.contentWindow||e.origin!==location.origin||e.data!=='cad-input')return
    window.removeEventListener('message',transfer)
    frame.contentWindow.postMessage(bytes,location.origin,[bytes])
  }
  window.addEventListener('message',transfer)
  dispose(()=>window.removeEventListener('message',transfer))
  frame.src=(special?'preview/special.html#':'preview/index.html#')+encodeURIComponent(ext)
  display('',frame)
}
async function convert(ui,typ){
  check(ui.file,typ?2:32)
  ui.note(typ?'Typst をコンパイル中…':'Office 文書を変換中…',true)
  const names=['BIZUDPGothic-Regular.ttf','BIZUDPGothic-Bold.ttf']
  if(typ)names.unshift('LibertinusSerif-Regular.otf','LibertinusSerif-Bold.otf','LibertinusSerif-Italic.otf',
    'LibertinusSerif-BoldItalic.otf','NewCMMath-Regular.otf','DejaVuSansMono.ttf')
  const [input,fonts,wasm]=await Promise.all([ui.file.arrayBuffer(),
    Promise.all(names.map(f=>buffer('preview/fonts/'+f))),typ?buffer('preview/compiler.wasm'):null])
  ui.signal.throwIfAborted()
  const worker=new Worker(typ?'preview/typst.js':'preview/office.js')
  try{
    const result=await timeout(new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data)
      worker.onerror=()=>reject(error('変換処理を起動できませんでした。'))
      ui.dispose(()=>reject(Error('closed')))
      worker.postMessage({input,fonts,wasm,ext:ui.ext},[input,...fonts,...(wasm?[wasm]:[])])
    }),180000)
    if(result.error)throw error(result.error.replace('Android System WebView','ブラウザー').replace('WebView','ブラウザー'))
    if(!result.pdf?.length || result.pdf.length>32*MiB)throw error('PDF を作成できないか、出力が 32 MiB を超えています。')
    return result.pdf
  }finally{worker.terminate()}
}
function zoom(ui,node,extra=[]){
  let scale=1,x=0,y=0,rotation=0
  const {stage,button,el}=ui
  const percent=el('span')
  node.className='sheet'
  node.draggable=false
  ui.display('zoom',node)
  const points=new Map()
  function draw(){
    const swap=rotation%180!==0
    const w=node.naturalWidth||node.width,h=node.naturalHeight||node.height
    const fit=Math.min((stage.clientWidth-20)/(swap?h:w),(stage.clientHeight-20)/(swap?w:h))
    node.style.transform='translate(-50%,-50%) translate('+x+'px,'+y+'px) rotate('+rotation+'deg) scale('+fit*scale+')'
    percent.textContent=Math.round(scale*100)+'%'
  }
  function reset(){x=y=0;scale=1;draw()}
  function magnify(f,cx=0,cy=0){
    const next=Math.min(14,Math.max(.25,scale*f))
    x=(x-cx)*next/scale+cx;y=(y-cy)*next/scale+cy
    scale=next;draw()
  }
  const gesture=()=>{
    const [a,b]=points.values()
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:a
  }
  const local=e=>{
    const r=stage.getBoundingClientRect()
    return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2}
  }
  const on=(type,fn)=>stage.addEventListener(type,fn,{passive:false,signal:ui.signal})
  on('wheel',e=>{e.preventDefault();const p=local(e);magnify(e.deltaY>0?.89:1.12,p.x,p.y)})
  on('dblclick',()=>scale===1?magnify(2):reset())
  on('pointerdown',e=>{
    if(points.size===2)return
    stage.setPointerCapture(e.pointerId);points.set(e.pointerId,local(e))
  })
  on('pointermove',e=>{
    if(!points.has(e.pointerId))return
    const a=gesture()
    points.set(e.pointerId,local(e))
    const b=gesture()
    if(a.d)magnify(b.d/a.d,a.x,a.y)
    x+=b.x-a.x;y+=b.y-a.y;draw()
  })
  for(const type of ['pointercancel','lostpointercapture','pointerup'])on(type,e=>points.delete(e.pointerId))
  ui.actions(...extra,button('−',()=>magnify(.8)),percent,button('＋',()=>magnify(1.25)),
    button('回転',()=>{rotation+=90;reset()}),button('全体',reset))
  const observer=new ResizeObserver(draw)
  ui.dispose(()=>observer.disconnect())
  observer.observe(stage)
  draw()
  return reset
}
export async function renderPages(ui,kind){
  const {active,dispose,el,button,guarded}=ui
  check(ui.file,128)
  const [pdfjs,data]=await Promise.all([import('./pdf.min.mjs'),kind==='PDF'?ui.file.arrayBuffer():convert(ui,kind==='TYPST')])
  if(!active())return
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',location.href).href
  const task=pdfjs.getDocument({data,standardFontDataUrl:new URL('standard_fonts/',location.href).href,
    cMapUrl:new URL('cmaps/',location.href).href,cMapPacked:true,wasmUrl:new URL('wasm/',location.href).href,
    isEvalSupported:false,enableXfa:false,stopAtErrors:false})
  dispose(()=>task.destroy())
  const pdf=await task.promise
  if(!active())return
  const canvas=el('canvas')
  let page=1,reset
  const input=el('input')
  input.type='number';input.id='page';input.min=1;input.max=pdf.numPages;input.setAttribute('aria-label','ページ番号')
  const prev=button('前へ',()=>draw(page-1)),next=button('次へ',()=>draw(page+1))
  const draw=guarded(async n=>{
    if(!Number.isInteger(n)||n<1||n>pdf.numPages){input.value=page;return}
    prev.disabled=next.disabled=input.disabled=true
    const p=await pdf.getPage(n)
    if(!active())return
    const box=p.getViewport({scale:1})
    const viewport=p.getViewport({scale:Math.min(3,2900/Math.max(box.width,box.height))})
    canvas.width=Math.ceil(viewport.width)
    canvas.height=Math.ceil(viewport.height)
    if(!reset)reset=zoom(ui,canvas,[prev,input,el('span','','/ '+pdf.numPages),next])
    reset()
    await p.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise
    p.cleanup()
    input.value=page=n
    prev.disabled=page===1;next.disabled=page===pdf.numPages;input.disabled=false
  })
  input.onchange=()=>draw(+input.value)
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
  await draw(1)
}
async function decodeMedia(ui,force=false){
  const {file,ext,active,dispose,note}=ui
  const video=['ts','mpeg','mpg','mp4','m4v','mkv','mov','webm','3gp','3gpp'].includes(ext)
  const webm=video&&!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')
  if(video)check(file,ext==='ts'?512:128)
  note(video?'動画を再生できる形に変換中…':'ファイルを読み込み中…',true)
  const worker=new Worker('media-worker.js',{type:'module'})
  const label=ext.toUpperCase()
  const unsupported=error(ext==='dng'?'この DNG の埋め込み画像または非圧縮のプレビューを読み取れません。':
    video?label+' の映像・音声を変換できません。コーデックや暗号化の有無を確認してください。':
    label+' のデータを読み取れません。ファイル形式やサイズを確認してください。')
  let timer
  try{
    return await new Promise((resolve,reject)=>{
      dispose(()=>resolve(null))
      timer=setTimeout(()=>reject(error('変換がタイムアウトしました。短いファイルでお試しください。')),video?180000:45000)
      worker.onerror=()=>reject(unsupported)
      worker.onmessage=({data})=>{
        if(!active())return
        if(data.progress){note(data.progress,true);return}
        if(data.error==='limit')reject(error(video?'再エンコードが必要な動画は128 MiBまでです。':'音声が変換上限を超えています。'))
        else if(data.error)reject(unsupported)
        else resolve(data)
      }
      worker.postMessage({file,ext,force,webm})
    })
  }finally{clearTimeout(timer);worker.terminate()}
}
// Safari can reject object URLs without a usable type, including files from archives.
const mediaTypes={
  mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',mkv:'video/x-matroska',
  '3gp':'video/3gpp','3gpp':'video/3gpp',webm:'video/webm',wav:'audio/wav',mp3:'audio/mpeg',
  m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac',oga:'audio/ogg',ogg:'audio/ogg',opus:'audio/ogg'
}
export async function showMedia(ui,kind){
  const {el,ext,file,active,fail,dispose,display,guarded}=ui
  const convert=['ts','mpeg','mpg','amr','rtttl','imy'].includes(ext)
  async function open(force){
    const type=mediaTypes[ext]
    const data=convert||force?await decodeMedia(ui,force):
      {result:type&&type!==file.type?file.slice(0,file.size,type):file}
    if(!active()||!data)return
    const m=el(kind.toLowerCase()),url=URL.createObjectURL(data.result)
    function close(){
      m.onerror=null
      m.pause()
      m.removeAttribute('src')
      m.load()
      URL.revokeObjectURL(url)
    }
    dispose(close)
    m.onerror=guarded(async()=>{
      close()
      if(!force&&(data.remuxed||type)){await open(true);return}
      fail(error('この環境で再生できない形式です。'))
    })
    m.controls=true;m.playsInline=true;m.preload='auto';m.src=url
    display('media',m)
  }
  await open(false)
}
export async function showImage(ui,fallback=false){
  check(ui.file,96)
  let blob=ui.file
  if(ui.ext==='ico')blob=iconPNG(new Uint8Array(await blob.arrayBuffer()))||blob
  if(ui.ext==='svgz'||ui.ext==='svg'){
    if(ui.ext==='svgz'){
      const reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
      const data=[]
      let n=0
      while(true){
        const {value,done}=await reader.read()
        if(done)break
        if((n+=value.byteLength)>4*MiB){await reader.cancel();throw Error()}
        data.push(value)
      }
      blob=new Blob(data)
    }
    check(blob,4)
    blob=new Blob([blob],{type:'image/svg+xml'})
  }
  if(fallback||['heic','heif','wbmp','dng'].includes(ui.ext)){
    const data=await decodeMedia(ui)
    if(!data||!ui.active())return
    if(data.result instanceof Blob)blob=data.result
    else{
      const {width,height,data:pixels}=data.result
      const canvas=ui.el('canvas')
      canvas.width=width;canvas.height=height
      canvas.setAttribute('aria-label',ui.file.name)
      canvas.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0)
      zoom(ui,canvas)
      return
    }
  }
  const img=new Image()
  const src=URL.createObjectURL(blob)
  ui.dispose(()=>URL.revokeObjectURL(src))
  img.src=src;img.alt=ui.file.name
  try{await img.decode()}catch{
    if(ui.ext==='avif'&&!fallback&&ui.active())return showImage(ui,true)
    throw error('この環境では画像をデコードできません。')
  }
  if(ui.active())zoom(ui,img)
}
export async function openArchive(ui,office,rich){
  check(ui.file,96)
  const {Archive}=await import('./libarchive.js')
  const {el,active,dispose,display,actions,child,guarded}=ui
  if(!active())return
  let worker
  Archive.init({getWorker:()=>worker=new Worker('./worker-bundle.js',{type:'module'})})
  dispose(()=>worker?.terminate())
  const archive=await timeout(Archive.open(ui.file))
  if(!active())return
  // Keep entry names as strings, never as object property paths or filesystem paths.
  const files=(await timeout(archive.client.listFiles())).filter(entry=>entry.type==='FILE').slice(0,5000)
  if(!active())return
  if(!files.length)throw error('表示できる項目がありません。')
  const extract=async entry=>{
    if(entry.size>32*MiB||entry.size<0)throw error('展開できる項目は32 MiBまでです。')
    const file=await timeout(archive.extractSingleFile(entry.path))
    check(file,32)
    return file
  }
  if(office){
    const article=el('div','paper')
    let budget=12*MiB
    for(const entry of files.filter(f=>ui.ext==='epub'?/\.x?html?$/i.test(f.path):f.path==='content.xml').slice(0,100)){
      if(!active())return
      if(entry.size>budget)break
      const source=await (await extract(entry)).text()
      budget-=entry.size
      if(ui.ext==='epub')article.append(...rich(source).childNodes)
      else{
        const xml=new DOMParser().parseFromString(source,'application/xml')
        for (const p of Array.from(xml.getElementsByTagName('*')).filter(n=>n.localName==='p'||n.localName==='h').slice(0,6000))
          article.append(el('p','',p.textContent))
      }
    }
    if(article.textContent){display('',article);return}
  }
  const list=el('div')
  const input=el('input')
  input.type='search';input.placeholder='ファイル名を検索'
  const info=el('span')
  const refresh=()=>{
    const matches=files.filter(f=>f.path.toLowerCase().includes(input.value.toLowerCase()))
    list.replaceChildren()
    info.textContent=matches.length+' 件'
    for(const entry of matches){
      const b=ui.button(entry.path,guarded(async()=>{
        b.disabled=true
        const file=await extract(entry)
        const name=entry.path==='data'?ui.file.name.replace(/\.[^.]+$/,''):file.name
        child(new File([file],name))
      }),'entry')
      b.append(el('small','',size(entry.size||0)))
      list.append(b)
    }
  }
  input.oninput=refresh;refresh()
  display('plain',list)
  actions(input,info)
}
export async function showDatabase(ui){
  check(ui.file,64)
  const worker=new Worker('database.js')
  ui.dispose(()=>worker.terminate())
  const buffer=await ui.file.arrayBuffer()
  if(!ui.active())return
  let timer
  const query=data=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{worker.terminate();ui.fail(error('テーブルの読み込みがタイムアウトしました。'))},20000)
    worker.postMessage(data,data.buffer?[data.buffer]:[])
  }
  ui.dispose(()=>clearTimeout(timer))
  worker.onerror=ui.fail
  worker.onmessage=({data})=>{
    clearTimeout(timer)
    if(!ui.active())return
    if(data.error){ui.fail(error(data.error));return}
    const {names,index,headers,rows}=data
    const table=ui.el('table')
    for(const [i,row] of [headers,...rows].entries()){
      const tr=ui.el('tr')
      for(const v of row)tr.append(ui.el(i?'td':'th','',v))
      table.append(tr)
    }
    ui.display('plain',table)
    ui.actions(ui.select(names.map((n,i)=>[i,n]),index,i=>query({index:+i})),ui.el('span','',rows.length+' 行（最大1,000行）'))
  }
  query({buffer,index:0})
}
