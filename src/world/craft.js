// The home yard's workshop: drawn materials with real relief (planks, masonry, plaster, bark,
// cloth), bevelled and hand-laid geometry (shingles, river stones, leaves) and living water.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, seeded } from '../core/math.js';
import { noiseData, glowTexture } from '../gfx/textures.js';

// One clock for everything that moves in the wind or ripples.
export const WIND = { value: 0 };

const NOISE = noiseData(256, 9);
export const noise = (u, v) => NOISE[(((v * 256) | 0) & 255) * 256 + (((u * 256) | 0) & 255)];
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function dataTexture(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}

// fn(u, v) → [brightness or r, g, b, height]; the height becomes the normal map.
function surface(size, relief, fn) {
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = y * size + x, s = fn(x / size, y / size);
      color[k * 4] = clamp(s[0], 0, 255); color[k * 4 + 1] = clamp(s[1], 0, 255); color[k * 4 + 2] = clamp(s[2], 0, 255); color[k * 4 + 3] = 255;
      height[k] = s[3];
    }
  }
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const nx = -(at(x + 1, y) - at(x - 1, y)) * relief, ny = -(at(x, y + 1) - at(x, y - 1)) * relief, len = Math.hypot(nx, ny, 1);
      normal[k] = (nx / len) * 127 + 128; normal[k + 1] = (ny / len) * 127 + 128; normal[k + 2] = (1 / len) * 127 + 128; normal[k + 3] = 255;
    }
  }
  return { map: dataTexture(color, size, true), normalMap: dataTexture(normal, size, false) };
}

const grey = (l, h, warm = 0) => [l + warm, l, l - warm, h];

const DRAW = {
  // Five boards with grain, knots, dark gaps and nail heads.
  wood: () => surface(256, 2.2, (u, v) => {
    const p = Math.floor(u * 5), fu = (u * 5) % 1;
    const bend = noise(u * 0.7 + p * 0.31, v + p * 0.17) * 2.4;
    const grain = Math.sin((fu * 7 + bend * 2.2) * TAU * 0.5 + Math.sin(v * TAU + p) * 1.5);
    const fine = noise(u * 9, v * 0.6 + p * 0.5);
    const knot = Math.hypot((fu - 0.5) * 1.6, ((v + hash(p)) % 1 - 0.5) * 5);
    const gap = Math.min(fu, 1 - fu) < 0.035;
    const nail = Math.hypot((fu - 0.5) * 0.2, Math.abs(v - 0.06) < 0.5 ? v - 0.06 : 9) < 0.014;
    let l = 188 + hash(p * 3) * 44 + grain * 18 + (fine - 0.5) * 70 - (knot < 0.4 ? (0.4 - knot) * 190 : 0);
    if (gap) l *= 0.38;
    if (nail) l *= 0.35;
    return grey(l, gap ? 0 : 1.4 + grain * 0.25 + fine * 0.7, 6);
  }),
  // Offset courses of dressed stone set in pale mortar.
  blocks: () => surface(256, 2.6, (u, v) => {
    const rows = 6, row = Math.floor(v * rows), across = u * 4 + (row % 2) * 0.5 + hash(row) * 0.25;
    const col = Math.floor(across) % 4, fu = across % 1, fv = (v * rows) % 1;
    const rough = noise(u * 3, v * 3), grit = noise(u * 14, v * 14);
    const edge = Math.min(fu * 1.5, (1 - fu) * 1.5, fv, 1 - fv) + (rough - 0.5) * 0.14;
    const joint = edge < 0.075;
    const l = joint ? 215 + (grit - 0.5) * 60 : 168 + hash(row * 7 + col) * 62 + (rough - 0.5) * 80 + (grit - 0.5) * 70;
    return grey(l, joint ? 0.2 : 1 + Math.min(edge, 0.3) * 6 + rough * 1.6 + grit, 3);
  }),
  // Old limewash: blotches, hairline cracks and grain.
  plaster: () => surface(256, 1.6, (u, v) => {
    const big = noise(u * 1.3, v * 1.3), mid = noise(u * 5 + 0.3, v * 5), grit = noise(u * 21, v * 21);
    const crack = Math.abs(noise(u * 2.4 + 0.5, v * 2.4) - 0.5) < 0.006;
    const l = 232 + (big - 0.5) * 70 + (mid - 0.5) * 26 + (grit - 0.5) * 34 - (crack ? 70 : 0);
    return grey(l, mid * 1.2 + grit * 1.1 - (crack ? 1.6 : 0), 4);
  }),
  bark: () => surface(256, 3.2, (u, v) => {
    const a = noise(u * 7, v * 0.9), b = noise(u * 17 + 0.2, v * 2.6);
    const ridge = Math.pow(1 - Math.abs(a - 0.5) * 2, 3);
    return grey(216 - ridge * 130 + (b - 0.5) * 90, (1 - ridge) * 3 + b * 1.4, 8);
  }),
  stone: () => surface(256, 2.4, (u, v) => {
    const a = noise(u * 2, v * 2), b = noise(u * 9 + 0.4, v * 9), c = noise(u * 30, v * 30);
    return grey(186 + (a - 0.5) * 90 + (b - 0.5) * 60 + (c - 0.5) * 60, a * 3 + b * 1.6 + c * 0.7, 2);
  }),
  cloth: () => surface(128, 1.1, (u, v) => {
    const weave = Math.sin(u * TAU * 32) * Math.sin(v * TAU * 32), fold = noise(u * 2, v * 2);
    return grey(226 + weave * 16 + (fold - 0.5) * 50, weave * 0.6 + fold * 2, 2);
  }),
};

const cache = {};
export const textures = (kind) => cache[kind] || (cache[kind] = DRAW[kind]());

export function mat(kind, color, o = {}) {
  const t = textures(kind);
  return new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normalMap, roughness: kind === 'wood' ? 0.7 : 0.86, ...o });
}
export const plain = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
export const iron = () => plain(0x2a2630, { metalness: 0.75, roughness: 0.42 });
export const brass = () => plain(0xd8a840, { metalness: 0.92, roughness: 0.28, emissive: 0x241600 });
export const glowing = (color, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

// --- geometry -------------------------------------------------------------------------------

// Lay a texture over any shape from its three sides, `tile` world units to one repeat.
export function boxUV(geo, tile = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

export const beam = (w, h, d, r = 0.025, tile = 0.8) => boxUV(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), tile);

// A turned shape from [radius, height] pairs, textured without stretching.
export function lathe(profile, segments = 32, tile = 1) {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const uv = geo.attributes.uv;
  const around = Math.max(1, Math.round((TAU * Math.max(...profile.map((q) => q[0]))) / tile));
  const along = [0];
  for (let i = 1; i < profile.length; i++) along.push(along[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, along[i % profile.length] / tile);
  return geo;
}

export function tube(points, radius, sides = 8, segments = 20) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, segments, radius, sides);
  const uv = geo.attributes.uv, len = curve.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * len * 1.6);
  return geo;
}

// A weathered river stone: smooth, lumpy, never twice the same.
export function rock(radius, seed, squash = 0.7) {
  let g = new THREE.IcosahedronGeometry(radius, 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(radius);
    const n = noise(v.x * 0.21 + seed * 0.137, v.y * 0.17 + v.z * 0.23 + seed * 0.071);
    v.multiplyScalar(radius * (0.72 + n * 0.62));
    p.setXYZ(i, v.x, v.y * squash, v.z);
  }
  g.computeVertexNormals();
  return boxUV(g, radius * 3);
}

export function instanced(geo, material, list, shadow = true) {
  const m = new THREE.InstancedMesh(geo, material, list.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((it, i) => {
    o.position.set(...it.p);
    if (it.q) o.quaternion.copy(it.q); else o.rotation.set(...(it.r || [0, 0, 0]));
    if (Array.isArray(it.s)) o.scale.set(...it.s); else o.scale.setScalar(it.s ?? 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (it.c !== undefined) m.setColorAt(i, c.set(it.c));
  });
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

const jitter = (color, r, amount = 0.09) => new THREE.Color(color).offsetHSL((r() - 0.5) * 0.035, (r() - 0.5) * 0.1, (r() - 0.5) * amount * 2);

// A rounded clay tile hanging from its top edge.
let shingleGeo;
function shingle() {
  if (shingleGeo) return shingleGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.46, 0); s.lineTo(0.46, 0); s.lineTo(0.46, -0.62);
  s.quadraticCurveTo(0.42, -1, 0, -1); s.quadraticCurveTo(-0.42, -1, -0.46, -0.62);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 4 });
  shingleGeo = boxUV(g, 0.9);
  shingleGeo.userData.shared = true;
  return shingleGeo;
}

// A bell-shaped roof covered tile by tile, with a flared eave.
export function coneRoof(radius, height, color, { rows = 9, width = 0.19, seed = 3, curve = 1.3 } = {}) {
  const r = seeded(seed), g = new THREE.Group();
  const rad = (t) => radius * (Math.pow(1 - t, curve) + Math.max(0, 0.12 - t) * 0.9) + 0.015;
  const profile = Array.from({ length: 14 }, (_, i) => [rad(i / 13) * 0.94, (i / 13) * height]);
  const under = new THREE.Mesh(lathe(profile, 28), mat('wood', new THREE.Color(color).multiplyScalar(0.45)));
  under.castShadow = true;
  g.add(under);
  const list = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  for (let i = 0; i < rows; i++) {
    const t = i / rows, up = (i + 1) / rows;
    const dr = rad(t) - rad(up), dy = height / rows, len = Math.hypot(dr, dy);
    const count = Math.max(5, Math.round((TAU * rad(t)) / width));
    for (let k = 0; k < count; k++) {
      const a = ((k + (i % 2) * 0.5) / count) * TAU + (r() - 0.5) * 0.04;
      X.set(Math.sin(a), 0, -Math.cos(a));
      Y.set(-Math.cos(a) * dr, dy, -Math.sin(a) * dr).normalize();
      Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z);
      list.push({ p: [Math.cos(a) * rad(up) * 1.0 + Z.x * 0.02, up * height + Z.y * 0.02, Math.sin(a) * rad(up) + Z.z * 0.02], q: new THREE.Quaternion().setFromRotationMatrix(M), s: [(TAU * rad(t)) / count * 1.06, len * (1.35 + r() * 0.15), 0.3], c: jitter(color, r) });
    }
  }
  g.add(instanced(shingle(), mat('stone', 0xffffff, { roughness: 0.7 }), list));
  return g;
}

// Two tiled slopes under a ridge beam; runs along x.
export function gableRoof(width, depth, rise, color, seed = 5) {
  const r = seeded(seed), g = new THREE.Group();
  const slope = Math.hypot(depth / 2, rise), rows = Math.max(3, Math.round(slope / 0.16)), cols = Math.round(width / 0.18);
  const list = [];
  const tilt = Math.atan2(depth / 2, rise);
  for (const side of [1, -1]) {
    const board = new THREE.Mesh(beam(width, slope, 0.05), mat('wood', new THREE.Color(color).multiplyScalar(0.5)));
    board.position.set(0, rise / 2 - 0.03, side * depth / 4);
    board.rotation.x = -side * tilt;
    board.castShadow = true;
    g.add(board);
    for (let i = 0; i < rows; i++) {
      const up = (i + 1) / rows;
      for (let k = 0; k < cols; k++) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-side * tilt, side > 0 ? 0 : Math.PI, 0, 'YXZ'));
        if (side < 0) q.setFromEuler(new THREE.Euler(-tilt, Math.PI, 0, 'YXZ'));
        list.push({ p: [-width / 2 + (k + 0.5 + (i % 2) * 0.25) * (width / cols) - (i % 2) * width / cols * 0.25, up * rise + 0.035, side * (depth / 2) * (1 - up) + side * 0.04], q, s: [(width / cols) * 1.04, (slope / rows) * 1.45, 0.3], c: jitter(color, r) });
      }
    }
  }
  g.add(instanced(shingle(), mat('stone', 0xffffff, { roughness: 0.7 }), list));
  const ridge = new THREE.Mesh(beam(width + 0.12, 0.09, 0.11), mat('wood', 0x8a5a36));
  ridge.position.y = rise + 0.04;
  g.add(ridge);
  return g;
}

// A ring of fitted stones: foundations, wells and fire pits.
export function stoneRing(radius, size, color, { count, y = 0, seed = 2, squash = 0.75, z = 1 } = {}) {
  const r = seeded(seed), n = count || Math.round((TAU * radius) / (size * 1.55));
  const list = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + (r() - 0.5) * 0.12;
    return { p: [Math.cos(a) * radius, y + (r() - 0.5) * size * 0.2, Math.sin(a) * radius * z], r: [(r() - 0.5) * 0.3, -a + Math.PI / 2 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.3], s: [1 + r() * 0.3, 0.85 + r() * 0.35, 0.9 + r() * 0.25], c: jitter(color, r, 0.13) };
  });
  return instanced(rock(size, seed, squash), mat('stone', 0xffffff), list);
}

// --- leaves ---------------------------------------------------------------------------------

function cardTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  draw(c.getContext('2d'), seeded(17));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;
  return t;
}

const leafTex = () => cache.leaf || (cache.leaf = cardTexture((g, r) => {
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 46, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, l = 10 + r() * 9;
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5));
    const v = 150 + r() * 105 - (i < 25 ? 60 : 0);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill();
    g.strokeStyle = 'rgba(60,60,60,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke();
    g.restore();
  }
}));

const needleTex = () => cache.needle || (cache.needle = cardTexture((g, r) => {
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const t = r(), side = r() < 0.5 ? -1 : 1, x = 64 + side * r() * 6, y = 8 + t * 100;
    const v = 120 + r() * 135;
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * (10 + t * 40) * (0.6 + r() * 0.4), y + 8 + r() * 14); g.stroke();
  }
  g.strokeStyle = '#777'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 6); g.lineTo(64, 110); g.stroke();
}));

export function rustle(material, strength = 0.035, key = 'leaf') {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = WIND;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        vec3 ip = instanceMatrix[3].xyz;
        float wave = sin(uTime*1.7 + ip.x*1.3 + ip.z*0.9 + ip.y*2.1) + sin(uTime*3.9 + ip.x*4.0 + ip.y*3.0)*0.35;
        mvPosition.x += wave * ${strength.toFixed(3)};
        mvPosition.y += wave * ${(strength * 0.35).toFixed(3)} * position.x * 3.0;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => `rustle-${key}-${strength}`;
  return material;
}

const UP = new THREE.Vector3(0, 0, 1);
const card = (p, out, size, roll, color) => {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, out.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll));
  return { p, q, s: size, c: color };
};

// Broadleaf crowns made of hundreds of leaf clusters. `crowns`: [{x, y, z, r, color}].
export function leaves(crowns, { per = 80, size = 0.52, seed = 8 } = {}) {
  const r = seeded(seed), list = [], out = new THREE.Vector3();
  for (const c of crowns) {
    for (let i = 0; i < per * Math.min(1.4, c.r); i++) {
      const a = r() * TAU, h = r() * 2 - 1, ring = Math.sqrt(1 - h * h), d = 0.55 + r() * 0.5;
      out.set(Math.cos(a) * ring, h * 0.9 + 0.25, Math.sin(a) * ring);
      const tone = new THREE.Color(c.color).offsetHSL((r() - 0.5) * 0.04, 0, h * 0.09 + (d - 0.8) * 0.16 + (r() - 0.5) * 0.07);
      list.push(card([c.x + out.x * c.r * d, c.y + h * c.r * d * 0.82, c.z + out.z * c.r * d], out, size * (0.75 + r() * 0.5), r() * TAU, tone));
    }
  }
  const m = rustle(new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72 }));
  return instanced(new THREE.PlaneGeometry(1, 1), m, list);
}

// Fir trees: whorls of drooping needled branches. `trees`: [{x, z, h, color}].
export function firs(trees, { seed = 12 } = {}) {
  const r = seeded(seed), list = [], out = new THREE.Vector3(), trunks = [];
  for (const tr of trees) {
    const tiers = Math.round(tr.h * 5.5);
    trunks.push({ p: [tr.x, tr.h * 0.42, tr.z], s: [tr.h * 0.05, tr.h * 0.84, tr.h * 0.05] });
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, reach = (1 - t) * tr.h * 0.3 + 0.1, y = tr.h * (0.16 + t * 0.84);
      const n = Math.max(4, Math.round(reach * 13));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + i * 0.9 + r() * 0.4;
        // The card lies along its branch: its top points to the trunk, its face to the sky.
        const dir = new THREE.Vector3(Math.cos(a), -0.45 + t * 0.2, Math.sin(a)).normalize();
        const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        out.crossVectors(side, dir).normalize();
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir.clone().negate(), out));
        const s = reach * (0.95 + r() * 0.3);
        list.push({ p: [tr.x + dir.x * s * 0.5, y + dir.y * s * 0.5, tr.z + dir.z * s * 0.5], q, s: [s * 0.78, s * 1.15, 1], c: new THREE.Color(tr.color).offsetHSL(0, 0, t * 0.1 + (r() - 0.5) * 0.08) });
      }
    }
    list.push(card([tr.x, tr.h * 1.02, tr.z], new THREE.Vector3(0, 0.1, 1), tr.h * 0.16, Math.PI, new THREE.Color(tr.color).offsetHSL(0, 0, 0.1)));
  }
  const g = new THREE.Group();
  const m = rustle(new THREE.MeshStandardMaterial({ map: needleTex(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.75 }), 0.02, 'fir');
  g.add(instanced(new THREE.PlaneGeometry(1, 1), m, list));
  g.add(instanced(new THREE.CylinderGeometry(0.35, 1, 1, 8), mat('bark', 0x6a4830), trunks));
  return g;
}

// A leaning, forked trunk; the crowns go wherever its branches end.
export function trunk(x, z, h, seed) {
  const r = seeded(seed), g = new THREE.Group();
  const bark = mat('bark', 0x8a6444);
  const lean = (r() - 0.5) * 0.3;
  const base = new THREE.Mesh(tube([[0, 0, 0], [lean * 0.3, h * 0.35, 0.02], [lean, h * 0.7, 0]], h * 0.065, 9), bark);
  const ends = [[lean, h, 0]];
  const flare = new THREE.Mesh(lathe([[h * 0.13, 0], [h * 0.082, h * 0.08], [h * 0.062, h * 0.22]], 10), bark);
  g.add(base, flare);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + r() * 1.5, out = h * (0.24 + r() * 0.12), end = [lean + Math.cos(a) * out, h * (0.8 + r() * 0.2), Math.sin(a) * out];
    g.add(new THREE.Mesh(tube([[lean * 0.6, h * (0.42 + i * 0.08), 0], [lean + Math.cos(a) * out * 0.5, h * (0.66 + i * 0.04), Math.sin(a) * out * 0.5], end], h * 0.028, 6, 10), bark));
    ends.push(end);
  }
  ends.push([lean, h * 0.7, 0]);
  g.position.set(x, 0, z);
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return { group: g, ends: ends.map(([a, b, c]) => [x + a, b, z + c]) };
}

// --- light, shadow and water ----------------------------------------------------------------

export function contact(w, d, opacity = 0.55) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity, depthWrite: false }));
  m.position.y = 0.035;
  return m;
}

export function spill(color, size, opacity = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.y = 0.06;
  return m;
}

// Rippling water with a deep middle, the sky caught on the crests and a bright lapping edge.
export function water(radius, { deep = 0x06324a, shallow = 0x1f8a96, sky = 0x9fd8ff } = {}) {
  const t = textures('stone');
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: WIND, uNoise: { value: t.map }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uSky: { value: new THREE.Color(sky) } },
    vertexShader: `varying vec2 vUv; varying vec3 vView; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vView = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uDeep, uShallow, uSky; varying vec2 vUv; varying vec3 vView;
      float h(vec2 p){ return texture2D(uNoise, p*0.9 + vec2(uTime*0.021, uTime*0.013)).r + texture2D(uNoise, p*1.7 - vec2(uTime*0.017, uTime*0.026)).r; }
      void main(){
        vec2 c = vUv*2.0 - 1.0; float d = length(c);
        float e = 0.012; float a = h(vUv);
        vec3 n = normalize(vec3((a - h(vUv + vec2(e,0.0)))*2.2, 1.0, (a - h(vUv + vec2(0.0,e)))*2.2));
        vec3 v = normalize(vView);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 col = mix(uDeep, uShallow, smoothstep(0.25, 1.0, d) + (a - 1.0)*0.5);
        col = mix(col, uSky, clamp(fres*1.6 + smoothstep(1.12, 1.45, a)*0.35, 0.0, 0.8));
        float glint = pow(max(dot(reflect(-v, n), normalize(vec3(-0.35, 0.8, -0.5))), 0.0), 90.0);
        col += vec3(1.0, 0.95, 0.85)*glint*1.6;
        col += uSky*smoothstep(0.86, 0.97, d + sin(uTime*2.0 + d*20.0 + a*6.0)*0.035)*0.45;
        gl_FragColor = vec4(col, 0.94);
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = false;
  return mesh;
}

// --- the festive spruce ---------------------------------------------------------------------

// One bough, needle by needle, and the snow that lies on the same twigs. Base at the bottom.
function bough() {
  if (cache.bough) return cache.bough;
  const r = seeded(51), W = 256, H = 384;
  const canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const needles = canvas(), snow = canvas(), g = needles.getContext('2d'), s = snow.getContext('2d');
  const twigs = [[128, 380, 128, 16]];
  for (let i = 0; i < 13; i++) {
    const t = 0.05 + (i / 13) * 0.86, y = 380 - t * 364;
    for (const side of [-1, 1]) {
      const len = (1 - t * 0.78) * 122 * (0.85 + r() * 0.25), a = 0.8 + r() * 0.25;
      const x1 = 128 + side * Math.sin(a) * len, y1 = y - Math.cos(a) * len - 4;
      twigs.push([128, y + side * 5, x1, y1]);
      if (len > 55) twigs.push([128 + (x1 - 128) * 0.45, y + (y1 - y) * 0.45, 128 + (x1 - 128) * 0.62, y1 - 16]);
    }
  }
  g.lineCap = 'round';
  g.strokeStyle = '#3a2616';
  for (const [x0, y0, x1, y1] of twigs) { g.lineWidth = x0 === 128 && x1 === 128 ? 6 : 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  // A dark under-layer first, fresher needles over it, pale new growth at the ends.
  for (const [light, spread, step] of [[17, 17, 2.6], [27, 14, 2.9], [37, 10, 5]]) {
    for (const [x0, y0, x1, y1] of twigs) {
      const len = Math.hypot(x1 - x0, y1 - y0), along = Math.atan2(y1 - y0, x1 - x0);
      for (let d = 2; d < len + 3; d += step) {
        const u = d / len, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        for (const side of [-1, 1]) {
          const a = along + side * (0.55 + r() * 0.55), l = spread * (0.6 + r() * 0.55) * (1 - u * 0.25);
          g.strokeStyle = `hsl(${146 + r() * 24 - light * 0.3}, ${34 + r() * 16}%, ${light + r() * 9 + u * 6}%)`;
          g.lineWidth = 1.8;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        }
      }
    }
  }
  for (const [x0, y0, x1, y1] of twigs) {
    for (let u = 0.3; u < 1; u += 0.11) {
      if (r() < 0.55) continue;
      const x = x0 + (x1 - x0) * u + (r() - 0.5) * 6, y = y0 + (y1 - y0) * u + (r() - 0.5) * 6, k = 4 + r() * 7 * u;
      const soft = s.createRadialGradient(x, y, 0, x, y, k);
      soft.addColorStop(0, 'rgba(255,255,255,1)'); soft.addColorStop(0.6, 'rgba(232,244,255,0.95)'); soft.addColorStop(1, 'rgba(210,232,255,0)');
      s.fillStyle = soft;
      s.beginPath(); s.ellipse(x, y, k * 1.15, k * 0.8, Math.atan2(y1 - y0, x1 - x0), 0, TAU); s.fill();
    }
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true; return t; };
  return (cache.bough = { needles: tex(needles), snow: tex(snow) });
}

// A bough bends under its own weight, lifts its tip and lets the side twigs hang.
function boughGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 8).translate(0, 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, -0.3 * y * y + 0.55 * Math.max(0, y - 0.62) ** 2 - 0.34 * x * x);
  }
  geo.computeVertexNormals();
  return geo;
}

// A dense, snow-dusted spruce. Returns the group and the bough ends, where things can hang.
export function spruce(height, radius, { seed = 4 } = {}) {
  const r = seeded(seed), g = new THREE.Group();
  const boughs = [], snowy = [], tips = [];
  const up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
  const place = (list, a, y, out, lift, len, wide, shade, roll = 0) => {
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift));
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    const face = new THREE.Vector3().crossVectors(side, dir).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(side, dir, face));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(up, roll));
    const item = { p: [Math.cos(a) * out, y, Math.sin(a) * out], q, s: [wide, len, len], c: new THREE.Color().setScalar(shade) };
    list.push(item);
    return { item, dir };
  };
  const rows = 17;
  for (let i = 0; i < rows; i++) {
    const t = i / rows, y = 0.3 + t * (height - 0.62) + (r() - 0.5) * 0.05;
    const reach = radius * Math.pow(1 - t, 0.82) + 0.16;
    const n = Math.max(6, Math.round(reach * 11) + 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + i * 2.4 + (r() - 0.5) * 0.35;
      const len = reach * (0.84 + r() * 0.3), lift = -0.3 + t * 0.55 + (r() - 0.5) * 0.18;
      const wide = Math.max(0.24, len * 0.74);
      const { item, dir } = place(boughs, a, y, 0.03, lift, len, wide, 0.86 + r() * 0.3 + t * 0.12);
      if (r() < 0.48) snowy.push({ ...item, p: [item.p[0], item.p[1] + 0.014, item.p[2]], c: undefined });
      // Where the bent bough actually ends.
      const flat = Math.hypot(dir.x, dir.z);
      tips.push({ x: dir.x * len * 0.92, y: y + dir.y * len * 0.92 - len * 0.2 * flat, z: dir.z * len * 0.92, t, a });
      // A shorter one above it, rolled, so the crown has depth from every side.
      place(boughs, a + 0.22, y + 0.06, 0.02, lift + 0.22, len * 0.66, wide * 0.72, 0.7 + r() * 0.25, (r() - 0.5) * 1.3);
    }
    // Dark growth by the trunk closes every gap.
    for (let k = 0; k < 7; k++) place(boughs, (k / 7) * TAU + i, y - 0.03, 0, 0.35 + r() * 0.5, reach * 0.55, reach * 0.55, 0.42, (r() - 0.5) * 2);
  }
  // The leader at the top.
  for (let k = 0; k < 9; k++) place(boughs, (k / 9) * TAU, height - 0.42 + (k % 3) * 0.07, 0.01, 1.15 + (k % 3) * 0.12, 0.42 - (k % 3) * 0.05, 0.2, 1.05, (r() - 0.5));
  const t = bough(), geo = boughGeometry();
  const green = new THREE.MeshStandardMaterial({ map: t.needles, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.68, emissive: 0xffffff, emissiveMap: t.needles, emissiveIntensity: 0.13 });
  g.add(instanced(geo, rustle(green, 0.008, 'spruce'), boughs));
  const white = new THREE.MeshStandardMaterial({ map: t.snow, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.55, emissive: 0x34465e });
  g.add(instanced(geo, rustle(white, 0.008, 'spruce-snow'), snowy, false));
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, height * 0.55, 10).translate(0, height * 0.275, 0), mat('bark', 0x5a3c26));
  stem.castShadow = true;
  g.add(stem);
  return { group: g, tips };
}

// --- batching -------------------------------------------------------------------------------

// Hundreds of small parts are glued together by material, so a phone draws them in a few calls.
// Whatever `tick` moves is left alone, as are glass, light and instanced pieces.
export function bake(root, tick = () => {}) {
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material.isMeshStandardMaterial && !o.material.isMeshPhysicalMaterial && !o.material.transparent && !o.material.emissiveMap) meshes.push(o); });
  const pose = () => { root.updateMatrixWorld(true); return meshes.map((m) => m.matrixWorld.elements.join()); };
  tick(1.13); const a = pose(); tick(2.71); const b = pose(); tick(4.37); const c = pose();
  const groups = new Map();
  meshes.forEach((m, i) => {
    if (a[i] !== b[i] || b[i] !== c[i]) return;
    const q = m.material;
    const key = [q.map?.uuid, q.color.getHex(), q.roughness, q.metalness, q.emissive.getHex(), q.emissiveIntensity, q.side, q.vertexColors, q.flatShading, m.castShadow].join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  });
  const inverse = root.matrixWorld.clone().invert();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const parts = list.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
    });
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (!merged) continue;
    const one = new THREE.Mesh(merged, list[0].material);
    one.castShadow = list[0].castShadow;
    one.receiveShadow = true;
    root.add(one);
    for (const m of list) {
      m.removeFromParent();
      if (!m.geometry.userData.shared) m.geometry.dispose();
    }
  }
}
