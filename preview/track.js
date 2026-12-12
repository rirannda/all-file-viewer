import {root,title,add,bar,button,check,stats,note,svg,fmt,unpack,decode,xml,all,value} from './panel.js'

// Standalone SHP geometry. Keep projected coordinates in their original units.
function shape(b,push){
  const d=new DataView(b.buffer,b.byteOffset,b.length),i=p=>d.getInt32(p,true),f=p=>d.getFloat64(p,true)
  check(d.getInt32(0)===9994&&i(28)===1000)
  for(let p=100;p<d.byteLength;){
    const end=p+8+2*d.getUint32(p+4)
    p+=8
    check(end>=p+4&&end<=b.length)
    const type=i(p)%10
    if(type===1){check(p+20<=end);push([[f(p+4),f(p+12)]])}
    else if([3,5,8].includes(type)){
      const multi=type===8,parts=multi?0:i(p+36),n=i(p+(multi?36:40)),start=p+(multi?40:44)+parts*4
      check(parts>=0&&n>=0&&start+16*n<=end&&n<=200000&&parts<=5000)
      const points=Array.from({length:n},(_,j)=>[f(start+16*j),f(start+16*j+8)])
      if(multi)points.forEach(pt=>push([pt]))
      else for(let j=0;j<parts;j++){
        const a=i(p+44+j*4),z=j+1===parts?n:i(p+48+j*4)
        check(a>=0&&a<z&&z<=n)
        push(points.slice(a,z),type===5)
      }
    }
    p=end
  }
}
function geometry(g,push,name='',depth=0){
  check(depth<64)
  const c=g.coordinates
  switch(g.type){
    case 'Feature': if(g.geometry)geometry(g.geometry,push,g.properties?.name||'',depth+1);break
    case 'FeatureCollection':case 'GeometryCollection':
      for(const item of g.features||g.geometries)geometry(item,push,name,depth+1)
      break
    case 'Point':push([c],false,name);break
    case 'MultiPoint':for(const p of c)push([p],false,name);break
    case 'LineString':push(c,false,name);break
    case 'Polygon':case 'MultiLineString':for(const line of c)push(line,g.type==='Polygon',name);break
    case 'MultiPolygon':for(const poly of c)for(const ring of poly)push(ring,true,name)
  }
}
function trackXml(ext,s,push){
  const doc=xml(s)
  if(ext==='gpx'){
    const point=p=>[+p.getAttribute('lon'),+p.getAttribute('lat'),+(value(p,'ele')||NaN)]
    for(const w of all(doc,'wpt'))push([point(w)],false,value(w,'name'))
    for(const [g,t] of [['trkseg','trkpt'],['rte','rtept']])
      for(const seg of all(doc,g))push(all(seg,t).map(point))
  }else if(ext==='tcx'){
    for(const seg of all(doc,'Track')){
      push(all(seg,'Trackpoint').filter(p=>value(p,'LatitudeDegrees')&&value(p,'LongitudeDegrees'))
        .map(p=>[+value(p,'LongitudeDegrees'),+value(p,'LatitudeDegrees'),+(value(p,'AltitudeMeters')||NaN)]))
    }
  }else{
    for(const el of all(doc,'coordinates')){
      const name=value(el.closest('Placemark')||el,'name')
      push(el.textContent.trim().split(/\s+/).map(c=>c.split(',').map(Number)),el.parentNode.localName==='LinearRing',name)
    }
    for(const t of all(doc,'Track'))push(all(t,'coord').map(c=>c.textContent.trim().split(/\s+/).map(Number)))
  }
}
function logs(ext,s,push){
  const points=[]
  const deg=(v,d)=> (Math.trunc(v/100)+(v%100)/60)*(/[SW]/.test(d)?-1:1)
  for(const line of s.split(/\r?\n/)){
    const a=line.split(',')
    if(ext==='plt'&&a.length>=5&&/^ *-?\d+(\.\d+)? *$/.test(a[0])){
      if(+a[2]===1&&points.length)push(points.splice(0))
      points.push([+a[1],+a[0],+a[3]===-777?NaN:+a[3]*.3048])
    }else if(ext==='igc'&&/^B\d{13}[NS]\d{8}[EW]A/.test(line)){
      points.push([deg(+line.slice(15,23)/1000,line[23]),deg(+line.slice(7,14)/1000,line[14]),+line.slice(30,35)])
    }else if(ext==='nmea'){
      if(/GGA$/.test(a[0])&&+a[6]>0)points.push([deg(a[4],a[5]),deg(a[2],a[3]),+a[9]])
      if(/RMC$/.test(a[0])&&a[2]==='A')points.push([deg(a[5],a[6]),deg(a[3],a[4])])
    }
  }
  push(points)
}
const rad=Math.PI/180
function distance(a,b){
  const h=Math.sin((b[1]-a[1])*rad/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((b[0]-a[0])*rad/2)**2
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)))
}
export function map(ext,b,read){
  const lines=[]
  let count=0
  function push(line,area=false,name=''){
    if(!line.length)return
    count+=line.length
    check(count<=200000&&lines.length<5000,'表示は20万点・5,000図形までです。')
    check(line.every(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])))
    lines.push({line,area,name:String(name).slice(0,60)})
  }
  if(ext==='shp')shape(b,push)
  else if(ext==='geojson')geometry(JSON.parse(read()),push)
  else if(ext==='kmz'){
    const files=unpack(b,/\.kml$/i)
    trackXml(ext,decode(files['doc.kml']||Object.values(files)[0]),push)
  }else if(['igc','nmea','plt'].includes(ext))logs(ext,read(),push)
  else trackXml(ext,read(),push)
  check(count,'表示できる座標がありません。')
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,km=0,minZ=Infinity,maxZ=-Infinity
  const heights=[]
  for(const {line,area} of lines){
    line.forEach(([x,y,z],i)=>{
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
      if(!area&&i)km+=distance(line[i-1],line[i])
      if(line.length>1&&Number.isFinite(z)){heights.push(z);minZ=Math.min(z,minZ);maxZ=Math.max(z,maxZ)}
    })
  }
  const geo=ext!=='shp'&&minY>=-90&&maxY<=90&&minX>=-180&&maxX<=180
  title(geo?'ルート・地図':'地図の形状')
  const meta={'座標点':fmt(count),'図形':fmt(lines.length)}
  if(geo&&km>0)meta['概算距離']=fmt(km)+' km'
  if(heights.length>1)meta['最高地点']=fmt(maxZ)+' m'
  stats(meta)
  const toolbar=bar(),area=add(root,'div','panel')
  const scene=svg(area,'svg',{class:'track',viewBox:'0 0 800 520','aria-label':'地図'})
  const sx=geo?Math.max(.01,Math.cos(rad*(minY+maxY)/2)):1
  const scale=Math.min(690/((maxX-minX)*sx||1e-9),420/(maxY-minY||1e-9))
  function project([x,y]){
    return [+(400+(x-(minX+maxX)/2)*sx*scale).toFixed(2),+(260-(y-(minY+maxY)/2)*scale).toFixed(2)]
  }
  const defs=svg(scene,'defs')
  const pattern=svg(defs,'pattern',{id:'grid',width:40,height:40,patternUnits:'userSpaceOnUse'})
  svg(pattern,'path',{d:'M40 0H0V40',stroke:'#d6e9e6',fill:'none'})
  svg(scene,'rect',{x:-500,y:-500,width:1800,height:1520,fill:'url(#grid)'})
  const labels=[]
  lines.forEach(({line,area,name},i)=>{
    const pts=line.map(project),stroke=['#00776e','#3971ba','#964ab0','#b0502d'][i%4]
    if(pts.length>1)svg(scene,'polyline',{points:pts.join(' '),fill:area?stroke:'none','fill-opacity':.16,stroke,'stroke-width':area?2:4,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'})
    if(!area&&(pts.length===1||lines.length<60)){
      for(const [j,[cx,cy]] of [pts[0],pts[pts.length-1]].entries()){
        if(pts.length===1&&j)break
        svg(scene,'circle',{cx,cy,r:9,fill:j?'#df5a32':stroke,stroke:'white','stroke-width':3})
      }
    }
    if(name&&labels.length<24)labels.push([pts[0],name])
  })
  for(const [[x,y],name] of labels)svg(scene,'text',{x,y:y-16,'text-anchor':x>530?'end':x<270?'start':'middle','font-size':22,'font-weight':650,fill:'#184552',stroke:'white','stroke-width':5,'paint-order':'stroke'},name)
  let zoom=1,x=400,y=260,drag
  function redraw(){
    x=Math.min(800,Math.max(0,x));y=Math.min(520,Math.max(0,y))
    scene.setAttribute('viewBox',[x-400/zoom,y-260/zoom,800/zoom,520/zoom].join(' '))
    percent.textContent=Math.round(100*zoom)+'%'
  }
  button(toolbar,'−',()=>{zoom=Math.max(1,zoom/1.5);redraw()})
  const percent=add(toolbar,'strong','','100%')
  button(toolbar,'＋',()=>{zoom=Math.min(32,zoom*1.5);redraw()})
  button(toolbar,'全体',()=>{zoom=1;x=400;y=260;redraw()})
  scene.onpointerdown=e=>{scene.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y]}
  scene.onpointermove=e=>{
    if(!drag)return
    const k=Math.max(800/scene.clientWidth,520/scene.clientHeight)/zoom
    x=drag[2]-(e.clientX-drag[0])*k;y=drag[3]-(e.clientY-drag[1])*k;redraw()
  }
  scene.onlostpointercapture=scene.onpointerup=()=>{drag=null}
  if(heights.length>1){
    add(root,'h2','','標高　'+fmt(minZ)+' 〜 '+fmt(maxZ)+' m')
    const chart=svg(add(root,'div','panel'),'svg',{viewBox:'0 0 800 116',class:'graph'})
    const points=heights.map((h,i)=>[800*i/(heights.length-1),105-94*(h-minZ)/(maxZ-minZ||1)])
    svg(chart,'polygon',{points:'0,116 '+points.join(' ')+' 800,116',fill:'#c0e9df'})
    svg(chart,'polyline',{points:points.join(' '),fill:'none',stroke:'#00776e','stroke-width':3})
  }
  note(geo?'北が上です。背景地図は取得しません。距離は線に沿った水平距離の概算です。':'ファイル内の座標のみを表示しています。投影法や属性表は読み込みません。')
}
