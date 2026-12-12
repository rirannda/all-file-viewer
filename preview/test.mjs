import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root = new URL('../app/src/main/assets/', import.meta.url)
const file = name => readFileSync(fileURLToPath(new URL(name, root)))
const buffer = name => new Uint8Array(file(name)).buffer
const officeFonts = ['BIZUDPGothic-Regular.ttf','BIZUDPGothic-Bold.ttf']
const fonts = names => names.map(name => buffer('preview/fonts/'+name))

// Exercise the actual artifacts packaged in the APK, including the Worker entry points.
globalThis.self = globalThis
const handlers = new Map()
async function run(worker,data) {
  let result
  self.postMessage = value => { if (!value.progress) result = value }
  await import(new URL('preview/'+worker+'.js',root))
  if (!handlers.has(worker)) handlers.set(worker,self.onmessage)
  await handlers.get(worker)({data})
  assert.ok(result,'worker did not answer')
  return result
}

test('DXF with Japanese layers and GLB with nonempty geometry',async () => {
  const drawing = await run('reader',{bytes:buffer('cabin.dxf'),ext:'dxf'})
  assert.equal(drawing.kind,'2d')
  assert.ok(drawing.layers.some(x=>x.name==='家具'))
  assert.ok(drawing.sheets[0].items.length>100)
  const model = await run('reader',{bytes:buffer('cabin.glb'),ext:'glb'})
  assert.equal(model.kind,'3d')
  assert.ok(model.triangles>1000)
  assert.ok(model.buckets[0].positions.length>0)
  const bad = await run('reader',{bytes:new ArrayBuffer(4),ext:'glb'})
  assert.ok(bad.error)
})

function assertPdf(result) {
  assert.ok(result.pdf,result.error)
  const bytes = Buffer.from(result.pdf)
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
  assert.ok(bytes.includes('%%EOF'))
}

test('Word sample converts using embedded fonts',async () => {
  assertPdf(await run('office',{input:buffer('house.docx'),fonts:fonts(officeFonts)}))
})

test('Typst compiles calculations and Japanese, diagnoses errors locally',async () => {
  const compile = input => run('typst',{input,
    wasm:buffer('preview/compiler.wasm'),
    fonts:fonts(['LibertinusSerif-Regular.otf','LibertinusSerif-Bold.otf','NewCMMath-Regular.otf',...officeFonts])})
  assertPdf(await compile(buffer('house.typ')))
  const error = await compile(new TextEncoder().encode('#let broken = ['))
  assert.match(error.error,/コンパイル/)
  const external = await compile(new TextEncoder().encode('#include "external.typ"'))
  assert.ok(external.error)
})

test('all repository drawing and model fixtures yield geometry', async () => {
  const samples = new URL('../samples/',import.meta.url)
  const {readdirSync} = await import('node:fs')
  for (const folder of ['drawings','models']) {
    const dir=new URL(folder+'/',samples)
    for(const name of readdirSync(dir)) {
      const bytes = readFileSync(new URL(name,dir))
      const result = await run('reader',{bytes,ext:name.split('.').pop()})
      assert.ok(result.sheets?.some(sheet=>sheet.items.length>0) ||
        result.triangles>0 || result.edges?.length>0,name+' '+(result.error||'empty'))
    }
  }
})

test('legacy and modern Office samples produce PDFs', async () => {
  const embedded=fonts(officeFonts)
  for (const ext of ['doc','docx','docm','odt','xls','xlsx','xlsm','ppt','pptx','pptm']) {
    const path='../samples/'+(ext.startsWith('xls')?'tables':'documents')+'/house.'+ext
    const input = readFileSync(new URL(path,import.meta.url))
    assertPdf(await run('office',{input,fonts:embedded,ext}))
  }
})

test('ODT styles, embedded image, merged cells, page break and local-only resources',async()=>{
  const {odtReader}=await import('./odt.js')
  const {fixture}=await import('./odt-fixture.mjs')
  const input=fixture()
  const {doc}=odtReader.read(input)
  const title=doc.body[0].paragraph.runs[0]
  assert.equal(title.properties.colorHex,'00776E')
  assert.equal(title.properties.bold,true)
  assert.equal(title.properties.fontSizePt,20)
  const images=doc.body.flatMap(p=>p.paragraph?.runs||[]).filter(r=>r.inlineImage)
  assert.equal(images.length,1)
  assert.equal(images[0].inlineImage.width,160)
  const {rows}=doc.body.find(t=>t.table).table
  assert.equal(rows[0].cells[0].properties.colSpan,2)
  assert.equal(rows[1].cells[0].properties.merge,'start')
  assert.equal(rows[2].cells[0].properties.merge,'end')
  assert.equal(rows[2].cells[0].properties.borders.left.colorHex,'00776E')
  assert.equal(rows[2].cells[0].properties.borders.top,undefined)
  assert.equal(doc.body.filter(p=>p.paragraph?.properties.pageBreakBefore).length,1)
  const result=await run('office',{input,fonts:fonts(officeFonts),ext:'odt'})
  assertPdf(result)
  const pdf=Buffer.from(result.pdf).toString('latin1')
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length,2)
  assert.match(pdf,/\/Subtype\s*\/Image\b/)
  assert.throws(()=>odtReader.read(fixture('','<!DOCTYPE doc>')),/doctype/)
  assert.throws(()=>odtReader.read(fixture('<text:p>'+'<text:s text:c="4096"/>'.repeat(1024)+'</text:p>')),/limit/)
})
