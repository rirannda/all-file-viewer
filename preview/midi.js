import TinySynth from 'webaudio-tinysynth'
import {readMidi,atPosition,MidiError} from './midi-file.js'
import {root,add,title,check,stats,button,bar,selector,fmt} from './panel.js'

const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const colors=['#43e0b6','#7db3ff','#ef97dc','#accf70','#f2b672','#beb9ff']
function roll(box,song,seek){
  const plot=add(box,'div','roll')
  const canvas=add(plot,'canvas')
  canvas.width=1600;canvas.height=350
  const ctx=canvas.getContext('2d')
  let lo=127,hi=0
  for(const n of song.notes){lo=Math.min(lo,n.key);hi=Math.max(hi,n.key)}
  const dy=300/Math.max(12,hi-lo+1)
  const y=key=>175+((hi+lo)*.5-key)*dy
  for(let k=0;k<128;k++){
    if(k%12===0){
      ctx.fillStyle='#2e5058'
      ctx.fillRect(0,y(k),1600,2)
    }
  }
  for(let i=1;i<16;i++){
    ctx.fillStyle='#24444d'
    ctx.fillRect(i*100,0,1,350)
  }
  const scale=1600/song.duration
  for(const n of song.notes){
    const h=Math.max(3,dy*.72)
    ctx.fillStyle=n.ch===9?'#ffbf68':colors[n.ch%colors.length]
    ctx.fillRect(scale*n.start,y(n.key)-h*.5,Math.max(3,scale*(n.end-n.start)-3),h)
  }
  const cursor=add(plot,'i')
  plot.onclick=e=>{
    const r=plot.getBoundingClientRect()
    seek(song.duration*(e.clientX-r.left)/r.width)
  }
  return t=>{cursor.style.left=(100*t/song.duration)+'%'}
}

export function midi(ext,b){
  let song
  try{song=readMidi(b)}
  catch(e){if(e instanceof MidiError)check(false,e.message);throw e}
  title(song.name||'MIDI プレーヤー')
  const meta={'トラック':song.tracks,'チャンネル':song.channels.length,'音符':fmt(song.notes.length)}
  if(song.bpm)meta[song.changes?'開始 BPM':'BPM']=song.bpm
  stats(meta)
  const player=add(root,'div','panel player')
  const track=add(player,'div','midi-head')
  add(track,'span','','SMF '+song.format)
  const status=add(track,'span','','再生できます')
  status.setAttribute('role','status')
  const cursor=roll(player,song,seek)
  const controls=add(player,'div','pad')
  const slider=add(controls,'input','timeline')
  slider.type='range';slider.min=0;slider.max=song.duration;slider.step=.001
  slider.setAttribute('aria-label','再生位置')
  const times=add(controls,'div','times')
  const current=add(times,'span')
  add(times,'span','',clock(song.duration))
  const buttons=bar(controls)
  button(buttons,'先頭へ',()=>seek(0))
  const play=button(buttons,'再生',()=>playing?pause():start())
  play.className='play'
  const loop=button(buttons,'リピート',()=>{
    repeat=!repeat
    loop.classList.toggle('active',repeat)
    loop.setAttribute('aria-pressed',String(repeat))
  })
  loop.setAttribute('aria-pressed','false')
  const options=bar(controls)
  const volume=add(options,'label','','音量')
  const level=add(options,'input')
  level.type='range';level.id='volume';volume.htmlFor=level.id
  level.min=0;level.max=100;level.value=70
  const rates=[.5,.75,1,1.25,1.5,2]
  const speed=selector(options,rates.map(n=>n+' 倍'),i=>{
    const t=position()
    rate=rates[i]
    seek(t)
  },'再生速度')
  speed.selectedIndex=2
  add(root,'p','muted','音の並びをタップして再生位置を変更できます。音色は内蔵音源による近似です。')
  const error=add(root,'p','error')

  let synth,ctx,origin=0,offset=0,index=0,rate=1,repeat=false,playing=false
  let timer,dirty=true,scrubbing=false,resume=false,serial=0
  function position(){
    return playing?Math.max(offset,offset+(ctx.currentTime-origin)*rate):offset
  }
  function paint(t){
    const seconds=Math.min(song.duration,t)
    cursor(seconds);slider.value=seconds
    current.textContent=clock(seconds)
    slider.setAttribute('aria-valuetext',current.textContent)
  }
  function halt(message,suspend=true){
    ++serial
    clearInterval(timer)
    playing=false
    play.textContent='再生'
    play.disabled=false
    play.classList.remove('playing')
    status.textContent=message
    if(suspend&&ctx&&ctx.state!=='closed')ctx.suspend().catch(()=>{})
  }
  function pause(){
    // Suspend the audio clock as well as the UI. Resume the same envelopes
    // and scheduled notes unless the user changes the position or rate.
    if(playing){
      offset=Math.min(song.duration,position())
      origin=ctx.currentTime
    }
    halt('一時停止')
    paint(offset)
  }
  function problem(){
    halt('再生できません')
    dirty=true
    error.textContent='音源を開始できませんでした。端末の音声出力を確認し、ブラウザーまたは Android System WebView を更新してください。'
  }
  function gain(){if(synth)synth.setMasterVol(.65*(+level.value/100)**1.5)}
  level.oninput=gain

  // A new graph drops future audio, percussion tails and queued controller automation.
  // Keep a single context and synthesizer for the lifetime of this preview.
  function prepare(){
    if(!synth){
      synth=new TinySynth({quality:1,voices:64,useReverb:0})
      ctx=synth.audioContext
    }else{
      synth.comp.disconnect()
      synth.lfo.stop()
      synth.reset()
      synth.setAudioContext(ctx)
    }
    gain()
    const state=atPosition(song.messages,offset)
    index=state.index
    origin=ctx.currentTime+.025
    for(const m of state.restore)synth.send(m,origin)
    dirty=false
  }
  function pump(){
    if(!playing)return
    try{
      const pos=position()
      if(pos>=song.duration+(repeat?0:.22*rate)){
        if(repeat){seek(0);return}
        offset=song.duration;dirty=true
        halt('再生終了');paint(offset)
        return
      }
      const cutoff=pos+.10*rate
      while(index<song.messages.length&&song.messages[index].time<=cutoff){
        const m=song.messages[index++]
        synth.send(m.msg,Math.max(ctx.currentTime,origin+(m.time-offset)/rate))
      }
      paint(pos)
    }catch{problem()}
  }
  async function start(){
    const token=++serial
    error.textContent=''
    play.disabled=true
    try{
      if(offset>=song.duration){offset=0;dirty=true}
      if(dirty)prepare()
      await ctx.resume()
      if(token!==serial)return
      play.disabled=false
      playing=true;play.textContent='一時停止';play.classList.add('playing')
      status.textContent='再生中'
      timer=setInterval(pump,30)
      pump()
    }catch{if(token===serial)problem()}
  }
  function seek(t){
    const restart=playing
    if(playing||play.disabled)halt('一時停止',!restart||t>=song.duration)
    offset=Math.max(0,Math.min(song.duration,t))
    dirty=true
    paint(offset)
    if(restart&&offset<song.duration)start()
    else status.textContent=offset===0?'再生できます':'一時停止'
  }
  slider.oninput=()=>{
    if(!scrubbing){
      scrubbing=true;resume=playing
      if(playing||play.disabled)halt('一時停止')
    }
    offset=+slider.value;dirty=true;paint(offset)
  }
  slider.onchange=()=>{
    if(!scrubbing)return
    scrubbing=false
    if(resume&&offset<song.duration)start()
    resume=false
  }
  function background(){
    resume=false
    if(playing||play.disabled)pause()
  }
  window.addEventListener('afv-pause',background)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)background()})
  window.addEventListener('pagehide',e=>{
    background()
    if(!e.persisted&&ctx)ctx.close().catch(()=>{})
  })
  paint(0)
}
