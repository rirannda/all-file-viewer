import {unzipSync} from 'fflate'
export const root=document.querySelector('#content')
export function el(tag,cls='',text=''){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  n.textContent=text
  return n
}
export function add(parent,tag,cls,text){
  const n=el(tag,cls,text)
  parent.append(n)
  return n
}
export function title(s){document.querySelector('h1').textContent=s}
export function note(s){return add(root,'p','muted',s)}
export function bar(parent=root){return add(parent,'div','bar')}
export function button(row,s,fn){
  const b=add(row,'button','',s)
  b.onclick=fn
  return b
}
export function selector(row,items,fn,label='表示対象'){
  const s=add(row,'select')
  s.setAttribute('aria-label',label)
  items.forEach((text,i)=>add(s,'option','',text).value=i)
  s.onchange=()=>{try{fn(s.selectedIndex)}catch(e){fail(e)}}
  return s
}
export function stats(items,parent=root){
  const box=add(parent,'div','stats')
  for(const [k,v] of Object.entries(items)){
    const d=add(box,'div')
    add(d,'small','',k)
    add(d,'strong','',v)
  }
}
export function svg(parent,tag,attrs={},text=''){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
  n.textContent=text
  parent.append(n)
  return n
}
export function table(parent,columns){
  const t=add(add(parent,'div','scroll panel'),'table')
  const tr=add(add(t,'thead'),'tr')
  for(const k of columns)add(tr,'th','',k)
  return add(t,'tbody')
}
export function row(t,cells){
  const tr=add(t,'tr')
  return cells.map(s=>add(tr,'td','',s))
}
export function check(x,message='読み取れるデータがありません。'){
  if(!x)throw new PreviewError(message)
}
class PreviewError extends Error {}
export function fail(e){
  title('プレビューできません')
  root.textContent=''
  add(root,'p','error',e instanceof PreviewError?e.message:'形式が異なるか、このデータには対応していません。')
  note('表示方法からテキストや16進数でも確認できます。')
  document.body.dataset.state='error'
}
export function decode(b){
  if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(b)
  if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(b)
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}
  catch{return new TextDecoder('shift_jis').decode(b)}
}
export function xml(s){
  check(s.length<=12*1024*1024 && !/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(s),'XML が大きすぎるか、未対応の実体宣言を含みます。')
  const doc=new DOMParser().parseFromString(s.replace(/<!DOCTYPE[^>]*>/i,''),'application/xml')
  check(doc.documentElement && !doc.getElementsByTagName('parsererror').length,'XML を読み取れませんでした。')
  return doc
}
export const all=(n,local)=>Array.from(n.getElementsByTagNameNS('*',local))
export const child=(n,name)=>Array.from(n.children).find(v=>v.localName===name)
export const value=(n,name)=>n.getElementsByTagNameNS('*',name)[0]?.textContent.trim()||''
export function unpack(bytes,pattern){
  let size=0,count=0
  const files=unzipSync(bytes,{filter:f=>{
    check(++count<=4096,'アーカイブ内のファイル数が多すぎます。')
    if(!pattern.test(f.name)||/(^|\/)\.\.(\/|$)|^__MACOSX\//.test(f.name))return false
    size+=f.originalSize
    check(size<=24*1024*1024,'展開後の対象データが24 MiBを超えます。')
    return true
  }})
  check(Object.keys(files).length,'アーカイブ内に対象ファイルが見つかりません。')
  return files
}
export const fmt=n=>n.toLocaleString('ja-JP',{maximumFractionDigits:3})
