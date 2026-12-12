import {unzipSync} from 'fflate'
import {SaxesParser} from 'saxes'
import {ResourceStore} from 'reamkit'
import {bounded,child,children,styles,length,paraStyle,runStyle,cellStyle} from './odt-style.js'

// Read only packaged document parts. No external relationships, scripts, DTDs,
// file paths or network access. Limits also apply to repeated ODF cells.
function unpack(bytes){
  let budget=24*1024*1024, entries=0
  return unzipSync(bytes,{filter:({name,size,originalSize})=>{
    if(++entries>4000)throw Error('ODT entries')
    if(name!=='content.xml'&&name!=='styles.xml'&&!/^Pictures\/[^/\\]+\.(png|jpe?g)$/i.test(name))return false
    const cost=Math.max(originalSize,size)
    if(!Number.isSafeInteger(cost)||cost>8*1024*1024||(budget-=cost)<0)throw Error('ODT size')
    return true
  }})
}

const namespaces=new Map(['office','text','style','table','draw','fo','svg'].map(prefix=>{
  const id={draw:'drawing',fo:'xsl-fo-compatible',svg:'svg-compatible'}[prefix]||prefix
  return ['urn:oasis:names:tc:opendocument:xmlns:'+id+':1.0',prefix]
}))
namespaces.set('http://www.w3.org/1999/xlink','xlink')
const key=n=>(namespaces.get(n.uri)||'?')+':'+n.local
function xml(bytes){
  const parser=new SaxesParser({xmlns:true,position:false})
  const stack=[{children:[]}]
  let nodes=0
  parser.on('doctype',()=>{throw Error('ODT doctype')})
  parser.on('opentag',tag=>{
    if(++nodes>85000 || stack.length>72 || Object.keys(tag.attributes).length>160)throw Error('ODT structure')
    const a=Object.create(null)
    for(const attr of Object.values(tag.attributes))a[key(attr)]=attr.value
    const node={name:key(tag),a,children:[]}
    stack[stack.length-1].children.push(node)
    stack.push(node)
  })
  parser.on('closetag',()=>stack.pop())
  const text=s=>stack[stack.length-1].children.push(s)
  parser.on('text',text)
  parser.on('cdata',text)
  parser.write(new TextDecoder('utf-8',{fatal:true}).decode(bytes)).close()
  return stack[0].children.find(n=>n.name)
}

function read(bytes){
  const files=unpack(bytes)
  if(!files['content.xml'])throw Error('ODT content')
  const root=xml(files['content.xml'])
  const document=child(child(root,'office:body'),'office:text')
  if(!document)throw Error('Not an ODT text document')
  const {get,lists,section,contentWidth,master}=styles(files['styles.xml']?[xml(files['styles.xml']),root]:[root])
  const resources=new ResourceStore(), pictures=new Map()
  let cellsLeft=16000, charsLeft=1000000, blocksLeft=12000, imagesLeft=256

  function image(frame,available){
    let name=child(frame,'draw:image')?.a['xlink:href']
    if(!name)return
    try{name=decodeURIComponent(name).replace(/^\.\//,'')}catch{return}
    if(!/^Pictures\/[^/\\]+\.(png|jpe?g)$/i.test(name))return
    const data=files[name]
    if(!data||data.length<24||--imagesLeft<0)return
    const png=data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71
    if(!png && !(data[0]===255&&data[1]===216))return
    const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
    if(png && view.getUint32(16)*view.getUint32(20)>16000000)return
    const w=length(frame.a['svg:width'],png?view.getUint32(16)*.75:144,available)
    const h=length(frame.a['svg:height'],png?view.getUint32(20)*.75:108)
    if(!(w>0&&h>0))return
    const fit=Math.min(1,available/w,(section.pageSize.height-section.margins.top-section.margins.bottom)*.9/h)
    if(!pictures.has(name))pictures.set(name,resources.put(data))
    return {resource:pictures.get(name),width:w*fit,height:h*fit}
  }

  function paragraph(node,width,prefix='',level=0){
    const s=get(node,'paragraph')
    const base=runStyle(s)
    const properties=paraStyle(s,base,width)
    const runs=[]
    function push(text,properties,other={}){
      if((charsLeft-=text.length+1)<0)throw Error('ODT text limit')
      runs.push({text,properties,...other})
    }
    if(prefix){
      properties.indentLeft+=16*Math.max(1,level)
      properties.indentFirstLine=-14
      push(prefix+' ',base)
    }
    if(node.name==='text:h'){
      properties.outlineLevel=bounded(node.a['text:outline-level'],9)-1
      properties.keepNext=true
    }
    function inline(parent,props){
      for(const item of parent.children){
        if(typeof item==='string'){push(item.replace(/[\t\n\r ]+/g,' '),props);continue}
        switch(item.name){
          case 'text:span':inline(item,runStyle(get(item,'text'),props));break
          case 'text:s':push(' '.repeat(bounded(item.a['text:c'],1024)),props);break
          case 'text:tab':push('\t',props);break
          case 'text:line-break':push('\n',props);break
          case 'text:page-number':push('1',props,{field:'PAGE'});break
          case 'text:page-count':push('1',props,{field:'NUMPAGES'});break
          case 'draw:frame':{
            const pic=image(item,width)
            if(pic)push('',props,{inlineImage:pic})
            else if(child(item,'draw:text-box'))inline(child(item,'draw:text-box'),props)
            break
          }
          case 'text:note':case 'text:tracked-changes':break
          default:if(item.name.startsWith('text:'))inline(item,props)
        }
      }
    }
    inline(node,base)
    if(!runs.length)push('',base)
    return {kind:'paragraph',paragraph:{properties,runs}}
  }

  function table(node,width){
    const format=get(node,'table')
    const limit=Math.min(width,Math.max(1,length(format['style:rel-width']||format['style:width'],width,width)))
    const columns=[], rows=[]
    function collect(group,header=false){
      for(const n of group.children){
        if(n.name==='table:table-column'){
          const s=get(n,'table-column')
          const count=bounded(n.a['table:number-columns-repeated'],64)
          for(let i=0;i<count&&columns.length<64;i++)columns.push(s)
        }else if(n.name==='table:table-row'){
          const count=bounded(n.a['table:number-rows-repeated'],1000)
          if(rows.length+count>1000)throw Error('ODT rows')
          for(let i=0;i<count;i++)rows.push({node:n,header})
        }else if(/^table:table-(header-)?(rows|columns|row-group|column-group)$/.test(n.name))
          collect(n,header||n.name==='table:table-header-rows')
      }
    }
    collect(node)
    if(!rows.length)return
    if(!columns.length){
      let count=0
      for(const c of rows[0].node.children)if(c.name?.endsWith('table-cell'))count+=bounded(c.a['table:number-columns-repeated'],64)
      for(let i=0;i<Math.min(count,64);i++)columns.push({})
    }
    if(!columns.length)return
    const fixed=columns.map(c=>Math.max(0,length(c['style:column-width'])))
    const weights=columns.map((c,i)=>fixed[i]?0:bounded(parseFloat(c['style:rel-column-width']),1000000))
    const total=xs=>xs.reduce((a,b)=>a+b,0)
    const room=Math.max(0,limit-total(fixed)), shares=total(weights)||1
    const grid=fixed.map((v,i)=>v||Math.max(1,room*weights[i]/shares))
    const scale=Math.min(1,limit/total(grid))
    for(let i=0;i<grid.length;i++)grid[i]*=scale
    const merges=new Map()
    const formatted=rows.map(({node:row,header},index)=>{
      const style=get(row,'table-row')
      const h=length(style['style:row-height']||style['style:min-row-height'])
      const properties={isHeader:header}
      if(h>0){properties.height=h;properties.heightRule=style['style:row-height']?'exact':'atLeast'}
      const cells=[]
      let col=0, covered=0
      for(const c of row.children){
        if(c.name!=='table:table-cell'&&c.name!=='table:covered-table-cell')continue
        const repeat=bounded(c.a['table:number-columns-repeated'],64)
        for(let i=0;i<repeat;i++){
          const hidden=c.name==='table:covered-table-cell'
          if(hidden&&covered){covered--;continue}
          if(col>=grid.length)break
          if(--cellsLeft<0)throw Error('ODT cells')
          const merge=hidden&&merges.get(col)?.end>=index?merges.get(col):null
          const span=merge?merge.span:bounded(c.a['table:number-columns-spanned'],grid.length-col)
          covered=span-1
          const w=total(grid.slice(col,col+span))
          const p={...cellStyle(get(c,'table-cell')),width:w,widthType:'dxa',colSpan:span}
          const down=bounded(c.a['table:number-rows-spanned'],rows.length-index)
          if(down>1){
            merges.set(col,{end:index+down-1,span,borders:p.borders,shading:p.shading})
            p.merge='start'
          }else if(merge){
            // Covered cells carry no style in many writers. Keep the outside
            // edges from the top cell, but suppress the internal row boundary.
            p.merge=index===merge.end?'end':'middle'
            p.borders={...merge.borders,...p.borders}
            delete p.borders.top
            if(!p.shading)p.shading=merge.shading
          }
          const content=hidden?[]:blocks(c,Math.max(1,w-(p.margins.left||0)-(p.margins.right||0)))
          if(!content.length)content.push(paragraph({a:{},children:[]},w))
          cells.push({properties:p,content})
          col+=span
        }
      }
      return {properties,cells}
    }).filter(row=>row.cells.length)
    if(!formatted.length)return
    const align=format['table:align']
    return {kind:'table',table:{grid,rows:formatted,properties:{layout:'fixed',widthPt:total(grid),
      alignment:['center','right'].includes(align)?align:'left'}}}
  }

  function blocks(parent,width,level=0,prefix='',listStyle){
    const out=[]
    let breakBefore=false
    for(const n of parent.children){
      if(!n.name)continue
      if(--blocksLeft<0)throw Error('ODT blocks')
      if(n.name==='text:p'||n.name==='text:h'){
        const p=paragraph(n,width,prefix,level)
        prefix=''
        if(breakBefore)p.paragraph.properties.pageBreakBefore=true
        breakBefore=get(n,'paragraph')['fo:break-after']==='page'
        out.push(p)
      }else if(n.name==='table:table'){
        const t=table(n,width)
        if(t)out.push(t)
      }else if(n.name==='text:list'){
        const list=lists.get(n.a['text:style-name'])||listStyle
        const rule=list?.children.find(item=>+item.a?.['text:level']===level+1)
        let counter=bounded(rule?.a['text:start-value'],100000)
        for(const item of children(n,'text:list-item')){
          if(item.a['text:start-value'])counter=bounded(item.a['text:start-value'],100000)
          const mark=rule?.name==='text:list-level-style-number'
            ? (rule.a['style:num-prefix']||'')+counter+++(rule.a['style:num-suffix']??'.') : '•'
          out.push(...blocks(item,width,level+1,mark,list))
        }
      }else if(['text:section','text:index-body','text:table-of-content'].includes(n.name)){
        out.push(...blocks(n,width,level))
      }
    }
    return out
  }
  const body=blocks(document,contentWidth)
  if(!body.length)throw Error('No readable ODT body')
  const headersFooters=new Map()
  for(const band of ['header','footer']){
    const part=child(master,'style:'+band)
    if(!part)continue
    const contents=blocks(part,contentWidth)
    if(!contents.length)continue
    headersFooters.set(band,contents)
    section[band+'s'].push({type:'default',relationshipId:band})
    section.margins[band]=section.margins[band==='header'?'top':'bottom']
    section.margins[band==='header'?'top':'bottom']+=18
  }
  return {doc:{kind:'flow',body,section,sections:[],headersFooters,resources,
    styles:{styles:new Map(),defaultRunProperties:{},defaultParagraphProperties:{}}},losses:[]}
}
export const odtReader={id:'odt',sniff:bytes=>bytes[0]===80&&bytes[1]===75,read}
