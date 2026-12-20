import { createGame, games, type Mode } from './tv-games';

type Program = { mode: Mode; picks: number[]; frame: unknown };
let local: Program | undefined;
let remote: Program | undefined;
let viewer: ReturnType<typeof createGame> | undefined;
let channel = '';
let displayed: Program | undefined;
const player = document.createElement('div');
const screen = document.createElement('canvas');
screen.width = 960;
screen.height = 540;
const ctx = screen.getContext('2d')!;
const stars = Array.from({length:360},()=>[Math.random()*960,Math.random()*540,Math.random()*1.4+.25]);
const planets = [
  ['#b5a69a',4,5],['#f2b765',7,8],['#3ea9f7',8,12],['#ef8051',6,17],
  ['#e1aa7c',20,26],['#ebd298',16,34],['#73d6df',11,44],['#4989fa',10,55]
] as const;

function solar(t:number){
  const sky=ctx.createRadialGradient(480,270,20,480,270,490);
  sky.addColorStop(0,'#34203c');sky.addColorStop(.45,'#101934');sky.addColorStop(1,'#030819');
  ctx.fillStyle=sky;ctx.fillRect(0,0,960,540);
  ctx.fillStyle='#bad8ff';
  for(const [x,y,r] of stars)ctx.fillRect(x,y,r,r);
  ctx.save();ctx.translate(480,270);ctx.rotate(-.12);
  ctx.lineWidth=1.5;
  planets.forEach((_,i)=>{
    const a=84+i*51;
    ctx.strokeStyle='#77b6ec55';ctx.beginPath();ctx.ellipse(0,0,a,a*.48,0,0,Math.PI*2);ctx.stroke();
  });
  const glow=ctx.createRadialGradient(0,0,22,0,0,114);
  glow.addColorStop(0,'#fff6a9');glow.addColorStop(.24,'#ff9523bb');glow.addColorStop(1,'#ff632000');
  ctx.fillStyle=glow;ctx.fillRect(-114,-114,228,228);
  ctx.fillStyle='#ffe7a1';ctx.beginPath();ctx.arc(0,0,35+Math.sin(t*2),0,7);ctx.fill();
  planets.forEach(([color,r,period],i)=>{
    const a=84+i*51,angle=t*Math.PI*2/period+i*2.4;
    const x=a*Math.cos(angle),y=.48*a*Math.sin(angle);
    ctx.save();ctx.translate(x,y);
    const surface=ctx.createRadialGradient(-r*.45*Math.cos(angle),-r*.45*Math.sin(angle),0,0,0,r);
    surface.addColorStop(0,'white');surface.addColorStop(.45,color);surface.addColorStop(1,'#162037');
    ctx.fillStyle=surface;ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fill();
    if(i===5){
      ctx.strokeStyle='#f8d594';ctx.lineWidth=4;
      ctx.beginPath();ctx.ellipse(0,0,31,7,-.35,0,Math.PI*2);ctx.stroke();
    }
    if(i===2){
      ctx.fillStyle='#e6efff';ctx.beginPath();ctx.arc(Math.cos(t*2)*16,Math.sin(t*2)*12,2,0,7);ctx.fill();
    }
    ctx.restore();
  });
  ctx.restore();
  ctx.font='bold 18px monospace';ctx.fillStyle='#a4e9ff';ctx.textAlign='left';
  ctx.fillText('SOL  /  08 PLANETS',30,42);
}

export function showBroadcast(program?:Program){
  remote=program;
  if(!program){viewer=undefined;displayed=undefined;player.replaceChildren();}
}
export function publishLocal(program?:Program){
  local=program;
}
export function localBroadcast(){return local;}

let lastDraw=-Infinity;
export function television(){
  const now=performance.now();
  if(now-lastDraw<45)return screen;
  lastDraw=now;
  const program=remote??local;
  if(!program){
    solar(Date.now()/1000);
  }else if(displayed!==program){
    const id=program.mode+'-'+program.picks.join('');
    if(!viewer||channel!==id){
      player.replaceChildren();
      viewer=createGame(player,program.mode,program.picks.length,0,program.picks);
      channel=id;
    }
    viewer.display(program.frame);
    displayed=program;
    const source=player.querySelector('canvas')!;
    const scale=Math.min(screen.width/source.width,screen.height/source.height);
    ctx.fillStyle='#030819';ctx.fillRect(0,0,960,540);
    ctx.drawImage(source,(960-source.width*scale)/2,(540-source.height*scale)/2,source.width*scale,source.height*scale);
  }
  return screen;
}

export function setupWatch(release:()=>void){
  const dialog=document.querySelector<HTMLDialogElement>('#watch-tv')!;
  const title=dialog.querySelector('strong')!;
  dialog.append(screen);
  let animation=0;
  function refresh(){
    const program=remote??local;
    const name=program?'Live / '+games[program.mode].name:'Solar system';
    if(title.textContent!==name)title.textContent=name;
    television();
    animation=requestAnimationFrame(refresh);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-watch-tv]').forEach(button=>{
    button.onclick=()=>{
      if(dialog.open)return;
      release();
      dialog.showModal();
      refresh();
    };
  });
  dialog.addEventListener('close',()=>cancelAnimationFrame(animation));
}
