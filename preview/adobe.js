import {root,check,title,note,add,bar,button,unpack,xml,all,decode} from './panel.js'
import {composite} from './photoshop.js'

function stories(bytes){
  const files=unpack(bytes,/^(designmap\.xml|Stories\/[^/]+\.xml)$/)
  check(files['designmap.xml'],'IDML のデザインマップがありません。')
  const links=all(xml(decode(files['designmap.xml'])),'Story').map(n=>n.getAttribute('src'))
  const texts=[]
  for(const path of new Set(links)){
    if(!/^Stories\/[^/]+\.xml$/.test(path)||!files[path])continue
    const doc=xml(decode(files[path]))
    const text=Array.from(doc.getElementsByTagName('*'),node=>{
      if(node.localName==='Content')return node.textContent
      if(node.localName==='Br')return '\n'
      return ''
    }).join('')
    if(text.trim())texts.push(text)
  }
  check(texts.length,'読み取れるストーリー本文がありません。')
  title('InDesign · ストーリー')
  note(texts.length+' 件 · デザインマップの順に本文を表示します。ページ配置や図版は含みません。')
  texts.forEach((text,i)=>{
    const story=add(root,'section','panel story')
    add(story,'strong','', 'ストーリー '+(i+1))
    const paragraph=add(story,'p','',text)
    paragraph.style.whiteSpace='pre-wrap'
    paragraph.style.overflowWrap='anywhere'
  })
}

export async function adobe(ext,bytes){
  check(ext!=='ai','Illustrator で「PDF 互換ファイルを作成」を有効にして保存してください。')
  if(ext==='idml')return stories(bytes)
  const image=await composite(bytes).catch(e=>check(false,e.message))
  const {width,height,depth,mode,rgba}=image
  title('Photoshop · 合成画像')
  note(width+' × '+height+' px · '+mode+' · '+depth+' bit'+(mode==='CMYK'?' · 色は近似表示です。':''))
  const controls=bar(),container=add(root,'div','scroll panel')
  const canvas=add(container,'canvas')
  canvas.width=width
  canvas.height=height
  canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0)
  canvas.style.height='auto'
  const fit=()=>{canvas.style.maxWidth='100%'}
  fit()
  button(controls,'幅に合わせる',fit)
  button(controls,'原寸',()=>{canvas.style.maxWidth='none'})
}
