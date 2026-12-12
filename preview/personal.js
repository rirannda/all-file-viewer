import {root,title,add,bar,button,check,stats,note,selector,fmt,table,row} from './panel.js'

function entries(s,kind){
  const out=[]
  let item
  for(const line of s.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)){
    const sep=line.indexOf(':')
    if(sep<0)continue
    const head=line.slice(0,sep).toUpperCase(),key=head.split(';')[0].split('.').pop()
    let v=line.slice(sep+1)
    if(key==='BEGIN'&&v.toUpperCase()===kind)item=Object.create(null)
    else if(item&&key==='END'&&v.toUpperCase()===kind){
      check(out.length<10000,'10,000件まで表示できます。')
      out.push(item);item=null
    }else if(item&&['SUMMARY','LOCATION','DTSTART','DTEND','RRULE','FN','N','ORG','EMAIL','TEL','ADR','NOTE','TITLE','URL'].includes(key)){
      if(head.includes('QUOTED-PRINTABLE')){
        const bytes=Uint8Array.from(v.replace(/=([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))),c=>c.charCodeAt(0))
        v=new TextDecoder(/SHIFT[_-]JIS/i.test(head)?'shift_jis':'utf-8').decode(bytes)
      }
      const value=v.replace(/\\([,;nN\\])/g,(_,c)=>c.toLowerCase()==='n'?'\n':c)
      item[key]=item[key]?item[key]+' / '+value:value
    }
  }
  check(out.length)
  return out
}
export function contacts(ext,b,read){
  title('連絡先')
  const people=entries(read(),'VCARD')
  const tools=bar(),filter=add(tools,'input'),total=add(tools,'small'),cards=add(root,'div','cards')
  filter.type='search';filter.placeholder='氏名・電話番号などで検索'
  const more=button(bar(),'さらに表示',()=>paint(false))
  let matches,index
  function paint(reset=true){
    if(reset){
      const word=filter.value.trim().toLowerCase()
      matches=people.filter(c=>Object.values(c).join(' ').toLowerCase().includes(word))
      cards.textContent='';index=0
      total.textContent=matches.length+' / '+people.length+' 件'
    }
    for(const p of matches.slice(index,index+100)){
      const card=add(cards,'dl','panel pad')
      add(card,'strong','',p.FN||p.N?.replace(/;/g,' ')||p.ORG||'名称なし')
      for(const [key,label] of Object.entries({ORG:'所属',TITLE:'役職',TEL:'電話',EMAIL:'メール',ADR:'住所',URL:'ウェブサイト',NOTE:'メモ'})){
        if(!p[key])continue
        add(card,'dt','',label);add(card,'dd','',key==='ADR'||key==='ORG'?p[key].replace(/;/g,' ').trim():p[key])
      }
      index++
    }
    more.hidden=index>=matches.length
  }
  filter.oninput=()=>paint()
  paint()
}
const pad=n=>String(n).padStart(2,'0')
const time=v=>v?.match(/T(\d\d)(\d\d)/)?.slice(1).join(':')||''
export function calendar(ext,b,read){
  title('カレンダー')
  const events=entries(read(),'VEVENT').filter(v=>/^\d{8}/.test(v.DTSTART)).sort((a,b)=>a.DTSTART.localeCompare(b.DTSTART))
  check(events.length)
  const starts=new Set(events.map(v=>v.DTSTART.slice(0,8)))
  const months=Array.from(new Set(events.map(v=>v.DTSTART.slice(0,6))))
  let month=months[0],day=''
  const nav=bar()
  const previous=button(nav,'前月',()=>step(-1))
  const select=selector(nav,months.map(k=>k.slice(0,4)+'年'+Number(k.slice(4))+'月'),i=>{month=months[i];draw()},'予定のある月')
  const next=button(nav,'翌月',()=>step(1))
  const grid=add(root,'div','panel month'),heading=bar(),summary=add(heading,'strong')
  button(heading,'月の予定',()=>draw())
  const list=add(root,'div')
  function step(n){
    const d=new Date(+month.slice(0,4),+month.slice(4)-1+n,1)
    month=d.getFullYear()+pad(d.getMonth()+1)
    draw()
  }
  function draw(selected=''){
    day=selected
    const y=+month.slice(0,4),m=+month.slice(4)
    grid.textContent=''
    select.selectedIndex=months.indexOf(month)
    previous.disabled=y<=1000;next.disabled=y>=9999
    for(const w of '日月火水木金土')add(grid,'small','',w)
    for(let j=0;j<new Date(y,m-1,1).getDay();j++)add(grid,'span')
    for(let j=1;j<=new Date(y,m,0).getDate();j++){
      const k=month+pad(j)
      if(starts.has(k))button(grid,j,()=>draw(day===k?'':k)).className=day===k?'active':''
      else add(grid,'span','',j)
    }
    const current=events.filter(v=>v.DTSTART.startsWith(day||month))
    summary.textContent=y+'年'+m+'月'+(day?+day.slice(6)+'日':'')+' ・ '+current.length+'件'
    list.textContent=''
    for(const v of current.slice(0,500)){
      const d=add(list,'div','panel pad event')
      const begin=v.DTSTART,end=v.DTEND
      const duration=end?' 〜 '+(end.slice(0,8)!==begin.slice(0,8)?end.slice(4,6)+'/'+end.slice(6,8)+' ':'')+time(end):''
      add(d,'small','',+begin.slice(6,8)+'日　'+(time(begin)?time(begin)+duration:'終日')+(begin.endsWith('Z')?' UTC':'')+(v.RRULE?' ・ 繰り返し':''))
      add(d,'b','',v.SUMMARY||'無題の予定')
      if(v.LOCATION)add(d,'div','',v.LOCATION)
    }
    if(current.length>500)add(list,'small','','先頭500件を表示しています。')
  }
  draw()
  note('ファイルに記録された開始日と時刻を表示します。時差の変換と繰り返し予定の展開は行いません。')
}

const field=(s,k)=>new RegExp('<'+k+'>\\s*([^<\\r\\n]*)','i').exec(s)?.[1].trim().replace(/&amp;/gi,'&')||''
function statements(s){
  return s.split(/<(?:STMTRS|CCSTMTRS)>/i).map(block=>{
    const currency=field(block,'CURDEF')
    const records=block.split(/<STMTTRN>/i).slice(1).map(r=>{
      const date=field(r,'DTPOSTED').replace(/^(\d{4})(\d{2})(\d{2}).*/,'$1/$2/$3')
      return [date,field(r,'NAME')||field(r,'MEMO')||field(r,'TRNTYPE'),field(r,'TRNAMT')]
    })
    return {currency,records}
  }).filter(s=>s.records.length)
}
function qif(s){
  return s.split(/^!Type:/mi).map(block=>{
    const records=[]
    for(const t of block.split(/^\^\s*$/m)){
      const r=Object.create(null)
      for(const line of t.split(/\r?\n/))if(line)r[line[0]]=line.slice(1).trim()
      if(r.D&&(r.T||r.U))records.push([r.D,r.P||r.M||r.L||'',r.T||r.U])
    }
    return {records,currency:''}
  }).filter(t=>t.records.length)
}
export function finance(ext,b,read){
  title('取引明細')
  const sections=ext==='qif'?qif(read()):statements(read())
  check(sections.length)
  const nav=bar(),box=add(root,'div')
  if(sections.length>1)selector(nav,sections.map((s,i)=>'明細 '+(i+1)+' '+s.currency),show)
  function show(i){
    const {records,currency}=sections[i]
    box.textContent=''
    const items=records.map(([date,name,v])=>[date,name,v?Number(v.replace(/,/g,'')):NaN]).filter(r=>Number.isFinite(r[2]))
    check(items.length)
    const income=items.reduce((v,r)=>v+Math.max(0,r[2]),0),expense=items.reduce((v,r)=>v-Math.min(r[2],0),0)
    add(box,'h2','',items.length+' 件　'+currency)
    stats({'入金':fmt(income),'出金':fmt(expense),'差引':fmt(income-expense)},box)
    const t=table(box,['日付','内容','金額'])
    for(const [d,s,v] of items.slice(0,2000)){
      const cells=row(t,[d,s,(v>0?'+':'')+fmt(v)])
      cells[2].className=v<0?'negative':'positive'
      cells[2].style.textAlign='right'
    }
    if(items.length>2000)add(box,'small','','表は先頭2,000件です。')
  }
  show(0)
  note('金額を読み取れた取引の概算です。小数点はピリオドとして扱います。')
}
