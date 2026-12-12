import {drawing} from './drawing.js'
import {model} from './model.js'

const byId = id => document.getElementById(id)
const canvas = byId('canvas')
const status = byId('status')
const veil = byId('veil')
const options = byId('options')
const toolbar = byId('toolbar')
const hint = byId('hint')
const badge = byId('badge')
const icons = {
  fit: 'M3 9V4H8M16 4H21V9M21 15V20H16M8 20H3V15 M8 9H16V15H8Z',
  layers: 'M2 7L12 2L22 7L12 12Z M2 12L12 17L22 12 M2 17L12 22L22 17',
  rotate: 'M4 10A8 8 0 1 1 6 17M4 4V10H10',
  theme: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 3V21 M15 7V17 M18 10V14',
  views: 'M12 2L21 7V17L12 22L3 17V7Z M3 7L12 12L21 7M12 12V22',
  style: 'M12 2L21 7V17L12 22L3 17V7Z M3 7L12 12L21 7M12 12V22M5 8V18M8 10V20'
}

function tool(icon, label, run) {
  const button = document.createElement('button')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', icons[icon])
  svg.appendChild(path)
  button.append(svg, document.createTextNode(label))
  button.onclick = () => run(button)
  toolbar.appendChild(button)
}

function close() { veil.hidden = true }
byId('dismiss').onclick = close
veil.onclick = e => { if (e.target === veil) close() }
function panel(title) {
  byId('heading').textContent = title
  options.textContent = ''
  veil.hidden = false
  options.scrollTop = 0
}

function choose(title, names, current, select) {
  panel(title)
  names.forEach((name, i) => {
    const b = document.createElement('button')
    b.textContent = name
    if (i === current) b.className = 'selected'
    b.onclick = () => { close(); select(i); invalidate() }
    options.appendChild(b)
  })
}

function groups(title, names, hidden) {
  panel(title)
  // Very large drawings can have thousands of layers. Append them a page at a time.
  let first = 0
  const more = document.createElement('button')
  more.textContent = '続きを表示'
  function append() {
    const end = Math.min(names.length, first + 150)
    for (let i = first; i < end; i++) {
      const row = document.createElement('label')
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = !hidden[i]
      checkbox.onchange = () => { hidden[i] = checkbox.checked ? 0 : 1; invalidate() }
      row.append(checkbox, document.createTextNode(names[i] || '名称なし'))
      options.appendChild(row)
    }
    first = end
    if (end < names.length) options.appendChild(more)
    else more.remove()
  }
  more.onclick = append
  const show = document.createElement('button')
  show.textContent = 'すべて表示'
  show.onclick = () => { hidden.fill(0); close(); invalidate() }
  options.appendChild(show)
  append()
}

let renderer
let scheduled = false
const view = {w:0, h:0, scale:1, x:0, y:0, zoom:1}
function invalidate() {
  if (scheduled || !renderer) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    try { renderer.draw() } catch (_) { fail('graphics') }
  })
}
function fit() {
  view.x = view.y = 0
  view.zoom = 1
  invalidate()
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const scale = Math.min(devicePixelRatio, 3, 2800 / Math.max(w,h))
  Object.assign(view, {w, h, scale})
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  invalidate()
}
function magnify(factor, x = view.w/2, y = view.h/2) {
  const zoom = Math.max(.15, Math.min(renderer.maxZoom, view.zoom * factor))
  const r = zoom / view.zoom
  view.x = (view.x - x + view.w/2) * r + x - view.w/2
  view.y = (view.y - y + view.h/2) * r + y - view.h/2
  view.zoom = zoom
  invalidate()
}

function controls() {
  byId('plus').onclick = () => magnify(1.5)
  byId('minus').onclick = () => magnify(1/1.5)
  byId('zoom').hidden = false
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    magnify(e.deltaY < 0 ? 1.15 : 1/1.15, e.clientX, e.clientY)
  }, {passive:false})
  const points = new Map()
  function gesture() {
    const [a,b] = points.values()
    return b ? {x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance:Math.max(2, Math.hypot(a.x-b.x,a.y-b.y))} : a
  }
  canvas.onpointerdown = e => {
    if (points.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId, {x:e.clientX,y:e.clientY})
  }
  canvas.onpointermove = e => {
    if (!points.has(e.pointerId)) return
    const before = gesture()
    points.set(e.pointerId, {x:e.clientX,y:e.clientY})
    const after = gesture(), dx = after.x-before.x, dy = after.y-before.y
    if (!before.distance && renderer.orbit && !e.shiftKey) renderer.orbit(dx,dy)
    else {
      if (before.distance) magnify(after.distance/before.distance, before.x, before.y)
      view.x += dx
      view.y += dy
    }
    invalidate()
  }
  canvas.onpointercancel = canvas.onpointerup = canvas.onlostpointercapture = e => points.delete(e.pointerId)
  window.addEventListener('resize', resize)
  resize()
}

const errors = {
  'too-large':'ファイルの容量や図形の数が上限を超えています。',
  'encrypted':'暗号化されたファイルには対応していません。',
  'unsupported-version':'このバージョンの形式には対応していません。',
  'missing-parts':'外部の部品が必要です。形状をまとめたSTEPまたはGLBでお試しください。',
  'empty':'表示できる線や面がありません。外部ファイルが必要なモデルは、GLBなどの単一ファイルに書き出してください。',
  'timeout':'読み込みに時間がかかっています。より小さいファイルをお試しください。',
  'graphics':'描画ができませんでした。端末の Android System WebView を更新してください。',
  'worker':'端末の Android System WebView を更新してから開き直してください。'
}
function fail(code) {
  byId('progress').hidden = true
  byId('message').textContent = 'プレビューできませんでした'
  byId('explain').textContent = errors[code] || '未対応のデータが含まれているか、外部ファイルが必要です。右上のメニューからテキストや16進数で確認できます。'
  status.hidden = false
}

async function read() {
  // Only these fixed assets are fetched. The file itself never becomes HTML, script or a URL.
  const [source, input] = await Promise.all(['reader.js', 'data'].map(async path => {
    const response = await fetch(path)
    if (!response.ok) throw new Error('worker')
    return response.arrayBuffer()
  }))
  const url = URL.createObjectURL(new Blob([source], {type:'application/javascript'}))
  try {
    const worker = new Worker(url)
    const timer = setTimeout(() => { worker.terminate(); fail('timeout') }, 45000)
    try {
      return await new Promise((resolve, reject) => {
        worker.onerror = () => reject(new Error('worker'))
        worker.onmessage = ({data}) => {
          if (data.progress) byId('message').textContent = '読み込み中　' + Math.round(data.progress*100) + '%'
          else if (data.error) reject(new Error(data.error))
          else resolve(data)
        }
        worker.postMessage({bytes:input, ext:location.hash.slice(1)}, [input])
      })
    } finally {
      clearTimeout(timer)
      worker.terminate()
    }
  } finally { URL.revokeObjectURL(url) }
}

async function start() {
  byId('explain').textContent = ''
  const data = await read()
  const ui = {canvas, axis:byId('axis'), view, tool, badge, groups, choose, fit, invalidate}
  tool('fit', '全体', () => { renderer.reset(); fit() })
  renderer = data.kind === '2d' ? drawing(ui, data) : model(ui, data)
  hint.textContent = renderer.hint + (data.incomplete ? '　•　一部省略の可能性あり' : '')
  toolbar.hidden = badge.hidden = hint.hidden = false
  status.hidden = true
  controls()
}
start().catch(e => fail(e.message))
