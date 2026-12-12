import {webGL, software} from './projection.js'

// All importers yield a right-handed Z-up scene. Store the camera matrix column-major.
function basis(yaw, pitch) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch)
  return [c,-s*b,s*a, s,c*b,-c*a, 0,a,b]
}

function drawAxis(canvas, matrix) {
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0,0,166,166)
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 22px sans-serif'
  for (const i of [0,1,2].sort((a,b) => matrix[a*3+2]-matrix[b*3+2])) {
    const x = matrix[3*i], y = -matrix[3*i+1]
    if (Math.hypot(x,y) < .15) continue
    ctx.fillStyle = ctx.strokeStyle = ['#b63f44','#007464','#265ec8'][i]
    ctx.beginPath()
    ctx.moveTo(83,83)
    ctx.lineTo(83+46*x,83+46*y)
    ctx.stroke()
    ctx.fillText('XYZ'[i],83+63*x,83+63*y)
  }
}

export function model(ui, data) {
  const {canvas, view, tool, badge, axis, fit} = ui
  const {bbox, buckets, edges} = data
  const center = bbox.max.map((n,i) => (n + bbox.min[i])/2)
  const span = bbox.max.map((n,i) => n - bbox.min[i])
  const radius = Math.hypot(...span)/2
  if (!(radius > 0)) throw new Error('empty')
  const names = [], ids = new Map()
  for (const part of [...buckets, ...edges]) {
    const key = part.categoryName || 'その他'
    if (!ids.has(key)) { ids.set(key, names.length); names.push(key) }
    part.group = ids.get(key)
    // Center in world coordinates before sending floats to the GPU, including large site models.
    const p = part.positions
    for (let i=0; i<p.length; i+=3) {
      p[i] = (p[i]-center[0])/radius
      p[i+1] = (p[i+1]-center[1])/radius
      p[i+2] = (p[i+2]-center[2])/radius
    }
  }
  const hidden = new Uint8Array(names.length)
  const scene = {buckets,edges,hidden}
  const render = (location.search !== '?cpu' && webGL(canvas, scene)) || software(canvas, scene)
  axis.hidden = false
  const presets = [
    ['斜め',Math.PI/6,Math.PI/7], ['正面',0,0], ['上面',0,Math.PI/2],
    ['右側面',Math.PI/2,0], ['左側面',-Math.PI/2,0], ['背面',Math.PI,0], ['底面',0,-Math.PI/2]
  ]
  const modes = ['カラー','単色','ワイヤーフレーム']
  let preset, yaw, pitch, mode = 0
  function setView(i) {
    preset = i
    yaw = presets[i][1]
    pitch = presets[i][2]
    fit()
  }
  setView(0)
  const chooseView = () => ui.choose('視点', presets.map(p=>p[0]),preset,setView)
  badge.onclick = chooseView
  tool('views','視点',chooseView)
  tool('style','表示', () => ui.choose('表示方法', modes, mode, i => { mode = i }))
  tool('layers','パーツ', () => ui.groups('パーツ・材質', names, hidden))
  function orbit(dx, dy) {
    preset = -1
    yaw -= dx * .011
    pitch += dy * .011
  }
  function draw() {
    const m = basis(yaw,pitch)
    const extent = row => span.reduce((n,v,i)=>n+Math.abs(v*m[3*i+row]),0)/radius
    const fitScale = .42 * Math.min(view.w/Math.max(.001,extent(0)),view.h/Math.max(.001,extent(1)))
    // Keep a stable scale during orbit, even as the silhouette changes.
    const scale = view.zoom * (preset <= 0 ? .46*Math.min(view.w,view.h) : fitScale)
    render(m, scale, view, mode)
    drawAxis(axis,m)
    const label = preset < 0 ? '自由' : presets[preset][0]
    badge.textContent = label+'  ▾　'+(data.triangles ? data.triangles.toLocaleString()+' 面' : '線モデル')
  }
  return {draw, orbit, reset() {setView(0)}, maxZoom:128, hint:'ドラッグで回転 ・ 2本指で移動と拡大縮小'}
}
