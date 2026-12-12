import renderAbc from 'abcjs/src/api/abc_tunebook_svg.js'
import {root,title,bar,button,check,fail,add,note,unpack,decode,xml,all} from './panel.js'

export async function score(ext,b,read){
  title('楽譜')
  const tools=bar(),panel=add(root,'div','panel scroll'),sheet=add(panel,'div','score')
  let render,zoom=1
  if(ext==='abc'){
    const s=read()
    check(s.length<160000 && /^K:/m.test(s),'調号の指定がある16万文字未満のABC譜に対応しています。')
    render=()=>{
      sheet.textContent=''
      const tunes=renderAbc(sheet,s,{staffwidth:Math.max(480,sheet.clientWidth-65),responsive:'resize',add_classes:true})
      check(tunes.length&&sheet.querySelector('svg'))
    }
    if((s.match(/^X:/gm)||[]).length>1)note('先頭の曲を表示しています。')
  }else{
    let source
    if(ext==='mxl'){
      const files=unpack(b,/\.(?:musicxml|xml)$/i)
      const manifest=files['META-INF/container.xml']
      const path=manifest&&all(xml(decode(manifest)),'rootfile')[0]?.getAttribute('full-path')
      const file=files[path]||files[Object.keys(files).find(k=>!k.startsWith('META-INF/'))]
      check(file,'圧縮ファイル内に楽譜がありません。')
      source=decode(file)
    }else source=read()
    const doc=xml(source)
    check(doc.documentElement.localName==='score-partwise','パート別に記録された MusicXML に対応しています。')
    check(all(doc,'note').length<=12000,'楽譜は12,000音符まで表示できます。')
    for(const k of ['credit-image','image','link'])for(const e of all(doc,k))e.remove()
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.onload=resolve
      script.onerror=reject
      script.src='score.js'
      document.head.append(script)
    })
    const osmd=new window.opensheetmusicdisplay.OpenSheetMusicDisplay(sheet,{
      backend:'svg',autoResize:false,drawTitle:true,drawComposer:true,drawPartNames:true,disableCursor:true
    })
    await osmd.load(doc)
    render=()=>{osmd.Zoom=zoom;osmd.render();check(sheet.querySelector('svg'))}
  }
  function update(){
    try{
      label.textContent=Math.round(zoom*100)+'%'
      sheet.style.minWidth=Math.round(Math.max(320,Math.min(680,panel.clientWidth-2))*zoom)+'px'
      sheet.style.width=Math.round(zoom*100)+'%'
      render()
    }catch(e){fail(e)}
  }
  button(tools,'−',()=>{zoom=Math.max(.6,zoom-.2);update()})
  const label=add(tools,'strong')
  button(tools,'＋',()=>{zoom=Math.min(2.4,zoom+.2);update()})
  button(tools,'等倍',()=>{zoom=1;update()})
  update()
  check(sheet.isConnected,'楽譜を描画できませんでした。')
}
