// The Moonlit Lagoon: every level has a great event of its own. It is announced one turn
// ahead, with its mark on the floor, so the player can set the creatures up for it.
//   tide   – a wave sweeps across and crowds everyone against one side
//   vortex – a whirlpool drags the creatures into one knot
//   pearls – a rain of giant pearls on the marked circles
//   whale  – a whale leaps over the wall and belly-flops onto its shadow
//   kraken – the King of the Deep calls them one after another
import * as THREE from 'three';
import { TAU, rand, clamp, lerp, pick } from '../core/math.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { SHAPE, glowTexture } from '../gfx/textures.js';
import { sfx, buzz } from '../core/audio.js';
import { BOUNDS } from '../world/world.js';
import { Face, facePatch } from '../actors/face.js';
import { paint, furMesh } from '../actors/fur.js';
import { t } from '../core/i18n.js';

export const SEA_EVENTS = { 40: 'tide', 41: 'vortex', 42: 'pearls', 43: 'whale', 44: 'kraken' };

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WATER = { core: 0xeaffff, mid: 0x3ad8ff, dark: 0x1a4a9a };
const glow = (color, opacity, boost = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const spiral = () => canvas(256, 256, (g) => {
  g.translate(128, 128);
  g.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    for (let k = 0; k < 40; k++) {
      const u = k / 40, a = (arm / 5) * TAU + u * 4.2, r = 8 + u * 112;
      g.strokeStyle = `rgba(190,245,255,${0.9 * (1 - u * 0.8)})`;
      g.lineWidth = 3 + u * 13;
      g.beginPath(); g.arc(0, 0, r, a, a + 0.3); g.stroke();
    }
  }
});

const foam = () => canvas(64, 128, (g) => {
  const fill = g.createLinearGradient(0, 0, 0, 128);
  fill.addColorStop(0, 'rgba(255,255,255,1)'); fill.addColorStop(0.18, 'rgba(150,240,255,0.95)'); fill.addColorStop(0.55, 'rgba(40,160,230,0.75)'); fill.addColorStop(1, 'rgba(20,70,160,0.35)');
  g.fillStyle = fill; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 37) % 64, 6 + ((i * 53) % 34), 2 + (i % 4), 0, TAU); g.fill(); }
});

// The whale: soft blue, rosy-cheeked and far too pleased with herself.
function makeWhale() {
  const whale = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 48, 36);
  geo.scale(1.35, 1.05, 1.5);
  const blue = new THREE.Color(0x3a8ae0), belly = new THREE.Color(0xeaf6ff);
  paint(geo, (out, q) => out.copy(blue).lerp(belly, clamp((-q.y - 0.1) * 3, 0, 1)), (q) => (q.z > 0.8 ? 0.1 : 1));
  whale.add(furMesh(geo, { length: 0.035, density: 30, rim: 0x9ae8ff, rimPower: 0.6, layers: 8 }));
  const face = new Face({ size: 512, eyeY: 190, eyeDx: 150, eyeRx: 52, eyeRy: 60, mouthY: 340, nose: null, irisA: '#04102a', irisB: '#1a7ad0', lid: '#3a8ae0', line: '#0a2050', cheek: '#ff8ac0' });
  face.mood = 'happy';
  const patch = facePatch(face, 1.02, (v) => { v.x *= 1.35; v.y *= 1.05; v.z *= 1.5; }, 2, 1.6);
  whale.add(patch);
  const skin = new THREE.MeshStandardMaterial({ color: 0x3a8ae0, roughness: 0.4, emissive: 0x08203a });
  const tail = new THREE.Group();
  tail.position.set(0, 0.1, -1.55);
  for (const s of [-1, 1]) {
    const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), skin);
    fluke.position.set(s * 0.4, 0.15, -0.28);
    fluke.scale.set(1.2, 0.18, 0.75);
    fluke.rotation.y = s * 0.5;
    tail.add(fluke);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 14), skin);
    fin.position.set(s * 1.3, -0.35, 0.2);
    fin.scale.set(1.1, 0.16, 0.6);
    fin.rotation.z = s * -0.5;
    whale.add(fin);
  }
  whale.add(tail);
  whale.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { whale, face, tail };
}

export class SeaEvent {
  constructor(b, kind) {
    this.b = b;
    this.kind = kind;
    this.clock = 0;
    this.group = new THREE.Group();
    b.scene.add(this.group);
    this.marks = [];
    this.running = [];
    this.pending = null;
    this.side = 1;
    this.round = 0;
    this.textures = { spiral: spiral(), foam: foam() };
  }

  // The same questions every level's idea is asked.
  push() { return null; }
  spot() { return null; }
  get holds() { return false; }
  target() { return null; }

  get next() { return this.kind === 'kraken' ? ['tide', 'pearls', 'vortex'][this.round % 3] : this.kind; }

  turn() {
    if (this.pending) {
      const event = this.pending;
      this.pending = null;
      this.round++;
      // Nobody aims while the sea is busy.
      this.b.setState('event');
      this.b.app.ui.waveBanner(t(`ev_${event.kind}`), '');
      const time = this[event.kind](event);
      this.b.after(time, () => { if (this.b.state === 'event') { this.b.setState('aim'); this.b.app.ui.turn(true); } });
      return;
    }
    this.announce(this.next);
  }

  mark(x, z, radius, color = 0x6af0ff) {
    const g = new THREE.Group();
    g.position.set(x, 0.06, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius, 48).rotateX(-Math.PI / 2), glow(color, 0.9, 1.6));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.86, 48).rotateX(-Math.PI / 2), glow(color, 0.2));
    g.add(ring, fill);
    this.group.add(g);
    this.marks.push({ g, fill, born: this.clock });
    return g;
  }

  clearMarks() {
    for (const m of this.marks) this.drop(m.g);
    this.marks.length = 0;
  }

  drop(obj) {
    this.group.remove(obj);
    obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  // Draw on the floor where the next event will strike.
  announce(kind) {
    this.clearMarks();
    const ev = { kind, spots: [] };
    const foes = this.b.alive().filter((e) => !e.def.boss);
    const inside = () => [rand(-BOUNDS.x + 1.6, BOUNDS.x - 1.6), rand(-BOUNDS.z + 2, 1.5)];
    if (kind === 'tide') {
      this.side *= -1;
      ev.side = this.side;
      for (let i = 0; i < 4; i++) {
        const g = this.mark(-this.side * (BOUNDS.x - 0.55), -5 + i * 3, 0.42);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 4).rotateZ(-this.side * Math.PI / 2), glow(0x9af4ff, 0.85, 1.6));
        arrow.position.y = 0.45;
        g.add(arrow);
      }
    } else if (kind === 'vortex') {
      ev.spots = [[pick([-2, 0, 2]), pick([-3.6, -2, -0.6])]];
      const g = this.mark(ev.spots[0][0], ev.spots[0][1], 2.1);
      const swirl = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2), glow(0x7ae8ff, 0.5));
      swirl.material.map = this.textures.spiral;
      swirl.position.y = 0.02;
      swirl.userData.spin = 1.6;
      g.add(swirl);
      this.swirl = swirl;
    } else if (kind === 'pearls') {
      const chosen = [...foes].sort(() => Math.random() - 0.5).slice(0, 4).map((e) => [e.pos.x, e.pos.z]);
      while (chosen.length < 6) chosen.push(inside());
      ev.spots = chosen;
      chosen.forEach(([x, z]) => this.mark(x, z, 1.05, 0xffd8ff));
    } else if (kind === 'whale') {
      const crowd = foes.length ? pick(foes).pos : v3(0, 0, -2);
      ev.spots = [[clamp(crowd.x, -BOUNDS.x + 2.6, BOUNDS.x - 2.6), clamp(crowd.z, -BOUNDS.z + 2.8, 1)]];
      const g = this.mark(ev.spots[0][0], ev.spots[0][1], 2.8, 0x8ab8ff);
      const shade = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x041228, transparent: true, opacity: 0.45, depthWrite: false }));
      shade.scale.set(0.85, 1, 1.15);
      shade.position.y = 0.01;
      shade.userData.swim = true;
      g.add(shade);
    }
    this.pending = ev;
    this.b.app.ui.toast(t(`ev_${kind}_soon`));
    sfx.portal();
  }

  // An effect that lives for a while: fn gets its progress from 0 to 1.
  play(time, fn, done) { this.running.push({ t: 0, time, fn, done }); }

  splash(x, z, size = 1) {
    const V = this.b.vfx;
    for (let i = 0; i < 22 * size; i++) {
      const a = rand(0, TAU), s = rand(0.6, 3.6) * size;
      V.add.emit({ x, y: 0.2, z, vx: Math.cos(a) * s, vy: rand(3, 8) * size, vz: Math.sin(a) * s, life: rand(0.5, 1.1), s0: rand(0.1, 0.3), s1: 0.02, color: pick([0xbff4ff, 0x5ad8ff, 0xffffff]), boost: 1.8, gravity: 11, drag: 1, shape: pick([SHAPE.glow, SHAPE.bubble, SHAPE.glint]) });
    }
    V.ring(v3(x, 0.1, z), WATER, 1.9 * size, 0.55);
    V.ring(v3(x, 0.1, z), WATER, 3 * size, 0.8, 0.1);
  }

  // Slides a creature to a new place over a moment, with a little spin.
  carry(e, x, z, time, swirl = 0) {
    const from = e.pos.clone(), tx = clamp(x, -BOUNDS.x + e.radius, BOUNDS.x - e.radius), tz = clamp(z, -BOUNDS.z + e.radius, BOUNDS.z - 3);
    e.walk = null;
    this.play(time, (k) => {
      if (e.dead) return;
      const s = k * k * (3 - 2 * k), wind = swirl * Math.sin(k * Math.PI);
      e.pos.set(lerp(from.x, tx, s) + Math.cos(k * 8) * wind, 0, lerp(from.z, tz, s) + Math.sin(k * 8) * wind);
      e.body.position.y = Math.sin(k * Math.PI) * 0.5;
    }, () => { if (!e.dead) e.body.position.y = 0; });
  }

  hurt(e, share, element = 'ice') {
    if (e.dead) return;
    e.hit(0, -0.4, 1);
    this.b.damage(e, this.b.power * share, { element });
  }

  tide({ side }) {
    this.clearMarks();
    const B = this.b, depth = BOUNDS.z * 2;
    const geo = new THREE.PlaneGeometry(depth, 2.2, 60, 6);
    const base = geo.attributes.position.array.slice();
    const mat = new THREE.MeshBasicMaterial({ map: this.textures.foam, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const wave = new THREE.Mesh(geo, mat);
    wave.rotation.y = Math.PI / 2;
    wave.renderOrder = 6;
    // The crest alone is nearly edge-on from above, so a sheet of foam trails behind it.
    const wash = canvas(128, 4, (g) => {
      const fade = g.createLinearGradient(0, 0, 128, 0);
      fade.addColorStop(0, 'rgba(40,160,230,0)'); fade.addColorStop(0.7, 'rgba(120,225,255,0.65)'); fade.addColorStop(0.92, 'rgba(255,255,255,0.95)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade; g.fillRect(0, 0, 128, 4);
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3.4, depth).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wash, transparent: true, depthWrite: false }));
    sheet.scale.x = side;
    sheet.material.side = THREE.DoubleSide;
    sheet.renderOrder = 5;
    this.group.add(wave, sheet);
    const hit = new Set();
    sfx.splash(); sfx.portal();
    B.app.shake(0.4);
    this.play(1.7, (k) => {
      const x = side * lerp(-BOUNDS.x - 1.2, BOUNDS.x + 0.2, k);
      wave.position.set(x, 0.95 * Math.min(1, k * 4, (1 - k) * 5), 0);
      // A rolling crest that curls the way it travels.
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = base[i * 3], h = (base[i * 3 + 1] + 1.1) / 2.2;
        p.setY(i, base[i * 3 + 1] * (1 + Math.sin(u * 1.4 + this.clock * 9) * 0.18));
        p.setZ(i, side * (h * h * 2.1 + Math.sin(u * 2.3 - this.clock * 12) * 0.14 * h));
      }
      p.needsUpdate = true;
      mat.opacity = sheet.material.opacity = Math.min(1, (1 - k) * 4);
      sheet.position.set(x - side * 1.2, 0.12, 0);
      for (let i = 0; i < 7; i++) {
        const z = rand(-BOUNDS.z, BOUNDS.z);
        B.vfx.add.emit({ x: x + side * rand(0.3, 0.9), y: rand(0.4, 2), z, vx: side * rand(1, 4), vy: rand(0, 2.4), life: rand(0.3, 0.8), s0: rand(0.08, 0.26), s1: 0.02, color: pick([0xffffff, 0xbff4ff]), boost: 1.6, gravity: 6, shape: pick([SHAPE.bubble, SHAPE.glow]) });
      }
      B.alive().forEach((e, i) => {
        if (hit.has(e) || e.def.boss || (e.pos.x - x) * side > 0.4) return;
        hit.add(e);
        this.splash(e.pos.x, e.pos.z, 0.7);
        this.carry(e, side * (BOUNDS.x - e.radius - (i % 2) * 1.05), e.pos.z, 0.55);
        B.after(0.5, () => this.hurt(e, 0.9));
        buzz(16);
      });
    }, () => { this.drop(wave); this.drop(sheet); wash.dispose(); this.splash(side * BOUNDS.x, -2, 1.4); B.app.shake(0.6); });
    return 2.6;
  }

  vortex({ spots }) {
    const B = this.b, [cx, cz] = spots[0], swirl = this.swirl;
    swirl.userData.spin = 11;
    sfx.portal(); sfx.splash();
    B.vfx.pillar(v3(cx, 0, cz), WATER, 1.3, 6, 1.6, 2.4);
    const foes = B.alive().filter((e) => !e.def.boss);
    foes.forEach((e, i) => {
      const a = (i / Math.max(1, foes.length)) * TAU, r = foes.length > 1 ? 0.55 + (i % 2) * 0.6 : 0;
      this.carry(e, cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1.35, 1.1);
    });
    this.play(1.6, (k) => {
      swirl.material.opacity = 0.5 + Math.sin(k * Math.PI) * 0.5;
      swirl.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35);
      B.app.shake(0.04);
      for (let i = 0; i < 4; i++) {
        const a = rand(0, TAU), r = rand(1.4, 3);
        B.vfx.add.emit({ x: cx + Math.cos(a) * r, y: rand(0.1, 0.8), z: cz + Math.sin(a) * r, vx: -Math.sin(a) * 5 - Math.cos(a) * 3, vy: rand(0.2, 1.4), vz: Math.cos(a) * 5 - Math.sin(a) * 3, life: 0.5, s0: rand(0.1, 0.24), s1: 0.02, color: pick([0x7ae8ff, 0xc0a0ff, 0xffffff]), boost: 2.2, shape: pick([SHAPE.glint, SHAPE.bubble]) });
      }
    }, () => {
      this.clearMarks();
      this.splash(cx, cz, 1.6);
      B.app.wave(v3(cx, 0.4, cz), 1.2);
      B.app.shake(0.5); buzz(30);
      B.alive().filter((e) => !e.def.boss).forEach((e) => this.hurt(e, 0.45));
    });
    return 2.1;
  }

  pearls({ spots }) {
    const B = this.b;
    spots.forEach(([x, z], i) => {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 20), new THREE.MeshStandardMaterial({ color: 0xfff4ff, metalness: 0.35, roughness: 0.08, emissive: pick([0xb060c0, 0x4090c0, 0xc08040]), emissiveIntensity: 0.6 }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.2);
      pearl.add(halo);
      pearl.position.set(x, 30, z);
      this.group.add(pearl);
      const wait = i * 0.2;
      this.play(wait + 0.65, (k) => {
        const u = clamp((k * (wait + 0.65) - wait) / 0.65, 0, 1);
        pearl.position.y = lerp(10, 0.4, u * u);
        pearl.visible = u > 0;
        if (u > 0 && Math.random() < 0.8) B.vfx.add.emit({ x: x + rand(-0.2, 0.2), y: pearl.position.y + 0.3, z, vy: rand(1, 3), life: 0.5, s0: rand(0.15, 0.3), s1: 0.02, color: pick([0xffd0ff, 0xd0f0ff, 0xfff0c0]), boost: 2.4, shape: SHAPE.star });
      }, () => {
        this.drop(pearl);
        const at = v3(x, 0.5, z);
        B.vfx.impact(at, 'ice', true);
        B.vfx.burst(at, { core: 0xffffff, mid: 0xff9ae8, dark: 0x6a2a9a }, 1.3, 0.5);
        B.vfx.confetti(at, 16, 0.8);
        this.splash(x, z, 0.8);
        sfx.pop(); sfx.ice();
        B.app.shake(0.35); buzz(20);
        B.alive().filter((e) => Math.hypot(e.pos.x - x, e.pos.z - z) < 1.05 + e.radius).forEach((e) => { this.hurt(e, 1.5); B.addUlt(6); });
      });
    });
    B.after(spots.length * 0.2 + 0.5, () => this.clearMarks());
    return spots.length * 0.2 + 1.3;
  }

  whale({ spots }) {
    const B = this.b, [cx, cz] = spots[0];
    const { whale, face, tail } = makeWhale();
    whale.scale.setScalar(1.45);
    this.group.add(whale);
    this.face = face;
    sfx.voice('wheee', 0.9); sfx.splash();
    this.splash(cx, -BOUNDS.z - 1.5, 2);
    // Up from behind the far wall, a somersault, and down on her own shadow.
    this.play(1.55, (k) => {
      const z = lerp(-BOUNDS.z - 4, cz, k), y = lerp(-1, 1.1, k) + Math.sin(k * Math.PI) * 5.5;
      whale.position.set(lerp(cx - 2.5, cx, k), y, z);
      whale.rotation.x = lerp(-1, -0.42, k);
      whale.rotation.z = Math.sin(k * Math.PI) * 0.25;
      tail.rotation.x = Math.sin(this.clock * 12) * 0.5;
      B.app.shake(0.02);
      for (let i = 0; i < 3; i++) B.vfx.add.emit({ x: whale.position.x + rand(-1, 1), y: y - 0.4, z: z + rand(-1.4, 0.6), vx: rand(-1, 1), vy: rand(-1, 1), life: rand(0.5, 1), s0: rand(0.1, 0.28), s1: 0.02, color: pick([0xbff4ff, 0xffffff]), boost: 1.8, gravity: 7, shape: pick([SHAPE.bubble, SHAPE.glow]) });
    }, () => {
      this.clearMarks();
      face.react('laugh', 1.5);
      this.splash(cx, cz, 3);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.splash(cx + Math.cos(a) * 2.4, cz + Math.sin(a) * 2.4, 0.5); }
      B.vfx.pillar(v3(cx, 0, cz), WATER, 2, 8, 1, 1);
      B.app.hitstop(0.14); B.app.shake(1); B.app.wave(v3(cx, 0.5, cz), 1.8); B.app.flash(0xbff4ff, 0.55);
      sfx.explode(); sfx.splash();
      buzz([40, 40, 80]);
      B.alive().forEach((e) => {
        const dx = e.pos.x - cx, dz = e.pos.z - cz, d = Math.hypot(dx, dz) || 0.01;
        if (d > 2.9 + e.radius) return;
        if (!e.def.boss) this.carry(e, cx + (dx / d) * 3.2, cz + (dz / d) * 3.2, 0.5);
        B.after(0.45, () => this.hurt(e, e.def.boss ? 1.6 : 2.2));
      });
      // She bounces off and dives away over the side.
      const from = whale.position.clone();
      this.play(1.1, (k) => {
        whale.position.set(from.x + k * (BOUNDS.x + 5), from.y + Math.sin(k * Math.PI) * 3.5 - k * 3, from.z - k * 2);
        whale.rotation.z = -k * 1.4;
        whale.rotation.x = -0.42 + k * 1.2;
      }, () => { this.drop(whale); this.face = null; });
    });
    return 3.1;
  }

  update(dt) {
    this.clock += dt;
    this.face?.update(dt);
    for (const m of this.marks) {
      const age = this.clock - m.born;
      m.g.scale.setScalar(Math.min(1, age * 4) * (1 + Math.sin(this.clock * 5) * 0.03));
      m.fill.material.opacity = 0.16 + Math.sin(this.clock * 6) * 0.08;
      for (const c of m.g.children) {
        if (c.userData.spin) c.rotation.y -= dt * c.userData.spin;
        if (c.userData.swim) c.position.x = Math.sin(this.clock * 1.6) * 0.5;
      }
      if (Math.random() < dt * 5) this.b.vfx.add.emit({ x: m.g.position.x + rand(-0.6, 0.6), y: 0.1, z: m.g.position.z + rand(-0.6, 0.6), vy: rand(0.5, 1.4), life: 1.1, s0: rand(0.08, 0.18), color: 0xcff6ff, boost: 1.6, shape: SHAPE.bubble });
    }
    for (let i = this.running.length - 1; i >= 0; i--) {
      const r = this.running[i];
      if (!r) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.time);
      r.fn(k);
      if (k >= 1) { this.running.splice(this.running.indexOf(r), 1); r.done?.(); }
    }
  }

  dispose() {
    this.running.length = 0;
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.b.scene.remove(this.group);
    Object.values(this.textures).forEach((tex) => tex.dispose());
  }
}
