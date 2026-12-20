import { drawSkyColumn } from './skybox';

export type Station = 'Port' | 'Pilot' | 'Starboard';
export function createFlightDeck(panel: HTMLElement, leave: () => void) {
  const canvas = panel.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const held = new Set<string>();
  let station: Station | undefined;
  let yaw = 0, throttle = 0, distance = 0, score = 0;
  let aimX = width / 2, aimY = height / 2;
  let last = 0, frame = 0, shot = -1000, shotX = 0, shotY = 0;
  const rocks = Array.from({ length: 22 }, (_, i) => ({
    bearing: i * Math.PI * 2 / 22, elevation: .17 * Math.sin(i * 13.5 + 1),
    depth: .4 + (i * .371) % .6, hit: -10000, x: 0, y: 0, size: 0,
  }));
  const center = () => yaw + (station === 'Port' ? -.35 : station === 'Starboard' ? .35 : 0);

  function fire() {
    const now = performance.now();
    if (!station || station === 'Pilot' || now - shot < 160) return;
    shot = now;
    shotX = aimX;
    shotY = aimY;
    const target = rocks.find(r => now - r.hit > 3000 && Math.hypot(r.x - aimX, r.y - aimY) <= r.size * 1.1);
    if (target) {
      target.hit = now;
      score++;
    }
  }

  function drawRock(i: number, now: number) {
    const r = rocks[i];
    const angle = r.bearing - center();
    const age = now - r.hit;
    if (age < 3000) {
      if (age < 550) {
        ctx.fillStyle = '#ffce79';
        for (let j = 0; j < 18; j++) {
          const d = age * (.06 + j % 4 * .055);
          ctx.fillRect(r.x + d * Math.cos(j * 7), r.y + d * Math.sin(j * 7), 5 - age / 115, 5 - age / 115);
        }
      }
      return;
    }
    r.x = Math.cos(angle) < .8 ? -200 : width / 2 + height * 1.4 * Math.tan(angle);
    r.y = height * (.43 + r.elevation / (.6 + r.depth) + .035 * Math.sin(now / 1600 + i));
    r.size = 17 / r.depth;
    if (r.x < -60 || r.x > width + 60) return;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.scale(r.size, r.size);
    ctx.rotate(i + now / 4800);
    const shade = ctx.createRadialGradient(-.48, -.6, .05, 0, 0, 1.1);
    shade.addColorStop(0, '#ecc8a2');
    shade.addColorStop(.55, '#907870');
    shade.addColorStop(1, '#322d43');
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (let j = 0; j < 13; j++) {
      const a = j * Math.PI * 2 / 13;
      const radius = .89 + .15 * Math.sin(j * 41 + i);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.clip();
    for (let j = 0; j < 9; j++) {
      ctx.fillStyle = '#231d355e';
      ctx.beginPath();
      ctx.ellipse(.68 * Math.cos(j * 5), .63 * Math.sin(j * 7), .09 + j % 3 * .04, .10, j, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    if (!station) return;
    const now = performance.now();
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000));
    last = now;
    const axis = (a: string, b: string) => Number(held.has(a)) - Number(held.has(b));
    const steer = axis('arrowright', 'arrowleft') + axis('d', 'a');
    const power = axis('arrowup', 'arrowdown') + axis('w', 's');
    if (station === 'Pilot') {
      yaw += steer * dt * .72;
      throttle = Math.max(0, Math.min(1, throttle + power * dt * .55));
    } else {
      aimX = Math.max(0, Math.min(width, aimX + steer * dt * 420));
      aimY = Math.max(0, Math.min(height, aimY - power * dt * 420));
      if (held.has(' ')) fire();
    }
    distance += dt * throttle * 240;
    for (let x = 0; x < width; x += 2) {
      const offset = Math.atan((x - width / 2) / (height * 1.4));
      drawSkyColumn(ctx, x, center() - Math.PI / 2 + offset, Math.cos(offset), height / 2, 0, height);
    }
    rocks.forEach((r, i) => {
      r.depth -= dt * throttle * .18;
      if (r.depth < .29) r.depth = 1;
      drawRock(i, now);
    });
    ctx.lineWidth = 2;
    if (station !== 'Pilot') {
      if (now - shot < 120) {
        ctx.strokeStyle = '#ffcf67';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(80, height); ctx.lineTo(shotX, shotY); ctx.lineTo(width - 80, height); ctx.stroke();
      }
      ctx.strokeStyle = '#8cfff6';
      ctx.beginPath();
      ctx.arc(aimX, aimY, 20, 0, Math.PI * 2);
      ctx.moveTo(aimX - 8, aimY); ctx.lineTo(aimX + 8, aimY);
      ctx.moveTo(aimX, aimY - 8); ctx.lineTo(aimX, aimY + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#06172bea';
    ctx.fillRect(0, 0, width, 48);
    ctx.font = 'bold 21px monospace';
    ctx.fillStyle = '#8ef8ff';
    ctx.fillText(station === 'Pilot' ? 'HELM' : station.toUpperCase() + '  /  ASTEROID DEFENSE', 24, 32);
    const bearing = (Math.round(yaw * 180 / Math.PI) % 360 + 360) % 360;
    ctx.fillText(station === 'Pilot' ? 'HDG ' + String(bearing).padStart(3, '0') + '°' : 'CLEARED  ' + score, width - 194, 32);
    if (station === 'Pilot') {
      ctx.fillStyle = '#091c30f5';
      ctx.fillRect(0, height - 92, width, 92);
      ctx.fillStyle = '#ffcc79';
      ctx.fillText('THROTTLE ' + Math.round(throttle * 100) + '%', 32, height - 52);
      for (let j = 0; j < 24; j++) {
        ctx.fillStyle = j < Math.round(throttle * 24) ? '#5cebd7' : '#274861';
        ctx.fillRect(32 + j * 11, height - 36, 8, 16);
      }
      ctx.fillStyle = '#a3f6ff';
      ctx.fillText('SPEED   ' + Math.round(throttle * 240) + ' km/s', 354, height - 37);
      ctx.fillText('TRIP   ' + Math.floor(distance) + ' km', 685, height - 37);
      // Heading tape stays aligned with the exterior sky.
      ctx.textAlign = 'center';
      ctx.font = '16px monospace';
      for (let tick = bearing - 30; tick <= bearing + 30; tick++) {
        const tx = width / 2 + (tick - yaw * 180 / Math.PI - Math.round((tick - yaw * 180 / Math.PI) / 360) * 360) * 10;
        ctx.fillRect(tx, 54, 2, tick % 5 ? 5 : 12);
        if (tick % 10 === 0) ctx.fillText(String((tick + 360) % 360).padStart(3, '0'), tx, 85);
      }
      ctx.textAlign = 'start';
      ctx.fillStyle = '#ffc165';
      ctx.fillRect(width / 2 - 2, 48, 4, 22);
      ctx.strokeStyle = '#7affee';
      ctx.beginPath();
      ctx.moveTo(420, 260); ctx.lineTo(458, 260); ctx.lineTo(480, 273);
      ctx.lineTo(502, 260); ctx.lineTo(540, 260); ctx.stroke();
    }
    frame = requestAnimationFrame(draw);
  }

  function aim(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    aimX = (event.clientX - box.left) * width / box.width;
    aimY = (event.clientY - box.top) * height / box.height;
  }
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerdown', event => { aim(event); fire(); });
  panel.querySelector('[data-leave]')!.addEventListener('click', leave);
  panel.querySelectorAll<HTMLButtonElement>('[data-flight]').forEach(button => {
    const key = button.dataset.flight!;
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      held.add(key);
    };
    button.onlostpointercapture = () => held.delete(key);
  });
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
  return {
    get yaw() { return yaw; },
    get active() { return station; },
    enter(name: Station) {
      station = name;
      panel.hidden = false;
      panel.dataset.mode = name;
      panel.focus();
      last = performance.now();
      draw();
    },
    exit() {
      cancelAnimationFrame(frame);
      held.clear();
      station = undefined;
      panel.hidden = true;
    },
    key(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (key === 'Tab' || (event.target instanceof HTMLButtonElement && key === 'enter')) return;
      event.preventDefault();
      if (key === 'e' || key === 'escape') {
        if (!event.repeat) leave();
      } else {
        held.add(key);
        if (key === ' ') fire();
      }
    },
  };
}
