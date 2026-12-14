import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {detect,csv,decode,extension,hex} from './helpers.js'
const formats=JSON.parse(readFileSync('dist/formats.json','utf8'))
const files=readdirSync('../samples',{recursive:true}).filter(s=>s.includes('/')||s.includes('\\'))
  .filter(s=>!s.startsWith('licenses')&&statSync('../samples/'+s).isFile())
test('Android and web catalogs cover the same 226 samples',()=>{
  assert.equal(files.length,226)
  const all=Object.values(formats).flatMap(x=>x.list)
  assert.deepEqual(files.map(extension).sort(),all.sort())
  for (const name of files){
    const sample=readFileSync('../samples/'+name)
    const want=extension(name)==='ai'?'PDF':Object.keys(formats).find(k=>formats[k].list.includes(extension(name)))
    assert.equal(detect(formats,{name,type:''},sample.subarray(0,512)),want,name)
  }
})
test('format detection distinguishes TypeScript from MPEG-TS even with swapped MIME types',()=>{
  const ts=readFileSync('../samples/video/sun.ts')
  assert.equal(detect(formats,{name:'foo.ts',type:'text/typescript'},ts.subarray(0,512)),'VIDEO')
  assert.equal(detect(formats,{name:'foo.TS',type:'video/mp2t'},Buffer.from('export const x = 3')),'TEXT')
  assert.equal(detect(formats,{name:'foo',type:''},Buffer.from('%PDF-1.7')),'PDF')
  assert.equal(detect(formats,{name:'foo',type:''},Buffer.from([0,255,34])),'HEX')
})
test('CSV supports quoted newlines, escaped quotes and empty final columns',()=>{
  assert.deepEqual(csv('a,b,c\r\n"one,\ntwo","quote""here",',','),[['a','b','c'],['one,\ntwo','quote"here','']])
  assert.equal(csv('a,b\n'.repeat(2000),',').length,1000)
})
test('Japanese encoding and hex offsets',()=>{
  assert.equal(decode(Buffer.from([0x82,0xa0])),'あ')
  assert.equal(decode(Buffer.from('\ufeff森','utf16le')),'森')
  assert.match(hex(Buffer.from([0,65,255]),256),/^00000100   00 41 ff +\.A\.$/)
})
test('the bundled worker colours source without interpreting input as HTML',async()=>{
  let result
  globalThis.self={postMessage:s=>result=s}
  await import('./dist/highlight.js')
  for (const [ext,source] of Object.entries({
    typ:'#let size = 8',py:'def test():\r\n  return 1',ts:'const a: string = "森";',js:'let x = 1',
    json:'{"a":123}',sql:'SELECT * FROM example',kt:'val a = 2',rs:'pub fn run() {}',html:'<script>alert(1)</script>'
  })){
    self.onmessage({data:{source,ext}})
    assert.match(result,/class="hljs-/,ext)
    assert.doesNotMatch(result,/<script>/)
  }
  self.onmessage({data:{source:'abc',ext:'unknown'}})
  assert.equal(result,'')
  delete globalThis.self
})
test('offline list contains every resource with a relative path',()=>{
  const sw=readFileSync('dist/sw.js','utf8')
  const list=JSON.parse(sw.match(/const assets=(.*)\.map\(/)[1])
  assert.ok(list.includes('preview/compiler.wasm')&&list.includes('highlight.js'))
  assert.deepEqual(list,readdirSync('dist',{recursive:true}).filter(f=>statSync('dist/'+f).isFile()&&
    f!=='sw.js'&&f!=='.nojekyll').map(f=>f.replaceAll('\\','/')).sort())
})

test('offline frames reuse the packaged HTML for every file extension',async()=>{
  const {runInNewContext}=await import('node:vm')
  const scope='https://example.org/all-file-viewer/'
  const events={}
  const self={registration:{scope},addEventListener:(name,fn)=>{events[name]=fn}}
  const caches={open:async()=>({match:async url=>url})}
  runInNewContext(readFileSync('dist/sw.js','utf8'),{self,caches,URL})
  for(const [file,ext] of [['special','kmz'],['special','mxl'],['index','dxf']]){
    const url=scope+'preview/'+file+'.html'
    let result
    events.fetch({request:{method:'GET',url:url+'#'+ext},respondWith:r=>{result=r}})
    assert.equal(await result,url)
  }
})

import {wbmp,dng} from './bitmap.js'
import {ringtone} from './ringtone.js'
test('WBMP reads multibyte dimensions and resets the bit position at each row',()=>{
  const pic=wbmp(readFileSync('../samples/images/house.wbmp'))
  assert.deepEqual([pic.width,pic.height],[400,240])
  const small=wbmp(Uint8Array.of(0,0,3,2,0b10100000,0b01011111))
  assert.deepEqual([...small.data.filter((_,i)=>i%4===0)],[255,0,255,0,255,0])
  for(const invalid of [[0,0,1,1],[1,0,1,1,0],[0,0,128,128],[0,0,0,0,0]]){
    assert.throws(()=>wbmp(new Uint8Array(invalid)))
  }
})
test('DNG linear strips and local ringtone audio',()=>{
  const pic=dng(readFileSync('../samples/images/house.dng'))
  assert.deepEqual([pic.width,pic.height],[400,240])
  assert.throws(()=>dng(readFileSync('../samples/images/house.dng').subarray(0,350)))
  for(const ext of ['imy','rtttl']){
    const wav=ringtone(ext,readFileSync('../samples/audio/notes.'+ext,'utf8'))
    assert.equal(wav.type,'audio/wav')
    assert.equal(wav.size,88244)
  }
  assert.throws(()=>ringtone('rtttl','abc:d=4,o=5,b=0:c'))
  assert.throws(()=>ringtone('imy','MELODY:*5c2??'))
})

import {iconPNG} from './bitmap.js'
test('ICO extracts the largest embedded PNG and ignores out-of-range entries',async()=>{
  const ico=Uint8Array.from(readFileSync('../samples/images/house.ico'))
  const png=iconPNG(ico)
  assert.equal(png.type,'image/png')
  const data=new DataView(await png.arrayBuffer())
  assert.deepEqual([data.getUint32(16),data.getUint32(20)],[128,77])
  assert.equal(iconPNG(ico.subarray(0,100)),null)
  ico.fill(255,18,22)
  ico[4]=1
  assert.equal(iconPNG(ico),null)
})

import {searchFormats} from './helpers.js'
test('format help recognizes a filename, extension, topic or application',()=>{
  for(const [query,ext] of [['見積書.XLSX','xlsx'],['.heic','heic'],['ai','ai'],[' images.01.TS ','ts']]){
    const found=searchFormats(formats,query)
    assert.equal(found.length,1)
    assert.deepEqual(found[0].list,[ext])
    assert.ok(found[0].guide)
  }
  for(const [query,ext] of [['図面','dwg'],['Illustrator','ai'],['Photoshop','psd'],['Excel','xlsx']])
    assert.ok(searchFormats(formats,query).some(f=>f.list.includes(ext)))
  assert.equal(searchFormats(formats,'never.exists123').length,0)
})
