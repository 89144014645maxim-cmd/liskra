// Little scenes the fox plays on its own or when petted. Each act only fills a "pose" of
// offsets on top of the rig, so it can never leave the fox in a broken state.
import * as THREE from 'three';
import { TAU, rand, clamp } from '../core/math.js';
import { canvasTex, SHAPE, glowTexture, starTexture } from '../gfx/textures.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { sfx } from '../core/audio.js';

const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const bump = (x) => Math.sin(clamp(x, 0, 1) * Math.PI);
// 0 → 1 → 0 with soft edges: in during [0,a], out during [b,1].
const hold = (x, a = 0.2, b = 0.8) => ease(x / a) * (1 - ease((x - b) / (1 - b)));
const RAINBOW = [0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff];

export const emptyPose = () => ({ yaw: 0, pitch: 0, roll: 0, h: 0, sq: 1, headX: 0, headY: 0, headZ: 0, lookX: null, lookY: null, talk: null, earBack: 0, earSpread: 0, paws: [null, null, null, null] });

// Fires once when the act's progress passes `k`.
const at = (hero, act, k, fn) => {
  const id = `k${k}`;
  if (act.p >= k && !act.done[id]) { act.done[id] = true; fn(); }
};

function headPoint(hero, forward = 0.5, up = 0) {
  const v = hero.head.getWorldPosition(new THREE.Vector3());
  v.z += forward * hero.size;
  v.y += up * hero.size;
  return v;
}

function spray(hero, n, o) {
  const p = o.from || headPoint(hero, 0.3, 0.3);
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.3, 1);
    hero.vfx.add.emit({ x: p.x + Math.cos(a) * (o.r || 0.2), y: p.y + rand(-0.15, 0.25), z: p.z, vx: Math.cos(a) * (o.v || 1) * s, vy: rand(...(o.up || [0.4, 1.8])), vz: Math.sin(a) * (o.v || 1) * s * 0.5 + (o.fwd || 0), life: rand(0.6, 1.2), s0: rand(...(o.s || [0.14, 0.3])), s1: 0.02, color: o.colors[i % o.colors.length], boost: o.boost || 1.8, gravity: o.g ?? 0, drag: 2, shape: o.shape, spin: rand(-4, 4) });
  }
}

const hearts = (hero, n = 8) => spray(hero, n, { colors: [0xff5a8a, 0xff9ac0, 0xff7aa8], shape: SHAPE.heart, s: [0.2, 0.36], up: [0.6, 2], g: -0.6 });

let zTex = null, wingTex = null;
export function zTexture() {
  zTex ||= canvasTex(96, 96, (g) => {
    g.font = '900 78px Rubik, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeStyle = '#3a2a8a';
    g.strokeText('z', 48, 46);
    g.fillStyle = '#dff0ff';
    g.fillText('z', 48, 46);
  });
  zTex.userData.shared = true;
  return zTex;
}
function wingTexture() {
  wingTex ||= canvasTex(128, 128, (g) => {
    const lobe = (x, y, rx, ry, rot, c1, c2) => {
      const gr = g.createRadialGradient(x - 8, y - 8, 4, x, y, Math.max(rx, ry));
      gr.addColorStop(0, c1);
      gr.addColorStop(1, c2);
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill();
      g.lineWidth = 4; g.strokeStyle = '#2a1650'; g.stroke();
    };
    lobe(68, 48, 56, 36, -0.5, '#fff6b0', '#4cc9ff');
    lobe(48, 92, 38, 28, 0.5, '#ffd0f0', '#b46cff');
    g.fillStyle = '#fff';
    for (const [x, y, r] of [[92, 36, 8], [72, 52, 5], [46, 96, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  });
  wingTex.userData.shared = true;
  return wingTex;
}

let flakeTex = null, noteTex = null;
function flakeTexture() {
  flakeTex ||= canvasTex(128, 128, (g) => {
    g.translate(64, 64);
    g.lineCap = 'round';
    for (const [w, c] of [[13, '#3a78c8'], [6, '#ffffff']]) {
      g.lineWidth = w; g.strokeStyle = c;
      for (let i = 0; i < 6; i++) {
        g.save(); g.rotate((i / 6) * TAU);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -50); g.moveTo(0, -30); g.lineTo(-14, -44); g.moveTo(0, -30); g.lineTo(14, -44); g.stroke();
        g.restore();
      }
    }
  });
  flakeTex.userData.shared = true;
  return flakeTex;
}
function noteTexture() {
  noteTex ||= canvasTex(96, 96, (g) => {
    g.font = '900 80px Rubik, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#2a1650';
    g.strokeText('♪', 48, 50);
    g.fillStyle = '#ffffff';
    g.fillText('♪', 48, 50);
  });
  noteTex.userData.shared = true;
  return noteTex;
}
// A floating prop sprite that belongs to one act.
function sprite(hero, map, size, color = 0xffffff) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false }));
  s.scale.setScalar(size);
  hero.root.add(s);
  return s;
}
const drop = (hero, s) => { hero.root.remove(s); s.material.dispose(); };

function makeButterfly() {
  const b = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: wingTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const geo = new THREE.PlaneGeometry(0.22, 0.22).translate(0.11, 0, 0);
  b.wings = [1, -1].map((s) => {
    const w = new THREE.Mesh(geo, mat);
    w.scale.x = s;
    b.add(w);
    return w;
  });
  b.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.12, 4, 8), new THREE.MeshBasicMaterial({ color: 0x2a1650 })));
  return b;
}

export const ACTS = {
  look: { dur: 1.8, run(h, a, p) { p.lookX = Math.sin(a.t * 3.6); p.headZ = p.lookX * 0.1; p.headY = p.lookX * 0.16; } },
  tilt: { dur: 1.6, run(h, a, p) { p.headZ = hold(a.p) * 0.34 * a.side; p.lookY = -0.2; }, start(h) { h.face.react('surprised', 1.1); sfx.voice('mew', 0.25); } },
  hop: { dur: 1.1, run(h, a, p) { p.h = bump(a.p * 2 % 1) * 0.35; p.sq = 1 + Math.sin(a.p * TAU * 2) * 0.1; }, start(h) { h.face.react('happy', 1.1); } },
  yawn: {
    dur: 1.8,
    run(h, a, p) { const k = bump(a.p); p.headX = -k * 0.32; p.talk = k; p.sq = 1 + k * 0.1; p.earBack = -k * 0.4; },
    start(h) { h.face.react('sleepy', 1.7); sfx.voice('yawn', 0.3); },
  },

  // Cat stretch: front down, tail end up, then a happy shiver.
  stretch: {
    dur: 2.4,
    run(h, a, p) {
      const k = hold(a.p, 0.3, 0.65);
      p.pitch = k * 0.42; p.headX = -k * 0.4; p.sq = 1 - k * 0.12; p.earBack = -k * 0.5; p.h = k * 0.1;
      p.paws[0] = [-0.24, 0.42 - k * 0.3, 0.22 + k * 0.36];
      p.paws[1] = [0.24, 0.42 - k * 0.3, 0.22 + k * 0.36];
      if (a.p > 0.7) p.yaw = Math.sin(a.t * 40) * 0.12 * (1 - a.p) * 3;
      at(h, a, 0.1, () => h.face.react('sleepy', 1.5));
      at(h, a, 0.72, () => { h.face.react('happy', 0.8); spray(h, 7, { colors: [0xfff0a0], shape: SHAPE.glint }); });
    },
  },

  // Chases its own tail until the world spins.
  chase: {
    dur: 3.4,
    run(h, a, p) {
      const spin = Math.min(a.p / 0.62, 1);
      p.yaw = a.side * TAU * 4 * ease(spin);
      p.h = a.p < 0.62 ? Math.abs(Math.sin(a.t * 11)) * 0.16 : 0;
      p.lookX = a.p < 0.62 ? -a.side : null;
      p.headZ = a.p < 0.62 ? a.side * 0.2 : 0;
      at(h, a, 0.02, () => { h.face.react('wheee', 1.9); sfx.voice('yip', 0.3); });
      at(h, a, 0.62, () => { h.face.react('dizzy', 1.2); h.sq.kick(-4); sfx.voice('squeak', 0.35); });
      if (a.p > 0.62 && a.p < 0.95) {
        const k = 1 - (a.p - 0.62) / 0.33;
        p.roll = Math.sin(a.t * 9) * 0.16 * k; p.headZ = Math.sin(a.t * 9 + 1) * 0.2 * k;
        const c = headPoint(h, 0, 0.55);
        if (Math.random() < 0.4) h.vfx.add.emit({ x: c.x + Math.cos(a.t * 8) * 0.55, y: c.y, z: c.z + Math.sin(a.t * 8) * 0.3, life: 0.3, s0: 0.24, s1: 0.05, color: 0xffe14a, boost: 2.4, shape: SHAPE.star });
      }
      at(h, a, 0.95, () => h.face.react('happy', 0.8));
    },
  },

  // Aaa... aaa... CHOO, with a puff of its own element.
  sneeze: {
    dur: 2.3,
    run(h, a, p) {
      if (a.p < 0.55) {
        const k = a.p / 0.55, pulse = Math.abs(Math.sin(k * Math.PI * 2.5));
        p.headX = -k * 0.34 - pulse * 0.06; p.sq = 1 + k * 0.12; p.earBack = -k * 0.6; p.talk = pulse * 0.6;
      } else {
        const k = 1 - ease((a.p - 0.55) / 0.3);
        p.headX = k * 0.42; p.pitch = k * 0.22; p.earBack = k * 0.3;
      }
      at(h, a, 0.04, () => h.face.react('sleepy', 1.2));
      at(h, a, 0.55, () => {
        sfx.voice('achoo', 0.55);
        h.face.react('hurt', 0.45);
        h.sq.kick(-7); h.hop.kick(3); h.ears.forEach((e) => e.kick(14));
        const el = ELEMENTS[h.element], from = headPoint(h, 0.55, -0.05);
        spray(h, 34, { from, colors: [el.core, el.mid, el.mid], shape: h.element === 'ice' ? SHAPE.snow : SHAPE.flame, s: [0.18, 0.42], v: 2.2, up: [-0.3, 1.4], fwd: 3.2, boost: 2.2 });
        h.vfx.add.emit({ x: from.x, y: from.y, z: from.z, life: 0.25, s0: 1.3, s1: 0.2, color: el.mid, boost: 2, shape: SHAPE.glow });
      });
      at(h, a, 0.75, () => h.face.react('surprised', 0.7));
    },
  },

  // A butterfly visits, the fox follows it with its eyes, gets it on the nose and pounces.
  butterfly: {
    dur: 6,
    start(h, a) { a.bf = makeButterfly(); h.root.add(a.bf); },
    end(h, a) { h.root.remove(a.bf); a.bf.traverse((m) => m.geometry?.dispose()); a.bf.wings[0].material.dispose(); },
    run(h, a, p) {
      const nose = new THREE.Vector3(0, 0.93, 0.66), pos = a.bf.position;
      if (a.p < 0.45) {
        const k = a.p / 0.45;
        pos.set(a.side * (1.5 - k * 1.5) + Math.sin(a.t * 3.1) * 0.35 * (1 - k), 1.5 + Math.sin(a.t * 4.3) * 0.2 - k * 0.5, 0.5 + Math.cos(a.t * 2.2) * 0.3 * (1 - k));
        pos.lerp(nose, ease((k - 0.7) / 0.3));
      } else if (a.p < 0.7) pos.copy(nose);
      else {
        const k = (a.p - 0.7) / 0.3;
        pos.set(-a.side * k * 1.8 + Math.sin(a.t * 6) * 0.15, 0.93 + k * 1.9, 0.66 - k * 0.4);
      }
      p.lookX = clamp(pos.x * 1.1, -1, 1);
      p.lookY = clamp((1.1 - pos.y) * 1.4, -1, 1);
      p.headY = clamp(pos.x * 0.3, -0.35, 0.35);
      const flap = a.p > 0.45 && a.p < 0.7 ? Math.sin(a.t * 6) * 0.5 + 0.5 : Math.sin(a.t * 26) * 0.9 + 0.2;
      a.bf.wings[0].rotation.y = -flap;
      a.bf.wings[1].rotation.y = flap;
      a.bf.scale.setScalar(Math.min(1, a.p * 8) * (1 - ease((a.p - 0.92) / 0.08)));
      at(h, a, 0.46, () => { h.face.react('surprised', 1.2); sfx.voice('mew', 0.3); });
      if (a.p > 0.7 && a.p < 0.86) {
        const k = bump((a.p - 0.7) / 0.16);
        p.h = k * 0.75; p.pitch = -k * 0.2;
        p.paws[0] = [-0.3, 0.42 + k * 0.45, 0.3];
        p.paws[1] = [0.3, 0.42 + k * 0.45, 0.3];
      }
      at(h, a, 0.7, () => { h.face.react('wheee', 1); h.sq.kick(5); sfx.voice('wheee', 0.35); });
      at(h, a, 0.87, () => { h.sq.kick(-4); h.face.react('happy', 0.9); });
      if (Math.random() < 0.25) {
        const w = a.bf.getWorldPosition(new THREE.Vector3());
        h.vfx.add.emit({ x: w.x, y: w.y, z: w.z, vy: -0.3, life: 0.6, s0: 0.1, s1: 0.01, color: RAINBOW[Math.floor(Math.random() * 5)], boost: 2.4, shape: SHAPE.glint });
      }
    },
  },

  // Dozes off after a long wait. Lasts until something wakes it.
  sleep: {
    dur: Infinity,
    start(h, a) {
      a.zs = [0, 1, 2].map(() => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture(), transparent: true, depthWrite: false }));
        h.root.add(s);
        return s;
      });
    },
    end(h, a) { a.zs.forEach((s) => { h.root.remove(s); s.material.dispose(); }); },
    run(h, a, p) {
      const k = ease(a.t / 1.4), breathe = Math.sin(a.t * 1.7);
      h.face.react(a.t < 1 ? 'sleepy' : 'asleep', 0.2);
      p.sq = 1 - k * 0.16 + breathe * 0.045 * k;
      p.headX = k * 0.34; p.headZ = k * 0.3 * a.side; p.h = 0;
      p.earBack = -k * 0.6; p.earSpread = k * 0.45;
      p.talk = 0;
      p.paws[0] = [-0.22, 0.42 - k * 0.3, 0.22 + k * 0.2];
      p.paws[1] = [0.22, 0.42 - k * 0.3, 0.22 + k * 0.2];
      a.zs.forEach((s, i) => {
        const u = (a.t * 0.42 + i / 3) % 1;
        s.position.set(a.side * (0.45 + u * 0.55) + Math.sin(u * 8) * 0.08, 1.25 + u * 0.85, 0.3);
        s.scale.setScalar((0.14 + u * 0.24) * k);
        s.material.opacity = bump(u);
      });
      if (Math.floor(a.t / 3.4) !== a.beat) { a.beat = Math.floor(a.t / 3.4); if (a.beat > 0) sfx.voice('snore', 0.2); }
    },
  },

  // Startled awake, then a shake to get the fur back in order.
  wake: {
    dur: 1.6,
    start(h) { h.face.react('surprised', 0.7); h.hop.kick(5.5); h.sq.kick(6); h.ears.forEach((e) => e.kick(16)); sfx.voice('squeak', 0.45); },
    run(h, a, p) {
      if (a.p > 0.45) { const k = 1 - (a.p - 0.45) / 0.55; p.yaw = Math.sin(a.t * 34) * 0.34 * k; p.roll = Math.sin(a.t * 30) * 0.12 * k; p.earSpread = k * 0.4; }
      at(h, a, 0.46, () => { h.face.react('happy', 0.9); spray(h, 18, { from: headPoint(h, 0, 0), colors: [0xfff4d0, ELEMENTS[h.element].mid], shape: SHAPE.glint, v: 3, r: 0.6 }); });
    },
  },

  // Licks a paw and washes its face in little circles, then sparkles.
  wash: {
    dur: 3.2,
    run(h, a, p) {
      const k = hold(a.p, 0.15, 0.8), c = a.t * 11;
      const s = a.side > 0 ? 1 : 0;
      p.paws[s] = [a.side * (0.24 - k * 0.04) + Math.cos(c) * 0.07 * k, 0.42 + k * 0.48 + Math.sin(c) * 0.11 * k, 0.22 + k * 0.34];
      p.headZ = a.side * (0.22 * k + Math.sin(c) * 0.06 * k); p.headX = k * 0.14; p.roll = -a.side * 0.05 * k;
      p.talk = a.p < 0.18 ? bump(a.p / 0.18) * 0.7 : 0;
      at(h, a, 0.12, () => h.face.react('asleep', 1.9));
      at(h, a, 0.82, () => { h.face.react('happy', 0.9); h.sq.kick(3); spray(h, 9, { colors: [0xffffff, 0xbfeaff, 0xfff0a0], shape: SHAPE.glint, r: 0.5 }); sfx.voice('mew', 0.3); });
    },
  },

  // A single snowflake picks the nose to land on. Brrr.
  snowflake: {
    dur: 4,
    start(h, a) { a.flake = sprite(h, flakeTexture(), 0.24); },
    end(h, a) { drop(h, a.flake); },
    run(h, a, p) {
      const k = Math.min(1, a.p / 0.55), pos = a.flake.position;
      pos.set(a.side * (1 - k) * 0.7 + Math.sin(a.t * 3) * 0.18 * (1 - k), 2.3 - ease(k) * 1.36, 0.55 + 0.2 * k);
      a.flake.material.rotation = a.t * 1.7;
      a.flake.visible = a.p < 0.64;
      if (a.p < 0.55) { p.lookX = clamp(pos.x * 1.6, -1, 1); p.lookY = clamp((1.2 - pos.y) * 1.2, -1, 1); p.headX = -0.2 * bump(k); p.headY = pos.x * 0.25; }
      else if (a.p < 0.66) { p.lookX = 0; p.lookY = 0.9; }
      at(h, a, 0.02, () => h.face.react('surprised', 1.6));
      at(h, a, 0.55, () => { h.face.react('surprised', 0.5); sfx.voice('squeak', 0.3); });
      if (a.p > 0.66 && a.p < 0.92) {
        const s = 1 - (a.p - 0.66) / 0.26;
        p.yaw = Math.sin(a.t * 46) * 0.14 * s; p.sq = 1 - 0.09 * s; p.earBack = -0.6 * s; p.earSpread = 0.35 * s;
      }
      at(h, a, 0.66, () => { h.face.react('hurt', 0.8); spray(h, 14, { from: headPoint(h, 0.5, 0), colors: [0xffffff, 0xbfeaff], shape: SHAPE.snow, v: 1.8 }); });
      at(h, a, 0.9, () => { h.face.react('happy', 1); hearts(h, 4); });
    },
  },

  // Snow dumps off a branch onto the fox, who shakes it off everywhere.
  shake: {
    dur: 2.8,
    run(h, a, p) {
      if (a.p < 0.4) {
        p.sq = 1 - ease((a.p - 0.14) / 0.1) * 0.18; p.earBack = -0.5; p.earSpread = a.p > 0.16 ? 0.6 : 0;
        p.lookY = a.p < 0.14 ? -0.9 : 0.6;
        if (a.p < 0.16) {
          const c = headPoint(h, 0.2, 1.5);
          for (let i = 0; i < 2; i++) h.vfx.add.emit({ x: c.x + rand(-0.4, 0.4), y: c.y, z: c.z + rand(-0.2, 0.2), vy: -5, life: 0.3, s0: rand(0.18, 0.4), color: 0xeaf6ff, boost: 1.2, shape: SHAPE.snow });
        }
      } else if (a.p < 0.85) {
        const k = bump((a.p - 0.4) / 0.45);
        p.yaw = Math.sin(a.t * 33) * 0.5 * k; p.roll = Math.sin(a.t * 29) * 0.14 * k; p.headZ = -Math.sin(a.t * 33) * 0.24 * k; p.earSpread = 0.5 * k;
        if (Math.random() < k * 0.9) spray(h, 3, { from: headPoint(h, 0, -0.2), colors: [0xffffff, 0xcfeaff], shape: SHAPE.snow, v: 4.2, up: [0, 2.4], g: 5, s: [0.14, 0.3] });
      }
      at(h, a, 0.01, () => h.face.react('surprised', 0.5));
      at(h, a, 0.15, () => { h.face.react('dizzy', 0.7); h.sq.kick(-6); sfx.voice('squeak', 0.4); });
      at(h, a, 0.4, () => h.face.react('determined', 0.9));
      at(h, a, 0.86, () => { h.face.react('happy', 0.9); sfx.voice('hehe', 0.3); });
    },
  },

  // Three sparks in the air... and one on the nose.
  juggle: {
    dur: 4.2,
    start(h, a) { a.balls = [0xffd24a, 0x5ad8ff, 0xff6ab0].map((color) => sprite(h, glowTexture(), 0.34, color)); h.face.react('determined', 2.6); },
    end(h, a) { a.balls.forEach((b) => drop(h, b)); },
    run(h, a, p) {
      const failing = a.p > 0.68;
      a.balls.forEach((b, i) => {
        const u = (a.t * 0.95 + i / 3) % 1;
        const x = (u < 0.5 ? 1 : -1) * (1 - Math.abs(((u * 2) % 1) * 2 - 1) * 0.15) * Math.cos(((u * 2) % 1) * Math.PI) * 0.52;
        b.position.set(x, 0.98 + Math.sin(((u * 2) % 1) * Math.PI) * 0.74, 0.66);
        b.visible = !failing || i === 0;
        b.scale.setScalar(0.34 * Math.min(1, a.p * 8));
        if (Math.random() < 0.18 && b.visible) { const w = b.getWorldPosition(new THREE.Vector3()); h.vfx.add.emit({ x: w.x, y: w.y, z: w.z, life: 0.35, s0: 0.14, s1: 0.01, color: b.material.color.getHex(), boost: 2.6, shape: SHAPE.glint }); }
      });
      if (!failing) {
        const s = Math.sin(a.t * 9);
        p.paws[0] = [-0.42, 0.66 + Math.max(0, s) * 0.2, 0.4];
        p.paws[1] = [0.42, 0.66 + Math.max(0, -s) * 0.2, 0.4];
        p.lookX = Math.sin(a.t * 6) * 0.8; p.lookY = -0.7; p.headX = -0.14; p.roll = s * 0.05;
      } else {
        const k = Math.min(1, (a.p - 0.68) / 0.12);
        a.balls[0].position.set(0, 1.85 - k * k * 0.93, 0.68);
        a.balls[0].visible = k < 1;
        p.lookY = k < 1 ? -0.9 + k * 1.6 : 0.3;
      }
      at(h, a, 0.8, () => {
        h.face.react('dizzy', 0.8); h.sq.kick(-7); h.ears.forEach((e) => e.kick(14)); sfx.voice('squeak', 0.5);
        spray(h, 22, { from: headPoint(h, 0.5, 0), colors: [0xffd24a, 0xfff6c0], shape: SHAPE.star, v: 2.8 });
      });
      at(h, a, 0.93, () => { h.face.react('happy', 0.9); sfx.voice('hehe', 0.4); });
    },
  },

  backflip: {
    dur: 1.9,
    run(h, a, p) {
      const air = clamp((a.p - 0.22) / 0.5, 0, 1);
      p.sq = a.p < 0.22 ? 1 - bump(a.p / 0.44) * 0.26 : 1 + bump(air) * 0.14;
      p.pitch = -TAU * ease(air);
      p.h = bump(air) * 1.0;
      p.paws[0] = [-0.5, 0.5 + bump(air) * 0.3, 0.2];
      p.paws[1] = [0.5, 0.5 + bump(air) * 0.3, 0.2];
      if (air > 0 && air < 1) {
        const q = headPoint(h, 0, -0.3);
        h.vfx.add.emit({ x: q.x, y: q.y, z: q.z, life: 0.55, s0: 0.3, s1: 0.02, color: RAINBOW[Math.floor(a.t * 22) % 5], boost: 2.6, shape: SHAPE.glint });
      }
      at(h, a, 0.04, () => h.face.react('determined', 0.5));
      at(h, a, 0.22, () => { h.face.react('wheee', 1); sfx.voice('wheee', 0.45); });
      at(h, a, 0.72, () => {
        h.sq.kick(-8); h.face.react('happy', 0.8); sfx.pop();
        h.vfx.dust(h.root.position, 12, 0xfff0d8, 1.1);
        spray(h, 14, { colors: RAINBOW, shape: SHAPE.star, v: 2.8 });
      });
    },
  },

  // Hic! A little flame pops out. Hic! A bigger one.
  hiccup: {
    dur: 3.6,
    run(h, a, p) {
      for (const [when, power] of [[0.14, 1], [0.38, 1.4], [0.66, 2.6]]) {
        const d = (a.p - when) * 6;
        if (d > 0 && d < 1) { p.h = bump(d) * 0.16 * power; p.headX = -bump(d) * 0.2; p.earBack = bump(d) * 0.3; p.talk = bump(d); }
        at(h, a, when, () => {
          h.face.react(power > 2 ? 'hurt' : 'surprised', 0.6);
          h.sq.kick(3 * power); h.ears.forEach((e) => e.kick(6 * power));
          sfx.voice('squeak', 0.25 + power * 0.1);
          const el = ELEMENTS[h.element], from = headPoint(h, 0.62, -0.1);
          spray(h, Math.round(8 * power), { from, colors: [el.core, el.mid], shape: h.element === 'ice' ? SHAPE.snow : SHAPE.flame, v: 0.8 * power, up: [0.2, 1.6], fwd: 1.4 * power, s: [0.16, 0.2 + 0.14 * power], boost: 2.4 });
          if (power > 2) h.vfx.add.emit({ x: from.x, y: from.y, z: from.z, life: 0.3, s0: 1.8, s1: 0.2, color: el.mid, boost: 2.2, shape: SHAPE.glow });
        });
      }
      at(h, a, 0.84, () => { h.face.react('smug', 0.9); });
    },
  },

  // A little song with real floating notes.
  sing: {
    dur: 3.6,
    start(h, a) { a.notes = [0xffe14a, 0x5ad8ff, 0xff7ab8, 0x8affb0].map((c) => sprite(h, noteTexture(), 0.3, c)); h.face.react('happy', 3.5); },
    end(h, a) { a.notes.forEach((n) => drop(h, n)); },
    run(h, a, p) {
      const beat = a.t * 3.2;
      p.roll = Math.sin(beat * Math.PI) * 0.1; p.headZ = Math.sin(beat * Math.PI) * 0.24; p.headX = -0.16;
      p.talk = a.p < 0.9 ? Math.abs(Math.sin(beat * Math.PI)) : 0;
      p.h = Math.abs(Math.sin(beat * Math.PI)) * 0.07;
      a.notes.forEach((n, i) => {
        const u = (a.t * 0.55 + i / 4) % 1, side = i % 2 ? 1 : -1;
        n.position.set(side * (0.35 + u * 0.75) + Math.sin(u * 9 + i) * 0.1, 0.95 + u * 1.3, 0.55);
        n.material.opacity = bump(u) * (1 - ease((a.p - 0.85) / 0.15));
        n.scale.setScalar(0.2 + u * 0.18);
      });
      if (Math.floor(beat) !== a.beat && a.p < 0.85) { a.beat = Math.floor(beat); if (a.beat % 2 === 0) sfx.voice('mew', 0.16); }
      at(h, a, 0.9, () => hearts(h, 7));
    },
  },

  // Peek... a... BOO!
  peek: {
    dur: 2.4,
    start(h) { h.face.react('happy', 0.3); sfx.voice('mew', 0.3); },
    run(h, a, p) {
      if (a.p < 0.56) {
        p.paws[0] = [-0.19, 1.1, 0.66]; p.paws[1] = [0.19, 1.1, 0.66];
        p.headX = 0.16; p.sq = 1 - 0.08 * ease(a.p / 0.4);
      } else {
        const k = 1 - ease((a.p - 0.56) / 0.4);
        p.paws[0] = [-0.55, 0.72, 0.3]; p.paws[1] = [0.55, 0.72, 0.3];
        p.h = bump((a.p - 0.56) / 0.25) * 0.42; p.headZ = Math.sin(a.t * 14) * 0.14 * k; p.talk = k;
      }
      at(h, a, 0.56, () => { h.face.react('wheee', 0.9); h.sq.kick(7); sfx.voice('yip', 0.55); hearts(h, 8); spray(h, 16, { colors: RAINBOW, shape: SHAPE.star, v: 3, r: 0.5 }); });
    },
  },

  // Finds a tiny present. What can be inside?
  present: {
    dur: 4,
    start(h, a) {
      const box = new THREE.Group();
      const paper = new THREE.MeshStandardMaterial({ color: 0xe8405a, roughness: 0.35, emissive: 0x2a0408 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd04a, roughness: 0.25, metalness: 0.7, emissive: 0x4a2a00 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.3), paper);
      body.position.y = 0.13;
      const lid = new THREE.Group();
      lid.position.y = 0.3;
      lid.add(new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.08, 0.35), paper), new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.36), gold));
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 8, 18), gold);
        loop.position.set(s * 0.055, 0.09, 0);
        loop.rotation.z = s * 0.6;
        lid.add(loop);
      }
      box.add(body, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.27, 0.31), gold).translateY(0.13), lid);
      box.position.set(a.side * 0.18, 0, 0.86);
      a.box = box;
      a.lid = lid;
      a.star = sprite(h, starTexture(), 0.4, 0xffe27a);
      a.star.visible = false;
      h.root.add(box);
    },
    end(h, a) {
      h.root.remove(a.box);
      a.box.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
      drop(h, a.star);
    },
    run(h, a, p) {
      const appear = ease(a.p / 0.12), gone = ease((a.p - 0.9) / 0.1);
      a.box.scale.setScalar(Math.max(0.01, appear * (1 - gone)));
      p.lookX = a.side * 0.3; p.lookY = a.p < 0.5 ? 0.9 : -0.6;
      p.headX = a.p < 0.5 ? 0.2 : -0.2;
      if (a.p < 0.45) {
        a.box.rotation.z = Math.sin(a.t * 26) * 0.14 * ease((a.p - 0.18) / 0.25);
        p.pitch = hold(a.p / 0.45, 0.3, 0.8) * 0.2;
      } else {
        a.box.rotation.z = 0;
        const k = (a.p - 0.45) / 0.45;
        a.lid.position.set(a.side * k * 0.5, 0.3 + bump(Math.min(1, k * 1.6)) * 0.45, 0);
        a.lid.rotation.z = -a.side * k * 4;
        a.lid.visible = k < 0.65;
        a.star.visible = a.p < 0.9;
        a.star.position.set(a.side * 0.18, 0.3 + ease(k * 1.5) * 1.5, 0.86);
        a.star.material.rotation = a.t * 4;
        a.star.scale.setScalar(0.4 * (1 + Math.sin(a.t * 9) * 0.1));
      }
      at(h, a, 0.04, () => { h.face.react('surprised', 1.6); sfx.voice('mew', 0.35); });
      at(h, a, 0.45, () => {
        h.face.react('wheee', 1.4); h.hop.kick(3.5); h.sq.kick(5); sfx.pop(); sfx.reveal();
        const q = h.root.position;
        h.vfx.confetti(new THREE.Vector3(q.x + a.side * 0.18 * h.size, 0.4, q.z + 0.86 * h.size), 30, 0.8);
      });
      at(h, a, 0.7, () => hearts(h, 8));
    },
  },

  // ---- petting ------------------------------------------------------------------
  giggle: {
    dur: 1.3,
    start(h) { h.face.react('happy', 1.3); h.sq.kick(-4); sfx.voice('hehe', 0.55); hearts(h, 9); },
    run(h, a, p) { const k = 1 - a.p; p.roll = Math.sin(a.t * 24) * 0.11 * k; p.h = Math.abs(Math.sin(a.t * 13)) * 0.16 * k; p.earSpread = 0.3 * k; },
  },
  nuzzle: {
    dur: 1.9,
    start(h) { h.face.react('happy', 1.8); sfx.voice('mew', 0.5); },
    run(h, a, p) {
      const k = hold(a.p, 0.25, 0.7);
      p.pitch = k * 0.3; p.headX = -k * 0.2; p.headZ = Math.sin(a.t * 6) * 0.24 * k; p.earBack = -k * 0.35; p.sq = 1 + k * 0.05;
      at(h, a, 0.25, () => hearts(h, 6));
      at(h, a, 0.55, () => hearts(h, 6));
    },
  },
  roll: {
    dur: 1.5,
    start(h) { h.face.react('wheee', 1.3); sfx.voice('wheee', 0.45); },
    run(h, a, p) {
      const k = ease(a.p / 0.75);
      p.roll = a.side * TAU * k;
      p.h = bump(a.p / 0.75) * 0.85;
      p.paws[0] = [-0.46, 0.68, 0.2];
      p.paws[1] = [0.46, 0.68, 0.2];
      at(h, a, 0.75, () => { h.sq.kick(-6); h.face.react('happy', 0.6); spray(h, 14, { colors: RAINBOW, shape: SHAPE.star, v: 2.6 }); sfx.pop(); });
    },
  },
  highfive: {
    dur: 1.5,
    start(h) { h.face.react('wheee', 1.2); sfx.voice('yip', 0.5); },
    run(h, a, p) {
      const k = hold(a.p, 0.18, 0.7);
      p.paws[1] = [0.26 + k * 0.22, 0.42 + k * 0.5, 0.22 + k * 0.45];
      p.roll = -k * 0.14; p.headZ = -k * 0.18; p.h = bump(a.p * 1.4) * 0.2;
      at(h, a, 0.2, () => {
        const from = headPoint(h, 0.6, -0.1);
        from.x += 0.55 * h.size;
        spray(h, 18, { from, colors: [0xffffff, 0xffe14a, 0x9fe8ff], shape: SHAPE.star, v: 2.4, boost: 2.6 });
        h.vfx.add.emit({ x: from.x, y: from.y, z: from.z, life: 0.3, s0: 1.4, s1: 0.1, color: 0xffe9a0, boost: 2.4, shape: SHAPE.glint });
        sfx.orb();
      });
    },
  },

  // ---- winning dances -------------------------------------------------------------
  wiggle: {
    dur: 2.4,
    run(h, a, p) {
      const s = Math.sin(a.t * 10);
      p.roll = s * 0.2; p.yaw = Math.sin(a.t * 5) * 0.5; p.h = Math.abs(s) * 0.22; p.headZ = -s * 0.22;
      p.paws[0] = [-0.48, 0.55 + Math.max(0, s) * 0.34, 0.2];
      p.paws[1] = [0.48, 0.55 + Math.max(0, -s) * 0.34, 0.2];
      if (Math.random() < 0.18) spray(h, 2, { colors: RAINBOW, shape: Math.random() < 0.5 ? SHAPE.star : SHAPE.heart, v: 2, r: 0.7 });
    },
  },
  pirouette: {
    dur: 2.4,
    run(h, a, p) {
      p.yaw = TAU * 3 * ease(a.p / 0.8);
      p.h = bump(a.p / 0.8) * 1.05;
      p.paws[0] = [-0.52, 0.62, 0.1];
      p.paws[1] = [0.52, 0.62, 0.1];
      if (a.p < 0.8) {
        const q = h.root.position, r = 0.8 * h.size, y = 0.3 + p.h * h.size;
        for (let i = 0; i < 2; i++) h.vfx.add.emit({ x: q.x + Math.cos(a.t * 12 + i * Math.PI) * r, y: y + i * 0.3, z: q.z + Math.sin(a.t * 12 + i * Math.PI) * r, vy: 0.3, life: 0.7, s0: 0.26, s1: 0.02, color: RAINBOW[Math.floor(a.t * 14 + i) % 5], boost: 2.6, shape: SHAPE.glint });
      }
      at(h, a, 0.8, () => { h.sq.kick(-6); hearts(h, 10); sfx.voice('cheer', 0.4); });
    },
  },
};

const IDLE = ['look', 'tilt', 'hop', 'yawn', 'stretch', 'chase', 'sneeze', 'butterfly', 'wash', 'snowflake', 'shake', 'juggle', 'hiccup', 'sing', 'present', 'backflip'];
// The showy ones come first, so a new player sees something special early.
const FIRST = ['juggle', 'present', 'snowflake'];
const PETS = ['giggle', 'nuzzle', 'peek', 'highfive', 'roll'];
export const DANCES = ['wiggle', 'pirouette', 'backflip', 'sing'];

export class FoxActor {
  constructor(hero) {
    this.hero = hero;
    this.act = null;
    this.queue = [];
    this.shown = 0;
    this.pets = 0;
  }

  play(name) {
    this.stop();
    const def = ACTS[name];
    this.act = { name, def, t: 0, p: 0, done: {}, side: Math.random() < 0.5 ? -1 : 1, beat: 0 };
    def.start?.(this.hero, this.act);
  }

  stop() {
    this.act?.def.end?.(this.hero, this.act);
    this.act = null;
  }

  // Idle antics come from a shuffled deck, so the same one never plays twice in a row.
  idle() {
    if (!this.queue.length) this.queue = [...IDLE].sort(() => Math.random() - 0.5);
    // Every second antic of the first few is one of the showy ones.
    const star = this.shown % 2 === 0 ? FIRST[this.shown / 2] : null;
    this.shown++;
    this.play(star || this.queue.pop());
  }

  pet() {
    if (this.act?.name === 'sleep') return this.play('wake');
    if (PETS.includes(this.act?.name) && this.act.p < 0.6) return hearts(this.hero, 5);
    this.play(PETS[this.pets++ % PETS.length]);
  }

  update(dt) {
    const pose = emptyPose();
    const a = this.act;
    if (!a) return pose;
    a.t += dt;
    a.p = a.def.dur === Infinity ? 0 : Math.min(1, a.t / a.def.dur);
    a.def.run(this.hero, a, pose);
    if (a.t >= a.def.dur && this.act === a) this.stop();
    return pose;
  }
}
