// @ffmpeg/core-st runs in a dedicated worker without SIMD or shared memory.
// Accept only local MPEG PS/TS data. No user-supplied command line or URLs.
self.onmessage=async({data:{bytes,wasm,ts}})=>{
  try{
    const ff=await createFFmpegCore({wasmBinary:new Uint8Array(wasm),noInitialRun:true,print:()=>{},printErr:()=>{}})
    ff.FS.writeFile('input',new Uint8Array(bytes))
    const limit=128*1024*1024
    const args=['ffmpeg','-nostdin','-y','-v','error','-max_alloc','134217728',
      '-protocol_whitelist','file','-f',ts?'mpegts':'mpeg','-i','input',
      '-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-sn','-dn',
      '-vf','scale=min(1920\\,iw):min(1080\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2',
      '-pix_fmt','yuv420p','-c:v','libx264','-preset','ultrafast','-crf','22',
      '-g','24','-c:a','aac','-ac','2','-fs',String(limit),'movie.mp4']
    const argv=ff._malloc((args.length+1)*4)
    for(const [i,arg] of args.entries()){
      const string=new TextEncoder().encode(arg+'\0')
      const p=ff._malloc(string.length)
      ff.HEAPU8.set(string,p)
      ff.HEAPU32[(argv>>2)+i]=p
    }
    ff.HEAPU32[(argv>>2)+args.length]=0
    try{if(ff._main(args.length,argv))throw Error('Conversion failed')}
    catch(e){if(e.status!==0)throw e}
    const size=ff.FS.stat('movie.mp4').size
    if(size<32||size>=limit)throw Error('Size limit')
    const output=ff.FS.readFile('movie.mp4')
    self.postMessage(output,[output.buffer])
  }catch{self.postMessage(null)}
}
