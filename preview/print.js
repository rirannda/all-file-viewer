const typ = location.hash === '#typ'
const label = document.getElementById('message')
label.textContent = typ ? 'Typst をコンパイル中…' : 'Office 文書を変換中…'
const names = ['BIZUDPGothic-Regular.ttf','BIZUDPGothic-Bold.ttf']
if (typ) {
  names.unshift('LibertinusSerif-Regular.otf','LibertinusSerif-Bold.otf',
    'LibertinusSerif-Italic.otf','LibertinusSerif-BoldItalic.otf','NewCMMath-Regular.otf','DejaVuSansMono.ttf')
}
async function bytes(path) {
  const r = await fetch(path)
  if (!r.ok) throw Error()
  return r.arrayBuffer()
}

let problem, pdf, offset = 0
// Android pulls data from this fixed function. There is no native JS interface.
window.nextBlock = () => {
  if (problem) return 'error:' + problem
  if (!pdf) return null
  if (offset >= pdf.length) return 'done'
  const limit = Math.min(offset+96*1024, pdf.length)
  let result = ''
  while (offset < limit) {
    const end = Math.min(offset+8192,limit)
    result += String.fromCharCode.apply(null,pdf.subarray(offset,end))
    offset = end
  }
  return btoa(result)
}

async function start() {
  const [source,input,fonts,wasm] = await Promise.all([
    bytes(typ ? 'typst.js' : 'office.js'), bytes('data'),
    Promise.all(names.map(name => bytes('fonts/'+name))), typ ? bytes('compiler.wasm') : null
  ])
  const url = URL.createObjectURL(new Blob([source], {type:'application/javascript'}))
  let worker, timer
  try {
    worker = new Worker(url)
    const result = await new Promise((resolve,reject) => {
      timer = setTimeout(() => resolve({error:'変換がタイムアウトしました。より小さいファイルでお試しください。'}),180000)
      worker.onmessage = ({data}) => resolve(data)
      worker.onerror = () => reject(Error())
      const transfers = [input,...fonts]
      if (wasm) transfers.push(wasm)
      worker.postMessage({input,fonts,wasm,ext:location.hash.slice(1)},transfers)
    })
    if (result.error) problem = result.error
    else if (!result.pdf || !result.pdf.length || result.pdf.length > 32*1024*1024) problem = 'PDF の生成に失敗したか、出力が32 MiBを超えました。'
    else {
      pdf = result.pdf
      label.textContent = 'ページを準備中…'
    }
  } finally {
    clearTimeout(timer)
    if (worker) worker.terminate()
    URL.revokeObjectURL(url)
  }
}
start().catch(() => { problem = 'プレビューの起動に失敗しました。Android System WebView を更新してください。' })
