export const MiB=1024*1024
export const extension=name=>name.includes('.')?name.split('.').pop().toLowerCase():''
export const size=n=>n<1024?n+' B':n<MiB?(n/1024).toFixed(1)+' KiB':(n/MiB).toFixed(1)+' MiB'
export function detect(formats,file,bytes){
  const ext=extension(file.name)
  const kind=Object.keys(formats).find(k=>formats[k].list.includes(ext))
  const raw=new TextDecoder('latin1').decode(bytes)
  if(raw.startsWith('MThd')||(!kind&&['audio/midi','audio/mid','audio/x-midi'].includes(file.type)))return 'MIDI'
  if(raw.startsWith('%PDF-'))return 'PDF'
  if(raw.startsWith('SQLite format 3\0'))return 'DATABASE'
  if(raw.startsWith('PK\x03\x04') && !['DRAWING','MODEL','PRINT','ADOBE','OFFICE','MAP','SCORE','ARRAY','OUTLINE'].includes(kind))return 'ARCHIVE'
  if(raw.startsWith('glTF')||raw.startsWith('Kaydara FBX Binary'))return 'MODEL'
  if(/^(jw_cad\(c\)data|AC10\d\d|JwwData\.|AutoCAD Binary DXF)/.test(raw))return 'DRAWING'
  if(ext==='ts'){
    if(bytes[0]===0x47 && bytes[188]===0x47 && bytes[376]===0x47 && /[\x00-\x08\x0e-\x1f]/.test(raw))return 'VIDEO'
    if(file.type.startsWith('text/')||file.type.includes('typescript')||!/[\x00-\x08\x0e-\x1f]/.test(raw)||
      raw.startsWith('\xff\xfe')||raw.startsWith('\xfe\xff'))return 'TEXT'
  }
  if(kind)return kind
  if(file.type.startsWith('image/'))return 'IMAGE'
  if(file.type.startsWith('audio/'))return 'AUDIO'
  if(file.type.startsWith('video/'))return 'VIDEO'
  return !/[\x00-\x08\x0e-\x1f]/.test(raw)?'TEXT':'HEX'
}

export function csv(source,delimiter) {
  const rows=[],row=[]
  let field='',quoted=false,cells=0
  for(let i=0;i<=source.length && rows.length<1000 && cells<16000;i++){
    const c=source[i]
    if(c==='"'){
      if(quoted && source[i+1]==='"'){field+='"';i++}
      else quoted=!quoted
    }else if(i===source.length || (!quoted && [delimiter,'\n','\r'].includes(c))){
      if(i===source.length && !field && !row.length)break
      if(row.length<64){row.push(field.slice(0,2048));cells++}
      field=''
      if(c!==delimiter){
        rows.push(row.splice(0))
        if(c==='\r'&&source[i+1]==='\n')i++
      }
    }else field+=c
  }
  return rows
}
export function hex(bytes,offset) {
  let lines=[]
  for(let i=0;i<bytes.length;i+=16){
    const block=Array.from(bytes.subarray(i,i+16))
    const raw=block.map(n=>n.toString(16).padStart(2,'0')).join(' ')
    lines.push((i+offset).toString(16).padStart(8,'0')+'   '+raw.padEnd(47)+'   '+block.map(n=>n>=32&&n<127?String.fromCharCode(n):'.').join(''))
  }
  return lines.join('\n')
}
export function decode(bytes,charset='auto'){
  if(charset==='auto'){
    if(bytes[0]===255 && bytes[1]===254)charset='utf-16le'
    else if(bytes[0]===254 && bytes[1]===255)charset='utf-16be'
    else try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{charset='shift_jis'}
  }
  return new TextDecoder(charset).decode(bytes)
}

export function searchFormats(formats,input){
  const text=input.trim().toLowerCase()
  const key=extension(text)||text
  const groups=Object.values(formats).filter(f=>f.list.length)
  const exact=groups.find(f=>f.list.includes(key))
  if(exact)return [{...exact,list:[key]}]
  return groups.flatMap(f=>{
    if(!text||(f.label+' '+f.guide).toLowerCase().includes(text))return [f]
    const list=f.list.filter(ext=>ext.includes(key))
    return list.length?[{...f,list}]:[]
  })
}
