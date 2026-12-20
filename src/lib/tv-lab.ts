// Each route lists platform centers from the ground up. Pad numbers index the
// left route, then the right route. The final two right ledges hold the keys.
const chambers=[
  {name:'First contact',left:[225,437,225,455],right:[700,655],pads:[2,4,3,5],vault:[895,1085,895],gaps:[]},
  {name:'Switchback',left:[165,355,170,360],right:[680,500,680],pads:[3,5,0,6],vault:[1080,886,1070],gaps:[]},
  {name:'Split floor',left:[320,130,310,115],right:[520,705,525,705],pads:[2,7,1,4],vault:[900,1090,915],gaps:[[385,470]]},
  {name:'Twin towers',left:[135,320,140,325,135],right:[690,515,690,515],pads:[4,8,2,6],vault:[1090,895,1090,900],gaps:[[350,455]]},
  {name:'The furnace',left:[225,420,230,95],right:[710,545,710,545,700],pads:[3,8,1,6],vault:[880,1080,880,1080],gaps:[[280,380],[575,680]]},
  {name:'Cross currents',left:[330,150,340,150,340],right:[520,705,520,705,520],pads:[4,9,1,6],vault:[1070,880,1060,875],gaps:[[220,325],[415,535]]},
  {name:'Relay station',left:[145,330,145,335,150],right:[700,520,700,520,700],pads:[1,6,0,5],relay:[4,9,2,7],vault:[875,1060,875,1060],gaps:[[300,415],[555,665]]},
  {name:'Hot pursuit',left:[300,110,300,110,300],right:[710,520,710,520,710],pads:[2,7,0,5],relay:[9,4,6,1],vault:[1060,875,1060,875,1060],gaps:[[230,345],[440,565]]},
  {name:'Pinpoint',left:[110,305,110,305,110],right:[525,715,525,715,525],pads:[1,6,2,7],relay:[9,4,8,3],vault:[885,1080,885,1080,885],gaps:[[275,400],[555,685],[875,965]]},
  {name:'Overload',left:[310,110,310,110,310],right:[510,710,510,710,510],pads:[2,6,0,7],relay:[4,9,3,8],vault:[1080,880,1080,880,1080],gaps:[[230,360],[425,555],[900,1020]]},
  {name:'Containment breach',left:[110,310,110,310,110],right:[710,510,710,510,710],pads:[2,7,1,6],relay:[9,4,8,3],vault:[875,1075,875,1075,875],gaps:[[260,395],[480,615],[840,975]]}
];

// Shared chamber using the original arcade's Lab Bros scenery and characters.
export function createLab(host:HTMLElement,count:number,picks:number[]=[]) {
  const W=1200,H=640;
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  canvas.setAttribute('aria-label','Lab Bros cooperative chamber');
  host.append(canvas);
  const ctx=canvas.getContext('2d')!;
  const colors=['#56a9e4','#f28980','#ffcf65','#85dc94'];
  const heroes=colors.slice(0,count).map((_,i)=>({x:35+42*i,y:544,vy:0,ground:true,held:false,airJump:true,power:picks[i]??0,active:true,walk:0}));
  let level=0,relay=false,collected=0,open=false,clock=0,previous=0,started=0;
  let platforms:number[][]=[],pads:number[][]=[],keys:number[][]=[];
  const stage=()=>chambers[level];
  function configure(){
    if(level===0){
      platforms=[[0,580,1200],[150,488,155],[360,395,155],[155,303,150],
        [370,210,180],[585,305,130],[640,488,130],[830,485,130],[1010,395,150],[830,300,130]];
      pads=[[225,488],[437,395],[225,303],[455,210],[700,488],[655,305]];
      keys=[[1090,358],[890,260]];
      return;
    }
    const {left,right,vault,gaps}=stage();
    const width=148-level*7;
    const route=(xs:number[])=>xs.map((x,i)=>[x,580-(i+1)*92]);
    pads=[...route(left),...route(right)];
    const climb=route(vault);
    keys=climb.slice(-2).map(([x,y])=>[x,y-36]);
    platforms=[...pads,...climb].map(([x,y])=>[x-width/2,y,width]);
    let edge=0;
    for(const [a,b] of gaps){
      platforms.push([edge,580,a-edge]);
      edge=b;
    }
    platforms.push([edge,580,W-edge]);
  }
  configure();
  const activePads=()=> (relay?stage().relay!:stage().pads).slice(0,team().length).map(i=>pads[i]);
  function patrols(){
    const t=(clock-started)*(1.5+level*.09);
    const orbs=[[515+Math.sin(t)*110,545]];
    if(level>=3)orbs.push([965+Math.sin(t*.85)*120,545]);
    if(level>=5)orbs.push([410+Math.sin(t)*55,320+Math.cos(t)*105]);
    if(level>=7)orbs.push([974+Math.sin(t)*33,285+Math.cos(t)*115]);
    if(level>=9)orbs.push([410+Math.sin(t)*55,180+Math.sin(t)*60]);
    return orbs;
  }
  function respawn(p:typeof heroes[number],i:number){
    Object.assign(p,{x:35+42*i,y:544,vy:0,ground:true,airJump:true,walk:0});
  }
  const team=()=>heroes.filter(p=>p.active);
  const on=(x:number,y:number)=>team().some(p=>Math.abs(p.y+36-y)<2&&Math.abs(p.x+13-x)<32);
  const exited=(p:typeof heroes[number])=>p.x>1080&&p.y>520;
  function round(x:number,y:number,w:number,h:number,r:number,color:string){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function draw(){
    ctx.textAlign='left';
    ctx.fillStyle='#203545';
    ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='#81d5e415';
    ctx.lineWidth=1;for(let x=0;x<W;x+=60)for(let y=0;y<H;y+=60)ctx.strokeRect(x,y,60,60);
    ctx.fillStyle='#101d2e';
    ctx.fillRect(0,50,W,16);
    ctx.fillRect(0,190,W,10);for(let x=65;x<W;x+=240){ctx.fillStyle='#7ce6f0';
    ctx.fillRect(x,28,135,6);round(x,92,130,75,7,'#0a2030');
    ctx.strokeStyle='#5696ae';
    ctx.strokeRect(x,92,130,75);
    ctx.fillStyle='#7ae4ca';
    ctx.font='12px monospace';
    ctx.fillText('LAB '+String(level+1).padStart(2,'0'),x+12,115);for(let j=0;j<5;j++)ctx.fillRect(x+12+j*20,150,8,Math.sin(clock*2+j)*8-16)}for(let x=105;x<W;x+=290){round(x,245,60,130,12,'#294c60');round(x+6,251,48,116,10,'#60d6bb22');
    ctx.strokeStyle='#5ba1ad';
    ctx.strokeRect(x,245,60,130);
    ctx.fillStyle='#75f4cc';
    ctx.beginPath();
    ctx.arc(x+30,308,15+Math.sin(clock*2+x)*3,0,7);
    ctx.fill();
    ctx.fillStyle='#183244';
    ctx.fillRect(x-9,365,78,17)}ctx.fillStyle='#b6dee8';
    ctx.font='bold 13px monospace';
    for(const [a,b] of stage().gaps){
      round(a,580,b-a,60,0,'#ee685e');
      for(let x=a+4;x<b-10;x+=15){
        ctx.fillStyle='#ffce76';ctx.beginPath();ctx.moveTo(x,610);
        ctx.lineTo(x+6,585+Math.sin(clock*6+x)*5);ctx.lineTo(x+12,610);ctx.fill();
      }
    }
    for(const [x,y,w] of platforms){
      round(x,y,w,y===580?60:26,4,'#4a6574');
      ctx.fillStyle='#99d5df';
    ctx.fillRect(x,y,w,7);
      ctx.fillStyle='#ffffff15';
      for(let j=x+12;j<x+w-8;j+=28)ctx.fillRect(j,y+16,15,7);
    }
    ctx.textAlign='center';
    round(1090,493,78,87,8,collected===3?'#3d9e91':'#666b8a');
    for(let y=500;y<575;y+=15)round(1095,y,8,8,1,'#ffffff88');
    ctx.font='bold 14px system-ui';
    ctx.fillStyle='white';
    ctx.fillText('EXIT',1133,518);
    if(!open){
      round(790,0,18,580,3,'#8c739d');
      for(let y=5;y<580;y+=30)round(791,y,16,5,1,'#ead7ff');
    }
    activePads().forEach(([x,y],i)=>{
      round(x-22,y-7,44,7,3,open||on(x,y)?'#51d7ae':'#eab75d');
      ctx.fillStyle='white';
    ctx.fillText(open?'\u2713':String(i+1),x,y-15);
    });
    keys.forEach(([x,y],i)=>{
      if(collected&(1<<i))return;
      ctx.strokeStyle='#fff0a8';
    ctx.lineWidth=5;
    ctx.beginPath();
    ctx.arc(x-7,y,8,0,7);
    ctx.stroke();
      ctx.fillStyle='#e6aa43';
    ctx.fillRect(x,y-3,23,6);
    ctx.fillRect(x+16,y,5,10);
    });
    for(const [x,y] of patrols()){
      round(x-23,y-23,46,46,23,'#ec587a33');
      round(x-14,y-14,28,28,14,'#ed5974');
    }
    heroes.forEach((p,i)=>{
      if(!p.active)return;
      if(p.power===3){
        ctx.strokeStyle='#9aedff';ctx.lineWidth=2;ctx.beginPath();
        ctx.ellipse(p.x+13,p.y+18,24,30,0,0,7);ctx.stroke();
      }
      const color=colors[i],walking=p.walk;
      ctx.fillStyle='#0002';
    ctx.beginPath();
    ctx.ellipse(p.x+13,p.y+37,18,4,0,0,7);
    ctx.fill();round(p.x,p.y,26,36,6,color);
    ctx.fillStyle=['#3784bb','#c95e67','#ae812e','#448459'][i];
    ctx.fillRect(p.x+2,p.y+28,8,9+walking);
    ctx.fillRect(p.x+16,p.y+28,8,9-walking);
    ctx.fillStyle='#edf5f5';
    ctx.fillRect(p.x+3,p.y+22,20,9);
    ctx.fillStyle=color;
    ctx.fillRect(p.x+11,p.y+22,4,9);round(p.x+3,p.y+5,20,15,4,'#fff1db');
    ctx.fillStyle='#303048';
    ctx.fillRect(p.x+7,p.y+10,3,4);
    ctx.fillRect(p.x+17,p.y+10,3,4);
    ctx.fillStyle='#203545';
    ctx.font='bold 10px system-ui';
    ctx.fillText(String(i+1),p.x+13,p.y+28);
    const boots=['#bca1ff','#a6f08c','#ffda77','#9aedff'][p.power];
    round(p.x-2,p.y+33,12,5,2,boots);
    round(p.x+16,p.y+33,12,5,2,boots);
    });
    round(20,10,650,36,6,'#101d2e');
    ctx.fillStyle='#b6dee8';ctx.font='bold 16px monospace';
    const goal=open?'Gate open':stage().relay?'Switches '+(relay?'2/2':'1/2'):'Hold the pads';
    ctx.fillText('LAB '+(level+1)+'/'+chambers.length+'   '+stage().name+'   '+goal,345,34);
    round(860,10,310,36,6,'#101d2e');
    ctx.fillStyle='#b6dee8';
    ctx.font='bold 16px monospace';
    ctx.fillText('KEYS '+((collected&1)+(collected>>1))+'/2    EXIT '+team().filter(exited).length+'/'+team().length,1015,34);
  }
  return {
    preview:draw,
    resetClock(){previous=0;},
    drop(i:number){heroes[i].active=false;},
    snapshot(){return [clock,Number(open),collected,level,Number(relay),started,heroes.map(p=>[p.x,p.y,p.walk,Number(p.active)])];},
    display(data:unknown){
      if(!Array.isArray(data))return;
      const [t,g,k,index,phase,start,rows]=data;
      if(!Number.isInteger(index)||index<0||index>=chambers.length||!Number.isFinite(start))return;
      if(!Number.isFinite(t)||!Number.isInteger(k)||!Array.isArray(rows)||rows.length!==count||
         !rows.every(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)))return;
      if(index!==level){level=index;configure();}
      started=start;relay=phase===1;
      clock=t;open=g===1;collected=k;
      heroes.forEach((p,i)=>{[p.x,p.y,p.walk]=rows[i];p.active=rows[i][3]===1;});
      draw();
    },
    frame(inputs:{keys:string[],action:boolean}[]){
      const now=performance.now(),dt=previous?Math.min(.05,(now-previous)/1000):1/60;
      previous=now;clock+=dt;
      const orbs=patrols();
      heroes.forEach((p,i)=>{
        if(!p.active)return;
        const held=(key:string)=>inputs[i].keys.includes('Arrow'+key);
        const dx=Number(held('Right'))-Number(held('Left'));
        const jump=(held('Up')&&!p.held)||inputs[i].action;
        if(jump&&(p.ground||(p.power===0&&p.airJump))){
          if(!p.ground)p.airJump=false;
          p.vy=!p.ground?-555:p.power===1?-755:-620;
          p.ground=false;
        }
        p.held=held('Up');
        p.x=Math.max(0,Math.min(open?1174:764,p.x+dx*(p.power===2?340:255)*dt));
        p.walk=dx&&p.ground?Math.sin(clock*15)*2:0;
        const foot=p.y+36;
        p.vy+=1400*dt;p.y+=p.vy*dt;p.ground=false;
        if(p.y<0){p.y=0;p.vy=0;}
        for(const [x,y,w] of platforms){
          if(p.x+26>x&&p.x<x+w&&foot<=y&&p.y+36>=y){
            p.y=y-36;p.vy=0;p.ground=true;p.airJump=true;
          }
        }
        if(p.y>544 || (p.power!==3&&orbs.some(([x,y])=>Math.hypot(p.x+13-x,p.y+18-y)<26))){
          respawn(p,i);
        }
        keys.forEach(([x,y],j)=>{if(Math.hypot(p.x+13-x,p.y+18-y)<31)collected|=1<<j;});
      });
      if(!open&&activePads().every(([x,y])=>on(x,y))){
        if(stage().relay&&!relay)relay=true;
        else open=true;
      }
      if(collected===3&&team().every(exited)){
        if(level===chambers.length-1){
          draw();
          return 'All '+chambers.length+' labs cleared in '+clock.toFixed(1)+' s!';
        }
        level++;started=clock;relay=open=false;collected=0;
        configure();
        heroes.forEach(respawn);
      }
      draw();
    }
  };
}
