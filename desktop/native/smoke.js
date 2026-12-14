async function smoke(){
  const $=s=>document.querySelector(s)
  const samples=[...document.querySelectorAll('.sample')]
  if(samples.length!==9||!document.documentElement.hasAttribute('data-desktop'))throw Error('Home unavailable')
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
  await waitFor('startup',()=>$('pre .hljs-number'))
  if($('#docName').textContent!=='起動 テスト.py')throw Error('Wrong startup file')
  if((await fetch('_launch')).status!==204)throw Error('Replayed startup file')
  if(!$('#offline').hidden)throw Error('Unexpected service worker')
  $('#brand').click()
  $('#formats').click()
  const search=$('#formatSearch')
  search.value='見積書.XLSX'
  search.dispatchEvent(new Event('input'))
  if($('#catalog section div')?.textContent!=='xlsx'||!$('#catalog').textContent.includes('Excel'))throw Error('Format search')
  $('#close').click()
  for(const [ext,selector] of [['py','pre .hljs-number'],['csv','table td'],['dxf','frame'],['glb','frame'],
    ['pdf','canvas'],['docx','canvas'],['doc','canvas'],['odt','canvas'],['typ','canvas'],
    ['gpx','special'],['mxl','special'],['kif','special'],['npz','special'],...media]){
    if(ext==='odt'||ext==='doc'||selector==='special'||['images','audio','video','adobe'].includes(selector)){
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
      if(selector==='audio'||selector==='video'){
        const m=$('#stage '+selector)
        if(m&&!m.dataset.started){m.dataset.started='1';m.muted=true;m.play().catch(()=>{})}
        return m&&!m.error&&m.readyState>=2
      }
      return $(selector==='adobe'?'canvas':selector)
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
    document.title='AFV STEP '+ext
    passed.push(ext)
    $('#brand').click()
  }
  if(new Set(passed).size!==55)throw Error('Missing tests')
  return passed.join(' ')
}

smoke().then(
  result=>{document.title='AFV PASS '+result},
  error=>{document.title='AFV FAIL '+String(error).slice(0,300)}
)
window.addEventListener('error',event=>{
  document.title='AFV FAIL '+event.message.slice(0,200)
})
