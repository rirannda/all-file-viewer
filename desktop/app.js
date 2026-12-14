import {marked} from 'marked'
import DOMPurify from 'dompurify'
import {MiB,extension,size,searchFormats,detect,csv,hex,decode} from './helpers.js'
import {renderPages,showFrame,showImage,showMedia,openArchive,showDatabase} from './renderers.js'

const $=id=>document.getElementById(id)
const el=(tag,cls='',text='')=>{
  const n=document.createElement(tag)
  n.className=cls
  n.textContent=text
  return n
}
const icons={
  open:'M3 20V6h6l2 2h10v12H3ZM12 11v6m-3-3h6',
  folder:'M3 19V5h6l3 3h8v3M3 19h16l3-8H6Z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.2c-1.5 1-2 1.4-2 2.8m0 3v.1',
  back:'M10 5l-7 7 7 7M3 12h18',list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
  shield:'M12 2l8 3v6c0 4-3 8-8 11-5-3-8-7-8-11V5ZM8 11l3 3 5-5',
  dxf:'M3 3h18v18H3ZM3 11h7V3M10 7h11M15 21v-9h6M7 15v2h3',
  glb:'M12 2l9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10',
  docx:'M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8M8 16h6',
  typ:'M5 7V4h14v3M12 4v16M9 20h6',
  csv:'M3 4h18v16H3ZM3 9h18M3 14h18M10 9v11',
  svg:'M2 4h20v16H2ZM2 17l6-6 5 5 3-3 6 6M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  md:'M4 4h16v16H4ZM7 15V9l3 4 3-4v6M17 9v6m-2-2 2 2 2-2',
  py:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',
  pdf:'M5 2h9l5 5v15H5ZM14 2v6h5M8 17q6-1 4-8-1 7 4 7'
}
function icon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('class','icon')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',icons[name])
  svg.appendChild(path)
  return svg
}
for (const i of document.querySelectorAll('[data-icon]'))i.replaceWith(icon(i.dataset.icon))
const samples=[
  ['cabin.dxf','森の家・平面図','2D図面','#166393','#e4f2ff'],
  ['cabin.glb','森の家・立体模型','3Dモデル','#00776e','#dff5ee'],
  ['house.docx','森の家・設計メモ','Word','#295fbd','#e8efff'],
  ['house.typ','森の家・面積計算','Typst','#784fab','#f1eaff'],
  ['budget.csv','旅の予算','表データ','#107348','#e4f5ec'],
  ['lake.svg','湖の朝','ベクター画像','#b66819','#fff0d7'],
  ['journal.md','旅のメモ','Markdown','#476580','#e6f0f6'],
  ['house.pdf','面積計算の結果','PDF','#be4445','#ffebeb'],
  ['milfile.py','面積の計算式','Python','#315fb5','#e7f0ff']
]
let formats,session,queue=[],index=0,stack=[],timer,request=0
const stage=$('stage'), tools=$('actions'), mode=$('mode')
const message=text=>{
  clearTimeout(timer)
  $('toast').textContent=text
  $('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,3400)
}
function button(title,action,cls=''){
  const b=el('button',cls,title)
  b.onclick=action
  return b
}
function select(entries,selected,run,target=el('select')) {
  target.replaceChildren(...entries.map(([k,title])=>new Option(title,k)))
  target.value=selected
  target.onchange=()=>run(target.value)
  return target
}
const catalog=fetch('formats.json').then(r=>r.json()).then(data=>{
  formats=data
  const search=$('formatSearch')
  function update(){
    const found=searchFormats(formats,search.value)
    const count=found.reduce((n,f)=>n+f.list.length,0)
    $('usage').hidden=!!search.value.trim()
    $('formatCount').textContent=count?count+' 拡張子':'該当する形式はありません。テキストや16進数で確認できます。'
    $('catalog').replaceChildren(...found.map(({label,list,guide})=>{
      const s=el('section')
      s.append(el('b','',label),el('div','',list.join(' ・ ')),el('small','',guide))
      return s
    }))
  }
  search.oninput=update
  update()
})
function clean(){
  session?.abort()
  stage.className=''
  stage.replaceChildren()
  tools.replaceChildren()
  tools.hidden=true
}
function home(){
  request++
  clean()
  stack=[];queue=[]
  document.body.classList.remove('viewing')
  $('viewer').hidden=$('another').hidden=true
  $('home').hidden=false
  document.title='all-file-viewer'
  $('docName').textContent=''
}
function back(){
  if(stack.length>1){stack.pop();openFile(stack.at(-1))}
  else home()
}
function openFiles(files){
  if(!files.length)return
  queue=Array.from(files).slice(0,100)
  $('queue').hidden=queue.length<2
  select(queue.map((f,i)=>[i,f.name]),0,i=>switchFile(+i),$('queue'))
  switchFile(0)
}
function switchFile(i){
  index=i
  stack=[queue[i]]
  openFile(stack[0])
}
async function openFile(file,as='auto'){
  const id=++request
  clean()
  session=new AbortController()
  const signal=session.signal
  const active=()=>!signal.aborted && id===request
  const dispose=fn=>signal.aborted?fn():signal.addEventListener('abort',fn,{once:true})
  const ext=extension(file.name)
  const guarded=fn=>async(...args)=>{
    if(!active())return
    try{await fn(...args)}catch(e){fail(e)}
  }
  const display=(cls,...nodes)=>{
    if(!active())return
    stage.className=cls
    stage.replaceChildren(...nodes)
    stage.scrollTop=stage.scrollLeft=0
  }
  const actions=(...nodes)=>{
    if(!active())return
    tools.hidden=nodes.length===0
    tools.replaceChildren(...nodes)
  }
  const note=(msg,busy=false)=>{
    const box=el('div','note')
    if(busy)box.append(el('div','spinner'))
    box.append(el('div','',msg))
    display('center',box)
  }
  const fail=e=>{
    if(!active())return
    const box=el('div','note')
    box.append(el('b','','プレビューできませんでした'),el('div','',e?.userMessage || '未対応のデータや暗号化されたファイルは開けません。'))
    if(ext==='odt'&&as==='auto')box.append(button('本文の簡易表示',()=>openFile(file,'office'),'secondary'))
    if(as!=='hex')box.append(button('16進数で確認',()=>openFile(file,'hex'),'secondary'))
    actions()
    display('center',box)
  }
  const child=f=>{
    if(!active())return
    if(stack.length>=6){message('アーカイブは5階層まで開けます');return}
    stack.push(f)
    openFile(f)
  }
  const ui={el,button,select,signal,dispose,active,display,actions,note,fail,guarded,stage,child,message,file,ext}
  $('home').hidden=true
  $('viewer').hidden=$('another').hidden=false
  document.body.classList.add('viewing')
  $('docName').textContent=file.name
  document.title=file.name+' · all-file-viewer'
  window.scrollTo(0,0)
  note('読み込み中…',true)
  try{
    await catalog
    const head=new Uint8Array(await file.slice(0,512).arrayBuffer())
    if(!active())return
    const kind=detect(formats,file,head)
    $('meta').textContent=formats[kind].label+'  ·  '+size(file.size)
    const choices=[['auto','標準表示'],['text',kind==='TYPST'?'Typst ソース':'テキスト'],['hex','16進数']]
    if(ext==='odt')choices.splice(1,0,['office','本文の簡易表示'])
    if(head[0]===80&&head[1]===75&&kind!=='ARCHIVE')choices.push(['archive','内部ファイル'])
    select(choices,as,m=>openFile(file,m),mode)
    const show=as==='auto'?kind:as.toUpperCase()
    switch(show){
      case 'MIDI': await showFrame({...ui,ext:ext==='midi'?'midi':'mid'},true);break
      case 'ADOBE': case 'MAP': case 'SCORE': case 'BOARD': case 'OUTLINE': case 'FAMILY': case 'CALENDAR': case 'CONTACT': case 'FINANCE': case 'ARRAY': case 'TRACE':
        await showFrame(ui,true);break
      case 'DRAWING': case 'MODEL': await showFrame(ui);break
      case 'PDF': case 'PRINT': case 'TYPST': await renderPages(ui,show);break
      case 'SVG': case 'IMAGE':await showImage(ui);break
      case 'AUDIO': case 'VIDEO': await showMedia(ui,show);break
      case 'FONT':{
        if(file.size>32*MiB)throw Error()
        const face=new FontFace('localFace'+id,await file.arrayBuffer())
        await face.load()
        if(!active())return
        document.fonts.add(face)
        dispose(()=>document.fonts.delete(face))
        const text=el('div','paper','森の家と湖畔の散歩\n\nThe quick brown fox jumps over the lazy dog.\n\n0123456789')
        text.contentEditable='plaintext-only'
        text.spellcheck=false
        text.style.cssText='font:34px/1.5 '+face.family+';white-space:pre-wrap'
        display('',text)
        break
      }
      case 'ARCHIVE': case 'OFFICE': await openArchive(ui,show==='OFFICE',rich);break
      case 'DATABASE': await showDatabase(ui);break
      case 'HEX': {
        const page=guarded(async offset=>{
          const a=new Uint8Array(await file.slice(offset,offset+4096).arrayBuffer())
          display('plain',el('pre','code',hex(a,offset)||'空のファイル'))
          const prev=button('前へ',()=>page(offset-4096)),next=button('次へ',()=>page(offset+4096))
          prev.disabled=!offset;next.disabled=offset+4096>=file.size
          actions(prev,el('span','',offset+' / '+file.size+' B'),next)
        })
        await page(0);break
      }
      default:await showText(ui,show)
    }
  }catch(e){fail(e)}
}
function rich(source){
  const article=el('article','paper')
  article.append(DOMPurify.sanitize(source,{RETURN_DOM_FRAGMENT:true,ALLOWED_ATTR:[],
    ALLOWED_TAGS:['p','b','em','code','pre','li','ul','ol','strong','del','i','u','table','thead','tbody','tr','td','th','h1','h2','h3','h4','h5','h6','br','hr','blockquote','div','sup','sub']}))
  return article
}
async function showText(ui,kind){
  const {file,ext,display,actions,active,dispose}=ui
  const bytes=new Uint8Array(await file.slice(0,MiB).arrayBuffer())
  if(!active())return
  if(file.size>MiB)message('先頭 1 MiB を表示しています')
  let worker,font=15
  dispose(()=>worker?.terminate())
  const refresh=charset=>{
    worker?.terminate()
    const source=decode(bytes,charset).replace(/\r\n?/g,'\n')
    if(kind==='HTML'||kind==='MARKDOWN'){
      display('',rich(kind==='MARKDOWN'?marked.parse(source):source))
      actions(encoding)
    }else if(kind==='TABLE'){
      const table=el('table')
      csv(source,ext==='csv'?',':'\t').forEach((row,i)=>{
        const tr=el('tr')
        for(const value of row)tr.append(el(i?'td':'th','',value))
        table.append(tr)
      })
      display('plain',table)
      actions(encoding,el('span','',table.rows.length+' 行（最大1,000行）'))
    }else{
      const pre=el('pre','code wrap',source)
      const resize=d=>pre.style.fontSize=(font=Math.max(10,Math.min(38,font+d)))+'px'
      resize(0)
      display('plain',pre)
      const wrap=button('折り返し',()=>wrap.setAttribute('aria-pressed',pre.classList.toggle('wrap')))
      wrap.setAttribute('aria-pressed','true')
      actions(encoding,wrap,button('A−',()=>resize(-2)),button('A＋',()=>resize(2)))
      if(source.length<=262144&&/^[a-z0-9]+$/.test(ext)){
        worker=new Worker('highlight.js',{type:'module'})
        const current=worker
        const timer=setTimeout(()=>current.terminate(),6000)
        worker.onmessage=e=>{
          clearTimeout(timer);current.terminate()
          if(!active()||!e.data||worker!==current)return
          const result=DOMPurify.sanitize(e.data,{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:['span'],ALLOWED_ATTR:['class']})
          if(result.textContent===source)pre.replaceChildren(result)
        }
        worker.postMessage({source,ext})
      }
    }
  }
  const encoding=select([['auto','文字コード 自動'],...['UTF-8','Shift_JIS','EUC-JP','ISO-2022-JP','UTF-16LE','UTF-16BE','GB18030','Big5','EUC-KR','ISO-8859-1'].map(x=>[x,x])],'auto',ui.guarded(refresh))
  encoding.setAttribute('aria-label','文字コード')
  refresh('auto')
}
for (const [path,name,type,color,tint] of samples){
  const ext=extension(path)
  const item=button('',async()=>{
    const version=request
    try{
      const r=await fetch('demo/'+path)
      if(!r.ok)throw Error()
      const data=await r.blob()
      if(version===request)openFiles([new File([data],name+'.'+ext,{type:data.type})])
    }catch{message('サンプルを取得できませんでした')}
  },'sample')
  const tile=el('span','tile')
  tile.style.setProperty('--ink',color)
  tile.style.setProperty('--tint',tint)
  tile.append(icon(ext))
  const title=el('span')
  title.append(el('b','',name),el('small','',type+'  ·  .'+ext))
  item.append(tile,title);$('samples').append(item)
}
$('picker').onchange=e=>{openFiles(e.target.files);e.target.value=''}
$('open').onclick=$('another').onclick=()=>$('picker').click()
$('brand').onclick=home
$('back').onclick=back
$('close').onclick=()=>$('info').close()
$('formats').onclick=$('help').onclick=()=>$('info').showModal()
$('licenses').onclick=async()=>{
  $('info').close()
  const r=await fetch('licenses.txt')
  openFiles([new File([await r.blob()],'licenses.txt')])
}
window.addEventListener('keydown',e=>{
  if($('info').open)return
  if(e.key==='Escape'&&!$('viewer').hidden)back()
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();$('picker').click()}
})
window.addEventListener('dragover',e=>{
  e.preventDefault()
  if(Array.from(e.dataTransfer.types).includes('Files'))$('drop').hidden=false
})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true})
window.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true
  $('info').close()
  openFiles(e.dataTransfer.files)
})
const desktop=document.documentElement.hasAttribute('data-desktop')
if(!desktop && location.protocol==='https:' && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>{
    $('offline').hidden=false
    $('offline').onclick=async()=>{
      const reg=await navigator.serviceWorker.ready
      const b=$('offline')
      b.disabled=true
      const ch=new MessageChannel()
      ch.port1.onmessage=e=>{
        b.textContent=e.data<0?'再試行':e.data===100?'オフライン用に保存済み':'保存中 '+e.data+'%'
        if(e.data<0){b.disabled=false;message('通信状況と空き容量を確認してください')}
      }
      reg.active.postMessage('offline',[ch.port2])
    }
  }).catch(()=>{})
}
// Only the packaged UI can receive a file passed at launch. The native
// host has already chosen it and never accepts a filesystem path from JS.
if(desktop){
  fetch('_launch',{cache:'no-store'}).then(async response=>{
    if(response.status===204||request)return
    if(!response.ok)throw Error()
    const name=decodeURIComponent(response.headers.get('X-File-Name'))
    const blob=await response.blob()
    if(!request)openFiles([new File([blob],name)])
  }).catch(()=>message('起動時にファイルを開けませんでした。アプリ内から選択してください。'))
}
