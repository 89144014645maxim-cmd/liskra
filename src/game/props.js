// Things lying on the battlefield that react to being hit: bouncy mushrooms, breakable
// pots and presents, powder kegs, snowmen, ice slicks, portals, a golden beetle, and the
// physical coins that spill out of them.
import * as THREE from 'three';
import { TAU, rand, clamp, pick, backOut, Spring } from '../core/math.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { BOUNDS } from '../world/world.js';
import { model, modelSize, PAINT } from '../world/models.js';
import { SHAPE, blobShadow, glowTexture } from '../gfx/textures.js';
import { sfx, buzz } from '../core/audio.js';
import { save } from '../core/save.js';
import { lookOf } from './data.js';
import { Face, facePatch } from '../actors/face.js';
import { t } from '../core/i18n.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; g.add(m); return m; };

// A little face for a thing. It watches the fox and panics when she gets close.
function alive(g, mood, style, radius, deform, spanX, spanY, y) {
  const face = new Face({ size: 256, eyeY: 200, eyeDx: 104, eyeRx: 78, eyeRy: 92, mouthY: 384, nose: null, irisA: '#1a0a06', irisB: '#7a3a1a', line: '#2a0e08', ...style });
  face.mood = mood;
  const patch = facePatch(face, radius, deform, spanX, spanY);
  patch.position.y = y;
  g.add(patch);
  return { face, calm: mood };
}
// Bends the face patch onto an upright tub whose radius grows from `low` to `high`.
const around = (low, high, half) => (v) => { const k = (low + (high - low) * Math.min(1, Math.max(0, v.y / half / 2 + 0.5))) / Math.hypot(v.x, v.z); v.x *= k; v.z *= k; };

const LAYOUT = [
  ['bumper', 'bumper', 'crate', 'crate'],
  ['ice', 'snowman', 'snowman', 'crate'],
  ['keg', 'keg', 'crate', 'bumper'],
  ['portals', 'bumper', 'crate', 'crate'],
  ['ice', 'portals', 'keg', 'crate'],
];
const CRATE_LOOK = [[0xc8683c, 0x8ad04a], [0xe0405a, 0xffffff], [0x9a6232, 0xffc040], [0xd8a830, 0xc48cff], [0x2a9a8a, 0xff6a8a]];

const MAKE = {
  // Fireflies locked up: three shots' worth of rams and the cage falls apart.
  cage(g) {
    const gold = std(0xffc24a, { metalness: 0.75, roughness: 0.3, emissive: 0x4a2a00 });
    add(g, new THREE.CylinderGeometry(0.5, 0.56, 0.14, 24), std(0x5a3a78, { roughness: 0.6 }), 0, 0.07, 0);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; add(g, new THREE.CylinderGeometry(0.032, 0.032, 0.86, 6), gold, Math.cos(a) * 0.44, 0.56, Math.sin(a) * 0.44); }
    add(g, new THREE.TorusGeometry(0.45, 0.055, 8, 32).rotateX(Math.PI / 2), gold, 0, 0.99, 0);
    add(g, new THREE.SphereGeometry(0.45, 9, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffc24a, metalness: 0.75, roughness: 0.3, wireframe: true }), 0, 0.99, 0).scale.y = 0.65;
    add(g, new THREE.TorusGeometry(0.11, 0.035, 8, 20), gold, 0, 1.36, 0);
    const flies = [0, 1, 2].map(() => add(g, new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff27a).multiplyScalar(2.6) }), 0, 0.55, 0));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe070, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = 0.55; halo.scale.setScalar(1.5); g.add(halo);
    return { radius: 0.52, solid: true, heavy: true, life: 3, struck: -1, flies };
  },
  // A lamp of the workshop: cold until the fox brushes it.
  lamp(g) {
    const brass = std(0xc8a050, { metalness: 0.8, roughness: 0.3 });
    add(g, new THREE.CylinderGeometry(0.3, 0.36, 0.16, 20), brass, 0, 0.08, 0);
    add(g, new THREE.CylinderGeometry(0.07, 0.09, 0.8, 10), brass, 0, 0.55, 0);
    const glass = std(0x6a6a90, { roughness: 0.15, emissive: 0x101030 });
    add(g, new THREE.SphereGeometry(0.34, 24, 18), glass, 0, 1.2, 0);
    add(g, new THREE.ConeGeometry(0.3, 0.26, 20), brass, 0, 1.6, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd45a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = 1.2; halo.scale.setScalar(2.2); halo.visible = false; g.add(halo);
    // A beckoning ring on the floor marks a lamp that still waits.
    const hint = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.76, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6af0ff).multiplyScalar(1.8), transparent: true, opacity: 0.85, depthWrite: false }));
    hint.position.y = 0.05; g.add(hint);
    g.children.forEach((c) => { if (c !== hint) { c.position.multiplyScalar(1.3); c.scale.multiplyScalar(1.3); } });
    const info = { radius: 0.66, solid: true, on: false };
    info.lit = function (on) { this.on = on; halo.visible = on; hint.visible = !on; glass.color.set(on ? 0xfff2b0 : 0x6a6a90); glass.emissive.set(on ? 0xffa820 : 0x101030); glass.emissiveIntensity = on ? 1.8 : 1; };
    return info;
  },
  // The brazier at the end of the cord.
  fuse(g) {
    const gold = std(0xffc24a, { metalness: 0.8, roughness: 0.3, emissive: 0x4a2a00 });
    add(g, new THREE.CylinderGeometry(0.18, 0.3, 0.5, 16), gold, 0, 0.25, 0);
    add(g, new THREE.CylinderGeometry(0.46, 0.24, 0.3, 20), gold, 0, 0.64, 0);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff8a20, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.y = 1.05; flame.scale.setScalar(1.6); g.add(flame);
    return { radius: 0.55, solid: true, lit: (on) => { flame.visible = on; } };
  },
  // A rocket in a striped tub, waiting for the cord to burn down to it.
  firework(g) {
    const color = pick([0xff4a6a, 0x4ac8ff, 0xffa030, 0xb070ff, 0x3ae0b0]);
    add(g, new THREE.CylinderGeometry(0.28, 0.24, 0.34, 18), std(color, { roughness: 0.35 }), 0, 0.17, 0);
    add(g, new THREE.TorusGeometry(0.27, 0.035, 8, 24).rotateX(Math.PI / 2), std(0xfff4e0), 0, 0.3, 0);
    add(g, new THREE.CylinderGeometry(0.13, 0.13, 0.5, 14), std(0xfff4e0, { roughness: 0.4 }), 0, 0.55, 0);
    add(g, new THREE.ConeGeometry(0.19, 0.32, 16), std(color, { roughness: 0.3, emissive: color, emissiveIntensity: 0.3 }), 0, 0.96, 0);
    return { radius: 0.36 };
  },
  // Part of the level itself: a boulder, a toy block, or a broken column among the ruins.
  rock(g, biome, radius) {
    if (biome === 'toy') {
      const color = pick([0xe8485a, 0x3a9ae8, 0xf0a830, 0x50b860, 0x9a68d8]);
      const side = radius * 1.55;
      add(g, new THREE.BoxGeometry(side, side, side), std(color, { roughness: 0.4 }), 0, side / 2, 0);
      const trim = std(0xfff4dc, { roughness: 0.5 });
      for (const y of [0.06, side - 0.02]) for (const s of [-1, 1]) {
        add(g, new THREE.BoxGeometry(side + 0.06, 0.09, 0.09), trim, 0, y, s * side / 2);
        add(g, new THREE.BoxGeometry(0.09, 0.09, side + 0.06), trim, s * side / 2, y, 0);
      }
      add(g, new THREE.CylinderGeometry(radius * 0.4, radius * 0.4, 0.06, 5), trim, 0, side + 0.03, 0);
      return { radius, solid: true, heavy: true };
    }
    if (biome === 3) { // a broken marble column among the ruins
      const marble = std(0xcfc6ee, { roughness: 0.3, metalness: 0.15 });
      add(g, new THREE.CylinderGeometry(radius * 0.7, radius * 0.76, 1.05, 16), marble, 0, 0.62, 0).receiveShadow = true;
      add(g, new THREE.CylinderGeometry(radius * 0.92, radius * 0.96, 0.2, 16), marble, 0, 0.1, 0);
      add(g, new THREE.CylinderGeometry(radius * 0.86, radius * 0.7, 0.16, 16), marble, 0, 1.2, 0);
      add(g, new THREE.TorusGeometry(radius * 0.74, 0.055, 8, 32).rotateX(Math.PI / 2), std(0xffc85a, { roughness: 0.25, metalness: 0.9, emissive: 0x3a2400 }), 0, 1.06, 0);
    } else {
      const [w] = modelSize('rock_single_C');
      const m = add(g, model('rock_single_C', PAINT[biome], biome), std(0xffffff, { vertexColors: true, roughness: 0.75 }));
      m.receiveShadow = true;
      const across = (radius * 2.15) / w;
      m.scale.set(across, across * 1.25, across);
      m.rotation.y = radius * 37;
    }
    // A stone ring around the foot shows exactly where the fox will bounce.
    add(g, new THREE.TorusGeometry(radius, 0.07, 8, 36).rotateX(Math.PI / 2), std([0xd8d0b0, 0xe8f6ff, 0xc89878, 0xb8a8e8, 0xc8e0f0][biome], { roughness: 0.8 }), 0, 0.05, 0);
    return { radius, solid: true, heavy: true };
  },
  bumper(g, biome) {
    const cap = [0xff4a6a, 0x4ac8ff, 0xffa030, 0xb070ff, 0x3ae0b0][biome];
    add(g, new THREE.CylinderGeometry(0.26, 0.34, 0.45, 20), std(0xfff0d8), 0, 0.22, 0);
    const top = add(g, new THREE.SphereGeometry(0.56, 32, 18, 0, TAU, 0, Math.PI * 0.52), std(cap, { roughness: 0.2, emissive: new THREE.Color(cap).multiplyScalar(0.28) }), 0, 0.4, 0);
    top.scale.y = 0.72;
    for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.075, 10, 8), std(0xffffff, { emissive: 0x444444 }), Math.cos(i) * 0.33, 0.68 - (i % 2) * 0.07, Math.sin(i) * 0.33);
    add(g, new THREE.TorusGeometry(0.55, 0.05, 8, 32).rotateX(Math.PI / 2), std(0xffffff, { emissive: 0x555555 }), 0, 0.4, 0);
    // Dozing until somebody bumps into it.
    const face = new Face({ size: 256, eyeY: 226, eyeDx: 86, eyeRx: 46, eyeRy: 52, mouthY: 352, nose: null, brow: null, irisA: '#2a0a10', irisB: '#a0344a', lid: `#${cap.toString(16).padStart(6, '0')}`, line: '#3a0a14' });
    face.mood = 'asleep';
    const patch = facePatch(face, 0.575, (v) => { v.y *= 0.72; }, 1.7, 1.15, -0.42);
    patch.position.y = 0.4;
    g.add(patch);
    return { radius: 0.56, solid: true, face };
  },
  crate(g, biome) {
    const [body, trim] = CRATE_LOOK[biome];
    if (biome === 0) { // flower pot
      add(g, new THREE.CylinderGeometry(0.34, 0.24, 0.46, 20), std(body), 0, 0.23, 0);
      add(g, new THREE.TorusGeometry(0.34, 0.055, 8, 28).rotateX(Math.PI / 2), std(0xe0845a), 0, 0.46, 0);
      for (let i = 0; i < 5; i++) add(g, new THREE.SphereGeometry(0.1, 10, 8), std(pick([0xff7ab0, 0xffe04a, 0xffffff]), { emissive: 0x222222 }), Math.cos(i * 1.3) * 0.17, 0.57 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.17);
      add(g, new THREE.SphereGeometry(0.24, 14, 10), std(trim), 0, 0.46, 0).scale.y = 0.55;
      return { radius: 0.42, colors: [body, trim], ...alive(g, 'idle', { lid: '#d8804a', brow: null }, 0.32, around(0.257, 0.34, 0.2), 2.3, 1.5, 0.23) };
    } else { // gift box, barrel-crate, golden urn share a chunky ribboned cube
      add(g, new THREE.BoxGeometry(0.56, 0.5, 0.56), std(body), 0, 0.25, 0);
      add(g, new THREE.BoxGeometry(0.62, 0.13, 0.62), std(body), 0, 0.54, 0);
      for (const [w, d] of [[0.64, 0.12], [0.12, 0.64]]) add(g, new THREE.BoxGeometry(w, 0.66, d), std(trim, { metalness: 0.3, roughness: 0.3 }), 0, 0.29, 0);
      for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.11, 0.04, 8, 16), std(trim), s * 0.09, 0.68, 0).rotation.set(0, 0, s * 0.6);
    }
    return { radius: 0.42, colors: [body, trim] };
  },
  keg(g) {
    add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.66, 20), std(0x9a3a2a), 0, 0.33, 0);
    for (const y of [0.12, 0.54]) add(g, new THREE.TorusGeometry(0.345, 0.035, 8, 28).rotateX(Math.PI / 2), std(0x2a2428, { metalness: 0.7, roughness: 0.35 }), 0, y, 0);
    add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6), std(0xe8d0a0), 0.05, 0.76, 0).rotation.z = -0.4;
    const spark = add(g, new THREE.IcosahedronGeometry(0.07, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc040).multiplyScalar(3) }), 0.11, 0.88, 0);
    return { radius: 0.42, colors: [0x9a3a2a, 0x3a2a20], spark, ...alive(g, 'sad', { lid: '#9a3a2a', brow: '#3a0e08' }, 0.35, around(0.385, 0.385, 0.26), 2.2, 1.55, 0.33) };
  },
  snowman(g) {
    const snow = std(0xf4faff, { roughness: 0.8 });
    add(g, new THREE.SphereGeometry(0.34, 24, 18), snow, 0, 0.3, 0);
    add(g, new THREE.SphereGeometry(0.24, 24, 18), snow, 0, 0.74, 0);
    add(g, new THREE.ConeGeometry(0.05, 0.22, 8).rotateX(Math.PI / 2), std(0xff8a20), 0, 0.74, 0.32);
    add(g, new THREE.TorusGeometry(0.19, 0.05, 8, 24).rotateX(Math.PI / 2), std(0xe0405a), 0, 0.56, 0);
    add(g, new THREE.CylinderGeometry(0.12, 0.14, 0.2, 14), std(0x2a2448), 0, 1.02, 0);
    return { radius: 0.42, colors: [0xf4faff, 0xcfe8ff], ...alive(g, 'happy', { lid: '#e8f2ff', brow: '#8aa0c0', eyeRx: 62, eyeRy: 74 }, 0.25, null, 2.3, 1.9, 0.75) };
  },
  ice(g) {
    const disc = add(g, new THREE.CircleGeometry(1.7, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfeaff, roughness: 0.02, metalness: 0.6, transparent: true, opacity: 0.55, emissive: 0x1a4a8a, depthWrite: false }), 0, 0.025, 0);
    disc.receiveShadow = true;
    add(g, new THREE.RingGeometry(1.62, 1.74, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.035, 0);
    return { radius: 1.7, zone: true, flat: true };
  },
  portal(g, biome, color) {
    const swirl = add(g, new THREE.CircleGeometry(0.55, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.06, 0);
    const rings = [0.5, 0.36].map((r, i) => add(g, new THREE.TorusGeometry(r, 0.04, 8, 40, TAU * 0.72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2) }), 0, 0.1 + i * 0.05, 0));
    return { radius: 0.48, zone: true, flat: true, rings, swirl, color };
  },
  beetle(g) {
    const gold = std(0xffd23a, { metalness: 0.85, roughness: 0.2, emissive: 0x6a4200 });
    add(g, new THREE.SphereGeometry(0.26, 24, 18), gold, 0, 0.85, 0).scale.set(1, 0.75, 1.2);
    add(g, new THREE.SphereGeometry(0.14, 16, 12), std(0x3a2410), 0, 0.86, 0.3);
    for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.07, 0.91, 0.41);
    const wings = [-1, 1].map((s) => add(g, new THREE.CircleGeometry(0.24, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), s * 0.33, 1.02, -0.05));
    return { radius: 0.45, zone: true, wings, colors: [0xffd23a, 0xfff0a0] };
  },
};

export class Props {
  constructor(battle) {
    this.b = battle;
    this.scene = battle.scene;
    this.vfx = battle.vfx;
    this.biome = lookOf(battle.app.world.index);
    this.items = [];
    this.clock = 0;
    // Physical coins.
    const coin = new THREE.CylinderGeometry(0.17, 0.17, 0.055, 18).rotateX(Math.PI / 2);
    this.coinMesh = new THREE.InstancedMesh(coin, std(0xffc93a, { metalness: 0.85, roughness: 0.22, emissive: 0x7a4a00 }), 60);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.castShadow = true;
    this.coins = [];
    this.coinMesh.count = 0;
    this.scene.add(this.coinMesh);
  }

  freeSpot(radius) {
    let best = [0, 0], bestScore = -99;
    for (let i = 0; i < 30; i++) {
      const x = rand(-BOUNDS.x + radius + 0.2, BOUNDS.x - radius - 0.2), z = rand(-BOUNDS.z + 1.2, 2.2);
      const h = this.b.hero.position;
      let score = Math.hypot(x - h.x, z - h.z) - radius - 1.2;
      for (const e of this.b.alive()) score = Math.min(score, Math.hypot(x - e.pos.x, z - e.pos.z) - e.radius - radius);
      for (const p of this.items) score = Math.min(score, Math.hypot(x - p.x, z - p.z) - p.radius - radius);
      if (score > bestScore) { bestScore = score; best = [x, z]; }
      if (score > 0.5) break;
    }
    return best;
  }

  // Moves a point out of the boulders, so nothing is placed where it cannot be reached.
  clear(x, z, radius) {
    for (const p of this.items) {
      if (!p.heavy) continue;
      const d = Math.hypot(x - p.x, z - p.z) || 0.001, min = p.radius + radius;
      if (d < min) { x = p.x + ((x - p.x || 0.001) / d) * min; z = p.z + ((z - p.z) / d) * min; }
    }
    return [x, z];
  }

  create(type, color, spot) {
    const group = new THREE.Group();
    const info = MAKE[type](group, type === 'rock' && this.b.chapter === 7 ? 'toy' : this.biome, color);
    const [x, z] = spot || this.freeSpot(info.radius);
    group.position.set(x, 0, z);
    if (!info.flat && type !== 'beetle') group.add(blobShadow(info.radius * 1.25));
    this.scene.add(group);
    const p = { type, group, x, z, sq: new Spring(1, 230, 9), born: 0, cool: 0, ...info };
    this.items.push(p);
    this.vfx.ring(v3(x, 0, z), ELEMENTS.light, p.radius * 2.2, 0.45);
    return p;
  }

  // Refill the field at the start of a wave.
  populate(boss) {
    // A workshop level is already furnished with its own idea.
    const want = this.b.gimmick ? ['crate'] : boss ? ['bumper', 'crate'] : LAYOUT[this.biome];
    const have = {};
    for (const p of this.items) have[p.type] = (have[p.type] || 0) + 1;
    for (const type of want) {
      if (type === 'portals') {
        if (!have.portal) { const a = this.create('portal', 0x4cc9ff), b = this.create('portal', 0xff7ad9); a.pair = b; b.pair = a; }
        continue;
      }
      if (have[type] > 0) { have[type]--; continue; }
      this.create(type);
    }
    if (!boss && this.b.wave > 0 && Math.random() < 0.35) {
      this.create('beetle');
      this.b.app.ui.toast(t('goldBeetle'));
    }
  }

  remove(p) {
    const i = this.items.indexOf(p);
    if (i < 0) return;
    this.items.splice(i, 1);
    this.scene.remove(p.group);
    p.group.traverse((m) => { m.geometry?.dispose(); if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); } });
  }

  // Friction under the hero: ice makes it slide.
  dragAt(x, z) { return this.items.some((p) => p.type === 'ice' && Math.hypot(x - p.x, z - p.z) < p.radius) ? 0.28 : 1; }

  spill(at, count) {
    const value = Math.round(count * (1 + save.up.luck * 0.1) * this.b.coinMult);
    this.b.coins += value;
    for (let i = 0; i < Math.min(14, count) && this.coins.length < 60; i++) {
      const a = rand(0, TAU), s = rand(1, 3.4);
      this.coins.push({ p: at.clone().setY(0.5), v: v3(Math.cos(a) * s, rand(4, 7.5), Math.sin(a) * s), t: -i * 0.02, spin: rand(0, TAU), wait: rand(0.6, 1) });
    }
    this.b.app.ui.floatText(at, `+${value}`, '#ffd45a', 1.1);
  }

  // Returns true when the hero has to bounce (solid obstacle).
  hit(p, hero) {
    const at = v3(p.x, 0.6, p.z), V = this.vfx, app = this.b.app;
    p.cool = 0.25;
    if (p.type === 'cage') { p.cool = 0.06; this.strikeCage(p); return true; }
    if (p.type === 'firework') return false;
    if (p.type === 'lamp' || p.type === 'fuse') {
      p.cool = 0.2;
      p.sq.x = 0.7; p.sq.v = 3;
      sfx.wall(Math.min(8, this.b.combo));
      V.sparks(at, 0xffe27a, 10, 5);
      if (p.type === 'lamp') this.b.gimmick?.lightLamp(p);
      if (p.type === 'fuse') this.b.gimmick?.light();
      return true;
    }
    if (p.heavy) {
      p.cool = 0.06;
      p.sq.kick(-1.2);
      sfx.wall(Math.min(8, this.b.combo));
      V.sparks(at, 0xfff0c0, 10, 5);
      V.dust(at, 6, 0xd8d0c0, 0.8);
      app.shake(0.12); buzz(10);
      return true;
    }
    if (p.type === 'bumper') {
      p.sq.x = 0.55; p.sq.v = 4;
      p.face.react('laugh', 1.2);
      sfx.boing(Math.min(8, this.b.combo));
      V.ring(at, ELEMENTS.light, 1.7, 0.4);
      for (let i = 0; i < 16; i++) V.add.emit({ x: p.x, y: 0.7, z: p.z, vx: rand(-3, 3), vy: rand(1, 4), vz: rand(-3, 3), life: rand(0.4, 0.9), s0: rand(0.12, 0.26), s1: 0.02, color: pick([0xff8ab0, 0xfff0a0, 0xa0f0ff]), boost: 2, gravity: 4, drag: 2, shape: pick([SHAPE.glint, SHAPE.heart, SHAPE.star]) });
      app.shake(0.18); app.wave(at, 0.35); buzz(18);
      this.b.addUlt(3);
      return true;
    }
    if (p.type === 'portal') {
      const out = p.pair;
      out.cool = p.cool = 0.6;
      sfx.portal();
      V.pillar(at, { mid: p.color, core: 0xffffff }, 0.6, 4, 0.5, 1.4);
      const speed = Math.hypot(hero.vel.x, hero.vel.z) || 1;
      hero.position.x = out.x + (hero.vel.x / speed) * 0.55;
      hero.position.z = out.z + (hero.vel.z / speed) * 0.55;
      hero.vel.multiplyScalar(1.15);
      this.b.trail.clear();
      V.pillar(v3(out.x, 0, out.z), { mid: out.color, core: 0xffffff }, 0.6, 4, 0.5, 1.4);
      V.ring(v3(out.x, 0, out.z), ELEMENTS.light, 2, 0.4);
      app.punch(1); app.aberrate(1);
      return false;
    }
    // Everything else breaks.
    this.b.quest('props');
    this.remove(p);
    app.shake(0.3); buzz(22);
    if (p.type === 'keg') { this.explode(at, 2.7, this.b.power * 2.2); return false; }
    if (p.type === 'snowman') {
      sfx.pop(); sfx.ice();
      V.debris(at, 22, 1.2, 0xf4faff);
      for (let i = 0; i < 24; i++) V.alpha.emit({ x: p.x, y: 0.5, z: p.z, vx: rand(-4, 4), vy: rand(0, 3), vz: rand(-4, 4), life: rand(0.6, 1.3), s0: 0.3, s1: 1.3, color: 0xe8f6ff, alpha: 0.5, drag: 3, shape: SHAPE.smoke, spin: rand(-2, 2) });
      V.decal(at, 'frost', 0x9fdcff, 2, 4, 0, { grow: 0.3 });
      this.b.alive().filter((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 2 + e.radius).forEach((e) => { if (!e.def.boss) e.setFrozen(1); this.b.damage(e, this.b.power * 0.6, { element: 'ice', react: true }); });
      this.spill(at, 4);
      return false;
    }
    if (p.type === 'beetle') {
      sfx.reaction();
      V.pillar(at, ELEMENTS.light, 0.8, 7, 1, 0.8);
      V.confetti(at, 40, 1);
      this.spill(at, 30);
      return false;
    }
    sfx.crate();
    p.colors.forEach((c) => V.debris(at, 8, 1.1, c));
    V.dust(at, 12, 0xfff2d8, 1.2);
    V.flash(at, ELEMENTS.light, 1.4);
    const roll = Math.random();
    if (roll < 0.14 && this.b.hp < this.b.maxHp) { this.b.heal(18); V.confetti(at, 10, 0.6); }
    else if (roll < 0.28) {
      this.b.addUlt(25);
      for (let i = 0; i < 14; i++) V.add.emit({ x: p.x, y: 0.6, z: p.z, vx: rand(-2, 2), vy: rand(2, 5), vz: rand(-2, 2), life: rand(0.6, 1.1), s0: 0.3, s1: 0.05, color: 0xfff0a0, boost: 2.4, drag: 2, shape: SHAPE.star });
      this.b.app.ui.floatText(at, t('starDust'), '#ffe98a', 1);
    } else this.spill(at, 3 + Math.floor(Math.random() * 4));
    return false;
  }

  strikeCage(p) {
    // One crack per shot, however often the fox rattles it.
    if (p.struck === this.b.turns || !this.items.includes(p)) return;
    p.struck = this.b.turns;
    const at = v3(p.x, 0.8, p.z), V = this.vfx, app = this.b.app;
    p.sq.x = 0.7; p.sq.v = 3;
    V.sparks(at, 0xffd45a, 18, 7);
    app.shake(0.25); buzz(18);
    sfx.wall(8);
    if (--p.life > 0) { app.ui.floatText(at, t('cageHit').replace('{n}', p.life), '#ffd45a', 1.1); return; }
    this.remove(p);
    sfx.crate(); sfx.reaction();
    V.debris(at, 18, 1.1, 0xffc24a);
    V.pillar(v3(p.x, 0, p.z), ELEMENTS.light, 0.8, 7, 1, 0.6);
    V.confetti(at, 24, 0.9);
    app.wave(at, 0.8); app.punch(1);
    this.b.freed(at);
  }

  // Area effects set off every breakable thing in range.
  blast(center, radius) {
    this.items.filter((p) => p.type === 'cage' && Math.hypot(p.x - center.x, p.z - center.z) < radius + p.radius)
      .forEach((p) => this.b.after(0.12, () => this.strikeCage(p)));
    [...this.items]
      .filter((p) => !p.solid && (!p.zone || p.type === 'beetle') && Math.hypot(p.x - center.x, p.z - center.z) < radius + p.radius)
      .forEach((p, i) => this.b.after(0.1 + i * 0.08, () => this.items.includes(p) && this.hit(p, this.b.hero)));
  }

  explode(at, radius, damage) {
    const V = this.vfx, app = this.b.app;
    sfx.explode();
    app.hitstop(0.1); app.shake(0.8); app.wave(at, 1.3); app.flash(0xffb040, 0.3); app.world.darken(0.5);
    app.world.gust(at, 1.2);
    V.impact(at, 'fire', true);
    V.burst(at, ELEMENTS.fire, 2.2, 0.7);
    V.ring(at, ELEMENTS.fire, radius * 1.5, 0.6);
    V.debris(at, 20, 1.6);
    for (let i = 0; i < 16; i++) V.alpha.emit({ x: at.x + rand(-0.6, 0.6), y: rand(0.3, 1.2), z: at.z + rand(-0.6, 0.6), vx: rand(-1, 1), vy: rand(1, 2.6), vz: rand(-1, 1), life: rand(1.2, 2.2), s0: 0.6, s1: 2.2, color: 0x241a20, alpha: 0.4, drag: 1, shape: SHAPE.smoke, spin: rand(-1, 1), delay: 0.12 });
    this.b.alive().filter((e) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < radius + e.radius).forEach((e, i) => this.b.after(0.04 + i * 0.05, () => {
      if (e.dead) return;
      e.hit((e.pos.x - at.x) * 0.5, (e.pos.z - at.z) * 0.5, 1.5);
      this.b.damage(e, damage, { element: 'fire', react: true });
    }));
    // Chain reaction with neighbouring kegs.
    [...this.items].filter((p) => p.type === 'keg' && Math.hypot(p.x - at.x, p.z - at.z) < radius).forEach((p) => this.b.after(0.18, () => this.items.includes(p) && this.hit(p, this.b.hero)));
  }

  update(dt) {
    this.clock += dt;
    const t0 = this.clock;
    for (const p of this.items) {
      p.cool -= dt;
      p.born = Math.min(1, p.born + dt * 2.2);
      const s = clamp(p.sq.update(dt), 0.45, 1.6);
      const k = Math.max(0.01, backOut(p.born));
      p.group.scale.set(k / Math.sqrt(s), k * s, k / Math.sqrt(s));
      if (p.face) {
        const hero = this.b.hero.position, dx = hero.x - p.x, dz = hero.z - p.z;
        if (p.calm) {
          p.face.mood = Math.hypot(dx, dz) < 2.4 ? 'surprised' : p.calm;
          p.face.look.x = clamp(dx * 0.5, -1, 1);
          p.face.look.y = clamp(dz * 0.3, -1, 1);
          p.group.rotation.z = Math.sin(t0 * 2.6 + p.x * 3) * (p.face.mood === 'surprised' ? 0.09 : 0.035);
        }
        p.face.update(dt);
      }
      if (p.type === 'cage') p.flies.forEach((f, i) => { const a = t0 * (2.2 + i * 0.7) + i * 2.1; f.position.set(Math.cos(a) * 0.24, 0.55 + Math.sin(t0 * 3 + i * 2) * 0.22, Math.sin(a) * 0.24); });
      if (p.type === 'beetle') {
        p.x = clamp(Math.sin(t0 * 0.9) * 2.8 + Math.sin(t0 * 2.3) * 0.5, -3.4, 3.4);
        p.z = Math.cos(t0 * 0.63) * 2.6 - 1;
        p.group.rotation.y = Math.atan2(Math.cos(t0 * 0.9), -Math.sin(t0 * 0.63));
        p.group.position.set(p.x, Math.sin(t0 * 5) * 0.12, p.z);
        p.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.3 + Math.sin(t0 * 50) * 0.5); });
        if (Math.random() < dt * 20) this.vfx.add.emit({ x: p.x, y: 0.85, z: p.z, vx: rand(-0.4, 0.4), vy: rand(-0.3, 0.3), vz: rand(-0.4, 0.4), life: 0.6, s0: 0.2, s1: 0.02, color: 0xffd45a, boost: 2.6, shape: SHAPE.glint });
      }
      if (p.type === 'portal') {
        p.rings.forEach((r, i) => { r.rotation.y = t0 * (i ? -5 : 3.4); });
        if (Math.random() < dt * 14) { const a = rand(0, TAU); this.vfx.add.emit({ x: p.x + Math.cos(a) * 0.6, y: 0.1, z: p.z + Math.sin(a) * 0.6, vx: -Math.cos(a) * 0.9, vy: rand(0.5, 1.6), vz: -Math.sin(a) * 0.9, life: 0.6, s0: 0.14, s1: 0.02, color: p.color, boost: 2.4, shape: SHAPE.glow }); }
      }
      if (p.type === 'keg') {
        p.spark.scale.setScalar(0.8 + Math.sin(t0 * 30) * 0.3);
        if (Math.random() < dt * 12) this.vfx.add.emit({ x: p.x + 0.11, y: 0.9, z: p.z, vx: rand(-0.8, 0.8), vy: rand(0.6, 1.8), vz: rand(-0.8, 0.8), life: 0.3, s0: 0.1, color: 0xffc040, boost: 3, gravity: 5, shape: SHAPE.glint });
      }
    }
    this.updateCoins(dt);
  }

  updateCoins(dt) {
    const o = this._o || (this._o = new THREE.Object3D());
    const h = this.b.hero.position;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.t += dt;
      if (c.t < 0) continue;
      c.spin += dt * 11;
      if (c.t < c.wait) {
        c.v.y -= 19 * dt;
        c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.18 && c.v.y < 0) { c.p.y = 0.18; c.v.y *= -0.5; c.v.x *= 0.7; c.v.z *= 0.7; }
        c.p.x = clamp(c.p.x, -BOUNDS.x, BOUNDS.x);
        c.p.z = clamp(c.p.z, -BOUNDS.z, BOUNDS.z);
      } else {
        // Fly home to the fox, faster and faster.
        const k = Math.min(1, (c.t - c.wait) * 2.4);
        c.p.x += (h.x - c.p.x) * k * 0.3;
        c.p.y += (0.8 - c.p.y) * k * 0.3;
        c.p.z += (h.z - c.p.z) * k * 0.3;
        if (Math.hypot(h.x - c.p.x, h.z - c.p.z) < 0.35) {
          this.coins.splice(i, 1);
          sfx.coin();
          this.vfx.glints(c.p, 0xffe08a, 3, 0.25, 0.35);
        }
      }
    }
    this.coins.forEach((c, i) => {
      o.position.copy(c.p);
      o.rotation.set(0, c.spin, 0);
      o.scale.setScalar(c.t < 0 ? 0 : 1);
      o.updateMatrix();
      this.coinMesh.setMatrixAt(i, o.matrix);
    });
    this.coinMesh.count = this.coins.length;
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    [...this.items].forEach((p) => this.remove(p));
    this.scene.remove(this.coinMesh);
    this.coinMesh.geometry.dispose();
    this.coinMesh.material.dispose();
    this.coinMesh.dispose();
  }
}
