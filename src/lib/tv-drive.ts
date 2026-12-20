type Input = { keys: string[], action: boolean };
const colors = ['#6fffd0','#ff7393','#ffce52','#94fa83'];
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

export function createDrive(host: HTMLElement, count = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 640;
  canvas.setAttribute('aria-label', 'Crazy Drive four-player survival');
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const cars = colors.slice(0,count).map((color,i) => ({
    color, id:i+1, x:600+(i-(count-1)/2)*240, y:480, vx:0, vy:0,
    hp:5, coins:0, turbo:0, cooldown:0, shield:0
  }));
  type Car = typeof cars[number];
  let traffic: {x:number,y:number,vx:number,vy:number,kind:string}[] = [];
  let sparks: {x:number,y:number,vx:number,vy:number,ttl:number,color:string}[] = [];
  let time = 0, nextWave = .6, wave = 0, previous = 0, scroll = 0;

  function burst(x:number,y:number,color:string) {
    for (let i=0;i<16;i++) {
      const angle = i*Math.PI/8;
      sparks.push({x,y,vx:240*Math.cos(angle),vy:240*Math.sin(angle),ttl:.24,color});
    }
  }
  function hit(car:Car) {
    if (car.shield>0 || car.turbo>0) return;
    car.hp--;
    car.shield = 1.25;
    burst(car.x,car.y,car.color);
  }
  function contain(car:Car) {
    if (car.x<86 || car.x>1114) car.vx *= -.55;
    if (car.y<90 || car.y>598) car.vy *= -.55;
    car.x = clamp(car.x,86,1114);
    car.y = clamp(car.y,90,598);
  }
  function collide(a:Car,b:Car) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const overlapX = 50-Math.abs(dx), overlapY = 76-Math.abs(dy);
    if (overlapX<=0 || overlapY<=0) return;
    const horizontal = overlapX<overlapY;
    const axis = horizontal ? 'x' : 'y';
    const speed = horizontal ? 'vx' : 'vy';
    const sign = b[axis]>=a[axis] ? 1 : -1;
    const gap = Math.min(overlapX,overlapY)+1;
    a[axis] -= sign*gap/2;
    b[axis] += sign*gap/2;
    contain(a);
    contain(b);
    // Transfer any remaining separation to the car away from the wall.
    const size = horizontal ? 51 : 77;
    if (Math.abs(b[axis]-a[axis])<size) {
      const low = sign>0 ? a : b, high = sign>0 ? b : a;
      if (low[axis] === (horizontal ? 86 : 90)) high[axis] = low[axis]+size;
      else low[axis] = high[axis]-size;
    }
    if ((a[speed]-b[speed])*sign <= 0) return;
    burst((a.x+b.x)/2,(a.y+b.y)/2,'#fff09b');
    a[speed] = -sign*(b.turbo>0 ? 850 : 390);
    b[speed] = sign*(a.turbo>0 ? 850 : 390);
    if (a.turbo>0) hit(b);
    if (b.turbo>0) hit(a);
  }
  function spawn() {
    wave++;
    const lanes = Array.from({length:12},(_,i)=>105+i*90);
    const count = Math.min(7,3+Math.floor(time/15)) + (wave%6===0 ? 3 : 0);
    for (let i=0;i<count;i++) {
      const x = lanes.splice(Math.floor(Math.random()*lanes.length),1)[0];
      const kind = i===0 && wave%2===0 ? 'coin' : i===1 && wave%3===0 ? 'truck'
        : i===2 && wave%4===0 ? 'swerve' : 'car';
      traffic.push({x,y:-20,kind,vx:kind==='swerve' ? (x<600 ? 190 : -190) : 0,
        vy:240+Math.min(time*3,190)+Math.random()*90});
    }
    nextWave = time+Math.max(.48,.9-time*.006);
  }
  function update(dt:number,inputs:Input[]) {
    time += dt;
    scroll = (scroll+dt*(320+Math.min(time*4,220)))%80;
    if (time>=nextWave) spawn();
    for (const [i,c] of cars.entries()) {
      if (!c.hp) continue;
      const {keys,action} = inputs[i];
      c.shield -= dt;
      c.cooldown -= dt;
      c.turbo -= dt;
      if (action && c.cooldown<=0) {
        c.turbo = .75;
        c.cooldown = 5;
      }
      const held = (key:string) => Number(keys.includes('Arrow'+key));
      const dx = held('Right')-held('Left'), dy = held('Down')-held('Up');
      const speed = (c.turbo>0 ? 630 : 345)/Math.max(1,Math.hypot(dx,dy));
      c.vx += (dx*speed-c.vx)*dt*10;
      c.vy += (dy*speed-c.vy)*dt*10;
      c.x += c.vx*dt;
      c.y += c.vy*dt;
      contain(c);
      for (let j=0;j<i && c.hp;j++) if (cars[j].hp) collide(c,cars[j]);
    }
    traffic = traffic.filter(t=>{
      t.x += t.vx*dt;
      t.y += t.vy*dt;
      const coin = t.kind==='coin', truck = t.kind==='truck';
      for (const c of cars) {
        if (!c.hp || Math.abs(c.x-t.x)>(coin ? 39 : truck ? 54 : 46) ||
            Math.abs(c.y-t.y)>(coin ? 54 : truck ? 96 : 74)) continue;
        if (coin) {
          burst(t.x,t.y,'#ffd750');
          if (++c.coins===3) {
            c.hp++;
            c.coins=0;
          }
        } else if (c.turbo>0) burst(t.x,t.y,'#ff8a42');
        else {
          if (c.shield>0) continue;
          hit(c);
          c.vy = 400;
        }
        return false;
      }
      return t.y<710 && t.x>30 && t.x<1170;
    });
    sparks = sparks.filter(s=>{
      s.x += s.vx*dt;
      s.y += s.vy*dt;
      return (s.ttl-=dt)>0;
    });
  }

  function box(x:number,y:number,w:number,h:number,color:string,r=0) {
    ctx.fillStyle=color;
    if (!r) return ctx.fillRect(x,y,w,h);
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function label(text:string,x:number,y:number,color:string,size=20) {
    ctx.font='900 '+size+'px system-ui';
    ctx.textAlign='center';
    ctx.fillStyle=color;
    ctx.fillText(text,x,y);
  }
  function vehicle(x:number,y:number,color:string,id=0) {
    box(x-18,y-32,44,76,'#0005');
    for(const side of [-26,18]) {
      box(x+side,y-26,8,16,'#0a101a');
      box(x+side,y+10,8,16,'#0a101a');
    }
    box(x-22,y-38,44,76,color,9);
    box(x-15,y-21,30,16,'#153348');
    box(x-14,y+11,28,12,'#153348');
    box(x-14,y-32,28,3,'#ffffff44');
    for(const side of [-18,9]) {
      box(x+side,y-35,9,5,id?'#e5fff5':'#ff4f60');
      box(x+side,y+31,9,4,id?'#ff6477':'#fff0b2');
    }
    if(id) label('P'+id,x,y+8,'#101827',15);
  }
  function draw() {
    box(0,0,1200,640,'#123a35');
    for(let y=scroll*2-160;y<640;y+=160) {
      for(const x of [28,1172]) {
        box(x-3,y+40,7,48,'#795238');
        box(x-22,y+13,44,44,'#287450',22);
        box(x-17,y+12,26,26,'#3c9860',13);
      }
    }
    box(60,0,1080,640,'#253242');
    for(const x of [61,1135]) box(x,0,4,640,'#b5c5cf');
    for(let y=scroll-80;y<640;y+=80) {
      for(let x=150;x<1140;x+=90) box(x,y,4,38,'#69778a');
      for(const x of [26,1169]) box(x,y,5,25,'#6fffd038');
    }
    for (const t of traffic) {
      if (t.kind==='coin') {
        box(t.x-14,t.y-14,28,28,'#fff3b0',14);
        box(t.x-12,t.y-12,24,24,'#ffce45',12);
        label('+',t.x,t.y+6,'#825600',17);
      } else if (t.kind==='truck') {
        box(t.x-30,t.y-58,60,24,'#72baff');
        box(t.x-24,t.y-53,48,12,'#153348');
        box(t.x-30,t.y-30,60,88,'#c8d9e9');
        for(let y=-22;y<54;y+=14) box(t.x-26,t.y+y,52,1,'#75899c');
      } else vehicle(t.x,t.y,t.vx ? '#ff623f' : '#8393a8');
    }
    for (const c of cars) {
      if (!c.hp) continue;
      if (c.turbo>0) {
        box(c.x-18,c.y+24,36,55,'#ff8138',16);
        box(c.x-10,c.y+26,20,40,'#fffda2',10);
      }
      if (c.shield>0 || c.turbo>0) {
        ctx.strokeStyle=c.turbo>0 ? '#fff380' : c.color;
        ctx.lineWidth=4;
        ctx.beginPath();
        ctx.roundRect(c.x-30,c.y-44,60,88,14);
        ctx.stroke();
      }
      vehicle(c.x,c.y,c.color,c.id);
    }
    for (const s of sparks) box(s.x,s.y,5,5,s.color);
    box(0,0,1200,46,'#061320');
    for (const [i,c] of cars.entries()) {
      const turbo = c.cooldown>0 ? Math.ceil(c.cooldown)+'s' : 'READY';
      label('P'+c.id+(c.hp ? '   ♥ '+c.hp+'   $ '+c.coins+'/3   '+turbo : '   OUT'),150+i*300,30,c.color);
      box(i*300+6,42,288*clamp(1-c.cooldown/5,0,1),4,c.color);
    }
  }
  const kinds = ['car','coin','truck','swerve'];
  const palette = [...colors,'#fff09b','#ffd750','#ff8a42'];
  function rows(value:unknown, limit:number, width:number): value is number[][] {
    return Array.isArray(value) && value.length<=limit && value.every(row=>
      Array.isArray(row) && row.length===width && row.every(n=>Number.isFinite(n) && Math.abs(n)<1e7));
  }
  return {
    drop(index:number) { cars[index].hp=0; },
    preview: draw,
    snapshot() {
      return [scroll, cars.map(c=>[c.x,c.y,c.hp,c.coins,c.cooldown,c.shield,c.turbo]),
        traffic.map(t=>[t.x,t.y,kinds.indexOf(t.kind)]),
        sparks.slice(-96).map(s=>[s.x,s.y,palette.indexOf(s.color)])];
    },
    display(snapshot:unknown) {
      if (!Array.isArray(snapshot)) return;
      const [offset,drivers,objects,particles]=snapshot;
      if (!Number.isFinite(offset) || offset<0 || offset>80 ||
          !rows(drivers,4,7) || drivers.length!==count ||
          !rows(objects,100,3) || !rows(particles,96,3)) return;
      scroll=offset;
      cars.forEach((c,i)=>{
        [c.x,c.y,c.hp,c.coins,c.cooldown,c.shield,c.turbo]=drivers[i];
      });
      traffic=objects.map(([x,y,k])=>({x,y,kind:kinds[k],vx:k===3 ? 1 : 0,vy:0}));
      sparks=particles.map(([x,y,k])=>({x,y,color:palette[k] ?? 'white',vx:0,vy:0,ttl:0}));
      draw();
    },
    resetClock() { previous=0; },
    frame(inputs:Input[]) {
      const now=performance.now();
      let remaining=previous ? Math.min(.06,(now-previous)/1000) : 1/60;
      previous=now;
      while (remaining>0) {
        const dt=Math.min(remaining,1/120);
        update(dt,inputs);
        remaining-=dt;
        if (cars.filter(c=>c.hp).length<=1) break;
      }
      draw();
      const alive=cars.filter(c=>c.hp);
      if (alive.length<=1) {
        const result=alive.length ? 'P'+alive[0].id+' wins!' : 'Pileup! Draw!';
        box(350,264,500,112,'#061320ed',20);
        label(result,600,338,alive[0]?.color ?? 'white',52);
        return result+' · '+time.toFixed(1)+' s';
      }
    }
  };
}
