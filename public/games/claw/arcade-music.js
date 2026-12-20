/* Original arcade music. Synthesized locally; no audio downloads. */
(()=>{
'use strict';
const tag=document.currentScript,theme=tag.dataset.theme;
const tracks={
 lobby:{name:'Prize Parade',bpm:104,wave:'sine',bass:[48,53,55,48],notes:[72,76,79,76,74,77,81,77,76,79,83,79,74,71,67,null]},
 together:{name:'Two Little Sparks',bpm:112,wave:'triangle',bass:[48,55,57,53],notes:[72,null,76,79,74,null,79,83,76,81,84,81,77,76,74,null]},
 space:{name:'Orbit Breaker',bpm:138,wave:'sawtooth',bass:[40,40,43,38],notes:[64,67,71,76,71,67,64,62,64,67,74,79,74,71,67,62]},
 dungeon:{name:'Lanterns Below',bpm:84,wave:'triangle',bass:[38,41,36,33],notes:[62,null,65,69,67,null,65,64,60,null,64,67,65,64,62,null]},
 quiz:{name:'Questionable Thinking',bpm:116,wave:'square',bass:[48,56,53,55],notes:[72,79,76,null,73,80,77,null,74,81,78,75,71,null,67,null]},
 sans:{name:'Last Question',bpm:160,wave:'square',bass:[38,36,34,33],notes:[74,74,86,null,81,null,80,79,77,74,77,79,72,72,84,null]}
};
if(!tracks[theme])return;
let context,bus,next=0,beat=0,current='',muted=false;
const key='arcade-music-'+theme;
try{muted=localStorage.getItem(key)==='off'}catch{}
const bar=document.createElement('div');bar.style.cssText='display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0;font:13px system-ui';
const toggle=document.createElement('button');toggle.type='button';toggle.style.cssText='font:inherit;font-weight:700;padding:10px 14px;border:1px solid #718399;border-radius:8px;background:#202d43;color:#fff;cursor:pointer';
const label=document.createElement('span');bar.append(toggle,label);(document.querySelector('main')||document.body).append(bar);
function update(){toggle.textContent=muted?'Music: off':'Music: on';toggle.setAttribute('aria-pressed',String(!muted));label.textContent='♪ '+tracks[current||theme].name}
function unlock(){try{if(!context){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){label.textContent='Music unavailable in this browser';return}context=new Audio();bus=context.createGain();bus.gain.value=0;bus.connect(context.destination)}if(context.state==='suspended')context.resume().catch(()=>{})}catch{}}
function tone(midi,time,duration,volume,wave){if(midi===null)return;const osc=context.createOscillator(),env=context.createGain();osc.type=wave;osc.frequency.value=440*2**((midi-69)/12);env.gain.setValueAtTime(0,time);env.gain.linearRampToValueAtTime(volume,time+.012);env.gain.exponentialRampToValueAtTime(.0001,time+duration);osc.connect(env);env.connect(bus);osc.start(time);osc.stop(time+duration+.02);osc.onended=()=>{osc.disconnect();env.disconnect()}}
function tick(){if(!context||context.state!=='running')return;
 const selected=theme==='quiz'&&window.arcadeMusicBoss?.()?'sans':theme;
 if(current!==selected){current=selected;beat=0;next=context.currentTime+.02;update()}
 const playing=!document.hidden&&!muted&&(window.arcadeMusicPlaying?.()??true)&&!(window.arcadeMusicSoundMuted?.()??false);
 bus.gain.setTargetAtTime(playing ? .55 : 0,context.currentTime,.025);
 if(!playing){next=context.currentTime+.02;return}
 const song=tracks[current],step=60/song.bpm/2;
 if(next<context.currentTime)next=context.currentTime+.02;
 while(next<context.currentTime+.09){const note=song.notes[beat%song.notes.length];tone(note,next,step*.8,.055,song.wave);if(beat%2===0)tone(song.bass[Math.floor(beat/4)%song.bass.length],next,step*1.7,.075,'triangle');if(beat%4===0)tone(32,next,.09,.07,'sine');if((current==='space'||current==='sans')&&beat%2)tone(90,next,.025,.008,'square');beat++;next+=step}
}
toggle.onclick=()=>{muted=!muted;try{localStorage.setItem(key,muted?'off':'on')}catch{}unlock();update();tick()};
document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
document.addEventListener('visibilitychange',tick);window.addEventListener('pagehide',()=>{if(context)context.suspend().catch(()=>{})});window.addEventListener('pageshow',()=>{if(context)context.resume().catch(()=>{})});
update();setInterval(tick,35);
})();

