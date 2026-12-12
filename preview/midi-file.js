// Local Standard MIDI File reader. Only channel voice events reach the synthesizer.
// Meta and system messages are length-checked even when not used.
export class MidiError extends Error {}
function requireMidi(test,msg='MIDI ファイルの形式が正しくないか、データが途中で切れています。'){
  if(!test)throw new MidiError(msg)
}

export function readMidi(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let p=0,end=bytes.length,total=0
  function take(n){
    requireMidi(p+n<=end)
    p+=n
    return p-n
  }
  const byte=()=>d.getUint8(take(1))
  const word=()=>d.getUint16(take(2))
  const long=()=>d.getUint32(take(4))
  function variable(){
    let n=0
    for(let j=0;j<4;j++){
      const b=byte()
      n=n*128+(b&127)
      if(b<128)return n
    }
    throw new MidiError('MIDI の時間またはデータ長を読み取れません。')
  }
  requireMidi(long()===0x4d546864)
  const len=long()
  requireMidi(len>=6 && len<=end-8)
  const format=word(),tracks=word(),division=word()
  requireMidi(format===0||format===1,'標準 MIDI ファイルのフォーマット 0・1 に対応しています。')
  requireMidi(tracks>0&&tracks<=1024&&division&&(format!==0||tracks===1))
  const fps=256-(division>>8),sub=division&255,smpte=Boolean(division&32768)
  if(smpte)requireMidi([24,25,29,30].includes(fps)&&sub)
  p=8+len
  const events=[]
  let track=0,last=0,name=''
  while(track<tracks){
    const type=long(),size=long()
    if(type!==0x4d54726b){take(size);continue}
    end=p+size
    requireMidi(end<=bytes.length)
    let tick=0,status=0
    while(p<end){
      requireMidi(++total<=350000,'MIDI は35万イベントまで再生できます。')
      tick+=variable()
      let cmd=byte()
      if(cmd<128){
        requireMidi(status)
        --p
        cmd=status
      }
      if(cmd===255){
        const meta=byte(),n=variable(),start=take(n)
        if(meta===47)break
        if(meta===81){
          requireMidi(n===3)
          const tempo=bytes[start]*65536+bytes[start+1]*256+bytes[start+2]
          requireMidi(tempo>0)
          events.push({tick,tempo})
        }
        if(meta===3 && !track && !name && n<=256){
          const text=bytes.subarray(start,start+n)
          try{name=new TextDecoder('utf-8',{fatal:true}).decode(text).trim()}
          catch{name=new TextDecoder('shift_jis').decode(text).trim()}
        }
      }else if(cmd===240||cmd===247){
        status=0
        take(variable())
      }else{
        requireMidi(cmd<240)
        status=cmd
        const op=cmd>>4,a=byte(),b=op===12||op===13?0:byte()
        requireMidi(a<128&&b<128)
        if(op!==10&&op!==13)events.push({tick,msg:[cmd,a,b]})
      }
    }
    last=Math.max(last,tick)
    p=end;end=bytes.length;track++
  }
  events.sort((a,b)=>a.tick-b.tick)
  let t=0,tick=0,step=smpte?1/((fps===29?30000/1001:fps)*sub):.5/division
  let tickTempo=500000,baseTempo=500000,changes=0
  const messages=[],notes=[],active=new Map(),channels=new Set()
  function finish(key){
    const note=active.get(key)
    if(note)note.end=t
    active.delete(key)
  }
  for(const e of events){
    t+=(e.tick-tick)*step
    tick=e.tick
    if(e.tempo){
      if(!smpte){
        if(!tick)baseTempo=e.tempo
        else if(tickTempo!==e.tempo)changes++
        tickTempo=e.tempo
        step=tickTempo/1000000/division
      }
      continue
    }
    const [cmd,a,b]=e.msg,op=cmd>>4,ch=cmd&15,key=ch*128+a
    if(op===8||op===9)finish(key)
    if(op===9&&b){
      // Limit dense bursts before allocating any Web Audio nodes.
      const prev=notes[notes.length-256]
      requireMidi(!prev||t-prev.start>=.1,'同時に演奏する音符が多すぎます。')
      const note={start:t,key:a,ch,end:t}
      active.set(key,note)
      channels.add(ch);notes.push(note)
    }
    if(op===11&&(a===120||a>=123)){
      for(let k=128*ch;k<128*ch+128;k++)finish(k)
    }
    messages.push({time:t,msg:e.msg})
  }
  t+=(last-tick)*step
  requireMidi(notes.length,'この MIDI データには演奏できる音符がありません。')
  t=Math.max(t,notes[notes.length-1].start+.05)
  requireMidi(t<=43200,'12時間を超える MIDI データには対応していません。')
  for(const n of active.values())n.end=t
  return {format,tracks,name,messages,notes,channels:[...channels].sort((a,b)=>a-b),
    duration:t,bpm:smpte?null:Math.round(60000000/baseTempo),changes}
}

// Reconstruct the active channels, controllers and held notes on direct seeks.
// Replaying past note-on events into Web Audio would sound the entire introduction.
export function atPosition(messages,time){
  const controls=new Map(),held=new Map(),pedal=new Set()
  let index=0
  for(;index<messages.length&&messages[index].time<time;index++){
    const msg=messages[index].msg,[cmd,a,b]=msg,op=cmd>>4,ch=cmd&15,key=ch*128+a
    if(op===9&&b){
      if(ch!==9)held.set(key,{msg,down:true})
    }else if(op===8||op===9){
      if(pedal.has(ch)&&held.has(key))held.get(key).down=false
      else held.delete(key)
    }else{
      if(op===11){
        if(a===64&&b>=64)pedal.add(ch)
        if(a===64&&b<64||a===121){
          pedal.delete(ch)
          for(const [n,v] of held)if(n>>7===ch&&!v.down)held.delete(n)
        }
        if(a===120||a>=123){
          for(const n of held.keys())if(n>>7===ch)held.delete(n)
          continue
        }
        if(a===121){
          for(const [k,v] of controls)if((v[0]&15)===ch&&(v[0]>>4)!==12)controls.delete(k)
        }
      }
      const id=cmd*128+(op===11?a:0)
      controls.delete(id);controls.set(id,msg)
    }
  }
  const restore=[...controls.values()]
  for(const {msg,down} of [...held.values()].slice(-64)){
    restore.push(msg)
    if(!down)restore.push([msg[0]-16,msg[1],0])
  }
  return {index,restore}
}
