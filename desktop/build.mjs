import {build} from 'esbuild'
import {readFile,writeFile,cp,mkdir,readdir,rm} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const main='../app/src/main/', assets=main+'assets/'
const source=await readFile(main+'java/io/github/rirannda/milfile/Format.java','utf8')
const guides=Object.fromEntries((await readFile(assets+'guide.tsv','utf8')).trim().split(/\r?\n/).map(line=>line.split('\t')))
const formats={}
for (const m of source.matchAll(/^    ([A-Z]+)\("([^"]+)", 0x\w+, (.*?)\)[,;]/gms)) {
  const list=Array.from(m[3].matchAll(/"([^"]*)"/g),p=>p[1]).join('').split(' ').filter(Boolean)
  const guide=guides[m[1]]
  if(list.length&&!guide)throw Error('Missing guide for '+m[1])
  formats[m[1]]={label:m[2],list,guide}
}
if (Object.values(formats).flatMap(x=>x.list).length!==226) throw Error('Check Format.java coverage')
await rm('dist',{recursive:true,force:true})
const copy=(a,b)=>cp(a,'dist/'+b,{recursive:true})
const save=(file,s)=>writeFile('dist/'+file,s)
await copy('ui','')
await copy(assets+'preview','preview')
await copy(assets+'ThirdParty.txt','android-licenses.txt')
await save('.nojekyll','')
await save('formats.json',JSON.stringify(formats))
for (const f of ['cabin.dxf','cabin.glb','house.typ','house.docx','journal.md','lake.svg','budget.csv']) await copy(assets+f,'demo/'+f)
await copy('../samples/documents/house.pdf','demo/house.pdf')
await copy('../samples/sources/milfile.py','demo/milfile.py')
const pdf='node_modules/pdfjs-dist/'
for(const part of ['pdf.min.mjs','pdf.worker.min.mjs']) await copy(pdf+'legacy/build/'+part,part)
for (const dir of ['standard_fonts','cmaps','wasm']) await copy(pdf+dir,dir)
for (const part of ['libarchive.js','worker-bundle.js','libarchive.wasm']) await copy('node_modules/libarchive.js/dist/'+part,part)
for (const part of ['sql-wasm.js','sql-wasm.wasm']) await copy('node_modules/sql.js/dist/'+part,part)
let notices=await readFile(assets+'ThirdParty.txt','utf8')
for (const pkg of ['dompurify','marked','pdfjs-dist','sql.js','libarchive.js','comlink','highlight.js']) {
  const path='node_modules/'+pkg+'/'
  notices+='\n\n'+pkg+' '+JSON.parse(await readFile(path+'package.json')).version+'\n'+await readFile(path+'LICENSE','utf8')
}
// Lazy-load standalone decoders only in the local media worker.
await copy('node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs','heif.mjs')
for(const ext of ['js','wasm'])await copy('node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.'+ext,'ffmpeg-core.'+ext)
for(const ext of ['js','wasm'])await copy('node_modules/@jsquash/avif/codec/dec/avif_dec.'+ext,'avif_dec.'+ext)
for(const path of ['@jsquash/avif/LICENSE','mediabunny/LICENSE','libheif-js/libheif-wasm/LICENSE']){
  notices+='\n\n'+path+'\n'+await readFile('node_modules/'+path,'utf8')
}
notices+='\n\n'+await readFile('media-notices.txt','utf8')
await save('licenses.txt',notices)
await build({entryPoints:['media-worker.js'],external:['./avif_dec.js','./heif.mjs','./ffmpeg-core.js'],
  bundle:true,minify:true,outdir:'dist',format:'esm',target:'safari16.4',legalComments:'eof'})
await build({entryPoints:['app.js','highlight.js'],external:['./pdf.min.mjs','./libarchive.js'],bundle:true,minify:true,outdir:'dist',format:'esm',target:'safari16.4',legalComments:'eof'})
// Reuse the CAD canvas in a same-origin frame. Android reads /data from its WebView.
const cad=await readFile('../preview/viewer.js','utf8')
const input="const response = await fetch(path)"
if(!cad.includes(input))throw Error('Check CAD file transport')
const merged=cad.replace(input,"if (path === 'data') return receiveInput(); "+input)+'\n'+await readFile('frame.js','utf8')
await build({stdin:{contents:merged,resolveDir:fileURLToPath(new URL('../preview/',import.meta.url))},outfile:'dist/preview/viewer.js',bundle:true,minify:true,target:'safari16.4'})
const cadHtml=await readFile('dist/preview/index.html','utf8')
await save('preview/index.html',cadHtml.replace('<head>',"<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'self';connect-src 'self';style-src 'self';worker-src blob:;img-src blob:;base-uri 'none'\">"))
for (const unused of ['print.html','print.js']) await rm('dist/preview/'+unused)
const hash=createHash('sha256')
const files=(await readdir('dist',{recursive:true,withFileTypes:true})).filter(f=>f.isFile())
 .map(f=>((f.parentPath==='dist'?'':f.parentPath.slice(5)+'/')+f.name).replaceAll('\\','/')).filter(p=>p!=='.nojekyll').sort()
for (const file of files) hash.update(file).update(await readFile('dist/'+file))
const template=await readFile('sw.js','utf8')
await save('sw.js',template.replace('/*FILES*/',JSON.stringify(files)).replace('/*VERSION*/',hash.digest('hex').slice(0,16)))
console.log(files.length+' packaged files')
