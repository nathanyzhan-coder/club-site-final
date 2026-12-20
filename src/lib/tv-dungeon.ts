type Point={x:number,y:number};
type Room={cx:number,cy:number,w:number,h:number,visited:boolean};
type Item=Point & {potion?:boolean};
type Floor={mimic:Point,chests:Point[],rooms:Room[],start:Point,exit:Point,keySpot:Point,width:number,height:number,seen:Set<number>,field:Int16Array|null,fieldClock:number};
type Context=CanvasRenderingContext2D;
type Monster=Point & {kind:string,hp:number,maxHp:number,healedUntil?:number,clock:number,angle?:number};
declare const DungeonMap:{
  create(floor:number,random:()=>number):Floor;
  draw(ctx:Context,map:Floor,camera:Point,hue:number,time:number,w:number,h:number):void;
  minimap(ctx:Context,map:Floor,hero:Point,w:number):void;
  heroSprite(ctx:Context,kind:string,player:Point,time:number):void;
  enemySprite(ctx:Context,kind:string,x:number,y:number,hue:number,floor:number,time:number):void;
  move(map:Floor,body:Point,dx:number,dy:number,r?:number):void;
  explore(map:Floor,x:number,y:number):void;
  field(map:Floor,target:Point,dt:number):void;
  clearLine(map:Floor,x:number,y:number,a:number,b:number):boolean;
  tile(map:Floor,x:number,y:number):boolean;
  pursue(map:Floor,e:Monster,p:Point,amount:number):void;
  healEnemies(map:Floor,monsters:Monster[],dt:number,time:number):void;
  healEffect(ctx:Context,e:Monster,time:number):void;
  dropLoot(loot:Item[],e:Monster):void;
  rewards(map:Floor,p:Point & {hp:number},opened:number,loot:Item[],coins:(n:number)=>void):number;
  drawRewards(ctx:Context,map:Floor,opened:number,loot:Item[],time:number):void;
  specialMove(map:Floor,e:Monster,p:Point,dt:number,dist:number,visible:boolean):boolean;
};
const hues=[115,35,190,275,350,165,48,235,15,315];
const names=['Moss Crypt','Amber Vault','Frost Tomb','Violet Catacombs','Crimson Keep','Sunken Ruins','Golden Sanctum','Shadow Prison','Ember Fortress','Dragon Throne'];
const kinds=['slime','chest','skeleton','bat','guard','mimic','dragon','healer'];
const colors=['#58eaff','#ff8198','#ffd454','#9afe89'];
const classes=['knight','wizard','archer','healer'];
const abilities=['Shield','Fireball','Volley','Heal'];
const faces=['up','left','down','right'];
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);

export function createDungeon(host:HTMLElement,count:number,seat:number,picks:number[]=[]){
  const canvas=document.createElement('canvas');
  const W=900,H=600;
  canvas.width=W;canvas.height=H;
  canvas.setAttribute('aria-label','Dungeon Escape');
  host.append(canvas);
  const ctx=canvas.getContext('2d')!;
  const heroes=colors.slice(0,count).map((color,i)=>({
    color,i,role:picks[i]??0,x:0,y:0,hp:5,shield:0,cool:0,slash:0,angle:0,facing:'down',moving:false,
    field:null as Int16Array|null,fieldClock:0,connected:true
  }));
  type Hero=typeof heroes[number];
  let seed=0,floor=1,time=0,previous=0,coins=0,hasKey=false,opened=0;
  let dungeon:Floor;
  let monsters:Monster[]=[],loot:Item[]=[],shots:(Point & {vx:number,vy:number,life:number})[]=[];
  let spells:(Point & {vx:number,vy:number,life:number,role:number,target?:Monster,damage:number})[]=[];
  const alive=()=>heroes.filter(p=>p.hp>0);
  const visible=(a:Point,b:Point)=>DungeonMap.clearLine(dungeon,a.x,a.y,b.x,b.y);
  function generate(id:number,level:number){
    seed=id;floor=level;
    // Rebuild the same rooms on each client without sending a tile grid every frame.
    let state=id;
    dungeon=DungeonMap.create(level,()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296));
  }
  function load(level:number){
    generate(Math.floor(Math.random()*2147483647),level);
    monsters=[];shots=[];spells=[];loot=[];hasKey=false;opened=0;
    heroes.forEach(p=>{
      p.x=dungeon.start.x+(p.i%2?48:-48);
      p.y=dungeon.start.y+(count===2?0:p.i<2?-46:46);
      p.hp=p.connected?5:0;
      p.field=null;p.fieldClock=0;p.shield=time+1;p.cool=0;
    });
    function spawn(kind:string,x:number,y:number){
      const hp=kind==='dragon'?30:kind==='chest'?4:kind==='guard'?3:kind==='bat'?1:2;
      monsters.push({kind,x,y,hp,maxHp:hp,clock:1});
    }
    spawn('chest',dungeon.mimic.x,dungeon.mimic.y);
    const rooms=[1,2,3,5,6,7,8];
    for(let i=0;i<7+Math.floor(level/2);i++){
      const room=dungeon.rooms[rooms[i%rooms.length]];
      const kind=level===10&&i===6?'dragon':['slime','guard','skeleton','bat','guard','slime','skeleton'][i%7];
      spawn(kind,room.cx+(i>=7?90:0),room.cy+(i>=7?60:0));
      if(i===1||(level>=5&&i===4))spawn('healer',room.cx-80,room.cy+55);
    }
  }
  load(1);
  function hurt(p:Hero){
    if(p.shield>time||!p.hp)return;
    p.hp--;p.shield=time+1;
  }
  function collect(p:Hero,n:number){
    coins+=n;
    if(coins%10<n)p.hp=Math.min(5,p.hp+1);
  }
  function strike(e:Monster,damage=1){
    e.hp-=damage;
    if(e.hp<=0)DungeonMap.dropLoot(loot,e);
  }
  function aim(p:Hero,target?:Monster){
    if(target)return Math.atan2(target.y-p.y,target.x-p.x);
    return [-Math.PI/2,Math.PI,Math.PI/2,0][faces.indexOf(p.facing)];
  }
  function shoot(p:Hero,target:Monster|undefined,special:boolean){
    const angle=aim(p,target);
    const spread=p.role===2?(special?3:1):0;
    for(let i=-spread;i<=spread;i++){
      const a=angle+i*.14;
      spells.push({x:p.x,y:p.y,vx:Math.cos(a)*420,vy:Math.sin(a)*420,
        life:1.4,role:p.role,target:p.role===1?target:undefined,damage:special?3:1});
    }
  }
  function update(dt:number,inputs:{keys:string[],action:boolean,attack?:boolean}[]){
    time+=dt;
    for(const p of alive()){
      const input=inputs[p.i];

      const key=(s:string)=>Number(input.keys.includes('Arrow'+s));
      const dx=key('Right')-key('Left'),dy=key('Down')-key('Up');
      const speed=225*dt/(Math.hypot(dx,dy)||1);
      DungeonMap.move(dungeon,p,dx*speed,dy*speed);
      p.moving=!!(dx||dy);
      if(p.moving)p.facing=dx?(dx>0?'right':'left'):(dy>0?'down':'up');
      dungeon.field=p.field;dungeon.fieldClock=p.fieldClock;
      DungeonMap.field(dungeon,p,dt);
      p.field=dungeon.field;p.fieldClock=dungeon.fieldClock;
      const range=[85,380,425,230][p.role];
      const enemy=monsters.filter(e=>e.hp>0&&e.kind!=='chest'&&distance(p,e)<range&&visible(p,e))
        .sort((a,b)=>distance(p,a)-distance(p,b))[0];
      if(input.action&&p.cool<=time){
        if(p.role===0)p.shield=time+2;
        else if(p.role===3){
          for(const ally of alive())ally.hp=Math.min(5,ally.hp+2);
        }else shoot(p,enemy,true);
        p.cool=time+6;
      }
      if((input.attack||enemy)&&p.slash<=time){
        p.angle=aim(p,enemy);
        p.slash=time+[.36,.62,.75,.8][p.role];
        if(p.role===0){if(enemy)strike(enemy);}
        else shoot(p,enemy,false);
      }
      opened=DungeonMap.rewards(dungeon,p,opened,loot,n=>collect(p,n));
    }
    spells=spells.filter(s=>{
      if(s.target&&s.target.hp>0){
        const a=Math.atan2(s.target.y-s.y,s.target.x-s.x);
        s.vx=Math.cos(a)*420;s.vy=Math.sin(a)*420;
      }
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      if(s.life<=0||!DungeonMap.tile(dungeon,s.x,s.y))return false;
      const hit=monsters.find(e=>e.hp>0&&e.kind!=='chest'&&distance(s,e)<23);
      if(hit)strike(hit,s.damage);
      return !hit;
    });
    monsters=monsters.filter(e=>e.hp>0);
    DungeonMap.healEnemies(dungeon,monsters,dt,time);
    for(const e of monsters){
      const p=alive().sort((a,b)=>distance(e,a)-distance(e,b))[0];
      if(!p)break;
      const d=distance(e,p);
      if(d>650)continue;
      dungeon.field=p.field;
      const seen=visible(e,p);
      if(!DungeonMap.specialMove(dungeon,e,p,dt,d,seen)){
        const ranged=e.kind==='skeleton'||e.kind==='dragon';
        if(!ranged||d>220||!seen)DungeonMap.pursue(dungeon,e,p,dt*(e.kind==='guard'?48:57));
        e.clock-=dt;
        if(ranged&&seen&&e.clock<=0){
          const spread=e.kind==='dragon'?3:0;
          for(let i=-spread;i<=spread;i++){
            const a=Math.atan2(p.y-e.y,p.x-e.x)+i*.16;
            shots.push({x:e.x,y:e.y,vx:Math.cos(a)*190,vy:Math.sin(a)*190,life:4});
          }
          e.clock=2;
        }
      }
      if(d<(e.kind==='dragon'?55:32))hurt(p);
    }
    shots=shots.filter(s=>{
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      if(s.life<=0||!DungeonMap.tile(dungeon,s.x,s.y))return false;
      const hit=alive().find(p=>distance(p,s)<18);
      if(hit)hurt(hit);
      return !hit;
    });
    const team=alive();
    if(!team.length)return 'Your adventure ends. Try a rematch!';
    if(!monsters.length&&team.some(p=>distance(p,dungeon.keySpot)<32))hasKey=true;
    if(hasKey&&team.every(p=>distance(p,dungeon.exit)<60)){
      if(floor===10)return 'You escaped! The dragon is defeated.';
      load(floor+1);
    }
  }
  function draw(){
    const team=alive();
    const focus=team.find(p=>p.i===seat-1)??team[0]??heroes[0];
    for(const p of team)DungeonMap.explore(dungeon,p.x,p.y);
    // Local players share a camera. Online players can explore independently.
    const group=seat||!team.length?[focus]:team;
    const xs=group.map(p=>p.x),ys=group.map(p=>p.y);
    const scale=Math.min(1,W/(Math.max(...xs)-Math.min(...xs)+300),H/(Math.max(...ys)-Math.min(...ys)+260));
    const w=W/scale,h=H/scale;
    function origin(values:number[],size:number,max:number){
      if(size>=max)return (max-size)/2;
      return Math.max(0,Math.min(max-size,(Math.min(...values)+Math.max(...values)-size)/2));
    }
    const camera={x:origin(xs,w,dungeon.width),y:origin(ys,h,dungeon.height)};
    const hue=hues[floor-1];
    ctx.save();ctx.scale(scale,scale);
    DungeonMap.draw(ctx,dungeon,camera,hue,time,w,h);
    ctx.translate(-camera.x,-camera.y);
    const rect=(x:number,y:number,w:number,h:number,c:string)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    const circle=(p:Point,r:number,c:string)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.fill();};
    const label=(s:string,x:number,y:number,c='white')=>{ctx.fillStyle=c;ctx.textAlign='center';ctx.font='bold 14px system-ui';ctx.fillText(s,x,y);};
    const door=dungeon.exit;
    rect(door.x-18,door.y-38,36,76,hasKey?'#8fffc4':'#312639');
    ctx.strokeStyle=hasKey?'#bbffda':'#947d97';ctx.lineWidth=3;ctx.strokeRect(door.x-18,door.y-38,36,76);
    label(hasKey?'EXIT':'LOCKED',door.x,door.y-52,'#e3cedd');
    DungeonMap.drawRewards(ctx,dungeon,opened,loot,time);
    if(!monsters.length&&!hasKey){
      const k=dungeon.keySpot;
      circle({x:k.x-8,y:k.y},9,'#ffdc78');rect(k.x,k.y-3,24,6,'#ffdc78');rect(k.x+17,k.y,5,12,'#ffdc78');
    }
    for(const e of monsters){
      if(e.kind==='dragon'){
        ctx.fillStyle='#c26872';ctx.beginPath();
        for(const sign of [-1,1]){ctx.moveTo(e.x,e.y-20);ctx.lineTo(e.x+sign*85,e.y-60);ctx.lineTo(e.x+sign*60,e.y+40);ctx.lineTo(e.x,e.y+15);}
        ctx.fill();circle(e,39,'#da9569');
        for(const sign of [-1,1])circle({x:e.x+sign*12,y:e.y-7},5,'#ffe8a0');
        label('DRAGON · '+e.hp,e.x,e.y-55);
      }else DungeonMap.enemySprite(ctx,e.kind,e.x,e.y,hue,floor,time);
      DungeonMap.healEffect(ctx,e,time);
    }
    for(const s of spells){
      if(s.role===2){
        ctx.strokeStyle='#ebc481';ctx.lineWidth=3;ctx.beginPath();
        ctx.moveTo(s.x,s.y);ctx.lineTo(s.x-s.vx*.04,s.y-s.vy*.04);ctx.stroke();
      }else{
        circle(s,s.damage>1?12:7,s.role===1?'#ff783b':'#8fffc4');circle(s,3,'#fff0cf');
      }
    }
    for(const s of shots)circle(s,5,'#ffce94');
    for(const p of team){
      DungeonMap.heroSprite(ctx,classes[p.role],p,time);
      if(p.shield>time){
        ctx.strokeStyle=p.color;ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(p.x,p.y,29,0,Math.PI*2);ctx.stroke();
      }
      if(p.role===0&&p.slash>time+.2){
        ctx.strokeStyle='#f8e9c1';ctx.lineWidth=9;
        ctx.beginPath();ctx.arc(p.x,p.y,70,p.angle-1.2,p.angle+1.2);ctx.stroke();
      }
      label('P'+(p.i+1),p.x,p.y-(p.role===1?59:41),p.color);
    }
    ctx.restore();
    DungeonMap.minimap(ctx,dungeon,focus,W);
    const dot=(p:Point,c:string)=>circle({x:W-14-(dungeon.width-p.x)*.062,y:14+p.y*.062},3,c);
    for(const e of monsters)if(dungeon.seen.has(Math.floor(e.y/48)*58+Math.floor(e.x/48)))dot(e,'#ff727c');
    for(const p of team)dot(p,p.color);
    if(!monsters.length&&!hasKey)dot(dungeon.keySpot,'#ffdc78');
    rect(10,10,664,57,'#100e18e8');
    label(names[floor-1]+' · Floor '+floor+'/10 · '+coins+' coins · '+(monsters.length?monsters.length+' monsters left':hasKey?'Meet at EXIT':'Collect the golden key'),342,32,'#eadcea');
    heroes.forEach(p=>label('P'+(p.i+1)+(p.hp?' ♥ '+p.hp+'  '+(p.cool>time?Math.ceil(p.cool-time)+'s':abilities[p.role]):' OUT'),94+p.i*164,55,p.color));
  }
  function rows(a:unknown,n:number,width:number):a is number[][]{
    return Array.isArray(a)&&a.length<=n&&a.every(r=>Array.isArray(r)&&r.length===width&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7));
  }
  return {
    preview:draw,
    drop(i:number){heroes[i].hp=0;heroes[i].connected=false;},
    resetClock(){previous=0;},
    frame(inputs:{keys:string[],action:boolean,attack?:boolean}[]){
      const now=performance.now(),dt=previous?Math.min(.05,(now-previous)/1000):1/60;
      previous=now;
      const result=update(dt,inputs);draw();return result;
    },
    snapshot(){return [seed,floor,time,coins,Number(hasKey),opened,
      heroes.map(p=>[p.x,p.y,p.hp,p.shield,p.cool,p.slash,p.angle,faces.indexOf(p.facing),Number(p.moving)]),
      monsters.map(e=>[e.x,e.y,e.hp,kinds.indexOf(e.kind),e.maxHp,e.healedUntil??0]),loot.map(c=>[c.x,c.y,Number(!!c.potion)]),shots.map(s=>[s.x,s.y]),
      spells.map(s=>[s.x,s.y,s.vx,s.vy,s.role,s.damage])];},
    display(data:unknown){
      if(!Array.isArray(data))return;
      const [id,level,t,gold,key,chest,players,enemies,items,bullets,magic]=data;
      if(!Number.isInteger(id)||!Number.isInteger(level)||level<1||level>10||!Number.isFinite(t)||!Number.isFinite(gold)||
        !rows(players,4,9)||players.length!==count||!Number.isInteger(chest)||chest<0||chest>3||!rows(enemies,20,6)||!rows(items,24,3)||!rows(bullets,100,2)||!rows(magic,100,6))return;
      if(seed!==id||floor!==level)generate(id,level);
      time=t;coins=gold;hasKey=key===1;opened=chest;
      heroes.forEach((p,i)=>{
        [p.x,p.y,p.hp,p.shield,p.cool,p.slash,p.angle]=players[i];
        p.facing=faces[players[i][7]];p.moving=!!players[i][8];
      });
      monsters=enemies.map(([x,y,hp,k,maxHp,healedUntil])=>({x,y,hp,kind:kinds[k],maxHp,healedUntil,clock:0}));
      loot=items.map(([x,y,potion])=>({x,y,potion:potion===1}));
      spells=magic.map(([x,y,vx,vy,role,damage])=>({x,y,vx,vy,role,damage,life:1}));
      shots=bullets.map(([x,y])=>({x,y,vx:0,vy:0,life:1}));
      draw();
    }
  };
}
