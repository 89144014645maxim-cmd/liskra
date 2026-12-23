// Radiance forms: each stage of the long progression adds another visible effect around the
// fox, and the charms she wears circle her.
import * as THREE from 'three';
import { TAU, rand, pick } from '../core/math.js';
import { canvasTex, SHAPE } from '../gfx/textures.js';
import { charm } from '../game/growth.js';
import { charmSVG } from '../ui/charmArt.js';

const RAINBOW = [0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff, 0xff7ad9];

const radial = (stops) => canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 63);
  stops.forEach(([at, a]) => r.addColorStop(at, `rgba(255,255,255,${a})`));
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});

const runes = () => canvasTex(256, 256, (g) => {
  g.translate(128, 128);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.shadowColor = '#fff';
  g.shadowBlur = 9;
  for (const [r, w] of [[118, 4], [100, 1.5], [62, 2.5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i <= 6; i++) { const a = (i * 2 / 6) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 98, Math.sin(a) * 98); }
  g.stroke();
  for (let i = 0; i < 24; i++) {
    g.save();
    g.rotate((i / 24) * TAU);
    g.fillRect(105, -1.5, i % 3 ? 7 : 11, 3);
    if (i % 4 === 0) { g.beginPath(); g.arc(81, 0, 5, 0, TAU); g.fill(); }
    g.restore();
  }
});

// Five long feathers fanned upward from the shoulder.
const wing = () => canvasTex(256, 256, (g) => {
  g.translate(18, 196);
  for (let i = 0; i < 6; i++) {
    const a = -1.28 + i * 0.27, len = 215 - Math.abs(i - 1.6) * 24;
    g.save();
    g.rotate(a);
    const fill = g.createLinearGradient(0, 0, len, 0);
    fill.addColorStop(0, 'rgba(255,255,255,.9)');
    fill.addColorStop(0.65, 'rgba(255,255,255,.55)');
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -27, len, -3);
    g.quadraticCurveTo(len * 0.55, 17, 0, 6);
    g.fill();
    g.restore();
  }
});

// A soft teardrop for the spectral tails.
const tail = () => canvasTex(128, 256, (g) => {
  const fill = g.createLinearGradient(0, 250, 0, 0);
  fill.addColorStop(0, 'rgba(255,255,255,0)');
  fill.addColorStop(0.3, 'rgba(255,255,255,.55)');
  fill.addColorStop(0.75, 'rgba(255,255,255,.95)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.shadowColor = '#fff';
  g.shadowBlur = 14;
  g.beginPath();
  g.moveTo(64, 248);
  g.bezierCurveTo(20, 190, 12, 110, 40, 66);
  g.bezierCurveTo(58, 36, 76, 40, 82, 12);
  g.bezierCurveTo(122, 70, 116, 180, 64, 248);
  g.fill();
});

const rays = () => canvasTex(256, 256, (g) => {
  g.translate(128, 128);
  for (let i = 0; i < 18; i++) {
    g.save();
    g.rotate((i / 18) * TAU);
    const fill = g.createLinearGradient(30, 0, 126, 0);
    fill.addColorStop(0, 'rgba(255,255,255,.75)');
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(28, -5);
    g.lineTo(i % 2 ? 96 : 126, 0);
    g.lineTo(28, 5);
    g.fill();
    g.restore();
  }
});

const band = () => canvasTex(512, 64, (g) => {
  for (let x = 0; x < 512; x++) {
    const a = 0.5 + 0.5 * Math.sin((x / 512) * TAU * 3);
    const fill = g.createLinearGradient(0, 0, 0, 64);
    fill.addColorStop(0, 'rgba(255,255,255,0)');
    fill.addColorStop(0.7, `rgba(255,255,255,${0.15 + a * 0.75})`);
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill;
    g.fillRect(x, 0, 1, 64);
  }
});

const glowMat = (map, color, opacity = 1) => new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const flat = (size, mat, y) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  m.position.y = y;
  m.renderOrder = 2;
  return m;
};
const sprite = (map, color, size) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
};

export class Aura {
  constructor(scene, vfx) {
    this.scene = scene;
    this.vfx = vfx;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.form = 0;
    this.worn = '';
    this.parts = [];
    this.charms = [];
    this.tex = { dot: radial([[0, 1], [0.25, 0.8], [1, 0]]), disc: radial([[0, 0.55], [0.55, 0.3], [0.8, 0.55], [1, 0]]) };
    this.speed = 0;
    this.last = new THREE.Vector3();
  }

  set(form, worn) {
    const key = worn.join();
    if (form !== this.form) { this.form = form; this.build(form); }
    if (key !== this.worn) { this.worn = key; this.buildCharms(worn); }
  }

  build(form) {
    for (const p of this.parts) {
      this.group.remove(p.node);
      p.node.traverse((m) => { m.geometry?.dispose(); if (m.material) { if (m.material.map && m.material.map !== this.tex.dot && m.material.map !== this.tex.disc) m.material.map.dispose(); m.material.dispose(); } });
    }
    this.parts = [];
    const add = (node, update) => { this.group.add(node); this.parts.push({ node, update }); return node; };
    const tint = (mat, t, base) => (form >= 12 ? mat.color.setHSL((t * 0.12 + base) % 1, 0.95, 0.62) : null);

    if (form >= 1) {
      const m = glowMat(this.tex.disc, 0xffa030, 0.55);
      add(flat(2.1, m, 0.035), (t, node) => { node.scale.setScalar(1 + Math.sin(t * 3) * 0.06); tint(m, t, 0.08); });
    }
    if (form >= 2) {
      const g = new THREE.Group();
      const motes = [0xffd45a, 0x6fe8ff, 0xff8ad0].map((c) => { const s = sprite(this.tex.dot, new THREE.Color(c).multiplyScalar(2), 0.3); g.add(s); return s; });
      add(g, (t) => motes.forEach((s, i) => {
        const a = t * 1.7 + (i / 3) * TAU;
        s.position.set(Math.cos(a) * 0.92, 0.62 + Math.sin(t * 2.6 + i * 2) * 0.28, Math.sin(a) * 0.62);
        s.scale.setScalar(0.26 + Math.sin(t * 8 + i) * 0.05);
      }));
    }
    if (form >= 4) {
      const m = glowMat(runes(), 0x8ae8ff, 0.7);
      add(flat(2.55, m, 0.05), (t, node) => { node.rotation.y = t * 0.55; m.opacity = 0.55 + Math.sin(t * 2.2) * 0.18; tint(m, t, 0.55); });
    }
    if (form >= 6) {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd45a).multiplyScalar(1.35) });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.026, 10, 48).rotateX(Math.PI / 2), m);
      add(halo, (t) => { halo.position.set(0, 1.93 + Math.sin(t * 2.4) * 0.05, 0.02); halo.rotation.z = Math.sin(t * 1.3) * 0.12; if (form >= 12) m.color.setHSL((t * 0.12) % 1, 0.95, 0.6).multiplyScalar(1.4); });
    }
    if (form >= 7) {
      const map = wing(), m = glowMat(map, 0xffd880, 0.85);
      const g = new THREE.Group();
      const sides = [-1, 1].map((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.45, 0.85, -0.45);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8).translate(0.82, 0.52, 0), m);
        const holder = new THREE.Group();
        holder.scale.x = s;
        holder.add(w);
        pivot.add(holder);
        g.add(pivot);
        return pivot;
      });
      add(g, (t) => { sides.forEach((p, i) => { const s = i ? 1 : -1; p.rotation.y = -s * (0.25 + Math.sin(t * 3.4) * 0.3); p.rotation.z = s * Math.sin(t * 3.4 + 0.7) * 0.12; }); tint(m, t, 0.1); });
    }
    if (form >= 8) {
      const map = tail();
      const g = new THREE.Group();
      const tails = Array.from({ length: 5 }, (_, i) => {
        const m = glowMat(map, [0xff7a2a, 0xffb52a, 0xfff0a0, 0xff8ad0, 0x8ae8ff][i], 0.6);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.6).translate(0, 0.78, 0), m);
        w.position.set(0, 0.4, -0.6 - i * 0.012);
        g.add(w);
        return w;
      });
      add(g, (t) => tails.forEach((w, i) => { w.rotation.z = (i - 2) * 0.55 + Math.sin(t * 2.3 + i * 1.3) * 0.13; w.scale.y = 1 + Math.sin(t * 4 + i) * 0.08; }));
    }
    if (form >= 10) {
      const g = new THREE.Group();
      const bands = [[0x3dfaa4, 1.05, 0.55], [0xa06bff, 1.22, 1.15]].map(([c, r, y]) => {
        const m = glowMat(band(), c, 0.5);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.34, 48, 1, true), m);
        b.position.y = y;
        g.add(b);
        return { b, m };
      });
      add(g, (t) => bands.forEach(({ b, m }, i) => { b.rotation.set(Math.sin(t * 0.7 + i * 2) * 0.22, t * (i ? -0.8 : 1.1), Math.cos(t * 0.9 + i) * 0.18); tint(m, t, 0.4 + i * 0.3); }));
    }
    if (form >= 11) {
      const m = glowMat(rays(), 0xffc030, 0.5);
      const sun = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), m);
      sun.position.set(0, 1.05, -0.8);
      add(sun, (t) => { sun.rotation.z = t * 0.35; sun.scale.setScalar(1 + Math.sin(t * 2) * 0.05); tint(m, t, 0.12); });
    }
    if (form >= 12) {
      const g = new THREE.Group();
      const stars = Array.from({ length: 12 }, (_, i) => { const s = sprite(this.tex.dot, new THREE.Color(RAINBOW[i % 6]).multiplyScalar(2), 0.17); g.add(s); return s; });
      add(g, (t) => stars.forEach((s, i) => { const a = -t * 0.6 + (i / 12) * TAU; s.position.set(Math.cos(a) * 1.35, 2.15 + Math.sin(a * 3 + t) * 0.16, Math.sin(a) * 0.9); }));
    }
  }

  buildCharms(worn) {
    for (const s of this.charms) { this.group.remove(s); s.material.map.dispose(); s.material.dispose(); }
    this.charms = worn.map((id) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const img = new Image();
      img.onload = () => { canvas.getContext('2d').drawImage(img, 0, 0, 96, 96); map.needsUpdate = true; };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(charmSVG(id, charm(id).rarity, { size: 96 }))}`;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      s.scale.setScalar(0.34);
      this.group.add(s);
      return s;
    });
  }

  update(dt, t, hero) {
    const shown = hero.root.visible && (this.form > 0 || this.charms.length > 0);
    this.group.visible = shown;
    if (!shown) return;
    const p = hero.root.position, scale = hero.root.scale.x;
    this.group.position.set(p.x, 0, p.z);
    this.group.scale.setScalar(scale);
    for (const part of this.parts) part.update(t, part.node);
    this.charms.forEach((s, i) => {
      const a = t * 0.9 + (i / this.charms.length) * TAU;
      s.position.set(Math.cos(a) * 1.02, 0.3 + Math.sin(t * 2.2 + i * 2) * 0.09, Math.sin(a) * 0.78);
    });
    if (dt <= 0) return;

    const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z);
    const speed = Math.min(30, moved / dt);
    const wasFast = this.speed > 6;
    this.speed = speed;
    this.last.copy(p);
    const around = (r, y0, y1) => ({ x: p.x + rand(-r, r) * scale, y: rand(y0, y1) * scale, z: p.z + rand(-r, r) * scale * 0.7 });
    const form = this.form, add = this.vfx.add;
    if (form >= 3 && Math.random() < dt * 9) add.emit({ ...around(0.85, 0.15, 1.5), vy: rand(0.1, 0.5), life: rand(0.8, 1.5), s0: rand(0.09, 0.18), s1: 0.01, color: pick([0xfff0a0, 0xb8ff7a]), boost: 3, shape: SHAPE.glow });
    if (form >= 3 && speed > 3 && Math.random() < dt * 22) add.emit({ x: p.x + rand(-0.35, 0.35), y: 0.08, z: p.z + rand(-0.35, 0.35), life: 1.1, s0: 0.34, s1: 0.05, color: 0xffd45a, boost: 2.4, shape: SHAPE.heart });
    if (form >= 5 && speed > 4) for (let i = 0; i < 2; i++) add.emit({ ...around(0.3, 0.3, 1), vy: rand(-0.2, 0.8), life: rand(0.4, 0.9), s0: rand(0.2, 0.42), s1: 0.02, color: pick(RAINBOW), boost: 2.6, shape: SHAPE.star, spin: rand(-6, 6) });
    if (form >= 5 && wasFast && speed < 1) for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; add.emit({ x: p.x, y: 0.4, z: p.z, vx: Math.cos(a) * 6, vz: Math.sin(a) * 6, drag: 4, life: 0.6, s0: 0.3, s1: 0.02, color: RAINBOW[i % 6], boost: 2.6, shape: SHAPE.star }); }
    if (form >= 9 && Math.random() < dt * 1.6) add.emit({ x: p.x + rand(-2.2, 2.2), y: 5, z: p.z + rand(-1.5, 0.5), vx: -1.2, vy: -6, life: 0.75, s0: 0.45, s1: 0.1, color: 0xfff0b0, boost: 3, shape: SHAPE.streak });
  }
}
