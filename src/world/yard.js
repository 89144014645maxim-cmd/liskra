// What makes the home island a garden and not an arena: a lawn with trodden paths, stepping
// stones, a rail fence, leafy trees, real boulders and soft mountains.
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded } from '../core/math.js';
import { mat, plain, glowing, rock, tube, instanced, leaves, firs, trunk, spill, noise, rustle } from './craft.js';

const PATHS = [
  [[0, 6.6], [0.25, 3.4], [-0.1, 1.2], [-0.25, -1.4], [0.2, -3.8], [0.45, -6.2], [0.6, -8]],
  [[0.2, 4.6], [-0.7, 4.7]], [[-0.25, -1.4], [-2.3, -1.55]], [[-0.1, 1.1], [-1.5, 0.6]], [[-0.2, -0.8], [1.9, -0.7]],
  [[0.2, -3.9], [2.5, -4.4]], [[0.4, -5.9], [-1.3, -6.4]], [[0.25, 3.3], [2.1, 3.0]], [[0.25, 3.3], [-1.8, 3.3]],
];
const CLEAR = [[-1.6, 4.7, 1.15], [-2.45, -1.6, 0.7]];

// Distance to the nearest path or bare patch: negative inside it.
export function trail(x, z) {
  let best = 9;
  for (const path of PATHS) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az;
      const u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u) - 0.4);
    }
  }
  for (const [cx, cz, r] of CLEAR) best = Math.min(best, Math.hypot(x - cx, z - cz) - r);
  return best;
}

// Colour and height of one spot of the yard's ground, for the floor painter.
export function yardGround(wx, wz, n1, n2, tuft) {
  const d = trail(wx, wz) + (n2 - 0.5) * 0.55 + (tuft - 0.5) * 0.18;
  const dirt = clamp(0.5 - d * 4, 0, 1);
  const patch = clamp((n1 - 0.42) * 3, 0, 1), dry = clamp((noise(wx * 0.11 + 0.4, wz * 0.11) - 0.55) * 5, 0, 1);
  const blade = noise(wx * 0.9, wz * 0.9), grain = noise(wx * 2.3 + 0.2, wz * 2.3);
  const lawn = [lerp(lerp(58, 100, patch), 132, dry), lerp(lerp(112, 148, patch), 140, dry), lerp(lerp(44, 52, patch), 56, dry)];
  const soil = [150, 114, 76];
  const pebble = grain > 0.66 ? 36 : grain < 0.34 ? -22 : 0;
  const shade = 0.82 + blade * 0.36;
  const color = lawn.map((c, i) => lerp(c * shade, soil[i] * (0.86 + n2 * 0.3) + pebble, dirt));
  return { color, height: lerp(blade * 3.2 + tuft * 1.5, grain * 1.4, dirt), dirt };
}

// A soft, ridged mountain with rock flanks, a green foot and snow on top.
function mountain(radius, height, seed) {
  const g = new THREE.ConeGeometry(radius, height, 72, 36, true);
  const p = g.attributes.position, color = new Float32Array(p.count * 3), c = new THREE.Color();
  const green = new THREE.Color(0x3f7a44), stone = new THREE.Color(0x7a7884), snow = new THREE.Color(0xf0f6ff);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = clamp(y / height + 0.5, 0, 1);
    const a = Math.atan2(z, x) / TAU + 0.5;
    const ridge = 1 - Math.abs(noise(a * 2 + seed, h * 0.35) - 0.5) * 2, bumps = noise(a * 6 + seed, h * 1.4);
    const k = 0.62 + ridge * ridge * 0.62 + (bumps - 0.5) * 0.3;
    const top = Math.pow(1 - h, 0.82) / Math.max(0.001, 1 - h);
    p.setXYZ(i, x * k * top, y + (bumps - 0.5) * height * 0.07 * (1 - h), z * k * top);
    c.copy(green).lerp(stone, clamp((h - 0.22 + (bumps - 0.5) * 0.4) * 4, 0, 1)).lerp(snow, clamp((h - 0.66 + (ridge - 0.7) * 0.35) * 8, 0, 1));
    c.multiplyScalar(0.8 + noise(a * 19, h * 5) * 0.42);
    color.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat('stone', 0xffffff, { vertexColors: true, normalScale: new THREE.Vector2(1.4, 1.4) }));
  g.attributes.uv.array.forEach((v, i, all) => { all[i] = v * (i % 2 ? 3 : 8); });
  m.position.y = height / 2 - 0.3;
  m.receiveShadow = true;
  return m;
}

export function dressYard({ group, spots, outside, bounds }) {
  const r = seeded(77);
  const jitter = (a, b) => a + r() * (b - a);

  // Stepping stones worn into the main paths.
  const flags = [];
  for (const path of PATHS) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], len = Math.hypot(bx - ax, bz - az);
      for (let s = 0.2; s < len; s += 0.46) {
        const u = s / len;
        flags.push({ p: [lerp(ax, bx, u) + jitter(-0.14, 0.14), 0.0, lerp(az, bz, u) + jitter(-0.08, 0.08)], r: [0, r() * TAU, 0], s: [jitter(0.8, 1.25), 1, jitter(0.7, 1.05)], c: new THREE.Color(0xa8a294).offsetHSL(0, 0, jitter(-0.12, 0.08)) });
      }
    }
  }
  group.add(instanced(rock(0.21, 5, 0.22), mat('stone', 0xffffff), flags, false));

  // Meadow flowers and clover off the paths.
  const petals = [], hearts = [];
  const tints = [0xffffff, 0xffe070, 0xff9ac0, 0xb8a0ff];
  for (let n = 0; n < 130;) {
    const x = jitter(-bounds.x, bounds.x), z = jitter(-bounds.z, bounds.z);
    if (trail(x, z) < 0.25) continue;
    const c = tints[n % 4], k = jitter(0.55, 1);
    for (let p = 0; p < 5; p++) { const a = (p / 5) * TAU + n; petals.push({ p: [x + Math.cos(a) * 0.034 * k, 0.09 * k, z + Math.sin(a) * 0.034 * k], r: [0, -a, 0.3], s: [1.25 * k, 0.3 * k, 0.7 * k], c }); }
    hearts.push({ p: [x, 0.1 * k, z], s: k * 0.6 });
    n++;
  }
  group.add(instanced(new THREE.SphereGeometry(0.034, 8, 6), plain(0xffffff, { emissive: 0x1c1a18 }), petals, false));
  group.add(instanced(new THREE.SphereGeometry(0.028, 8, 6), plain(0xf0a010), hearts, false));

  // A rail fence: crooked posts, two bowed rails, roses along the sides.
  const bx = bounds.x + 0.34, bz = bounds.z + 0.3, posts = [], rails = [], roses = [], vines = [];
  const bark = mat('bark', 0x9a7450);
  const span = (ax, az, cx, cz, n, height) => {
    let last;
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = lerp(ax, cx, u) + jitter(-0.04, 0.04), z = lerp(az, cz, u) + jitter(-0.04, 0.04), h = height * jitter(0.92, 1.12);
      posts.push({ p: [x, h / 2, z], r: [jitter(-0.06, 0.06), r() * TAU, jitter(-0.06, 0.06)], s: [1, h, 1] });
      if (last) for (const level of [0.42, 0.8]) rails.push([[last[0], last[2] * level, last[1]], [(last[0] + x) / 2, (last[2] + h) * 0.5 * level - 0.035, (last[1] + z) / 2], [x, h * level, z]]);
      if (i % 3 === 1 && height > 0.5) vines.push({ x, y: h * 0.62, z, r: 0.17, color: 0x3f8a36 });
      last = [x, z, h];
    }
  };
  const gate = 0.75;
  span(-bx, -bz, -bx, bz, 11, 0.74);
  span(bx, -bz, bx, bz, 11, 0.74);
  span(-bx, -bz, -gate, -bz, 3, 0.74);
  span(gate, -bz, bx, -bz, 3, 0.74);
  span(-bx, bz, -gate, bz, 3, 0.46);
  span(gate, bz, bx, bz, 3, 0.46);
  group.add(instanced(new THREE.CylinderGeometry(0.075, 0.1, 1, 9), bark, posts));
  group.add(instanced(new THREE.SphereGeometry(0.078, 10, 6, 0, TAU, 0, Math.PI / 2), mat('wood', 0xd8ac74), posts.map((q) => ({ p: [q.p[0], q.s[1], q.p[2]] })), false));
  for (const pts of rails) { const m = new THREE.Mesh(tube(pts, 0.042, 6, 8), bark); m.castShadow = m.receiveShadow = true; group.add(m); }
  group.add(leaves(vines, { per: 110, size: 0.15 }));
  for (const v of vines) for (let i = 0; i < 6; i++) roses.push({ p: [v.x + jitter(-0.16, 0.16), v.y + jitter(-0.08, 0.14), v.z + jitter(-0.16, 0.16)], s: jitter(0.6, 1.1), c: r() < 0.7 ? 0xff5a80 : 0xffd0dc });
  group.add(instanced(new THREE.IcosahedronGeometry(0.045, 1), plain(0xffffff, { emissive: 0x2a0c14 }), roses, false));

  // Trees: leaning leafy ones and tiers of firs, with a pink and a golden crown among them.
  const crowns = [], needles = [];
  const greens = [0x4a8a32, 0x3a7a3a, 0x5a9a34, 0x2f7048];
  spots.forEach(([x, z], i) => {
    if (i % 3 === 2) { needles.push({ x, z, h: jitter(2.3, 3.4), color: greens[i % 4] }); return; }
    const h = jitter(1.7, 2.5), color = i === 0 ? 0xe890b0 : i === 7 ? 0xd8a030 : greens[i % 4];
    const tree = trunk(x, z, h, i + 3);
    group.add(tree.group);
    tree.ends.forEach(([a, b, c], k) => crowns.push({ x: a, y: b + 0.12, z: c, r: k === 4 ? h * 0.3 : h * 0.24, color }));
  });
  for (const [x, z, h] of [[-6.9, -4, 1.8], [6.8, -1.4, 2], [-6.8, 6.4, 1.6], [6.6, 7.6, 1.5], [-2.6, -12.6, 2.2], [2.9, -12.4, 2.4], [-5.2, -9.8, 2.1], [5.4, -10.2, 1.9]]) needles.push({ x, z, h, color: 0x2f7048 });
  group.add(leaves(crowns, { per: 62, size: 0.4 }));
  group.add(firs(needles));

  // Bushes on the near side, where nothing may hide the fox.
  const bushes = [[-4.3, 7.5], [-2.9, 8.9], [4.2, 7.7], [2.7, 9.2], [-5.4, 8.9], [5.5, 9], [0.4, 10], [-6, 3], [6, 2.2], [5.6, -5.2], [-5.5, 1.2]];
  group.add(leaves(bushes.map(([x, z], i) => ({ x, y: 0.22, z, r: 0.42 + (i % 3) * 0.08, color: greens[i % 4] })), { per: 110, size: 0.26 }));
  group.add(instanced(new THREE.IcosahedronGeometry(0.05, 1), glowing(0xffffff, 0.9), bushes.flatMap(([x, z]) => Array.from({ length: 7 }, () => ({ p: [x + jitter(-0.4, 0.4), jitter(0.25, 0.55), z + jitter(-0.3, 0.45)], s: jitter(0.5, 1), c: r() < 0.5 ? 0xff7a9a : 0xffc858 }))), false));

  // Boulders half sunk in the grass.
  const stones = [];
  for (let i = 0; i < 46; i++) { const [x, z] = outside(0.9); stones.push({ p: [x, 0.02, z], r: [jitter(-0.2, 0.2), r() * TAU, jitter(-0.2, 0.2)], s: i < 8 ? jitter(1.6, 2.6) : jitter(0.4, 1.2), c: new THREE.Color(0x8a8a80).offsetHSL(0, 0, jitter(-0.1, 0.1)) }); }
  group.add(instanced(rock(0.16, 9, 0.75), mat('stone', 0xffffff), stones, true));

  // Far mountains.
  [[-6.6, -18, 4.2, 6.4], [0.8, -21, 5, 7.6], [6.8, -17.5, 3.8, 5.4], [-11.5, -12, 3, 3.6], [11.5, -13, 3.2, 4]].forEach(([x, z, rad, h], i) => {
    const m = mountain(rad, h, i * 0.37);
    m.position.x = x; m.position.z = z;
    group.add(m);
  });
  group.add(firs(Array.from({ length: 26 }, (_, i) => ({ x: -12 + i * 0.95 + jitter(-0.3, 0.3), z: -13.6 - Math.sin(i * 2.1) * 0.9, h: jitter(1, 2), color: 0x285c44 })), { seed: 5 }));

  // Little lamps on the fence.
  const lamps = [];
  for (const z of [-4.6, -1.5, 1.6, 4.7]) for (const side of [-1, 1]) lamps.push([side * bx, z]);
  group.add(instanced(new THREE.SphereGeometry(0.085, 14, 10), glowing(0xffc060, 2.4), lamps.map(([x, z]) => ({ p: [x, 0.92, z] })), false));
  group.add(instanced(new THREE.ConeGeometry(0.13, 0.09, 8), plain(0x2a2630, { metalness: 0.7 }), lamps.map(([x, z]) => ({ p: [x, 1.04, z] })), false));
  for (const [x, z] of lamps) { const s = spill(0xff9a40, 2.2, 0.26); s.position.set(x, 0.05, z); group.add(s); }
}
