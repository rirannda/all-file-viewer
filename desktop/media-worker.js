import {Input,BlobSource,MPEG_TS,Conversion,Output,Mp4OutputFormat,StreamTarget} from 'mediabunny'
import {wbmp,dng,raster} from './bitmap.js'
import {ringtone} from './ringtone.js'

async function avif(bytes){
  const {default:create}=await import('./avif_dec.js')
  const decoder=await create()
  const image=decoder.decode(bytes,8)
  if(!image||image.width*image.height>24000000)throw Error('AVIF size')
  return image
}

async function heif(bytes){
  const {default:create}=await import('./heif.mjs')
  const lib=await create()
  const images=new lib.HeifDecoder().decode(bytes)
  if(!images?.length)throw Error('No images')
  try{
    const main=images.find(i=>i.is_primary())||images[0]
    const out=raster(main.get_width(),main.get_height())
    return await new Promise((resolve,reject)=>main.display(out,data=>data?resolve(out):reject(Error('HEIF decode'))))
  }finally{for(const img of images)img.free()}
}

// Copy AVC/AAC packets into a seekable fragmented MP4, preserving timestamps.
// The worker reads slices of the selected Blob and never opens a user-provided URL.
async function remux(file){
  const input=new Input({source:new BlobSource(file),formats:[MPEG_TS]})
  try{
    const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack()
    if(!video||await video.getCodec()!=='avc'||audio&&await audio.getCodec()!=='aac')throw Error('Needs conversion')
    const parts=[]
    let size=0
    const target=new StreamTarget(new WritableStream({
      write({position,data}){
        if(position!==size||size+data.length>file.size*2+1048576)throw Error('Unexpected output layout')
        parts.push(new Blob([data]))
        size+=data.length
      }
    }),{chunked:true,chunkSize:1024*1024})
    const output=new Output({format:new Mp4OutputFormat({fastStart:'fragmented'}),target})
    const job=await Conversion.init({input,output,copy:{mode:'forced',shiftTolerance:Infinity},showWarnings:false})
    if(!job.isValid||!job.utilizedTracks.includes(video)||audio&&!job.utilizedTracks.includes(audio))
      throw Error('No MP4 track')
    await job.execute()
    if(!size)throw Error('No packets')
    return new Blob(parts,{type:'video/mp4'})
  }finally{input.dispose()}
}

// Isolated FFmpeg WASM process, with only a named in-memory input. Restrict
// demuxers and protocols and discard attachments, subtitles and data tracks.
const demuxers={
  amr:'amr',oga:'ogg',ogg:'ogg',opus:'ogg',aac:'aac',m4a:'mov',mp3:'mp3',flac:'flac',wav:'wav',
  ts:'mpegts',mpeg:'mpeg',mpg:'mpeg',mp4:'mov',m4v:'mov',mov:'mov','3gp':'mov','3gpp':'mov',mkv:'matroska',webm:'matroska'
}
async function convert(file,ext,webm){
  const audio=['amr','oga','ogg','opus','aac','m4a','mp3','flac','wav'].includes(ext)
  const format=demuxers[ext]
  if(typeof format!=='string')throw Error('Unsupported container')
  if(file.size>(ext==='amr'?8:audio?64:128)*1024*1024)throw Error('limit')
  self.postMessage({progress:audio?'音声を変換中…':'映像と音声を端末内で変換中…'})
  const {default:create}=await import('./ffmpeg-core.js')
  const wasm=await fetch('./ffmpeg-core.wasm')
  if(!wasm.ok)throw Error('missing')
  const core=await create({wasmBinary:new Uint8Array(await wasm.arrayBuffer())})
  core.FS.writeFile('input',new Uint8Array(await file.arrayBuffer()))
  const name=audio?'sound.wav':webm?'video.webm':'video.mp4'
  const codec=webm?['-c:v','libvpx','-threads','1','-deadline','realtime','-cpu-used','8','-b:v','2500k','-c:a','libopus']:
    ['-c:v','libx264','-preset','ultrafast','-crf','22','-c:a','aac']
  core.setTimeout(175000)
  const args=audio?['-map','0:a:0','-ac',ext==='amr'?'1':'2','-c:a','pcm_s16le']:['-map','0:v:0','-map','0:a:0?',
    '-vf','scale=min(1920\\,iw):min(1080\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2',
    '-pix_fmt','yuv420p',...codec,'-g','24','-ac','2']
  const ret=core.exec('-v','error','-max_alloc','134217728','-protocol_whitelist','file',
    '-f',format,'-i','input','-sn','-dn','-map_metadata','-1',...args,'-fs','201326592',name)
  if(ret||core.FS.stat(name).size>=201326592)throw Error('Conversion failed')
  const data=core.FS.readFile(name)
  if(data.length<44)throw Error('Empty output')
  return new Blob([data],{type:audio?'audio/wav':webm?'video/webm':'video/mp4'})
}

self.onmessage=async({data:{file,ext,force,webm}})=>{
  try{
    let result,remuxed=false
    if(['heic','heif','wbmp','dng','avif'].includes(ext)){
      const bytes=new Uint8Array(await file.arrayBuffer())
      result=ext==='wbmp'?wbmp(bytes):ext==='dng'?dng(bytes):ext==='avif'?await avif(bytes):await heif(bytes)
    }else if(ext==='rtttl'||ext==='imy'){
      if(file.size>65536)throw Error('limit')
      result=ringtone(ext,await file.text())
    }else{
      if(ext==='ts'&&!force&&!webm){
        try{result=await remux(file);remuxed=true}catch{/* Unsupported video or audio codec. */}
      }
      if(!result)result=await convert(file,ext,webm)
    }
    self.postMessage({result,remuxed},result.data?[result.data.buffer]:[])
  }catch(e){
    self.postMessage({error:e.message==='limit'?'limit':'unsupported'})
  }
}
