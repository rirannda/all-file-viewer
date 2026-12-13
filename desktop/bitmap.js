// Bound the expanded image before allocating the RGBA buffer.
export function raster(w,h){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>16384||h>16384||w*h>50000000)
    throw Error('Invalid image dimensions')
  return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}
}

export function wbmp(bytes){
  // WAP WBMP type 0, fixed header 0. Multi-byte integers are MSB first.
  let p=0
  function integer(){
    let v=0
    for(let i=0;i<5&&p<bytes.length;i++){
      const b=bytes[p++]
      v=128*v+(b&127)
      if(!(b&128))return v
    }
    throw Error('Invalid WBMP integer')
  }
  if(integer()!==0||bytes[p++]!==0)throw Error('Unsupported WBMP header')
  const w=integer(),h=integer(),stride=Math.ceil(w/8)
  if(stride*h>bytes.length-p)throw Error('Incomplete WBMP')
  const out=raster(w,h)
  let dest=0
  for(let y=0;y<h;y++,p+=stride){
    for(let x=0;x<w;x++){
      const v=bytes[p+(x>>3)]&(128>>(x%8))?255:0
      out.data[dest++]=v;out.data[dest++]=v;out.data[dest++]=v;out.data[dest++]=255
    }
  }
  return out
}

// Prefer an embedded preview for camera RAW. Also support uncompressed, chunky,
// 8/16-bit linear DNG strips. Bayer mosaics require a separate RAW developer.
export function dng(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const le=view.getUint16(0)===0x4949
  const u16=p=>view.getUint16(p,le),u32=p=>view.getUint32(p,le)
  if((!le&&u16(0)!==0x4d4d)||u16(2)!==42)throw Error('Invalid TIFF')
  const pending=[u32(4)],seen=new Set(),previews=[]
  while(pending.length&&seen.size<32){
    const dir=pending.shift()
    if(!dir||seen.has(dir))continue
    seen.add(dir)
    const count=u16(dir),tags=new Map()
    if(count>2048||dir+6+count*12>bytes.length)continue
    for(let i=0;i<count;i++){
      const a=dir+2+i*12
      tags.set(u16(a),a)
    }
    function values(tag){
      const a=tags.get(tag)
      if(!a)return []
      const type=u16(a+2),n=u32(a+4)
      if(![3,4,13].includes(type)||n>16384)return []
      const step=type===3?2:4,p=n*step<=4?a+8:u32(a+8)
      if(p+step*n>bytes.length)return []
      return Array.from({length:n},(_,i)=>step===2?u16(p+i*step):u32(p+i*step))
    }
    const get=(k,fallback=0)=>values(k)[0]??fallback
    pending.push(u32(dir+2+count*12),...values(330).slice(0,32))
    const w=get(256),h=get(257),compression=get(259,1),photo=get(262)
    const bits=get(258),channels=get(277,1),rows=get(278,h)
    const offsets=values(273),lengths=values(279)
    const jpg=get(513,offsets.length===1&&[6,7].includes(compression)?offsets[0]:0)
    const size=get(514,lengths[0])
    if(jpg&&size>2&&jpg+size<=bytes.length&&bytes[jpg]===255&&bytes[jpg+1]===216){
      previews.push({area:w*h,jpg,size})
    }
    if(compression===1&&[1,2,34892].includes(photo)&&[1,3].includes(channels)&&[8,16].includes(bits)&&get(284,1)===1&&
       w&&h&&w<=16384&&h<=16384&&w*h<=50000000&&rows&&offsets.length===Math.ceil(h/rows)){
      const stride=w*channels*(bits/8)
      if(offsets.some((p,i)=>p+Math.min(rows,h-i*rows)*stride>bytes.length))continue
      previews.push({area:w*h,w,h,rows,offsets,bits,channels,stride,white:get(50717,2**bits-1),linear:photo===34892})
    }
  }
  const best=previews.sort((a,b)=>b.area-a.area)[0]
  if(!best)throw Error('No DNG preview')
  if(best.jpg)return new Blob([bytes.subarray(best.jpg,best.jpg+best.size)],{type:'image/jpeg'})
  const {w,h,rows,offsets,bits,channels,stride,white,linear}=best,out=raster(w,h)
  const lut=new Uint8ClampedArray(2**bits)
  for(let i=0;i<lut.length;i++)lut[i]=255*(linear?Math.pow(i/white,1/2.2):i/white)
  let dest=0
  for(let y=0;y<h;y++){
    let p=offsets[Math.floor(y/rows)]+(y%rows)*stride
    for(let x=0;x<w;x++){
      for(let c=0;c<channels;c++){
        out.data[dest++]=lut[bits===8?bytes[p]:u16(p)]
        p+=bits/8
      }
      if(channels===1){
        out.data[dest]=out.data[dest-1];out.data[dest+1]=out.data[dest-1];dest+=2
      }
      out.data[dest++]=255
    }
  }
  return out
}

// Modern ICO files contain independently decodable PNGs. Leave DIB-only
// icons to the native image reader. Never follow out-of-bounds entries.
export function iconPNG(bytes){
  if(bytes.length<22)return null
  const dir=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const count=dir.getUint16(4,true)
  if(dir.getUint32(0,true)!==65536||count>1024||6+16*count>bytes.length)return null
  let best=null,area=0
  for(let i=0;i<count;i++){
    const p=6+16*i,n=dir.getUint32(p+8,true),start=dir.getUint32(p+12,true)
    if(n<33||start<6+16*count||start+n>bytes.length)continue
    if(dir.getUint32(start)!==0x89504e47||dir.getUint32(start+4)!==0x0d0a1a0a||
       dir.getUint32(start+12)!==0x49484452)continue
    const w=dir.getUint32(start+16),h=dir.getUint32(start+20)
    if(w>4096||h>4096||w*h<=area)continue
    best=bytes.subarray(start,start+n)
    area=w*h
  }
  return best?new Blob([best],{type:'image/png'}):null
}
