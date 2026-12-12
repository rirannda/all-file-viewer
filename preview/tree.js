import {root,title,bar,button,check,add,note,selector,unpack,decode,xml,all,child} from './panel.js'

export function outline(ext,b,read){
  title(ext==='xbel'?'ブックマーク':ext==='opml'?'アウトライン':'マインドマップ')
  let count=0
  function convert(node,depth=0){
    check(depth<60&&++count<=6000,'階層は60段・6,000項目まで表示できます。')
    if(!node.nodeType){
      const kids=node.children||{}
      return {label:node.title,children:[...kids.attached||[],...kids.detached||[]].map(v=>convert(v,depth+1))}
    }
    const label=node.getAttribute('TEXT')||node.getAttribute('text')||node.getAttribute('title')||
      child(node,'title')?.textContent||child(node,'richcontent')?.textContent.trim()
    let children=Array.from(node.children)
    if(node.localName==='topic'){
      const sets=child(node,'children')
      children=sets?Array.from(sets.children).flatMap(s=>Array.from(s.children)):[]
    }
    return {label,url:node.getAttribute('href')||node.getAttribute('xmlUrl'),
      children:children.filter(n=>['outline','node','topic','folder','bookmark'].includes(n.localName)).map(n=>convert(n,depth+1))}
  }
  let sheets
  if(ext==='xmind'){
    const files=unpack(b,/^content\.(xml|json)$/)
    if(files['content.json'])sheets=JSON.parse(decode(files['content.json'])).map(sheet=>[sheet.title,[convert(sheet.rootTopic)]])
    else sheets=all(xml(decode(files['content.xml'])),'sheet').map(sheet=>[child(sheet,'title')?.textContent,[convert(child(sheet,'topic'))]])
  }else{
    const doc=xml(read()),top=ext==='opml'?all(doc,'body')[0]:doc.documentElement
    sheets=[['',convert(top).children]]
  }
  check(sheets.length&&sheets[0][1].length)
  const tools=bar(),box=add(root,'div','panel pad')
  function paint(parent,n,level){
    const sub=n.children.length
    const group=add(parent,sub?'details':'div',sub?'':'leaf')
    const label=sub?add(group,'summary'):group
    label.textContent=n.label||'無題'
    if(n.url)add(label,'small','','　'+n.url)
    if(!sub)return
    add(label,'small','','　'+sub)
    group.open=level<2
    const branch=add(group,'div','branch')
    for(const kid of n.children)paint(branch,kid,level+1)
  }
  function show(index){
    box.textContent=''
    for(const n of sheets[index][1])paint(box,n,0)
  }
  if(sheets.length>1)selector(tools,sheets.map(([s],i)=>s||'シート '+(i+1)),show)
  button(tools,'すべて展開',()=>box.querySelectorAll('details').forEach(n=>n.open=true))
  button(tools,'折りたたむ',()=>box.querySelectorAll('details').forEach(n=>n.open=false))
  show(0)
}

export function family(ext,b,read){
  title('家系図')
  const people=new Map(),families=[]
  let item,section
  for(const line of read().split(/\r?\n/)){
    const m=line.match(/^(\d+) (?:(@[^@]+@) )?([A-Z_]+) *(.*)$/)
    if(!m)continue
    const [,level,id,tag,v]=m
    if(level==='0'){
      item=null
      if(tag==='INDI'){item={id,name:id,relations:[]};people.set(id,item)}
      if(tag==='FAM'){item={parents:[],kids:[]};families.push(item)}
      check(people.size+families.length<=25000,'家族と人物は合計25,000件まで表示できます。')
    }else if(item&&level==='1'){
      section=tag
      if(tag==='NAME')item.name=v.replace(/\//g,'').trim()
      else if(tag==='HUSB'||tag==='WIFE')item.parents.push(v)
      else if(tag==='CHIL')item.kids.push(v)
    }else if(item&&level==='2'&&tag==='DATE')item[section]=v
  }
  check(people.size)
  for(const f of families)for(const id of [...f.parents,...f.kids])people.get(id)?.relations.push(f)
  const tabs=bar(),card=add(root,'div','panel pad')
  const list=[...people.values()]
  const selection=selector(tabs,list.map(p=>p.name+'　'+(p.BIRT||p.id)),i=>show(list[i]),'人物')
  function show(p){
    selection.selectedIndex=list.indexOf(p)
    card.textContent=''
    add(card,'h2','',p.name)
    add(card,'p','muted',(p.BIRT||'生年月日不明')+' 〜 '+(p.DEAT||''))
    const links={親:new Set(),きょうだい:new Set(),配偶者:new Set(),子ども:new Set()}
    for(const f of p.relations){
      const par=f.parents.includes(p.id)
      for(const id of f.parents)if(id!==p.id&&people.has(id))links[par?'配偶者':'親'].add(id)
      for(const id of f.kids)if(id!==p.id&&people.has(id))links[par?'子ども':'きょうだい'].add(id)
    }
    for(const [k,ids] of Object.entries(links)){
      if(!ids.size)continue
      add(card,'h2','',k)
      const line=bar(card)
      for(const id of ids)button(line,people.get(id).name,()=>show(people.get(id)))
    }
  }
  show(list[0])
  note(people.size+' 人・'+families.length+' 家族　名前を選ぶとその人の家族に移動します。')
}
