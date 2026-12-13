// This entry point runs only in Android's restricted local WebView. A fresh
// page and worker are created per file. No filenames or paths come from input.
import {dng} from './bitmap.js'

let failure,output,offset=0
const read=async name=>{
  const response=await fetch(name)
  if(!response.ok)throw Error('Asset unavailable')
  return response.arrayBuffer()
}
window.nextBlock=()=>{
  if(failure)return 'error:'+failure
  if(!output)return null
  if(offset===output.length)return 'done'
  const end=Math.min(output.length,offset+147456)
  let chunk=''
  for(;offset<end;offset+=8192)
    chunk+=String.fromCharCode(...output.subarray(offset,Math.min(end,offset+8192)))
  offset=end
  return btoa(chunk)
}

async function image(bytes,ext){
  let pixels
  if(ext==='dng'){
    pixels=dng(new Uint8Array(bytes))
    if(pixels instanceof Blob)return new Uint8Array(await pixels.arrayBuffer())
  }else{
    const {default:create}=await import('./avif_dec.js')
    const decoder=await create({wasmBinary:new Uint8Array(await read('avif_dec.wasm'))})
    pixels=decoder.decode(bytes,8)
  }
  const {width,height,data}=pixels
  if(!width||!height||width*height>24000000)throw Error('size')
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  canvas.getContext('2d').putImageData(new ImageData(data,width,height),0,0)
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  return new Uint8Array(await png.arrayBuffer())
}
async function video(bytes,ext){
  const [loader,handler,wasm]=await Promise.all([read('ffmpeg-core.js'),read('transcode.js'),read('ffmpeg-core.wasm')])
  const url=URL.createObjectURL(new Blob([loader,'\n;',handler],{type:'application/javascript'}))
  const worker=new Worker(url)
  try{
    return await new Promise((resolve,reject)=>{
      worker.onerror=reject
      worker.onmessage=event=>event.data?resolve(event.data):reject(Error('Conversion failed'))
      worker.postMessage({bytes,wasm,ts:ext==='ts'},[bytes,wasm])
    })
  }finally{worker.terminate();URL.revokeObjectURL(url)}
}
async function run(){
  const ext=location.hash.slice(1)
  const bytes=await read('data')
  output=['avif','dng'].includes(ext)?await image(bytes,ext):await video(bytes,ext)
}
run().catch(()=>{failure='端末内で変換できませんでした。形式やサイズ、Android System WebView のバージョンをご確認ください。'})
