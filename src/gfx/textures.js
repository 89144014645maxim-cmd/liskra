import * as THREE from 'three';
import { TAU, seeded } from '../core/math.js';

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function radial(g, x, y, r, stops) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => grad.addColorStop(o, c));
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

const W = (a) => `rgba(255,255,255,${a})`;

// 4×4 particle atlas. Index order matters: see SHAPE below.
export const SHAPE = { glow: 0, glint: 1, streak: 2, smoke: 3, ring: 4, shard: 5, leaf: 6, snow: 7, heart: 8, confetti: 9, flame: 10, disc: 11, star: 12, bubble: 13 };

export function particleAtlas() {
  const S = 128;
  return canvasTex(S * 4, S * 4, (g) => {
    const cell = (i, fn) => {
      g.save();
      g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
      g.beginPath(); g.rect(-S / 2 + 1, -S / 2 + 1, S - 2, S - 2); g.clip();
      fn();
      g.restore();
    };
    cell(SHAPE.glow, () => radial(g, 0, 0, 62, [[0, W(1)], [0.25, W(0.6)], [0.6, W(0.15)], [1, W(0)]]));
    cell(SHAPE.glint, () => {
      radial(g, 0, 0, 30, [[0, W(1)], [1, W(0)]]);
      for (let i = 0; i < 2; i++) {
        g.save(); g.rotate((i * Math.PI) / 2); g.scale(1, 0.085);
        radial(g, 0, 0, 62, [[0, W(1)], [0.5, W(0.5)], [1, W(0)]]);
        g.restore();
      }
    });
    cell(SHAPE.streak, () => { g.scale(1, 0.16); radial(g, 0, 0, 62, [[0, W(1)], [0.4, W(0.85)], [1, W(0)]]); });
    cell(SHAPE.smoke, () => {
      const r = seeded(7);
      for (let i = 0; i < 46; i++) {
        const a = r() * TAU, d = r() * 30;
        radial(g, Math.cos(a) * d, Math.sin(a) * d, 14 + r() * 16, [[0, W(0.22)], [1, W(0)]]);
      }
    });
    cell(SHAPE.ring, () => radial(g, 0, 0, 62, [[0, W(0)], [0.66, W(0)], [0.82, W(1)], [1, W(0)]]));
    cell(SHAPE.shard, () => {
      const gr = g.createLinearGradient(-20, -50, 20, 50);
      gr.addColorStop(0, W(1)); gr.addColorStop(1, W(0.45));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -56); g.lineTo(22, 8); g.lineTo(6, 52); g.lineTo(-20, 2); g.closePath(); g.fill();
      g.strokeStyle = W(1); g.lineWidth = 3; g.stroke();
    });
    cell(SHAPE.leaf, () => {
      g.fillStyle = W(0.95);
      g.beginPath(); g.moveTo(-54, 0); g.quadraticCurveTo(0, -42, 54, 0); g.quadraticCurveTo(0, 42, -54, 0); g.fill();
      g.strokeStyle = 'rgba(150,150,150,0.8)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-50, 0); g.lineTo(48, 0); g.stroke();
    });
    cell(SHAPE.snow, () => {
      radial(g, 0, 0, 26, [[0, W(0.9)], [1, W(0)]]);
      g.strokeStyle = W(1); g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save(); g.rotate((i * TAU) / 6);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -52); g.moveTo(0, -30); g.lineTo(13, -42); g.moveTo(0, -30); g.lineTo(-13, -42); g.stroke();
        g.restore();
      }
    });
    cell(SHAPE.heart, () => {
      g.fillStyle = W(1);
      g.beginPath(); g.moveTo(0, 46);
      g.bezierCurveTo(-70, 0, -46, -58, 0, -20);
      g.bezierCurveTo(46, -58, 70, 0, 0, 46); g.fill();
    });
    cell(SHAPE.confetti, () => {
      const gr = g.createLinearGradient(-30, -20, 30, 20);
      gr.addColorStop(0, W(1)); gr.addColorStop(0.5, 'rgba(190,190,190,1)'); gr.addColorStop(1, W(1));
      g.fillStyle = gr; g.fillRect(-38, -22, 76, 44);
    });
    cell(SHAPE.flame, () => {
      const r = seeded(3);
      for (let i = 0; i < 60; i++) {
        const t = r();
        radial(g, (r() - 0.5) * 50 * (1 - t), 30 - t * 78, 24 * (1 - t * 0.75), [[0, W(0.3)], [1, W(0)]]);
      }
    });
    cell(SHAPE.disc, () => radial(g, 0, 0, 60, [[0, W(1)], [0.8, W(1)], [1, W(0)]]));
    cell(SHAPE.star, () => {
      radial(g, 0, 0, 60, [[0, W(0.5)], [1, W(0)]]);
      g.fillStyle = W(1);
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 22 : 52;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
    });
    cell(SHAPE.bubble, () => {
      radial(g, 0, 0, 58, [[0, W(0.02)], [0.7, W(0.18)], [0.92, W(0.95)], [1, W(0)]]);
      radial(g, -20, -22, 14, [[0, W(1)], [1, W(0)]]);
    });
  }, { srgb: false });
}

// Tileable value noise, used by shaders and for surface detail.
export function noiseData(size = 256, seed = 1) {
  const r = seeded(seed);
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let cells = 4; cells <= 64; cells *= 2) {
    const grid = Array.from({ length: cells * cells }, r);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        let tx = fx - x0, ty = fy - y0;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const at = (i, j) => grid[((j % cells) * cells) + (i % cells)];
        const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
        const bot = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
        out[y * size + x] += (top * (1 - ty) + bot * ty) * amp;
      }
    }
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export function noiseTexture() {
  const S = 256;
  const a = noiseData(S, 11), b = noiseData(S, 29);
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = a[i] * 255;
    data[i * 4 + 1] = b[i] * 255;
    data[i * 4 + 2] = a[(i * 7) % (S * S)] * 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

let rune = null, glow = null, toon = null;
// Plump cartoon star for dizzy creatures.
export function starTexture() {
  return toon || (toon = Object.assign(canvasTex(128, 128, (g) => {
    g.translate(64, 66);
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 27 : 54; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#8a3a10'; g.stroke();
    g.fillStyle = '#ffd93a'; g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(-10, -14, 8, 0, TAU); g.fill();
  }), { userData: { shared: true } }));
}
// Soft round shadow that grounds a character even where the sun shadow is faint.
export function blobShadow(radius, opacity = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = 0.03;
  m.renderOrder = 1;
  return m;
}
// Shared, cached: worlds are rebuilt often and these never change.
export function glowTexture() {
  return glow || (glow = Object.assign(canvasTex(128, 128, (g) => radial(g, 64, 64, 64, [[0, W(1)], [0.35, W(0.55)], [0.7, W(0.14)], [1, W(0)]])), { userData: { shared: true } }));
}
export function runeTexture() {
  if (rune) return rune;
  rune = canvasTex(512, 512, (g) => {
    g.translate(256, 256);
    g.strokeStyle = W(1); g.fillStyle = W(1); g.lineCap = 'round';
    for (const [r, w] of [[246, 5], [228, 2], [150, 3], [70, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
    const rr = seeded(12);
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * TAU); g.translate(0, -189); g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-10, 16 - rr() * 32);
      for (let k = 0; k < 3; k++) g.lineTo((rr() - 0.5) * 24, (rr() - 0.5) * 36);
      g.stroke(); g.restore();
    }
    g.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) { const a = (i / 3) * TAU + k * Math.PI - Math.PI / 2; g.lineTo(Math.cos(a) * 148, Math.sin(a) * 148); }
      g.stroke();
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.beginPath(); g.arc(Math.cos(a) * 228, Math.sin(a) * 228, 9, 0, TAU); g.fill(); }
  });
  rune.userData.shared = true;
  return rune;
}

export function decalTexture(kind) {
  return canvasTex(256, 256, (g) => {
    g.translate(128, 128);
    const r = seeded(kind.length * 31 + 5);
    if (kind === 'scorch') {
      for (let i = 0; i < 70; i++) {
        const a = r() * TAU, d = r() * 70;
        radial(g, Math.cos(a) * d, Math.sin(a) * d, 18 + r() * 34, [[0, W(0.22)], [1, W(0)]]);
      }
    } else if (kind === 'frost') {
      radial(g, 0, 0, 122, [[0, W(0.42)], [0.55, W(0.2)], [0.85, W(0.07)], [1, W(0)]]);
      g.strokeStyle = W(0.9); g.lineCap = 'round';
      // Dendrites: a spine with paired side needles that shorten towards the tip.
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + r() * 0.35, len = 66 + r() * 52;
        g.save(); g.rotate(a);
        g.lineWidth = 3.4; g.beginPath(); g.moveTo(8, 0); g.lineTo(len, 0); g.stroke();
        for (let d = 16; d < len - 6; d += 10 + r() * 6) {
          const l = (1 - d / len) * 30 + 5;
          g.lineWidth = 1.8;
          g.beginPath(); g.moveTo(d + l * 0.7, -l * 0.7); g.lineTo(d, 0); g.lineTo(d + l * 0.7, l * 0.7); g.stroke();
        }
        g.restore();
      }
      for (let i = 0; i < 80; i++) { const a = r() * TAU, d = r() * 112; radial(g, Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 4, [[0, W(0.9)], [1, W(0)]]); }
    } else if (kind === 'ember') {
      // Glowing cracks left in scorched stone.
      g.strokeStyle = W(1); g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let a = (i / 9) * TAU + r() * 0.5, x = Math.cos(a) * 10, y = Math.sin(a) * 10;
        for (let k = 0; k < 6; k++) {
          g.lineWidth = Math.max(1, 6 - k);
          g.beginPath(); g.moveTo(x, y);
          a += (r() - 0.5) * 1.5; x += Math.cos(a) * 16; y += Math.sin(a) * 16;
          g.lineTo(x, y); g.stroke();
        }
      }
      for (let i = 0; i < 60; i++) { const a = r() * TAU, d = r() * 96; radial(g, Math.cos(a) * d, Math.sin(a) * d, 3 + r() * 7, [[0, W(0.85)], [1, W(0)]]); }
      radial(g, 0, 0, 56, [[0, W(0.55)], [1, W(0)]]);
    } else if (kind === 'arcs') {
      g.strokeStyle = W(1); g.lineCap = 'round'; g.lineJoin = 'round';
      const branch = (x, y, a, w, n) => {
        for (let k = 0; k < n; k++) {
          g.lineWidth = w * (1 - k / (n + 1));
          g.beginPath(); g.moveTo(x, y);
          a += (r() - 0.5) * 1.7; x += Math.cos(a) * 17; y += Math.sin(a) * 17;
          g.lineTo(x, y); g.stroke();
          if (w > 2.5 && r() < 0.34) branch(x, y, a + (r() < 0.5 ? 1 : -1), w * 0.5, 3);
        }
      };
      for (let i = 0; i < 7; i++) branch(0, 0, (i / 7) * TAU + r() * 0.6, 5, 7);
      radial(g, 0, 0, 34, [[0, W(1)], [1, W(0)]]);
    } else if (kind === 'swirl') {
      g.strokeStyle = W(1); g.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const rad = 24 + r() * 92, a = r() * TAU, len = 0.6 + r() * 1.7;
        for (let k = 0; k < 8; k++) {
          g.globalAlpha = (k / 8) * 0.8;
          g.lineWidth = 0.6 + (k / 8) * 4;
          g.beginPath(); g.arc(0, 0, rad - k * 0.8, a + (len * k) / 8, a + (len * (k + 1)) / 8); g.stroke();
        }
      }
      g.globalAlpha = 1;
    } else {
      g.strokeStyle = W(1); g.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        let a = (i / 11) * TAU + r() * 0.4, x = 0, y = 0;
        for (let k = 0; k < 5; k++) {
          g.lineWidth = 7 - k * 1.3;
          g.beginPath(); g.moveTo(x, y);
          a += (r() - 0.5) * 1.1; x += Math.cos(a) * 23; y += Math.sin(a) * 23;
          g.lineTo(x, y); g.stroke();
        }
      }
      radial(g, 0, 0, 40, [[0, W(1)], [1, W(0)]]);
    }
  }, { srgb: false });
}
