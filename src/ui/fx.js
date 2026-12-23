// A light particle layer over the menus: bursts, comets and drifting sparkles.
const COLORS = ['#fff3a0', '#ffd45a', '#ff8ac8', '#8ae8ff', '#ffffff'];
let canvas = null, g = null, parts = [], comets = [], running = false, last = 0, dpr = 1;

function setup() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'fxlayer';
  document.body.appendChild(canvas);
  g = canvas.getContext('2d');
}
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}
function star(x, y, r, color, turn) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * Math.PI * 2, k = i % 2 ? r * 0.34 : r;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.fill();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  resize();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  g.globalCompositeOperation = 'lighter';
  for (let i = comets.length - 1; i >= 0; i--) {
    const c = comets[i];
    c.t += dt / c.dur;
    const k = Math.min(1, c.t), e = k * k * (3 - 2 * k);
    const x = c.from.x + (c.to.x - c.from.x) * e + Math.sin(k * Math.PI) * c.bend;
    const y = c.from.y + (c.to.y - c.from.y) * e - Math.sin(k * Math.PI) * 40;
    star(x, y, 14, c.color, now / 90);
    for (let n = 0; n < 2; n++) parts.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.45, age: 0, r: 4 + Math.random() * 4, color: c.color, g: 0 });
    if (k >= 1) { comets.splice(i, 1); c.done?.(); }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.age += dt;
    if (p.age >= p.life) { parts.splice(i, 1); continue; }
    p.vx *= 1 - dt * 2.4; p.vy = p.vy * (1 - dt * 2.4) + p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = 1 - p.age / p.life;
    g.globalAlpha = Math.min(1, k * 1.6);
    star(p.x, p.y, p.r * (0.4 + k), p.color, p.age * 6);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (parts.length || comets.length) requestAnimationFrame(frame);
  else { running = false; g.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}
function run() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}
export const centerOf = (node) => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
export function burst(at, { count = 22, speed = 240, size = 6, colors = COLORS } = {}) {
  setup();
  if (parts.length > 500) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.75);
    parts.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.55 + Math.random() * 0.5, age: 0, r: size * (0.5 + Math.random()), color: colors[i % colors.length], g: 260 });
  }
  run();
}
export function comet(from, to, done, color = '#fff3a0', dur = 0.42) {
  setup();
  comets.push({ from, to, t: 0, dur, color, done, bend: (Math.random() - 0.5) * 120 });
  run();
}
