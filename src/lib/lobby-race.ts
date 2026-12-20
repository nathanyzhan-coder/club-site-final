import type { DataConnection } from 'peerjs';
import { createGame, games, picker, type Mode } from './tv-games';
import { localBroadcast, showBroadcast } from './television';

const arrows = ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
const keys = [...arrows,'KeyW','KeyA','KeyS','KeyD'];
type Packet = { picks?:unknown; pick?:unknown; mode?:unknown; type?:unknown; slot?:unknown; count?:unknown; running?:unknown;
  mask?:unknown; action?:unknown; frame?:unknown; result?:unknown };

export function setupRace(links:Map<string,DataConnection>, hosting:()=>boolean, enter:()=>void) {
  const dialog = document.querySelector<HTMLDialogElement>('#race')!;
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-race]');
  const start = dialog.querySelector<HTMLButtonElement>('#race-start')!;
  const selector = dialog.querySelector<HTMLSelectElement>('#lobby-mode')!;
  const title = dialog.querySelector<HTMLElement>('#lobby-title')!;
  let mode:Mode=1;
  const picksByPeer=new Map<string,number>();
  const options=document.createElement('span');
  title.after(options);
  let selections:number[]=[];
  function choose(value:number){
    if(running)return;
    if(hosting()){
      picksByPeer.set('',value);
      sync();
    }else send(host(),'pick',{pick:value});
  }
  function showPicker(){
    options.replaceChildren();
    if(!running&&mode!==1)options.append(picker(mode,seat,selections[seat-1]??0,choose));
  }
  selector.onchange=()=>{
    if (!hosting() || running) return;
    picksByPeer.clear();
    mode=Number(selector.value) as Mode;
    sync();
  };
  const status = dialog.querySelector('p')!;
  const road = dialog.querySelector<HTMLElement>('.road')!;
  const footer=dialog.querySelector('footer')!;
  const standardControls=footer.textContent;
  let attackTap=false;
  const held = new Set<string>();
  const inputs = new Map<string,{mask:number,action:boolean,tap:boolean,at:number}>();
  let guests:string[] = [];
  let game:ReturnType<typeof createGame> | undefined;
  let running=false, active=false, pending=false, action=false, padHeld=false;
  let animation=0, lastSend=0, lastMask=-1, seat=0;
  const host = () => links.values().next().value;
  // Full snapshots allow spectators to tune in without taking a controller slot.
  let wasLive=false;
  window.setInterval(()=>{
    if(!hosting()||!links.size)return;
    const playing=running&&game;
    const program=playing?{mode,picks:selections,frame:playing.snapshot()}:localBroadcast();
    if(!program&&!wasLive)return;
    wasLive=!!program;
    for(const [id,link] of links){
      if(playing&&guests.includes(id))continue;
      if(!program||link.bufferSize<2)send(link,'tv',program??{});
    }
  },80);
  function send(link:DataConnection|undefined,type:string,fields:Packet={}) {
    if (link?.open) link.send({kind:'race',type,mode,...fields});
  }
  function offer(enabled:boolean, text:string) {
    buttons.forEach(b=>{ b.hidden=false; b.disabled=!enabled; b.textContent=text; });
  }
  function advertise(link:DataConnection) {
    send(link,'offer',{count:active ? guests.length+1 : 0,running});
  }
  function show() {
    enter();
    active=true;
    pending=false;
    dialog.showModal();
  }
  function prepare(slot:number,count:number,playing:boolean) {
    showBroadcast();
    cancelAnimationFrame(animation);
    selector.hidden=!hosting() || playing;
    selector.value=String(mode);
    title.textContent=games[mode].name;
    footer.textContent=mode===4?'Move with WASD or arrows. Hold Space or controller X to attack. E or A uses your ability.':standardControls;
    attackTap=false;
    seat=slot;
    running=playing;
    held.clear();
    inputs.clear();
    action=false;
    lastMask=-1;
    lastSend=0;
    start.hidden=!hosting() || running;
    start.disabled=count<2;
    status.textContent='You are P'+slot+' · '+count+'/4 players · '+(running ? games[mode].tip
      : hosting() ? 'Friends can join from Multiplayer.' : 'Waiting for the host to start.');
    road.replaceChildren();
    showPicker();
    game=createGame(road,mode,count,slot,selections);
    game.preview();
    if (playing) animation=requestAnimationFrame(tick);
  }
  function sync(playing=false) {
    const count=guests.length+1;
    selections=['',...guests].map(id=>picksByPeer.get(id)??0);
    prepare(1,count,playing);
    guests.forEach((id,i)=>send(links.get(id),'seat',{slot:i+2,count,running,picks:selections}));
    links.forEach(advertise);
  }
  function finish(result:string) {
    running=false;
    showPicker();
    cancelAnimationFrame(animation);
    status.textContent='You are P'+seat+' · '+result;
    if (hosting()) {
      guests=guests.filter(Boolean);
      selector.hidden=false;
      start.textContent='Rematch';
      start.hidden=false;
      start.disabled=!guests.length;
      links.forEach(advertise);
    }
  }
  function tick(now:number) {
    if (!running || !game) return;
    const pad=Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
    const x=pad?.axes[0] ?? 0, y=pad?.axes[1] ?? 0;
    const axes=[y<-.4,x<-.4,y>.4,x>.4];
    let mask=0;
    for (let i=0;i<4;i++) {
      if (held.has(keys[i]) || held.has(keys[i+4]) || axes[i] ||
          pad?.buttons[[12,14,13,15][i]]?.pressed) mask |= 1<<i;
    }
    if(mode===4&&(attackTap||held.has('Space')||pad?.buttons[2]?.pressed))mask|=16;
    attackTap=false;
    const button=!!pad?.buttons[0]?.pressed;
    action ||= button && !padHeld;
    padHeld=button;
    if (hosting()) {
      const controls=(bits:number,action:boolean)=>({attack:!!(bits&16),keys:arrows.filter((_,i)=>bits & (1<<i)),action});
      const players=[controls(mask,action),...guests.map(id=>{
        const input=inputs.get(id);
        if (!input || now-input.at>400) return controls(0,false);
        const move=controls(input.mask|(input.tap?16:0),input.action);
        input.action=false;
        input.tap=false;
        return move;
      })];
      const result=game.frame(players);
      if (result || now-lastSend>=32) {
        const frame=game.snapshot();
        for (const id of guests) {
          const link=links.get(id);
          if (link && (result || link.bufferSize<3)) send(link,'frame',{frame,result:result ?? ''});
        }
        lastSend=now;
      }
      if (result) return finish(result);
    } else if (mask!==lastMask || action || now-lastSend>120) {
      send(host(),'input',{mask,action});
      lastMask=mask;
      lastSend=now;
    }
    action=false;
    animation=requestAnimationFrame(tick);
  }
  function remove(id:string) {
    const index=guests.indexOf(id);
    if (index<0) return;
    inputs.delete(id);
    picksByPeer.delete(id);
    if (running) {
      guests[index]='';
      game?.drop(index+1);
    } else {
      guests.splice(index,1);
      sync();
    }
  }
  function clear() {
    active=running=pending=false;
    cancelAnimationFrame(animation);
    guests=[];
    picksByPeer.clear();
    inputs.clear();
    held.clear();
    game=undefined;
    road.replaceChildren();
    dialog.close();
  }
  dialog.addEventListener('close',()=>{
    if (!active || dialog.open) return;
    clear();
    if (hosting()) links.forEach(advertise);
    else send(host(),'leave');
  });
  dialog.addEventListener('keydown',e=>{
    if (!running || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode===4&&e.code==='Space') {
      held.add(e.code);
      if(!e.repeat)attackTap=true;
    } else if (keys.includes(e.code)) held.add(e.code);
    else if (e.code==='KeyE' && !e.repeat) action=true;
    else return;
    e.preventDefault();
  });
  dialog.addEventListener('keyup',e=>held.delete(e.code));
  window.addEventListener('blur',()=>{ held.clear(); action=false; attackTap=false; });
  start.onclick=()=>{ if (hosting() && guests.length && !running) sync(true); };
  buttons.forEach(b=>b.onclick=()=>{
    if (hosting()) {
      show();
      start.textContent='Start game';
      sync();
    } else {
      pending=true;
      offer(false,'Joining game…');
      send(host(),'join');
    }
  });
  return {
    connected(link?:DataConnection) {
      if (hosting()) {
        offer(true,'Host lobby game');
        if (link) advertise(link);
      } else offer(false,'Waiting for lobby game');
    },
    disconnect() {
      showBroadcast();
      wasLive=false;
      clear();
      buttons.forEach(b=>b.hidden=true);
    },
    remove,
    receive(id:string,value:object) {
      const p=value as Packet;
      if (hosting()) {
        if(p.type==='pick' && !running && guests.includes(id) && p.mode===mode &&
            typeof p.pick==='number' && Number.isInteger(p.pick) && p.pick>=0 && p.pick<4){
          picksByPeer.set(id,p.pick);
          sync();
        } else if (p.type==='join') {
          if (!active || running || guests.length>=3 || guests.includes(id)) {
            send(links.get(id),'declined');
            advertise(links.get(id)!);
            return;
          }
          guests.push(id);
          sync();
        } else if (p.type==='leave') remove(id);
        else if (p.type==='input' && running && guests.includes(id) &&
            typeof p.mask==='number' && Number.isInteger(p.mask) && p.mask>=0 && p.mask<=31) {
          inputs.set(id,{mask:p.mask,tap:!!(p.mask&16)||!!inputs.get(id)?.tap,action:p.action===true || !!inputs.get(id)?.action,at:performance.now()});
        }
        return;
      }
      if(p.type==='tv'){
        if(!p.frame){showBroadcast();return;}
        if(!running&&(p.mode===1||p.mode===2||p.mode===4)&&Array.isArray(p.frame)&&
          Array.isArray(p.picks)&&p.picks.length>=2&&p.picks.length<=4&&
          p.picks.every(n=>Number.isInteger(n)&&n>=0&&n<4)){
          showBroadcast({mode:p.mode,picks:p.picks,frame:p.frame});
        }
        return;
      }
      if (p.type==='seat' && (p.mode===1 || p.mode===2 || p.mode===4)) mode=p.mode;
      if (p.type==='declined') pending=false;
      if (p.type==='offer' && typeof p.count==='number') {
        if (!p.count) clear();
        offer(!pending && p.count>0 && p.count<4 && !p.running,
          !p.count ? 'Waiting for lobby game' : p.running ? 'Game in progress' :
          p.count>=4 ? 'Game full' : 'Join '+games[p.mode===2||p.mode===4?p.mode:1].name+' \u00b7 '+p.count+'/4');
      } else if (p.type==='seat' && (pending || active) &&
          typeof p.slot==='number' && typeof p.count==='number' && Number.isInteger(p.slot) &&
          Number.isInteger(p.count) && p.slot>=2 && p.slot<=p.count && p.count<=4) {
        if(!Array.isArray(p.picks)||p.picks.length!==p.count||
           !p.picks.every(n=>Number.isInteger(n)&&n>=0&&n<4))return;
        selections=p.picks;
        if (!active) show();
        prepare(p.slot,p.count,p.running===true);
      } else if (p.type==='frame' && running && active) {
        game?.display(p.frame);
        if (typeof p.result==='string' && p.result.length>0 && p.result.length<100) finish(p.result);
      }
    }
  };
}
