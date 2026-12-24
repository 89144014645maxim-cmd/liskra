// Layered floating-island worlds: painted relief floor, cliffs, wind-blown vegetation that the
// hero brushes aside, props, a moving abyss below (clouds or lava) and distant islands.
import * as THREE from 'three';
import { flames } from '../gfx/flame.js';
import { TAU, clamp, lerp, seeded } from '../core/math.js';
import { noiseData, runeTexture, glowTexture } from '../gfx/textures.js';
import { model, modelSize, PAINT } from './models.js';
import { candy, aurora, toys, reef } from './decor.js';
import { yardGround, dressYard, trail } from './yard.js';
import { WIND, bake } from './craft.js';

// More sun and less fill than the biome tables say: deeper shade, brighter highlights.
const SUN = 1.48, FILL = 0.52;

// Half the width and depth of the arena. The big islands of the second story widen it.
export const BOUNDS = { x: 4.1, z: 6.1 };
const SMALL = { x: 4.1, z: 6.1 }, BIG = { x: 5.1, z: 7.5 };

export const BIOMES = [
  { name: 'grove', sky: [0x0d4f7a, 0x8fe0c8], fog: 0x6fbfae, sun: [0xffe4b4, 2.3], hemi: [0xb8e4ff, 0x35521f, 0.78], stone: [160, 146, 112], mortar: [78, 112, 46], outer: [66, 118, 52], outer2: [102, 146, 54], cliff: 0x6a5238, abyss: [0x3f9ab0, 0xe8fff2], lava: 0, amb: 'pollen', curb: 0x7dffb0 },
  { name: 'frost', sky: [0x050f30, 0x4f86c6], fog: 0x345c92, sun: [0xd4e6ff, 1.9], hemi: [0xa8c8ff, 0x34406c, 1.05], stone: [88, 116, 164], mortar: [160, 188, 226], outer: [138, 164, 204], outer2: [176, 198, 228], cliff: 0x5a6f96, abyss: [0x14285a, 0x8ab4e8], lava: 0, amb: 'snow', curb: 0x86e8ff },
  { name: 'canyon', sky: [0x2a0a2a, 0xff9648], fog: 0x8a3a30, sun: [0xffc292, 2.7], hemi: [0xffb892, 0x4a1a12, 1.0], stone: [142, 100, 80], mortar: [52, 24, 20], outer: [92, 46, 32], outer2: [132, 70, 40], cliff: 0x4a241c, abyss: [0x6a0a00, 0xffb030], lava: 1, amb: 'ember', curb: 0xffa040 },
  { name: 'citadel', sky: [0x0c0724, 0x5c4a9c], fog: 0x2e2458, sun: [0xddd2ff, 2.3], hemi: [0xb4a6ff, 0x2a2054, 1.15], stone: [122, 112, 160], mortar: [222, 180, 92], outer: [96, 86, 142], outer2: [138, 126, 186], cliff: 0x3a3060, abyss: [0x140d30, 0x7a68b8], lava: 0, amb: 'rain', curb: 0xc98cff },
  { name: 'shore', sky: [0x020a1e, 0x1a5a6a], fog: 0x17405a, sun: [0xd2ecff, 2.2], hemi: [0x9ad8ff, 0x1c2c4e, 1.15], stone: [86, 112, 138], mortar: [170, 206, 224], outer: [138, 170, 196], outer2: [184, 208, 230], cliff: 0x334466, abyss: [0x041830, 0x2c86a8], lava: 0, amb: 'snow', curb: 0x8affd8 },
  // `like` names the island whose creatures, props and scenery models a new one borrows.
  { name: 'candy', like: 0, big: true, decor: candy, sky: [0x7a4ab0, 0xffc8dc], fog: 0xe8a0c0, sun: [0xfff0d8, 2.2], hemi: [0xffe0f0, 0x8a4a6a, 0.85], stone: [224, 176, 168], mortar: [255, 240, 224], outer: [120, 196, 168], outer2: [172, 222, 190], cliff: 0x9a5a48, abyss: [0xc86aa0, 0xfff0f6], lava: 0, amb: 'pollen', curb: 0xff7ac0 },
  { name: 'aurora', like: 1, big: true, decor: aurora, sky: [0x02041a, 0x2a4a9a], fog: 0x1c2a5e, sun: [0xc8e0ff, 1.8], hemi: [0x9ab8ff, 0x2a1c5a, 1.15], stone: [112, 132, 190], mortar: [190, 214, 255], outer: [120, 146, 200], outer2: [176, 200, 240], cliff: 0x3a3a78, abyss: [0x0a0830, 0x5a3aa8], lava: 0, amb: 'snow', curb: 0x66ffd0 },
  { name: 'toys', like: 3, big: true, decor: toys, sky: [0x140a3a, 0xff9a6a], fog: 0x5a3a6a, sun: [0xffe0b0, 2.0], hemi: [0xffd8b0, 0x3a2050, 1.0], stone: [196, 150, 110], mortar: [240, 214, 170], outer: [140, 66, 86], outer2: [176, 94, 104], cliff: 0x6a3a2a, abyss: [0x140830, 0x8a3a6a], lava: 0, amb: 'snow', curb: 0xffd45a },
  { name: 'reef', like: 3, big: true, decor: reef, sky: [0x020c28, 0x1a8ab8], fog: 0x145a86, sun: [0xc8f4ff, 2.0], hemi: [0x8ae0ff, 0x1a2a5a, 1.2], stone: [70, 150, 170], mortar: [150, 225, 225], outer: [214, 180, 130], outer2: [240, 212, 164], cliff: 0x2a4a6a, abyss: [0x021030, 0x1a78a8], lava: 0, amb: 'bubble', curb: 0x6affe8 },
];

// Evening and night versions of a biome: same island, different light.
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
function atTime(b, time) {
  if (time === 'dusk') {
    return { ...b, sky: [mix(b.sky[0], 0x3a1650, 0.5), mix(b.sky[1], 0xffa06a, 0.6)], fog: mix(b.fog, 0xa8566a, 0.5),
      sun: [mix(b.sun[0], 0xff6a20, 0.85), b.sun[1] * 1.15], hemi: [mix(b.hemi[0], 0x9a70e0, 0.7), mix(b.hemi[1], 0x4a1830, 0.55), b.hemi[2] * 0.82],
      grade: [1.1, 0.93, 0.86], env: 0.24,
      abyss: [mix(b.abyss[0], 0x6a2a5a, b.lava ? 0 : 0.6), mix(b.abyss[1], 0xffb088, b.lava ? 0 : 0.6)] };
  }
  if (time === 'night') {
    return { ...b, sky: [mix(b.sky[0], 0x04061a, 0.7), mix(b.sky[1], 0x2a3a80, 0.7)], fog: mix(b.fog, 0x121a40, 0.75),
      sun: [mix(b.sun[0], 0x5a84ff, 0.85), b.sun[1] * 0.5], hemi: [mix(b.hemi[0], 0x4a5cd0, 0.75), mix(b.hemi[1], 0x080a20, 0.7), b.hemi[2] * 0.62],
      grade: [0.82, 0.9, 1.14], env: 0.1,
      abyss: b.lava ? b.abyss : [mix(b.abyss[0], 0x080c28, 0.8), mix(b.abyss[1], 0x3a50a0, 0.75)], amb: b.amb === 'pollen' ? 'firefly' : b.amb };
  }
  return b;
}

const NOISE = noiseData(256, 4);
const noiseAt = (u, v) => NOISE[((((v * 256) | 0) % 256 + 256) % 256) * 256 + ((((u * 256) | 0) % 256 + 256) % 256)];

// Island top extends well past the arena so portrait screens are fully dressed.
const GW = 17, GD = 23, GZ = 0;   // width, depth, centre z

function paintFloor(b, seed, yard = false) {
  const W = 512, H = 752;
  const color = new Uint8Array(W * H * 4), normal = new Uint8Array(W * H * 4), height = new Float32Array(W * H);
  const r = seeded(seed);
  const cell = 44;
  const cols = Math.ceil(W / cell) + 2, rows = Math.ceil(H / cell) + 2;
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push([(i - 1 + 0.15 + r() * 0.7) * cell, (j - 1 + 0.15 + r() * 0.7) * cell, r()]);
  const px = GW / W, pz = GD / H;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const n1 = noiseAt(x / 190, y / 190), n2 = noiseAt(x / 47 + 0.3, y / 47);
      const wx = x * px - GW / 2, wz = y * pz - GD / 2 + GZ;
      // Distance outside the arena, roughened so paving breaks up naturally.
      const out = Math.max(Math.abs(wx) - BOUNDS.x, Math.abs(wz) - BOUNDS.z) + (n1 - 0.5) * 2.4;
      const ci = Math.floor(x / cell) + 1, cj = Math.floor(y / cell) + 1;
      let d1 = 1e9, d2 = 1e9, id = 0;
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (let i = ci - 1; i <= ci + 1; i++) {
          const p = pts[j * cols + i];
          if (!p) continue;
          const d = Math.hypot(x - p[0] + (n2 - 0.5) * 9, y - p[1] + (n1 - 0.5) * 9);
          if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
        }
      }
      const edge = d2 - d1;
      const paved = clamp(0.6 - out * 0.9, 0, 1);
      const gap = clamp((edge - 2.2) / 2.4, 0, 1) * paved;
      const bevel = clamp(edge / 13, 0, 1);
      const shade = 0.9 + id * 0.2 + (n2 - 0.5) * 0.18;
      const tuft = noiseAt(x / 16, y / 16);
      const mixOut = clamp((n1 - 0.4) * 3, 0, 1);
      // Quieter, darker surroundings keep the eye on the arena.
      const far = clamp(out / 2.6, 0, 1);
      const lum = (lerp(b.outer[0], b.outer2[0], mixOut) + lerp(b.outer[1], b.outer2[1], mixOut) * 2 + lerp(b.outer[2], b.outer2[2], mixOut)) / 4;
      for (let c = 0; c < 3; c++) {
        const stone = b.stone[c] * shade * (0.82 + bevel * 0.18);
        const ground = lerp(lerp(b.outer[c], b.outer2[c], mixOut), lum, far * 0.22) * (0.88 + tuft * 0.26) * (1 - far * 0.24);
        const seam = b.mortar[c] * (0.7 + tuft * 0.6);
        color[k * 4 + c] = clamp(lerp(ground, lerp(seam, stone, gap), paved), 0, 255);
      }
      color[k * 4 + 3] = 255;
      height[k] = lerp(tuft * 1.6 + n2, gap * (1.6 + bevel * 2 + n2 * 1.5 + id), paved);
      // At home the paving gives way to a lawn with trodden paths.
      if (yard && out < 1.12) {
        const soil = yardGround(wx, wz, n1, n2, tuft);
        const blend = clamp(0.5 - out * 0.45, 0, 1);
        for (let c = 0; c < 3; c++) {
          const outer = lerp(lerp(b.outer[c], b.outer2[c], mixOut), lum, far * 0.22) * (0.88 + tuft * 0.26) * (1 - far * 0.24);
          color[k * 4 + c] = clamp(lerp(outer, soil.color[c], blend), 0, 255);
        }
        height[k] = soil.height;
      }
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const dx = height[y * W + Math.min(W - 1, x + 1)] - height[y * W + Math.max(0, x - 1)];
      const dy = height[Math.min(H - 1, y + 1) * W + x] - height[Math.max(0, y - 1) * W + x];
      const nx = -dx * 0.75, ny = dy * 0.75, len = Math.hypot(nx, ny, 1);
      normal[k * 4] = (nx / len) * 127 + 128;
      normal[k * 4 + 1] = (ny / len) * 127 + 128;
      normal[k * 4 + 2] = (1 / len) * 127 + 128;
      normal[k * 4 + 3] = 255;
    }
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, W, H);
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(color, true), normalMap: tex(normal, false) };
}

function outline(steps = 120) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    const c = Math.cos(a), s = Math.sin(a);
    // Rounded rectangle (superellipse) with a ragged rim.
    const x = Math.sign(c) * Math.abs(c) ** 0.35 * (GW / 2 - 0.5);
    const z = Math.sign(s) * Math.abs(s) ** 0.35 * (GD / 2 - 0.5);
    const j = 1 + (noiseAt(i / 37, 0.2) - 0.5) * 0.14;
    pts.push([x * j, z * j + GZ]);
  }
  return pts;
}

function islandGeometry() {
  const ring = outline();
  const n = ring.length;
  const pos = [], uv = [], idx = [];
  // Top fan
  pos.push(0, 0, GZ); uv.push(0.5, 0.5);
  ring.forEach(([x, z]) => { pos.push(x, 0, z); uv.push((x + GW / 2) / GW, (z - GZ + GD / 2) / GD); });
  for (let i = 0; i < n; i++) idx.push(0, 1 + ((i + 1) % n), 1 + i);
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  top.setIndex(idx);
  top.computeVertexNormals();

  const sp = [], si = [];
  const depths = [[0, 1], [-0.45, 1.015], [-1.3, 0.95], [-2.8, 0.86], [-5, 0.55]];
  depths.forEach(([y, s], level) => {
    ring.forEach(([x, z], i) => {
      const j = level ? (noiseAt(i / 9, level * 0.17) - 0.5) : 0;
      sp.push(x * (s + j * 0.14), y + j * 0.9, (z - GZ) * (s + j * 0.14) + GZ);
    });
  });
  for (let l = 0; l < depths.length - 1; l++) {
    for (let i = 0; i < n; i++) {
      const a = l * n + i, b = l * n + ((i + 1) % n);
      si.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  side.setIndex(si);
  return { top, side: side.toNonIndexed() };
}

// Vertex sway shared by grass, foliage and banners. Grass additionally parts around the hero.
function swaying(mat, uniforms, { strength = 0.1, push = false } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uniforms.uTime;
    s.uniforms.uHero = uniforms.uHero;
    s.uniforms.uGust = uniforms.uGust;
    s.vertexShader = 'uniform float uTime; uniform vec3 uHero, uGust;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float h = max(position.y, 0.0);
      transformed.x += sin(uTime*1.7 + ip.x*0.9 + ip.z*0.6) * ${strength.toFixed(3)} * h;
      transformed.z += cos(uTime*1.3 + ip.x*0.5 + ip.z*1.1) * ${(strength * 0.6).toFixed(3)} * h;
      ${push ? `vec2 away = ip.xz - uHero.xz; float dist = length(away);
      float force = smoothstep(1.3, 0.2, dist) * h * 1.6;
      transformed.xz += normalize(away + vec2(0.001)) * force; transformed.y *= 1.0 - smoothstep(1.3, 0.2, dist)*0.45;
      vec2 wind = ip.xz - uGust.xy; float wd = length(wind);
      float blow = uGust.z * smoothstep(7.0, 0.5, wd) * h * (2.2 + sin(uTime*14.0 - wd*3.0));
      transformed.xz += normalize(wind + vec2(0.001)) * blow; transformed.y *= 1.0 - min(0.6, blow);` : ''}`);
  };
  mat.customProgramCacheKey = () => `sway-${strength}-${push}`;
  return mat;
}

function lumpy(radius, detail, amount, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noiseAt(v.x * 0.9 / radius * 0.31 + seed, v.y * 0.29 / radius + v.z * 0.33 / radius);
    v.multiplyScalar(1 + (n - 0.5) * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const ABYSS_FRAG = /* glsl */`
uniform float uTime, uLava, uFlash; uniform vec3 uA, uB, uFog; uniform sampler2D tNoise;
varying vec3 vW;
void main(){
  vec2 p = vW.xz * 0.022;
  float n = texture2D(tNoise, p + vec2(uTime*0.006, uTime*0.003)).r;
  float m = texture2D(tNoise, p*2.3 - vec2(uTime*0.011, 0.0) + n*0.22).g;
  float c = smoothstep(0.34, 0.72, n*0.55 + m*0.55);
  vec3 col;
  if (uLava > 0.5) {
    float crack = 1.0 - smoothstep(0.0, 0.09, abs(m - n));
    col = mix(vec3(0.045,0.008,0.004), uA, smoothstep(0.3, 0.75, m));
    col += uB * (crack * 2.6 + pow(max(c, 0.0), 4.0) * 1.2) * (0.85 + 0.15*sin(uTime*2.0 + n*20.0));
  } else {
    col = mix(uA, uB, c);
  }
  col = mix(col, uFog, smoothstep(18.0, 52.0, length(vW.xz)) * 0.9);
  col += uFlash * vec3(0.7, 0.6, 1.0) * c;
  gl_FragColor = vec4(col, 1.0);
}`;

export class World {
  constructor(scene, noiseTex) {
    this.scene = scene;
    this.noiseTex = noiseTex;
    this.group = null;
    this.uniforms = { uTime: { value: 0 }, uHero: { value: new THREE.Vector3(99, 0, 99) }, uGust: { value: new THREE.Vector3(0, 0, 0) } };
    this.pulse = 0;
    this.partyT = 0;
    this.night = 0;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    // Low and from the side: shadows stretch out next to things, where the camera can see them.
    this.sun.position.set(-10.5, 10.5, 2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -7.5; sc.right = 7.5; sc.top = 10.5; sc.bottom = -10.5; sc.near = 4; sc.far = 34;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    this.rim = new THREE.DirectionalLight(0xffffff, 0.9);
    this.rim.position.set(6, 5, -9);
    scene.add(this.hemi, this.sun, this.rim);
    this.dim = 0;
    this.flashT = 3;
  }

  // `home` clears the back row of trees so the player's buildings have room.
  load(index, time = 'day', home = false) {
    if (this.index === index && this.time === time && this.home === home && this.group) return;
    this.unload();
    this.index = index;
    this.time = time;
    this.home = home;
    const b = atTime(BIOMES[index], time);
    const night = time === 'night';
    this.night = night ? 1 : time === 'dusk' ? 0.5 : 0;
    this.biome = b;
    const like = b.like ?? index;
    // Home and the menus always use the small field.
    Object.assign(BOUNDS, b.big && !home ? BIG : SMALL);
    const dx = BOUNDS.x - SMALL.x, dz = BOUNDS.z - SMALL.z;
    const sc = this.sun.shadow.camera;
    sc.left = -7.5 - dx; sc.right = 7.5 + dx; sc.top = 10.5 + dz; sc.bottom = -10.5 - dz; sc.far = 34 + dz * 2;
    sc.updateProjectionMatrix();
    const g = new THREE.Group();
    this.group = g;
    this.scene.add(g);
    this.scene.background = new THREE.Color(b.fog);
    this.scene.fog = new THREE.Fog(b.fog, 34 + dz * 7, 66 + dz * 7);
    this.sun.color.set(b.sun[0]); this.sun.intensity = b.sun[1] * SUN;
    this.lift = !home ? 1 : night ? 1.85 : time === 'dusk' ? 1.3 : 1;
    this.hemi.color.set(b.hemi[0]); this.hemi.groundColor.set(b.hemi[1]); this.hemi.intensity = b.hemi[2] * FILL;
    this.rim.color.set(b.curb);
    // A strong back light keeps silhouettes readable after dark.
    this.rim.intensity = 0.9 + this.night * 1.7;
    this.animators = [];
    const r = seeded(100 + index);
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
    const add = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const instanced = (geo, mat, count, place, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      const o = new THREE.Object3D(), c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
        const col = place(o, i, c);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        if (col !== undefined) m.setColorAt(i, c.set(col));
      }
      m.castShadow = shadow;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // A point on the island but outside the arena.
    const outside = (minGap = 0.4) => {
      for (;;) {
        const x = (r() - 0.5) * (GW - 2), z = (r() - 0.5) * (GD - 2.6) + GZ;
        if (Math.abs(x) > BOUNDS.x + minGap || Math.abs(z) > BOUNDS.z + minGap) return [x, z];
      }
    };

    // Island
    const floor = paintFloor(b, 7 + index, home);
    const { top, side } = islandGeometry();
    side.computeVertexNormals();
    add(top, new THREE.MeshStandardMaterial({ map: floor.map, normalMap: floor.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: home ? 0.92 : like === 1 || like === 4 ? 0.5 : like === 3 ? 0.35 : 0.88, metalness: like === 3 ? 0.15 : 0 }), 0, 0, 0, false);
    add(side, std(b.cliff, { flatShading: true, side: THREE.DoubleSide }), 0, 0, 0, false);

    // Scenery from the model packs, recoloured for the island.
    const paint = PAINT[like];
    const solid = std(0xffffff, { vertexColors: true, roughness: 0.82 });
    const windy = swaying(std(0xffffff, { vertexColors: true, roughness: 0.82 }), this.uniforms, { strength: 0.022 });
    // list: [x, z, height, turn?, lift?]
    const scatter = (name, list, mat = solid, shadow = true) => {
      if (!list.length || home) return;
      const tall = modelSize(name)[1];
      instanced(model(name, paint, like), mat, list.length, (o, i) => {
        const [x, z, h, turn = r() * TAU, lift = 0] = list[i];
        o.position.set(x + Math.sign(x) * dx, lift, z + Math.sign(z) * dz);
        o.rotation.y = turn;
        o.scale.setScalar(h / tall);
      }, shadow);
    };

    // Arena wall: what the fox bounces off is a real fence.
    const bx = BOUNDS.x + 0.22, bz = BOUNDS.z + 0.22;
    const wall = like === 0 || like === 4 ? 'fence_wood_straight' : 'fence_stone_straight';
    const [, tall, long] = modelSize(wall);
    const lengthwise = [];
    for (const [span, fixed, along] of [[bz * 2, -bx - 0.12, false], [bz * 2, bx + 0.12, false], [bx * 2, -bz - 0.12, true], [bx * 2, bz + 0.12, true]]) {
      const count = Math.round(span / 1.55);
      for (let i = 0; i < count; i++) {
        const at = -span / 2 + (i + 0.5) * (span / count);
        lengthwise.push({ x: along ? at : fixed, z: along ? fixed : at, turn: along ? Math.PI / 2 : 0, stretch: span / count / long, h: along && fixed > 0 ? 0.46 : 0.66 });
      }
    }
    if (!home) instanced(model(wall, paint, like), solid, lengthwise.length, (o, i) => {
      const w = lengthwise[i];
      o.position.set(w.x, 0, w.z);
      o.rotation.y = w.turn;
      o.scale.set((wall === 'fence_wood_straight' ? 2.6 : 1.7), w.h / tall, w.stretch);
    }, true);
    const post = [];
    for (const x of [-bx - 0.12, bx + 0.12]) for (let i = 0; i <= 6; i++) post.push([x, -bz - 0.12 + (i / 6) * (bz * 2 + 0.24), i === 0 || i === 6]);
    for (const z of [-bz - 0.12, bz + 0.12]) for (let i = 1; i < 4; i++) post.push([-bx - 0.12 + (i / 4) * (bx * 2 + 0.24), z, false]);
    if (!home) instanced(new THREE.CylinderGeometry(0.11, 0.13, 1, 7).translate(0, 0.5, 0), std(like === 0 || like === 4 ? 0x8a5432 : like === 2 ? 0x7a5248 : like === 3 ? 0x7c74a8 : 0x8fa4c4, { flatShading: true }), post.length, (o, i) => {
      const [x, z, corner] = post[i];
      o.position.set(x, 0, z);
      o.scale.set(corner ? 1.5 : 1, corner ? 0.95 : z > bz ? 0.52 : 0.74, corner ? 1.5 : 1);
    }, true);
    // It still lights up when a long combo sets the island partying.
    this.curbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(b.curb).multiplyScalar(1.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const [w, d, x, z] of [[bx * 2, 0.09, 0, -BOUNDS.z - 0.03], [bx * 2, 0.09, 0, BOUNDS.z + 0.03], [0.09, bz * 2, -BOUNDS.x - 0.03, 0], [0.09, bz * 2, BOUNDS.x + 0.03, 0]]) {
      add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.curbMat, x, 0.05, z, false);
    }

    // Vegetation: tapered blades around the paving, a few short ones between stones.
    if (like !== 3) {
      const blade = new THREE.PlaneGeometry(0.085, 0.3, 1, 3).translate(0, 0.15, 0);
      const bp = blade.attributes.position;
      for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) * (1 - (bp.getY(i) / 0.3) * 0.85));
      blade.computeVertexNormals();
      const nn = blade.attributes.normal;
      for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 0.92, 0.39);
      const tones = [[0x2c5e32, 0x437a36, 0x5e9040], [0x9ab4da, 0xc4d8f4, 0x809ccc], [0x96542a, 0x743a1e, 0xb0723a], null, [0x8ab0c8, 0xaed2e4, 0x668ea8]][like];
      instanced(blade, swaying(std(0xffffff, { side: THREE.DoubleSide, roughness: 0.7, emissive: 0x111408 }), this.uniforms, { strength: 0.22, push: true }), home ? 5200 : like === 0 ? 1900 : 800, (o, i) => {
        let x, z;
        if (home && i % 3) {
          // Short tufts all over the lawn, never on the paths.
          do { x = (r() - 0.5) * BOUNDS.x * 2; z = (r() - 0.5) * BOUNDS.z * 2; } while (trail(x, z) < 0.08);
          o.scale.set(0.8, 0.4 + r() * 0.45, 0.8);
        } else if (i % 9 === 0 && !home) { x = (r() - 0.5) * BOUNDS.x * 2; z = (r() - 0.5) * BOUNDS.z * 2; o.scale.setScalar(0.45 + r() * 0.3); }
        else { [x, z] = outside(0.15); o.scale.set(1, 0.7 + r() * 0.9, 1); }
        o.position.set(x, 0, z);
        o.rotation.y = (r() - 0.5) * 2.4;
        return tones[Math.floor(r() * tones.length)];
      });
    }

    // Rocks and pebbles
    for (const [name, count, h] of [['rock_single_A', 26, 0.12], ['rock_single_C', 18, 0.34], ['rock_single_E', 12, 0.4]]) {
      scatter(name, Array.from({ length: count }, () => [...outside(0.7), h * (0.6 + r() * 0.8)]));
    }

    const spots = [];
    const sideSpots = (n, x0, x1) => {
      for (let i = 0; i < n; i++) {
        const left = i % 2 ? 1 : -1;
        spots.push([left * (x0 + r() * (x1 - x0)), -9 + (i / n) * 17 + r() * 1.2]);
      }
      for (let i = 0; i < 7; i++) {
        const x = -6.6 + i * 2.2 + r(), z = -8.4 - r() * 2.6;
        spots.push(home && Math.abs(x) < 3.6 ? [x, z - 5] : [x, z]);
      }
    };
    sideSpots(b.big ? 22 : 16, 5.15, 6.7);

    // The near side fills the bottom of a phone screen: low things only, nothing hides the fight.
    const near = [[-4.3, 7.5], [-2.9, 8.9], [4.2, 7.7], [2.7, 9.2], [-5.4, 8.9], [5.5, 9], [0.4, 10]];
    const small = [
      [['trees_A_small', 0.85], ['trees_B_small', 0.75]],
      [['tree_pine_orange_small', 1.15], ['rock_single_E', 0.6]],
      [['tree_dead_small', 1.1], ['rock_single_C', 0.65]],
      [['rock_single_E', 0.6], ['lantern_standing', 0.8]],
      [['tree_pine_orange_small', 1.1], ['rock_single_E', 0.55]],
    ][like];
    small.forEach(([name, h], k) => scatter(name, near.filter((_, i) => i % 2 === k).map(([x, z]) => [x, z, h * (0.85 + r() * 0.35)])));
    scatter('rock_single_C', near.map(([x, z]) => [x + (r() - 0.5) * 1.6, z - 0.4 + r(), 0.22 + r() * 0.2]));

    // Distance: mountains on the far rim, hills before them.
    const back = home ? -3 : 0;
    scatter('mountain_A_grass_trees', like === 0 ? [[-6.2, -12.4 + back, 4.6], [5.6, -12.8 + back, 3.8]] : []);
    scatter('mountain_B_grass', like === 0 || like === 4 ? [[0.6, -14.5 + back, 5.2]] : [[-1.4, -14 + back, 6]]);
    scatter('mountain_C', like === 0 ? [] : [[-6.4, -12.4 + back, 4.8], [5.2, -12.8 + back, 5.4]]);
    scatter(like === 2 || like === 3 ? 'hills_A' : 'hills_B_trees', [[-3.4, -11.4 + back, 1.7], [3.2, -11.8 + back, 1.5]]);
    scatter(like === 2 || like === 3 ? 'hills_A' : 'hills_C_trees', [[-7.6, -8.6, 1.8], [7.5, -9.4, 2], [7.8, 1.5, 1.5], [-7.9, 4, 1.4]]);

    // Clouds drift under and behind the floating island.
    const cloud = std(0xffffff, { vertexColors: true, roughness: 1, emissive: new THREE.Color(b.fog).multiplyScalar(0.35), transparent: true, opacity: 0.92 });
    for (let i = 0; i < 9; i++) {
      const name = i % 2 ? 'cloud_small' : 'cloud_big';
      const x = i < 5 ? -13 + i * 6.5 + r() * 3 : (i % 2 ? 1 : -1) * (10 + r() * 3);
      const c = add(model(name), cloud, x, i < 5 ? -4.5 - r() * 2.5 : -3.2, i < 5 ? -17 - r() * 5 : -7 + (i - 5) * 4.6, false);
      c.receiveShadow = false;
      c.scale.setScalar((1.1 + r() * 1.3) / 1.2);
      this.animators.push((t) => { c.position.x = x + Math.sin(t * 0.07 + i * 2.1) * 1.6; });
    }

    if (home) {
      const yard = new THREE.Group();
      g.add(yard);
      dressYard({ group: yard, spots, outside, bounds: BOUNDS });
      bake(yard);
    } else if (b.decor) {
      const moved = spots.map(([x, z]) => [x + Math.sign(x) * dx, z + Math.sign(z) * dz]);
      b.decor({ add, group: g, std, r, spots: moved, outside, dz, sway: (fn) => this.animators.push(fn) });
    } else if (like === 0) {
      // Round trees in clumps of different kinds, with glowing mushrooms and flowers.
      const pick = (kind) => spots.filter((_, i) => i % 4 === kind);
      scatter('tree_single_A', pick(0).map(([x, z]) => [x, z, 2.5 + r() * 0.9]), windy);
      scatter('tree_single_B', pick(1).map(([x, z]) => [x, z, 2.3 + r() * 1]), windy);
      scatter('trees_B_medium', pick(2).map(([x, z]) => [x + Math.sign(x) * 0.35, z, 1.45 + r() * 0.4]), windy);
      scatter('trees_A_medium', pick(3).map(([x, z]) => [x + Math.sign(x) * 0.35, z, 1.7 + r() * 0.4]), windy);
      scatter('trees_B_small', [[-6.9, -4, 1], [6.8, -1.4, 1.1], [-6.8, 6.4, 0.9], [6.6, 7.6, 0.8], [-5.2, 8.8, 0.7], [-2.6, -8.2, 1], [2.9, -8.4, 1.1]], windy);
      scatter('trees_A_small', [[5.6, -5.2, 0.9], [-5.5, 1.2, 0.8], [5.5, 4.6, 0.75], [1.8, 9.4, 0.55]], windy);
      const shroomCap = new THREE.SphereGeometry(0.2, 18, 10, 0, TAU, 0, Math.PI * 0.55);
      const glows = [];
      for (let i = 0; i < 9; i++) glows.push(outside(1.1));
      instanced(new THREE.CylinderGeometry(0.05, 0.08, 0.24, 8).translate(0, 0.12, 0), std(0xfff0d8), glows.length, (o, i) => { o.position.set(glows[i][0], 0, glows[i][1]); });
      instanced(shroomCap, new THREE.MeshStandardMaterial({ color: 0xff6a8a, emissive: 0xff3a6a, emissiveIntensity: night ? 2 : 0.7, roughness: 0.3 }), glows.length, (o, i) => { o.position.set(glows[i][0], 0.2, glows[i][1]); o.scale.setScalar(0.55 + r() * 0.45); });
      instanced(new THREE.IcosahedronGeometry(0.07, 1), std(0xffffff, { emissive: 0x1a1a1a }), 70, (o) => {
        const [x, z] = outside(0.5); o.position.set(x, 0.14 + r() * 0.1, z); o.scale.y = 0.45;
        return [0xe8dc78, 0xd890a8, 0xe8e8e0, 0x90b0d8][Math.floor(r() * 4)];
      });
    } else if (like === 1) {
      // Snow-laden pines and glowing ice crystals.
      scatter('tree_pine_orange_medium', spots.map(([x, z]) => [x, z, 2.2 + r() * 1.2]), windy);
      scatter('tree_pine_orange_small', spots.filter((_, i) => i % 2).map(([x, z]) => [x + Math.sign(x) * 0.8, z + 0.7, 1.3 + r() * 0.6]), windy);
      this.crystalMat = new THREE.MeshStandardMaterial({ color: 0xbdeaff, emissive: 0x2a8cff, emissiveIntensity: 1.3, roughness: 0.08, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.9 });
      const c = [];
      for (let i = 0; i < 14; i++) c.push(outside(0.6));
      instanced(new THREE.ConeGeometry(0.2, 1.1, 6).translate(0, 0.55, 0), this.crystalMat, c.length * 4, (o, i) => {
        const p = c[Math.floor(i / 4)];
        o.position.set(p[0] + (r() - 0.5) * 0.6, 0, p[1] + (r() - 0.5) * 0.6);
        o.rotation.set((r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9);
        o.scale.setScalar(0.4 + r() * 0.8);
      });
      instanced(lumpy(0.8, 2, 0.4, 0.7), std(0xeef6ff, { roughness: 0.6 }), 26, (o) => {
        const [x, z] = outside(1); o.position.set(x, -0.08, z); o.scale.set(1 + r(), 0.3 + r() * 0.2, 0.8 + r() * 0.6);
      });
    } else if (like === 2) {
      // Basalt columns, lava seams and charred trees.
      instanced(new THREE.CylinderGeometry(0.42, 0.48, 1, 6).translate(0, 0.5, 0), std(0x5a3228, { flatShading: true, roughness: 0.7 }), spots.length * 4, (o, i) => {
        const p = spots[Math.floor(i / 4)];
        o.position.set(p[0] + [0, 0.66, 0.1, -0.5][i % 4], 0, p[1] + [0, 0.2, 0.62, 0.45][i % 4]);
        o.scale.set(1, 0.4 + r() * (i % 4 ? 1.2 : 2.6), 1);
        o.rotation.y = r();
        return [0xffffff, 0xd8b0a0, 0xb89088][i % 3];
      }, true);
      this.lavaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a0a).multiplyScalar(2) });
      instanced(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), this.lavaMat, 20, (o) => {
        const [x, z] = outside(0.9); o.position.set(x, 0.02, z); o.scale.set(0.5 + r() * 1.3, 1, 0.18 + r() * 0.35); o.rotation.y = r() * 6;
      });
      scatter('tree_dead_large', Array.from({ length: 6 }, () => [...outside(1.1), 2 + r() * 0.8]));
      scatter('tree_dead_small', Array.from({ length: 7 }, () => [...outside(0.8), 1.1 + r() * 0.5]));
      scatter('tree_pine_yellow_medium', spots.filter((_, i) => i % 3 === 0).map(([x, z]) => [x + Math.sign(x) * 1.1, z - 0.6, 2 + r() * 0.8]), windy);
      scatter('tree_pine_orange_medium', spots.filter((_, i) => i % 3 === 1).map(([x, z]) => [x + Math.sign(x) * 1.1, z + 0.5, 1.8 + r() * 0.8]), windy);
    } else if (like === 4) {
      // The quiet shore: festive firs, snow drifts, shells and jars of kept memories.
      scatter('tree_pine_orange_medium', spots.map(([x, z], i) => [x, z, 2.5 * (0.75 + (i % 3) * 0.17) / 0.92]), windy);
      scatter('waterplant_A', Array.from({ length: 16 }, () => [...outside(0.5), 0.3 + r() * 0.2]), solid, false);
      scatter('waterplant_C', Array.from({ length: 12 }, () => [...outside(0.5), 0.45 + r() * 0.25]), solid, false);
      const bauble = new THREE.MeshBasicMaterial({ color: 0xffffff });
      instanced(new THREE.SphereGeometry(0.075, 10, 8), bauble, spots.length * 9, (o, i, c) => {
        const k = i % 9, s = spots[Math.floor(i / 9)], sc = 0.75 + (Math.floor(i / 9) % 3) * 0.17;
        const h = 0.62 + k * 0.19, a = k * 2.4 + i;
        const rr = (0.82 - (h - 0.5) * 0.36) * sc;
        o.position.set(s[0] + Math.cos(a) * rr * 0.8, h * sc, s[1] + Math.abs(Math.sin(a)) * rr * 0.8);
        return c.setHex([0xff4d6d, 0xffd04a, 0x4cd8ff, 0x8affb0, 0xc98cff][k % 5]).multiplyScalar(1.7);
      });
      this.animators.push((t) => bauble.color.setScalar(0.85 + Math.sin(t * 2.6) * 0.3));
      instanced(lumpy(0.8, 2, 0.4, 0.7), std(0x8fabc8, { roughness: 0.7 }), 20, (o) => {
        const [x, z] = outside(1); o.position.set(x, -0.08, z); o.scale.set(1 + r(), 0.25 + r() * 0.2, 0.8 + r() * 0.6);
      });
      instanced(new THREE.SphereGeometry(0.16, 12, 6, 0, TAU, 0, Math.PI / 2), std(0xffffff, { roughness: 0.35 }), 18, (o, i, c) => {
        const [x, z] = outside(0.3); o.position.set(x, 0, z); o.scale.set(1, 0.45, 0.8); o.rotation.y = r() * 6;
        return c.setHex([0xffc0d0, 0xbfe8ff, 0xfff0c8][i % 3]);
      });
      // Memory jars on posts, on both sides of the arena.
      const jarAt = [];
      for (const z of [-3.1, 0.1, 3.2]) for (const side of [-1, 1]) jarAt.push([side * (BOUNDS.x + 0.85), z]);
      instanced(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 8).translate(0, 0.3, 0), std(0x4a3426), jarAt.length, (o, i) => { o.position.set(jarAt[i][0], 0, jarAt[i][1]); }, true);
      const core = new THREE.MeshBasicMaterial({ color: 0xffffff });
      instanced(new THREE.SphereGeometry(0.09, 12, 10), core, jarAt.length, (o, i, c) => {
        o.position.set(jarAt[i][0], 0.8, jarAt[i][1]);
        return c.setHex([0xffc870, 0xff8ab0, 0x8affc8, 0x9ac0ff][i % 4]).multiplyScalar(2.2);
      });
      this.animators.push((t) => core.color.setScalar(0.9 + Math.sin(t * 3.4) * 0.2));
      instanced(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 18).translate(0, 0.79, 0), new THREE.MeshStandardMaterial({ color: 0xd8f6ff, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.3, depthWrite: false }), jarAt.length, (o, i) => { o.position.set(jarAt[i][0], 0, jarAt[i][1]); });
      instanced(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 14).translate(0, 0.99, 0), std(0xb8804a), jarAt.length, (o, i) => { o.position.set(jarAt[i][0], 0, jarAt[i][1]); });
      // Aurora: slow curtains of light beyond the far shore.
      const curtain = new THREE.ShaderMaterial({
        uniforms: { uTime: this.uniforms.uTime, tNoise: { value: this.noiseTex } },
        vertexShader: `uniform float uTime; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x*0.28 + uTime*0.4)*1.2; p.z += sin(p.x*0.5 - uTime*0.3)*0.9; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
        fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv;
          void main(){
            float n = texture2D(tNoise, vec2(vUv.x*2.6 + uTime*0.015, 0.31)).r;
            float rays = 0.45 + 0.55*texture2D(tNoise, vec2(vUv.x*11.0 - uTime*0.03, 0.73)).r;
            float base = 0.12 + n*0.34;
            float a = smoothstep(base - 0.1, base, vUv.y) * pow(1.0 - smoothstep(base, 1.0, vUv.y), 2.0) * rays * smoothstep(0.0,0.12,vUv.x) * smoothstep(1.0,0.88,vUv.x);
            vec3 col = mix(vec3(0.15,1.0,0.62), vec3(0.55,0.32,1.0), smoothstep(base, base+0.45, vUv.y));
            gl_FragColor = vec4(col * 1.3, a * 0.75);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      });
      for (const [y, z, w] of [[0.5, -19, 40], [2.6, -24, 52]]) {
        const a = add(new THREE.PlaneGeometry(w, 9, 60, 1), curtain, 0, y, z, false);
        a.receiveShadow = false;
      }
    } else {
      // Marble pillars, banners and floating crystals.
      scatter('tree_dead_medium', Array.from({ length: 8 }, () => [...outside(1.2), 1.8 + r() * 0.9]));
      scatter('lantern_standing', [[-5.1, -5.4, 0.8], [5.1, -2.2, 0.8], [-5.1, 2.6, 0.8], [5.1, 5.4, 0.8]]);
      const marble = std(0xcfc6ee, { roughness: 0.3, metalness: 0.15 });
      const gold = std(0xffc85a, { roughness: 0.25, metalness: 0.9, emissive: 0x3a2400 });
      const heights = spots.map(() => 0.7 + r() * 2.2);
      instanced(new THREE.CylinderGeometry(0.34, 0.38, 1, 14).translate(0, 0.5, 0), marble, spots.length, (o, i) => { o.position.set(spots[i][0], 0.2, spots[i][1]); o.scale.y = heights[i]; }, true);
      instanced(new THREE.BoxGeometry(0.95, 0.22, 0.95), marble, spots.length, (o, i) => { o.position.set(spots[i][0], 0.1, spots[i][1]); }, true);
      instanced(new THREE.TorusGeometry(0.37, 0.06, 8, 24).rotateX(Math.PI / 2), gold, spots.length, (o, i) => { o.position.set(spots[i][0], 0.2 + heights[i], spots[i][1]); });
      const flag = new THREE.PlaneGeometry(0.66, 1.3, 6, 10).translate(0, 0.65, 0);
      instanced(flag, swaying(std(0x7a3ad0, { side: THREE.DoubleSide, emissive: 0x2a0a60 }), this.uniforms, { strength: 0.16 }), 8, (o, i) => {
        o.position.set((i % 2 ? 1 : -1) * 5.1, 0.4, -6 + Math.floor(i / 2) * 3.6);
      }, true);
      const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9a5aff, emissiveIntensity: 1.8, flatShading: true });
      for (let i = 0; i < 10; i++) {
        const [x, z] = outside(1.1);
        const m = add(new THREE.OctahedronGeometry(0.22), cm, x, 1.5, z);
        m.scale.y = 1.8;
        const base = 1.2 + r() * 1.4;
        this.animators.push((t) => { m.position.y = base + Math.sin(t * 1.4 + i) * 0.25; m.rotation.y = t + i; });
      }
    }

    // Rune circle painted on the arena.
    this.rune = new THREE.MeshBasicMaterial({ map: runeTexture(), color: b.curb, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
    this.rune.visible = !home;
    add(new THREE.PlaneGeometry(6.4 + dx * 2, 6.4 + dx * 2).rotateX(-Math.PI / 2), this.rune, 0, 0.02, 0.4, false).receiveShadow = false;

    // Lanterns along the arena, lit towards evening.
    const posts = [];
    if (!home) for (const z of [-4.6, -1.5, 1.6, 4.7]) for (const side of [-1, 1]) posts.push([side * (BOUNDS.x + 0.62), z]);
    instanced(new THREE.CylinderGeometry(0.05, 0.09, 0.72, 8).translate(0, 0.36, 0), std(0x3a2c34), posts.length, (o, i) => { o.position.set(posts[i][0], 0, posts[i][1]); }, true);
    instanced(new THREE.ConeGeometry(0.2, 0.14, 8), std(0x2c2230, { flatShading: true }), posts.length, (o, i) => { o.position.set(posts[i][0], 0.99, posts[i][1]); });
    if (posts.length) this.group.add(flames(posts.map(([x, z]) => ({ x, y: 0.72, z, w: 0.34, h: 0.62 })), { gain: time === 'day' ? 1.05 : 1.6 }));
    if (time !== 'day') {
      const pool = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff9a40, transparent: true, opacity: night ? 0.75 : 0.34, blending: THREE.AdditiveBlending, depthWrite: false });
      instanced(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), pool, posts.length, (o, i) => { o.position.set(posts[i][0], 0.06, posts[i][1]); }).receiveShadow = false;
      this.animators.push((t) => { pool.opacity = (night ? 0.75 : 0.34) * (0.9 + Math.sin(t * 7) * 0.05 + Math.sin(t * 17) * 0.05); });
    }

    // Abyss far below: drifting clouds or a lava sea.
    this.abyss = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uniforms.uTime, uLava: { value: b.lava }, uFlash: { value: 0 }, uA: { value: new THREE.Color(b.abyss[0]) }, uB: { value: new THREE.Color(b.abyss[1]) }, uFog: { value: new THREE.Color(b.fog) }, tNoise: { value: this.noiseTex } },
      vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
      fragmentShader: ABYSS_FRAG,
    });
    add(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), this.abyss, 0, -11, 0, false).receiveShadow = false;

    // Distant islands give parallax depth.
    for (let i = 0; i < 9; i++) {
      const island = new THREE.Group();
      const rad = 0.9 + r() * 1.7;
      const rockM = new THREE.Mesh(new THREE.ConeGeometry(rad, rad * 2, 7).rotateX(Math.PI), std(b.cliff, { flatShading: true }));
      rockM.position.y = -rad;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.04, rad, 0.3, 7), std(new THREE.Color().setRGB(b.outer[0] / 255, b.outer[1] / 255, b.outer[2] / 255, THREE.SRGBColorSpace), { flatShading: true }));
      island.add(rockM, cap);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(rad * 0.22), new THREE.MeshBasicMaterial({ color: new THREE.Color(b.curb).multiplyScalar(1.6) }));
      tip.position.y = rad * 0.55;
      island.add(tip);
      // Most sit beyond the far rim (seen on phones); a few flank it for wide screens.
      const far = i < 6;
      const a = far ? (i - 2.5) * 3.4 + r() * 2 : (i % 2 ? 1 : -1) * (12 + r() * 6);
      island.position.set(a, -3.5 - r() * 5, far ? -16 - r() * 9 : -12 + r() * 22);
      g.add(island);
      const y = island.position.y;
      this.animators.push((t) => { island.position.y = y + Math.sin(t * 0.5 + i * 2) * 0.5; island.rotation.y = t * 0.03 * (i % 2 ? 1 : -1); tip.rotation.y = t; });
    }

    // God rays slanting across the arena.
    const rayMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uniforms.uTime, uColor: { value: new THREE.Color(b.sun[0]) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main(){ float x = 1.0 - abs(vUv.x*2.0-1.0); float a = x*x*x * smoothstep(0.0,0.35,vUv.y) * (1.0-vUv.y*0.55) * (0.07 + 0.035*sin(uTime*0.7 + vUv.x*9.0));
          gl_FragColor = vec4(uColor, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (let i = 0; i < (index === 2 ? 2 : 3); i++) {
      const ray = add(new THREE.PlaneGeometry(1.1 + i * 0.5, 15), rayMat, -3.6 + i * 2.8, 5.5, -3.5 + i * 2.2, false);
      ray.rotation.z = -0.5;
      ray.receiveShadow = false;
      ray.renderOrder = 11;
    }
  }

  // How dark the sky is pulled for cinematic moments, 0..1.
  setDim(v) { this.dim = v; }
  // A split-second blackout that makes the following flash read harder.
  darken(v) { this.pulse = Math.max(this.pulse, v); }
  // Vegetation is blown away from this point.
  gust(pos, strength = 1) { this.uniforms.uGust.value.set(pos.x, pos.z, strength); }
  // Rainbow arena border for long combos.
  party(sec) { this.partyT = Math.max(this.partyT, sec); }

  update(dt, time, heroPos) {
    if (!this.group) return;
    this.uniforms.uTime.value = time;
    WIND.value = time;
    if (heroPos) this.uniforms.uHero.value.copy(heroPos);
    this.animators.forEach((fn) => fn(time));
    const b = this.biome;
    this.partyT = Math.max(0, this.partyT - dt);
    if (this.partyT > 0) {
      this.curbMat.color.setHSL((time * 0.9) % 1, 1, 0.6).multiplyScalar(1.8);
      this.curbMat.opacity = 0.9;
      this.rune.color.copy(this.curbMat.color);
      this.rune.opacity = 0.42;
    } else {
      this.curbMat.color.set(b.curb).multiplyScalar(1.5);
      this.curbMat.opacity = 0;
      this.rune.color.set(b.curb);
      this.rune.opacity = 0.16 + Math.sin(time * 1.6) * 0.05 + this.night * 0.12;
    }
    const gust = this.uniforms.uGust.value;
    gust.z = Math.max(0, gust.z - dt * 1.4);
    this.pulse = Math.max(0, this.pulse - dt * 3.2);
    let flash = 0;
    if (this.index === 3) {
      this.flashT -= dt;
      if (this.flashT < 0) this.flashT = 2 + Math.random() * 5;
      if (this.flashT < 0.22) flash = Math.random() * (this.flashT / 0.22);
    }
    this.abyss.uniforms.uFlash.value = flash;
    this.curDim = this.curDim ?? 0;
    this.curDim += (this.dim - this.curDim) * Math.min(1, dt * 5);
    const d = 1 - Math.max(this.curDim, this.pulse) * 0.72;
    this.sun.intensity = b.sun[1] * SUN * d * this.lift + flash * 2;
    this.hemi.intensity = b.hemi[2] * FILL * d * this.lift + flash;
  }

  unload() {
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse((m) => {
      if (!m.geometry?.userData.shared) m.geometry?.dispose();
      if (m.material) {
        if (!m.material.map?.userData.shared) m.material.map?.dispose();
        if (!m.material.normalMap?.userData.shared) m.material.normalMap?.dispose();
        m.material.dispose();
      }
      m.dispose?.();
    });
    this.group = null;
  }
}
