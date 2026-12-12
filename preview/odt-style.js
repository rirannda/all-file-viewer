// Map the ODF automatic/named style cascade to reamkit's resolved point units.
export function length(value, fallback=0, base=0) {
  const m=/^(-?(?:\d+\.?\d*|\.\d+))(in|mm|cm|pt|pc|px|%)$/i.exec(value || '')
  if(!m)return fallback
  const n=Number(m[1])*({in:72,mm:72/25.4,cm:72/2.54,pt:1,pc:12,px:.75,'%':base/100})[m[2].toLowerCase()]
  return Number.isFinite(n)?Math.min(2400,Math.max(-2400,n)):fallback
}
export const color=value=>/^#[0-9a-f]{6}$/i.test(value)?value.slice(1).toUpperCase():undefined
export const child=(node,name)=>node?.children.find(c=>c.name===name)
export const children=(node,name)=>node?.children.filter(c=>c.name===name) || []
export const bounded=(s,max)=>Math.min(max,Math.max(1,Math.trunc(+s)||1))
export function styles(roots) {
  const named=new Map(), cache=new Map(), lists=new Map(), pages=new Map()
  let master
  for(const root of roots) for(const group of root.children){
    if(!['office:styles','office:automatic-styles','office:master-styles'].includes(group.name))continue
    for(const node of group.children){
      if(!node.name)continue
      const a=node.a, name=a['style:name']||''
      if(node.name==='style:master-page' && !master)master=node
      if(node.name==='style:page-layout')pages.set(name,child(node,'style:page-layout-properties')?.a)
      if(node.name==='text:list-style')lists.set(name,node)
      if(node.name==='style:style'||node.name==='style:default-style')named.set(a['style:family']+':'+name,node)
    }
  }
  function resolve(family,name='',depth=0){
    const key=family+':'+name
    if(cache.has(key))return cache.get(key)
    if(depth>24)throw Error('Invalid ODT style chain')
    const node=named.get(key)
    const base=name?resolve(family,node?.a['style:parent-style-name']||'',depth+1):{}
    if(!node)return base
    const out=Object.assign(Object.create(null),base)
    for(const props of node.children){
      if(!props.name?.endsWith('-properties'))continue
      for(const [k,v] of Object.entries(props.a)){
        // Percentages on a named style are relative to its parent.
        out[k]=k==='fo:font-size' && v.endsWith('%') && base[k]
          ? length(v,11,length(base[k],11))+'pt' : v
      }
    }
    cache.set(key,out)
    return out
  }
  function get(node,family){
    const a=node.a
    return resolve(family,a['text:style-name']||a['table:style-name']||'')
  }
  const page=pages.get(master?.a['style:page-layout-name'])||pages.values().next().value||{}
  const width=Math.max(72,length(page['fo:page-width'],595.28))
  const height=Math.max(72,length(page['fo:page-height'],841.89))
  const margins={}
  for(const side of ['top','right','bottom','left']){
    const limit=['left','right'].includes(side)?width:height
    const n=length(page['fo:margin-'+side]||page['fo:margin'],56.7,limit)
    margins[side]=Math.max(0,Math.min(n,limit*.42))
  }
  margins.header=margins.top/2
  margins.footer=margins.bottom/2
  const section={pageSize:{width,height},margins,headers:[],footers:[]}
  return {section,get,master,lists,contentWidth:width-margins.left-margins.right}
}

export function runStyle(s,base={}){
  const size=length(s['fo:font-size']||s['style:font-size-asian'],base.fontSizePt||11,base.fontSizePt||11)
  const r={
    bold:false,italic:false,underline:'none',strike:false,verticalAlign:'baseline',
    caps:false,smallCaps:false,rtl:false,fontFamily:{},colorHex:'000000',...base,
    fontSizePt:Math.min(300,Math.max(1,size))
  }
  const weight=s['fo:font-weight']||s['style:font-weight-asian']
  if(weight)r.bold=weight==='bold'||Number(weight)>=600
  if(s['fo:font-style'])r.italic=/^(italic|oblique)$/.test(s['fo:font-style'])
  if(s['style:text-underline-style'])r.underline=s['style:text-underline-style']==='none'?'none':'single'
  if(s['style:text-line-through-style'])r.strike=s['style:text-line-through-style']!=='none'
  if(s['style:text-position']){
    const pos=s['style:text-position']
    r.verticalAlign=/^super/.test(pos)?'superscript':/^sub/.test(pos)?'subscript':'baseline'
  }
  r.colorHex=color(s['fo:color'])||r.colorHex
  const fill=color(s['fo:background-color'])
  if(fill)r.shadingColorHex=fill
  return r
}
export function paraStyle(s,run,contentWidth){
  const align=s['fo:text-align'],line=s['fo:line-height']||'100%'
  const auto=line.endsWith('%')||line==='normal'
  const min=s['style:line-height-at-least']
  return {
    alignment:align==='end'?'right':['right','center','justify'].includes(align)?align:'left',
    spacingBefore:Math.max(0,length(s['fo:margin-top'])),spacingAfter:Math.max(0,length(s['fo:margin-bottom'])),
    spacingLine:Math.max(1,length(min||line,12,12)),
    spacingLineRule:min?'atLeast':auto?'auto':'exact',
    indentLeft:length(s['fo:margin-left'],0,contentWidth),indentRight:length(s['fo:margin-right'],0,contentWidth),
    indentFirstLine:length(s['fo:text-indent'],0,contentWidth),
    pageBreakBefore:s['fo:break-before']==='page',keepNext:s['fo:keep-with-next']==='always',
    keepLines:s['fo:keep-together']==='always',widowControl:+s['fo:widows']>1,
    bidi:s['style:writing-mode']==='rl-tb',contextualSpacing:false,tabs:[],runProperties:run
  }
}
export function cellStyle(s) {
  const bg=color(s['fo:background-color'])
  const margins={},borders={}
  for(const side of ['top','right','bottom','left']){
    const pad=s['fo:padding-'+side]||s['fo:padding']
    if(pad)margins[side]=Math.max(0,length(pad))
    const raw=s['fo:border-'+side]||s['fo:border']
    if(!raw || raw==='none')continue
    const [w,kind,ink]=raw.trim().split(/\s+/)
    const style=['dashed','dotted','double'].includes(kind)?kind:'single'
    borders[side]={width:Math.max(.1,length(w,.5)),style,colorHex:color(ink)||'000000'}
  }
  const valign=s['style:vertical-align']
  return {margins,borders,...(bg?{shading:{colorHex:bg}}:{}),
    verticalAlign:valign==='middle'?'center':valign==='bottom'?'bottom':'top'}
}
