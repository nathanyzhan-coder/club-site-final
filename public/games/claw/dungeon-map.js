/* Tile-based dungeon rooms, navigation, and directional hero sprites. */
const DungeonMap=(()=>{
'use strict';
const TILE=48,COLS=58,ROWS=45;
function create(floor,random=Math.random){
 const grid=Array.from({length:ROWS},()=>new Uint8Array(COLS));
 const randomInt=(min,max)=>min+Math.floor(random()*(max-min+1));
 // Separate regions leave space between rooms, including the larger dragon chamber.
 const specs=Array.from({length:9},(_,i)=>{const col=i%3,row=Math.floor(i/3),w=randomInt(i===8?12:7,i===8?16:12),h=randomInt(i===8?10:6,i===8?12:9),left=col*19+2,top=row*15+2;return [randomInt(left+Math.floor(w/2),col*19+17-Math.ceil(w/2)),randomInt(top+Math.floor(h/2),row*15+13-Math.ceil(h/2)),w,h]});
 const rooms=specs.map(([cx,cy,w,h],i)=>{const tx=cx-Math.floor(w/2),ty=cy-Math.floor(h/2);return {id:i,x:tx*TILE,y:ty*TILE,w:w*TILE,h:h*TILE,cx:(cx+.5)*TILE,cy:(cy+.5)*TILE,tx,ty,tw:w,th:h,visited:false}});
 function carve(x,y){if(x>0&&y>0&&x<COLS-1&&y<ROWS-1)grid[y][x]=1}
 for(const r of rooms)for(let y=r.ty;y<r.ty+r.th;y++)for(let x=r.tx;x<r.tx+r.tw;x++)carve(x,y);
 const edges=[];for(let i=0;i<9;i++){if(i%3<2)edges.push([i,i+1]);if(i<6)edges.push([i,i+3])}
 for(let i=edges.length-1;i>0;i--){const j=randomInt(0,i);[edges[i],edges[j]]=[edges[j],edges[i]]}
 const groups=Array.from({length:9},(_,i)=>i),root=i=>groups[i]===i?i:(groups[i]=root(groups[i]));
 const links=[],extras=[];for(const edge of edges){const [a,b]=edge,ra=root(a),rb=root(b);if(ra!==rb){groups[ra]=rb;links.push(edge)}else extras.push(edge)}links.push(...extras.slice(0,2));
 for(const [ai,bi] of links){let x=specs[ai][0],y=specs[ai][1];const [bx,by]=specs[bi];const wide=(xx,yy)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)carve(xx+a,yy+b)};
 // Random bends and a spanning tree keep every generated floor connected.
 const horizontal=random()<.5;
 if(horizontal){while(x!==bx){wide(x,y);x+=Math.sign(bx-x)}while(y!==by){wide(x,y);y+=Math.sign(by-y)}}else{while(y!==by){wide(x,y);y+=Math.sign(by-y)}while(x!==bx){wide(x,y);x+=Math.sign(bx-x)}}wide(x,y)}
 const start={x:rooms[0].cx,y:rooms[0].cy},last=rooms[8],exit={x:last.x+last.w-72,y:last.cy},keySpot={x:last.cx,y:last.cy+96};
 const vault=rooms[4];
 const chests=[-1,0,1].map(i=>({x:vault.cx+i*106,y:vault.cy+(i===0?-54:42)}));
 const mimic=chests.splice(randomInt(0,2),1)[0];
 return {chests,mimic,grid,rooms,links,start,exit,keySpot,width:COLS*TILE,height:ROWS*TILE,field:null,fieldClock:0,seen:new Set()};
}
function tile(map,x,y){const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);return !!map&&tx>=0&&ty>=0&&tx<COLS&&ty<ROWS&&map.grid[ty][tx]===1}
function fits(map,x,y,r=14){for(const [dx,dy] of [[-r,-r],[r,-r],[-r,r],[r,r],[0,-r],[0,r],[-r,0],[r,0]])if(!tile(map,x+dx,y+dy))return false;return tile(map,x,y)}
function move(map,body,dx,dy,r=14){const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/10));for(let i=0;i<steps;i++){if(fits(map,body.x+dx/steps,body.y,r))body.x+=dx/steps;if(fits(map,body.x,body.y+dy/steps,r))body.y+=dy/steps}}
function clearLine(map,ax,ay,bx,by,radius=0){const steps=Math.ceil(Math.hypot(bx-ax,by-ay)/12);for(let i=0;i<=steps;i++){const t=steps?i/steps:0,x=ax+(bx-ax)*t,y=ay+(by-ay)*t;if(radius?!fits(map,x,y,radius):!tile(map,x,y))return false}return true}
function roomAt(map,x,y){return map.rooms.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)||null}
function explore(map,x,y){const r=roomAt(map,x,y);if(r)r.visited=true;const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);for(let yy=ty-5;yy<=ty+5;yy++)for(let xx=tx-5;xx<=tx+5;xx++)if(map.grid[yy]?.[xx])map.seen.add(yy*COLS+xx);return r}
function field(map,player,dt){map.fieldClock-=dt;if(map.field&&map.fieldClock>0)return;map.fieldClock=.3;const distances=new Int16Array(COLS*ROWS).fill(-1),start=Math.floor(player.y/TILE)*COLS+Math.floor(player.x/TILE),queue=[start];distances[start]=0;for(let n=0;n<queue.length;n++){const at=queue[n],x=at%COLS,y=Math.floor(at/COLS);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,next=ny*COLS+nx;if(nx<0||ny<0||nx>=COLS||ny>=ROWS||!map.grid[ny][nx]||distances[next]>=0)continue;distances[next]=distances[at]+1;queue.push(next)}}map.field=distances}
function pursue(map,e,player,amount){let tx=player.x,ty=player.y;if(!clearLine(map,e.x,e.y,tx,ty,16)){const x=Math.floor(e.x/TILE),y=Math.floor(e.y/TILE);let best=Infinity,chosen=null;for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,d=map.field?.[ny*COLS+nx];if(nx<0||ny<0||nx>=COLS||ny>=ROWS||d==null||d<0)continue;if(d<best){best=d;chosen={x:(nx+.5)*TILE,y:(ny+.5)*TILE}}}if(!chosen)return;tx=chosen.x;ty=chosen.y}const dx=tx-e.x,dy=ty-e.y,len=Math.hypot(dx,dy);if(len>2)move(map,e,dx/len*Math.min(amount,len),dy/len*Math.min(amount,len),16)}
function draw(ctx,map,camera,hue,time,w,h){ctx.fillStyle='#100e18';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(-camera.x,-camera.y);const minX=Math.max(0,Math.floor(camera.x/TILE)-1),maxX=Math.min(COLS,Math.ceil((camera.x+w)/TILE)+1),minY=Math.max(0,Math.floor(camera.y/TILE)-1),maxY=Math.min(ROWS,Math.ceil((camera.y+h)/TILE)+1);
 for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){const px=x*TILE,py=y*TILE;if(map.grid[y][x]){ctx.fillStyle=`hsl(${hue},18%,${(x+y)%2?18:20}%)`;ctx.fillRect(px,py,TILE,TILE);ctx.strokeStyle='#ffffff08';ctx.lineWidth=1;ctx.strokeRect(px+2,py+2,TILE-4,TILE-4);if((x*7+y*13)%17===0){ctx.strokeStyle='#0003';ctx.beginPath();ctx.moveTo(px+12,py+8);ctx.lineTo(px+23,py+20);ctx.lineTo(px+18,py+30);ctx.stroke()}}else if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>map.grid[y+dy]?.[x+dx])){ctx.fillStyle=`hsl(${hue},14%,29%)`;ctx.fillRect(px,py,TILE,TILE);ctx.fillStyle='#ffffff15';ctx.fillRect(px+2,py+2,TILE-4,5);ctx.fillStyle='#0005';ctx.fillRect(px+2,py+TILE-9,TILE-4,9);ctx.strokeStyle='#16121c';ctx.lineWidth=3;ctx.strokeRect(px,py,TILE,TILE)}}
 for(const r of map.rooms){
 if(r.id===4){
   ctx.fillStyle='#52233c';ctx.fillRect(r.cx-142,r.cy-95,284,190);
   ctx.strokeStyle='#daac60';ctx.lineWidth=3;ctx.strokeRect(r.cx-140,r.cy-93,280,186);
   ctx.strokeStyle='#966044';ctx.lineWidth=1;ctx.strokeRect(r.cx-134,r.cy-87,268,174);
   for(const dx of [-1,1])for(const dy of [-1,1]){
     ctx.fillStyle='#ffdb73';ctx.fillRect(r.cx+dx*125-4,r.cy+dy*78-4,8,8);
   }
 }
 ctx.fillStyle=r.id===4?'#ffdb73':'#ffffff20';ctx.font='bold 16px system-ui';ctx.textAlign='center';ctx.fillText(r.id===4?'TREASURY':r.id===0?'ENTRANCE':r.id===8?'EXIT CHAMBER':`CHAMBER ${r.id+1}`,r.cx,r.y+30);for(const x of [r.x+30,r.x+r.w-30]){const y=r.y+54;ctx.fillStyle='#72513a';ctx.fillRect(x-5,y,10,20);const glow=ctx.createRadialGradient(x,y,3,x,y,65);glow.addColorStop(0,'#ffad3925');glow.addColorStop(1,'#ffad3900');ctx.fillStyle=glow;ctx.fillRect(x-65,y-65,130,130);ctx.fillStyle='#ffac56';ctx.beginPath();ctx.ellipse(x,y,7+Math.sin(time*9+x)*1.2,12,0,0,7);ctx.fill();ctx.fillStyle='#ffe6a3';ctx.fillRect(x-2,y-6,4,10)}}ctx.restore()}
function minimap(ctx,map,player,w){const scale=.062,mw=map.width*scale,mh=map.height*scale,x=w-mw-14,y=14;ctx.save();ctx.fillStyle='#0b0a12ed';ctx.fillRect(x-7,y-7,mw+14,mh+35);for(let yy=0;yy<ROWS;yy++)for(let xx=0;xx<COLS;xx++)if(map.grid[yy][xx]){ctx.fillStyle=map.seen.has(yy*COLS+xx)?'#b8a9c1':'#302a3b';ctx.fillRect(x+xx*TILE*scale,y+yy*TILE*scale,TILE*scale+1,TILE*scale+1)}ctx.fillStyle='#ffce64';ctx.fillRect(x+map.rooms[4].cx*scale-3,y+map.rooms[4].cy*scale-3,6,6);ctx.fillStyle='#8fffc4';ctx.fillRect(x+map.exit.x*scale-3,y+map.exit.y*scale-3,6,6);ctx.fillStyle='#ffdb81';ctx.beginPath();ctx.arc(x+player.x*scale,y+player.y*scale,3.5,0,7);ctx.fill();ctx.font='11px system-ui';ctx.textAlign='left';ctx.fillStyle='#eadcea';ctx.fillText(`${map.rooms.filter(r=>r.visited).length}/9 rooms · ◆ exit`,x,y+mh+18);ctx.restore()}
function heroSprite(ctx,kind,player,time){const facing=player.facing||'down',side=facing==='left'||facing==='right',back=facing==='up',walking=player.moving,step=walking?Math.sin(player.walk||time*10)*3:0,colors={knight:'#a9caff',wizard:'#b989eb',archer:'#7bc68d',healer:'#f1adc8'},coat=colors[kind],ink='#191623',skin='#f2ccaa';ctx.save();ctx.translate(Math.round(player.x),Math.round(player.y));ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(0,14,19,6,0,0,7);ctx.fill();if(facing==='left')ctx.scale(-1,1);const p=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 p(-11,4+step,8,13,ink);p(3,4-step,8,13,ink);p(-12,14+step,10,5,'#66514b');p(3,14-step,10,5,'#66514b');p(-14,-13,28,25,ink);p(-11,-11,22,21,coat);p(-16,-8-step/2,5,17,coat);p(11,-8+step/2,5,17,coat);p(-13,-31,26,23,ink);p(-10,-29,20,19,back?'#876646':skin);
 if(back){p(-12,-31,24,16,kind==='knight'?'#b9c8d9':coat);p(-7,-9,14,17,kind==='knight'?'#74899f':'#634a76');p(-3,-6,6,19,coat)}else if(side){p(5,-25,5,4,ink);p(10,-21,5,5,skin);p(7,-13,5,2,'#986d5a')}else{p(-7,-24,4,4,ink);p(4,-24,4,4,ink);p(-3,-15,7,2,'#986d5a')}
 if(kind==='knight'){p(-14,-33,28,10,'#d2e2ee');p(-15,-24,30,5,'#718ba4');if(!back)p(side?3:-9,-23,side?10:18,4,ink);p(-3,-36,6,8,'#de7374');p(-8,-10,16,15,'#d2e2ee');if(side){p(18,-27,4,39,'#f5f4e9');p(12,4,16,4,'#e9bf73');p(-20,-6,9,22,'#6487b2')}else{p(-23,-8,12,24,'#5b81ac');p(-20,-5,6,17,'#b9d5ec');p(18,-27,4,39,'#f5f4e9');p(13,5,14,4,'#e9bf73')}}
 else if(kind==='wizard'){ctx.fillStyle=coat;ctx.beginPath();ctx.moveTo(-19,-29);ctx.lineTo(-3,-53);ctx.lineTo(12,-39);ctx.lineTo(18,-29);ctx.fill();p(-20,-31,40,5,'#ddc196');p(-4,2,8,13,coat);p(19,-29,4,47,'#b18a62');ctx.fillStyle='#e9beff';ctx.beginPath();ctx.arc(21,-33,6,0,7);ctx.fill()}
 else if(kind==='archer'){p(-13,-34,26,8,'#538660');p(-15,-28,5,18,'#538660');if(back)p(-6,-24,12,29,'#7b573a');ctx.strokeStyle='#e6be83';ctx.lineWidth=3;ctx.beginPath();ctx.arc(19,-3,19,-1.35,1.35);ctx.stroke();ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(23,-21);ctx.lineTo(23,15);ctx.stroke()}
 else{p(-14,-34,28,11,'#fff0dd');p(-2,-33,4,9,'#d85d86');p(-5,-30,10,3,'#d85d86');p(-2,-6,4,13,'#fff4e0');p(-6,-2,12,4,'#fff4e0');p(19,-26,4,43,'#e6c58c');p(16,-30,10,10,'#ffd3e7')}
 ctx.restore()}
function enemySprite(ctx,kind,x,y,h,floor,elapsed){const circle=(x,y,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()},ink='#171421',accent=`hsl(${h},65%,65%)`,dark=`hsl(${h},35%,34%)`,light=`hsl(${h},40%,82%)`,walk=Math.sin(elapsed*9+x)*2;ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.fillStyle='#0005';ctx.beginPath();ctx.ellipse(0,20,24,7,0,0,7);ctx.fill();const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
if(kind==='mimic'||kind==='chest'){
 const gap=kind==='chest'?0:10+Math.sin(elapsed*13)*4;
 rect(-20,-14-gap,40,28+gap,'#b57c45');
 ctx.strokeStyle='#ecc176';ctx.lineWidth=3;ctx.strokeRect(-20,-14-gap,40,28+gap);
 if(gap){
   rect(-20,-gap,40,gap+4,'#381429');
   for(let i=-16;i<=16;i+=8){
     ctx.fillStyle='#fff2d6';ctx.beginPath();ctx.moveTo(i-3,-gap);ctx.lineTo(i+3,-gap);ctx.lineTo(i,6-gap);ctx.fill();
     rect(i-2,0,4,4,'#fff2d6');
   }
   rect(-13,-9-gap,7,4,'#ff334c');rect(6,-9-gap,7,4,'#ff334c');
 }else rect(-3,-5,6,10,'#ffdf8a');
}else if(kind==='bat'){
 const flap=Math.sin(elapsed*15)*12;
 for(const side of [-1,1]){
  ctx.fillStyle='#a97acf';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(side*20,-12+flap);ctx.lineTo(side*31,flap);ctx.lineTo(side*18,flap+3);ctx.lineTo(side*9,11);ctx.fill();
  rect(side*8-3,-16,6,12,'#73518f');
 }
 circle(0,0,12,'#553970');rect(-8,-4,5,4,'#ffc570');rect(3,-4,5,4,'#ffc570');rect(-4,5,2,4,'white');rect(2,5,2,4,'white');
}else if(kind==='slime'){ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(0,4,25,18+walk,0,0,7);ctx.fill();ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(0,2,22,16+walk,0,0,7);ctx.fill();ctx.fillStyle=accent;ctx.beginPath();ctx.ellipse(-5,-3,14,8,0,0,7);ctx.fill();rect(-13,-8,6,3,light);rect(-10,1,4,5,ink);rect(5,1,4,5,ink);rect(-3,9,7,2,ink);for(let i=0;i<floor%3+1;i++)rect(-15+i*11,-15-(floor%2)*3,5,6,light)}else{rect(-13,8,10,16+walk,ink);rect(3,8,10,16-walk,ink);rect(-11,10,6,10+walk,dark);rect(5,10,6,10-walk,dark);rect(-17,-8,34,22,ink);rect(-14,-6,28,18,dark);rect(-16,-27,32,24,ink);rect(-13,-25,26,20,kind==='skeleton'?'#e7dfc8':'#f2cfad');
if(kind==='skeleton'){rect(-10,-19,7,7,ink);rect(3,-19,7,7,ink);rect(-2,-10,4,4,ink);for(let i=-1;i<=1;i++)rect(i*7-2,-1,4,12,light);rect(-22,-18,5,35,accent);rect(-26,-24,13,6,light);rect(-26,14,13,5,light)}else if(kind==='guard'||kind==='knight'){rect(-15,-27,30,12,light);rect(-17,-17,34,6,accent);rect(-10,-15,20,5,ink);rect(-2,-24,4,16,light);rect(-10,-4,20,12,light);rect(19,-24,4,40,'#eef5ff');rect(13,2,16,4,accent);rect(-29,-5,14,25,ink);rect(-27,-3,10,20,accent)}else if(kind==='wizard'){ctx.fillStyle=accent;ctx.beginPath();ctx.moveTo(-20,-19);ctx.lineTo(-4,-48);ctx.lineTo(8,-36);ctx.lineTo(18,-19);ctx.fill();rect(-21,-20,42,5,light);rect(20,-22,4,46,'#b98c61');circle(22,-27,8,accent);circle(20,-29,3,'#fff3d0')}else if(kind==='archer'){rect(-16,-29,32,8,accent);rect(-18,-22,6,18,accent);rect(12,-22,6,18,accent);ctx.strokeStyle='#eac78c';ctx.lineWidth=4;ctx.beginPath();ctx.arc(18,0,22,-1.4,1.4);ctx.stroke();ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(22,-22);ctx.lineTo(22,22);ctx.stroke()}else if(kind==='healer'){rect(-16,-29,32,10,light);rect(-2,-29,4,10,'#e56d9a');rect(-6,-26,12,4,'#e56d9a');rect(-2,-1,4,12,light);rect(-6,3,12,4,light);rect(20,-20,4,42,'#e7c48e');circle(22,-23,7,accent)}if(kind!=='guard'&&kind!=='knight'&&kind!=='skeleton'){rect(-8,-17,3,4,ink);rect(5,-17,3,4,ink)}
for(let i=0;i<1+(floor-1)%4;i++)rect(-12+i*7,10,4,4,accent);if(floor>=5){rect(-18,-7,7,8,light);rect(11,-7,7,8,light)}if(floor>=8){rect(-12,-33,5,8,accent);rect(7,-33,5,8,accent)}}ctx.restore()}

// Shared across the wrist game and the authoritative lobby simulation.
function healEnemies(map,monsters,dt,time){
 for(const healer of monsters){
   if(healer.kind!=='healer'||healer.hp<=0||healer.dead)continue;
   healer.healDelay=Math.max(0,(healer.healDelay||0)-dt);
   if(healer.healDelay>0)continue;
   let target=null,range=310;
   for(const e of monsters){
     if(e===healer||e.dead||e.hp<=0||e.hp>=e.maxHp||e.kind==='chest'||e.kind==='healer')continue;
     const d=Math.hypot(e.x-healer.x,e.y-healer.y);
     if(d<range&&clearLine(map,healer.x,healer.y,e.x,e.y)){range=d;target=e}
   }
   if(!target)continue;
   target.hp++;healer.healDelay=2.5;
   target.healedUntil=time+.65;
 }
}
function dropLoot(loot,e){
 loot.push({x:e.x,y:e.y});
 if(e.kind==='healer'&&Math.random()<.5)loot.push({x:e.x,y:e.y,potion:true});
}
function rewards(map,player,opened,loot,coins){
 for(let i=0;i<map.chests.length;i++){
   const c=map.chests[i];
   if((opened&(1<<i))||Math.hypot(c.x-player.x,c.y-player.y)>=37)continue;
   opened|=1<<i;coins(5);
   loot.push({x:c.x,y:c.y+22,potion:true});
 }
 for(let i=loot.length-1;i>=0;i--){
   const item=loot[i];
   if(Math.hypot(item.x-player.x,item.y-player.y)>=28)continue;
   if(item.potion){
     if(player.hp>=5)continue;
     player.hp=Math.min(5,player.hp+2);
   }else coins(1);
   loot.splice(i,1);
 }
 return opened;
}
function drawRewards(ctx,map,opened,loot,time){
 ctx.save();
 map.chests.forEach((c,i)=>{
   if(!(opened&(1<<i))){enemySprite(ctx,'chest',c.x,c.y,35,1,time);return}
   ctx.fillStyle='#453637';ctx.fillRect(c.x-20,c.y-14,40,28);
   ctx.strokeStyle='#b99766';ctx.lineWidth=3;ctx.strokeRect(c.x-20,c.y-14,40,28);
   ctx.fillStyle='#181321';ctx.fillRect(c.x-16,c.y-10,32,12);
 });
 for(const c of loot){
   if(!c.potion){
     ctx.fillStyle='#ffdb73';ctx.beginPath();ctx.arc(c.x,c.y,7,0,7);ctx.fill();
     ctx.fillStyle='#8d641e';ctx.fillRect(c.x-1,c.y-4,2,8);continue;
   }
   const x=c.x,y=c.y+Math.sin(time*4)*3;
   ctx.fillStyle='#a2ffc444';ctx.beginPath();ctx.arc(x,y,18,0,7);ctx.fill();
   ctx.fillStyle='#ffdb73';ctx.fillRect(x-5,y-15,10,6);
   ctx.fillStyle='#eaffff';ctx.fillRect(x-5,y-10,10,7);
   ctx.fillRect(x-10,y-6,20,18);ctx.fillStyle='#df365c';ctx.fillRect(x-8,y-4,16,14);
   ctx.fillStyle='#fff';ctx.fillRect(x-5,y+1,10,4);ctx.fillRect(x-2,y-2,4,10);
 }
 ctx.restore();
}
function healEffect(ctx,e,time){
 if(!(e.healedUntil>time))return;
 ctx.save();ctx.fillStyle='#76ffb0';ctx.font='bold 18px system-ui';ctx.textAlign='center';
 ctx.fillText('+1',e.x,e.y-50+(e.healedUntil-time)*20);ctx.restore();
}
function specialMove(map,e,target,dt,distance,visible){
 if(e.kind==='chest'){
   if(distance>92||!visible)return true;
   e.kind='mimic';e.clock=.28;
 }
 if(e.kind!=='bat'&&e.kind!=='mimic')return false;
 e.clock-=dt;
 if(e.kind==='bat'){
   if(e.clock<=0&&visible){
     e.angle=Math.atan2(target.y-e.y,target.x-e.x);e.clock=1.9;
   }
   if(e.clock>1.35&&e.angle!==undefined){
     move(map,e,Math.cos(e.angle)*380*dt,Math.sin(e.angle)*380*dt,16);
   }else if(distance>135||!visible)pursue(map,e,target,85*dt);
 }else if(e.clock<0){
   pursue(map,e,target,215*dt);
   if(e.clock<-.48)e.clock=.52;
 }
 return true;
}
return {healEnemies,dropLoot,rewards,drawRewards,healEffect,enemySprite,specialMove,TILE,COLS,ROWS,create,tile,fits,move,clearLine,roomAt,explore,field,pursue,draw,minimap,heroSprite};
})();
