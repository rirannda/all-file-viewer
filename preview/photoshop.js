// The merged image follows three variable-length sections in both PSD and PSB.
// Only decode that image. Never allocate layer or embedded object buffers.
function requireData(ok,message='Photoshop の合成画像を読み取れません。'){
  if(!ok)throw Error(message)
}
function unpackRow(source,target){
  let r=0,w=0
  while(r<source.length){
    const code=source[r++]
    if(code===128)continue
    const n=code<128?code+1:257-code
    requireData(w+n<=target.length)
    if(code<128){
      requireData(r+n<=source.length)
      target.set(source.subarray(r,r+n),w)
      r+=n
    }else{
      requireData(r<source.length)
      target.fill(source[r++],w,w+n)
    }
    w+=n
  }
  requireData(w===target.length)
}
async function inflate(source,size){
  requireData(typeof DecompressionStream==='function','この環境では ZIP 圧縮の合成画像に対応していません。')
  const reader=new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
  const output=new Uint8Array(size)
  let pos=0
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      requireData(pos+value.length<=size)
      output.set(value,pos)
      pos+=value.length
    }
    requireData(pos===size)
    return output
  }finally{await reader.cancel().catch(()=>{})}
}

export async function composite(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let pos=0
  function take(n){
    requireData(n>=0&&n<=bytes.length-pos)
    pos+=n
    return pos-n
  }
  const u16=()=>data.getUint16(take(2)),u32=()=>data.getUint32(take(4))
  requireData(u32()===0x38425053)
  const version=u16()
  requireData(version===1||version===2)
  const wide=()=>{
    if(version===2)requireData(u32()===0)
    return u32()
  }
  take(6)
  const channels=u16(),height=u32(),width=u32(),depth=u16(),mode=u16()
  const colors=({1:1,3:3,4:4})[mode]
  requireData(colors&&(depth===8||depth===16),'8/16 bit のグレースケール・RGB・CMYK に対応しています。')
  requireData(channels>=colors&&channels<=56)
  const length=width*height, stride=width*depth/8, size=stride*height*channels
  requireData(width&&height&&width<=16384&&height<=16384&&length<=16000000&&size<=64*1024*1024,
    '画像が大きすぎます。1600万画素・展開後64 MiBまでの合成画像に対応しています。')
  take(u32())
  take(u32())
  const section=wide(),start=take(section)
  // A negative layer count marks merged transparency. Other extra channels may be spot colors.
  const countAt=start+(version===1?4:8)
  const alpha=channels>colors&&countAt+2<=pos&&data.getUint32(countAt-4)>=2&&data.getInt16(countAt)<0
  const compression=u16()
  let pixels
  if(compression===0){
    take(size)
    pixels=bytes.subarray(pos-size,pos)
  }else if(compression===1){
    const rows=channels*height, entry=version===1?2:4, offsets=take(rows*entry)
    pixels=new Uint8Array(size)
    for(let i=0;i<rows;i++){
      const p=offsets+i*entry
      const n=entry===2?data.getUint16(p):data.getUint32(p)
      const from=take(n)
      unpackRow(bytes.subarray(from,pos),pixels.subarray(i*stride,(i+1)*stride))
    }
  }else{
    requireData(compression===2||compression===3,'未対応の圧縮方式です。')
    pixels=await inflate(bytes.subarray(pos),size)
    if(compression===3){
      const view=new DataView(pixels.buffer)
      for(let row=0;row<size;row+=stride){
        for(let i=row+depth/8;i<row+stride;i+=depth/8){
          if(depth===8)pixels[i]+=pixels[i-1]
          else view.setUint16(i,view.getUint16(i)+view.getUint16(i-2))
        }
      }
    }
  }
  const rgba=new Uint8ClampedArray(length*4),plane=stride*height
  for(let i=0,p=0;i<length;i++,p+=depth/8){
    const j=i*4, a=alpha?pixels[p+colors*plane]:255
    for(let c=0;c<3;c++){
      let v=pixels[p+(mode===1?0:c*plane)]
      if(mode===4)v=v*pixels[p+3*plane]/255
      else if(a>0&&a<255)v=255-(255-v)*255/a
      rgba[j+c]=v
    }
    rgba[j+3]=a
  }
  return {width,height,rgba,depth,mode:['','グレー','','RGB','CMYK'][mode]}
}
