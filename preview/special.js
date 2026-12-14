import {root,check,fail,decode} from './panel.js'
import {adobe} from './adobe.js'
import {midi} from './midi.js'
import {map} from './track.js'
import {score} from './score.js'
import {board} from './board.js'
import {outline,family} from './tree.js'
import {calendar,contacts,finance} from './personal.js'
import {array,trace} from './data.js'

async function input(){
  if(window===parent){
    check(location.hostname==='milfile.invalid')
    const r=await fetch('data')
    check(r.ok)
    return r.arrayBuffer()
  }
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),30000)
    function receive(e){
      if(e.source!==parent || e.origin!==location.origin || !(e.data instanceof ArrayBuffer))return
      clearTimeout(timer)
      window.removeEventListener('message',receive)
      resolve(e.data)
    }
    window.addEventListener('message',receive)
    parent.postMessage('cad-input',location.origin)
  })
}
const viewers=[
  ['psd psb ai idml',adobe],
  ['mid midi',midi],
  ['gpx kml kmz geojson shp tcx igc nmea plt',map],
  ['abc musicxml mxl',score],['kif kifu ki2 ki2u csa jkf sfen pgn fen sgf',board],
  ['xmind mm opml xbel',outline],['ged gedcom',family],['ics vcs',calendar],
  ['vcf vcard',contacts],['ofx qfx qif',finance],['npy npz fits fts',array],['har vcd',trace]
]
async function preview(){
  const ext=location.hash.slice(1).toLowerCase()
  document.querySelector('#format').textContent=ext.toUpperCase()
  const b=new Uint8Array(await input())
  check(b.length&&b.length<=32*1024*1024)
  const viewer=viewers.find(([exts])=>exts.split(' ').includes(ext))[1]
  await viewer(ext,b,()=>decode(b))
  check(root.children.length)
  document.body.dataset.state='ready'
}
preview().catch(fail)
