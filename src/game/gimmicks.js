// The Clockwork Workshop: every level is built around one idea of its own.
//   belts    – conveyor strips bend the flight and carry creatures along
//   carousel – toy blocks circle the creatures, so the shot has to be timed
//   lamps    – a golden ward protects everyone until all the lamps burn
//   fuse     – one spark sets off the whole chain of fireworks
//   clock    – the Nutcracker: belts along the walls and a ward only the lamps break
import * as THREE from 'three';
import { TAU, rand, clamp } from '../core/math.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { sfx, buzz } from '../core/audio.js';
import { BOUNDS } from '../world/world.js';
import { t } from '../core/i18n.js';

export const GIMMICKS = { 35: 'belts', 36: 'carousel', 37: 'lamps', 38: 'fuse', 39: 'clock' };

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ACCEL = 12;
// How much of a blow gets through a closed ward.
export const WARD = 0.25;

// Strips as [x, z, directionX, directionZ, length, width].
const BELTS = {
  belts: [[0, 2.4, 1, 0, 10.2, 1.7], [0, -0.8, -1, 0, 10.2, 1.7], [0, -4, 1, 0, 10.2, 1.7]],
  clock: [[-4.2, -0.6, 0, -1, 11, 1.5], [4.2, -0.6, 0, 1, 11, 1.5]],
};
const LAMPS = {
  lamps: [[-3.9, 1.8], [3.9, -0.6], [-3.9, -3.6]],
  clock: [[-2.6, 1.8], [2.6, 1.8], [0, -6.6]],
};
const RING = { x: 0, z: -2.2, r: 2.8, n: 6 };
const INSIDE = [[0, -2.3], [-1.3, -2.6], [1.3, -2.6], [-0.7, -1.25], [0.7, -1.25], [0, -3.55]];
const ROCKETS = [[-2.8, 2], [-0.9, 0.7], [1.3, 1.1], [3, -0.6], [1.2, -2.1], [-1.2, -2.2], [-2.9, -3.6], [-1, -4.9], [1.4, -4.7]];
const FUSE = [-4.1, -6.4];

function chevrons() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3a2a58'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#ffd45a'; g.lineWidth = 18; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(26, 88); g.lineTo(64, 44); g.lineTo(102, 88); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class Gimmick {
  constructor(b, kind) {
    this.b = b;
    this.kind = kind;
    this.clock = 0;
    this.group = new THREE.Group();
    b.scene.add(this.group);
    this.belts = BELTS[kind] || [];
    this.lamps = [];
    this.blocks = [];
    this.rockets = [];
    this.wards = new Map();
    this.open = 0;
    this.spawned = 0;
    this.textures = [];
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });

    for (const [x, z, dx, dz, len, wide] of this.belts) {
      const tex = chevrons();
      tex.repeat.set(1, len / wide);
      this.textures.push(tex);
      const belt = new THREE.Group();
      belt.position.set(x, 0, z);
      belt.rotation.y = Math.atan2(-dx, -dz);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(wide, len).rotateX(-Math.PI / 2), std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
      top.position.y = 0.035;
      top.receiveShadow = true;
      belt.add(top);
      const rail = std(0xc8a050, { metalness: 0.8, roughness: 0.3 });
      for (const s of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, len), rail);
        side.position.set(s * (wide / 2 + 0.05), 0.05, 0);
        belt.add(side);
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, wide, 12).rotateZ(Math.PI / 2), rail);
        roller.position.set(0, 0.05, s * len / 2);
        belt.add(roller);
      }
      this.group.add(belt);
    }

    if (kind === 'carousel') {
      for (let i = 0; i < RING.n; i++) {
        const p = b.props.create('rock', 0.5, [RING.x + Math.cos((i / RING.n) * TAU) * RING.r, RING.z + Math.sin((i / RING.n) * TAU) * RING.r]);
        this.blocks.push(p);
      }
      const track = new THREE.Mesh(new THREE.TorusGeometry(RING.r, 0.06, 8, 90).rotateX(Math.PI / 2), std(0xc8a050, { metalness: 0.8, roughness: 0.3, emissive: 0x3a2400 }));
      track.position.set(RING.x, 0.04, RING.z);
      this.group.add(track);
    }

    for (const spot of LAMPS[kind] || []) this.lamps.push(b.props.create('lamp', undefined, spot));

    if (kind === 'fuse') {
      this.fuse = b.props.create('fuse', undefined, FUSE);
      const path = new THREE.CatmullRomCurve3([FUSE, ...ROCKETS].map(([x, z]) => v3(x, 0.06, z)), false, 'catmullrom', 0.2);
      this.cord = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb040).multiplyScalar(1.6) });
      this.path = path;
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.05, 6), this.cord));
      this.arm();
    }
  }

  // Set on top of the usual props, never instead of them on an ordinary level.
  arm() {
    for (const spot of ROCKETS) this.rockets.push(this.b.props.create('firework', undefined, spot));
    this.spent = 0;
    this.cord?.color.set(0xffb040).multiplyScalar(1.6);
    this.fuse.lit(true);
  }

  // The push of whatever belt lies under a point.
  push(x, z) {
    for (const [bx, bz, dx, dz, len, wide] of this.belts) {
      const along = Math.abs(dx ? x - bx : z - bz), across = Math.abs(dx ? z - bz : x - bx);
      if (along < len / 2 && across < wide / 2) return [dx * ACCEL, dz * ACCEL];
    }
    return null;
  }

  // Where the creatures of the carousel level appear; they stay inside the ring.
  spot() { return this.kind === 'carousel' ? INSIDE[this.spawned++ % INSIDE.length] : null; }
  get holds() { return this.kind === 'carousel'; }

  // What a player should be aiming at right now, besides the creatures.
  target() {
    if (this.fuse && this.rockets.length) return this.fuse;
    if (this.lamps.length && this.open <= 0) return this.lamps.find((l) => !l.on) || null;
    return null;
  }

  wards_(e) { return this.lamps.length && this.open <= 0 && (this.kind !== 'clock' || e.def.boss); }

  lightLamp(p) {
    if (p.on) return;
    p.lit(true);
    sfx.reaction();
    this.b.vfx.pillar(v3(p.x, 0, p.z), ELEMENTS.light, 0.5, 5, 0.7, 0.6);
    const left = this.lamps.filter((l) => !l.on).length;
    if (left) return this.b.app.ui.floatText(v3(p.x, 1.6, p.z), `${this.lamps.length - left}/${this.lamps.length}`, '#ffe27a', 1.3);
    // All burning: the ward falls for a couple of turns.
    this.open = this.kind === 'clock' ? 4 : 3;
    this.b.app.ui.toast(t('wardDown'));
    this.b.app.flash(0xffe9a0, 0.5);
    this.b.app.shake(0.4);
    for (const [e, m] of this.wards) {
      e.warded = false;
      this.b.vfx.sparks(v3(e.pos.x, 0.8, e.pos.z), 0xffe27a, 26, 8);
      this.drop(m);
    }
    this.wards.clear();
  }

  light() {
    if (!this.rockets.length) return;
    const list = this.rockets.splice(0);
    this.fuse.lit(false);
    this.spent = 2;
    this.b.app.ui.toast(t('salute'));
    sfx.reaction();
    list.forEach((p, i) => this.b.after(0.2 + i * 0.22, () => {
      if (!this.b.props.items.includes(p)) return;
      this.b.props.remove(p);
      this.b.props.explode(v3(p.x, 0.5, p.z), 2, this.b.power * 1.5);
      this.b.vfx.confetti(v3(p.x, 1.4, p.z), 26, 1);
      buzz(20);
    }));
    this.b.after(0.2 + list.length * 0.22, () => this.cord.color.set(0x5a4060));
  }

  // Once per turn of the player: belts carry, wards and fireworks come back.
  turn() {
    for (const e of this.b.alive()) {
      if (e.def.boss || e.under) continue;
      const push = this.push(e.pos.x, e.pos.z);
      if (!push) continue;
      const x = clamp(e.pos.x + (push[0] / ACCEL) * 1.3, -BOUNDS.x + e.radius, BOUNDS.x - e.radius);
      const z = clamp(e.pos.z + (push[1] / ACCEL) * 1.3, -BOUNDS.z + e.radius, BOUNDS.z - 3);
      e.walk = v3(x - e.pos.x, 0, z - e.pos.z);
      e.walkT = 0;
    }
    if (this.open > 0 && --this.open === 0) {
      this.lamps.forEach((l) => l.lit(false));
      this.b.app.ui.toast(t('wardUp'));
    }
    if (this.fuse && !this.rockets.length && --this.spent <= 0) this.arm();
  }

  drop(m) {
    this.group.remove(m);
    m.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); });
    m.geometry.dispose();
    m.material.dispose();
  }

  update(dt) {
    this.clock += dt;
    this.textures.forEach((tex) => { tex.offset.y -= dt * 1.6; });
    if (this.blocks.length) {
      const spin = this.clock * 0.55;
      this.blocks.forEach((p, i) => {
        const a = spin + (i / RING.n) * TAU;
        p.x = RING.x + Math.cos(a) * RING.r;
        p.z = RING.z + Math.sin(a) * RING.r;
        p.group.position.set(p.x, 0, p.z);
        p.group.rotation.y = -a;
      });
    }
    for (const e of this.b.enemies) {
      let m = this.wards.get(e);
      const want = !e.dead && this.wards_(e);
      if (!want) { if (m) { this.drop(m); this.wards.delete(e); } e.warded = false; continue; }
      if (!m) {
        m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshBasicMaterial({ color: 0x5ae8ff, transparent: true, opacity: e.def.boss ? 0.09 : 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8af4ff).multiplyScalar(2) }));
        ring.position.y = -0.25;
        const belt = ring.clone();
        belt.position.y = 0.3;
        belt.scale.setScalar(0.94);
        m.add(ring, belt);
        this.group.add(m);
        this.wards.set(e, m);
        e.warded = true;
      }
      m.position.set(e.pos.x, e.top * 0.42, e.pos.z);
      m.scale.setScalar(Math.max(e.radius * 1.25, e.top * 0.55) * (1 + Math.sin(this.clock * 4 + e.pos.x) * 0.04));
    }
    for (const [e, m] of this.wards) if (!this.b.enemies.includes(e)) { this.drop(m); this.wards.delete(e); }
    if (this.fuse && this.rockets.length && Math.random() < dt * 14) {
      const q = this.path.getPoint(Math.random());
      this.b.vfx.add.emit({ x: q.x, y: 0.15, z: q.z, vx: rand(-0.4, 0.4), vy: rand(0.6, 1.6), vz: rand(-0.4, 0.4), life: 0.5, s0: 0.18, s1: 0.02, color: 0xffd45a, boost: 2.4 });
    }
  }

  dispose() {
    for (const m of this.wards.values()) this.drop(m);
    this.wards.clear();
    this.textures.forEach((tex) => tex.dispose());
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.b.scene.remove(this.group);
  }
}
