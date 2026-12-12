import {Chess} from 'chess.js'
import {importKIF,importKI2,importCSA,importJKFString} from 'tsshogi'
import {root,title,add,bar,button,check,note,svg} from './panel.js'

const pieces={K:'玉',R:'飛',B:'角',G:'金',S:'銀',N:'桂',L:'香',P:'歩','+P':'と','+L':'杏','+N':'圭','+S':'全','+B':'馬','+R':'龍'}
function sfen(s,last=-1,label='開始局面'){
  const [field,,hand]=s.trim().replace(/^sfen +/,'').split(/\s+/)
  const cells=[],held=['','']
  for(const line of field.split('/')){
    const start=cells.length
    for(const part of line.match(/\+?[a-zA-Z]|\d/g)||[]){
      if(+part)cells.push(...Array(+part).fill(null))
      else{
        const name=pieces[part.toUpperCase()]
        check(name)
        cells.push({piece:name,rotated:part!==part.toUpperCase()})
      }
    }
    check(cells.length===start+9)
  }
  check(cells.length===81)
  for(const m of (hand||'').matchAll(/(\d*)([a-zA-Z])/g)){
    held[m[2]===m[2].toUpperCase()?1:0]+=pieces[m[2].toUpperCase()]+m[1]+' '
  }
  return {cells,last,label,top:'☖ 後手　'+(held[0]||'持ち駒なし'),bottom:'☗ 先手　'+(held[1]||'持ち駒なし')}
}
function shogi(ext,s){
  if(ext==='sfen')return [sfen(s,-1,'指定局面')]
  const r=({kif:importKIF,kifu:importKIF,ki2:importKI2,ki2u:importKI2,csa:importCSA,jkf:importJKFString})[ext](s)
  check(!(r instanceof Error)&&r.length<=3000,'将棋の棋譜を読み取れません。3,000手まで対応しています。')
  const frames=[]
  for(let i=0;i<=r.length;i++){
    r.goto(i)
    const t=r.current.move?.to
    frames.push(sfen(r.position.sfen,t?t.y*9+t.x:-1,r.current.displayText))
  }
  return frames
}
function chess(ext,s){
  const game=new Chess()
  if(ext==='fen')game.load(s.trim())
  else game.loadPgn(s.trim())
  const moves=game.history({verbose:true})
  check(moves.length<=3000)
  const list=moves.length?[moves[0].before,...moves.map(m=>m.after)]:[game.fen()]
  return list.map((fen,i)=>{
    game.load(fen)
    const m=moves[i-1]
    const cells=[].concat(...game.board()).map(item=>item&&({piece:item.type,white:item.color==='w'}))
    return {cells,last:m?cellsIndex(m.to):-1,label:m?.san||'開始局面',top:'黒',bottom:'白'}
  })
}
function cellsIndex(s){return (8-Number(s[1]))*8+s.charCodeAt(0)-97}

// Read the first game, following the first variation, ignoring brackets inside comments.
function mainLine(s){
  const nodes=[]
  let cur,key,depth=0,ended=false
  for(const m of s.matchAll(/\[((?:\\[\s\S]|[^\]\\])*)\]|[();]|[A-Za-z]+/g)){
    if(m[0]==='('){depth++;continue}
    if(m[0]===')'){ended=true;break}
    if(m[0]===';'){
      cur=Object.create(null);nodes.push(cur);key=''
      check(nodes.length<4000)
    }else if(cur&&m[1]===undefined)key=m[0]
    else if(cur&&key)(cur[key]||(cur[key]=[])).push(m[1])
  }
  check(depth&&ended&&nodes.length&&(!nodes[0].GM||nodes[0].GM[0]==='1'))
  return nodes
}
function go(s){
  const nodes=mainLine(s),n=+(nodes[0].SZ?.[0]||19)
  check(Number.isInteger(n)&&n>=2&&n<=25,'囲碁は2路から25路までの正方形の盤に対応しています。')
  const a=Array(n*n).fill(0),frames=[]
  const at=p=>{
    const x=p.charCodeAt(0)-97,y=p.charCodeAt(1)-97
    check(p.length===2&&x>=0&&x<n&&y>=0&&y<n)
    return y*n+x
  }
  const near=i=>[i-n,i+n,i%n?i-1:-1,(i+1)%n?i+1:-1].filter(j=>j>=0&&j<a.length)
  function capture(i){
    const seen=new Set([i])
    for(const j of seen)for(const k of near(j)){
      if(!a[k])return
      if(a[j]===a[k])seen.add(k)
    }
    for(const j of seen)a[j]=0
  }
  function snapshot(label,last=-1){
    frames.push({label,last,cells:a.slice(),top:'白　'+(nodes[0].PW?.[0]||''),bottom:'黒　'+(nodes[0].PB?.[0]||'')})
  }
  for(const node of nodes){
    for(const [key,stone] of [['AB',1],['AW',2],['AE',0]]){
      for(const v of node[key]||[]){
        const [from,to]=v.split(':'),lo=at(from),hi=to?at(to):lo
        for(let i=lo;i<=hi;i+=n)for(let j=0;j<=hi%n-lo%n;j++)a[i+j]=stone
      }
    }
    if(!frames.length)snapshot('開始局面')
    const color=node.B?1:node.W?2:0
    if(!color)continue
    const pos=(node.B||node.W)[0],label=color===1?'黒 ':'白 '
    if(!pos||n<=19&&pos==='tt'){snapshot(label+'パス');continue}
    const i=at(pos)
    a[i]=color
    for(const j of near(i))if(a[j]&&a[j]!==color)capture(j)
    snapshot(label+'ABCDEFGHJKLMNOPQRSTUVWXYZ'[i%n]+(n-Math.floor(i/n)),i)
  }
  return frames
}
function goBoard(panel,cells,last,n){
  const size=n*32
  const g=svg(panel,'svg',{viewBox:'0 0 '+size+' '+size,class:'graph'})
  for(let i=0;i<n;i++){
    const c=16+i*32
    svg(g,'path',{d:'M16 '+c+'H'+(size-16)+'M'+c+' 16V'+(size-16),stroke:'#725024'})
  }
  cells.forEach((v,i)=>{
    if(!v)return
    const cx=16+i%n*32,cy=16+Math.floor(i/n)*32
    svg(g,'circle',{cx,cy,r:14.8,fill:v===1?'#202c32':'#fff',stroke:'#5f4c37'})
    if(last===i)svg(g,'circle',{cx,cy,r:5,fill:'#ed7443'})
  })
}
const silhouettes={
  p:'M14 31L17 23Q12 19 15 15A6 6 0 1 1 25 15Q28 19 23 23L26 31Z',
  r:'M13 31L15 16L10 13V6H14V10H18V6H22V10H26V6H30V13L25 16L27 31Z',
  n:'M10 31Q21 25 21 17L12 22L8 19L15 10L15 5L19 8Q31 8 30 31Z M17 13h1',
  b:'M12 31L17 23Q5 18 20 5Q35 18 23 23L28 31Z M19 11L22 17',
  q:'M13 31L8 11L15 19L20 7L25 19L32 11L27 31Z M14 26H26',
  k:'M12 31L11 22Q6 12 18 15L20 11L22 15Q34 12 29 22L28 31Z M20 12V4M16 7H24M13 26H27'
}
function chessPiece(cell,v){
  const g=svg(cell,'svg',{viewBox:'0 0 40 40',width:'100%',height:'100%'})
  svg(g,'path',{d:silhouettes[v.piece]+' M10 31H30L32 35H8Z',fill:v.white?'#fff':'#1c2a31',stroke:v.white?'#39474b':'#0e171a','stroke-width':1.6,'stroke-linejoin':'round','stroke-linecap':'round'})
}
export function board(ext,b,read){
  check(b.length<1024*1024,'棋譜は1 MiB未満に対応しています。')
  const isGo=ext==='sgf',isChess=ext==='pgn'||ext==='fen'
  title(isGo?'囲碁':isChess?'チェス':'将棋')
  const states=isGo?go(read()):isChess?chess(ext,read()):shogi(ext,read())
  const box=add(root,'div','game')
  const top=add(box,'div','hand'),panel=add(box,'div','board'),bottom=add(box,'div','hand')
  const caption=add(box,'div','bar'),label=add(caption,'strong')
  const slider=add(box,'input')
  slider.type='range';slider.min=0;slider.max=states.length-1;slider.setAttribute('aria-label','手数')
  const tools=bar(box)
  let i=states.length-1
  const first=button(tools,'最初',()=>draw(0)),prev=button(tools,'前の手',()=>draw(i-1))
  const next=button(tools,'次の手',()=>draw(i+1)),end=button(tools,'最後',()=>draw(states.length-1))
  slider.oninput=()=>draw(+slider.value)
  if(states.length===1){tools.remove();slider.remove()}
  else note('本譜を表示しています。スライダーで好きな手に移動できます。')
  function draw(j){
    i=j;slider.value=i
    first.disabled=prev.disabled=!i
    next.disabled=end.disabled=i===states.length-1
    const {cells,last,label:move,top:t,bottom:u}=states[i],n=Math.sqrt(cells.length)
    top.textContent=t;bottom.textContent=u
    label.textContent=(states.length>1?i+' / '+(states.length-1)+' 手　':'')+move
    panel.textContent=''
    if(isGo){goBoard(panel,cells,last,n);return}
    panel.style.gridTemplateColumns='repeat('+n+',1fr)'
    panel.style.gridTemplateRows='repeat('+n+',1fr)'
    cells.forEach((v,k)=>{
      const dark=isChess&&((k%n+Math.floor(k/n))%2)
      const cell=add(panel,'div','tile'+(last===k?' last':dark?' dark':''))
      if(!v)return
      if(isChess)chessPiece(cell,v)
      else add(cell,'span',v.rotated?'opposite':'',v.piece)
    })
  }
  draw(i)
}
