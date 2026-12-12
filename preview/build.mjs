import {wordLayout} from './word-layout.mjs'
import {legacyOffice,legacyPdf} from './legacy-office.mjs'
import {build} from 'esbuild'
import {copyFile} from 'node:fs/promises'
const outdir = '../app/src/main/assets/preview'
const options = {
  bundle:true, minify:true, outdir, target:'chrome60', format:'iife', legalComments:'none',
  banner:{js:'/* Generated from preview/ with npm run build. See ThirdParty.txt. */'}
}
await build({...options, entryPoints:['special.js'],define:{globalThis:'self'}})
await copyFile('node_modules/opensheetmusicdisplay/build/opensheetmusicdisplay.min.js',outdir+'/score.js')
await build({...options, entryPoints:['reader.js','viewer.js','print.js']})
await build({...options, entryPoints:['office.js'],plugins:[legacyOffice,legacyPdf,wordLayout], define:{globalThis:'self'}})
await build({...options, entryPoints:['typst.js'], inject:['./compiler-host.js'], define:{'import.meta.url':'""'}})
await copyFile('node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm',outdir+'/compiler.wasm')
