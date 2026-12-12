const $=s=>document.querySelector(s)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function report(ext,status,detail=''){
  await fetch('/result',{method:'POST',body:JSON.stringify({ext,status,detail:String(detail).slice(0,175)})})
}
async function until(check,ms=18000){
  const end=Date.now()+ms
  while(Date.now()<end){
    if($('#stage .note b'))throw Error($('#stage .note').innerText)
    if(check())return
    await wait(80)
  }
  throw Error('timeout '+$('#stage').innerText.slice(0,100))
}
let types={}
async function check(ext,kind){
  const picker=$('#picker')
  const blob=await (await fetch('/cases/check.'+ext)).blob()
  const transfer=new DataTransfer()
  transfer.items.add(new File([blob],'check.'+ext,{type:types[ext]||''}))
  picker.files=transfer.files
  picker.dispatchEvent(new Event('change'))
  if(kind==='images'){
    await until(()=>$('#stage .sheet'))
    const pic=$('#stage .sheet')
    const w=pic.naturalWidth||pic.width,h=pic.naturalHeight||pic.height
    if(!w||!h)throw Error('empty image')
    if(['heic','heif','wbmp','dng'].includes(ext)){
      if(w!==400||h!==240)throw Error('size '+w+'x'+h)
      const px=pic.getContext('2d').getImageData(0,0,w,h).data
      let lo=255,hi=0
      for(let j=0;j<px.length;j+=4)if(px[j+3]){lo=Math.min(lo,px[j]);hi=Math.max(hi,px[j])}
      if(hi-lo<60)throw Error('blank image')
    }
    return w+'x'+h
  }
  if(['dxf','glb','gpx','mxl','kif','npz','mid','midi'].includes(ext)){
    await until(()=>{
      const doc=$('iframe')?.contentDocument
      if(doc?.body?.dataset.state==='error')throw Error(doc.body.innerText)
      return doc?.querySelector('#toolbar:not([hidden]),body[data-state="ready"]')
    },45000)
    return 'preview'
  }
  if(kind==='audio'||kind==='video'){
    await until(()=>$('video,audio'))
    const m=$('video,audio')
    m.muted=true
    m.preload='auto'
    if(kind==='audio' && Object.keys(types).length){
      let play='waiting'
      m.play().then(()=>play='started').catch(e=>play=e.name)
      try{await until(()=>m.readyState>=2,9000)}
      catch(e){
        if(!e.message.startsWith('timeout'))throw e
        throw Error('timeout state='+m.readyState+' duration='+m.duration+' '+play)
      }
    }else await until(()=>m.readyState>=(kind==='video'?1:2),45000)
    if(kind==='audio')return 'loaded '+m.duration
    if(m.videoWidth!==400||m.videoHeight!==240||m.duration<2)throw Error('no video')
    await Promise.race([m.play(),wait(7000).then(()=>{throw Error('play timeout')})])
    await until(()=>m.currentTime>.1,5500)
    m.pause()
    m.currentTime=1.5
    await until(()=>!m.seeking&&m.readyState>=2&&Math.abs(m.currentTime-1.5)<.15,6500)
    return '400x240 seek '+m.currentTime
  }
  await until(()=>$(ext==='py'?'pre .hljs-number':ext==='csv'?'table td':'#stage canvas'),65000)
  return 'rendered'
}
async function run(){
  await report('agent','info',navigator.userAgent)
  const cases=await (await fetch('/cases/manifest.json')).json()
  types=await (await fetch('/types.json')).json()
  const done=await (await fetch('/completed')).json()
  for(const [ext,kind] of Object.entries(cases)){
    if(done.includes(ext))continue
    await report(ext,'start')
    try{await report(ext,'pass',await check(ext,kind))}
    catch(e){await report(ext,'fail',e.message)}
    $('#brand').click()
    await wait(80)
  }
  await report('done','complete')
}
run().catch(e=>report('fatal','error',e.stack||e.message))
