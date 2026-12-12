import {odtReader} from './odt.js'
import {Ream} from 'reamkit'

// Compatibility with older Android System WebView builds.
if (!Array.prototype.flat) Array.prototype.flat = function(depth=1) {
  return depth < 1 ? this.slice() : this.reduce((result,v) =>
    result.concat(Array.isArray(v) ? v.flat(depth-1) : [v]), [])
}
if (!Array.prototype.flatMap) Array.prototype.flatMap = function(fn,ctx) {
  return this.map(fn,ctx).flat()
}
if (!Object.fromEntries) Object.fromEntries = pairs => {
  const o = Object.create(null)
  for (const [k,v] of pairs) o[k] = v
  return o
}
if (!Object.hasOwn) Object.hasOwn = (o,k) => Object.prototype.hasOwnProperty.call(o,k)
if (!String.prototype.replaceAll) String.prototype.replaceAll = function(s,t) {
  return s instanceof RegExp ? this.replace(s,t) : this.split(s).join(t)
}
if (!String.prototype.matchAll) String.prototype.matchAll = function*(pattern) {
  const re = new RegExp(pattern, pattern.flags || 'g')
  let result
  while ((result = re.exec(this))) {
    yield result
    if (!re.global) break
    if (!result[0]) re.lastIndex++
  }
}
if (!String.prototype.trimStart) String.prototype.trimStart = String.prototype.trimLeft
if (!String.prototype.trimEnd) String.prototype.trimEnd = String.prototype.trimRight
for (const proto of [Array.prototype,String.prototype,Uint8Array.prototype]) {
  if (!proto.at) proto.at = function(i) { return this[i<0 ? this.length+i : i] }
}

self.onmessage = async ({data:{input, fonts, ext}}) => {
  try {
    const regular = new Uint8Array(fonts[0]), bold = new Uint8Array(fonts[1])
    const doc = Ream.parse(new Uint8Array(input),ext==='odt'?{readers:[odtReader]}:{})
    const pdf = await doc.convert('pdf',{fonts:{regular,bold,italic:regular,boldItalic:bold}})
    self.postMessage({pdf},[pdf.buffer])
  } catch (err) {
    const message = /encrypt|password/i.test(String(err)) ? '暗号化された文書には対応していません。' :
      'Office 文書の変換に失敗しました。ファイルの破損や形式、WebView の更新をご確認ください。'
    self.postMessage({error:message})
  }
}
