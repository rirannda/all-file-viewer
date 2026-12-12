import {root,title,bar,add,button,svg,check,stats,table,row,selector,note,unpack,decode,fmt} from './panel.js'

const types={i8:'BigInt64',u8:'BigUint64',i1:'Int8',i2:'Int16',i4:'Int32',u1:'Uint8',u2:'Uint16',u4:'Uint32',f4:'Float32',f8:'Float64',b1:'Uint8'}
function matrix(b,off,dtype,shape,le,scale=1,base=0){
  const view=new DataView(b.buffer,b.byteOffset,b.length),size=Number(dtype[1]),type=types[dtype]
  check(type,'この数値型には対応していません。')
  const h=shape[0],w=shape[shape.length-1],count=h*w
  check(shape.length===2&&shape.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=16384)&&
    count<=4200000&&off+count*size<=b.length,'1次元または2次元で、各辺16,384点、合計420万点まで表示できます。')
  check(view['get'+type],'この端末では該当の数値型を扱えません。')
  return {w,h,at:i=>Number(view['get'+type](off+i*size,le))*scale+base}
}
function npy(b){
  check(b[0]===147&&decode(b.slice(1,6))==='NUMPY'&&[1,2,3].includes(b[6]))
  const d=new DataView(b.buffer,b.byteOffset,b.length)
  const offset=b[6]===1?10+d.getUint16(8,true):12+d.getUint32(8,true)
  check(offset<=b.length&&offset<65536)
  const s=decode(b.subarray(b[6]===1?10:12,offset))
  const [,endian,dtype]=s.match(/['"]descr['"]\s*:\s*['"]([<>=|]?)([a-z]\d+)['"]/)||[]
  check(dtype,'構造体やオブジェクトを含まない数値配列に対応しています。')
  const dims=s.match(/['"]shape['"]\s*:\s*\(([\d, ]+)\)/)?.[1].split(',').map(t=>t.trim()).filter(Boolean).map(Number)
  check(dims)
  const m=matrix(b,offset,dtype,dims.length===1?[1,dims[0]]:dims,endian!=='>')
  if(/['"]fortran_order['"]\s*:\s*True/.test(s)){
    const at=m.at
    m.at=i=>at(i%m.w*m.h+Math.floor(i/m.w))
  }
  return m
}
function fits(b){
  const header=Object.create(null)
  let off=0
  for(;off<b.length&&off<1024*1024;off+=80){
    const card=decode(b.subarray(off,off+80)),k=card.slice(0,8).trim()
    if(k==='END')break
    if(card[8]==='=')header[k]=Number(card.slice(10).split('/')[0].trim().replace('D','E'))
  }
  check(header.NAXIS===2&&decode(b.slice(0,6))==='SIMPLE','FITSの先頭にある2次元画像に対応しています。')
  const dtype=({8:'u1',16:'i2',32:'i4','-32':'f4','-64':'f8'})[header.BITPIX]
  check(dtype)
  const m=matrix(b,Math.ceil((off+80)/2880)*2880,dtype,[header.NAXIS2,header.NAXIS1],false,header.BSCALE??1,header.BZERO??0)
  const at=m.at
  m.at=i=>at((m.h-1-Math.floor(i/m.w))*m.w+i%m.w)
  return m
}
export function array(ext,b){
  const sky=ext==='fits'||ext==='fts'
  title(sky?'天体画像':'数値配列')
  const files=ext==='npz'?unpack(b,/\.npy$/i):{'':b}
  const keys=Object.keys(files),nav=bar(),box=add(root,'div')
  if(ext==='npz')selector(nav,keys,i=>show(i),'配列')
  function show(i){
    box.textContent=''
    const {w,h,at}=sky?fits(files[keys[i]]):npy(files[keys[i]])
    let lo=Infinity,hi=-Infinity
    for(let k=0;k<w*h;k++){
      const v=at(k)
      if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}
    }
    check(lo<=hi)
    stats({'幅 × 高さ':w+' × '+h,'最小':fmt(lo),'最大':fmt(hi)},box)
    const panel=add(box,'div','panel'),canvas=add(panel,'canvas','heat')
    canvas.width=w;canvas.height=h
    if(h===1)canvas.style.height='80px'
    else canvas.style.maxWidth=60*(w/h)+'vh'
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h)
    const palette=sky?[[0,0,0],[255,255,255]]:[[29,34,80],[30,103,144],[18,166,154],[148,215,111],[255,232,117]]
    const controls=bar(box)
    const ramp=add(controls,'div','gradient')
    ramp.style.background='linear-gradient(90deg,'+palette.map(c=>'rgb('+c+')').join(',')+')'
    const inspect=add(box,'p','muted','画像をタップすると座標と値を確認できます。')
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*w/r.width),y=Math.floor((e.clientY-r.top)*h/r.height)
      if(x>=0&&y>=0&&x<w&&y<h)inspect.textContent='x = '+x+'　y = '+(sky?h-1-y:y)+'　値 = '+at(y*w+x)
    }
    function draw(log){
      for(let k=0;k<w*h;k++){
        const v=at(k)
        if(!Number.isFinite(v))continue
        const z=Number.isFinite(hi-lo)?(v-lo)/(hi-lo||1):(v/2-lo/2)/(hi/2-lo/2),t=(log?Math.asinh(z*50)/Math.asinh(50):z)*(palette.length-1)
        const a=Math.min(palette.length-2,Math.floor(t)),f=t-a
        for(let c=0;c<3;c++)pixels.data[4*k+c]=palette[a][c]*(1-f)+palette[a+1][c]*f
        pixels.data[4*k+3]=255
      }
      ctx.putImageData(pixels,0,0)
    }
    let enhanced=sky
    const toggle=button(controls,'暗部を強調',()=>{enhanced=!enhanced;toggle.classList.toggle('active',enhanced);draw(enhanced)})
    toggle.classList.toggle('active',enhanced)
    draw(enhanced)
    if(!sky){
      add(box,'small','','左上から最大16行 × 16列を抜粋')
      const t=table(box,['行 / 列',...Array.from({length:Math.min(16,w)},(_,j)=>j)])
      for(let j=0;j<Math.min(16,h);j++)row(t,[j,...Array.from({length:Math.min(16,w)},(_,k)=>fmt(at(j*w+k)))])
    }
  }
  show(0)
}
function har(s){
  title('HTTP 通信記録')
  const items=JSON.parse(s).log.entries.slice(0,1000).map(e=>{
    let host='—'
    try{host=new URL(e.request.url).hostname}catch{}
    return {host,method:e.request.method,status:e.response.status,t:Date.parse(e.startedDateTime),ms:Math.max(0,+e.time||0)}
  }).filter(v=>Number.isFinite(v.t))
  check(items.length)
  const first=Math.min(...items.map(e=>e.t)),last=Math.max(...items.map(e=>e.t+e.ms))
  stats({'リクエスト':items.length,'経過時間':fmt((last-first)/1000)+' 秒','HTTP 400以上':items.filter(e=>e.status>=400).length})
  const t=table(root,['ホスト','経過','応答','メソッド','所要時間'])
  for(const v of items){
    const cells=row(t,[v.host,'',v.status,v.method,fmt(v.ms)+' ms'])
    cells[2].className=v.status>=400?'negative':'positive'
    const chart=svg(cells[1],'svg',{width:165,height:12})
    svg(chart,'rect',{width:165,height:12,fill:'#eef3f4',rx:4})
    svg(chart,'rect',{x:163*(v.t-first)/(last-first||1),width:Math.max(2,163*v.ms/(last-first||1)),height:12,rx:3,fill:v.status>=400?'#da6043':'#00877a'})
  }
  note('先頭1,000件までを表示します。URLのパス・クエリ、ヘッダー、本文は表示しません。')
}
function vcd(s){
  title('デジタル信号')
  const vars=new Map(),scale=s.match(/\$timescale\s+(\d+\s*[a-z]+)\s*\$end/i)?.[1]||''
  const end=s.indexOf('$enddefinitions')
  check(end>=0)
  for(const m of s.slice(0,end).matchAll(/\$var\s+\S+\s+1\s+(\S+)\s+(\S+)/g)){
    if(vars.size===48)break
    vars.set(m[1],{name:m[2],values:[]})
  }
  let t=0,changes=0
  const data=s.slice(end).replace(/\$(?:comment|date|version)\b[\s\S]*?\$end/g,'')
  for(const m of data.matchAll(/(?:^|\s)(?:#(\d+)|([01xXzZ])(\S+))/g)){
    if(m[1])t=Number(m[1])
    else if(vars.has(m[3])){
      check(++changes<=150000,'15万回までの信号変化に対応しています。')
      vars.get(m[3]).values.push([t,m[2]])
    }
  }
  check(changes&&t>0,'1ビット信号と時刻情報を含むVCDに対応しています。')
  stats({'信号数':vars.size,'時間単位':scale||'未指定','最終時刻':fmt(t)})
  const panel=add(root,'div','scroll panel')
  const g=svg(panel,'svg',{viewBox:'0 0 900 '+(60*vars.size+42),width:'100%',style:'min-width:680px'})
  const size=button(bar(),'全体を表示',()=>{
    const fit=g.style.minWidth==='680px'
    g.style.minWidth=fit?'0px':'680px'
    size.textContent=fit?'拡大表示':'全体を表示'
  })
  for(let tick=0;tick<=8;tick++){
    const x=144+tick*90
    svg(g,'path',{d:'M'+x+' 30v'+vars.size*60,stroke:'#dce9ee'})
    svg(g,'text',{x,y:20,'text-anchor':'middle',fill:'#57747b','font-size':12},fmt(t*tick/8))
  }
  let j=0
  for(const {name,values} of vars.values()){
    const y=43+60*j++
    svg(g,'text',{x:12,y:y+19,'font-size':14,fill:'#143841'},name.slice(0,15))
    let path=''
    for(const [time,v] of values){
      const x=144+720*time/t,h=y+(v==='1'?0:v==='0'?32:16)
      path+=path?' H'+x+' V'+h:'M'+x+' '+h
    }
    if(path)svg(g,'path',{d:path+'H864',stroke:'#00776e',fill:'none','stroke-width':2})
  }
  note('1ビット信号を最大48本表示します。中央の高さは不定値またはハイインピーダンスを示します。')
}
export function trace(ext,b,read){if(ext==='har')har(read());else vcd(read())}
