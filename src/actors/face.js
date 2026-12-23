// Painted, animated faces: eyes that look around and blink, lids, brows, mouths, tears.
// Redrawn only when something visible changes.
import * as THREE from 'three';
import { TAU, clamp, rand } from '../core/math.js';

const DEFAULTS = {
  size: 512, eyeY: 226, eyeDx: 92, eyeRx: 55, eyeRy: 68, mouthY: 364,
  sclera: '#ffffff', irisA: '#2b1206', irisB: '#c9681c', pupil: '#120500', line: '#3a1608',
  lid: '#e8732a', brow: '#8a3a12', cheek: 'rgba(255,92,120,0.55)', nose: '#3b1a14', glow: null, teeth: false,
};

export class Face {
  constructor(style = {}) {
    this.s = { ...DEFAULTS, ...style };
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = this.s.size;
    this.g = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.mood = 'idle';
    this.look = { x: 0, y: 0 };
    this.blinkT = rand(1, 4);
    this.blink = 0;
    this.talk = 0;
    this.override = null;
    this.overrideT = 0;
    this._key = '';
    this.draw();
  }

  // Temporary expression on top of the base mood (a wince, a grin...).
  react(mood, dur = 0.7) { this.override = mood; this.overrideT = dur; }

  update(dt) {
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blink = 1 - Math.abs(-this.blinkT / 0.16 * 2 - 1);
      if (this.blinkT < -0.16) { this.blinkT = Math.random() < 0.2 ? 0.12 : rand(2, 4.5); this.blink = 0; }
    }
    if (this.overrideT > 0 && (this.overrideT -= dt) <= 0) this.override = null;
    this.draw();
  }

  draw() {
    const mood = this.override || this.mood;
    const lx = Math.round(clamp(this.look.x, -1, 1) * 6) / 6;
    const ly = Math.round(clamp(this.look.y, -1, 1) * 6) / 6;
    const bl = Math.round(this.blink * 4) / 4;
    const talk = Math.round(this.talk * 3) / 3;
    const key = `${mood}|${lx}|${ly}|${bl}|${talk}`;
    if (key === this._key) return;
    this._key = key;
    const g = this.g, s = this.s, k = s.size / 512;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s.size, s.size);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    this.cheeks(mood);
    for (const side of [-1, 1]) this.eye(side, mood, lx, ly, bl);
    this.brows(mood);
    if (s.nose) this.nose();
    this.mouth(mood, talk);
    this.texture.needsUpdate = true;
  }

  cheeks(mood) {
    const g = this.g, s = this.s;
    if (!s.cheek) return;
    const big = mood === 'happy' || mood === 'wheee' ? 1.2 : 1;
    for (const side of [-1, 1]) {
      const x = 256 + side * (s.eyeDx + 62), y = s.eyeY + 90;
      const gr = g.createRadialGradient(x, y, 0, x, y, 46 * big);
      gr.addColorStop(0, s.cheek);
      gr.addColorStop(1, 'rgba(255,92,120,0)');
      g.fillStyle = gr;
      g.save(); g.translate(x, y); g.scale(1, 0.62); g.translate(-x, -y);
      g.beginPath(); g.arc(x, y, 46 * big, 0, TAU); g.fill();
      g.restore();
    }
  }

  stroke(width, color) {
    const g = this.g;
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }

  eye(side, mood, lx, ly, blink) {
    const g = this.g, s = this.s;
    const x = 256 + side * s.eyeDx, y = s.eyeY;
    let rx = s.eyeRx, ry = s.eyeRy;
    const ink = s.glow || s.line;

    if (mood === 'asleep') {                      // closed, lashes down
      g.beginPath(); g.moveTo(x - rx * 0.85, y); g.quadraticCurveTo(x, y + ry * 0.55, x + rx * 0.85, y);
      this.stroke(17, ink); return;
    }
    if (mood === 'happy' || mood === 'laugh' || (mood === 'tongue' && side > 0)) {   // ^ ^ (or a wink)
      g.beginPath(); g.moveTo(x - rx * 0.85, y + 16); g.quadraticCurveTo(x, y - ry * 0.85, x + rx * 0.85, y + 16);
      this.stroke(19, ink); return;
    }
    if (mood === 'hurt') {                        // > <
      g.beginPath();
      g.moveTo(x - side * -34, y - 34); g.lineTo(x + side * -28, y); g.lineTo(x - side * -34, y + 34);
      this.stroke(18, ink); return;
    }
    if (mood === 'dizzy') {                       // @ @
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, rx * 0.95, ry * 0.85, 0, 0, TAU); g.fill();
      g.beginPath();
      for (let a = 0; a < TAU * 2.7; a += 0.25) {
        const r = 3 + a * 2.9;
        g.lineTo(x + Math.cos(a * side) * r, y + Math.sin(a * side) * r);
      }
      this.stroke(9, s.line); return;
    }

    if (mood === 'surprised') { rx *= 1.08; ry *= 1.1; }
    if (mood === 'wheee') { rx *= 1.05; ry *= 1.04; }
    ry *= 1 - blink * 0.94;
    if (ry < 12) {
      g.beginPath(); g.moveTo(x - rx * 0.9, y); g.quadraticCurveTo(x, y + 20, x + rx * 0.9, y);
      this.stroke(14, ink); return;
    }

    g.save();
    g.beginPath(); g.ellipse(x, y, rx, ry, side * 0.06, 0, TAU);
    if (s.glow) {
      g.shadowColor = s.glow; g.shadowBlur = 34;
      g.fillStyle = s.glow; g.fill(); g.fill();
      g.shadowBlur = 0;
    } else {
      g.fillStyle = s.sclera; g.fill();
    }
    g.clip();
    const small = mood === 'surprised' ? 0.62 : mood === 'angry' ? 0.8 : 1;
    const ix = x - side * 4 + lx * rx * 0.22, iy = y + 5 + ly * ry * 0.2;
    const ir = Math.min(rx, s.eyeRy) * 0.82 * small;
    if (!s.glow) {
      const gr = g.createLinearGradient(ix, iy - ir, ix, iy + ir);
      gr.addColorStop(0, s.irisA); gr.addColorStop(0.55, s.irisA); gr.addColorStop(1, s.irisB);
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(ix, iy, ir, ir * 1.14, 0, 0, TAU); g.fill();
      g.strokeStyle = s.pupil; g.lineWidth = 5; g.stroke();
      // Warm bounce light in the lower iris gives the glassy, deep look.
      const b = g.createRadialGradient(ix, iy + ir * 0.75, 0, ix, iy + ir * 0.75, ir);
      b.addColorStop(0, 'rgba(255,214,130,0.85)'); b.addColorStop(1, 'rgba(255,214,130,0)');
      g.fillStyle = b; g.beginPath(); g.ellipse(ix, iy, ir, ir * 1.14, 0, 0, TAU); g.fill();
    }
    g.fillStyle = s.pupil;
    // Reptiles get a slit that widens when they are startled.
    g.beginPath(); g.ellipse(ix, iy, ir * (s.slit ? (mood === 'surprised' ? 0.5 : 0.24) : 0.48), ir * (s.slit ? 0.84 : s.glow ? 0.8 : 0.58), 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(ix - ir * 0.34, iy - ir * 0.46, ir * 0.32, ir * 0.38, -0.5, 0, TAU); g.fill();
    g.beginPath(); g.arc(ix + ir * 0.4, iy + ir * 0.34, ir * 0.14, 0, TAU); g.fill();
    if (mood === 'wheee' || mood === 'happy') { g.beginPath(); g.arc(ix + ir * 0.08, iy + ir * 0.62, ir * 0.08, 0, TAU); g.fill(); }

    // Eyelids cut into the eye: [inner height, outer height] as a share of the eye.
    const lids = { determined: [0.36, 0.12], angry: [0.46, 0.06], sad: [0.08, 0.42], sleepy: [0.56, 0.56], smug: [0.46, 0.42] }[mood];
    if (lids) {
      const top = y - ry - 6;
      const inner = top + ry * 2 * lids[0] + 6, outer = top + ry * 2 * lids[1] + 6;
      const left = side < 0 ? outer : inner, right = side < 0 ? inner : outer;
      g.fillStyle = s.lid;
      g.beginPath();
      g.moveTo(x - rx - 8, top - 20); g.lineTo(x + rx + 8, top - 20);
      g.lineTo(x + rx + 8, right); g.lineTo(x - rx - 8, left); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x - rx - 8, left); g.lineTo(x + rx + 8, right); this.stroke(13, s.line);
    }
    g.restore();

    if (!s.glow) {
      g.beginPath(); g.ellipse(x, y, rx, ry, side * 0.06, Math.PI * 1.05, Math.PI * 1.95);
      if (!lids) this.stroke(15, s.line);
      g.beginPath(); g.moveTo(x + side * rx * 0.82, y - ry * 0.55); g.lineTo(x + side * (rx + 17), y - ry * 0.74);
      if (!lids) this.stroke(10, s.line);
      g.beginPath(); g.ellipse(x, y, rx, ry, side * 0.06, 0.25, Math.PI - 0.25); this.stroke(3, s.line);
    }
    if (mood === 'sad') {
      g.fillStyle = 'rgba(140,215,255,0.92)';
      g.beginPath(); g.moveTo(x + side * 30, y + ry - 6);
      g.quadraticCurveTo(x + side * 52, y + ry + 32, x + side * 32, y + ry + 38);
      g.quadraticCurveTo(x + side * 12, y + ry + 32, x + side * 30, y + ry - 6); g.fill();
    }
  }

  brows(mood) {
    const g = this.g, s = this.s;
    if (!s.brow || mood === 'dizzy') return;
    // [inner y offset, outer y offset]
    const [inner, outer] = {
      determined: [6, -26], focus: [-4, -26], angry: [20, -30], sad: [-34, -6], surprised: [-34, -30],
      hurt: [-8, -22], wheee: [-26, -22], happy: [-22, -16], smug: [-6, -22],
    }[mood] || [-12, -14];
    const base = s.eyeY - s.eyeRy - 8;
    for (const side of [-1, 1]) {
      const x = 256 + side * s.eyeDx;
      g.beginPath();
      g.moveTo(x - side * 38, base + inner);
      g.quadraticCurveTo(x, base + Math.min(inner, outer) - 10, x + side * 34, base + outer);
      this.stroke(mood === 'angry' ? 19 : 14, s.brow);
    }
  }

  nose() {
    const g = this.g, y = this.s.mouthY - 54;
    g.fillStyle = this.s.nose;
    g.beginPath(); g.moveTo(232, y - 6);
    g.quadraticCurveTo(256, y - 18, 280, y - 6);
    g.quadraticCurveTo(272, y + 18, 256, y + 19);
    g.quadraticCurveTo(240, y + 18, 232, y - 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(247, y - 5, 8, 4.5, -0.3, 0, TAU); g.fill();
  }

  openMouth(w, h) {
    const g = this.g, y = this.s.mouthY - 12;
    g.beginPath();
    g.moveTo(256 - w, y);
    g.quadraticCurveTo(256, y + 10, 256 + w, y);
    g.bezierCurveTo(256 + w * 0.86, y + h * 1.3, 256 - w * 0.86, y + h * 1.3, 256 - w, y);
    g.fillStyle = '#6a1022'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ff6f86';
    g.beginPath(); g.ellipse(256, y + h * 1.02, w * 0.72, h * 0.48, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    g.fillRect(256 - w, y - 8, w * 2, 16);
    g.restore();
    this.stroke(9, this.s.line);
  }

  mouth(mood, talk) {
    const g = this.g, s = this.s, y = s.mouthY;
    if (s.teeth && (mood === 'angry' || mood === 'idle' || mood === 'determined' || mood === 'smug')) {
      g.beginPath(); g.moveTo(176, y - 14);
      for (let i = 1; i <= 8; i++) g.lineTo(176 + i * 20, y - 6 + (i % 2 ? 24 : -4));
      g.quadraticCurveTo(256, y + 76, 176, y - 14);
      g.fillStyle = s.glow || '#fff'; g.fill(); this.stroke(7, s.line); return;
    }
    if (talk > 0) return this.openMouth(36, 14 + talk * 38);
    switch (mood) {
      case 'laugh': return this.openMouth(66, 86);
      case 'tongue':                              // a long raspberry
        g.beginPath(); g.moveTo(228, y - 2); g.bezierCurveTo(214, y + 104, 306, y + 104, 290, y - 2); g.closePath();
        g.fillStyle = '#ff6f86'; g.fill(); this.stroke(8, '#b02a48');
        g.beginPath(); g.moveTo(259, y + 6); g.lineTo(259, y + 56); this.stroke(6, '#d84a66');
        g.beginPath(); g.moveTo(206, y - 14); g.quadraticCurveTo(256, y + 14, 310, y - 16); this.stroke(12, s.line); return;
      case 'happy': return this.openMouth(52, 52);
      case 'wheee': return this.openMouth(58, 68);
      case 'surprised':
        g.fillStyle = '#6a1022'; g.beginPath(); g.ellipse(256, y + 12, 22, 29, 0, 0, TAU); g.fill(); this.stroke(9, s.line); return;
      case 'sleepy': case 'asleep':
        g.fillStyle = '#6a1022'; g.beginPath(); g.ellipse(256, y + 8, 14, 18, 0, 0, TAU); g.fill(); this.stroke(8, s.line); return;
      case 'hurt':
        g.beginPath(); g.moveTo(208, y + 12);
        for (let i = 1; i <= 6; i++) g.quadraticCurveTo(208 + i * 16 - 8, y + (i % 2 ? -8 : 32), 208 + i * 16, y + 12);
        this.stroke(11, s.line); return;
      case 'dizzy':
        this.openMouth(30, 30);
        g.fillStyle = '#ff6f86'; g.beginPath(); g.ellipse(276, y + 36, 16, 24, -0.2, 0, TAU); g.fill(); this.stroke(5, '#b02a48'); return;
      case 'sad': case 'angry':
        g.beginPath(); g.moveTo(222, y + 22); g.quadraticCurveTo(256, y - 12, 290, y + 22); this.stroke(12, s.line); return;
      case 'smug':
        g.beginPath(); g.moveTo(220, y + 2); g.quadraticCurveTo(262, y + 34, 304, y - 14); this.stroke(12, s.line); return;
      case 'determined':
        g.beginPath(); g.moveTo(214, y - 6); g.quadraticCurveTo(256, y + 8, 298, y - 8);
        g.quadraticCurveTo(262, y + 46, 214, y - 6); g.fillStyle = '#fff'; g.fill(); this.stroke(9, s.line); return;
      case 'focus':                               // tongue peeking out in concentration
        g.beginPath(); g.ellipse(276, y + 14, 17, 23, -0.25, 0, TAU); g.fillStyle = '#ff6f86'; g.fill(); this.stroke(7, '#b02a48');
        g.beginPath(); g.moveTo(212, y - 10); g.quadraticCurveTo(230, y + 18, 256, y - 8); g.quadraticCurveTo(282, y + 14, 306, y - 14);
        this.stroke(11, s.line); return;
      default:                                    // cat smile
        g.beginPath(); g.moveTo(256, y - 30); g.lineTo(256, y - 8);
        g.moveTo(212, y - 10); g.quadraticCurveTo(230, y + 22, 256, y - 8); g.quadraticCurveTo(282, y + 22, 300, y - 10);
        this.stroke(11, s.line);
    }
  }
}

// Transparent shell hugging a head, carrying the painted face.
export function facePatch(face, radius, deform, spanX = 2.1, spanY = 1.75, tilt = 0) {
  const geo = new THREE.SphereGeometry(radius, 36, 30, Math.PI / 2 - spanX / 2, spanX, Math.PI / 2 - spanY / 2 + tilt, spanY);
  if (deform) {
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      deform(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
  }
  const mat = new THREE.MeshStandardMaterial({
    map: face.texture, transparent: true, roughness: 0.32, metalness: 0,
    emissive: 0xffffff, emissiveMap: face.texture, emissiveIntensity: 0.22, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;
  return mesh;
}
