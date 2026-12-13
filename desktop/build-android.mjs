import {build} from 'esbuild'
import {copyFile,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dir='../app/src/main/assets/media/'
const packages='node_modules/'
for(const type of ['wasm','js']){
  await copyFile(packages+'@ffmpeg/core-st/dist/ffmpeg-core.'+type,dir+'ffmpeg-core.'+type)
}
// The upstream decoder uses ??= which is unavailable before Chromium 85.
const avif=packages+'@jsquash/avif/codec/dec/avif_dec'
await copyFile(avif+'.wasm',dir+'avif_dec.wasm')
await build({entryPoints:[avif+'.js'],outfile:dir+'avif_dec.js',
  target:'chrome80',format:'esm',legalComments:'inline'})
await build({entryPoints:['android-media.js'],outfile:dir+'media.js',bundle:true,
  external:['./avif_dec.js'],target:'chrome80',format:'esm'})
const read=f=>readFile(f,'utf8')
await writeFile(dir+'licenses.txt',await read('android-media-notices.txt')+'\n'+
  (await read('media-notices.txt')).slice((await read('media-notices.txt')).indexOf('                    GNU GENERAL PUBLIC LICENSE'))+
  '\n'+await read(packages+'@jsquash/avif/LICENSE'))
