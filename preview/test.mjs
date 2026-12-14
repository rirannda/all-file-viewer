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

import {readMidi,atPosition,MidiError} from './midi-file.js'
test('MIDI timing, running status, tempo changes, percussion and seek',()=>{
  const notes=readMidi(readFileSync('../samples/audio/notes.mid'))
  assert.equal(notes.duration,2)
  assert.deepEqual(notes.notes.map(n=>n.start),[0,.5,1,1.5])
  assert.deepEqual(atPosition(notes.messages,.75).restore,[[144,76,75]])
  const song=readMidi(readFileSync('../samples/audio/notes.midi'))
  assert.equal(song.tracks,5)
  assert.equal(song.changes,1)
  assert.equal(song.bpm,112)
  assert.ok(Math.abs(song.duration-16*(60/112+60/124))<.001)
  assert.deepEqual(song.channels,[0,1,2,9])
  assert.deepEqual(atPosition(song.messages,1).restore.slice(0,3),[[192,0,0],[193,24,0],[194,32,0]])
  const track=[0,144,60,90,0,64,90,96,60,0,0,64,0,0,255,47,0]
  const running=readMidi(Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,track.length,...track]))
  assert.equal(running.format,0)
  assert.equal(running.duration,.5)
  assert.deepEqual(running.notes.map(n=>n.key),[60,64])
  const sustain=[[176,64,127],[144,60,90],[128,60,0],[176,64,0]].map((msg,time)=>({msg,time}))
  assert.deepEqual(atPosition(sustain,2.5).restore,sustain.slice(0,3).map(e=>e.msg))
  assert.deepEqual(atPosition(sustain,3.5).restore,[[176,64,0]])
})
test('MIDI rejects truncated tracks, invalid VLQs and unsupported patterns',()=>{
  const b=readFileSync('../samples/audio/notes.mid')
  for(let i=0;i<b.length;i++)assert.throws(()=>readMidi(b.subarray(0,i)),MidiError)
  for(const [at,data] of [[9,[2]],[22,[255,255,255,255]],[23,[1]],[24,[255]],[12,[0,0]]]){
    const copy=Buffer.from(b)
    copy.set(data,at)
    assert.throws(()=>readMidi(copy),MidiError)
  }
})

import {composite} from './photoshop.js'
import {deflateSync} from 'node:zlib'

test('Photoshop PSD raw and PSB PackBits produce identical pixels',async()=>{
  const psd=await composite(file('../../../../samples/adobe/mountain.psd'))
  const psb=await composite(file('../../../../samples/adobe/mountain.psb'))
  assert.deepEqual(psd,psb)
  assert.equal(psd.width,400)
  assert.equal(psd.height,240)
  assert.deepEqual(Array.from(psd.rgba.slice(0,4)),[204,232,242,255])
})

test('Photoshop ZIP prediction resets each row and rejects bad lengths and dimensions',async()=>{
  const header=Buffer.alloc(40)
  header.write('8BPS')
  for(const [offset,value] of [[4,1],[12,1],[22,16],[24,1],[38,3]])header.writeUInt16BE(value,offset)
  header.writeUInt32BE(2,14)
  header.writeUInt32BE(2,18)
  const zip=deflateSync(Buffer.from([1,255,0,1,4,0,1,0]))
  const decoded=await composite(Buffer.concat([header,zip]))
  assert.deepEqual([0,4,8,12].map(i=>decoded.rgba[i]),[1,2,4,5])
  await assert.rejects(composite(Buffer.concat([header,deflateSync(Buffer.alloc(9))])))
  header.writeUInt16BE(1,38)
  await assert.rejects(composite(Buffer.concat([header,Buffer.from([0,2,0,2,252,0,253,0])])))
  header.writeUInt32BE(100000,18)
  await assert.rejects(composite(header),/1600万/)
  await assert.rejects(composite(header.subarray(0,14)))
})
