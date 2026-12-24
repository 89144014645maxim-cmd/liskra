// The home island: fourteen things the player brings back with their stars.
import * as THREE from 'three';
import { flames } from '../gfx/flame.js';
import { TAU, rand, clamp, backOut, seeded, pick } from '../core/math.js';
import { Creature } from '../actors/enemies.js';
import { SHAPE, glowTexture } from '../gfx/textures.js';
import { BUILDS } from '../game/meta.js';
import { WIND, mat, plain, iron, brass, glowing, beam, lathe, tube, rock, instanced, bake, coneRoof, gableRoof, stoneRing, leaves, firs, contact, spill, water, boxUV, rustle, spruce } from './craft.js';

export const SPOTS = {
  campfire: [-1.6, 4.7], den: [-2.45, -2.6], garden: [-2.2, 0.5], well: [2.5, -0.8], lamps: [0.4, -3.4],
  swing: [-2.9, -6.2], windmill: [2.75, -5.3], pond: [1.5, -3.0], village: [-1.3, -7.2],
  base: [0.6, -9.6], tower: [0.6, -9.6], beacon: [0.6, -9.6], tree: [-2.7, 3.3], pier: [2.85, 3.0],
};

function piece(group, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = !material.transparent;
  m.receiveShadow = true;
  group.add(m);
  return m;
}
const put = (group, obj, x = 0, y = 0, z = 0, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; group.add(obj); return obj; };
const sub = (group, x = 0, y = 0, z = 0, ry = 0) => put(group, new THREE.Group(), x, y, z, ry);
const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75));

// Window glass: a lamp somewhere inside, brighter low down.
let paneTex;
function pane() {
  if (paneTex) return paneTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const warm = g.createRadialGradient(30, 44, 4, 32, 36, 48);
  warm.addColorStop(0, '#fff6c8'); warm.addColorStop(0.45, '#ffc25a'); warm.addColorStop(1, '#a04a14');
  g.fillStyle = warm; g.fillRect(0, 0, 64, 64);
  // Curtains drawn to the sides.
  g.fillStyle = 'rgba(150,40,40,.75)';
  for (const [x, s] of [[0, 1], [64, -1]]) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + s * 26, 12, x + s * 8, 64); g.lineTo(x, 64); g.fill(); }
  paneTex = new THREE.CanvasTexture(c);
  paneTex.colorSpace = THREE.SRGBColorSpace;
  paneTex.userData.shared = true;
  return paneTex;
}

// A lit window with a turned wooden frame, cross bars, sill and flower box. Faces +z.
function window_(group, ctx, r, x, y, z, ry = 0, { box = false, seed = 1 } = {}) {
  const w = sub(group, x, y, z, ry);
  piece(w, new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ map: pane(), color: new THREE.Color(1.5, 1.4, 1.25) }), 0, 0, 0.01);
  const frame = mat('wood', 0x8a5a34);
  piece(w, new THREE.TorusGeometry(r, r * 0.2, 8, 28), frame, 0, 0, 0.03);
  piece(w, beam(r * 0.13, r * 2, 0.04), frame, 0, 0, 0.035);
  piece(w, beam(r * 2, r * 0.13, 0.04), frame, 0, 0, 0.035);
  piece(w, beam(r * 2.5, r * 0.22, r * 0.6), mat('stone', 0xd8d0c0), 0, -r * 1.14, 0.05);
  if (box) {
    const s = seeded(seed);
    piece(w, beam(r * 2.3, r * 0.6, r * 0.6), mat('wood', 0xa0603a), 0, -r * 1.55, 0.1);
    const blooms = Array.from({ length: 16 }, () => ({ p: [(s() - 0.5) * r * 2, -r * 1.22 + s() * r * 0.25, 0.1 + (s() - 0.5) * 0.12], s: 0.6 + s() * 0.8, c: pick([0xff5a7a, 0xffd23a, 0xff8ac0, 0xffffff]) }));
    w.add(instanced(new THREE.IcosahedronGeometry(r * 0.17, 1), plain(0xffffff, { emissive: 0x2a1018 }), blooms, false));
    w.add(instanced(new THREE.IcosahedronGeometry(r * 0.2, 0), plain(0x3a8a3a), blooms.map((b) => ({ p: [b.p[0] + 0.02, b.p[1] - r * 0.14, b.p[2] - 0.02], s: 1 })), false));
  }
  return w;
}

// An arched plank door with iron straps and a ring, set in a stone arch. Faces +z.
function door(group, w, h, x, z, color = 0x8a4a2a) {
  const d = sub(group, x, 0, z);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(-w / 2, h - w / 2); shape.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); shape.lineTo(w / 2, 0);
  piece(d, boxUV(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }), 0.42), mat('wood', color));
  for (const y of [h * 0.22, h * 0.62]) piece(d, beam(w * 0.85, 0.045, 0.02), iron(), -w * 0.04, y, 0.085);
  piece(d, new THREE.TorusGeometry(0.045, 0.012, 8, 16), brass(), w * 0.22, h * 0.42, 0.095);
  const arch = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; arch.push({ p: [-Math.cos(a) * (w / 2 + 0.07), h - w / 2 + Math.sin(a) * (w / 2 + 0.07), 0.03], r: [0, 0, Math.PI / 2 - a], c: i % 2 ? 0xc8c0b0 : 0xa8a094 }); }
  for (let y = 0.07; y < h - w / 2 - 0.06; y += 0.14) for (const s of [-1, 1]) arch.push({ p: [s * (w / 2 + 0.07), y, 0.03], c: 0xb8b0a2 });
  d.add(instanced(beam(0.11, 0.135, 0.13, 0.03, 0.4), mat('stone', 0xffffff), arch));
  return d;
}

// A hanging lantern: iron cage around a flickering light.
function lantern(group, ctx, x, y, z, phase = 0, pool = 1.6) {
  const l = sub(group, x, y, z);
  const light = piece(l, ball(0.065, 12), glowing(0xffc060, 2.6));
  piece(l, cyl(0.085, 0.085, 0.17, 6), new THREE.MeshPhysicalMaterial({ color: 0xffe0a0, roughness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }));
  piece(l, new THREE.ConeGeometry(0.13, 0.09, 6), iron(), 0, 0.13, 0);
  piece(l, cyl(0.1, 0.07, 0.035, 6), iron(), 0, -0.1, 0);
  for (let i = 0; i < 6; i++) piece(l, cyl(0.007, 0.007, 0.17, 4), iron(), Math.cos((i / 6) * TAU) * 0.086, 0, Math.sin((i / 6) * TAU) * 0.086);
  const glowPool = put(group, spill(0xffa040, pool, 0.3), x, 0.06, z);
  ctx.tick((t) => {
    const k = 1 + Math.sin(t * 7 + phase) * 0.06 + Math.sin(t * 17 + phase * 3) * 0.04;
    light.scale.setScalar(k);
    glowPool.material.opacity = 0.3 * k * k;
  });
  return l;
}

const smoke = (ctx, x, y, z, dt, rate = 4) => {
  if (dt > 0 && Math.random() < dt * rate) ctx.vfx.alpha.emit({ x, y, z, vx: rand(0.05, 0.3), vy: rand(0.4, 0.8), vz: rand(-0.08, 0.08), life: rand(2.4, 3.6), s0: 0.14, s1: 0.75, color: 0xd8d0e8, alpha: 0.34, shape: SHAPE.smoke, spin: rand(-0.7, 0.7) });
};

// A little pair of fluttering wings.
function butterfly(group, ctx, color, cx, cz, i) {
  const b = sub(group);
  const wing = new THREE.CircleGeometry(0.07, 10).rotateX(-Math.PI / 2).translate(0.065, 0, 0);
  const skin = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.3), side: THREE.DoubleSide });
  const a = piece(b, wing, skin), c = piece(b, wing, skin);
  c.rotation.y = Math.PI;
  a.castShadow = c.castShadow = false;
  ctx.tick((t) => {
    const u = t * 0.5 + i * 2.4;
    b.position.set(cx + Math.sin(u * 1.3) * 0.8 + Math.sin(u * 3.1) * 0.15, 0.65 + Math.sin(u * 2.2) * 0.25, cz + Math.cos(u) * 0.55);
    b.rotation.y = -u * 1.3;
    const flap = Math.sin(t * 17 + i) * 1.1;
    a.rotation.z = flap; c.rotation.z = flap;
  });
}

// Wrapping paper: stripes, dots, stars and snowflakes.
const papers = [];
function wrapping(kind) {
  if (papers[kind]) return papers[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = ['#a8142c', '#eee6d6', '#15663c', '#1c3f8c'][kind];
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = g.strokeStyle = ['#f4e6c0', '#b3182e', '#f0d890', '#cfe4ff'][kind];
  if (kind === 1) { g.lineWidth = 11; for (let x = -128; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 128, 128); g.stroke(); } }
  else for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    const cx = x * 32 + (y % 2) * 16, cy = y * 32;
    g.lineWidth = 2;
    if (kind === 0) { g.beginPath(); g.arc(cx, cy, 5, 0, TAU); g.fill(); }
    else for (let a = 0; a < 3; a++) { const u = Math.cos((a / 3) * Math.PI) * (kind === 2 ? 7 : 9), v = Math.sin((a / 3) * Math.PI) * (kind === 2 ? 7 : 9); g.beginPath(); g.moveTo(cx - u, cy - v); g.lineTo(cx + u, cy + v); g.stroke(); }
  }
  papers[kind] = new THREE.CanvasTexture(c);
  papers[kind].colorSpace = THREE.SRGBColorSpace;
  papers[kind].userData.shared = true;
  return papers[kind];
}

const MAKE = {
  campfire(g, ctx) {
    put(g, contact(1.9, 1.9, 0.6));
    piece(g, new THREE.CircleGeometry(0.46, 28).rotateX(-Math.PI / 2), mat('stone', 0x3a2c26), 0, 0.04, 0);
    g.add(stoneRing(0.48, 0.13, 0x9a9690, { seed: 4, y: 0.07 }));
    // Charred logs leaning into each other, pale rings on the cut ends.
    for (let i = 0; i < 5; i++) {
      const log = sub(g, 0, 0.17, 0, (i / 5) * TAU);
      const wood = piece(log, cyl(0.055, 0.07, 0.56, 9), mat('bark', 0x5a3a26), 0.14, 0, 0, 0, 0, Math.PI / 2 - 0.45);
      piece(wood, new THREE.CircleGeometry(0.07, 12).rotateX(Math.PI / 2), mat('wood', 0xe0b080), 0, -0.281, 0);
    }
    const embers = Array.from({ length: 14 }, (_, i) => ({ p: [Math.cos(i * 2.4) * (i % 4) * 0.07, 0.07, Math.sin(i * 2.4) * (i % 4) * 0.07], s: 0.6 + (i % 3) * 0.3 }));
    const coal = glowing(0xff4a08, 1.8);
    g.add(instanced(rock(0.055, 2, 0.6), coal, embers, false));
    g.add(flames([{ x: 0, y: 0.12, z: 0, w: 0.66, h: 1.0 }, { x: 0.16, y: 0.12, z: 0.06, w: 0.4, h: 0.62 }, { x: -0.17, y: 0.12, z: 0.03, w: 0.36, h: 0.54 }], { gain: 1.3 }));
    // A kettle on a forked stick.
    for (const s of [-1, 1]) { piece(g, tube([[s * 0.62, 0, 0], [s * 0.6, 0.7, 0], [s * 0.54, 1.02, 0]], 0.028, 6, 8), mat('bark', 0x7a5638)); }
    piece(g, cyl(0.018, 0.018, 1.2, 6), iron(), 0, 0.97, 0, 0, 0, Math.PI / 2);
    const kettle = sub(g, 0, 0.97, 0);
    piece(kettle, cyl(0.008, 0.008, 0.14, 4), iron(), 0, -0.07, 0);
    piece(kettle, lathe([[0.001, 0], [0.11, 0.01], [0.145, 0.09], [0.1, 0.17], [0.04, 0.19]], 20), plain(0x8a4a30, { metalness: 0.8, roughness: 0.3 }), 0, -0.33, 0);
    piece(kettle, tube([[0.12, -0.25, 0], [0.2, -0.2, 0], [0.24, -0.13, 0]], 0.022, 6, 8), brass());
    // Log seats.
    for (const [x, z, ry] of [[1.02, 0.25, 1.2], [-0.35, -0.98, 0.25]]) {
      const seat = sub(g, x, 0.13, z, ry);
      piece(seat, cyl(0.14, 0.15, 0.78, 12), mat('bark', 0x8a603e), 0, 0, 0, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) piece(seat, new THREE.CircleGeometry(0.138, 16), mat('wood', 0xd8a870), s * 0.392, 0, 0, 0, s * Math.PI / 2, 0);
      put(g, contact(1.1, 0.6, 0.5), x, 0.04, z, ry);
    }
    const pool = put(g, spill(0xff7a20, 4.4, 0.5));
    ctx.tick((t, dt) => {
      const flicker = Math.sin(t * 11) * 0.06 + Math.sin(t * 23.7) * 0.04;
      pool.material.opacity = 0.46 + flicker;
      pool.scale.setScalar(1 + flicker * 0.5);
      coal.color.setRGB(1, 0.24, 0.02).multiplyScalar(1.6 + Math.sin(t * 5) * 0.5 + flicker * 3);
      kettle.rotation.x = Math.sin(t * 1.3) * 0.07;
      if (dt > 0 && Math.random() < dt * 12) ctx.vfx.add.emit({ x: g.position.x + rand(-0.2, 0.2), y: 0.45, z: g.position.z + rand(-0.1, 0.1), vx: rand(-0.35, 0.35), vy: rand(0.8, 2.2), vz: rand(-0.2, 0.2), life: rand(0.9, 2), s0: 0.07, s1: 0.01, color: pick([0xffb040, 0xff7018]), boost: 3.2, drag: 0.4, shape: SHAPE.glow });
      smoke(ctx, g.position.x, 1.25, g.position.z, dt, 2.5);
    });
  },

  den(g, ctx) {
    put(g, contact(2.8, 2.6, 0.62));
    g.add(stoneRing(0.86, 0.14, 0xa49a8a, { seed: 6, y: 0.1 }));
    g.add(stoneRing(0.84, 0.12, 0x8f877a, { seed: 9, y: 0.26 }));
    piece(g, lathe([[0.82, 0.3], [0.8, 0.7], [0.83, 1.12], [0.86, 1.16]], 36, 0.9), mat('plaster', 0xf4dcb8));
    // Timber frame.
    const timber = mat('wood', 0x7a4a2c);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; piece(g, beam(0.075, 0.86, 0.06), timber, Math.sin(a) * 0.815, 0.73, Math.cos(a) * 0.815, 0, a, 0); }
    piece(g, new THREE.TorusGeometry(0.83, 0.05, 8, 40), timber, 0, 1.12, 0, Math.PI / 2);
    put(g, coneRoof(1.22, 1.3, 0xff7e3c, { rows: 10, seed: 3 }), 0, 1.1, 0);
    piece(g, ball(0.09, 14), brass(), 0, 2.46, 0);
    for (const s of [-1, 1]) { // fox ears on the roof
      const ear = sub(g, s * 0.5, 1.86, 0.22); ear.rotation.z = -s * 0.42;
      piece(ear, lathe([[0.2, 0], [0.17, 0.22], [0.08, 0.45], [0.001, 0.6]], 20, 0.5), mat('cloth', 0xd8621e));
      piece(ear, lathe([[0.11, 0], [0.09, 0.14], [0.04, 0.28], [0.001, 0.38]], 14, 0.4), mat('cloth', 0xfff0dc), 0, 0.02, 0.1);
      piece(ear, new THREE.ConeGeometry(0.062, 0.14, 14), plain(0x3a1a14), 0, 0.55, 0);
    }
    door(g, 0.52, 0.82, 0, 0.8);
    for (const s of [-1, 1]) window_(g, ctx, 0.14, Math.sin(s * 0.78) * 0.83, 0.74, Math.cos(s * 0.78) * 0.83, s * 0.78, { box: true, seed: s + 3 });
    // Brick chimney.
    piece(g, beam(0.27, 0.85, 0.27, 0.02, 0.5), mat('blocks', 0xc87058), 0.56, 1.75, -0.22);
    piece(g, beam(0.34, 0.09, 0.34, 0.02, 0.5), mat('stone', 0x8a8078), 0.56, 2.2, -0.22);
    piece(g, cyl(0.06, 0.07, 0.16, 10), mat('blocks', 0x9a4a3a), 0.56, 2.32, -0.22);
    // Doorstep, firewood and a lantern.
    piece(g, beam(0.62, 0.09, 0.34, 0.03), mat('stone', 0xbcb4a4), 0, 0.05, 1.02);
    const logs = [];
    for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) logs.push({ p: [-0.98, 0.09 + row * 0.13, 0.28 - k * 0.15 - row * 0.07], r: [0, 0, Math.PI / 2], s: 1, c: pick([0xffffff, 0xd0b8a0]) });
    g.add(instanced(cyl(0.072, 0.072, 0.4, 10), mat('bark', 0x8a5c3a), logs));
    g.add(instanced(new THREE.CircleGeometry(0.07, 12), mat('wood', 0xecbc80), logs.map((l) => ({ p: [-0.778, l.p[1], l.p[2]], r: [0, Math.PI / 2, 0] }))));
    lantern(g, ctx, 0.46, 0.78, 0.98, 1);
    piece(g, tube([[0.4, 1.02, 0.74], [0.44, 1.02, 0.9], [0.46, 0.95, 0.98]], 0.014, 5, 8), iron());
    // Ivy creeping up one side.
    const ivy = Array.from({ length: 70 }, (_, i) => { const u = i / 70, a = -1.5 + Math.sin(u * 9) * 0.28 + rand(-0.16, 0.16); return { x: Math.sin(a) * 0.87, y: 0.2 + u * 0.95 + rand(-0.05, 0.05), z: Math.cos(a) * 0.87, r: 0.07, color: 0x3f8a34 }; });
    g.add(leaves(ivy, { per: 34, size: 0.1 }));
    put(g, spill(0xffa848, 2.6, 0.34), 0, 0.06, 1.25);
    ctx.tick((t, dt) => smoke(ctx, g.position.x + 0.56, 2.45, g.position.z - 0.22, dt, 3.5));
  },

  garden(g, ctx) {
    const r = seeded(9);
    put(g, contact(2.3, 1.9, 0.5));
    const planks = mat('wood', 0x9a6a42);
    for (const [w, x, z, ry] of [[1.6, 0, 0.62, 0], [1.6, 0, -0.62, 0], [1.24, 0.77, 0, Math.PI / 2], [1.24, -0.77, 0, Math.PI / 2]]) piece(g, beam(w, 0.2, 0.09), planks, x, 0.1, z, 0, ry, 0);
    for (const x of [-0.78, 0.78]) for (const z of [-0.63, 0.63]) piece(g, beam(0.13, 0.28, 0.13), planks, x, 0.14, z);
    piece(g, beam(1.5, 0.12, 1.18, 0.02, 0.5), mat('stone', 0x4a2e1e), 0, 0.09, 0);
    const stems = [], petals = [], hearts = [], greens = [];
    const tints = [0xff6a9a, 0xffd23a, 0xb47cff, 0xffffff, 0xff8a40];
    for (let i = 0; i < 34; i++) {
      const x = (r() - 0.5) * 1.35, z = (r() - 0.5) * 1, h = 0.2 + r() * 0.24, c = tints[i % 5], k = 0.75 + r() * 0.5;
      stems.push({ p: [x, 0.15 + h / 2, z], s: [1, h, 1] });
      for (let p = 0; p < 6; p++) { const a = (p / 6) * TAU; petals.push({ p: [x + Math.cos(a) * 0.045 * k, 0.15 + h, z + Math.sin(a) * 0.045 * k], r: [0, -a, 0.35], s: [k, k, k], c }); }
      hearts.push({ p: [x, 0.165 + h, z], s: k });
      greens.push({ x, y: 0.2, z, r: 0.08, color: 0x4a9a38 });
    }
    g.add(instanced(cyl(0.012, 0.016, 1, 5), plain(0x3a8a30), stems));
    g.add(instanced(ball(0.045, 10).scale(1.15, 0.28, 0.62), plain(0xffffff, { roughness: 0.45, emissive: 0x141010 }), petals, false));
    g.add(instanced(ball(0.028, 8), plain(0xffc020, { emissive: 0x5a3a00 }), hearts, false));
    g.add(leaves(greens, { per: 70, size: 0.14 }));
    // Pumpkins and a watering can.
    for (const [x, z, k] of [[0.95, 0.4, 1], [1.12, 0.12, 0.66]]) {
      const ribs = Array.from({ length: 9 }, (_, i) => ({ p: [x + Math.cos((i / 9) * TAU) * 0.07 * k, 0.13 * k, z + Math.sin((i / 9) * TAU) * 0.07 * k], s: [0.62 * k, 0.9 * k, 0.62 * k] }));
      g.add(instanced(ball(0.15, 16), plain(0xf08020, { roughness: 0.45 }), ribs));
      piece(g, tube([[x, 0.25 * k, z], [x + 0.02, 0.33 * k, z], [x + 0.08, 0.35 * k, z + 0.02]], 0.022 * k, 6, 8), mat('bark', 0x5a7a30));
    }
    const can = sub(g, -1.04, 0.02, 0.42, -0.6);
    const tin = plain(0x6aa0b8, { metalness: 0.7, roughness: 0.35 });
    piece(can, cyl(0.14, 0.16, 0.24, 18), tin, 0, 0.12, 0);
    piece(can, tube([[0.13, 0.08, 0], [0.26, 0.2, 0], [0.34, 0.3, 0]], 0.028, 8, 8), tin);
    piece(can, new THREE.TorusGeometry(0.11, 0.016, 8, 20, Math.PI), tin, -0.02, 0.24, 0);
    for (let i = 0; i < 3; i++) butterfly(g, ctx, [0xffc040, 0x7ad0ff, 0xff8ad0][i], 0, 0, i);
  },

  well(g, ctx) {
    put(g, contact(2, 2, 0.62));
    for (let i = 0; i < 4; i++) g.add(stoneRing(0.55, 0.115, 0xa29c90, { seed: 3 + i, y: 0.08 + i * 0.145, count: 17 }));
    g.add(stoneRing(0.57, 0.11, 0xc4beb0, { seed: 8, y: 0.66, count: 16, squash: 0.45 }));
    const moss = Array.from({ length: 26 }, () => { const a = rand(0, TAU); return { x: Math.cos(a) * 0.63, y: rand(0.02, 0.3), z: Math.sin(a) * 0.63, r: 0.05, color: 0x5a8a30 }; });
    g.add(leaves(moss, { per: 60, size: 0.09 }));
    const pool = water(0.5);
    pool.position.y = 0.52;
    g.add(pool);
    const post = mat('wood', 0x8a5632);
    for (const s of [-1, 1]) {
      piece(g, beam(0.12, 1.45, 0.12), post, s * 0.58, 1.0, 0);
      piece(g, beam(0.08, 0.4, 0.08), post, s * 0.45, 1.5, 0, 0, 0, s * 0.75);
    }
    put(g, gableRoof(1.5, 1.05, 0.46, 0xf0624a, 7), 0, 1.68, 0);
    const winch = sub(g, 0, 1.45, 0);
    piece(winch, cyl(0.055, 0.055, 1.22, 12), mat('bark', 0x8a5c3a), 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = -3; i <= 3; i++) piece(winch, new THREE.TorusGeometry(0.064, 0.012, 6, 16), mat('cloth', 0xd8c090), i * 0.028, 0, 0, 0, Math.PI / 2, 0);
    const crank = sub(winch, 0.66, 0, 0);
    piece(crank, tube([[0, 0, 0], [0.04, 0, 0], [0.05, -0.16, 0], [0.16, -0.17, 0]], 0.018, 6, 12), iron());
    const rope = piece(g, cyl(0.011, 0.011, 1, 5).translate(0, -0.5, 0), mat('cloth', 0xd8c090), 0.02, 1.42, 0.06);
    const bucket = sub(g, 0.02, 1.0, 0.06);
    piece(bucket, lathe([[0.001, 0], [0.11, 0], [0.135, 0.2], [0.12, 0.2], [0.1, 0.02]], 18, 0.35), mat('wood', 0xa87044, { side: THREE.DoubleSide }));
    for (const y of [0.05, 0.16]) piece(bucket, new THREE.TorusGeometry(0.117 + y * 0.12, 0.009, 6, 24), iron(), 0, y, 0, Math.PI / 2);
    piece(bucket, new THREE.TorusGeometry(0.12, 0.01, 6, 20, Math.PI), iron(), 0, 0.2, 0);
    let drip = 0;
    ctx.tick((t) => {
      const lift = Math.sin(t * 0.7) * 0.2;
      bucket.position.y = 0.84 + lift;
      bucket.rotation.z = Math.sin(t * 1.9) * 0.07;
      rope.scale.y = 1.42 - (0.84 + lift) - 0.32;
      crank.rotation.x = lift * 14;
      if (lift > 0 && t > drip) {
        drip = t + rand(0.3, 0.8);
        ctx.vfx.add.emit({ x: g.position.x + rand(-0.06, 0.1), y: bucket.position.y, z: g.position.z + 0.06, vy: -0.4, gravity: 5, life: 0.25, s0: 0.06, s1: 0.04, color: 0xbfeaff, boost: 1.8, shape: SHAPE.glow });
        ctx.vfx.ring({ x: g.position.x + rand(-0.1, 0.1), y: 0.5, z: g.position.z }, { mid: 0x9adfff, core: 0xffffff }, 0.34, 0.8, 0.2, 0.53);
      }
    });
  },

  lamps(g, ctx) {
    const path = [[-1.1, 2.6], [0.7, 1.2], [-0.8, -0.8], [0.9, -2.6], [-0.7, -4.2]];
    path.forEach(([x, z], i) => {
      put(g, contact(0.6, 0.6, 0.55), x, 0.035, z);
      piece(g, rock(0.11, i + 1, 0.6), mat('stone', 0x8a847a), x, 0.05, z);
      piece(g, cyl(0.032, 0.055, 1.18, 10), iron(), x, 0.59, z);
      for (const y of [0.16, 1.0]) piece(g, new THREE.TorusGeometry(0.052, 0.014, 6, 16), brass(), x, y, z, Math.PI / 2);
      const s = i % 2 ? -1 : 1;
      piece(g, tube([[x, 1.12, z], [x + s * 0.1, 1.3, z], [x + s * 0.24, 1.28, z], [x + s * 0.26, 1.17, z]], 0.018, 6, 16), iron());
      lantern(g, ctx, x + s * 0.26, 1.03, z, i * 1.7, 2.3);
    });
    // Moths circling the light.
    ctx.tick((t, dt) => {
      if (dt <= 0 || Math.random() > dt * 9) return;
      const i = Math.floor(rand(0, path.length)), [x, z] = path[i], s = i % 2 ? -1 : 1, a = rand(0, TAU);
      ctx.vfx.add.emit({ x: x + s * 0.26 + Math.cos(a) * 0.22, y: 1.03 + rand(-0.12, 0.18), z: z + Math.sin(a) * 0.22, vx: -Math.sin(a) * 0.7, vy: rand(-0.2, 0.2), vz: Math.cos(a) * 0.7, life: 0.55, s0: 0.05, s1: 0.015, color: 0xfff0c0, boost: 2.4, shape: SHAPE.glow });
    });
    // Paper lanterns strung between two posts.
    const a = [-3.7, 1.75, -0.9], b = [-3.7, 1.75, -4.4];
    for (const p of [a, b]) piece(g, beam(0.08, 1.85, 0.08), mat('wood', 0x7a4a2c), p[0], 0.9, p[2]);
    const sag = (u) => [a[0] + Math.sin(u * Math.PI) * 0.12, a[1] - Math.sin(u * Math.PI) * 0.34, a[2] + (b[2] - a[2]) * u];
    piece(g, tube([0, 0.25, 0.5, 0.75, 1].map(sag), 0.008, 4, 24), plain(0x2a2430));
    for (let i = 1; i < 9; i++) {
      const hang = sub(g, ...sag(i / 9));
      const color = [0xff7a4a, 0xffc84a, 0xff6a9a, 0x7ad8ff][i % 4];
      piece(hang, ball(0.11, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.25, roughness: 0.8 }), 0, -0.14, 0).scale.y = 0.85;
      for (const y of [-0.045, -0.235]) piece(hang, cyl(0.045, 0.045, 0.025, 10), iron(), 0, y, 0);
      ctx.tick((t) => { hang.rotation.x = Math.sin(t * 1.4 + i) * 0.14; hang.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.1; });
    }
  },

  swing(g, ctx) {
    put(g, contact(2.4, 1.3, 0.45));
    const bark = mat('bark', 0x8a603c);
    for (const s of [-1, 1]) for (const f of [-1, 1]) piece(g, cyl(0.06, 0.08, 2.0, 10), bark, s * 0.86, 0.94, f * 0.33, f * -0.33, 0, 0);
    piece(g, cyl(0.075, 0.075, 2.05, 10), bark, 0, 1.88, 0, 0, 0, Math.PI / 2);
    const vines = Array.from({ length: 40 }, (_, i) => ({ x: -0.95 + i * 0.05, y: 1.92 + Math.sin(i * 1.3) * 0.06, z: Math.cos(i * 1.7) * 0.07, r: 0.08, color: i % 5 ? 0x4a9a3a : 0xff8ab0 }));
    g.add(leaves(vines, { per: 50, size: 0.12 }));
    const seat = sub(g, 0, 1.88, 0);
    for (const s of [-1, 1]) piece(seat, tube([[s * 0.34, 0, 0], [s * 0.335, -0.65, 0], [s * 0.34, -1.3, 0]], 0.02, 6, 16), mat('cloth', 0xd8bc88));
    piece(seat, beam(0.82, 0.07, 0.32), mat('wood', 0xb07844), 0, -1.3, 0);
    piece(seat, beam(0.56, 0.09, 0.26, 0.04, 0.3), mat('cloth', 0xe8607a), 0, -1.23, 0);
    ctx.tick((t, dt) => {
      seat.rotation.x = Math.sin(t * 1.6) * 0.36;
      if (dt > 0 && Math.random() < dt * 2) ctx.vfx.alpha.emit({ x: g.position.x + rand(-1, 1), y: 1.9, z: g.position.z, vx: rand(0.1, 0.5), vy: -0.35, vz: rand(-0.2, 0.3), life: 4, s0: 0.11, s1: 0.09, color: pick([0xffb0c8, 0xffd0e0]), alpha: 0.95, shape: SHAPE.glow, spin: rand(-3, 3) });
    });
  },

  windmill(g, ctx) {
    put(g, contact(2.8, 2.6, 0.62));
    piece(g, lathe([[0.86, 0], [0.74, 0.75], [0.7, 0.95]], 32, 0.95), mat('blocks', 0xb8aa98));
    piece(g, lathe([[0.7, 0.95], [0.56, 2.0], [0.52, 2.36]], 32, 0.9), mat('plaster', 0xf6e8d0));
    for (const y of [0.95, 2.34]) piece(g, new THREE.TorusGeometry(y < 1 ? 0.71 : 0.53, 0.055, 8, 40), mat('wood', 0x6a4028), 0, y, 0, Math.PI / 2);
    put(g, coneRoof(0.76, 0.92, 0x5a94e0, { rows: 8, width: 0.16, seed: 11, curve: 1.15 }), 0, 2.32, 0);
    piece(g, ball(0.075, 12), brass(), 0, 3.3, 0);
    door(g, 0.4, 0.66, 0, 0.78, 0x7a4228);
    window_(g, ctx, 0.13, 0, 1.42, 0.65, 0, { box: true, seed: 4 });
    window_(g, ctx, 0.1, Math.sin(-1) * 0.6, 1.78, Math.cos(-1) * 0.6, -1);
    // Flour sacks by the door.
    for (const [x, z, k] of [[0.62, 0.72, 1], [0.86, 0.5, 0.82]]) {
      piece(g, lathe([[0.001, 0], [0.15, 0.02], [0.17, 0.13], [0.11, 0.26], [0.045, 0.3], [0.07, 0.36]], 16, 0.3), mat('cloth', 0xe0cca0, { side: THREE.DoubleSide }), x, 0, z).scale.setScalar(k);
    }
    const rotor = sub(g, 0, 2.08, 0.82);
    piece(g, cyl(0.07, 0.09, 0.42, 12), mat('wood', 0x6a4028), 0, 2.08, 0.66, Math.PI / 2, 0, 0);
    const wood = mat('wood', 0xa06c40), sail = mat('cloth', 0xf4ead4, { side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const arm = sub(rotor);
      arm.rotation.z = (i / 4) * TAU + 0.2;
      piece(arm, beam(0.07, 1.46, 0.055), wood, 0, 0.73, 0);
      for (let k = 0; k < 6; k++) piece(arm, beam(0.38, 0.03, 0.028), wood, 0.19, 0.42 + k * 0.2, 0.01);
      piece(arm, beam(0.028, 1.06, 0.028), wood, 0.37, 0.92, 0.01);
      const cloth = new THREE.PlaneGeometry(0.33, 1.02, 6, 10);
      const p = cloth.attributes.position;
      for (let v = 0; v < p.count; v++) p.setZ(v, -Math.sin((p.getX(v) / 0.33 + 0.5) * Math.PI) * 0.07 * (1 - Math.abs(p.getY(v)) * 0.9));
      cloth.computeVertexNormals();
      piece(arm, cloth, sail, 0.2, 0.93, -0.01);
    }
    piece(rotor, ball(0.11, 14), brass(), 0, 0, 0.05);
    ctx.tick((t, dt) => {
      rotor.rotation.z = -t * 0.75 - Math.sin(t * 0.9) * 0.12;
      if (dt > 0 && Math.random() < dt * 5) ctx.vfx.add.emit({ x: g.position.x + rand(-1.3, 1.3), y: rand(1.2, 3), z: g.position.z + 1, vx: rand(0.8, 1.6), vy: rand(-0.1, 0.2), life: rand(0.5, 0.9), s0: 0.04, s1: 0.01, color: 0xfff6d8, boost: 1.5, shape: SHAPE.glow });
    });
  },

  pond(g, ctx) {
    put(g, contact(3, 2.4, 0.35));
    const pool = water(1.05);
    pool.scale.z = 0.78;
    pool.position.y = 0.07;
    g.add(pool);
    const r = seeded(4);
    g.add(stoneRing(1.11, 0.15, 0x9a968a, { seed: 12, y: 0.07, z: 0.78, count: 24 }));
    g.add(stoneRing(1.26, 0.085, 0xb4ac9c, { seed: 14, y: 0.03, z: 0.8, count: 34 }));
    // Koi gliding under the lilies.
    for (let i = 0; i < 3; i++) {
      const koi = sub(g);
      const skin = plain([0xff7a20, 0xfff0e0, 0xff4a2a][i], { emissive: [0x6a2800, 0x505050, 0x6a1000][i], roughness: 0.3 });
      piece(koi, ball(0.09, 14), skin).scale.set(0.55, 0.3, 1.45);
      const tail = piece(koi, new THREE.ConeGeometry(0.07, 0.13, 3).rotateX(Math.PI / 2), skin, 0, 0, -0.17);
      tail.scale.y = 0.18;
      ctx.tick((t) => {
        const a = t * (0.5 + i * 0.13) + i * 2.1, k = 0.4 + i * 0.14;
        koi.position.set(Math.cos(a) * k, 0.085, Math.sin(a) * k * 0.72);
        koi.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.72);
        tail.rotation.y = Math.sin(t * 8 + i) * 0.5;
      });
    }
    for (let i = 0; i < 6; i++) {
      const x = (r() - 0.5) * 1.35, z = (r() - 0.5) * 0.9;
      const pad = piece(g, new THREE.CircleGeometry(0.1 + r() * 0.08, 20, 0.35, TAU - 0.7).rotateX(-Math.PI / 2), plain(i % 2 ? 0x3f9a40 : 0x52ac44), x, 0.1, z, 0, r() * 6, 0);
      if (i % 3 === 0) {
        const bloom = sub(g, x, 0.13, z);
        for (let p = 0; p < 14; p++) { const a = (p / 14) * TAU, ring = p % 2; piece(bloom, ball(0.04, 10), plain(ring ? 0xffa8d0 : 0xffe0ee, { emissive: 0x602040 }), Math.cos(a) * (0.04 + ring * 0.025), 0.02 - ring * 0.015, Math.sin(a) * (0.04 + ring * 0.025), 0, -a, 0.55).scale.set(1.3, 0.3, 0.6); }
        piece(bloom, ball(0.025, 8), glowing(0xffd040, 1.6), 0, 0.045, 0);
        ctx.tick((t) => { bloom.position.y = 0.13 + Math.sin(t * 1.5 + i) * 0.008; });
      }
      ctx.tick((t) => { pad.position.y = 0.1 + Math.sin(t * 1.5 + i) * 0.008; });
    }
    // Reeds and cattails.
    const blades = [], heads = [];
    for (let i = 0; i < 46; i++) {
      const a = 3.4 + r() * 1.9 + (i > 30 ? 2.3 : 0), x = Math.cos(a) * (1.15 + r() * 0.2), z = Math.sin(a) * (0.9 + r() * 0.2), h = 0.35 + r() * 0.55;
      blades.push({ p: [x, 0, z], r: [(r() - 0.5) * 0.35, r() * 6, (r() - 0.5) * 0.35], s: [1, h, 1] });
      if (i % 6 === 0) heads.push({ p: [x, h + 0.08, z], s: 1 });
    }
    g.add(instanced(cyl(0.006, 0.022, 1, 5).translate(0, 0.5, 0), rustle(plain(0x6a9a3a), 0.018, 'reed'), blades));
    g.add(instanced(new THREE.CapsuleGeometry(0.035, 0.13, 4, 8), rustle(plain(0x7a4a24, { roughness: 0.9 }), 0.018, 'cattail'), heads));
    let next = 1;
    ctx.tick((t, dt) => {
      if (dt > 0 && Math.random() < dt * 2) ctx.vfx.add.emit({ x: g.position.x + rand(-1, 1), y: 0.15, z: g.position.z + rand(-0.7, 0.7), vy: rand(0.1, 0.35), life: rand(1.6, 2.6), s0: 0.07, s1: 0.02, color: 0x9affe0, boost: 2, shape: SHAPE.glow });
      if (t < next) return;
      next = t + rand(0.5, 1.5);
      ctx.vfx.ring({ x: g.position.x + rand(-0.6, 0.6), y: 0, z: g.position.z + rand(-0.4, 0.4) }, { mid: 0xbff0ff, core: 0xffffff }, 0.4, 1, 0, 0.1);
    });
  },

  village(g, ctx) {
    [[-1.1, 0.2, 0.9, 0xd03a4a], [0.15, -0.55, 1.15, 0x3a72c8], [1.25, 0.35, 0.75, 0xe09018]].forEach(([x, z, k, c], n) => {
      const h = sub(g, x, 0, z);
      h.scale.setScalar(k);
      put(h, contact(1.6, 1.6, 0.6));
      piece(h, lathe([[0.42, 0], [0.34, 0.14], [0.29, 0.42], [0.33, 0.75]], 26, 0.55), mat('plaster', 0xf8e8cc));
      // Cap with its gills.
      piece(h, lathe([[0.66, 0.66], [0.68, 0.74], [0.62, 0.9], [0.45, 1.08], [0.22, 1.18], [0.001, 1.21]], 36, 0.8), mat('cloth', c, { roughness: 0.5 }));
      piece(h, lathe([[0.3, 0.74], [0.66, 0.66]], 36, 0.3), mat('wood', 0xf0d0a0, { side: THREE.DoubleSide }));
      const gills = Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU; return { p: [Math.cos(a) * 0.47, 0.695, Math.sin(a) * 0.47], r: [0, -a, 0.2] }; });
      h.add(instanced(beam(0.34, 0.035, 0.012), plain(0xd8b488), gills, false));
      const spots = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, lift = 0.25 + (i % 3) * 0.25;
        const rr = 0.66 * Math.cos(lift * 1.2), y = 0.72 + 0.5 * Math.sin(lift * 1.2);
        spots.push({ p: [Math.cos(a) * rr, y, Math.sin(a) * rr], q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * 0.7, Math.sin(lift * 1.2) + 0.35, Math.sin(a) * 0.7).normalize()), s: [1, 0.3, 1].map((v) => v * (0.7 + (i % 2) * 0.55)) });
      }
      h.add(instanced(ball(0.09, 14), plain(0xfff4e0, { emissive: 0x302818 }), spots));
      door(h, 0.22, 0.38, 0, 0.3, 0x8a4a2a);
      window_(h, ctx, 0.07, Math.sin(0.95) * 0.31, 0.42, Math.cos(0.95) * 0.31, 0.95);
      piece(h, cyl(0.045, 0.055, 0.28, 8), mat('blocks', 0x9a6a58), -0.28, 1.14, -0.08);
      put(h, spill(0xffb050, 1.5, 0.35), 0, 0.06, 0.55);
      ctx.tick((t, dt) => smoke(ctx, g.position.x + x - 0.28 * k, 1.3 * k, g.position.z + z - 0.08, dt, 1.4));
    });
    const tufts = Array.from({ length: 22 }, (_, i) => ({ x: -1.7 + i * 0.16 + rand(-0.1, 0.1), y: 0.06, z: rand(0.35, 0.8), r: 0.09, color: pick([0x4a9a3a, 0x6aaa40]) }));
    g.add(leaves(tufts, { per: 60, size: 0.13 }));
    // Friends who came back to live here.
    [0, 1].forEach((i) => {
      const c = new Creature(ctx.scene, ctx.vfx, 'shroom', i ? 1 : 3);
      c.spawnT = 5;
      c.face.mood = 'happy';
      ctx.actors.push(c);
      ctx.tick((t, dt) => {
        const a = t * (0.22 + i * 0.07) + i * 3;
        c.pos.set(g.position.x + Math.cos(a) * 1.9, 0, g.position.z + 1.3 + Math.sin(a * 2) * 0.45);
        c.root.scale.setScalar(0.55);
        c.update(dt, t, { x: 0, z: 6 });
      });
    });
  },

  base(g) {
    put(g, contact(5, 4.6, 0.6));
    g.add(stoneRing(1.66, 0.27, 0x9a948a, { seed: 21, y: 0.14 }));
    g.add(stoneRing(1.55, 0.23, 0xaaa498, { seed: 22, y: 0.42 }));
    piece(g, lathe([[1.6, 0.3], [1.46, 0.55], [0.001, 0.56]], 40, 1), mat('stone', 0x8a857c));
    piece(g, lathe([[1.3, 0.5], [1.18, 1.3], [1.14, 1.46]], 40, 1.1), mat('blocks', 0xe8ddc8));
    door(g, 0.56, 0.84, 0, 1.24, 0x6a3426).position.y = 0.52;
    piece(g, new THREE.TorusGeometry(1.2, 0.1, 10, 48), mat('stone', 0xc8c0b0), 0, 1.45, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) piece(g, beam(0.9 - i * 0.08, 0.13, 0.22, 0.03), mat('stone', 0xb0a898), 0, 0.06 + i * 0.125, 2.05 - i * 0.2);
  },

  tower(g, ctx) {
    const radius = (y) => 1.12 - ((y - 1.45) / 3.5) * 0.45;
    // Painted brickwork, one band at a time, with a stone course between.
    for (let i = 0; i < 5; i++) {
      const y = 1.45 + i * 0.7;
      piece(g, lathe([[radius(y), y], [radius(y + 0.7), y + 0.7]], 40, 0.95), mat('blocks', i % 2 ? 0xf6f0e2 : 0xc84434));
      piece(g, new THREE.TorusGeometry(radius(y) + 0.005, 0.032, 8, 48), mat('stone', 0xd8d0c0), 0, y, 0, Math.PI / 2);
      if (i % 2) window_(g, ctx, 0.13, 0, y + 0.36, radius(y + 0.36) + 0.005);
    }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; piece(g, beam(0.11, 0.24, 0.3), mat('wood', 0x4a3428), Math.sin(a) * 0.72, 4.85, Math.cos(a) * 0.72, 0.4, a, 0); }
    piece(g, lathe([[0.6, 4.92], [0.98, 4.96], [1.0, 5.08], [0.001, 5.09]], 40, 0.8), mat('stone', 0x6a6070));
    const rail = iron();
    for (const y of [5.28, 5.46]) piece(g, new THREE.TorusGeometry(0.94, y > 5.4 ? 0.028 : 0.014, 8, 48), rail, 0, y, 0, Math.PI / 2);
    g.add(instanced(cyl(0.014, 0.014, 0.38, 6), rail, Array.from({ length: 28 }, (_, i) => ({ p: [Math.cos((i / 28) * TAU) * 0.94, 5.27, Math.sin((i / 28) * TAU) * 0.94] }))));
  },

  beacon(g, ctx) {
    piece(g, cyl(0.56, 0.56, 0.86, 16), new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, roughness: 0.02, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false }), 0, 5.52, 0);
    for (let i = 0; i < 10; i++) piece(g, beam(0.04, 0.9, 0.04), iron(), Math.cos((i / 10) * TAU) * 0.57, 5.52, Math.sin((i / 10) * TAU) * 0.57);
    const core = piece(g, new THREE.IcosahedronGeometry(0.27, 3), glowing(0xffe08a, 3.4), 0, 5.52, 0);
    const lens = sub(g, 0, 5.52, 0);
    for (let i = 0; i < 3; i++) piece(lens, new THREE.TorusGeometry(0.38 - Math.abs(i - 1) * 0.05, 0.016, 8, 32), brass(), 0, (i - 1) * 0.22, 0, Math.PI / 2);
    piece(g, lathe([[0.74, 5.94], [0.6, 6.0], [0.46, 6.22], [0.26, 6.46], [0.07, 6.62], [0.001, 6.64]], 24, 0.5), plain(0xa83428, { metalness: 0.55, roughness: 0.35 }));
    piece(g, new THREE.TorusGeometry(0.67, 0.045, 8, 40), brass(), 0, 5.97, 0, Math.PI / 2);
    piece(g, ball(0.12, 16), brass(), 0, 6.72, 0);
    piece(g, cyl(0.012, 0.012, 0.5, 6), iron(), 0, 7.0, 0);
    const vane = sub(g, 0, 7.16, 0);
    piece(vane, new THREE.ConeGeometry(0.07, 0.2, 4).rotateZ(-Math.PI / 2), brass(), 0.22, 0, 0);
    piece(vane, beam(0.46, 0.022, 0.022), brass());
    piece(vane, beam(0.16, 0.13, 0.014), brass(), -0.24, 0, 0);
    // Soft shafts of light, fading with distance.
    const beams = sub(g, 0, 5.52, 0);
    const shaft = new THREE.ShaderMaterial({
      vertexShader: `varying float vU; varying vec3 vN, vV; void main(){ vU = -position.y/9.0; vec4 m = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -m.xyz; gl_Position = projectionMatrix*m; }`,
      fragmentShader: `varying float vU; varying vec3 vN, vV; void main(){ float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float a = soft * pow(max(1.0 - vU, 0.0), 1.6) * 0.42; gl_FragColor = vec4(1.0, 0.88, 0.58, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (const s of [-1, 1]) {
      const cone = new THREE.ConeGeometry(1.15, 9, 24, 8, true).translate(0, -4.5, 0);
      piece(beams, cone, shaft, 0, 0, 0, 0, 0, s * Math.PI / 2).castShadow = false;
    }
    let next = 0;
    ctx.tick((t) => {
      beams.rotation.y = t * 0.6; lens.rotation.y = t * 0.6; core.scale.setScalar(1 + Math.sin(t * 4) * 0.07);
      vane.rotation.y = Math.sin(t * 0.4) * 0.8 + Math.sin(t * 1.7) * 0.1;
      if (t > next) { next = t + rand(0.3, 0.9); ctx.vfx.glints({ x: g.position.x + rand(-1.6, 1.6), y: 5 + rand(0, 2), z: g.position.z }, 0xffe8a0, 3, 0.4, 0.5); }
    });
  },

  tree(g, ctx) {
    const r = seeded(63);
    put(g, contact(3.4, 3.2, 0.5));
    // A drift of snow for the tree to stand in.
    const snow = plain(0xdcecff, { roughness: 0.82, emissive: 0x223248 });
    const drift = [[0, 0, 1.25], [0.75, 0.55, 0.55], [-0.8, 0.45, 0.5], [0.2, -0.85, 0.6], [-0.35, 0.9, 0.42], [0.95, -0.3, 0.4]];
    g.add(instanced(rock(0.5, 13, 0.16), snow, drift.map(([x, z, k]) => ({ p: [x, 0.02, z], r: [0, r() * 6, 0], s: k * 2 * 0.9 })), false));
    const { group, tips } = spruce(2.95, 0.98, { seed: 4 });
    g.add(group);
    // Glass balls in three classic colours hang from the bough ends.
    const hang = tips.filter((q) => q.t > 0.02 && q.t < 0.9).sort(() => r() - 0.5);
    const glass = [[0xb3122c, 0.92, 0.14], [0xe0a830, 0.95, 0.2], [0xe6e2da, 0.95, 0.12], [0xb3122c, 0.25, 0.62]];
    const balls = glass.map(() => []), caps = [], threads = [];
    hang.slice(0, 42).forEach((q, i) => {
      const k = 0.052 + r() * 0.03 + (1 - q.t) * 0.014, x = q.x * 0.97, z = q.z * 0.97, y = q.y - k - 0.035;
      balls[i % 4].push({ p: [x, y, z], s: k });
      caps.push({ p: [x, y + k, z], s: k / 0.07 });
      threads.push({ p: [x, y + k + 0.03, z], s: [1, 0.06, 1] });
    });
    glass.forEach(([color, metalness, roughness], i) => g.add(instanced(ball(1, 22), plain(color, { metalness, roughness, envMapIntensity: 2.6, emissive: new THREE.Color(color).multiplyScalar(0.16) }), balls[i])));
    g.add(instanced(cyl(0.022, 0.022, 0.026, 8), brass(), caps, false));
    g.add(instanced(cyl(0.003, 0.003, 1, 4), brass(), threads, false));
    // Pine cones and red satin bows.
    g.add(instanced(rock(0.06, 8, 1.7), mat('bark', 0xb08058), hang.slice(42, 54).map((q) => ({ p: [q.x * 0.93, q.y - 0.07, q.z * 0.93], r: [r() * 0.4, r() * 6, r() * 0.4], s: 0.75 + r() * 0.3 }))));
    const satin = plain(0xc0142c, { roughness: 0.28, metalness: 0.35, emissive: 0x3a0008 });
    const loop = new THREE.TorusGeometry(0.05, 0.017, 8, 18).scale(1.35, 0.8, 0.5);
    hang.slice(54, 63).forEach((q) => {
      const bow = sub(g, q.x * 1.02, q.y + 0.02, q.z * 1.02, Math.atan2(q.x, q.z));
      for (const s of [-1, 1]) {
        piece(bow, loop, satin, s * 0.062, 0.006, 0, 0, 0, s * 0.35);
        piece(bow, beam(0.032, 0.17, 0.008, 0.002), satin, s * 0.035, -0.085, 0.006, 0, 0, s * 0.32);
      }
      piece(bow, ball(0.024, 10), satin);
    });
    // Gold beads drape in scallops; warm fairy lights sit deep among the needles.
    const reach = (y) => 0.98 * Math.pow(Math.max(0, 1 - (y - 0.3) / 2.33), 0.82) + 0.13;
    const beads = [], lamps = [[], []];
    for (const [y0, drop, swags] of [[0.78, 0.17, 7], [1.35, 0.14, 6], [1.9, 0.11, 5]]) {
      for (let i = 0; i < swags * 16; i++) {
        const a = (i / (swags * 16)) * TAU, sag = Math.sin(((i % 16) / 16) * Math.PI);
        const y = y0 - sag * drop, rr = reach(y) * (0.9 + sag * 0.05);
        beads.push({ p: [Math.cos(a) * rr, y, Math.sin(a) * rr], s: i % 16 ? 1 : 1.9 });
      }
    }
    for (let i = 0; i < 170; i++) {
      const u = Math.pow(i / 170, 1.15), y = 0.42 + u * 2.15, a = i * 2.399 + (r() - 0.5) * 0.5, rr = reach(y) * (0.78 + r() * 0.2);
      lamps[i % 2].push({ p: [Math.cos(a) * rr, y + (r() - 0.5) * 0.09, Math.sin(a) * rr], s: 0.8 + r() * 0.5 });
    }
    g.add(instanced(ball(0.017, 8), plain(0xffc84a, { metalness: 0.9, roughness: 0.2, envMapIntensity: 2.4, emissive: 0x5a3800 }), beads, false));
    const lit = lamps.map((list) => {
      const m = new THREE.MeshBasicMaterial({ color: 0xffc070 });
      g.add(instanced(ball(0.019, 8), m, list, false));
      return m;
    });
    const haze = new THREE.Points(new THREE.BufferGeometry().setFromPoints(lamps[0].concat(lamps[1]).map((l) => new THREE.Vector3(...l.p))),
      new THREE.PointsMaterial({ map: glowTexture(), color: 0xffa040, size: 0.24, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(haze);
    // A faceted golden star with a soft halo.
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, rr = i % 2 ? 0.065 : 0.17; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    const top = piece(g, new THREE.ExtrudeGeometry(star, { depth: 0.01, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.005), new THREE.MeshStandardMaterial({ color: 0xffd070, emissive: 0xc88818, emissiveIntensity: 1.1, metalness: 0.9, roughness: 0.18, flatShading: true }), 0, 3.06, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd070, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(0, 3.06, 0); halo.scale.setScalar(0.85); g.add(halo);
    // Presents in patterned paper with proper ribbons.
    [[-0.74, 0.62, 0, 0.36, 0.26, 0.5], [0.7, 0.72, 1, 0.3, 0.3, -0.4], [0.16, 1.02, 2, 0.24, 0.17, 0.25], [-0.3, 0.98, 1, 0.18, 0.2, -0.7], [0.98, 0.18, 3, 0.26, 0.2, 0.9]].forEach(([x, z, kind, w, h, ry]) => {
      const box = sub(g, x, 0.05, z, ry);
      const paper = plain(0xffffff, { map: wrapping(kind), roughness: 0.42, metalness: 0.12 });
      const ribbon = kind === 1 ? satin : plain(0xf0c860, { roughness: 0.25, metalness: 0.7, emissive: 0x2a1c00 });
      piece(box, beam(w, h, w * 0.86, 0.012, w), paper, 0, h / 2, 0);
      for (const [bw, bd] of [[w * 0.15, w * 0.875], [w * 1.015, w * 0.15]]) piece(box, beam(bw, h * 1.02, bd, 0.004), ribbon, 0, h / 2, 0);
      for (const s of [-1, 1]) {
        piece(box, new THREE.TorusGeometry(w * 0.13, w * 0.035, 8, 18).scale(1.3, 0.75, 0.6), ribbon, s * w * 0.15, h + w * 0.08, 0, 0, 0, s * 0.45);
        piece(box, beam(w * 0.3, 0.008, w * 0.09, 0.002), ribbon, s * w * 0.2, h + 0.012, w * 0.12, 0, s * -0.55, 0);
      }
    });
    put(g, spill(0xffb860, 3.8, 0.3));
    ctx.tick((t, dt) => {
      top.rotation.y = Math.sin(t * 0.7) * 0.5;
      halo.material.opacity = 0.45 + Math.sin(t * 2.3) * 0.12;
      lit.forEach((m, i) => m.color.setRGB(1, 0.66, 0.32).multiplyScalar(2.1 + Math.sin(t * 2.2 + i * Math.PI) * 0.75));
      haze.material.opacity = 0.3 + Math.sin(t * 2.2) * 0.05;
      if (dt > 0 && Math.random() < dt * 4) ctx.vfx.alpha.emit({ x: g.position.x + rand(-1.2, 1.2), y: rand(2.4, 3.4), z: g.position.z + rand(-0.8, 1), vx: rand(-0.12, 0.12), vy: rand(-0.55, -0.3), life: 4, s0: 0.055, s1: 0.04, color: 0xf4f9ff, alpha: 0.9, shape: SHAPE.glow });
      if (dt > 0 && Math.random() < dt * 2) ctx.vfx.glints({ x: g.position.x + rand(-0.5, 0.5), y: rand(0.8, 2.6), z: g.position.z + rand(0.2, 0.7) }, 0xfff2c8, 1, 0.2, 0.2);
    });
  },

  pier(g, ctx) {
    const r = seeded(14);
    put(g, contact(2.4, 2.6, 0.45));
    const pool = water(1.3, { deep: 0x041c38, shallow: 0x15607a });
    pool.scale.x = 0.82; pool.position.set(0, 0.045, 0.1);
    g.add(pool);
    g.add(stoneRing(1.36, 0.13, 0x8a8a84, { seed: 33, y: 0.04, count: 30 }));
    for (let i = 0; i < 9; i++) piece(g, beam(1.02 + r() * 0.12, 0.065, 0.185, 0.015), mat('wood', i % 3 ? 0x9a6a42 : 0x80542e), (r() - 0.5) * 0.04, 0.2 + r() * 0.012, -0.82 + i * 0.2, 0, (r() - 0.5) * 0.06, 0);
    const bark = mat('bark', 0x7a5436);
    for (const x of [-0.54, 0.54]) for (const z of [-0.78, 0, 0.78]) {
      piece(g, cyl(0.065, 0.08, 0.62, 10), bark, x, 0.31, z);
      for (let k = 0; k < 3; k++) piece(g, new THREE.TorusGeometry(0.075, 0.014, 6, 16), mat('cloth', 0xd8c090), x, 0.42 + k * 0.026, z, Math.PI / 2);
    }
    for (const x of [-0.54, 0.54]) piece(g, tube([[x, 0.55, -0.78], [x, 0.4, -0.39], [x, 0.55, 0], [x, 0.4, 0.39], [x, 0.55, 0.78]], 0.016, 6, 24), mat('cloth', 0xd8c090));
    for (const x of [-0.54, 0.54]) { piece(g, cyl(0.03, 0.04, 0.5, 8), bark, x, 0.85, -0.78); lantern(g, ctx, x, 1.22, -0.78, x * 5, 1.5); }
    // A little rowing boat tied alongside.
    const boat = sub(g, 0.85, 0.1, 0.35, 0.12);
    const hull = new THREE.SphereGeometry(0.5, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2).scale(0.55, 0.5, 1.15);
    piece(boat, boxUV(hull, 0.45), mat('wood', 0xa04a34, { side: THREE.DoubleSide }), 0, 0.2, 0);
    piece(boat, new THREE.TorusGeometry(0.275, 0.025, 8, 36).scale(1, 2.09, 1), mat('wood', 0xe8c890), 0, 0.2, 0, Math.PI / 2);
    for (const z of [-0.2, 0.18]) piece(boat, beam(0.48, 0.03, 0.11), mat('wood', 0xc89a64), 0, 0.17, z);
    ctx.tick((t, dt) => {
      boat.position.y = 0.07 + Math.sin(t * 1.3) * 0.022;
      boat.rotation.z = Math.sin(t * 1.1) * 0.06;
      boat.rotation.x = Math.sin(t * 0.8) * 0.03;
      if (dt > 0 && Math.random() < dt * 1.2) ctx.vfx.ring({ x: g.position.x + 0.85, y: 0, z: g.position.z + 0.35 + rand(-0.3, 0.3) }, { mid: 0x9adfff, core: 0xffffff }, 0.55, 1.2, 0, 0.08);
    });
  },
};

export class Home {
  constructor(scene, vfx) {
    this.scene = scene;
    this.vfx = vfx;
    this.group = null;
    this.tickers = [];
    this.actors = [];
    this.parts = {};
    this.time = 0;
    this.drops = [];
  }

  // Show the first `level` builds (and the broken lighthouse until its base is back).
  show(level) {
    this.clear();
    this.group = new THREE.Group();
    this.scene.add(this.group);
    const rubble = seeded(11);
    if (level < 10) {
      const g = new THREE.Group();
      g.position.set(SPOTS.base[0], 0, SPOTS.base[1]);
      put(g, contact(5, 4.4, 0.55));
      g.add(stoneRing(1.66, 0.27, 0x7a766e, { seed: 41, y: 0.14 }));
      piece(g, new THREE.CylinderGeometry(0.95, 1.2, 1.5, 24, 1, true, 0.6, 4.6), mat('blocks', 0x9a948a, { side: THREE.DoubleSide }), 0, 1.0, 0);
      g.add(instanced(rock(0.2, 7, 0.8), mat('stone', 0x8a847a), Array.from({ length: 22 }, () => ({ p: [(rubble() - 0.5) * 3.8, 0.12, (rubble() - 0.3) * 2.4], r: [rubble(), rubble() * 6, rubble()], s: 0.5 + rubble() }))));
      this.group.add(g);
    }
    BUILDS.slice(0, level).forEach((b) => this.add(b.id));
    bake(this.group, (t) => this.tickers.forEach((fn) => fn(t, 0)));
  }

  add(id) {
    const g = new THREE.Group();
    const [x, z] = SPOTS[id];
    // The lamp path is laid out in island coordinates; everything else sits on its spot.
    if (id !== 'lamps') g.position.set(x, 0, z);
    this.group.add(g);
    MAKE[id](g, { vfx: this.vfx, scene: this.scene, actors: this.actors, tick: (fn) => this.tickers.push(fn) });
    this.parts[id] = g;
    return g;
  }

  // Cinematic: pieces fall into place one after another with a bounce.
  construct(id, onPiece) {
    const g = this.add(id);
    const children = [...g.children].sort((a, b) => a.position.y - b.position.y);
    const gap = Math.min(0.09, 1.5 / children.length);
    children.forEach((c, i) => {
      this.drops.push({ node: c, y: c.position.y, scale: c.scale.clone(), t: -i * gap, i, onPiece });
      c.visible = false;
    });
    return children.length * gap + 0.6;
  }

  update(dt) {
    if (!this.group) return;
    this.time += dt;
    WIND.value = this.time;
    for (const fn of this.tickers) fn(this.time, dt);
    // Fireflies over the grass and petals from the pink tree.
    if (dt > 0 && Math.random() < dt * 5) this.vfx.add.emit({ x: rand(-4, 4), y: rand(0.2, 1.4), z: rand(-6, 6), vx: rand(-0.25, 0.25), vy: rand(-0.1, 0.25), vz: rand(-0.25, 0.25), life: rand(2, 4), s0: 0.1, s1: 0.03, color: pick([0xd8ff7a, 0xffe880]), boost: 2.6, shape: SHAPE.glow });
    if (dt > 0 && Math.random() < dt * 2.5) this.vfx.alpha.emit({ x: rand(-5.8, -3), y: rand(1.6, 2.8), z: rand(-9, 2), vx: rand(0.2, 0.7), vy: rand(-0.45, -0.2), vz: rand(-0.1, 0.4), life: 5, s0: 0.09, s1: 0.07, color: pick([0xffb0c8, 0xffd8e4, 0xffc070]), alpha: 0.95, shape: SHAPE.glow, spin: rand(-3, 3) });
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      if (d.t < 0) continue;
      const k = clamp(d.t / 0.45, 0, 1);
      d.node.visible = true;
      d.node.position.y = d.y + (1 - k) ** 2 * 3.2;
      const s = backOut(clamp(k * 1.4, 0, 1));
      d.node.scale.copy(d.scale).multiplyScalar(Math.max(0.01, s));
      if (k >= 1) {
        d.node.position.y = d.y;
        d.node.scale.copy(d.scale);
        this.drops.splice(i, 1);
        d.onPiece?.(d.i, d.node);
      }
    }
  }

  clear() {
    this.actors.forEach((a) => a.dispose());
    this.actors = [];
    this.tickers = [];
    this.drops = [];
    this.parts = {};
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse((m) => {
      if (!m.geometry?.userData.shared) m.geometry?.dispose();
      if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); }
    });
    this.group = null;
  }
}
