// Scenery models by Kay Lousberg (KayKit, CC0), packed by tools/models.py.
import * as THREE from 'three';
import data from './models.json';

// Vertex colours are stored as they look on screen; the renderer wants them linear.
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cache = new Map();

export const modelSize = (name) => data[name].size;

// A model standing on the ground. `paint(rgb, up)` can recolour it for another island;
// `key` tells the painted versions apart.
export function model(name, paint, key = '') {
  const id = `${name}/${key}`;
  let geo = cache.get(id);
  if (geo) return geo;
  const m = data[name];
  const p = new Int16Array(bytes(m.p).buffer), n = new Int8Array(bytes(m.n).buffer), c = bytes(m.c);
  const pos = Float32Array.from(p, (v) => v * m.unit);
  const nor = Float32Array.from(n, (v) => v / 127);
  const col = new Float32Array(c.length);
  for (let i = 0; i < c.length; i += 3) {
    let rgb = [c[i], c[i + 1], c[i + 2]];
    if (paint) rgb = paint(rgb, nor[i + 1]);
    for (let k = 0; k < 3; k++) col[i + k] = LINEAR[Math.max(0, Math.min(255, Math.round(rgb[k])))];
  }
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i).buffer), 1));
  cache.set(id, geo);
  return geo;
}

// What a colour of the original pack stands for.
const foliage = ([r, g]) => g > 80 && g > r * 1.35;          // the leaves of the round trees
const grass = ([r, g, b]) => g > 120 && b < 90 && g >= r;     // hill and mountain meadows
const autumn = ([r, g, b]) => r > 115 && r > b * 2.2 && g < 165; // the needles of the pines
const stone = ([r, g, b]) => b >= r * 0.95 && Math.abs(g - r) < 40;
const shade = (rgb, to) => { const k = 0.45 + ((rgb[0] + rgb[1] + rgb[2]) / 3 / 140) * 0.6; return to.map((v) => v * k); };
const tint = (rgb, by) => rgb.map((v, i) => v * by[i]);

// One palette per island: grove, peaks, canyon, ruins, shore.
export const PAINT = [
  (c, up) => (foliage(c) ? [c[1] * 0.48, c[1] * 1.12, c[1] * 0.3] : c),
  (c, up) => (foliage(c) || grass(c) || autumn(c) ? (up > 0.42 ? [232, 244, 255] : shade(c, [42, 112, 140])) : stone(c) ? (up > 0.75 ? [214, 230, 250] : tint(c, [0.84, 0.98, 1.3])) : c),
  (c) => (foliage(c) ? shade(c, [190, 98, 36]) : grass(c) ? [188, 108, 52] : stone(c) ? tint(c, [1.22, 0.78, 0.62]) : c),
  (c) => (foliage(c) || autumn(c) ? shade(c, [122, 88, 196]) : grass(c) ? [104, 92, 158] : stone(c) ? tint(c, [0.98, 0.9, 1.28]) : c),
  (c, up) => (foliage(c) || autumn(c) || grass(c) ? (up > 0.55 ? [220, 238, 250] : shade(c, [22, 100, 92])) : stone(c) ? tint(c, [0.82, 0.96, 1.18]) : c),
];
