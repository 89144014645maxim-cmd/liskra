// Gloom creatures, four bosses and Fonya the owl. All share squash, recoil, spawn/death
// animation and status visuals; each builder only describes its body and idle motion.
import * as THREE from 'three';
import { flames } from '../gfx/flame.js';
import { TAU, rand, clamp, lerp, damp, Spring, elasticOut, backOut, seeded } from '../core/math.js';
import { Face, facePatch } from './face.js';
import { paint, furMesh, furQuality } from './fur.js';
import { Hero } from './hero.js';
import { buildDrake } from './drake.js';
import { newFoes } from './newfoes.js';
import { softCone } from './hats.js';
import { zTexture } from './foxActs.js';
import { canvasTex, blobShadow, starTexture, SHAPE } from '../gfx/textures.js';
import { ELEMENTS, crystalGeometry, iceMaterial } from '../gfx/vfx.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

// Fresnel rim + gelatinous wobble injected into a standard material.
function gel(color, rim, wobble = 0.03, extra = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.25, ...extra });
  const u = { uTime: { value: 0 }, uRim: { value: new THREE.Color(rim) }, uWob: { value: wobble } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uTime, uWob;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += normalize(objectNormal) * (sin(position.y*9.0 + uTime*5.0) + sin(position.x*8.0 - uTime*4.0)*0.7 + sin(position.z*7.0 + uTime*3.0)*0.7) * uWob;`);
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
      totalEmissiveRadiance += uRim * rimF * rimF * 1.5;`);
  };
  mat.customProgramCacheKey = () => 'gel';
  mat.userData.uniforms = u;
  return mat;
}

function rock(radius, detail, seed, amount, smoothFront = false) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  const r = seeded(seed);
  const dirs = Array.from({ length: 14 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    let k = 1;
    dirs.forEach((d, j) => { k += Math.max(0, n.dot(d) - 0.72) * (j % 2 ? 1 : -1) * amount; });
    if (smoothFront && n.z > 0.45) k = lerp(k, 1, clamp((n.z - 0.45) * 3, 0, 1));
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function enemyFace(style) {
  return new Face({ size: 256, eyeY: 220, eyeDx: 92, eyeRx: 52, eyeRy: 58, mouthY: 358, nose: null, cheek: null, ...style });
}

function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 8, 8, 8);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c).normalize().multiplyScalar(r).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function snowHead(e, y) {
  const head = new THREE.Group();
  head.position.y = y;
  head.add(mesh(new THREE.SphereGeometry(0.3, 32, 24), std(0xf2f9ff, { roughness: 0.75, emissive: 0x1a3054 })));
  e.face = enemyFace({ irisA: '#0a0a14', irisB: '#26304a', lid: '#f2f9ff', brow: '#44557a', cheek: '#ff9ab8', eyeY: 214, eyeRx: 40, eyeRy: 46, mouthY: 372 });
  head.add(facePatch(e.face, 0.306, null, 1.9, 1.5));
  const nose = mesh(new THREE.ConeGeometry(0.05, 0.24, 14).rotateX(Math.PI / 2), std(0xff8a1a, { roughness: 0.6, emissive: 0x3a1400 }), 0, -0.04, 0.38);
  const pail = std(0x4a6ad8, { roughness: 0.3, metalness: 0.5 });
  const hat = new THREE.Group();
  hat.position.set(0.04, 0.27, -0.02);
  hat.rotation.z = -0.22;
  hat.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.24, 24), pail, 0, 0.08, 0), mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 28).rotateX(Math.PI / 2), pail, 0, -0.04, 0));
  head.add(nose, hat);
  e.body.add(head);
  return head;
}

const PALETTE = {
  wisp: [0x4b2386, 0x23427e, 0x7c2414, 0x32206a, 0x1c4a6a],
  wispRim: [0xb45cff, 0x5cc8ff, 0xff7a3a, 0x8f7dff, 0x6affd8],
  cap: [0xd92c38, 0x2f7fd6, 0xdd6416, 0x8844d6, 0x1c9aa8],
  bat: [0x8c2c5c, 0x40608f, 0x70281c, 0x33336e, 0x205a70],
  stone: [0x6f7d5c, 0x8298b8, 0x54413c, 0x8b86ab, 0x7894a8],
  core: [0x7dffb4, 0x86e8ff, 0xff8424, 0xc484ff, 0x7affd8],
};

// Fur layers for creatures: fewer than the fox wears, there can be six of them at once.
const shells = (n = 10) => Math.min(n, furQuality.layers, furQuality.creatures);

// Little feet turn a floating ball into somebody. Now and then one taps impatiently.
function paws(e, color, spread, z) {
  const mat = std(new THREE.Color(color).multiplyScalar(0.75), { roughness: 0.75 });
  const geo = new THREE.SphereGeometry(0.15, 18, 14);
  for (const s of [-1, 1]) {
    const foot = mesh(geo, mat, s * spread, 0.09, z);
    foot.scale.set(1, 0.62, 1.35);
    e.body.add(foot);
    e.anim.push((t) => { foot.position.y = 0.09 + (s > 0 && Math.sin(t * 0.8) > 0.55 ? Math.max(0, Math.sin(t * 11)) * 0.09 : 0); });
  }
}

function plush(geo, color, { length = 0.035, density = 40, rim = 0xffffff, rimPower = 0.45, face = false } = {}) {
  const c = new THREE.Color(color);
  paint(geo, (out) => out.copy(c), face ? (v) => (v.z > 0.08 ? 0.05 : 1) : undefined);
  return furMesh(geo, { length, density, rim, rimPower, layers: shells(8) });
}

function goldCrown() {
  const gold = std(0xffc83a, { metalness: 0.9, roughness: 0.25, emissive: 0x533000 });
  const crown = new THREE.Group();
  crown.add(mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.14, 24, 1, true), std(0xffc83a, { metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide, emissive: 0x533000 })));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    crown.add(mesh(new THREE.ConeGeometry(0.065, 0.19, 8), gold, Math.cos(a) * 0.24, 0.15, Math.sin(a) * 0.24));
    crown.add(mesh(new THREE.OctahedronGeometry(0.035), std(0xff3a6a, { emissive: 0xff1a4a, emissiveIntensity: 1.5 }), Math.cos(a) * 0.265, 0.01, Math.sin(a) * 0.265));
  }
  return crown;
}

const BUILD = {
  wisp(e, biome) {
    const base = new THREE.Color(PALETTE.wisp[biome]).lerp(new THREE.Color(PALETTE.wispRim[biome]), 0.22);
    const light = new THREE.Color(PALETTE.wispRim[biome]).lerp(new THREE.Color(0xffffff), 0.35);
    const geo = new THREE.SphereGeometry(0.52, 36, 28);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const flare = y < 0 ? 1 + (-y) * 0.45 : 1 - Math.max(0, y - 0.3) * 0.25;
      p.setXYZ(i, p.getX(i) * flare, (y < -0.3 ? -0.3 + (y + 0.3) * 0.35 : y) * 1.02, p.getZ(i) * flare);
    }
    geo.computeVertexNormals();
    paint(geo, (out, v) => out.copy(base).lerp(light, v.z > 0.2 && v.y < -0.08 ? 0.6 : Math.max(0, v.y - 0.28) * 0.9),
      (v) => (v.z > 0.22 && v.y < 0.32 && v.y > -0.28 ? 0.1 : v.y > 0.4 ? 1.7 : 1));   // bald face, a shaggy tuft on top
    const body = new THREE.Group();
    body.position.y = 0.42;
    body.add(furMesh(geo, { length: 0.11, density: 28, rim: PALETTE.wispRim[biome], rimPower: 0.9, layers: shells() }));
    e.face = enemyFace({ glow: '#ffe14a', line: '#ffd23a', teeth: true, lid: '#2a1050', brow: '#14062a' });
    body.add(facePatch(e.face, 0.575, null, 2, 1.7));
    const horn = new THREE.ConeGeometry(0.1, 0.38, 10).translate(0, 0.19, 0);
    const handGeo = new THREE.SphereGeometry(0.13, 18, 14);
    paint(handGeo, (out) => out.copy(base));
    for (const s of [-1, 1]) {
      const h = mesh(horn, std(0xffe9c0, { roughness: 0.5 }), s * 0.3, 0.42, 0);
      h.rotation.z = -s * 0.6;
      body.add(h);
      const arm = new THREE.Group();
      arm.position.set(s * 0.66, -0.04, 0.12);
      arm.add(furMesh(handGeo, { length: 0.06, rim: PALETTE.wispRim[biome], rimPower: 0.8, layers: 6 }));
      body.add(arm);
      e.anim.push((t) => { arm.position.y = -0.04 + Math.sin(t * 4 + s) * 0.11; });
    }
    e.body.add(body);
    e.anim.push((t) => { body.position.y = 0.42 + Math.abs(Math.sin(t * 2.6)) * 0.1; });
    paws(e, base, 0.27, 0.34);
    e.radius = 0.55; e.top = 1.25;
  },

  shroom(e, biome) {
    const stemGeo = new THREE.SphereGeometry(0.46, 32, 24);
    stemGeo.scale(1, 1.02, 0.95);
    const stem = mesh(stemGeo, std(0xf6e6c8, { roughness: 0.7 }), 0, 0.42, 0);
    e.face = enemyFace({ irisA: '#1a0a04', irisB: '#7a3a14', lid: '#e8d3ac', brow: '#8a5a30', eyeY: 236, mouthY: 372 });
    stem.add(facePatch(e.face, 0.475, (v) => { v.y *= 1.02; v.z *= 0.95; }, 2, 1.7));
    const cap = new THREE.Group();
    cap.position.y = 0.73;
    const domeGeo = new THREE.SphereGeometry(0.72, 44, 25, 0, TAU, 0, Math.PI * 0.52);
    domeGeo.scale(1, 0.72, 1);
    domeGeo.computeVertexNormals();
    const r = seeded(5 + biome), red = new THREE.Color(PALETTE.cap[biome]), white = new THREE.Color(0xfff6e4);
    const spots = Array.from({ length: 13 }, (_, i) => { const a = i * 2.4 + r(), h = 0.12 + (i % 4) * 0.11 + r() * 0.06; return [Math.cos(a) * Math.sqrt(0.5 - h * h * 0.9), h, Math.sin(a) * Math.sqrt(0.5 - h * h * 0.9), 0.09 + r() * 0.06]; });
    const spot = (v) => spots.some(([x, y, z, w]) => Math.hypot(v.x - x, v.y - y, v.z - z) < w);
    paint(domeGeo, (out, v) => out.copy(spot(v) ? white : red), (v) => (spot(v) ? 1.8 : 1));
    const dome = furMesh(domeGeo, { length: 0.035, density: 40, rim: 0xffe0d0, rimPower: 0.45, layers: shells(8) });
    const gills = mesh(new THREE.CircleGeometry(0.71, 40).rotateX(Math.PI / 2), std(0xf1d9b2, { side: THREE.DoubleSide }), 0, -0.03, 0);
    const lip = mesh(new THREE.TorusGeometry(0.7, 0.045, 10, 48).rotateX(Math.PI / 2), std(0xfff3dc));
    cap.add(dome, gills, lip);
    cap.rotation.x = -0.16;
    e.body.add(stem, cap);
    for (const s of [-1, 1]) {
      const foot = mesh(new THREE.SphereGeometry(0.17, 20, 14), std(0xe2c397), s * 0.26, 0.09, 0.12);
      foot.scale.set(1, 0.65, 1.25);
      e.body.add(foot);
      e.anim.push((t) => { foot.position.y = 0.09 + Math.max(0, Math.sin(t * 3 + s * 1.57)) * 0.08; });
    }
    e.anim.push((t) => { cap.rotation.z = Math.sin(t * 2.2) * 0.07; });
    e.radius = 0.66; e.top = 1.55;
  },

  bat(e, biome) {
    const geo = new THREE.SphereGeometry(0.36, 32, 24);
    paint(geo, (out, v) => out.setHex(PALETTE.bat[biome]).lerp(new THREE.Color(0xd9c2ff), v.z > 0.2 && v.y < -0.05 ? 0.45 : 0),
      (v) => (v.z > 0.18 ? 0.15 : 1));
    const body = new THREE.Group();
    body.position.y = 0.85;
    body.add(furMesh(geo, { length: 0.09, rim: PALETTE.wispRim[biome], rimPower: 0.9 }));
    e.face = enemyFace({ irisA: '#3a0010', irisB: '#ff3a5c', lid: '#3a2050', brow: '#14061f', teeth: true, line: '#14061f', eyeY: 210 });
    body.add(facePatch(e.face, 0.385, null, 2, 1.8));
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.04);
    shape.quadraticCurveTo(0.45, 0.52, 0.95, 0.3);
    shape.quadraticCurveTo(0.74, 0.12, 0.76, -0.14);
    shape.quadraticCurveTo(0.56, -0.02, 0.47, -0.24);
    shape.quadraticCurveTo(0.3, -0.08, 0, -0.12);
    const wingGeo = new THREE.ShapeGeometry(shape, 8);
    const wingMat = std(PALETTE.bat[biome], { side: THREE.DoubleSide, roughness: 0.4, emissive: PALETTE.wisp[biome], emissiveIntensity: 0.35 });
    const wings = [-1, 1].map((s) => {
      const w = new THREE.Group();
      const m = mesh(wingGeo, wingMat);
      m.scale.x = s;
      w.add(m);
      w.position.set(s * 0.3, 0.06, -0.06);
      body.add(w);
      const ear = mesh(new THREE.ConeGeometry(0.11, 0.36, 10).translate(0, 0.18, 0), wingMat, s * 0.19, 0.28, 0);
      ear.rotation.z = -s * 0.42;
      body.add(ear);
      return w;
    });
    e.body.add(body);
    e.anim.push((t) => {
      wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (Math.sin(t * 13) * 0.75 - 0.1); });
      body.position.y = 0.88 + Math.sin(t * 3.3) * 0.14 + Math.sin(t * 13) * 0.025;
    });
    e.radius = 0.52; e.top = 1.55; e.flying = true;
  },

  golem(e, biome) {
    const stone = std(PALETTE.stone[biome], { roughness: 0.85, flatShading: true });
    const core = std(0x111111, { emissive: PALETTE.core[biome], emissiveIntensity: 2.6 });
    const body = mesh(rock(0.62, 2, 3 + biome, 0.55, true), stone, 0, 0.66, 0);
    e.face = enemyFace({ glow: `#${PALETTE.core[biome].toString(16).padStart(6, '0')}`, line: '#1a1210', brow: '#1a1210', lid: '#3a3230', eyeRy: 44, eyeRx: 44 });
    body.add(facePatch(e.face, 0.645, null, 1.9, 1.6));
    const shard = new THREE.OctahedronGeometry(0.16, 0);
    [[0, 0.68, -0.05, 1.7, 0], [-0.24, 0.55, -0.12, 1.2, 0.5], [0.26, 0.56, -0.1, 1.3, -0.55]].forEach(([x, y, z, s, rz]) => {
      const c = mesh(shard, core, x, y, z);
      c.scale.set(0.75 * s, 1.5 * s, 0.75 * s);
      c.rotation.z = rz;
      body.add(c);
    });
    const green = new THREE.Color([0x6cbf3a, 0xe8f6ff, 0xd88a2a, 0x8a6ad8, 0x3ac8a8][biome]);
    const mossGeo = new THREE.SphereGeometry(0.66, 36, 16, 0, TAU, 0, Math.PI * 0.3);
    paint(mossGeo, (out, v) => out.copy(green).offsetHSL(0, 0, (Math.sin(v.x * 17) * Math.cos(v.z * 13)) * 0.06));
    const moss = furMesh(mossGeo, { length: 0.13, density: 26, rim: 0xfff0b0, rimPower: 0.4, layers: shells(8) });
    body.add(moss);
    const bloom = mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xff7ab8, { emissive: 0x501030 }), 0.3, 0.68, 0.18);
    for (let i = 0; i < 5; i++) bloom.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), std(0xfff6fa), Math.cos(i * 1.256) * 0.09, 0, Math.sin(i * 1.256) * 0.09));
    body.add(bloom);
    paws(e, new THREE.Color(PALETTE.stone[biome]), 0.34, 0.36);
    const fists = [-1, 1].map((s) => {
      const f = mesh(rock(0.27, 1, 20 + s + biome, 0.8), stone, s * 0.86, 0.46, 0.22);
      e.body.add(f);
      return f;
    });
    const ring = mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 40).rotateX(Math.PI / 2), core, 0, 0.16, 0);
    e.body.add(body, ring);
    e.anim.push((t) => {
      body.position.y = 0.68 + Math.sin(t * 1.8) * 0.07;
      fists.forEach((f, i) => { f.position.y = 0.48 + Math.sin(t * 1.8 + 1.2 + i * 1.5) * 0.12; });
      ring.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      core.emissiveIntensity = 2.2 + Math.sin(t * 4) * 0.8;
    });
    e.radius = 0.8; e.top = 1.75;
  },

  cap(e) {
    BUILD.shroom(e, 0);
    e.body.scale.setScalar(2.05);
    const gold = std(0xffc83a, { metalness: 0.9, roughness: 0.25, emissive: 0x533000 });
    const crown = new THREE.Group();
    crown.add(mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.13, 24, 1, true), std(0xffc83a, { metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide, emissive: 0x533000 })));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      crown.add(mesh(new THREE.ConeGeometry(0.06, 0.17, 8), gold, Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22));
      crown.add(mesh(new THREE.OctahedronGeometry(0.03), std(0xff3a6a, { emissive: 0xff1a4a, emissiveIntensity: 1.5 }), Math.cos(a) * 0.245, 0.01, Math.sin(a) * 0.245));
    }
    crown.position.set(0.12, 1.3, -0.03);
    crown.rotation.z = -0.2;
    e.body.add(crown);
    const tash = std(0xffffff, { roughness: 0.9 });
    for (const s of [-1, 1]) {
      const m = mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 20, Math.PI), tash, s * 0.14, 0.34, 0.47);
      m.rotation.z = s * -0.25 + Math.PI;
      e.body.add(m);
    }
    e.radius = 1.3; e.top = 3.2;
  },

  // The frog who ate every sweet on the island, and grew to match.
  frogking(e, biome, scene, vfx) {
    BUILD.frog(e, biome, scene, vfx);
    e.body.scale.setScalar(2.3);
    const crown = goldCrown();
    crown.position.set(0, 1.28, -0.12);
    e.body.add(crown);
    e.radius = 1.45; e.top = 3.2;
  },

  // The great sleeper who tucked the northern lights under her pillow.
  dreamer(e, biome, scene, vfx) {
    BUILD.sleeper(e, biome, scene, vfx);
    e.body.scale.setScalar(2.2);
    const moons = [0, 1, 2, 3, 4].map((i) => {
      const m = mesh(new THREE.OctahedronGeometry(0.09), std(0xfff0a0, { emissive: 0xffc020, emissiveIntensity: 2.2 }));
      e.body.add(m);
      return m;
    });
    e.anim.push((t) => moons.forEach((m, i) => { const a = t * 0.9 + (i / 5) * TAU; m.position.set(Math.cos(a) * 0.95, 1.05 + Math.sin(t * 2 + i) * 0.14, Math.sin(a) * 0.95); m.rotation.y = t * 3; }));
    e.radius = 1.5; e.top = 3.3;
  },

  // The workshop's nutcracker, wound too tight: he chews instead of counting the hours.
  nutcracker(e) {
    const red = 0xd8283a, wood = 0xf0b888;
    const gold = std(0xffc83a, { metalness: 0.85, roughness: 0.25, emissive: 0x533000 });
    const black = std(0x1c1626, { roughness: 0.35 });
    for (const s of [-1, 1]) {
      const boot = mesh(new THREE.SphereGeometry(0.2, 24, 16), black, s * 0.22, 0.13, 0.08);
      boot.scale.set(1, 0.75, 1.3);
      const leg = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 14), std(0x2a3a8a), s * 0.22, 0.32, 0);
      e.body.add(boot, leg);
    }
    const coat = plush(new THREE.SphereGeometry(0.4, 32, 24), red, { length: 0.02, density: 60, rim: 0xff8a7a });
    coat.position.y = 0.72; coat.scale.set(1.05, 1.1, 0.85);
    e.body.add(coat, mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 32).rotateX(Math.PI / 2), black, 0, 0.52, 0));
    for (let i = 0; i < 3; i++) e.body.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), gold, 0, 0.62 + i * 0.13, 0.36));
    const arms = [-1, 1].map((s) => {
      const arm = new THREE.Group();
      arm.position.set(s * 0.46, 0.95, 0);
      const sleeve = mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), std(red), s * 0.04, -0.22, 0);
      arm.add(sleeve, mesh(new THREE.SphereGeometry(0.11, 16, 12), std(wood), s * 0.05, -0.47, 0.02), mesh(new THREE.SphereGeometry(0.15, 20, 12, 0, TAU, 0, Math.PI / 2), gold));
      e.body.add(arm);
      return arm;
    });
    const head = new THREE.Group();
    head.position.y = 1.42;
    head.add(mesh(new THREE.SphereGeometry(0.4, 40, 30), std(wood, { roughness: 0.55, emissive: 0x2a1406 })));
    e.face = enemyFace({ size: 512, irisA: '#0a1430', irisB: '#2a6ad8', lid: '#f0b888', brow: '#f4f4ff', cheek: '#ff6a6a', eyeY: 180, eyeDx: 112, eyeRx: 56, eyeRy: 62, mouthY: 372, teeth: true });
    head.add(facePatch(e.face, 0.408, null, 2, 1.7));
    const nose = mesh(new THREE.SphereGeometry(0.085, 16, 12), std(0xe86a5a, { roughness: 0.4 }), 0, -0.04, 0.41);
    head.add(nose);
    for (const s of [-1, 1]) {
      const half = plush(new THREE.SphereGeometry(0.13, 20, 14), 0xf4f4ff, { length: 0.05, density: 46, rim: 0xffffff });
      half.position.set(s * 0.17, -0.13, 0.37);
      half.scale.set(1.35, 0.55, 0.6);
      half.rotation.z = s * -0.35;
      head.add(half);
    }
    const jaw = new THREE.Group();
    jaw.add(mesh(new THREE.BoxGeometry(0.34, 0.14, 0.2), std(wood, { roughness: 0.55 }), 0, -0.33, 0.29));
    for (let i = -2; i <= 2; i++) jaw.add(mesh(new THREE.BoxGeometry(0.055, 0.07, 0.04), std(0xffffff, { emissive: 0x303030 }), i * 0.064, -0.245, 0.385));
    head.add(jaw);
    const hat = new THREE.Group();
    hat.position.y = 0.3;
    hat.add(mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.5, 28), black, 0, 0.25, 0),
      mesh(new THREE.TorusGeometry(0.315, 0.035, 8, 32).rotateX(Math.PI / 2), gold, 0, 0.08, 0),
      mesh(new THREE.OctahedronGeometry(0.09), std(0x3ad8ff, { emissive: 0x1a90c0, emissiveIntensity: 1.6 }), 0, 0.28, 0.32));
    const plume = plush(new THREE.SphereGeometry(0.11, 20, 14), 0xff5a6a, { length: 0.09, density: 30, rim: 0xffc0c8 });
    plume.position.y = 0.62; plume.scale.set(1, 1.7, 1);
    hat.add(plume);
    head.add(hat);
    e.body.add(head);
    const key = new THREE.Group();
    key.position.set(0, 0.8, -0.46);
    for (const s of [-1, 1]) key.add(mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24), gold, s * 0.14, 0, 0));
    e.body.add(key);
    e.body.scale.setScalar(2.15);
    e.anim.push((t) => {
      // Chomping in bursts, arms marching, the key winding him up.
      jaw.position.y = -Math.max(0, Math.sin(t * 9)) * 0.1 * (Math.sin(t * 1.3) > 0 ? 1 : 0);
      arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 3 + i * Math.PI) * 0.45; });
      key.rotation.z = t * 2.2;
      head.rotation.z = Math.sin(t * 1.7) * 0.07;
    });
    e.radius = 1.45; e.top = 4.9;
  },

  // A snowman who refuses to stay broken: its head hops off and tries to rebuild.
  snowman(e) {
    const snow = (r) => plush(new THREE.SphereGeometry(r, 32, 24), 0xdcecff, { length: 0.04, density: 44, rim: 0x9ac8ff, rimPower: 0.6 });
    const base = snow(0.45), mid = snow(0.32);
    base.position.y = 0.4;
    mid.position.y = 0.93;
    e.body.add(base, mid);
    const head = snowHead(e, 1.42);
    for (const y of [0.83, 1.0]) e.body.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), std(0x1a1a28, { roughness: 0.3 }), 0, y, 0.325));
    const scarf = std(0xe83a4a, { roughness: 0.9 });
    const ring = mesh(new THREE.TorusGeometry(0.25, 0.07, 10, 32).rotateX(Math.PI / 2), scarf, 0, 1.17, 0);
    const flap = mesh(new THREE.BoxGeometry(0.13, 0.34, 0.05), scarf, 0.18, 0.99, 0.29);
    e.body.add(ring, flap);
    const arms = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(s * 0.3, 0.98, 0);
      const stick = std(0x5a3620, { roughness: 0.9 });
      a.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.46, 7).translate(0, 0.23, 0), stick));
      const twig = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.17, 6).translate(0, 0.08, 0), stick, 0, 0.29, 0);
      twig.rotation.z = -s * 0.9;
      a.add(twig);
      e.body.add(a);
      return a;
    });
    e.anim.push((t) => {
      arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = -s * (1.15 + Math.sin(t * 3 + i * 2) * 0.35); });
      head.position.x = Math.sin(t * 1.8) * 0.05;
      head.rotation.z = Math.sin(t * 1.8) * 0.1;
      flap.rotation.z = Math.sin(t * 4) * 0.16;
    });
    e.radius = 0.6; e.top = 1.85;
  },

  snowhead(e) {
    const head = snowHead(e, 0.32);
    e.anim.push((t) => { head.position.y = 0.32 + Math.abs(Math.sin(t * 6)) * 0.22; head.rotation.z = Math.sin(t * 6) * 0.2; });
    e.radius = 0.4; e.top = 0.95;
  },

  // A present that bites: shut, it barely takes damage; open, it grins and sparkles.
  gift(e, biome, scene, vfx) {
    const wrap = canvasTex(256, 256, (g) => {
      g.fillStyle = '#2fb0a0'; g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        g.fillStyle = (x + y) % 2 ? '#fff2c8' : '#ff7a9a';
        g.beginPath(); g.arc(x * 58 + (y % 2) * 29 + 6, y * 56 + 14, 11, 0, TAU); g.fill();
      }
    });
    const paper = () => std(0xffffff, { map: wrap, roughness: 0.75, emissive: 0x05302a });
    const ribbon = std(0xffd04a, { roughness: 0.25, metalness: 0.7, emissive: 0x4a2a00 });
    const box = mesh(roundedBox(0.92, 0.72, 0.8, 0.09), paper(), 0, 0.4, 0);
    e.body.add(box);
    for (const s of [-1, 1]) e.body.add(mesh(new THREE.BoxGeometry(0.1, 0.74, 0.83), ribbon, s * 0.36, 0.4, 0));
    const lid = new THREE.Group();
    lid.position.set(0, 0.76, -0.4);
    const top = mesh(roundedBox(1.02, 0.2, 0.9, 0.06), paper(), 0, 0.09, 0.4);
    lid.add(top, mesh(new THREE.BoxGeometry(0.13, 0.22, 0.92), ribbon, 0, 0.09, 0.4));
    for (const s of [-1, 1]) {
      const loop = mesh(new THREE.TorusGeometry(0.15, 0.055, 10, 24), ribbon, s * 0.14, 0.3, 0.4);
      loop.rotation.set(0, 0, s * 0.6);
      loop.scale.set(1, 0.7, 1);
      lid.add(loop);
    }
    const ivory = std(0xfff8e8, { roughness: 0.4, emissive: 0x302818 });
    const fang = new THREE.ConeGeometry(0.065, 0.17, 10);
    for (let i = 0; i < 6; i++) {
      const x = -0.35 + i * 0.14;
      e.body.add(mesh(fang, ivory, x, 0.82, 0.34));
      const up = mesh(fang, ivory, x + 0.07, -0.05, 0.75);
      up.rotation.x = Math.PI;
      lid.add(up);
    }
    const tongue = new THREE.Group();
    tongue.position.set(0.14, 0.79, 0.3);
    const pink = std(0xff6f8a, { roughness: 0.45, emissive: 0x501020 });
    const flat = mesh(new THREE.SphereGeometry(0.14, 18, 14), pink, 0, 0, 0.1);
    flat.scale.set(1, 0.35, 1.3);
    const tip = mesh(new THREE.SphereGeometry(0.13, 18, 14), pink, 0, -0.14, 0.27);
    tip.scale.set(0.95, 1.35, 0.38);
    tongue.add(flat, tip);
    e.body.add(tongue);
    paws(e, 0x2fb0a0, 0.32, 0.4);
    e.body.add(lid);
    const glow = mesh(new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc44a).multiplyScalar(2) }), 0, 0.765, 0);
    e.body.add(glow);
    e.face = enemyFace({ irisA: '#1a0a2a', irisB: '#8a4ae0', lid: '#2fb0a0', brow: '#0a4a40', cheek: '#ff8ab0', eyeY: 196, eyeDx: 96, mouthY: 350 });
    const plate = mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshStandardMaterial({ map: e.face.texture, transparent: true, roughness: 0.4, emissive: 0xffffff, emissiveMap: e.face.texture, emissiveIntensity: 0.22, depthWrite: false }), 0, 0.41, 0.405);
    plate.renderOrder = 4;
    plate.castShadow = false;
    e.body.add(plate);
    const lidSpring = new Spring(1, 150, 8);
    e.onPhase = (on) => { lidSpring.target = on ? 0 : 1; lidSpring.kick(on ? -6 : 9); };
    e.anim.push((t, dt) => {
      const k = lidSpring.update(dt);
      lid.rotation.x = -k * (0.75 + Math.sin(t * 5) * 0.08);
      glow.visible = tongue.visible = k > 0.15;
      tongue.rotation.set(Math.sin(t * 7) * 0.16, 0, Math.sin(t * 4.3) * 0.22);
      e.body.rotation.z = Math.sin(t * 2.4) * 0.05;
      if (k > 0.6 && Math.random() < dt * 5) vfx.add.emit({ x: e.pos.x + rand(-0.35, 0.35), y: 1.05, z: e.pos.z + rand(-0.2, 0.2), vy: rand(0.6, 1.5), life: 0.7, s0: rand(0.14, 0.26), s1: 0.02, color: 0xffd45a, boost: 2.4, shape: SHAPE.star, spin: rand(-4, 4) });
    });
    e.radius = 0.68; e.top = 1.45;
  },

  // A lantern jellyfish. When it pops, its spark jumps to everyone nearby.
  jelly(e) {
    const mat = gel(0x3a7ac0, 0x8ff0ff, 0.022, { transparent: true, opacity: 0.86, emissive: 0x0a2a50 });
    const body = new THREE.Group();
    body.position.y = 1.05;
    const dome = mesh(new THREE.SphereGeometry(0.52, 28, 18, 0, TAU, 0, Math.PI * 0.64), mat);
    body.add(dome);
    const freckle = std(0xfff4ff, { emissive: 0x8070a0 });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, up = 0.35 + (i % 4) * 0.19;
      const dot = mesh(new THREE.SphereGeometry(0.035 + (i % 3) * 0.015, 10, 8), freckle, Math.cos(a) * Math.cos(up) * 0.52, Math.sin(up) * 0.52, Math.sin(a) * Math.cos(up) * 0.52);
      if (dot.position.z < 0.3 || dot.position.y > 0.38) dome.add(dot);
    }
    const skirtGeo = new THREE.TorusGeometry(0.47, 0.085, 10, 72).rotateX(Math.PI / 2);
    const sp = skirtGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) sp.setY(i, sp.getY(i) + Math.sin(Math.atan2(sp.getZ(i), sp.getX(i)) * 9) * 0.055);
    skirtGeo.computeVertexNormals();
    const skirt = mesh(skirtGeo, std(0xff8ad0, { emissive: 0x70205a, roughness: 0.6 }), 0, -0.22, 0);
    const stalk = new THREE.Group();
    stalk.position.y = 0.5;
    stalk.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.24, 0), new THREE.Vector3(0.2, 0.33, 0.05), new THREE.Vector3(0.32, 0.22, 0.1)]), 20, 0.022, 8), freckle),
      mesh(new THREE.SphereGeometry(0.09, 14, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe08a).multiplyScalar(2) }), 0.33, 0.17, 0.1));
    body.add(skirt, stalk);
    e.anim.push((t) => { skirt.rotation.y = Math.sin(t * 1.6) * 0.5; skirt.scale.setScalar(1 + Math.sin(t * 3.2 - 0.7) * 0.11); stalk.rotation.z = Math.sin(t * 3.2 - 1.4) * 0.28; });
    body.add(mesh(new THREE.SphereGeometry(0.15, 18, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe08a).multiplyScalar(1.8) }), 0, -0.2, -0.05));
    const arm = gel(0x9a6ad0, 0xffa0ff, 0.014, { emissive: 0x3a1050 });
    const arms = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * 0.32, -0.18, Math.sin(a) * 0.32);
      const pts = Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.sin(k * 1.3 + i) * 0.07, -k * 0.13, 0));
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.035, 8), arm));
      g.add(mesh(new THREE.SphereGeometry(0.048, 10, 8), arm, pts[5].x, pts[5].y, 0));
      body.add(g);
      arms.push({ g, a });
    }
    e.face = enemyFace({ irisA: '#04102a', irisB: '#2a9ad8', lid: '#3a7ac0', brow: null, cheek: '#ff9ad0', eyeY: 236 });
    body.add(facePatch(e.face, 0.525, null, 1.8, 1.4, -0.12));
    e.body.add(body);
    e.anim.push((t) => {
      const beat = Math.sin(t * 3.2);
      mat.userData.uniforms.uTime.value = t;
      arm.userData.uniforms.uTime.value = t;
      body.position.y = 1.12 + beat * 0.13;
      dome.scale.set(1 - beat * 0.07, 1 + beat * 0.09, 1 - beat * 0.07);
      arms.forEach(({ g, a }, i) => { const k = 0.25 + Math.sin(t * 3.2 - 1 + i * 0.3) * 0.22; g.rotation.set(-Math.sin(a) * k, 0, Math.cos(a) * k); });
    });
    e.radius = 0.56; e.top = 1.75; e.flying = true;
  },

  // A jar with a stolen memory inside. Break it and the memory comes home.
  jar(e, biome, scene, vfx) {
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xd0f4ff, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.28, depthWrite: false, emissive: 0x0a2030 });
    const profile = [[0.001, 0], [0.3, 0.02], [0.38, 0.14], [0.39, 0.55], [0.3, 0.7], [0.21, 0.76], [0.23, 0.86]].map(([x, y]) => new THREE.Vector2(x, y));
    const jar = new THREE.Group();
    const shell = mesh(new THREE.LatheGeometry(profile, 32), glass);
    shell.renderOrder = 6;
    jar.add(shell);
    jar.add(mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.13, 20), std(0xb8804a, { roughness: 0.85 }), 0, 0.9, 0));
    jar.add(mesh(new THREE.TorusGeometry(0.235, 0.028, 8, 32).rotateX(Math.PI / 2), std(0xff6a8a, { roughness: 0.6 }), 0, 0.8, 0));
    const light = mesh(new THREE.SphereGeometry(0.15, 20, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc870).multiplyScalar(2.2) }), 0, 0.4, 0);
    jar.add(light);
    e.body.add(jar);
    e.anim.push((t, dt) => {
      jar.position.y = 0.2 + Math.sin(t * 2.2) * 0.1;
      jar.rotation.z = Math.sin(t * 1.6) * 0.09;
      light.position.set(Math.sin(t * 2.7) * 0.11, 0.4 + Math.sin(t * 4.1) * 0.09, Math.cos(t * 2.2) * 0.08);
      light.scale.setScalar(1 + Math.sin(t * 8) * 0.1);
      if (Math.random() < dt * 9) vfx.add.emit({ x: e.pos.x + rand(-0.25, 0.25), y: rand(0.4, 1.0), z: e.pos.z + rand(-0.2, 0.2), vy: rand(0.2, 0.8), life: 0.9, s0: rand(0.1, 0.2), s1: 0.01, color: Math.random() < 0.3 ? 0xff9ac0 : 0xffe0a0, boost: 2.4, shape: Math.random() < 0.3 ? SHAPE.heart : SHAPE.glint });
    });
    e.radius = 0.5; e.top = 1.45; e.flying = true;
  },

  // Forgetling: a small, lonely keeper of other people's memories.
  nib(e, biome, scene, vfx) {
    const body = new THREE.Group();
    body.position.y = 1.0;
    const deep = new THREE.Color(0x4f86b8), pale = new THREE.Color(0xe6fbff);
    const geo = new THREE.SphereGeometry(0.92, 36, 28);
    geo.scale(1, 1.04, 0.94);
    const patch = (v) => v.z > 0.45 && Math.abs(v.x) < 0.6 && v.y > -0.45 && v.y < 0.55;
    paint(geo, (out, v) => out.copy(deep).lerp(pale, clamp((v.z - 0.3) * 2.2, 0, 1) * clamp((0.35 - v.y) * 3, 0, 1)), (v) => (patch(v) ? 0.07 : 1));
    body.add(furMesh(geo, { length: 0.13, density: 28, rim: 0xbffff0, rimPower: 1.1 }));
    e.face = enemyFace({ size: 512, irisA: '#061428', irisB: '#27b0b8', lid: '#4f86b8', brow: '#cfeeff', cheek: '#ff8ab8', eyeY: 210, eyeDx: 96, eyeRx: 66, eyeRy: 76, mouthY: 368, teeth: false });
    body.add(facePatch(e.face, 0.945, (v) => { v.y *= 1.04; v.z *= 0.945; }, 1.6, 1.35, -0.06));
    const fin = gel(0x5aa8c0, 0xa0fff0, 0.016, { side: THREE.DoubleSide, emissive: 0x0a2a34 });
    const fins = [-1, 1].map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.82, 0.38, -0.05);
      const leaf = mesh(new THREE.SphereGeometry(0.36, 24, 18), fin, s * 0.24, 0.08, 0);
      leaf.scale.set(1, 0.62, 0.16);
      leaf.rotation.z = s * 0.45;
      g.add(leaf);
      body.add(g);
      return g;
    });
    const wool = std(0xff6a8a, { roughness: 0.95, emissive: 0x30040c });
    const scarf = mesh(new THREE.TorusGeometry(0.82, 0.13, 14, 48).rotateX(Math.PI / 2), wool, 0, -0.43, 0);
    body.add(scarf);
    const end = new THREE.Group();
    end.position.set(0.42, -0.5, 0.82);
    for (let i = 0; i < 4; i++) end.add(mesh(new THREE.SphereGeometry(0.11 - i * 0.008, 14, 10), i % 2 ? std(0xfff0e0, { roughness: 0.95 }) : wool, 0, -i * 0.13, 0.02 * i));
    body.add(end);
    const sprout = new THREE.Group();
    sprout.position.set(0, 0.98, 0);
    sprout.add(mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.3, 8).translate(0, 0.15, 0), fin));
    sprout.add(mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd470).multiplyScalar(2.4) }), 0, 0.36, 0));
    body.add(sprout);
    body.scale.setScalar(1.18);
    const orbit = [0xffc870, 0xff8ab0, 0x8affc8, 0x9ac0ff].map((color) => {
      const g = new THREE.Group();
      const shell = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.25, 18), new THREE.MeshPhysicalMaterial({ color: 0xd8f6ff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.3, depthWrite: false }));
      g.add(shell, mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14), std(0xb8804a), 0, 0.15, 0));
      g.add(mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) })));
      e.body.add(g);
      return g;
    });
    e.body.add(body);
    e.anim.push((t, dt) => {
      fin.userData.uniforms.uTime.value = t;
      body.position.y = 1.06 + Math.sin(t * 1.7) * 0.11;
      body.scale.y = 1.18 * (1 + Math.sin(t * 2.4) * 0.025);
      fins.forEach((g, i) => { g.rotation.z = (i ? 1 : -1) * Math.sin(t * 2.6) * 0.22; });
      sprout.rotation.z = Math.sin(t * 2.1) * 0.22;
      end.rotation.z = Math.sin(t * 2.3) * 0.12;
      orbit.forEach((g, i) => {
        const a = t * 0.8 + (i * TAU) / 4;
        g.position.set(Math.cos(a) * 1.45, 1.15 + Math.sin(t * 2 + i * 1.6) * 0.22, Math.sin(a) * 0.85);
        g.rotation.z = Math.sin(t * 2 + i) * 0.25;
      });
    });
    e.radius = 1.45; e.top = 2.9;
  },

  // A penguin in ski goggles. Ram him and he bowls through everybody on his belly.
  penguin(e, biome, scene, vfx) {
    const spin = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.5, 30, 24);
    geo.scale(1, 1.18, 0.95);
    const ink = new THREE.Color(0x26365e), white = new THREE.Color(0xf6f9ff);
    const bib = (v) => v.z > 0.18 && Math.abs(v.x) < 0.38 && v.y < 0.27;
    paint(geo, (out, v) => out.copy(bib(v) ? white : ink), (v) => (v.z > 0.25 && Math.abs(v.x) < 0.36 && v.y > -0.3 && v.y < 0.3 ? 0.08 : 1));
    const fur = furMesh(geo, { length: 0.055, density: 34, rim: 0x9fd8ff, rimPower: 0.8 });
    fur.position.y = 0.68;
    spin.add(fur);
    e.face = enemyFace({ irisA: '#06101e', irisB: '#3a7ad8', lid: '#f6f9ff', brow: '#26365e', cheek: '#ff8ab0', eyeY: 214, eyeDx: 84, mouthY: 392 });
    const patch = facePatch(e.face, 0.502, (v) => { v.y *= 1.18; v.z *= 0.95; }, 1.75, 1.45, 0.04);
    patch.position.y = 0.68;
    spin.add(patch);
    const beak = mesh(new THREE.ConeGeometry(0.085, 0.16, 16).rotateX(Math.PI / 2), std(0xffa21a, { roughness: 0.35, emissive: 0x4a2200 }), 0, 0.6, 0.53);
    beak.scale.y = 0.6;
    spin.add(beak);
    const strap = std(0xe83a4a, { roughness: 0.5 });
    const band = mesh(new THREE.TorusGeometry(0.385, 0.045, 10, 40).rotateX(Math.PI / 2), strap, 0, 1.06, 0);
    band.scale.z = 0.95;
    spin.add(band);
    for (const s of [-1, 1]) {
      spin.add(mesh(new THREE.TorusGeometry(0.1, 0.032, 10, 24), strap, s * 0.13, 1.07, 0.37));
      const lens = mesh(new THREE.CircleGeometry(0.095, 20), new THREE.MeshPhysicalMaterial({ color: 0x8ae0ff, roughness: 0.03, clearcoat: 1, metalness: 0.4, emissive: 0x0a4a70 }), s * 0.13, 1.07, 0.38);
      spin.add(lens);
    }
    const flipGeo = new THREE.SphereGeometry(0.22, 20, 16);
    flipGeo.scale(0.32, 1.15, 0.7);
    const flippers = [-1, 1].map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.47, 0.78, 0);
      g.add(mesh(flipGeo, std(0x26365e, { roughness: 0.7, emissive: 0x070d1c }), s * 0.03, -0.22, 0));
      spin.add(g);
      const foot = mesh(new THREE.SphereGeometry(0.17, 18, 12), std(0xffa21a, { roughness: 0.4, emissive: 0x3a1a00 }), s * 0.22, 0.07, 0.26);
      foot.scale.set(1, 0.42, 1.35);
      spin.add(foot);
      return g;
    });
    e.body.add(spin);
    e.anim.push((t, dt) => {
      if (e.skate) {
        e.face.react('wheee', 0.3);
        spin.rotation.y += dt * 17;
        spin.rotation.z = 0.34;
        flippers.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * 1.5; });
        if (Math.random() < dt * 40) vfx.add.emit({ x: e.pos.x + rand(-0.3, 0.3), y: 0.15, z: e.pos.z + rand(-0.3, 0.3), vy: rand(0.4, 1.4), life: 0.6, s0: rand(0.16, 0.34), s1: 0.02, color: Math.random() < 0.5 ? 0xffffff : 0x9fe8ff, boost: 2, shape: SHAPE.snow, spin: rand(-6, 6) });
        return;
      }
      spin.rotation.y = damp(spin.rotation.y % TAU, spin.rotation.y % TAU > Math.PI ? TAU : 0, 9, dt);
      spin.rotation.z = Math.sin(t * 4.2) * 0.13;
      flippers.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * (0.35 + Math.max(0, Math.sin(t * 4.2 + i * Math.PI)) * 0.5); });
    });
    e.radius = 0.56; e.top = 1.45;
  },

  // A mole in a miner's helmet: down into the mound, up somewhere else.
  mole(e, biome, scene, vfx) {
    const up = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.5, 28, 22);
    geo.scale(1, 1.08, 0.95);
    const coat = new THREE.Color(0x7a5644), muzzle = new THREE.Color(0xf2cfb4);
    paint(geo, (out, v) => out.copy(coat).lerp(muzzle, clamp((v.z - 0.22) * 5, 0, 1) * clamp((0.08 - v.y) * 6, 0, 1)), (v) => (v.z > 0.28 && v.y < 0.28 && v.y > -0.3 ? 0.1 : 1));
    const fur = furMesh(geo, { length: 0.07, density: 34, rim: 0xffd0a0, rimPower: 0.7 });
    fur.position.y = 0.55;
    up.add(fur);
    e.face = enemyFace({ irisA: '#0a0604', irisB: '#3a2414', lid: '#7a5644', brow: '#3a2418', cheek: '#ff9a9a', eyeY: 210, eyeDx: 80, eyeRx: 36, eyeRy: 40, mouthY: 384 });
    const patch = facePatch(e.face, 0.503, (v) => { v.y *= 1.08; v.z *= 0.95; }, 1.8, 1.5);
    patch.position.y = 0.55;
    up.add(patch);
    up.add(mesh(new THREE.SphereGeometry(0.11, 20, 16), std(0xff7a9a, { roughness: 0.3, emissive: 0x3a0a14 }), 0, 0.47, 0.53));
    const paint2 = std(0xffc81a, { roughness: 0.28, metalness: 0.2, emissive: 0x3a2400 });
    const helmet = new THREE.Group();
    helmet.position.set(0, 0.88, -0.02);
    helmet.rotation.z = -0.1;
    helmet.add(mesh(new THREE.SphereGeometry(0.36, 32, 16, 0, TAU, 0, Math.PI / 2), paint2), mesh(new THREE.TorusGeometry(0.37, 0.04, 8, 40).rotateX(Math.PI / 2), paint2));
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2b0).multiplyScalar(2.6) });
    helmet.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 18).rotateX(Math.PI / 2), std(0x8a8a9a, { metalness: 0.8 }), 0, 0.16, 0.33), mesh(new THREE.SphereGeometry(0.065, 14, 10), lampMat, 0, 0.16, 0.38));
    up.add(helmet);
    const pink = std(0xff9ab0, { roughness: 0.5 });
    const hands = [-1, 1].map((s) => {
      const hand = new THREE.Group();
      hand.position.set(s * 0.4, 0.24, 0.36);
      const palm = mesh(new THREE.SphereGeometry(0.14, 18, 14), pink);
      palm.scale.set(1.1, 0.7, 0.8);
      hand.add(palm);
      for (let k = -1; k <= 1; k++) {
        const claw = mesh(new THREE.ConeGeometry(0.028, 0.11, 8).rotateX(Math.PI * 0.6), std(0xfff4e0, { roughness: 0.3 }), k * 0.07, -0.04, 0.12);
        hand.add(claw);
      }
      up.add(hand);
      return hand;
    });
    const mound = new THREE.Group();
    const soil = std(0x6a4430, { roughness: 1, flatShading: true });
    const lump = new THREE.DodecahedronGeometry(0.17, 0);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU, inner = i % 3 === 0;
      const r = inner ? 0.2 : 0.5;
      const rockM = mesh(lump, soil, Math.cos(a) * r, inner ? 0.17 : 0.07, Math.sin(a) * r * 0.85);
      rockM.scale.setScalar(inner ? 1.35 : 0.9 + (i % 2) * 0.4);
      rockM.rotation.set(i, i * 2.3, i * 0.7);
      mound.add(rockM);
    }
    const peek = mesh(new THREE.SphereGeometry(0.07, 14, 10), lampMat, 0, 0.4, 0.12);
    mound.add(peek);
    e.body.add(up, mound);
    const sink = new Spring(0, 190, 15);
    e.onBurrow = (on) => { sink.target = on ? 1 : 0; sink.kick(on ? 3 : -5); };
    e.anim.push((t, dt) => {
      const k = clamp(sink.update(dt), -0.15, 1.1);
      up.position.y = -Math.max(0, k) * 1.1 + Math.max(0, -k) * 0.8;
      up.scale.setScalar(Math.max(0.01, 1 - clamp((k - 0.7) * 3.4, 0, 1)));
      up.visible = k < 0.97;
      mound.scale.setScalar(0.62 + clamp(k, 0, 1) * 0.55);
      peek.visible = k > 0.5;
      peek.position.x = Math.sin(t * 2) * 0.16;
      hands.forEach((h, i) => { h.position.y = 0.24 + Math.max(0, Math.sin(t * 5 + i * Math.PI)) * 0.13; });
      up.rotation.z = Math.sin(t * 2.2) * 0.07;
      if (e.under && Math.random() < dt * 4) vfx.add.emit({ x: e.pos.x + rand(-0.4, 0.4), y: 0.3, z: e.pos.z + rand(-0.3, 0.3), vy: rand(0.6, 1.6), gravity: 4, life: 0.6, s0: rand(0.1, 0.18), s1: 0.02, color: 0xc89a6a, boost: 1.2, shape: SHAPE.glow });
    });
    e.radius = 0.56; e.top = 1.4;
  },

  // A dormouse in a nightcap, fast asleep on a pillow. Wake her gently. Or don't.
  sleeper(e) {
    const coat = new THREE.Color(0xd99a62), cream = new THREE.Color(0xfff0d8);
    const all = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.56, 30, 24);
    geo.scale(1.06, 0.98, 0.96);
    paint(geo, (out, v) => out.copy(coat).lerp(cream, clamp((v.z - 0.2) * 4, 0, 1) * clamp((0.14 - v.y) * 5, 0, 1)), (v) => (v.z > 0.3 && v.y < 0.3 && v.y > -0.3 ? 0.1 : 1));
    const fur = furMesh(geo, { length: 0.085, density: 32, rim: 0xffd8a8, rimPower: 0.7 });
    fur.position.y = 0.58;
    all.add(fur);
    e.face = enemyFace({ irisA: '#140a04', irisB: '#7a4a1a', lid: '#d99a62', brow: '#8a5a32', cheek: '#ff8a9a', eyeY: 222, eyeDx: 88, mouthY: 372 });
    const patch = facePatch(e.face, 0.563, (v) => { v.x *= 1.06; v.y *= 0.98; v.z *= 0.96; }, 1.8, 1.5);
    patch.position.y = 0.58;
    all.add(patch);
    all.add(mesh(new THREE.SphereGeometry(0.055, 14, 10), std(0xff6a8a, { roughness: 0.3 }), 0, 0.52, 0.545));
    const ears = [-1, 1].map((s) => {
      const ear = new THREE.Group();
      ear.position.set(s * 0.45, 0.98, -0.02);
      const disc = mesh(new THREE.SphereGeometry(0.19, 22, 16), std(0xc0824e, { roughness: 0.9, emissive: 0x1a0c04 }));
      disc.scale.z = 0.45;
      const inner = mesh(new THREE.SphereGeometry(0.12, 18, 14), std(0xffa8b0, { roughness: 0.8 }), 0, 0, 0.06);
      inner.scale.z = 0.4;
      ear.add(disc, inner);
      all.add(ear);
      return ear;
    });
    const cap = softCone({ r0: 0.3, r1: 0.04, color: 0x3a5ad0, rim: 0x6a8aff, points: [[0, 0, 0], [0.02, 0.2, -0.02], [0.2, 0.34, -0.05], [0.46, 0.27, -0.04], [0.6, 0.04, 0]] });
    const hat = new THREE.Group();
    hat.position.set(0.01, 1.04, 0);
    const trim = mesh(new THREE.TorusGeometry(0.3, 0.06, 12, 40).rotateX(Math.PI / 2), std(0xf4f6ff, { roughness: 0.95, emissive: 0x20243a }));
    const pom = mesh(new THREE.SphereGeometry(0.1, 18, 14), std(0xf8faff, { roughness: 0.95, emissive: 0x24283c }));
    pom.position.copy(cap.tip);
    hat.add(cap.mesh, trim, pom);
    all.add(hat);
    const pillow = mesh(roundedBox(0.78, 0.36, 0.26, 0.13), std(0xeef4ff, { roughness: 0.85, emissive: 0x141c30 }), 0, 0.2, 0.56);
    all.add(pillow);
    for (const s of [-1, 1]) {
      const paw = mesh(new THREE.SphereGeometry(0.11, 16, 12), std(0xfff0d8, { roughness: 0.9 }), s * 0.25, 0.36, 0.66);
      paw.scale.set(1, 0.7, 0.8);
      all.add(paw);
    }
    [[0.5, 0.2, -0.2, 0.2], [0.68, 0.4, -0.1, 0.17], [0.66, 0.64, 0, 0.13]].forEach(([x, y, z, r]) => all.add(mesh(new THREE.SphereGeometry(r, 18, 14), std(0xe8b078, { roughness: 0.95, emissive: 0x1a0c04 }), x, y, z)));
    const zs = [0, 1, 2].map(() => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture(), transparent: true, depthWrite: false }));
      e.root.add(s);
      return s;
    });
    e.body.add(all);
    e.anim.push((t) => {
      const nap = e.asleep !== false;
      if (nap) e.face.react('asleep', 0.3);
      const breath = Math.sin(t * (nap ? 1.8 : 6));
      all.scale.set(1 - breath * 0.015, 1 + breath * (nap ? 0.05 : 0.025), 1);
      all.rotation.z = nap ? 0.13 + breath * 0.02 : Math.sin(t * 7) * 0.05;
      ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * (nap ? 0.3 : -0.1); });
      zs.forEach((s, i) => {
        const u = (t * 0.45 + i / 3) % 1;
        s.visible = nap;
        s.position.set(0.45 + u * 0.55 + Math.sin(u * 8) * 0.07, 1.35 + u * 0.9, 0.2);
        s.scale.setScalar(0.16 + u * 0.26);
        s.material.opacity = Math.sin(u * Math.PI);
      });
    });
    e.radius = 0.64; e.top = 1.65;
  },

  // A frog with an appetite for magic orbs. It grows with every one.
  frog(e, biome, scene, vfx) {
    // Eyes stand out on two bumps: the body and the painted face are bent the same way.
    const bumps = [-1, 1].map((s) => new THREE.Vector3(s * 0.47, 0.4, 0.79).normalize());
    const bend = (v) => {
      const len = v.length(), n = v.clone().divideScalar(len);
      let k = 0;
      for (const d of bumps) k = Math.max(k, clamp((n.dot(d) - 0.86) / 0.13, 0, 1));
      v.multiplyScalar(1 + k * k * (3 - 2 * k) * 0.24);
      v.x *= 1.16; v.y *= 0.9;
    };
    const geo = new THREE.SphereGeometry(0.6, 40, 31);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); bend(v); p.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    const green = new THREE.Color(0x56c23a), dark = new THREE.Color(0x2f8a30), belly = new THREE.Color(0xf4f0a8);
    paint(geo, (out, q) => {
      out.copy(green).lerp(belly, clamp((-q.y - 0.02) * 5, 0, 1) * clamp((q.z - 0.1) * 4, 0, 1));
      if (q.y > 0.1 && q.z < 0.3 && Math.sin(q.x * 17) * Math.sin(q.z * 15 + q.y * 9) > 0.45) out.copy(dark);
    }, (q) => (q.z > 0.12 && q.y > -0.45 ? 0.05 : q.y > 0.1 && Math.sin(q.x * 17) * Math.sin(q.z * 15 + q.y * 9) > 0.45 ? 2.2 : 1));
    const body = new THREE.Group();
    body.position.y = 0.6;
    body.add(furMesh(geo, { length: 0.05, density: 36, rim: 0xd8ff90, rimPower: 0.5, layers: shells(8) }));
    e.face = enemyFace({ size: 512, irisA: '#1a1004', irisB: '#e8a814', lid: '#56c23a', brow: '#24601c', cheek: '#ff9a6a', eyeY: 150, eyeDx: 124, eyeRx: 58, eyeRy: 60, mouthY: 368, teeth: false });
    body.add(facePatch(e.face, 0.618, bend, 2.1, 1.75));
    const sac = mesh(new THREE.SphereGeometry(0.24, 24, 18), std(0xfff4b8, { roughness: 0.35, emissive: 0x2a2408 }), 0, -0.36, 0.36);
    body.add(sac);
    const flower = new THREE.Group();
    flower.position.set(0, 0.55, -0.1);
    for (let i = 0; i < 6; i++) {
      const petal = mesh(new THREE.SphereGeometry(0.1, 12, 10), std(0xff8ac0, { emissive: 0x501030 }), Math.cos((i / 6) * TAU) * 0.11, 0.02, Math.sin((i / 6) * TAU) * 0.11);
      petal.scale.set(1, 0.4, 0.75);
      petal.rotation.y = -(i / 6) * TAU;
      flower.add(petal);
    }
    flower.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), std(0xffd020, { emissive: 0x806000 }), 0, 0.06, 0));
    body.add(flower);
    const skin = std(0x3fa834, { roughness: 0.7, emissive: 0x061404 });
    const thighGeo = new THREE.SphereGeometry(0.27, 24, 18);
    paint(thighGeo, (out) => out.copy(green));
    for (const s of [-1, 1]) {
      const thigh = furMesh(thighGeo, { length: 0.04, density: 36, rim: 0xd8ff90, rimPower: 0.5, layers: 6 });
      thigh.position.set(s * 0.63, 0.24, -0.08);
      thigh.scale.set(0.8, 0.85, 1.15);
      e.body.add(thigh);
      for (let k = -1; k <= 1; k++) e.body.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), skin, s * 0.5 + k * 0.11, 0.06, 0.48 - Math.abs(k) * 0.07));
    }
    e.body.add(body);
    e.anim.push((t, dt) => {
      const croak = Math.max(0, Math.sin(t * 2.3)) ** 3;
      sac.scale.setScalar(0.8 + croak * 0.75);
      body.scale.y = 1 + Math.sin(t * 3) * 0.025;
      body.position.y = 0.6 + croak * 0.04;
      flower.rotation.y = Math.sin(t * 1.5) * 0.4;
      if (croak > 0.9 && Math.random() < dt * 8) vfx.add.emit({ x: e.pos.x + rand(-0.5, 0.5), y: rand(0.9, 1.4), z: e.pos.z + 0.4, vy: rand(0.4, 0.9), life: 0.9, s0: rand(0.08, 0.18), s1: 0.06, color: 0xbfffd0, boost: 1.4, shape: SHAPE.bubble });
    });
    e.radius = 0.7; e.top = 1.4;
  },

  // A snail that pops into her shell after the first ram; the shell is a trampoline.
  snail(e, biome, scene, vfx) {
    const skin = std(0xffd9a8, { roughness: 0.35, emissive: 0x241004 });
    const soft = new THREE.Group();
    const foot = mesh(new THREE.SphereGeometry(0.42, 32, 22), skin, 0, 0.14, 0.14);
    foot.scale.set(1, 0.36, 1.35);
    const neck = mesh(new THREE.CapsuleGeometry(0.23, 0.3, 8, 20), skin, 0, 0.42, 0.4);
    const head = new THREE.Group();
    head.position.set(0, 0.74, 0.46);
    head.add(plush(new THREE.SphereGeometry(0.355, 28, 21), 0xffd9a8, { length: 0.022, density: 48, rim: 0xffd0a0, face: true }));
    e.face = enemyFace({ irisA: '#1a0c08', irisB: '#c0602a', lid: '#ffd9a8', brow: '#b07848', cheek: '#ff7a9a', eyeY: 210, eyeDx: 96, mouthY: 360 });
    head.add(facePatch(e.face, 0.37, null, 1.9, 1.6));
    const stalks = [-1, 1].map((s) => {
      const stalk = new THREE.Group();
      stalk.position.set(s * 0.17, 0.3, -0.04);
      stalk.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 10), skin, 0, 0.13, 0));
      stalk.add(mesh(new THREE.SphereGeometry(0.085, 16, 12), std(0xff8ab0, { roughness: 0.3, emissive: 0x501028 }), 0, 0.31, 0));
      head.add(stalk);
      return stalk;
    });
    soft.add(foot, neck, head);
    // The house: a plump striped shell with a raised spiral on each side.
    const shell = new THREE.Group();
    shell.position.set(0, 0.7, -0.22);
    const geo = new THREE.SphereGeometry(0.56, 34, 25);
    geo.scale(0.82, 1, 1);
    const base = new THREE.Color(0xb06ae8), stripe = new THREE.Color(0xffa8d8), deep = new THREE.Color(0x6a38b0);
    paint(geo, (out, v) => {
      const a = Math.atan2(v.y, v.z), r = Math.hypot(v.y, v.z);
      out.copy(base).lerp(stripe, clamp(Math.sin(a * 2 + r * 19) * 2.5, 0, 1)).lerp(deep, clamp((-v.y - 0.25) * 3, 0, 1));
    });
    shell.add(furMesh(geo, { length: 0.045, density: 36, rim: 0xffc0f0, rimPower: 0.55, layers: shells(8) }));
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 70 }, (_, i) => {
        const k = i / 69, a = k * TAU * 2.4, r = 0.4 * (1 - k) + 0.02;
        return new THREE.Vector3(s * (0.4 + k * 0.09), Math.sin(a) * r, Math.cos(a) * r);
      });
      shell.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.04, 8), std(0xfff0c8, { roughness: 0.3, emissive: 0x2a2008 })));
    }
    const bow = new THREE.Group();
    bow.position.set(0, 0.56, 0.04);
    for (const s of [-1, 1]) {
      const wing = mesh(new THREE.SphereGeometry(0.13, 14, 10), std(0x5ae8ff, { emissive: 0x0a3a48 }), s * 0.12, 0, 0);
      wing.scale.set(1, 0.7, 0.5);
      bow.add(wing);
    }
    bow.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), std(0xfff0a0, { emissive: 0x403000 })));
    shell.add(bow);
    e.body.add(soft, shell);
    let hide = 0;
    e.anim.push((t, dt) => {
      hide = damp(hide, e.hidden ? 1 : 0, 14, dt || 0.016);
      soft.scale.setScalar(Math.max(0.02, 1 - hide));
      soft.position.set(0, 0, -hide * 0.3);
      shell.position.set(0, 0.7 - hide * 0.14, -0.22 + hide * 0.22);
      shell.rotation.z = hide * Math.sin(t * 9) * 0.09;
      shell.rotation.y = hide * Math.sin(t * 2.2) * 0.3;
      head.position.y = 0.74 + Math.sin(t * 2.6) * 0.03;
      stalks.forEach((s, i) => s.rotation.set(Math.sin(t * 2.1 + i * 2) * 0.16, 0, (i ? -1 : 1) * (0.18 + Math.sin(t * 3 + i) * 0.1)));
      if (!hide && Math.random() < (dt || 0) * 3) vfx.add.emit({ x: e.pos.x + rand(-0.3, 0.3), y: 0.08, z: e.pos.z - 0.6, life: 1.1, s0: 0.16, s1: 0.02, color: 0x9ff0ff, boost: 1.5, shape: SHAPE.glint });
    });
    e.onShell = (on) => {
      e.face.react(on ? 'surprised' : 'happy', 1);
      vfx.ring({ x: e.pos.x, y: 0.1, z: e.pos.z }, ELEMENTS.ice, 1.6, 0.35);
    };
    e.radius = 0.66; e.top = 1.5;
  },

  // A cactus in bloom: ramming the needles stings until they are burnt off.
  cactus(e, biome, scene, vfx) {
    const green = new THREE.Color(0x5ccc62), deep = new THREE.Color(0x2e9450);
    const ribbed = (r, h, seg = 40) => {
      const g = new THREE.CapsuleGeometry(r, h, 8, seg);
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const a = Math.atan2(v.x, v.z), front = clamp((Math.cos(a) - 0.55) * 3, 0, 1);
        const k = 1 + Math.cos(a * 10) * 0.055 * (1 - front);
        p.setXYZ(i, v.x * k, v.y, v.z * k);
      }
      g.computeVertexNormals();
      paint(g, (out, q) => out.copy(green).lerp(deep, clamp((-Math.cos(Math.atan2(q.x, q.z) * 10)) * 0.9, 0, 1) * clamp((0.6 - Math.cos(Math.atan2(q.x, q.z))) * 3, 0, 1)), (q) => (q.z > r * 0.5 ? 0.05 : 1));
      return g;
    };
    const felt = (g) => furMesh(g, { length: 0.032, density: 46, rim: 0xd8ffa0, rimPower: 0.45, layers: shells(8) });
    const all = new THREE.Group();
    const trunk = felt(ribbed(0.4, 0.5));
    trunk.position.y = 0.78;
    all.add(trunk);
    const arms = [-1, 1].map((s) => {
      const arm = new THREE.Group();
      arm.position.set(s * 0.38, 0.7, 0);
      const out = felt(ribbed(0.13, 0.18, 24)), tip = felt(ribbed(0.14, 0.24, 24));
      out.position.x = s * 0.14;
      out.rotation.z = Math.PI / 2;
      tip.position.set(s * 0.3, 0.2, 0);
      arm.add(out, tip);
      all.add(arm);
      return arm;
    });
    e.face = enemyFace({ irisA: '#0a1a06', irisB: '#3a8a2a', lid: '#5ccc62', brow: '#1e6030', cheek: '#ff6a8a', eyeY: 220, eyeDx: 90, mouthY: 364 });
    const patch = facePatch(e.face, 0.418, null, 2.1, 1.75);
    patch.position.y = 0.84;
    all.add(patch);
    const pot = mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.32, 36), std(0xe8804a, { roughness: 0.7, emissive: 0x200a02 }), 0, 0.17, 0);
    all.add(pot, mesh(new THREE.TorusGeometry(0.42, 0.055, 12, 40).rotateX(Math.PI / 2), std(0xffa066, { roughness: 0.6, emissive: 0x241004 }), 0, 0.33, 0));
    // Needles on every side but the face.
    const spot = [];
    for (let i = 0; i < 90; i++) {
      const y = rand(0.5, 1.45), a = rand(0, TAU);
      if (Math.cos(a) > 0.6 && y < 1.1) continue;
      const c = y > 1.03 ? Math.sqrt(Math.max(0.05, 1 - ((y - 1.03) / 0.42) ** 2)) : 1;
      spot.push({ at: new THREE.Vector3(Math.sin(a) * 0.43 * c, y, Math.cos(a) * 0.43 * c), n: new THREE.Vector3(Math.sin(a), y > 1.03 ? (y - 1.03) * 3 : 0.1, Math.cos(a)).normalize() });
    }
    const needles = new THREE.InstancedMesh(new THREE.ConeGeometry(0.018, 0.17, 5).translate(0, 0.08, 0), std(0xfff8d8, { roughness: 0.4, emissive: 0x504820 }), spot.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    spot.forEach((s, i) => needles.setMatrixAt(i, m4.compose(s.at, q.setFromUnitVectors(up, s.n), one)));
    all.add(needles);
    const flower = new THREE.Group();
    flower.position.set(0.1, 1.46, 0.05);
    for (let i = 0; i < 8; i++) {
      const petal = mesh(new THREE.SphereGeometry(0.12, 14, 10), std(0xff5aa0, { emissive: 0x501030 }), Math.cos((i / 8) * TAU) * 0.13, 0, Math.sin((i / 8) * TAU) * 0.13);
      petal.scale.set(1, 0.32, 0.6);
      petal.rotation.y = -(i / 8) * TAU;
      flower.add(petal);
    }
    flower.add(mesh(new THREE.SphereGeometry(0.085, 14, 10), std(0xffd830, { emissive: 0x806000 }), 0, 0.05, 0));
    all.add(flower);
    e.body.add(all);
    let bare = 0;
    e.anim.push((t, dt) => {
      bare = damp(bare, e.bald ? 1 : 0, 8, dt || 0.016);
      needles.visible = bare < 0.9;
      needles.scale.setScalar(1 - bare * 0.3);
      flower.scale.setScalar(1 + bare * 0.55 + Math.sin(t * 3) * 0.05);
      flower.rotation.y = t * 0.6;
      all.rotation.z = Math.sin(t * 2.4) * 0.06;
      all.scale.y = 1 + Math.sin(t * 4.8) * 0.018;
      arms.forEach((arm, i) => { arm.rotation.z = (i ? 1 : -1) * Math.sin(t * 2.4 + i * 2) * 0.16; });
    });
    e.onBald = () => {
      e.face.react('surprised', 1.6);
      vfx.sparks({ x: e.pos.x, y: 1.1, z: e.pos.z }, 0xffd060, 34, 8);
    };
    e.radius = 0.6; e.top = 1.8;
  },

  // A raccoon with a drum: every beat hurries all the others.
  raccoon(e, biome, scene, vfx) {
    const coat = new THREE.Color(0x747c98), dark = new THREE.Color(0x16141f), cream = new THREE.Color(0xf4f0ec);
    const all = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.54, 30, 24);
    geo.scale(1.08, 0.98, 0.94);
    paint(geo, (out, v) => {
      out.copy(coat).lerp(cream, clamp((v.z - 0.15) * 4, 0, 1) * clamp((0.05 - v.y) * 5, 0, 1));
      // The bandit mask runs across the eyes.
      const mask = clamp((v.z - 0.15) * 6, 0, 1) * clamp((0.23 - Math.abs(v.y - 0.04 + Math.abs(v.x) * 0.2)) * 14, 0, 1) * clamp((Math.abs(v.x) - 0.03) * 16, 0, 1);
      out.lerp(dark, mask);
    }, (v) => (v.z > 0.3 && v.y < 0.3 && v.y > -0.3 ? 0.12 : 1));
    const fur = furMesh(geo, { length: 0.09, density: 32, rim: 0x8c98c8, rimPower: 0.3 });
    fur.position.y = 0.66;
    all.add(fur);
    e.face = enemyFace({ irisA: '#0a0810', irisB: '#d89a2a', lid: '#5a5e78', brow: '#f4f0ec', cheek: '#ff8a9a', eyeY: 214, eyeDx: 98, mouthY: 372 });
    const patch = facePatch(e.face, 0.545, (v) => { v.x *= 1.08; v.y *= 0.98; v.z *= 0.94; }, 1.8, 1.5);
    patch.position.y = 0.66;
    all.add(patch);
    all.add(mesh(new THREE.SphereGeometry(0.06, 14, 10), std(0x20182c, { roughness: 0.2 }), 0, 0.6, 0.53));
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.18, 0.32, 20), std(0x6a7090, { roughness: 0.9, emissive: 0x0c0c16 }), s * 0.36, 1.18, 0);
      ear.rotation.z = -s * 0.38;
      const inner = mesh(new THREE.ConeGeometry(0.1, 0.2, 16), std(0xffb0c0), s * 0.355, 1.15, 0.08);
      inner.rotation.z = -s * 0.38;
      all.add(ear, inner);
    }
    const tail = new THREE.Group();
    tail.position.set(0.5, 0.34, -0.3);
    for (let i = 0; i < 6; i++) {
      const ring = mesh(new THREE.SphereGeometry(0.2 - i * 0.016, 18, 14), std(i % 2 ? 0x2c2c44 : 0xa8aec8, { roughness: 0.95, emissive: 0x0a0a14 }), i * 0.08, i * 0.17, -i * 0.02);
      tail.add(ring);
    }
    all.add(tail);
    const drum = new THREE.Group();
    drum.position.set(0, 0.28, 0.62);
    drum.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.34, 32), std(0xff4a64, { roughness: 0.4, emissive: 0x30040c })));
    const skin = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 32), std(0xfff4d8, { roughness: 0.6, emissive: 0x201c10 }), 0, 0.18, 0);
    drum.add(skin);
    for (const y of [-0.17, 0.17]) drum.add(mesh(new THREE.TorusGeometry(0.31, 0.032, 10, 40).rotateX(Math.PI / 2), std(0xffd040, { roughness: 0.3, emissive: 0x403000 }), 0, y, 0));
    drum.rotation.x = 0.28;
    all.add(drum);
    const sticks = [-1, 1].map((s) => {
      const arm = new THREE.Group();
      arm.position.set(s * 0.42, 0.62, 0.34);
      const paw = mesh(new THREE.SphereGeometry(0.12, 16, 12), std(0x3a3a56, { roughness: 0.9 }), 0, 0, 0.08);
      const stick = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 8), std(0xd8a860), -s * 0.09, -0.02, 0.27);
      stick.rotation.set(1.3, 0, s * 0.45);
      const knob = mesh(new THREE.SphereGeometry(0.06, 12, 10), std(0xfff0d8), -s * 0.18, -0.08, 0.45);
      arm.add(paw, stick, knob);
      all.add(arm);
      return arm;
    });
    e.body.add(all);
    let beat = 0;
    e.anim.push((t, dt) => {
      beat = Math.max(0, beat - (dt || 0));
      const rate = beat > 0 ? 22 : 5;
      sticks.forEach((a, i) => { a.rotation.x = Math.max(0, Math.sin(t * rate + i * Math.PI)) * -(beat > 0 ? 0.9 : 0.35); });
      all.position.y = Math.abs(Math.sin(t * (beat > 0 ? 11 : 2.5))) * (beat > 0 ? 0.14 : 0.03);
      drum.scale.y = 1 - (beat > 0 ? Math.max(0, Math.sin(t * 44)) * 0.1 : 0);
      tail.rotation.z = Math.sin(t * 2.2) * 0.2 - 0.1;
    });
    e.drumRoll = () => {
      beat = 0.9;
      e.face.react('happy', 1.4);
    };
    e.radius = 0.64; e.top = 1.55;
  },

  // A conjuring hare who wraps her friends in soap bubbles.
  hare(e, biome, scene, vfx) {
    const coat = new THREE.Color(0xf6f0ff), shade = new THREE.Color(0xd8c8f4);
    const all = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.5, 30, 24);
    geo.scale(1.02, 1, 0.96);
    paint(geo, (out, v) => out.copy(coat).lerp(shade, clamp((-v.y - 0.1) * 2, 0, 1)), (v) => (v.z > 0.28 && v.y < 0.28 && v.y > -0.26 ? 0.12 : 1));
    const fur = furMesh(geo, { length: 0.09, density: 32, rim: 0xffd8ff, rimPower: 0.7 });
    fur.position.y = 0.6;
    all.add(fur);
    e.face = enemyFace({ irisA: '#1a0828', irisB: '#d050a0', lid: '#f0e8ff', brow: '#a890c8', cheek: '#ff8ab0', eyeY: 220, eyeDx: 90, mouthY: 372 });
    const patch = facePatch(e.face, 0.505, (v) => { v.x *= 1.02; v.z *= 0.96; }, 1.8, 1.5);
    patch.position.y = 0.6;
    all.add(patch);
    all.add(mesh(new THREE.SphereGeometry(0.045, 14, 10), std(0xff6a9a, { roughness: 0.3 }), 0, 0.55, 0.49));
    const ears = [-1, 1].map((s) => {
      const ear = new THREE.Group();
      ear.position.set(s * 0.3, 0.95, -0.04);
      const outer = mesh(new THREE.CapsuleGeometry(0.11, 0.5, 8, 16), std(0xf6f0ff, { roughness: 0.95, emissive: 0x20182c }), 0, 0.34, 0);
      outer.scale.z = 0.55;
      const inner = mesh(new THREE.CapsuleGeometry(0.055, 0.4, 6, 12), std(0xffa8c8, { roughness: 0.8 }), 0, 0.34, 0.055);
      inner.scale.z = 0.4;
      ear.add(outer, inner);
      all.add(ear);
      return ear;
    });
    const hat = new THREE.Group();
    hat.position.set(0.02, 1.09, 0.02);
    const felt = std(0x5a34b8, { roughness: 0.5, emissive: 0x10082c });
    hat.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 36), felt), mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.32, 36), felt, 0, 0.17, 0));
    hat.add(mesh(new THREE.TorusGeometry(0.175, 0.035, 10, 36).rotateX(Math.PI / 2), std(0xffd040, { emissive: 0x503800 }), 0, 0.07, 0));
    all.add(hat);
    const wand = new THREE.Group();
    wand.position.set(0.55, 0.5, 0.25);
    wand.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8), std(0x2c2048), 0, 0.2, 0), mesh(new THREE.SphereGeometry(0.1, 14, 10), std(0xf6f0ff)));
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), color: 0xffe27a, transparent: true, depthWrite: false }));
    star.position.y = 0.52;
    wand.add(star);
    all.add(wand);
    e.body.add(all);
    let cast = 0;
    e.anim.push((t, dt) => {
      cast = Math.max(0, cast - (dt || 0));
      all.position.y = Math.abs(Math.sin(t * 3.2)) * 0.07;
      ears.forEach((ear, i) => ear.rotation.set(Math.sin(t * 2 + i) * 0.1, 0, (i ? -1 : 1) * (0.14 + Math.max(0, Math.sin(t * 3.2 + i * 2.4)) * 0.2)));
      hat.rotation.z = 0.12 + Math.sin(t * 2.6) * 0.07;
      wand.rotation.z = -0.4 + (cast > 0 ? Math.sin(t * 18) * 0.7 : Math.sin(t * 2) * 0.15);
      star.scale.setScalar(0.3 + (cast > 0 ? 0.35 : 0) + Math.sin(t * 6) * 0.04);
      star.material.rotation = t * 3;
      if (Math.random() < (dt || 0) * (cast > 0 ? 40 : 4)) vfx.add.emit({ x: e.pos.x + 0.6 + rand(-0.2, 0.2), y: 1.3 + rand(-0.2, 0.3), z: e.pos.z + 0.3, vy: rand(0.2, 0.8), life: 0.7, s0: rand(0.1, 0.22), s1: 0.02, color: 0xffd8ff, boost: 2.2, shape: SHAPE.glint });
    });
    e.conjure = () => {
      cast = 0.8;
      e.face.react('smug', 1.4);
    };
    e.radius = 0.58; e.top = 1.75;
  },

  yeti(e) {
    const white = 0xa9c6f2;
    const geo = new THREE.SphereGeometry(0.95, 36, 28);
    paint(geo, (out, v) => out.setHex(v.z > 0.55 && v.y > -0.25 && Math.abs(v.x) < 0.55 && v.y < 0.55 ? 0x6fa8e8 : white),
      (v) => (v.z > 0.5 && v.y > -0.3 && Math.abs(v.x) < 0.6 && v.y < 0.6 ? 0.08 : 1));
    const body = new THREE.Group();
    body.position.y = 1.02;
    body.add(furMesh(geo, { length: 0.17, density: 24, rim: 0x9fd8ff, rimPower: 0.7 }));
    e.face = enemyFace({ size: 512, irisA: '#0a1a3a', irisB: '#3a9aff', lid: '#6fa8e8', brow: '#f4fbff', nose: '#27406e', teeth: false, eyeY: 214, eyeRx: 46, eyeRy: 52 });
    body.add(facePatch(e.face, 0.975, null, 1.55, 1.35, -0.08));
    const horn = new THREE.TorusGeometry(0.34, 0.11, 12, 24, Math.PI * 0.85);
    for (const s of [-1, 1]) {
      const h = mesh(horn, std(0x8fc8ff, { roughness: 0.2, emissive: 0x1a4a9a, emissiveIntensity: 0.7 }), s * 0.72, 0.68, 0);
      h.rotation.set(0, s > 0 ? 0 : Math.PI, -0.5);
      body.add(h);
    }
    const armGeo = new THREE.SphereGeometry(0.34, 28, 22);
    armGeo.scale(0.9, 1.25, 0.95);
    paint(armGeo, (out, v) => out.setHex(v.y < -0.28 ? 0x6fa8e8 : white));
    const arms = [-1, 1].map((s) => {
      const a = furMesh(armGeo, { length: 0.14, density: 20, rim: 0x9fd8ff });
      a.position.set(s * 1.12, 0.66, 0.2);
      a.rotation.z = s * 0.35;
      e.body.add(a);
      const foot = mesh(new THREE.SphereGeometry(0.28, 20, 16), std(0x6fa8e8), s * 0.48, 0.14, 0.42);
      foot.scale.set(1, 0.6, 1.3);
      e.body.add(foot);
      return a;
    });
    e.body.add(body);
    e.anim.push((t) => {
      body.scale.y = 1 + Math.sin(t * 2) * 0.03;
      arms.forEach((a, i) => { a.position.y = 0.66 + Math.sin(t * 2 + i * 3) * 0.1; });
    });
    e.radius = 1.35; e.top = 2.5;
  },

  drake(e) { buildDrake(e); },

  // A bouncy jelly cube-drop that splits in two when it pops.
  slime(e, biome) {
    const color = [0x4fd86a, 0x46c8ff, 0xff8a30, 0xc06aff, 0x3ae8c0][biome];
    const mat = gel(color, 0xffffff, 0.02, { roughness: 0.06, transparent: true, opacity: 0.86, emissive: new THREE.Color(color).multiplyScalar(0.22) });
    const geo = new THREE.SphereGeometry(0.55, 28, 21);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), k = y < 0 ? 1.12 : 1;
      p.setXYZ(i, p.getX(i) * k, y < 0 ? y * 0.55 : y * (1 + Math.max(0, y - 0.3) * 0.5), p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const body = mesh(geo, mat, 0, 0.32, 0);
    e.face = enemyFace({ irisA: '#082010', irisB: '#2a8a4a', lid: `#${color.toString(16).padStart(6, '0')}`, brow: null, cheek: '#ff7a9a' });
    body.add(facePatch(e.face, 0.585, null, 1.8, 1.5));
    const core = mesh(new THREE.IcosahedronGeometry(0.14, 1), std(0xfff0a0, { emissive: 0xffc020, emissiveIntensity: 1.6 }), 0, 0.02, -0.12);
    const shine = mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.22, 0.36, 0.34);
    shine.scale.set(1.3, 0.8, 0.6);
    body.add(core, shine);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    const bubbles = [0, 1, 2, 3].map((i) => body.add(mesh(new THREE.SphereGeometry(0.035 + i * 0.012, 10, 8), bubbleMat)).children.at(-1));
    const sprout = new THREE.Group();
    sprout.position.y = 0.62;
    const leaf = std(0x6ad83a, { emissive: 0x1a4a0a });
    sprout.add(mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.18, 8), leaf, 0, 0.07, 0));
    for (const s of [-1, 1]) { const l = mesh(new THREE.SphereGeometry(0.13, 14, 10), leaf, s * 0.11, 0.17, 0); l.scale.set(1.1, 0.28, 0.65); l.rotation.z = s * 0.45; sprout.add(l); }
    body.add(sprout);
    e.anim.push((t) => {
      sprout.rotation.z = Math.sin(t * 5.2) * 0.28;
      bubbles.forEach((b, i) => { const k = (t * 0.35 + i * 0.27) % 1; b.position.set(Math.sin(i * 2.4 + t) * 0.26, -0.18 + k * 0.55, -0.1 + Math.cos(i * 1.7) * 0.2); });
    });
    e.body.add(body);
    e.anim.push((t) => {
      mat.userData.uniforms.uTime.value = t;
      const c = (t * 1.3) % 1, up = Math.max(0, Math.sin(c * Math.PI * 2)) * 0.28;
      const sq = c < 0.5 ? 1 + up * 0.5 : 1 - Math.sin((c - 0.5) * Math.PI * 2) * 0.16;
      body.position.y = 0.32 * sq + up;
      body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      core.rotation.y = t * 2;
    });
    e.radius = 0.6; e.top = 1.15;
  },

  slimelet(e, biome, scene, vfx) {
    BUILD.slime(e, biome, scene, vfx);
    e.body.scale.setScalar(0.62);
    e.radius = 0.38; e.top = 0.72;
  },

  // A shy sheet ghost that turns see-through every other turn.
  ghost(e, biome) {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      pts.push(new THREE.Vector2(k < 0.6 ? 0.5 - k * 0.1 : Math.cos(((k - 0.6) / 0.4) * Math.PI / 2) * 0.44 + 0.001, k * 1.05 - 0.35));
    }
    const geo = new THREE.LatheGeometry(pts, 40);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y < -0.2) p.setY(i, v.y + Math.sin(Math.atan2(v.z, v.x) * 7) * 0.09);
    }
    geo.computeVertexNormals();
    const tint = [0xeafff2, 0xd6ecff, 0xffe9dc, 0xeee0ff, 0xdcf8ff][biome];
    paint(geo, (out, q) => out.setHex(tint).multiplyScalar(0.86 + clamp(q.y + 0.35, 0, 1) * 0.14), (q) => (q.z > 0.2 && q.y > -0.05 && q.y < 0.5 ? 0.06 : 1));
    const fluff = { length: 0.075, density: 32, rim: 0x9ad8ff, rimPower: 0.7, layers: shells(8) };
    const body = new THREE.Group();
    body.position.y = 0.75;
    body.add(furMesh(geo, fluff));
    const handGeo = new THREE.SphereGeometry(0.14, 16, 12);
    paint(handGeo, (out) => out.setHex(tint));
    const hat = new THREE.Group();
    hat.position.set(0.14, 0.7, 0);
    const felt = std(0x2a2048, { roughness: 0.6 });
    hat.add(mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.3, 24), felt, 0, 0.17, 0), mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.045, 28), felt, 0, 0.02, 0),
      mesh(new THREE.CylinderGeometry(0.183, 0.187, 0.075, 24), std(0xff5a8a, { emissive: 0x501020 }), 0, 0.075, 0));
    body.add(hat);
    e.anim.push((t) => { const jump = Math.max(0, Math.sin(t * 1.1) - 0.86) * 2.2; hat.position.y = 0.7 + jump; hat.rotation.z = -0.3 + jump * 1.8; });
    e.face = enemyFace({ irisA: '#0a0620', irisB: '#4a3a9a', lid: `#${tint.toString(16).padStart(6, '0')}`, brow: '#8a7ab8', cheek: '#ff9ac0', eyeY: 228 });
    body.add(facePatch(e.face, 0.495, null, 1.9, 1.5));
    for (const s of [-1, 1]) {
      const arm = furMesh(handGeo, { ...fluff, layers: 6 });
      arm.position.set(s * 0.54, 0, 0.1);
      arm.scale.set(1.5, 0.75, 0.8);
      body.add(arm);
      e.anim.push((t) => { arm.position.y = Math.sin(t * 3 + s) * 0.12; arm.rotation.z = s * (0.4 + Math.sin(t * 3) * 0.25); });
    }
    e.body.add(body);
    e.anim.push((t) => {
      body.position.y = 0.8 + Math.sin(t * 2.2) * 0.14;
      body.rotation.z = Math.sin(t * 1.4) * 0.1;
    });
    e.radius = 0.55; e.top = 1.55; e.flying = true;
  },

  // A prickly puffball that goes off like a firework when popped.
  puff(e, biome) {
    const color = [0xffc83a, 0x7ad8ff, 0xff5a2a, 0xff6ad8, 0x5affc8][biome];
    const geo = new THREE.SphereGeometry(0.48, 36, 28);
    paint(geo, (out, v) => out.setHex(color).lerp(new THREE.Color(0xfff0d0), v.z > 0.15 && v.y < 0 ? 0.65 : 0), (v) => (v.z > 0.25 ? 0.15 : 1));
    const body = new THREE.Group();
    body.position.y = 0.55;
    body.add(furMesh(geo, { length: 0.07, rim: 0xfff0c0, density: 44 }));
    e.face = enemyFace({ irisA: '#2a0c00', irisB: '#c85a10', lid: `#${color.toString(16).padStart(6, '0')}`, brow: '#7a3000', cheek: '#ff5a6a', teeth: true });
    body.add(facePatch(e.face, 0.525, null, 1.8, 1.5));
    const spike = new THREE.ConeGeometry(0.07, 0.26, 8).translate(0, 0.13, 0);
    const tip = std(0x5a2a3a, { roughness: 0.35 });
    const up = new THREE.Vector3(0, 1, 0);
    const spikes = [];
    for (let i = 0; i < 34; i++) {
      const y = 1 - (i / 33) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      if (d.z > 0.45 && d.y < 0.6) continue;
      const m = mesh(spike, tip);
      m.position.copy(d).multiplyScalar(0.46);
      m.quaternion.setFromUnitVectors(up, d);
      body.add(m);
      spikes.push(m);
    }
    const fuse = mesh(new THREE.IcosahedronGeometry(0.09, 1), std(0xffd060, { emissive: 0xff8a10, emissiveIntensity: 2.6 }), 0, 0.66, 0);
    body.add(fuse);
    e.body.add(body);
    e.anim.push((t, dt) => {
      const breathe = 1 + Math.sin(t * 3) * 0.06;
      body.scale.setScalar(breathe);
      body.position.y = 0.56 + Math.abs(Math.sin(t * 2)) * 0.1;
      fuse.scale.setScalar(0.85 + Math.sin(t * 14) * 0.2);
      if (e.vfx && Math.random() < dt * 8) {
        const q = e.root.position;
        e.vfx.add.emit({ x: q.x, y: 1.55, z: q.z, vx: rand(-0.6, 0.6), vy: rand(0.6, 1.6), vz: rand(-0.6, 0.6), life: 0.35, s0: 0.14, color: 0xffb030, boost: 3, gravity: 4, shape: SHAPE.glint });
      }
    });
    e.radius = 0.62; e.top = 1.45;
  },

  // A round knight behind a golden shield: ram it from the side or from behind.
  guard(e, biome) {
    const color = [0x7a8cff, 0x5ab8c8, 0xc86a4a, 0x8a70d8, 0x4a9ab8][biome];
    const geo = new THREE.SphereGeometry(0.46, 36, 28);
    paint(geo, (out, v) => out.setHex(color).lerp(new THREE.Color(0xfff2dc), v.z > 0.18 && v.y < 0.12 ? 0.8 : 0), (v) => (v.z > 0.25 ? 0.12 : 1));
    const body = new THREE.Group();
    body.position.y = 0.6;
    body.add(furMesh(geo, { length: 0.06, rim: 0xd8e4ff, density: 46 }));
    e.face = enemyFace({ irisA: '#0a1030', irisB: '#4a6ae0', lid: `#${color.toString(16).padStart(6, '0')}`, brow: '#2a2a60', cheek: '#ff8aa0' });
    body.add(facePatch(e.face, 0.505, null, 1.8, 1.5));
    const steel = std(0xb8c4e0, { metalness: 0.8, roughness: 0.28 });
    const gold = std(0xffc848, { metalness: 0.85, roughness: 0.26, emissive: 0x4a2c00 });
    const helm = mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, TAU, 0, Math.PI * 0.3), steel, 0, 0.02, 0);
    const brim = mesh(new THREE.TorusGeometry(0.405, 0.035, 10, 40).rotateX(Math.PI / 2), gold, 0, 0.315, 0);
    const plume = mesh(new THREE.ConeGeometry(0.1, 0.36, 12), std(0xff4a6a, { roughness: 0.5 }), 0, 0.64, -0.06);
    plume.rotation.x = -0.35;
    body.add(helm, brim, plume);
    for (const s of [-1, 1]) body.add(mesh(new THREE.SphereGeometry(0.14, 16, 12), steel, s * 0.22, -0.46, 0.1));

    const shield = new THREE.Group();
    const curve = (r, h, open) => new THREE.CylinderGeometry(r, r, h, 36, 1, true, -open / 2, open);
    const face = mesh(curve(0.66, 0.46, 1.9), std(0x3a62d8, { metalness: 0.55, roughness: 0.3, side: THREE.DoubleSide, emissive: 0x101e60 }), 0, 0.29, 0);
    shield.add(face);
    for (const y of [0.06, 0.52]) {
      const rim = mesh(new THREE.TorusGeometry(0.665, 0.035, 10, 40, 1.9).rotateX(Math.PI / 2), gold, 0, y, 0);
      rim.rotation.y = -(Math.PI / 2 - 0.95);
      shield.add(rim);
    }
    const emblem = mesh(new THREE.OctahedronGeometry(0.11), std(0xffffff, { emissive: 0xffd040, emissiveIntensity: 2 }), 0, 0.29, 0.68);
    emblem.scale.set(1, 1.3, 0.5);
    shield.add(emblem);
    const floor = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.06, 40, 1, Math.PI * 1.5 - 0.95, 1.9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x8ab8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    floor.position.y = 0.05;
    shield.add(floor);
    e.body.add(body, shield);
    e.shield = shield;
    e.anim.push((t) => {
      body.position.y = 0.6 + Math.sin(t * 2.4) * 0.035;
      plume.rotation.z = Math.sin(t * 5) * 0.14;
      shield.position.z = e.clang > 0 ? -Math.sin(e.clang * 20) * 0.12 : 0;
      emblem.rotation.y = t * 2;
      floor.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
    });
    e.radius = 0.62; e.top = 1.45;
  },

  // A fluffy moth that patches up its friends.
  moth(e, biome) {
    const color = [0xe8d8ff, 0xd0f4ff, 0xffe0c8, 0xf0d0ff, 0xd8fff0][biome];
    const geo = new THREE.SphereGeometry(0.34, 32, 24);
    geo.scale(1, 1.12, 0.92);
    paint(geo, (out, v) => out.setHex(color), (v) => (v.z > 0.18 ? 0.15 : 1.3));
    const body = new THREE.Group();
    body.position.y = 0.85;
    body.add(furMesh(geo, { length: 0.09, rim: 0xffffff, density: 40 }));
    e.face = enemyFace({ irisA: '#1a0a30', irisB: '#9a5ae0', lid: '#e8d8ff', brow: null, cheek: '#ff8ab8' });
    body.add(facePatch(e.face, 0.375, (v) => { v.y *= 1.1; v.z *= 0.95; }, 2, 1.7));
    const wingTex = canvasTex(256, 256, (g) => {
      const lobe = (x, y, rx, ry, rot) => {
        const gr = g.createRadialGradient(x, y, 6, x, y, rx);
        gr.addColorStop(0, '#fff8c0');
        gr.addColorStop(0.55, ['#b48cff', '#6ad8ff', '#ff9a6a', '#e080ff', '#6affd8'][biome]);
        gr.addColorStop(1, '#3a1c78');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill();
      };
      lobe(140, 88, 112, 70, -0.45);
      lobe(100, 186, 76, 54, 0.45);
      for (const [x, y, r] of [[176, 70, 24], [118, 190, 15]]) {
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.fillStyle = '#2a1050'; g.beginPath(); g.arc(x, y, r * 0.55, 0, TAU); g.fill();
      }
    });
    const wingMat = new THREE.MeshStandardMaterial({ map: wingTex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.4, emissive: 0xffffff, emissiveMap: wingTex, emissiveIntensity: 0.5 });
    const wingGeo = new THREE.PlaneGeometry(0.95, 0.95).translate(0.475, 0.04, 0);
    const wings = [1, -1].map((s) => {
      const w = new THREE.Group();
      w.position.set(s * 0.18, 0.02, -0.16);
      const m = mesh(wingGeo, wingMat);
      m.scale.x = s;
      w.add(m);
      body.add(w);
      const stalk = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6).translate(0, 0.17, 0), std(0x5a3a80), s * 0.1, 0.3, 0.05);
      stalk.rotation.z = -s * 0.5;
      stalk.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), std(0xffffff, { emissive: 0x7dffb0, emissiveIntensity: 2.4 }), 0, 0.36, 0));
      body.add(stalk);
      return w;
    });
    e.body.add(body);
    e.anim.push((t, dt) => {
      body.position.y = 0.85 + Math.sin(t * 2.2) * 0.14;
      wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (0.15 + Math.sin(t * 8) * 0.55); });
      if (Math.random() < dt * 7) e.vfx.add.emit({ x: e.pos.x + rand(-0.7, 0.7), y: rand(0.6, 1.3), z: e.pos.z, vy: -0.5, life: 0.9, s0: 0.1, s1: 0.01, color: 0x9dffc8, boost: 2.4, shape: SHAPE.glint });
    });
    e.radius = 0.55; e.top = 1.65;
  },

  // A grinning firecracker pumpkin with a number floating over it.
  bomb(e, biome) {
    const color = [0xff7a1a, 0x4aa8ff, 0xff4a30, 0xd860ff, 0x3ad8b0][biome];
    const geo = new THREE.SphereGeometry(0.52, 34, 22);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + Math.abs(Math.cos(Math.atan2(x, z) * 5)) * 0.07 * (z > 0.3 ? 0.3 : 1);
      p.setXYZ(i, x * k, y * 0.86, z * k);
    }
    geo.computeVertexNormals();
    paint(geo, (out, v) => out.setHex(color).lerp(new THREE.Color(0xffe9b0), v.z > 0.2 && v.y < -0.05 ? 0.55 : 0), (v) => (v.z > 0.24 ? 0.08 : 1));
    const skin = furMesh(geo, { length: 0.055, density: 34, rim: 0xffe0b0, rimPower: 0.6, layers: shells(8) });
    const mat = skin.material;
    mat.emissive.setHex(color).multiplyScalar(0.14);
    const body = new THREE.Group();
    body.position.y = 0.5;
    body.add(skin);
    e.face = enemyFace({ irisA: '#2a0800', irisB: '#ffb000', lid: `#${color.toString(16).padStart(6, '0')}`, brow: '#4a1800', cheek: null, teeth: true });
    body.add(facePatch(e.face, 0.57, (v) => { v.y *= 0.86; }, 1.8, 1.5));
    const stem = mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.2, 10), std(0x3a7a3a), 0, 0.5, 0);
    stem.rotation.z = 0.25;
    const fuse = mesh(new THREE.IcosahedronGeometry(0.09, 1), std(0xfff0a0, { emissive: 0xffa020, emissiveIntensity: 3 }), -0.06, 0.66, 0);
    body.add(stem, fuse);
    for (const s of [-1, 1]) e.body.add(mesh(new THREE.SphereGeometry(0.15, 16, 12), std(0x5a2a10), s * 0.26, 0.08, 0.14));
    e.body.add(body);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    badge.renderOrder = 31;
    badge.position.y = 1.55;
    e.body.add(badge);
    e.setCount = (n) => {
      e.count = n;
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = n <= 1 ? '#ff2a50' : '#3a1a68';
      g.beginPath(); g.arc(64, 64, 50, 0, TAU); g.fill();
      g.lineWidth = 9; g.strokeStyle = '#ffd45a'; g.stroke();
      g.fillStyle = '#fff'; g.font = '900 70px Unbounded, Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(Math.max(0, n)), 64, 69);
      tex.needsUpdate = true;
    };
    e.anim.push((t, dt) => {
      const hot = e.count <= 1;
      const beat = Math.max(0, Math.sin(t * (hot ? 13 : 4)));
      body.scale.setScalar(1 + beat ** 3 * (hot ? 0.14 : 0.04));
      mat.emissive.setHex(color).multiplyScalar(hot ? 0.1 + beat * 0.7 : 0.14);
      badge.scale.setScalar(0.56 + beat ** 4 * (hot ? 0.2 : 0.05));
      fuse.scale.setScalar(0.8 + Math.random() * 0.5);
      if (Math.random() < dt * (hot ? 30 : 10)) e.vfx.add.emit({ x: e.pos.x - 0.08, y: 1.55, z: e.pos.z, vx: rand(-1.2, 1.2), vy: rand(0.6, 2.4), vz: rand(-1, 1), life: rand(0.2, 0.45), s0: 0.14, color: hot ? 0xff5030 : 0xffc040, boost: 3.2, gravity: 5, shape: SHAPE.glint });
    });
    e.radius = 0.6; e.top = 1.2;
  },

  // A magpie hauling a sack of other people's coins.
  magpie(e) {
    const geo = new THREE.SphereGeometry(0.4, 36, 28);
    geo.scale(1, 1.05, 1);
    paint(geo, (out, v) => out.setHex(v.z > 0.14 && v.y < -0.02 ? 0xf4f8ff : 0x1c2350), (v) => (v.z > 0.22 && v.y > -0.05 ? 0.12 : 1));
    const body = new THREE.Group();
    body.position.y = 0.7;
    body.add(furMesh(geo, { length: 0.065, rim: 0x6ac8ff, density: 44 }));
    e.face = enemyFace({ irisA: '#100a00', irisB: '#e8b020', lid: '#1c2350', brow: '#f4f8ff', cheek: null, eyeRx: 60, eyeRy: 62 });
    body.add(facePatch(e.face, 0.43, (v) => { v.y *= 1.05; }, 2, 1.7));
    const beak = mesh(new THREE.ConeGeometry(0.09, 0.24, 10), std(0xffb020, { roughness: 0.3 }), 0, -0.08, 0.46);
    beak.rotation.x = Math.PI * 0.58;
    body.add(beak);
    const blue = std(0x2a5ae0, { roughness: 0.35, metalness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const f = mesh(new THREE.ConeGeometry(0.07, 0.62, 8).translate(0, 0.31, 0), i === 1 ? std(0x101636) : blue, (i - 1) * 0.11, -0.08, -0.32);
      f.rotation.set(-1.0, 0, -(i - 1) * 0.3);
      body.add(f);
    }
    const wingGeo = new THREE.SphereGeometry(0.27, 20, 16);
    wingGeo.scale(1, 0.3, 0.7);
    wingGeo.translate(0.22, 0, 0);
    const wings = [-1, 1].map((s) => {
      const w = new THREE.Group();
      w.position.set(s * 0.32, 0.02, -0.02);
      const m = mesh(wingGeo, blue);
      m.scale.x = s;
      w.add(m);
      body.add(w);
      return w;
    });
    const sack = mesh(new THREE.SphereGeometry(0.27, 24, 18), std(0xc89a60, { roughness: 0.85 }), 0.12, 0.34, -0.26);
    const knot = mesh(new THREE.ConeGeometry(0.11, 0.15, 10), std(0xa87a48), 0, 0.29, 0);
    const coin = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 20), std(0xffd040, { metalness: 0.9, roughness: 0.2, emissive: 0x6a4400 }), 0.04, 0.02, 0.27);
    coin.rotation.x = Math.PI / 2;
    sack.add(knot, coin);
    body.add(sack);
    for (const s of [-1, 1]) e.body.add(mesh(new THREE.SphereGeometry(0.11, 14, 10), std(0xffa018), s * 0.18, 0.1, 0.12));
    e.body.add(body);
    e.anim.push((t, dt) => {
      body.position.y = 0.7 + Math.abs(Math.sin(t * 5)) * 0.14;
      wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.1 + Math.sin(t * 11) * 0.5); });
      sack.rotation.z = Math.sin(t * 5) * 0.16;
      if (Math.random() < dt * 9) e.vfx.add.emit({ x: e.pos.x + rand(-0.4, 0.4), y: rand(0.3, 1.5), z: e.pos.z - 0.2, vy: -1, gravity: 4, life: 0.6, s0: 0.14, s1: 0.02, color: 0xffd45a, boost: 2.8, shape: SHAPE.glint });
    });
    e.radius = 0.55; e.top = 1.55;
  },

  // The Lantern's shadow: a towering dark twin of the hero.
  gloom(e, biome, scene, vfx) {
    const twin = new Hero(scene, vfx, 'gloom', { size: 2.5, gloom: true, tails: [0, 1, 2, 3, 4] });
    twin.element = 'gloom';
    twin.gemMat.emissive.set(0xa040ff);
    twin.setState('talk');
    twin.setState('idle');
    twin.face.mood = 'angry';
    e.twin = twin;
    e.face = twin.face;
    const halo = new THREE.Group();
    const shard = new THREE.OctahedronGeometry(0.17);
    const mat = std(0x12041f, { emissive: 0x8a2cff, emissiveIntensity: 1.4, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const s = mesh(shard, mat);
      s.scale.y = 2.4;
      halo.add(s);
    }
    e.body.add(halo);
    e.anim.push((t, dt) => {
      halo.children.forEach((s, i) => {
        const a = (i / 9) * TAU + t * 0.6;
        s.position.set(Math.cos(a) * 1.9, 1.5 + Math.sin(t * 2 + i) * 0.35, Math.sin(a) * 1.0 - 0.4);
        s.rotation.z = Math.cos(a) * 0.4;
      });
      twin.root.position.copy(e.root.position).add(e.body.position).add(e.recoil.position);
      twin.update(dt, t);
      if (Math.random() < dt * 26) {
        const p = e.root.position;
        vfx.alpha.emit({ x: p.x + rand(-1.2, 1.2), y: rand(0.1, 0.6), z: p.z + rand(-0.9, 0.9), vy: rand(0.4, 1.3), life: rand(1, 1.8), s0: 0.4, s1: 1.3, color: 0x1a0630, alpha: 0.55, shape: SHAPE.smoke, spin: rand(-1, 1) });
      }
    });
    e.radius = 1.45; e.top = 3.7;
  },

  owl(e) {
    const geo = new THREE.SphereGeometry(0.42, 36, 28);
    geo.scale(1, 1.08, 0.95);
    paint(geo, (out, v) => out.setHex(v.z > 0.18 && v.y < 0.02 ? 0xfff0d0 : v.z > 0.2 ? 0xf2d9a6 : 0x2f7f8c),
      (v) => (v.z > 0.25 && v.y > -0.05 ? 0.12 : 1));
    const body = new THREE.Group();
    body.position.y = 1.15;
    body.add(furMesh(geo, { length: 0.07, rim: 0xbff4ff }));
    e.face = enemyFace({ size: 512, irisA: '#14202a', irisB: '#e8a020', lid: '#2f7f8c', brow: '#f4e6c0', eyeY: 206, eyeDx: 88, eyeRx: 66, eyeRy: 70, mouthY: 372 });
    body.add(facePatch(e.face, 0.45, (v) => { v.y *= 1.06; v.z *= 0.96; }, 2.1, 1.8));
    const beak = mesh(new THREE.ConeGeometry(0.065, 0.13, 10), std(0xffb02a, { roughness: 0.3 }), 0, -0.07, 0.45);
    beak.rotation.x = Math.PI * 0.62;
    body.add(beak);
    const wingGeo = new THREE.SphereGeometry(0.24, 20, 16);
    wingGeo.scale(0.35, 1, 0.75);
    const wings = [-1, 1].map((s) => {
      const w = new THREE.Group();
      w.position.set(s * 0.4, 0.04, 0);
      w.add(mesh(wingGeo, std(0x256a78, { roughness: 0.8 }), 0, -0.16, 0));
      body.add(w);
      const tuft = mesh(new THREE.ConeGeometry(0.08, 0.3, 8).translate(0, 0.15, 0), std(0x2f7f8c), s * 0.25, 0.33, 0);
      tuft.rotation.z = -s * 0.65;
      body.add(tuft);
      return w;
    });
    const lamp = mesh(new THREE.OctahedronGeometry(0.11), std(0xffffff, { emissive: 0xffc44a, emissiveIntensity: 2.8 }), 0, -0.6, 0.1);
    body.add(lamp);
    e.body.add(body);
    e.anim.push((t) => {
      body.position.y = 1.2 + Math.sin(t * 2.4) * 0.12;
      wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.4 + Math.sin(t * 9) * 0.4); });
      lamp.rotation.y = t * 2;
    });
    e.radius = 0.5; e.top = 1.9;
  },
};

const iceShard = crystalGeometry();


Object.assign(BUILD, newFoes({ std, mesh, plush, gel, enemyFace, paws }));
export class Creature {
  constructor(scene, vfx, type, biome = 0) {
    this.scene = scene;
    this.vfx = vfx;
    this.type = type;
    this.root = new THREE.Group();
    this.recoil = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.recoil);
    this.recoil.add(this.body);
    this.anim = [];
    this.phase = rand(0, 10);
    this.sq = new Spring(1, 240, 10);
    this.push = { x: new Spring(0, 170, 13), z: new Spring(0, 170, 13) };
    this.tilt = { x: new Spring(0, 120, 9), z: new Spring(0, 120, 9) };
    this.spawnT = 0;
    this.deathT = -1;
    this.attackT = -1;
    this.flashT = 0;
    this.frozen = 0;
    this.status = null;
    scene.add(this.root);
    const base = this.body;
    // Builders may set body.scale (boss giants), so squash lives on the parent group.
    this.body = new THREE.Group();
    base.add(this.body);
    this.squashNode = base;
    BUILD[type](this, biome, scene, vfx);
    // Small creatures are enlarged so their faces read on a phone screen.
    const BOSS = ['cap', 'yeti', 'drake', 'gloom', 'nib', 'frogking', 'dreamer', 'nutcracker', 'kraken'].includes(type);
    this.baseScale = BOSS || type === 'owl' ? 1 : 1.3;
    this.radius *= this.baseScale;
    this.top *= this.baseScale;

    this.mats = [];
    this.root.traverse((o) => {
      if (o.material?.emissive && !this.mats.some((m) => m.mat === o.material)) this.mats.push({ mat: o.material, base: o.material.emissive.clone() });
    });

    // Frozen creatures are locked inside a cluster of crystals.
    this.ice = new THREE.Group();
    this.ice.visible = false;
    const glass = iceMaterial(0.66);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + rand(-0.2, 0.2), back = Math.sin(a) < 0.25;
      const shard = new THREE.Mesh(iceShard, glass);
      const rr = this.radius * rand(0.8, 1.05);
      shard.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      shard.rotation.set(Math.sin(a) * rand(0.12, 0.34), rand(0, TAU), -Math.cos(a) * rand(0.12, 0.34));
      // Tall ones at the back, low ones in front so the face stays visible.
      const h = this.top * (back ? rand(0.7, 1.05) : rand(0.25, 0.45)), w = this.radius * rand(1.1, 1.7);
      shard.scale.set(w, h, w);
      this.ice.add(shard);
    }
    this.root.add(this.ice);
    this.iceT = 0;

    if (!this.twin) this.root.add(blobShadow(this.radius * 1.35, 0.62));
    this.dizzyT = 0;
    this.stars = [0, 1, 2].map(() => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), transparent: true, depthWrite: false }));
      s.visible = false;
      s.renderOrder = 30;
      this.root.add(s);
      return s;
    });

    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.04, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mark.position.y = 0.06;
    this.mark.visible = false;
    this.root.add(this.mark);
  }

  get pos() { return this.root.position; }

  // Bigger, brighter and ringed with light: an elite on the star road.
  makeElite() {
    this.elite = true;
    this.baseScale *= 1.25;
    this.radius *= 1.2;
    this.top *= 1.22;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(this.radius * 1.15, 0.05, 8, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc93a).multiplyScalar(2.2), transparent: true, opacity: 0.9 }));
    const crown = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), color: 0xffe27a, transparent: true, depthWrite: false }));
    crown.scale.setScalar(0.5);
    this.root.add(ring, crown);
    this.anim.push((time) => {
      ring.position.y = 0.12 + Math.sin(time * 2.4) * 0.05;
      ring.scale.setScalar(1 + Math.sin(time * 4) * 0.05);
      crown.position.y = this.top + 0.85 + Math.sin(time * 3) * 0.08;
      crown.material.rotation = time;
      if (Math.random() < 0.2) this.vfx.add.emit({ x: this.pos.x + rand(-this.radius, this.radius), y: rand(0.2, this.top), z: this.pos.z + rand(-0.3, 0.5), vy: rand(0.6, 1.4), life: 0.7, s0: rand(0.1, 0.22), s1: 0.02, color: 0xffd45a, boost: 2.6, shape: SHAPE.glint });
    });
  }

  setStatus(el) {
    this.status = el;
    this.mark.visible = !!el;
    if (el) this.mark.material.color.set(ELEMENTS[el].mid).multiplyScalar(1.8);
    if (el === 'fire' && !this.blaze) {
      const r = this.radius;
      this.blaze = flames([[-0.75, 0.3], [0.75, 0.3], [-0.5, -0.45], [0.5, -0.45], [0, 0.85]].map(([x, z], i) => ({ x: x * r, y: i === 4 ? 0.02 : this.top * 0.12, z: z * r, w: r * (i === 4 ? 0.5 : 0.75), h: this.top * (i === 4 ? 0.4 : 0.75) })), { gain: 1.1 });
      this.root.add(this.blaze);
    }
    if (this.blaze) this.blaze.visible = el === 'fire';
  }

  setFrozen(turns) {
    if (turns > 0 && this.frozen <= 0) this.iceT = 0;
    else if (turns <= 0 && this.frozen > 0) this.vfx.sparks({ x: this.pos.x, y: this.top * 0.5, z: this.pos.z }, 0xbfeaff, 18, 6, 0.2);
    this.frozen = turns;
    this.ice.visible = turns > 0;
  }

  // Fall from the sky and slam into the floor.
  dropIn(height, time, onLand) {
    this.fall = { height, time, t: 0, onLand };
    this.spawnT = 1;
    this.face?.react('angry', 2.5);
  }

  setPhased(on) {
    this.phased = on;
    if (this.onPhase) return this.onPhase(on);
    this.root.traverse((o) => {
      const m = o.material;
      if (!m || !m.isMeshStandardMaterial) return;
      m.userData.solid ??= { opacity: m.opacity, transparent: m.transparent };
      m.transparent = on || m.userData.solid.transparent;
      m.needsUpdate = true;
      m.opacity = on ? 0.3 : m.userData.solid.opacity;
    });
  }

  hit(dirX, dirZ, strength = 1) {
    this.sq.x = 1 - 0.3 * Math.min(1.3, strength);
    this.sq.v = 3;
    this.push.x.kick(dirX * 7 * strength);
    this.push.z.kick(dirZ * 7 * strength);
    this.tilt.x.kick(dirZ * 6 * strength);
    this.tilt.z.kick(-dirX * 6 * strength);
    this.flashT = 0.16;
    if (strength >= 0.7) this.dizzyT = Math.max(this.dizzyT, strength > 1 ? 1.6 : 0.85);
    this.face?.react(strength > 1 ? 'dizzy' : 'hurt', strength > 1 ? 1.4 : 0.5);
  }

  setShell(on) {
    if (!!this.hidden === on) return;
    this.hidden = on;
    this.onShell?.(on);
  }

  setBald() {
    if (this.bald) return;
    this.bald = true;
    this.onBald?.();
  }

  // A soap bubble from the hare: the next hit only pops it.
  setBubble(on) {
    if (on && !this.bubble) {
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.28, roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.4, emissive: 0x2a3a66, depthWrite: false });
      this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 28), mat);
      this.bubble.renderOrder = 20;
      this.root.add(this.bubble);
      this.bubbleT = 0;
    } else if (!on && this.bubble) {
      this.root.remove(this.bubble);
      this.bubble.geometry.dispose();
      this.bubble.material.dispose();
      this.bubble = null;
    }
  }

  // Flattened against a wall; the spring pops it back into shape.
  squish() {
    this.sq.x = 0.3;
    this.sq.v = 0;
    this.face?.react('dizzy', 1.5);
    this.dizzyT = 1.5;
  }

  // A blocked ram: the shield jolts and the knight grins.
  block() {
    this.clang = 0.35;
    this.sq.kick(2);
    this.face?.react('happy', 0.8);
  }

  // Hop towards the target and slam; onImpact fires at the moment of contact.
  attack(target, onImpact) {
    this.attackT = 0;
    this.attackTarget = target.clone().sub(this.pos);
    this.attackCb = onImpact;
    this.face?.react('happy', 0.9);
  }

  // Something silly to do while waiting. Returns false if busy with something serious.
  playGag(kind) {
    if (this.gag || this.deathT >= 0 || this.attackT >= 0 || this.frozen > 0 || this.under || this.asleep || this.fall || this.spawnT < 0.8) return false;
    const dur = { tongue: 1.3, laugh: 1.2, sneeze: 1.3, spin: 0.9, dance: 1.6, yawn: 1.5, flop: 1.7 }[kind];
    this.gag = { kind, t: 0, dur };
    this.face?.react({ tongue: 'tongue', laugh: 'laugh', sneeze: 'surprised', spin: 'wheee', dance: 'happy', yawn: 'sleepy', flop: 'dizzy' }[kind], dur);
    return true;
  }

  // Where the gag puts the body this frame.
  stepGag(dt) {
    const out = { y: 0, x: 0, pitch: 0, yaw: 0, roll: 0, stretch: 1 };
    this.tremble = Math.max(0, (this.tremble || 0) - dt);
    if (this.tremble) out.x = Math.sin(this.spawnT * 70) * 0.05;
    const g = this.gag;
    if (!g) return out;
    g.t += dt;
    const k = Math.min(1, g.t / g.dur), env = Math.sin(k * Math.PI);
    if (g.kind === 'tongue') { out.roll = Math.sin(g.t * 17) * 0.26 * env; out.y = env * 0.14; }
    else if (g.kind === 'laugh') { out.y = Math.abs(Math.sin(g.t * 15)) * 0.24 * env; out.roll = Math.sin(g.t * 7.5) * 0.14 * env; out.pitch = -0.2 * env; }
    else if (g.kind === 'spin') { out.yaw = k * k * (3 - 2 * k) * TAU * 2; out.y = env * 0.9; out.stretch = 1 + env * 0.18; }
    else if (g.kind === 'dance') { out.roll = Math.sin(g.t * 11) * 0.34 * env; out.x += Math.sin(g.t * 5.5) * 0.24 * env; out.y = Math.abs(Math.sin(g.t * 11)) * 0.16 * env; }
    else if (g.kind === 'yawn') { out.stretch = 1 + 0.28 * env; out.pitch = -0.22 * env; }
    else if (g.kind === 'flop') { const f = clamp(Math.min(k / 0.2, (1 - k) / 0.22), 0, 1); out.pitch = -1.3 * f; out.y = Math.sin(Math.min(1, k / 0.2) * Math.PI) * 0.45; }
    else if (g.kind === 'sneeze') {
      const wind = Math.min(1, k / 0.62);
      if (k < 0.62) { out.stretch = 1 + 0.36 * wind; out.pitch = -0.4 * wind; }
      else if (!g.done) {
        g.done = true;
        this.sq.x = 0.5; this.sq.v = 5;
        this.push.z.kick(-9);
        this.face?.react('hurt', 0.6);
        for (let i = 0; i < 14; i++) this.vfx.alpha.emit({ x: this.pos.x, y: this.top * 0.45, z: this.pos.z + this.radius * 0.8, vx: rand(-1.8, 1.8), vy: rand(-0.4, 1.2), vz: rand(1, 3.6), life: rand(0.35, 0.8), s0: 0.16, s1: 0.55, color: 0xe8fbff, alpha: 0.6, drag: 3, shape: SHAPE.smoke });
      }
    }
    if (k >= 1) this.gag = null;
    return out;
  }

  // style: nothing (a plain pop), 'rocket' (off into the distance) or 'balloon' (lets all the air out).
  die(onPop, style) {
    this.deathT = 0;
    this.flight = style;
    this.gag = null;
    this.away = this.push.x.v < 0 ? -1 : 1;
    this.popCb = onPop;
    this.face?.react('dizzy', 2);
    this.mark.visible = false;
    this.ice.visible = false;
  }

  update(dt, time, lookAt) {
    const t = time + this.phase;
    const frozen = this.frozen > 0;
    this.spawnT += dt;
    this.clang = Math.max(0, (this.clang || 0) - dt);
    const appear = clamp(this.spawnT / 0.7, 0, 1);
    const drop = appear < 1 ? (1 - appear) ** 2 * 4 : 0;

    if (!frozen || this.deathT >= 0) this.anim.forEach((fn) => fn(t, dt));
    else if (this.twin) this.twin.root.position.copy(this.root.position);

    const s = clamp(this.sq.update(dt), 0.34, 1.6);
    let sc = elasticOut(appear);
    let y = drop;

    if (this.fall) {
      const f = this.fall;
      f.t += dt;
      const k = Math.min(1, f.t / f.time);
      y += f.height * (1 - k * k);
      if (k >= 1) { this.fall = null; this.sq.x = 0.55; this.sq.v = 2; f.onLand?.(); }
    }

    if (this.attackT >= 0) {
      this.attackT += dt;
      const k = this.attackT / 0.62;
      const reach = k < 0.62 ? Math.sin((k / 0.62) * Math.PI / 2) ** 2 : 1 - (k - 0.62) / 0.38;
      this.body.position.x = this.attackTarget.x * reach * 0.8;
      this.body.position.z = this.attackTarget.z * reach * 0.8;
      y += Math.sin(clamp(k / 0.62, 0, 1) * Math.PI) * 1.6;
      if (k >= 0.62 && this.attackCb) { this.attackCb(); this.attackCb = null; this.sq.x = 0.6; }
      if (k >= 1) { this.attackT = -1; this.body.position.set(0, 0, 0); }
    }

    const fly = { x: 0, y: 0, z: 0, roll: 0 };
    if (this.deathT >= 0) {
      this.deathT += dt;
      const k = this.deathT / (this.flight ? 0.95 : 0.42);
      const c = Math.min(1, k);
      if (this.flight === 'rocket') {
        fly.x = this.away * c * 2.6; fly.z = -c * c * 6.5; fly.y = Math.sin(c * 1.5) * 3.4; fly.roll = -this.away * c * 9;
        sc *= 1 - c * 0.7;
      } else if (this.flight === 'balloon') {
        fly.x = Math.sin(c * 17) * 1.7 * c; fly.z = Math.sin(c * 11 + 1) * 1.4 * c; fly.y = c * 2.2; fly.roll = Math.sin(c * 23) * 1.3;
        sc *= c < 0.2 ? 1 + c * 3 : Math.max(0.12, 1.6 - (c - 0.2) * 1.85);
      } else {
        sc *= 1 + Math.sin(c * Math.PI * 0.5) * 0.45;
        y += k * 0.7;
      }
      this.squashNode.rotation.y += dt * (this.flight ? 24 : 22 * k);
      if (this.flight && k < 1) {
        this.popAt = (this.popAt || new THREE.Vector3()).set(this.pos.x + fly.x, 0.7 + fly.y, this.pos.z + fly.z);
        this.vfx.add.emit({ x: this.popAt.x, y: this.popAt.y, z: this.popAt.z, vx: rand(-0.4, 0.4), vy: rand(-0.3, 0.3), life: 0.45, s0: rand(0.16, 0.34), s1: 0.02, color: this.flight === 'rocket' ? 0xffe14a : 0xbfffe0, boost: 2.2, shape: SHAPE.star, spin: rand(-5, 5) });
      }
      if (k >= 1 && this.popCb) { const cb = this.popCb; this.popCb = null; this.root.visible = false; this.twin?.setVisible(false); cb(); }
    }

    const gag = this.stepGag(dt);
    this.recoil.position.set(this.push.x.update(dt) * 0.35 + gag.x + fly.x, y + gag.y + fly.y, this.push.z.update(dt) * 0.35 + fly.z);
    this.recoil.rotation.set(this.tilt.x.update(dt) * 0.35 + gag.pitch, gag.yaw, this.tilt.z.update(dt) * 0.35 + gag.roll + fly.roll);
    sc *= this.baseScale;
    const tall = s * gag.stretch;
    this.squashNode.scale.set(sc / Math.sqrt(tall), sc * tall, sc / Math.sqrt(tall));
    if (this.deathT < 0) this.squashNode.rotation.y = damp(this.squashNode.rotation.y, lookAt && !frozen ? clamp(Math.atan2(lookAt.x - this.pos.x, Math.max(1.5, lookAt.z - this.pos.z)), -0.55, 0.55) : 0, 4, dt);
    if (this.twin) this.twin.root.scale.setScalar(2.5 * sc * (this.deathT >= 0 ? 1 : s ** 0.4));

    if (this.face) {
      if (lookAt) {
        this.face.look.x = clamp((lookAt.x - this.pos.x) * 0.4, -1, 1);
        this.face.look.y = clamp((lookAt.z - this.pos.z) * 0.2, -1, 1);
      }
      if (!this.twin) {
        if (this.talking !== undefined) this.face.talk = this.talking ? Math.abs(Math.sin(t * 13)) : 0;
        if (!frozen) this.face.update(dt);
      }
    }

    this.dizzyT = Math.max(0, this.dizzyT - dt);
    const seeing = this.dizzyT > 0 && this.deathT < 0;
    this.stars.forEach((s, i) => {
      s.visible = seeing;
      if (!seeing) return;
      const a = t * 6 + (i * TAU) / 3;
      s.position.set(Math.cos(a) * this.radius * 0.95, this.top * 0.96 + Math.sin(t * 9 + i) * 0.05, Math.sin(a) * this.radius * 0.6);
      s.scale.setScalar(0.36 * Math.min(1, this.dizzyT * 4) * this.baseScale);
      s.material.rotation = t * 5 + i;
    });
    if (frozen && this.deathT < 0) {
      this.iceT += dt;
      const g = backOut(clamp(this.iceT / 0.3, 0, 1));
      this.ice.scale.set(0.6 + g * 0.4, Math.max(0.01, g), 0.6 + g * 0.4);
    }

    this.flashT = Math.max(0, this.flashT - dt);
    const f = this.flashT > 0 ? 1 : 0;
    for (const m of this.mats) m.mat.emissive.setRGB(m.base.r + f * 0.5, m.base.g + f * 0.4, m.base.b + f * 0.3);
    this.twin?.furs.forEach((u) => u.uTint.value.setRGB(f * 1.5, f * 1.2, f * 1.6));

    if (this.bubble) {
      this.bubbleT += dt;
      const r = Math.max(this.radius * 1.3, this.top * 0.62) * backOut(clamp(this.bubbleT / 0.4, 0, 1));
      this.bubble.position.y = this.top * 0.5;
      this.bubble.scale.set(r * (1 + Math.sin(t * 5) * 0.03), r * (1 - Math.sin(t * 5) * 0.03), r);
    }
    if (this.mark.visible) {
      this.mark.scale.setScalar(this.radius * (1.12 + Math.sin(t * 7) * 0.07));
      this.mark.rotation.y = t * 2;
    }
    if (this.status && this.deathT < 0 && Math.random() < dt * 14) {
      const el = ELEMENTS[this.status], a = rand(0, TAU);
      this.vfx.add.emit({ x: this.pos.x + Math.cos(a) * this.radius * 0.7, y: rand(0.2, this.top * 0.8), z: this.pos.z + Math.sin(a) * this.radius * 0.7, vy: this.status === 'ice' ? -0.4 : rand(0.8, 2), life: rand(0.3, 0.7), s0: this.status === 'fire' ? 0.4 : 0.2, s1: 0.03, color: el.mid, boost: 2.4, shape: { fire: SHAPE.flame, ice: SHAPE.snow, bolt: SHAPE.glint, wind: SHAPE.leaf }[this.status] });
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.twin?.dispose();
    this.root.traverse((m) => {
      if (m.geometry && !m.isSprite && m.geometry !== iceShard) m.geometry.dispose();
      if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); }
    });
    this.face?.texture.dispose();
  }
}
