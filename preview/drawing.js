import {prepare, query, renderSlice} from './node_modules/ezpzfile-cad/dist/cad/draw2d.js'

export function drawing(ui, data) {
  const {canvas, view, tool, badge, fit, invalidate} = ui
  const ctx = canvas.getContext('2d')
  const sheets = data.sheets
  const titles = sheets.map((sheet,i) => sheet.name || sheet.number || 'シート ' + (i+1))
  let current, page, hidden, images, rotation = 0, dark = false, frame = 0
  const visibility = new Map()
  for (const l of data.layers) visibility.set(l.name, l.visible !== false && !l.frozen)
  const allNames = [...visibility.keys()]

  function select(index) {
    if (page) page.layerNames.forEach((name,i) => visibility.set(name, !hidden[i]))
    current = index
    const sheet = sheets[index]
    page = prepare(sheet, allNames.slice())
    if (!page.ext.every(Number.isFinite)) throw new Error('empty')
    if (!page.layerNames.length) page.layerNames.push('既定')
    hidden = Uint8Array.from(page.layerNames, name => visibility.get(name) === false ? 1 : 0)
    if (!page.layerNames.some((name,i) => !hidden[i])) hidden.fill(0)
    images = new Map()
    const target = images
    let count = 0
    sheet.items.forEach((it, i) => {
      if (it.layer == null && !allNames.length) page.layer[i] = 0
      if (it.kind !== 'image' || ++count > 30 || !window.createImageBitmap) return
      const blob = new Blob([it.png], {type:it.mime === 'image/jpeg' ? it.mime : 'image/png'})
      createImageBitmap(blob).then(bitmap => {
        if (target === images) { target.set(i, bitmap); invalidate() }
        else bitmap.close()
      }).catch(() => {})
    })
    badge.textContent = sheets.length > 1 ? titles[index] + '  ▾' : '2D　' + page.n.toLocaleString() + ' 要素'
    badge.disabled = sheets.length === 1
    fit()
  }
  select(0)
  badge.onclick = () => ui.choose('シート', titles, current, select)
  tool('layers','レイヤー', () => ui.groups('レイヤー', page.layerNames, hidden))
  tool('rotate','90°回転', () => { rotation = (rotation+1)%4; fit() })
  tool('theme','背景', button => {
    dark = !dark
    button.setAttribute('aria-pressed', String(dark))
    invalidate()
  })

  function draw() {
    const [l,b,r,t] = page.ext
    const w = rotation%2 ? view.h : view.w, h = rotation%2 ? view.w : view.h
    const s = view.zoom * .9 * Math.min(w/Math.max(1e-8,r-l), h/Math.max(1e-8,t-b))
    const tx = -(l+r)*s/2, ty = (b+t)*s/2
    const angle = rotation*Math.PI/2
    const dx = -Math.cos(angle)*view.x - Math.sin(angle)*view.y
    const dy = Math.sin(angle)*view.x - Math.cos(angle)*view.y
    const list = query(page, (dx-w/2-tx)/s, (ty-dy-h/2)/s, (dx+w/2-tx)/s, (ty-dy+h/2)/s)
    const bg = dark ? '#102333' : '#ffffff'
    ctx.setTransform(1,0,0,1,0,0)
    ctx.fillStyle = bg
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.scale(view.scale,view.scale)
    ctx.translate(view.w/2 + view.x, view.h/2 + view.y)
    ctx.rotate(angle)
    ctx.lineCap = ctx.lineJoin = 'round'
    const drawId = ++frame
    const opts = {dark, bg, images, hidden, dpr:view.scale}
    let at = 0
    function slice() {
      if (frame !== drawId) return
      at = renderSlice(ctx, page, list, at, {s,tx,ty}, opts, performance.now()+14)
      if (at < list.length) requestAnimationFrame(slice)
    }
    slice()
  }
  return {draw, reset() { rotation = 0 }, maxZoom: 1024, hint:'ドラッグで移動 ・ ピンチで拡大縮小'}
}
