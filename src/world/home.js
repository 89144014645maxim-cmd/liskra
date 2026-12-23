// The home island: twelve things the player brings back with their stars.
import * as THREE from 'three';
import { flames } from '../gfx/flame.js';
import { TAU, rand, clamp, backOut, seeded } from '../core/math.js';
import { Creature } from '../actors/enemies.js';
import { glowTexture, SHAPE } from '../gfx/textures.js';
import { BUILDS } from '../game/meta.js';

export const SPOTS = {
  campfire: [1.55, 1.3], den: [-2.45, -2.6], garden: [-2.2, 0.5], well: [2.5, -0.8], lamps: [0.4, -3.4],
  swing: [-2.9, -6.2], windmill: [2.75, -5.3], pond: [1.5, -3.0], village: [-1.3, -7.2],
  base: [0.6, -9.6], tower: [0.6, -9.6], beacon: [0.6, -9.6], tree: [-2.7, 3.3], pier: [2.85, 3.0],
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const glow = (color, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

function piece(group, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = !mat.transparent;
  m.receiveShadow = true;
  group.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75));
const cone = (r, h, n = 16) => new THREE.ConeGeometry(r, h, n);

function halo(group, color, size, x, y, z, opacity = 0.6) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

const MAKE = {
  campfire(g, ctx) {
    for (let i = 0; i < 9; i++) piece(g, new THREE.DodecahedronGeometry(0.13), std(0x8d8a86, { flatShading: true }), Math.cos((i / 9) * TAU) * 0.42, 0.07, Math.sin((i / 9) * TAU) * 0.42);
    for (let i = 0; i < 3; i++) piece(g, cyl(0.07, 0.07, 0.62, 8), std(0x6a4020), 0, 0.14, 0, Math.PI / 2 - 0.25, (i / 3) * TAU, 0);
    g.add(flames([{ x: 0, y: 0.14, z: 0, w: 0.72, h: 1.05 }, { x: 0.17, y: 0.14, z: 0.05, w: 0.42, h: 0.66 }, { x: -0.18, y: 0.14, z: 0.02, w: 0.38, h: 0.56 }], { gain: 1.3 }));
    const pool = halo(g, 0xff8a30, 2.8, 0, 0.05, 0);
    ctx.tick((t, dt) => {
      pool.material.opacity = 0.5 + Math.sin(t * 11) * 0.08;
      if (dt > 0 && Math.random() < dt * 8) ctx.vfx.add.emit({ x: g.position.x + rand(-0.15, 0.15), y: 0.5, z: g.position.z, vx: rand(-0.3, 0.3), vy: rand(0.6, 1.6), life: rand(0.8, 1.6), s0: 0.09, s1: 0.01, color: 0xffa030, boost: 3, shape: SHAPE.glow });
    });
  },
  den(g, ctx) {
    piece(g, cyl(0.78, 0.86, 0.95, 20), std(0xf6e2c4), 0, 0.48, 0);
    piece(g, cone(1.18, 0.95, 20), std(0xe0662c, { flatShading: true }), 0, 1.4, 0);
    piece(g, cone(0.86, 0.6, 20), std(0xf08a3a, { flatShading: true }), 0, 1.72, 0);
    for (const s of [-1, 1]) { // fox ears on the roof
      piece(g, cone(0.22, 0.55, 12), std(0xe0662c), s * 0.45, 2.05, 0, 0, 0, -s * 0.35);
      piece(g, cone(0.11, 0.3, 12), std(0xfff0d8), s * 0.45, 2.02, 0.12, 0, 0, -s * 0.35);
    }
    piece(g, new THREE.CircleGeometry(0.29, 24), std(0x6a3a22), 0, 0.3, 0.86, -0.04);
    piece(g, new THREE.TorusGeometry(0.29, 0.045, 8, 28), std(0xffd45a, { metalness: 0.4 }), 0, 0.3, 0.87, -0.04);
    for (const s of [-1, 1]) piece(g, new THREE.CircleGeometry(0.13, 16), glow(0xffd88a, 1.5), s * 0.55, 0.62, 0.63, 0, s * 0.72, 0);
    piece(g, cyl(0.11, 0.11, 0.5, 8), std(0x8a5a4a), 0.52, 1.66, -0.2);
    ctx.tick((t, dt) => { if (dt > 0 && Math.random() < dt * 3) ctx.vfx.alpha.emit({ x: g.position.x + 0.52, y: 1.95, z: g.position.z - 0.2, vx: rand(0, 0.3), vy: rand(0.5, 0.9), life: rand(1.8, 2.8), s0: 0.2, s1: 0.8, color: 0xf4ecff, alpha: 0.4, shape: SHAPE.smoke, spin: rand(-1, 1) }); });
  },
  garden(g, ctx) {
    const r = seeded(9);
    piece(g, box(1.5, 0.12, 1.2), std(0x6a4630), 0, 0.04, 0);
    for (let i = 0; i < 22; i++) {
      const f = new THREE.Group();
      f.position.set((r() - 0.5) * 1.3, 0.1, (r() - 0.5) * 1);
      const h = 0.16 + r() * 0.2, color = [0xff6a9a, 0xffd23a, 0xb47cff, 0xffffff, 0xff8a40][i % 5];
      piece(f, cyl(0.014, 0.018, h, 5), std(0x3a8a30), 0, h / 2, 0);
      for (let k = 0; k < 5; k++) { const p = piece(f, ball(0.052, 8), std(color, { emissive: new THREE.Color(color).multiplyScalar(0.15) }), Math.cos((k / 5) * TAU) * 0.06, h, Math.sin((k / 5) * TAU) * 0.06); p.scale.y = 0.45; }
      piece(f, ball(0.035, 8), std(0xffc020), 0, h + 0.02, 0);
      g.add(f);
      ctx.tick((t) => { f.rotation.z = Math.sin(t * 1.8 + i) * 0.09; });
    }
    for (let i = 0; i < 7; i++) piece(g, box(0.07, 0.34, 0.05), std(0xfff4e0), -0.75 + i * 0.25, 0.17, -0.66);
    piece(g, box(1.6, 0.05, 0.04), std(0xfff4e0), 0, 0.24, -0.66);
  },
  well(g, ctx) {
    piece(g, new THREE.CylinderGeometry(0.55, 0.6, 0.55, 18, 1, true), std(0x98968e, { side: THREE.DoubleSide, flatShading: true }), 0, 0.28, 0);
    piece(g, new THREE.TorusGeometry(0.55, 0.07, 8, 24), std(0xb8b4a8, { flatShading: true }), 0, 0.56, 0, Math.PI / 2);
    const water = piece(g, new THREE.CircleGeometry(0.52, 24), std(0x2a8ad8, { roughness: 0.05, metalness: 0.4, emissive: 0x0a3a6a }), 0, 0.42, 0, -Math.PI / 2);
    for (const s of [-1, 1]) piece(g, box(0.1, 1.15, 0.1), std(0x7a4a2a), s * 0.5, 0.85, 0);
    piece(g, cone(0.82, 0.5, 4), std(0xc04a3a, { flatShading: true }), 0, 1.65, 0, 0, Math.PI / 4);
    const bucket = piece(g, cyl(0.14, 0.11, 0.2, 10), std(0x9a6a3a), 0, 1.0, 0);
    piece(g, cyl(0.03, 0.03, 1.02, 6), std(0x5a3a22), 0, 1.34, 0, 0, 0, Math.PI / 2);
    ctx.tick((t) => { bucket.position.y = 0.98 + Math.sin(t * 1.1) * 0.12; water.scale.setScalar(1 + Math.sin(t * 2) * 0.01); });
  },
  lamps(g, ctx) {
    [[-1.1, 2.6], [0.7, 1.2], [-0.8, -0.8], [0.9, -2.6], [-0.7, -4.2]].forEach(([x, z], i) => {
      piece(g, cyl(0.035, 0.06, 0.95, 8), std(0x3a2c44), x, 0.47, z);
      const lamp = piece(g, ball(0.14, 12), glow(0xffc870, 2), x, 1.05, z);
      piece(g, cone(0.19, 0.15, 8), std(0x40304a, { flatShading: true }), x, 1.23, z);
      const pool = halo(g, 0xffa850, 1.9, x, 0.06, z, 0.34);
      ctx.tick((t) => { const k = 1 + Math.sin(t * 3 + i * 1.7) * 0.08; lamp.scale.setScalar(k); pool.scale.setScalar(k); });
    });
  },
  swing(g, ctx) {
    for (const s of [-1, 1]) for (const f of [-1, 1]) piece(g, cyl(0.05, 0.06, 1.75, 8), std(0x8a5a32), s * 0.78, 0.82, f * 0.25, f * -0.29);
    piece(g, cyl(0.055, 0.055, 1.72, 8), std(0x6a4020), 0, 1.65, 0, 0, 0, Math.PI / 2);
    const seat = new THREE.Group(); seat.position.y = 1.65; g.add(seat);
    for (const s of [-1, 1]) piece(seat, cyl(0.016, 0.016, 1.12, 5), std(0xe8d8b0), s * 0.3, -0.56, 0);
    piece(seat, box(0.76, 0.08, 0.3), std(0xe86a8a), 0, -1.14, 0);
    ctx.tick((t) => { seat.rotation.x = Math.sin(t * 1.7) * 0.34; });
  },
  windmill(g, ctx) {
    piece(g, cyl(0.52, 0.8, 2.3, 12), std(0xfbf0dc, { flatShading: true }), 0, 1.15, 0);
    piece(g, cone(0.72, 0.75, 12), std(0x4a7ad0, { flatShading: true }), 0, 2.67, 0);
    piece(g, box(0.34, 0.55, 0.06), std(0x7a4a2a), 0, 0.28, 0.76, -0.1);
    piece(g, new THREE.CircleGeometry(0.15, 16), glow(0xffd88a, 1.4), 0, 1.35, 0.68, -0.12);
    const rotor = new THREE.Group(); rotor.position.set(0, 2.15, 0.72); g.add(rotor);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = (i / 4) * TAU; rotor.add(arm);
      piece(arm, box(0.07, 1.35, 0.04), std(0x8a5a32), 0, 0.68, 0);
      piece(arm, box(0.34, 0.95, 0.03), std(0xffffff), 0.2, 0.86, 0);
    }
    piece(rotor, ball(0.13, 12), std(0xffd45a, { metalness: 0.5 }));
    ctx.tick((t) => { rotor.rotation.z = -t * 0.9; });
  },
  pond(g, ctx) {
    const water = piece(g, new THREE.CircleGeometry(1.05, 40), std(0x35b0d8, { roughness: 0.04, metalness: 0.45, emissive: 0x0a4a6a }), 0, 0.045, 0, -Math.PI / 2);
    water.scale.y = 0.78;
    const r = seeded(4);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; piece(g, new THREE.DodecahedronGeometry(0.11 + r() * 0.08), std(0xa8a49a, { flatShading: true }), Math.cos(a) * 1.08, 0.05, Math.sin(a) * 0.86); }
    for (let i = 0; i < 4; i++) {
      const pad = piece(g, new THREE.CircleGeometry(0.17, 16, 0.4, TAU - 0.8), std(0x3fa840), (r() - 0.5) * 1.3, 0.07, (r() - 0.5) * 0.9, -Math.PI / 2, 0, r() * 6);
      if (i % 2) piece(g, ball(0.07, 8), std(0xffa0c8, { emissive: 0x501830 }), pad.position.x, 0.12, pad.position.z);
      ctx.tick((t) => { pad.position.y = 0.07 + Math.sin(t * 1.5 + i) * 0.008; });
    }
    let next = 1;
    ctx.tick((t) => {
      if (t < next) return;
      next = t + rand(0.6, 1.8);
      ctx.vfx.ring({ x: g.position.x + rand(-0.6, 0.6), y: 0, z: g.position.z + rand(-0.4, 0.4) }, { mid: 0xbff0ff, core: 0xffffff }, 0.45, 0.9, 0, 0.09);
    });
  },
  village(g, ctx) {
    [[-1.1, 0.2, 0.9, 0xe0465a], [0.15, -0.55, 1.15, 0x4a8ae0], [1.25, 0.35, 0.75, 0xf0a020]].forEach(([x, z, k, c]) => {
      piece(g, cyl(0.3 * k, 0.38 * k, 0.75 * k, 14), std(0xfff0d8), x, 0.37 * k, z);
      const cap = piece(g, new THREE.SphereGeometry(0.62 * k, 24, 14, 0, TAU, 0, Math.PI * 0.52), std(c, { roughness: 0.4 }), x, 0.68 * k, z);
      cap.scale.y = 0.8;
      for (let i = 0; i < 6; i++) piece(g, ball(0.07 * k, 8), std(0xfffaf0), x + Math.cos(i * 1.9) * 0.42 * k, (0.95 + (i % 2) * 0.1) * k, z + Math.abs(Math.sin(i * 1.9)) * 0.42 * k);
      piece(g, new THREE.CircleGeometry(0.11 * k, 14), glow(0xffd070, 1.6), x, 0.36 * k, z + 0.37 * k);
    });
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
    piece(g, cyl(1.5, 1.75, 0.55, 20), std(0xa8a49c, { flatShading: true }), 0, 0.28, 0);
    piece(g, cyl(1.15, 1.3, 0.9, 20), std(0xf6efe0), 0, 0.98, 0);
    piece(g, box(0.5, 0.75, 0.1), std(0x7a3a2a), 0, 0.92, 1.24, -0.08);
    piece(g, new THREE.TorusGeometry(1.2, 0.09, 8, 32), std(0xd84a3a), 0, 1.45, 0, Math.PI / 2);
  },
  tower(g) {
    const radius = (y) => 1.12 - ((y - 1.45) / 3.5) * 0.45;
    for (let i = 0; i < 5; i++) {
      const y = 1.45 + i * 0.7;
      piece(g, cyl(radius(y + 0.7), radius(y), 0.7, 22), std(i % 2 ? 0xf8f2e6 : 0xe0503c), 0, y + 0.35, 0);
      if (i % 2) piece(g, new THREE.CircleGeometry(0.14, 14), glow(0xffd88a, 1.3), 0, y + 0.35, radius(y + 0.35) + 0.015);
    }
    piece(g, cyl(0.95, 0.95, 0.14, 22), std(0x4a3a5a), 0, 5.02, 0);
    piece(g, new THREE.TorusGeometry(0.92, 0.035, 6, 32), std(0xffd45a, { metalness: 0.6 }), 0, 5.4, 0, Math.PI / 2);
    for (let i = 0; i < 12; i++) piece(g, cyl(0.02, 0.02, 0.36, 5), std(0xffd45a, { metalness: 0.6 }), Math.cos((i / 12) * TAU) * 0.92, 5.22, Math.sin((i / 12) * TAU) * 0.92);
  },
  beacon(g, ctx) {
    piece(g, cyl(0.55, 0.55, 0.85, 12), new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, roughness: 0.02, transparent: true, opacity: 0.35, clearcoat: 1 }), 0, 5.52, 0);
    const core = piece(g, new THREE.IcosahedronGeometry(0.34, 2), glow(0xffe08a, 3), 0, 5.52, 0);
    piece(g, cone(0.8, 0.75, 14), std(0xd84a3a, { flatShading: true }), 0, 6.34, 0);
    piece(g, ball(0.14, 12), std(0xffd45a, { metalness: 0.8, emissive: 0x5a3a00 }), 0, 6.8, 0);
    const beams = new THREE.Group(); beams.position.y = 5.52; g.add(beams);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const s of [-1, 1]) piece(beams, new THREE.ConeGeometry(1.1, 9, 20, 1, true).translate(0, -4.5, 0), mat, 0, 0, 0, 0, 0, s * Math.PI / 2);
    let next = 0;
    ctx.tick((t) => {
      beams.rotation.y = t * 0.8; core.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
      if (t > next) { next = t + rand(0.3, 0.9); ctx.vfx.glints({ x: g.position.x + rand(-1.6, 1.6), y: 5 + rand(0, 2), z: g.position.z }, 0xffe8a0, 3, 0.4, 0.5); }
    });
  },
  tree(g, ctx) {
    piece(g, cyl(0.14, 0.2, 0.45, 10), std(0x6a4426), 0, 0.22, 0);
    [[0.95, 0.8], [0.74, 1.35], [0.52, 1.85]].forEach(([r, y]) => {
      piece(g, cone(r, 0.85, 14), std(0x14704a, { flatShading: true }), 0, y, 0);
      piece(g, new THREE.TorusGeometry(r * 0.72, 0.022, 6, 40), glow(0xffd45a, 1.4), 0, y - 0.2, 0, Math.PI / 2);
    });
    const colors = [0xff4d6d, 0xffd04a, 0x4cd8ff, 0x8affb0, 0xc98cff];
    for (let i = 0; i < 24; i++) {
      const h = 0.55 + (i / 24) * 1.55, a = i * 2.4, r = Math.max(0.12, (2.35 - h) * 0.46);
      const b = piece(g, ball(0.07, 10), glow(colors[i % 5], 1.8), Math.cos(a) * r, h, Math.sin(a) * r);
      ctx.tick((t) => { b.scale.setScalar(1 + Math.max(0, Math.sin(t * 3 + i * 1.7)) * 0.35); });
    }
    const star = piece(g, new THREE.OctahedronGeometry(0.2), glow(0xffe880, 2.6), 0, 2.42, 0);
    [[-0.55, 0.45, 0xe83a5a], [0.5, 0.55, 0x3a7ae8], [0.05, 0.8, 0x8a4ae0]].forEach(([x, z, color]) => {
      piece(g, box(0.34, 0.28, 0.3), std(color, { roughness: 0.4 }), x, 0.14, z, 0, x);
      piece(g, box(0.36, 0.06, 0.07), std(0xffd45a, { metalness: 0.7 }), x, 0.29, z, 0, x);
    });
    halo(g, 0xffc870, 3.2, 0, 0.06, 0, 0.3);
    ctx.tick((t) => { star.rotation.y = t * 1.6; });
  },
  pier(g, ctx) {
    for (let i = 0; i < 6; i++) piece(g, box(1.3, 0.09, 0.26), std(i % 2 ? 0x8a5a32 : 0x7a4c28), 0, 0.14, -0.75 + i * 0.3);
    for (const x of [-0.62, 0.62]) for (const z of [-0.75, 0.75]) piece(g, cyl(0.07, 0.08, 0.7, 8), std(0x5a3a22), x, 0.3, z);
    [0xffc870, 0xff8ab0, 0x8affc8, 0x9ac0ff].forEach((color, i) => {
      const x = i % 2 ? 0.62 : -0.62, z = i < 2 ? -0.75 : 0.75;
      const light = piece(g, ball(0.08, 10), glow(color, 2.2), x, 0.82, z);
      piece(g, cyl(0.14, 0.14, 0.28, 16), new THREE.MeshPhysicalMaterial({ color: 0xd8f6ff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.3 }), x, 0.81, z);
      ctx.tick((t) => { light.position.y = 0.82 + Math.sin(t * 2.4 + i) * 0.05; });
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
      piece(g, cyl(1.5, 1.75, 0.4, 20), std(0x6e6c6a, { flatShading: true }), 0, 0.2, 0);
      piece(g, new THREE.CylinderGeometry(0.95, 1.2, 1.5, 14, 1, true, 0.6, 4.6), std(0x8a8580, { side: THREE.DoubleSide, flatShading: true }), 0, 1.1, 0);
      for (let i = 0; i < 12; i++) piece(g, box(0.3 + rubble() * 0.4, 0.2 + rubble() * 0.2, 0.3), std(0x807a74, { flatShading: true }), (rubble() - 0.5) * 3.6, 0.15, (rubble() - 0.3) * 2.2, rubble(), rubble() * 6, rubble());
      this.group.add(g);
    }
    BUILDS.slice(0, level).forEach((b) => this.add(b.id));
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
    for (const fn of this.tickers) fn(this.time, dt);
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
      m.geometry?.dispose();
      if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); }
    });
    this.group = null;
  }
}
