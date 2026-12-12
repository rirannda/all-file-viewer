// DOS Jw_cad "jw_cad(c)data" records. The legacy format differs from JWW.
// Layout reference: https://github.com/monozukuri-ai/ezjww/blob/main/docs/JWC_FORMAT.md
export function readJwc(bytes) {
  const start = bytes[22] === 102 ? 2421 : bytes[22] === 46 ? 2389 : 0
  if (!start || bytes.length < start+2304) throw {code:'unsupported-version'}
  const dv = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const sizes = new TextDecoder().decode(bytes.slice(200,399)).split(',').slice(0,4).map(Number)
  if (sizes.length!==4 || sizes.some(n=>!Number.isSafeInteger(n)||n<0)) throw {code:'corrupt'}
  const [lines,arcs,texts,points] = sizes
  const pool = start+22*lines+32*arcs+24*texts
  const pointBase = bytes.length-2304-points*12
  if (pool>pointBase) throw {code:'corrupt'}
  if (arcs>15000 || lines+texts+points>150000) throw {code:'too-large'}
  const items=[], layers=new Map()
  const f = p => {
    const n = dv.getFloat32(p,true)
    if (!Number.isFinite(n)||Math.abs(n)>1e8) throw {code:'corrupt'}
    return n
  }
  function add(item,offset) {
    const layer='レイヤー '+bytes[offset].toString(16).toUpperCase().padStart(2,'0')
    layers.set(layer,{name:layer,visible:true})
    items.push({...item,layer,w:.22,color:'#144e64'})
  }
  let p=start
  for (let i=0;i<lines;i++,p+=22) {
    add({kind:'line',pts:[f(p),f(p+4),f(p+8),f(p+12)]},p+18)
  }
  const angle = pos => dv.getInt32(pos,true)*Math.PI/(65536*180)
  for (let i=0;i<arcs;i++,p+=32) {
    const cx=f(p),cy=f(p+4),r=f(p+8),ratio=dv.getUint16(p+12,true)/10000
    const a=angle(p+14),b=angle(p+18),rot=angle(p+22)
    const tau=Math.PI*2, sweep=((b-a)%tau+tau)%tau||tau
    const pts=[]
    for(let j=0;j<=80;j++) {
      const t=a+sweep*j/80, x=r*Math.cos(t), y=r*ratio*Math.sin(t)
      pts.push(cx+x*Math.cos(rot)-y*Math.sin(rot),cy+x*Math.sin(rot)+y*Math.cos(rot))
    }
    add({kind:'line',pts},p+28)
  }
  const decoder=new TextDecoder('shift_jis')
  let pos=pool
  for (let i=0;i<texts && pos<pointBase;i++,p+=24) {
    const end=bytes.indexOf(0,pos)
    if (end<pos || end>=pointBase || end-pos>16384) break
    const text=decoder.decode(bytes.subarray(pos,end))
    const x=f(p),y=f(p+4),length=Math.hypot(f(p+8)-x,f(p+12)-y)
    if (text) add({kind:'text',text,x,y,size:length*2/(end-pos)||2},p+22)
    pos=end+1
  }
  for (let i=0;i<points;i++) {
    p=pointBase+i*12
    const x=f(p),y=f(p+4)
    add({kind:'line',pts:[x-.25,y,x+.25,y,x,y,x,y-.25,x,y+.25]},p+10)
  }
  return {kind:'2d',meta:{warnings:['basic']},layers:[...layers.values()],
    sheets:[{id:0,name:'JWC',items,completeness:'partial',size:{w:518,h:366},viewports:[]}]}
}
