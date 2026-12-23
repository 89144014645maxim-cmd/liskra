// Six baby companions: furry (or glossy) little animals with big painted eyes, paws, ears and tails
// that lag behind their movement. Walkers hop along the ground, fliers float.
import * as THREE from 'three';
import { TAU, rand, damp, Spring, elasticOut, clamp } from '../core/math.js';
import { Face, facePatch } from './face.js';
import { paint, furMesh, furQuality } from './fur.js';
import { SHAPE, blobShadow, glowTexture } from '../gfx/textures.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { flames } from '../gfx/flame.js';
import { SPIRITS } from '../game/meta.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...o });
const gloss = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const ball = (rx, ry = rx, rz = rx, seg = 16) => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.75)).scale(rx, ry, rz);
const face = (style) => new Face({ size: 256, eyeY: 236, eyeDx: 88, eyeRx: 56, eyeRy: 68, mouthY: 370, nose: null, irisA: '#160a04', irisB: '#7a3a14', line: '#3a1608', ...style });
const C = (hex) => new THREE.Color(hex);
const sm = THREE.MathUtils.smoothstep;

// A furry ellipsoid. `colors(out, v)` paints it, `short(v)` trims the fur (around faces).
function fluff(rx, ry, rz, colors, { rim = 0xffe0b0, length = 0.04, density = 60, short, seg = 26 } = {}) {
  const geo = ball(rx, ry, rz, seg);
  paint(geo, typeof colors === 'function' ? colors : (out) => out.setHex(colors), short);
  const m = furMesh(geo, { length, rim, density, rimPower: 0.45, layers: Math.ceil(furQuality.layers * 0.65) });
  return m;
}

// A head with the face region lighter and the fur there trimmed so the eyes stay clear.
function head(g, rig, { base, muzzle, rim, style, r = 0.25, wide = 1.04, length = 0.045, chin = 0.03, stripes }) {
  const main = C(base), pale = C(muzzle);
  const group = new THREE.Group();
  group.position.set(0, 0.12, 0.03);
  group.add(fluff(r * wide, r, r, (out, v) => {
    out.copy(main).lerp(pale, sm(v.z, 0.06, 0.17) * (1 - sm(v.y, chin, chin + 0.1)));
    if (stripes !== undefined && v.y > 0.1 && Math.sin((v.y - v.z * 0.5) * 62) > 0.25) out.setHex(stripes);
  },
    { rim, length, short: (v) => 1 - 0.86 * sm(v.z, 0.08, 0.17), seg: 34 }));
  const f = face(style);
  group.add(facePatch(f, r + 0.008, (v) => { v.x *= wide; }, 1.9, 1.5));
  g.add(group);
  rig.face = f;
  rig.head = group;
  return group;
}

function torso(g, color, belly, rim, rx = 0.17) {
  const a = C(color), b = C(belly);
  const body = fluff(rx, 0.17, 0.15, (out, v) => out.copy(a).lerp(b, sm(v.z, 0.03, 0.11)), { rim });
  body.position.set(0, -0.13, -0.02);
  g.add(body);
  return body;
}

// Four stubby paws; the front pair waves when the pet is excited.
function paws(g, rig, color, rim, pad = 0xff9ab0) {
  rig.paws = [[-0.095, 0.1, 1], [0.095, 0.1, 1], [-0.12, -0.04, 0], [0.12, -0.04, 0]].map(([x, z, front]) => {
    const p = new THREE.Group();
    p.position.set(x, -0.26, z);
    p.add(fluff(0.062, 0.052, front ? 0.07 : 0.09, color, { rim, length: 0.02, seg: 14 }));
    if (front) p.add(mesh(ball(0.026, 0.018, 0.016, 10), std(pad, { roughness: 0.7 }), 0, -0.012, 0.082));
    g.add(p);
    return { node: p, x, z, front };
  });
}

function ear(parent, rig, side, { color, inner, rim, w, h, tilt, x, y, leaf }) {
  const pivot = new THREE.Group();
  pivot.position.set(side * x, y, -0.02);
  pivot.rotation.z = -side * tilt;
  const out = fluff(w, h, w * 0.6, color, { rim, length: 0.022, seg: 16 });
  out.position.y = h * 0.8;
  pivot.add(out);
  pivot.add(mesh(ball(w * 0.6, h * 0.72, w * 0.25, 12), std(inner, { roughness: 0.75 }), 0, h * 0.78, w * 0.66));
  if (leaf) pivot.add(mesh(leafGeometry(0.16, 0.09), std(0x4cc040, { emissive: 0x123a08 }), 0, h * 1.7, 0));
  parent.add(pivot);
  rig.ears.push({ node: pivot, side, tilt });
  return pivot;
}

function leafGeometry(len, wide) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(wide, len * 0.45, 0, len);
  s.quadraticCurveTo(-wide, len * 0.45, 0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
}

const BUILD = {
  // Hush: the Forgetling, now small and loved, in a pink scarf with a light on its head.
  nib(g, rig) {
    const h = head(g, rig, { base: 0x4f86b8, muzzle: 0xe6fbff, rim: 0xbffff0, chin: -0.02, style: { lid: '#4f86b8', brow: '#cfeeff', irisA: '#061428', irisB: '#27b0b8', line: '#10243a' } });
    torso(g, 0x4f86b8, 0xe6fbff, 0xbffff0);
    paws(g, rig, 0x5a86a8, 0xbfffff);
    for (const s of [-1, 1]) ear(h, rig, s, { color: 0x5a9ab8, inner: 0x9af0e0, rim: 0xa0fff0, w: 0.085, h: 0.09, tilt: 1.15, x: 0.21, y: 0.07 });
    const wool = std(0xff6a8a, { roughness: 0.95, emissive: 0x30040c });
    g.add(mesh(new THREE.TorusGeometry(0.17, 0.045, 10, 28).rotateX(Math.PI / 2), wool, 0, -0.04, 0.02));
    g.add(mesh(ball(0.045, 0.09, 0.03, 10), wool, 0.1, -0.11, 0.17));
    h.add(mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.13, 6).translate(0, 0.06, 0), std(0x5aa8c0), 0, 0.23, 0.02));
    h.add(mesh(ball(0.042, 0.042, 0.042, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd470).multiplyScalar(2.6) }), 0, 0.385, 0.02));
    const tail = fluff(0.085, 0.085, 0.1, 0x5a9ab8, { rim: 0xa0fff0, length: 0.05, seg: 16 });
    tail.position.set(0, -0.15, -0.18);
    g.add(tail);
    rig.tail = tail;
    return SHAPE.heart;
  },
  // Ember: a charcoal kitten with glowing socks and a real flame on its tail.
  ember(g, rig) {
    rig.walker = true;
    const h = head(g, rig, { base: 0x4a2c26, muzzle: 0xffd2a0, rim: 0xff7a1a, chin: -0.07, style: { lid: '#4a2c26', brow: '#ffb060', irisA: '#3a1400', irisB: '#ffb020', nose: '#e0606a' } });
    torso(g, 0x4a2c26, 0xffb46a, 0xff7a1a);
    paws(g, rig, 0xff7a20, 0xffc060);
    for (const s of [-1, 1]) ear(h, rig, s, { color: 0x4a2c26, inner: 0xff8a30, rim: 0xff8a1a, w: 0.07, h: 0.085, tilt: 0.42, x: 0.14, y: 0.17 });
    const tuft = flames([{ x: 0, y: 0, z: 0, w: 0.17, h: 0.27 }], { gain: 1.35 });
    tuft.position.set(0, 0.23, 0.05);
    h.add(tuft);
    const tail = new THREE.Group();
    tail.position.set(0, -0.17, -0.14);
    [[0, 0.02, -0.05, 0.06], [0.03, 0.08, -0.12, 0.052], [0.08, 0.17, -0.14, 0.045]].forEach(([x, y, z, r]) => {
      const s = fluff(r, r, r, 0x4a2c26, { rim: 0xff8a1a, length: 0.03, seg: 14 });
      s.position.set(x, y, z);
      tail.add(s);
    });
    const tip = flames([{ x: 0, y: 0, z: 0, w: 0.22, h: 0.36 }], { gain: 1.35 });
    tip.position.set(0.11, 0.2, -0.13);
    tail.add(tip);
    g.add(tail);
    rig.tail = tail;
    return SHAPE.flame;
  },
  // Sprout: a mint bunny with leaves growing from its long ears.
  leaf(g, rig) {
    rig.walker = true;
    const h = head(g, rig, { base: 0xbfeaa4, muzzle: 0xfffdf0, rim: 0xe8ffc0, style: { lid: '#bfeaa4', brow: '#4a8a30', irisA: '#0e2a06', irisB: '#4a9a20', nose: '#f07890' } });
    torso(g, 0xbfeaa4, 0xfffdf0, 0xe8ffc0);
    paws(g, rig, 0xe6f8d0, 0xffffff);
    for (const s of [-1, 1]) ear(h, rig, s, { color: 0xbfeaa4, inner: 0xffb0c0, rim: 0xf0ffd0, w: 0.058, h: 0.15, tilt: 0.34, x: 0.09, y: 0.19, leaf: true });
    const flower = new THREE.Group();
    flower.position.set(0.11, 0.215, 0.13);
    for (let i = 0; i < 5; i++) flower.add(mesh(ball(0.03, 0.022, 0.03, 8), std(0xff9ac0, { emissive: 0x501028 }), Math.cos((i / 5) * TAU) * 0.032, 0, Math.sin((i / 5) * TAU) * 0.032));
    flower.add(mesh(ball(0.022, 0.022, 0.022, 8), std(0xffd020, { emissive: 0x806000 }), 0, 0.018, 0));
    flower.rotation.x = 0.6;
    h.add(flower);
    const tail = fluff(0.075, 0.075, 0.075, 0xffffff, { rim: 0xffffff, length: 0.05, seg: 16 });
    tail.position.set(0, -0.14, -0.18);
    g.add(tail);
    rig.tail = tail;
    return SHAPE.leaf;
  },
  // Droplet: a glossy water axolotl with feathery pink gills.
  drop(g, rig) {
    const skin = gloss(0x7fd6ff, { emissive: 0x14589a, emissiveIntensity: 0.45 });
    const h = new THREE.Group();
    h.position.set(0, 0.1, 0.03);
    h.add(mesh(ball(0.3, 0.235, 0.24, 36), skin));
    const f = face({ lid: '#7fd6ff', brow: null, line: '#0c3a6a', irisA: '#061a3a', irisB: '#2c80d8', eyeDx: 108, eyeRx: 52, eyeRy: 62 });
    h.add(facePatch(f, 0.245, (v) => { v.x *= 1.22; v.y *= 0.965; }, 1.9, 1.5));
    g.add(h);
    Object.assign(rig, { head: h, face: f });
    const pink = gloss(0xff8ac0, { emissive: 0x8a1850, emissiveIntensity: 0.5 });
    for (const side of [-1, 1]) {
      [0.55, 0.05, -0.45].forEach((a, i) => {
        const gill = new THREE.Group();
        gill.position.set(side * 0.25, 0.04 + a * 0.12, -0.04);
        gill.rotation.z = -side * (Math.PI / 2 - a);
        gill.add(mesh(new THREE.CylinderGeometry(0.012, 0.026, 0.14, 8).translate(0, 0.07, 0), pink));
        for (let k = 0; k < 4; k++) gill.add(mesh(ball(0.026, 0.026, 0.026, 8), pink, (k % 2 ? 1 : -1) * 0.02 * (k < 3), 0.07 + k * 0.028, 0));
        h.add(gill);
        rig.ears.push({ node: gill, side, tilt: Math.PI / 2 - a, gill: i });
      });
    }
    g.add(mesh(ball(0.15, 0.16, 0.13, 24), skin, 0, -0.14, -0.02), mesh(ball(0.1, 0.11, 0.05, 18), gloss(0xe0f6ff), 0, -0.15, 0.09));
    rig.paws = [[-0.13, 0.08, 1], [0.13, 0.08, 1], [-0.11, -0.03, 0], [0.11, -0.03, 0]].map(([x, z, front]) => {
      const p = new THREE.Group();
      p.position.set(x, -0.23, z);
      p.add(mesh(ball(0.052, 0.035, 0.06, 12), skin));
      for (let k = -1; k <= 1; k++) p.add(mesh(ball(0.018, 0.016, 0.022, 8), skin, k * 0.03, -0.004, 0.055));
      g.add(p);
      return { node: p, x, z, front };
    });
    const tail = new THREE.Group();
    tail.position.set(0, -0.17, -0.13);
    tail.add(mesh(ball(0.05, 0.06, 0.14, 14), skin, 0, 0, -0.1), mesh(ball(0.012, 0.12, 0.17, 14), gloss(0xbfeaff, { transparent: true, opacity: 0.7 }), 0, 0.015, -0.14));
    g.add(tail);
    rig.tail = tail;
    return SHAPE.bubble;
  },
  // Flurry: a penguin chick in a red scarf and a crown of ice.
  frost(g, rig) {
    rig.walker = true;
    const h = head(g, rig, { base: 0x6a86b8, muzzle: 0xf8fbff, rim: 0xbfe0ff, style: { lid: '#f0f6ff', brow: '#6a8ac0', line: '#24406a', irisA: '#0a1c40', irisB: '#3b8ad8' } });
    torso(g, 0x6a86b8, 0xffffff, 0xbfe0ff, 0.18);
    const orange = std(0xffa020, { roughness: 0.35, emissive: 0x582800 });
    const beak = new THREE.Group();
    beak.position.set(0, -0.085, 0.26);
    const up = mesh(new THREE.ConeGeometry(0.058, 0.085, 16).rotateX(Math.PI / 2), orange);
    up.scale.y = 0.55;
    const low = mesh(new THREE.ConeGeometry(0.042, 0.06, 16).rotateX(Math.PI / 2), orange, 0, -0.028, -0.008);
    low.scale.y = 0.4;
    beak.add(up, low);
    h.add(beak);
    rig.beak = low;
    for (const s of [-1, 1]) {
      const flipper = new THREE.Group();
      flipper.position.set(s * 0.16, -0.06, 0);
      const fl = fluff(0.04, 0.12, 0.07, 0x5a76a8, { rim: 0xbfe0ff, length: 0.018, seg: 14 });
      fl.position.y = -0.09;
      flipper.add(fl);
      g.add(flipper);
      rig.ears.push({ node: flipper, side: s, tilt: -0.5, flipper: true });
    }
    rig.paws = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.08, -0.29, 0.07);
      for (let k = -1; k <= 1; k++) { const toe = mesh(ball(0.027, 0.02, 0.06, 10), orange, k * 0.032, 0, 0.012 - Math.abs(k) * 0.012); toe.rotation.y = k * 0.35; p.add(toe); }
      g.add(p);
      return { node: p, x: s * 0.08, z: 0.07, front: 0 };
    });
    const wool = std(0xe02a44, { roughness: 0.95, emissive: 0x30040a });
    g.add(mesh(new THREE.TorusGeometry(0.15, 0.04, 12, 32).rotateX(Math.PI / 2), wool, 0, -0.085, 0.02));
    const end = new THREE.Group();
    end.position.set(0.11, -0.09, 0.14);
    end.add(mesh(new THREE.BoxGeometry(0.065, 0.14, 0.03, 2, 2, 1), wool, 0, -0.07, 0), mesh(ball(0.028, 0.028, 0.028, 8), std(0xffffff), 0, -0.155, 0));
    g.add(end);
    rig.scarf = end;
    const ice = std(0xbfe8ff, { emissive: 0x2a7aff, emissiveIntensity: 0.9, roughness: 0.05, metalness: 0.2, flatShading: true });
    for (let i = -2; i <= 2; i++) {
      const c = mesh(new THREE.OctahedronGeometry(0.04), ice, i * 0.065, 0.275 - Math.abs(i) * 0.028, 0.03);
      c.scale.y = i ? 1.8 : 2.6; c.rotation.z = -i * 0.3;
      h.add(c);
    }
    return SHAPE.snow;
  },
  // Buzzy: a round striped bumblebee with veined wings and dangling legs.
  bee(g, rig) {
    const h = head(g, rig, { base: 0xffc81a, muzzle: 0xfff0b8, rim: 0xfff0a0, length: 0.05, stripes: 0x4a2c0a, style: { lid: '#ffc81a', brow: '#6a4200' } });
    const dark = 0x3a2208;
    const back = fluff(0.175, 0.17, 0.2, (out, v) => out.setHex(Math.sin((v.y - v.z * 0.6) * 44) > 0 ? dark : 0xffc81a), { rim: 0xfff0a0, length: 0.04 });
    back.position.set(0, -0.15, -0.04);
    back.rotation.x = -0.3;
    g.add(back, mesh(new THREE.ConeGeometry(0.028, 0.09, 10).rotateX(-Math.PI / 2 - 0.45), std(dark), 0, -0.2, -0.3));
    const black = std(dark, { roughness: 0.3 });
    for (const s of [-1, 1]) {
      const stalk = new THREE.Group();
      stalk.position.set(s * 0.08, 0.23, 0.05);
      stalk.rotation.z = -s * 0.42;
      stalk.add(mesh(new THREE.CylinderGeometry(0.007, 0.01, 0.15, 6).translate(0, 0.075, 0), black), mesh(ball(0.034, 0.034, 0.034, 10), std(0xffe14a, { emissive: 0xffb400, emissiveIntensity: 1.6 }), 0, 0.165, 0));
      h.add(stalk);
      rig.ears.push({ node: stalk, side: s, tilt: 0.42 });
    }
    rig.paws = [-1, 1].flatMap((s) => [0.07, -0.05].map((z, i) => {
      const p = new THREE.Group();
      p.position.set(s * 0.09, -0.21, z);
      p.add(mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.09, 6).translate(0, -0.045, 0), black), mesh(ball(0.024, 0.02, 0.032, 8), black, 0, -0.095, 0.012));
      g.add(p);
      return { node: p, x: s * 0.09, z, front: i === 0 ? 1 : 0, leg: true };
    }));
    const wing = new THREE.MeshBasicMaterial({ map: wingTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    rig.wings = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.13, 0.07, -0.14);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.31), wing);
      w.position.x = s * 0.23; w.rotation.x = -0.6;
      w.scale.x = s;
      w.renderOrder = 6;
      pivot.add(w);
      g.add(pivot);
      return pivot;
    });
    return SHAPE.glint;
  },
  // Twinkle: a plush star with a halo and a tiny pompom.
  star(g, rig) {
    const geo = new THREE.SphereGeometry(1, 80, 40);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const flat = Math.hypot(v.x, v.y), a = Math.atan2(v.x, v.y);
      // Five soft points around a plump middle.
      const point = Math.pow(0.5 + 0.5 * Math.cos(a * 5), 1.7);
      const r = 0.25 + 0.18 * point * Math.pow(flat, 3);
      p.setXYZ(i, v.x * r, v.y * r, v.z * 0.17 * (1 - 0.3 * point * flat));
    }
    geo.computeVertexNormals();
    paint(geo, (out, q) => out.setHex(0xffd84a).lerp(C(0xfff6c8), sm(q.z, 0.05, 0.15)), (q) => 1 - 0.86 * sm(q.z, 0.08, 0.15) * (1 - sm(Math.hypot(q.x, q.y), 0.17, 0.24)));
    const body = furMesh(geo, { length: 0.028, rim: 0xfff4b0, density: 66, layers: Math.ceil(furQuality.layers * 0.65) });
    const h = new THREE.Group();
    h.add(body);
    const f = face({ lid: '#ffe58a', brow: null, irisA: '#2a1400', irisB: '#c07a10', eyeDx: 82, eyeRx: 50, eyeRy: 62 });
    const patch = facePatch(f, 0.24, (q) => { q.z = q.z * 0.16 + 0.148; q.y -= 0.01; }, 1.9, 1.5);
    patch.material.polygonOffsetFactor = -8;
    patch.scale.set(1.15, 1.15, 1);
    h.add(patch);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd860, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.z = -0.2;
    halo.scale.setScalar(1.15);
    g.add(halo, h);
    Object.assign(rig, { head: h, face: f, halo });
    const pom = new THREE.Group();
    pom.position.set(0, 0.39, 0);
    const puff = fluff(0.05, 0.05, 0.05, 0xff9ac0, { rim: 0xffd0e0, length: 0.03, seg: 12 });
    puff.position.y = 0.05;
    pom.add(puff);
    h.add(pom);
    rig.ears.push({ node: pom, side: 1, tilt: 0 });
    return SHAPE.star;
  },
};

let wingTex = null;
function wingTexture() {
  if (wingTex) return wingTex;
  const c = document.createElement('canvas');
  c.width = 192; c.height = 128;
  const g = c.getContext('2d');
  g.translate(2, 64);
  const grad = g.createLinearGradient(0, -50, 190, 50);
  grad.addColorStop(0, 'rgba(190,230,255,0.75)'); grad.addColorStop(0.5, 'rgba(255,220,250,0.55)'); grad.addColorStop(1, 'rgba(200,255,240,0.7)');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(40, -74, 190, -74, 186, -8); g.bezierCurveTo(184, 50, 70, 56, 0, 0); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 3; g.stroke();
  g.lineWidth = 1.6;
  for (const [x, y] of [[150, -40], [176, -10], [150, 20], [100, 30]]) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(x * 0.5, y * 0.2, x, y); g.stroke(); }
  wingTex = new THREE.CanvasTexture(c);
  wingTex.colorSpace = THREE.SRGBColorSpace;
  wingTex.userData.shared = true;
  return wingTex;
}

export class Spirit {
  constructor(scene, vfx, id) {
    this.scene = scene;
    this.vfx = vfx;
    this.id = id;
    this.element = SPIRITS[id].element;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.rig = { ears: [], paws: [], walker: false };
    this.shape = BUILD[id](this.body, this.rig);
    this.face = this.rig.face;
    this.shadow = blobShadow(0.32, 0.4);
    this.root.add(this.body, this.shadow);
    scene.add(this.root);
    this.phase = rand(0, 10);
    this.sq = new Spring(1, 220, 10);
    this.lag = new Spring(0, 110, 7);
    this.side = new Spring(0, 90, 7);
    this.spin = 0;
    this.spawnT = 0;
    this.size = 1.45;
    this.height = this.rig.walker ? 0.44 : 1.15;
    this.hop = 0;
    this.hopT = 0;
    this.wait = rand(2, 5);
    this.act = null;
    this.actT = 0;
    this.love = 0;
    this.placed = false;
    this.lastY = this.height;
  }

  get position() { return this.root.position; }

  cast() { this.spin = 1; this.sq.x = 1.5; this.face.react('happy', 1); }
  cheer() { this.spin = 1; this.hopT = 1; this.face.react('wheee', 1.2); }

  // A tap on the pet: it bounces, beams and sends hearts.
  tickle() {
    this.start('love');
    this.sq.x = 1.45;
    this.hopT = 1;
    this.hearts(12);
  }

  hearts(n) {
    const p = this.root.position;
    for (let i = 0; i < n; i++) this.vfx.add.emit({ x: p.x + rand(-0.3, 0.3), y: this.body.position.y + rand(0, 0.35), z: p.z + 0.2, vx: rand(-0.5, 0.5), vy: rand(0.6, 1.5), life: rand(0.7, 1.3), s0: rand(0.13, 0.24), s1: 0.06, color: 0xff5a8a, boost: 1.8, drag: 1.2, shape: SHAPE.heart, delay: i * 0.05 });
  }

  start(act) {
    this.act = act;
    this.actT = { nap: 3.4, love: 1.8, wiggle: 1.4, spin: 1, hop: 0.9 }[act];
    if (act === 'nap') this.face.react('asleep', this.actT);
    if (act === 'love') { this.face.react('happy', this.actT); this.hearts(5); }
    if (act === 'wiggle') this.face.react('wheee', this.actT);
    if (act === 'spin') { this.spin = 1; this.face.react('happy', 1); }
    if (act === 'hop') this.hopT = 1;
  }

  // Stays beside `anchor`, drifting lazily so it trails behind fast moves.
  update(dt, time, anchor, side = -1) {
    const t = time + this.phase, rig = this.rig;
    this.spawnT += dt;
    if (this.act && (this.actT -= dt) <= 0) this.act = null;
    if (!this.act && (this.wait -= dt) <= 0) {
      this.wait = rand(3, 7);
      const acts = ['wiggle', 'spin', 'hop', 'love', 'nap'];
      this.start(acts[Math.floor(Math.random() * acts.length)]);
    }
    this.love = damp(this.love, this.act === 'love' ? 1 : 0, 6, dt);
    const gap = 1.55 - this.love * 0.35 + Math.sin(t * 0.9) * 0.14;
    const x = anchor.x + side * gap, z = anchor.z + 0.75 + this.love * 0.35 + Math.cos(t * 1.3) * 0.16;
    if (!this.placed) { this.root.position.set(x, 0, z); this.placed = true; }
    const prevX = this.root.position.x, prevZ = this.root.position.z;
    this.root.position.x = damp(this.root.position.x, x, 3.5, dt);
    this.root.position.z = damp(this.root.position.z, z, 3.5, dt);
    const vx = dt > 0 ? (this.root.position.x - prevX) / dt : 0, vz = dt > 0 ? (this.root.position.z - prevZ) / dt : 0;
    const speed = Math.hypot(vx, vz);

    // Walkers hop to keep up; fliers bob in the air.
    if (rig.walker) {
      if (speed > 0.5 && this.hopT <= 0) this.hopT = 1;
      const before = this.hopT;
      this.hopT = Math.max(0, this.hopT - dt * 2.6);
      this.hop = Math.sin((1 - this.hopT) * Math.PI) * (this.hopT > 0 ? 0.34 : 0);
      if (before > 0 && this.hopT === 0) this.sq.x = 0.72;
    } else {
      this.hop = Math.sin(t * 2.4) * 0.13 + (this.hopT > 0 ? Math.sin(this.hopT * Math.PI) * 0.3 : 0);
      this.hopT = Math.max(0, this.hopT - dt * 2);
    }
    const y = this.height + this.hop;
    this.body.position.y = y;
    const vy = dt > 0 ? (y - this.lastY) / dt : 0;
    this.lastY = y;

    this.spin = Math.max(0, this.spin - dt * 1.7);
    const toFox = clamp(Math.atan2(anchor.x - this.root.position.x, anchor.z - this.root.position.z + 2.4), -0.75, 0.75);
    this.yaw = damp(this.yaw ?? toFox, speed > 1.5 ? clamp(Math.atan2(vx, vz), -1.3, 1.3) : toFox, 6, dt);
    const wig = this.act === 'wiggle' ? Math.sin(t * 17) : 0;
    this.body.rotation.y = (this.spin > 0 ? (1 - this.spin ** 2) * TAU * 2 : 0) + this.yaw + wig * 0.35;
    this.body.rotation.x = -0.24;
    this.body.rotation.z = clamp(-vx * 0.1, -0.45, 0.45) + wig * 0.14;

    const nap = this.act === 'nap';
    const breath = Math.sin(t * (nap ? 2 : 4)) * (nap ? 0.05 : 0.02);
    const s = clamp(this.sq.update(dt), 0.6, 1.6) + breath;
    const sc = this.size * elasticOut(clamp(this.spawnT / 0.8, 0, 1));
    this.body.scale.set(sc / Math.sqrt(s), sc * s, sc / Math.sqrt(s));
    this.shadow.material.opacity = 0.42 * (1 - Math.min(0.6, Math.max(0, y - 0.45) * 0.5));
    this.shadow.scale.setScalar(sc * (1 - Math.min(0.4, Math.max(0, this.hop) * 0.5)));

    // Head tilts curiously; ears, gills and antennae lag behind every jolt.
    const lag = (this.lag.target = clamp(-vy * 0.12 - speed * 0.04, -0.6, 0.6), this.lag.update(dt));
    const sway = (this.side.target = clamp(vx * 0.1, -0.5, 0.5), this.side.update(dt));
    if (rig.head) {
      rig.head.rotation.z = Math.sin(t * 0.55) ** 7 * 0.24 + (this.love * -side) * 0.2 + sway * 0.3;
      rig.head.rotation.x = nap ? 0.3 : Math.sin(t * 1.7) * 0.04 + lag * 0.15;
    }
    rig.ears.forEach((e) => {
      const flap = e.flipper ? Math.sin(t * (this.act || speed > 1 ? 16 : 3)) * (this.act || speed > 1 ? 0.55 : 0.08) + Math.max(0, this.hop) * 1.8 : Math.sin(t * 3 + (e.gill || 0) * 1.3 + e.side) * (e.gill !== undefined ? 0.14 : 0.05) + lag * 0.7;
      e.node.rotation.z = -e.side * (e.tilt + (e.flipper ? -flap : flap)) + sway * 0.5 - (nap && !e.flipper ? e.side * 0.35 : 0);
    });
    rig.paws.forEach((p, i) => {
      const excited = this.act === 'love' || this.act === 'wiggle' || this.spin > 0;
      const wave = p.front && excited ? Math.abs(Math.sin(t * 11 + i)) : 0;
      if (p.leg) p.node.rotation.set(Math.sin(t * 4 + i) * 0.2 - lag * 0.8, 0, sway * 0.6);
      else {
        p.node.position.y = (p.front ? -0.26 : -0.27) + wave * 0.09 + (rig.walker ? this.hop * (p.front ? 0.12 : -0.06) : Math.sin(t * 3 + i) * 0.012);
        p.node.position.z = p.z + wave * 0.05;
        p.node.rotation.x = rig.walker ? -this.hop * 1.3 * (p.front ? 1 : -1) : 0;
      }
    });
    if (rig.tail) {
      rig.tail.rotation.y = Math.sin(t * (this.act === 'love' || this.act === 'wiggle' ? 16 : 3.5)) * (this.act ? 0.55 : 0.25) - sway;
      rig.tail.rotation.x = lag * 0.6;
    }
    if (rig.scarf) rig.scarf.rotation.set(-lag * 0.9, 0, Math.sin(t * 3) * 0.1 - sway * 1.4);
    if (rig.beak) rig.beak.rotation.x = this.act === 'love' || this.act === 'wiggle' ? Math.abs(Math.sin(t * 10)) * 0.5 : 0;
    rig.wings?.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.3 + Math.sin(t * (nap ? 14 : 48)) * 0.55); });
    if (rig.halo) rig.halo.material.opacity = 0.45 + Math.sin(t * 3) * 0.14;

    this.face.look.x = clamp(toFox * 1.2 + Math.sin(t * 0.7) * 0.3, -1, 1);
    this.face.look.y = Math.sin(t * 0.43) * 0.3;
    this.face.update(dt);
    if (dt > 0 && this.root.visible) {
      const p = this.root.position;
      if (nap && Math.random() < dt * 1.6) this.vfx.add.emit({ x: p.x + 0.25, y: y + 0.35, z: p.z, vx: rand(0.2, 0.5), vy: rand(0.4, 0.8), life: 1.4, s0: 0.08, s1: 0.2, color: 0xbfd8ff, boost: 1.6, shape: SHAPE.bubble });
      if (Math.random() < dt * 4) {
        const el = ELEMENTS[this.element];
        this.vfx.add.emit({ x: p.x + rand(-0.3, 0.3), y: y + rand(-0.3, 0.3), z: p.z + rand(-0.3, 0.2), vy: rand(-0.3, 0.5), life: rand(0.4, 0.8), s0: rand(0.08, 0.17), s1: 0.02, color: el.mid, boost: 2.2, shape: this.shape, spin: rand(-4, 4) });
      }
    }
  }

  setVisible(v) { this.root.visible = v; }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((m) => {
      if (!m.isSprite) m.geometry?.dispose();
      if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); }
    });
    this.face.texture.dispose();
  }
}
