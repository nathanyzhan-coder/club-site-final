// A cylindrical skybox for the ship's yaw-only camera. Bake it once, then
// sample by ray direction so walking moves the window frame, never the stars.
const turn = Math.PI * 2;
const width = 3072;
const height = 960;
const radius = width / turn;

function buildSky() {
  const sky = document.createElement('canvas');
  sky.width = width + 1;
  sky.height = height;
  const ctx = sky.getContext('2d')!;
  let seed = 839;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  ctx.fillStyle = '#03091b';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  function glow(x: number, y: number, size: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  for (let i = 0; i < 1900; i++) {
    const x = random() * width;
    const angle = x / radius;
    const y = height / 2 + 48 * Math.sin(angle * 4) + 19 * Math.sin(angle * 9)
      + (random() + random() - 1) * 92;
    const size = 8 + random() * 64;
    const color = Math.sin(angle * 5) > 0 ? '#2655a10e' : '#63389510';
    glow(x, y, size, color);
    if (x < size || x > width - size) glow(x < size ? x + width : x - width, y, size, color);
  }
  for (let i = 0; i < 5300; i++) {
    const x = random() * width;
    const y = random() * height;
    const brightness = random() ** 5;
    if (brightness > .92) glow(x, y, 6, '#6cbaff88');
    ctx.fillStyle = i % 7 ? '#b6e1ff' : '#ffddb1';
    ctx.globalAlpha = .35 + brightness * .65;
    ctx.fillRect(x, y, 1 + brightness * 2, 1 + brightness);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  function planet(x: number, y: number, r: number, rim: string, surface: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = rim;
    ctx.shadowBlur = r * .18;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, turn);
    const light = ctx.createRadialGradient(r * .34, r * .36, r * .48, 0, 0, r);
    light.addColorStop(0, '#050b20');
    light.addColorStop(.62, '#102448');
    light.addColorStop(.94, surface);
    light.addColorStop(1, rim);
    ctx.fillStyle = light;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    ctx.rotate(-.3);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff14' : '#06102822';
      ctx.beginPath();
      ctx.ellipse((random() - .5) * r * 2, (random() - .5) * r * 2, random() * r * .65, random() * r * .035, 0, 0, turn);
      ctx.fill();
    }
    ctx.restore();
  }
  planet(width * .25 - 147, height / 2 + 49, 98, '#9dfaff', '#287dcc');
  planet(width * .25 + 102, height / 2 - 40, 13, '#ffeacc', '#af826e');
  planet(width * .75 + 82, height / 2 + 14, 62, '#ffedbc', '#cf6049');
  // Two-pixel samples at the panorama seam wrap back to the first column.
  ctx.drawImage(sky, 0, 0, 1, height, width, 0, 1, height);
  return sky;
}

let sky: HTMLCanvasElement | undefined;
export function drawSkyColumn(ctx: CanvasRenderingContext2D, column: number, angle: number,
  projection: number, horizon: number, top: number, bottom: number) {
  const screenHeight = ctx.canvas.height;
  const start = Math.max(0, Math.round(top));
  const end = Math.min(screenHeight, Math.round(bottom));
  if (end <= start) return;
  sky ??= buildSky();
  const u = (angle / turn + .5) % 1;
  const sourceX = Math.floor((u < 0 ? u + 1 : u) * width);
  const scale = radius * projection / screenHeight;
  const sourceY = height / 2 + (start - horizon) * scale;
  ctx.drawImage(sky, sourceX, sourceY, 2, (end - start) * scale, column, start, 2, end - start);
}
