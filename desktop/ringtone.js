// Basic monophonic ringtone notation. Render a short PCM WAV so the normal
// audio controls, volume and seeking continue to work.
const pitch={c:0,d:2,e:4,f:5,g:7,a:9,b:11}
function rtttl(text,add){
  const parts=text.trim().toLowerCase().split(':')
  if(parts.length!==3)throw Error()
  const opts={d:4,o:6,b:63}
  for(const item of parts[1].split(',')){
    const m=item.trim().match(/^([dob])\s*=\s*(\d+)$/)
    if(m)opts[m[1]]=Number(m[2])
  }
  for(const token of parts[2].split(',')){
    const m=token.trim().match(/^(\d*)([a-gp])(#?)(\.?)(\d?)(\.?)$/)
    if(!m)throw Error()
    const [,length,key,sharp,dot,oct,after]=m
    add(key,+oct||opts.o,sharp?1:0,240/opts.b/(+length||opts.d)*(dot||after?1.5:1))
  }
}
function imy(text,add){
  const beat=Number(text.match(/^BEAT:(\d+)/im)?.[1]||120)
  const melody=text.match(/^MELODY:([^\r\n]+)/im)?.[1].replace(/\s+/g,'')
  if(!melody)throw Error()
  let octave=4
  const re=/\*(\d)|([#&]?)([a-gr])([0-5])([.:;]?)/iy
  for(let i=0;i<melody.length;){
    const m=re.exec(melody)
    if(!m)throw Error()
    i=re.lastIndex
    if(m[1])octave=+m[1]
    else add(m[3].toLowerCase(),octave,m[2]==='#'?1:m[2]==='&'?-1:0,
      240/beat/(2**Number(m[4]))*({'.':1.5,':':1.75,';':2/3}[m[5]]||1))
  }
}

export function ringtone(ext,text){
  const rate=22050,notes=[]
  let count=0
  ;(ext==='imy'?imy:rtttl)(text,(key,oct,alter,duration)=>{
    const freq=key in pitch?440*2**((12*oct+pitch[key]+alter-57)/12):0
    const samples=Math.round(rate*duration)
    if(!Number.isSafeInteger(samples)||samples<1||freq>rate/2||(count+=samples)>180*rate)throw Error()
    notes.push({freq,samples})
  })
  if(!notes.length)throw Error()
  const bytes=new Uint8Array(44+count*2),d=new DataView(bytes.buffer)
  const tag=(p,s)=>bytes.set(new TextEncoder().encode(s),p)
  tag(0,'RIFF');d.setUint32(4,bytes.length-8,true);tag(8,'WAVEfmt ')
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true)
  d.setUint32(24,rate,true);d.setUint32(28,rate*2,true)
  d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,count*2,true)
  let p=44
  for(const {samples,freq} of notes){
    for(let i=0;i<samples;i++){
      const envelope=Math.min(1,i/100,Math.max(0,(samples*.95-i)/160))
      d.setInt16(p,Math.sin(2*Math.PI*freq*i/rate)*10000*envelope,true)
      p+=2
    }
  }
  return new Blob([bytes],{type:'audio/wav'})
}
