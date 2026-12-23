// Funny headwear for the fox. Each hat sits between the ears in head space (head radius 0.5)
// and may animate: pom-poms swing, the propeller spins up in flight.
import * as THREE from 'three';
import { TAU, Spring } from '../core/math.js';
import { starTexture } from '../gfx/textures.js';
import { paint, furMesh, furQuality } from './fur.js';

export const HATS = {
  santa: { price: 600, color: '#e0283a' },
  flowers: { price: 400, color: '#ff7ab0' },
  pot: { price: 700, color: '#8fa0b8' },
  propeller: { price: 900, color: '#2a9ae0' },
  frog: { price: 1200, color: '#4ac850' },
  wizard: { price: 2000, color: '#6a3ad8' },
  crown: { price: 3500, color: '#ffc020' },
  // Earned on the Keeper's path, never sold.
  earmuffs: { rank: 5, color: '#6fd0ff' },
  antlers: { rank: 12, color: '#b0784a' },
  // Won at the end of the New Year event.
  garland: { event: true, color: '#2a9a5a' },
};
export const holidaySeason = () => { const m = new Date().getMonth(); return m === 11 || m === 0; };

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
const gold = () => std(0xffc848, { metalness: 0.85, roughness: 0.25, emissive: 0x4a2c00 });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const ball = (r) => new THREE.SphereGeometry(r, 18, 14);

// Fur for soft trims: velvet (very short) or fluffy (long).
function plush(geo, color, { length = 0.03, density = 58, rim = 0xffffff, rimPower = 0.35 } = {}) {
  paint(geo, (out) => out.setHex(color));
  return furMesh(geo, { length, density, rim, rimPower, layers: Math.ceil(furQuality.layers * 0.6) });
}

// A floppy cloth cone: rings swept along a curve that is rebuilt every frame, so the tip
// bends, droops and swings like fabric.
export function softCone({ r0, r1, color, rim, points, wrinkle = 0.06 }) {
  const R = 22, S = 30;
  const geo = new THREE.CylinderGeometry(1, 1, 1, S, R, true);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const at = new THREE.Vector3(), tan = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(0, 0, 1);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const shape = () => {
    for (let j = 0; j <= R; j++) {
      const u = j / R;
      curve.getPoint(u, at);
      curve.getTangent(u, tan);
      n.crossVectors(side, tan).normalize();
      b.crossVectors(tan, n).normalize();
      const radius = r1 + (r0 - r1) * Math.pow(1 - u, 1.25);
      for (let i = 0; i <= S; i++) {
        const a = (i / S) * TAU, c = Math.cos(a), q = Math.sin(a);
        const fold = 1 + Math.sin(u * 17 + a * 2) * wrinkle * Math.sin(u * Math.PI);
        const k = j * (S + 1) + i;
        pos.setXYZ(k, at.x + (n.x * c + b.x * q) * radius * fold, at.y + (n.y * c + b.y * q) * radius * fold, at.z + (n.z * c + b.z * q) * radius * fold);
        nor.setXYZ(k, n.x * c + b.x * q, n.y * c + b.y * q, n.z * c + b.z * q);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  shape();
  const mesh = plush(geo, color, { length: 0.014, density: 80, rim, rimPower: 0.5 });
  mesh.material.side = THREE.DoubleSide;
  return { mesh, curve, shape, tip: curve.points[curve.points.length - 1] };
}

const BUILD = {
  santa(g) {
    // Small and pushed back: seen from above in battle it must not hide the face.
    g.position.set(0.02, 0.4, -0.1);
    g.rotation.set(-0.42, 0, -0.16);
    g.scale.setScalar(0.78);
    const rest = [[0, 0, 0], [0.01, 0.2, -0.01], [0.13, 0.36, -0.04], [0.32, 0.33, -0.04], [0.43, 0.14, -0.02]];
    const cap = softCone({ r0: 0.245, r1: 0.04, color: 0xc0061e, rim: 0x98101c, points: rest });
    g.add(cap.mesh);
    const trim = plush(new THREE.TorusGeometry(0.248, 0.062, 16, 48).rotateX(Math.PI / 2), 0xf4f6ff, { length: 0.042, density: 46, rim: 0xcfe0ff });
    trim.position.y = 0.015;
    const pom = plush(new THREE.SphereGeometry(0.078, 22, 16), 0xf8faff, { length: 0.062, density: 40, rim: 0xcfe0ff });
    g.add(trim, pom);
    const swing = new Spring(0, 55, 4.5), droop = new Spring(0, 70, 5);
    g.userData.update = (dt, t, speed, lean) => {
      swing.target = -lean * 0.45 + Math.sin(t * 1.9) * 0.025;
      droop.target = -Math.min(0.12, speed * 0.008);
      const x = swing.update(dt), y = droop.update(dt);
      for (let k = 2; k < rest.length; k++) {
        const w = (k - 1) / (rest.length - 2);
        cap.curve.points[k].set(rest[k][0] + x * w * w, rest[k][1] - y * w + Math.abs(x) * w * 0.15, rest[k][2]);
      }
      cap.shape();
      pom.position.copy(cap.tip);
    };
    g.userData.update(1 / 60, 0, 0, 0);
    g.userData.kick = () => { swing.kick(2.4); droop.kick(-1.2); };
  },
  flowers(g) {
    g.position.set(0, 0.36, 0.01);
    g.rotation.x = -0.14;
    add(g, new THREE.TorusGeometry(0.29, 0.032, 8, 40).rotateX(Math.PI / 2), std(0x3aa84a));
    const colors = [0xff7ab0, 0xfff0a0, 0x9fd8ff, 0xffffff, 0xd09aff];
    const petal = ball(0.052);
    const heads = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, f = new THREE.Group();
      f.position.set(Math.sin(a) * 0.29, 0.03, Math.cos(a) * 0.29);
      const mat = std(colors[i % 5], { emissive: new THREE.Color(colors[i % 5]).multiplyScalar(0.18) });
      for (let k = 0; k < 5; k++) add(f, petal, mat, Math.cos((k / 5) * TAU) * 0.055, 0.01, Math.sin((k / 5) * TAU) * 0.055).scale.y = 0.55;
      add(f, ball(0.034), std(0xffc020, { emissive: 0x805000 }), 0, 0.035, 0);
      f.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      g.add(f);
      heads.push(f);
    }
    g.userData.update = (dt, t) => heads.forEach((f, i) => f.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.08));
  },
  pot(g) {
    const steel = std(0xaab8cc, { metalness: 0.85, roughness: 0.3 });
    g.position.set(0.03, 0.43, 0.02);
    g.rotation.set(-0.08, 0, -0.22);
    add(g, new THREE.CylinderGeometry(0.27, 0.3, 0.27, 32), steel, 0, 0.11, 0);
    add(g, new THREE.TorusGeometry(0.3, 0.03, 10, 40).rotateX(Math.PI / 2), steel, 0, -0.02, 0);
    add(g, ball(0.05), std(0x30303a), 0, 0.27, 0);
    add(g, new THREE.BoxGeometry(0.34, 0.05, 0.08), std(0x30303a), 0.42, 0.1, 0);
    const wobble = new Spring(0, 130, 6);
    g.userData.update = (dt) => { g.rotation.z = -0.22 + wobble.update(dt); };
    g.userData.kick = () => wobble.kick(5);
  },
  propeller(g) {
    g.position.set(0, 0.36, 0);
    const parts = [0xe0283a, 0xffc020, 0x2a9ae0, 0x3ac860];
    parts.forEach((c, i) => add(g, new THREE.SphereGeometry(0.29, 10, 10, (i / 4) * TAU, TAU / 4, 0, Math.PI / 2), std(c), 0, 0, 0).scale.y = 0.72);
    add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), gold(), 0, 0.27, 0);
    const rotor = new THREE.Group();
    rotor.position.y = 0.35;
    g.add(rotor);
    add(rotor, ball(0.04), gold());
    const blade = ball(0.13);
    for (const s of [-1, 1]) add(rotor, blade, std(s > 0 ? 0xe0283a : 0x2a9ae0), s * 0.15, 0, 0).scale.set(1.25, 0.12, 0.45);
    g.userData.update = (dt, t, speed) => { rotor.rotation.y += dt * (5 + speed * 2.4); };
  },
  frog(g) {
    const green = std(0x4ac850, { roughness: 0.65 });
    g.position.set(0, 0.34, -0.01);
    add(g, new THREE.SphereGeometry(0.34, 28, 14, 0, TAU, 0, Math.PI * 0.5), green).scale.set(1.05, 0.68, 1);
    const pupils = [];
    for (const s of [-1, 1]) {
      add(g, ball(0.11), green, s * 0.15, 0.22, 0.1);
      add(g, ball(0.082), std(0xffffff, { roughness: 0.2, emissive: 0x404040 }), s * 0.15, 0.235, 0.17);
      pupils.push(add(g, ball(0.038), std(0x101010, { roughness: 0.1 }), s * 0.15, 0.235, 0.247));
    }
    // Googly eyes wander on their own.
    g.userData.update = (dt, t) => pupils.forEach((p, i) => {
      p.position.x = (i ? 0.15 : -0.15) + Math.sin(t * (2.1 + i)) * 0.025;
      p.position.y = 0.235 + Math.cos(t * (2.7 - i)) * 0.022;
    });
  },
  wizard(g) {
    g.position.set(0.03, 0.39, 0);
    g.rotation.z = -0.14;
    const rest = [[0, 0, 0], [0, 0.22, 0], [0.03, 0.43, -0.03], [0.16, 0.56, -0.05], [0.3, 0.5, -0.05]];
    const cone = softCone({ r0: 0.23, r1: 0.012, color: 0x3c1c9c, rim: 0x6a48d0, points: rest, wrinkle: 0.05 });
    g.add(cone.mesh);
    const brim = plush(new THREE.TorusGeometry(0.31, 0.075, 12, 48).rotateX(Math.PI / 2).scale(1, 0.34, 1), 0x32148a, { length: 0.012, density: 80, rim: 0x6a48d0 });
    g.add(brim);
    add(g, new THREE.TorusGeometry(0.228, 0.028, 10, 40).rotateX(Math.PI / 2), gold(), 0, 0.055, 0);
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), transparent: true, depthWrite: false }));
    g.add(star);
    const sway = new Spring(0, 60, 4);
    g.userData.update = (dt, t, speed, lean) => {
      sway.target = -lean * 0.4 + Math.sin(t * 1.9) * 0.04;
      const x = sway.update(dt);
      for (let k = 2; k < rest.length; k++) cone.curve.points[k].x = rest[k][0] + x * ((k - 1) / 3) ** 2;
      cone.shape();
      star.position.copy(cone.tip);
      star.scale.setScalar(0.19 + Math.sin(t * 6) * 0.035);
      star.material.rotation = t * 2;
    };
    g.userData.update(1 / 60, 0, 0, 0);
    g.userData.kick = () => sway.kick(2.5);
  },
  earmuffs(g) {
    g.position.set(0, 0.2, -0.02);
    const band = add(g, new THREE.TorusGeometry(0.42, 0.028, 10, 48, Math.PI), std(0x2a6ac0, { roughness: 0.3, metalness: 0.4 }), 0, 0, 0);
    band.scale.set(1.04, 0.92, 1);
    const muffs = [-1, 1].map((s) => {
      const m = plush(new THREE.SphereGeometry(0.13, 22, 16).scale(0.75, 1, 1), 0x7fd8ff, { length: 0.07, density: 36, rim: 0xffffff });
      m.position.set(s * 0.44, -0.04, 0.02);
      g.add(m);
      return m;
    });
    g.userData.update = (dt, t, speed) => muffs.forEach((m, i) => m.scale.setScalar(1 + Math.sin(t * 4 + i * 2) * 0.02 + Math.min(0.12, speed * 0.008)));
  },
  antlers(g) {
    g.position.set(0, 0.34, -0.02);
    const horn = (len, r) => new THREE.CapsuleGeometry(r, len, 6, 12).translate(0, len / 2, 0);
    const bells = [];
    for (const s of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(s * 0.13, 0.04, 0);
      a.rotation.z = -s * 0.42;
      const main = plush(horn(0.26, 0.036), 0xa06838, { length: 0.012, density: 90, rim: 0xffd0a0 });
      a.add(main);
      for (const [y, ang, len] of [[0.11, 0.95, 0.11], [0.2, -0.8, 0.09]]) {
        const tine = plush(horn(len, 0.027), 0xa06838, { length: 0.01, density: 90, rim: 0xffd0a0 });
        tine.position.y = y;
        tine.rotation.z = -s * ang;
        a.add(tine);
      }
      const bell = add(a, ball(0.045), gold(), s * 0.07, 0.1, 0.04);
      bells.push(bell);
      g.add(a);
    }
    const jingle = new Spring(0, 90, 4);
    g.userData.update = (dt, t) => { const x = jingle.update(dt); bells.forEach((b, i) => { b.position.y = 0.1 + Math.sin(t * 3 + i * 2) * 0.012 + Math.abs(x) * 0.03; }); };
    g.userData.kick = () => jingle.kick(8);
  },
  garland(g) {
    g.position.set(0, 0.34, 0);
    g.rotation.z = -0.06;
    const leaf = std(0x1f7a44, { roughness: 0.8, emissive: 0x04200e });
    const ring = new THREE.TorusGeometry(0.31, 0.045, 10, 48).rotateX(Math.PI / 2);
    add(g, ring, leaf, 0, 0.02, 0);
    const needle = new THREE.ConeGeometry(0.034, 0.13, 7);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU, n = add(g, needle, leaf, Math.sin(a) * 0.32, 0.03 + (i % 2) * 0.03, Math.cos(a) * 0.32);
      n.rotation.set(Math.cos(a) * 1.3, 0, -Math.sin(a) * 1.3 + (i % 2 ? 0.5 : -0.5));
    }
    const colors = [0xff3b5c, 0xffd23a, 0x3fd8ff, 0x7dff8a, 0xc88cff];
    const bulbs = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU + 0.2, c = colors[i % 5];
      return add(g, ball(0.045), new THREE.MeshBasicMaterial({ color: c }), Math.sin(a) * 0.33, 0.06 + Math.sin(i * 2.4) * 0.02, Math.cos(a) * 0.33);
    });
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), color: 0xffe27a, transparent: true, depthWrite: false }));
    star.position.set(0, 0.17, 0.32);
    g.add(star);
    g.userData.update = (dt, t) => {
      bulbs.forEach((b, i) => b.material.color.setHex(colors[i % 5]).multiplyScalar(1.1 + Math.max(0, Math.sin(t * 3.2 + i * 1.9)) * 2));
      star.scale.setScalar(0.22 + Math.sin(t * 4) * 0.03);
      star.material.rotation = t * 0.8;
    };
  },
  crown(g) {
    const metal = gold();
    g.position.set(0.01, 0.4, 0.02);
    g.rotation.z = -0.1;
    add(g, new THREE.CylinderGeometry(0.24, 0.22, 0.12, 30, 1, true), metal, 0, 0.06, 0).material.side = THREE.DoubleSide;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      add(g, new THREE.ConeGeometry(0.058, 0.17, 8), metal, Math.sin(a) * 0.23, 0.19, Math.cos(a) * 0.23);
      add(g, ball(0.026), metal, Math.sin(a) * 0.23, 0.29, Math.cos(a) * 0.23);
    }
    const gems = [0xff3060, 0x30d0ff, 0x50ff90].map((c, i) => add(g, new THREE.OctahedronGeometry(0.045), std(c, { emissive: c, emissiveIntensity: 0.9, roughness: 0.1 }), (i - 1) * 0.12, 0.06, 0.235 - Math.abs(i - 1) * 0.035));
    g.userData.update = (dt, t) => gems.forEach((m, i) => { m.rotation.y = t * 3 + i; });
  },
};

export function makeHat(id) {
  if (!BUILD[id]) return null;
  const g = new THREE.Group();
  BUILD[id](g);
  // Big and slightly oversized reads better on a phone and clears the fur.
  g.scale.setScalar(id === 'earmuffs' ? 1.12 : 1.3);
  g.position.y += 0.07;
  return g;
}
