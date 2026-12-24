// Effect library. Each effect is layered (core flash, shaped mesh, particles, ground mark, light,
// screen distortion) and pooled, so combat never allocates new GPU resources.
import * as THREE from 'three';
import { TAU, rand, clamp, easeOut, backOut, pick } from '../core/math.js';
import { Particles } from './particles.js';
import { flames } from './flame.js';
import { particleAtlas, decalTexture, noiseTexture, canvasTex, SHAPE } from './textures.js';

export const ELEMENTS = {
  fire: { core: 0xfff0a8, mid: 0xff7a18, dark: 0xd4143c, ui: '#ff7a2f' },
  ice: { core: 0xf2feff, mid: 0x54d2ff, dark: 0x2247d8, ui: '#4fd2ff' },
  bolt: { core: 0xfffbe0, mid: 0xffd420, dark: 0x8a32ff, ui: '#ffd426' },
  wind: { core: 0xf2fff2, mid: 0x3dfaa4, dark: 0x0a8f9a, ui: '#3ff0a2' },
  gloom: { core: 0xf0c8ff, mid: 0x9b3cff, dark: 0x2a0850, ui: '#a455ff' },
  light: { core: 0xffffff, mid: 0xffe08a, dark: 0xff8ab0, ui: '#ffe08a' },
};
const RAINBOW = [0xff4d6d, 0xff9f1c, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff];

const NOISE3 = /* glsl */`
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm(vec3 p){ return vnoise(p)*0.55 + vnoise(p*2.1)*0.3 + vnoise(p*4.3)*0.15; }`;

// Billowing fireball: a camera-facing puff eaten away by noise, hot core → element → dark smoke.
function burstMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uSeed: { value: 0 }, uCore: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uDark: { value: new THREE.Color() } },
    vertexShader: /* glsl */`
      varying vec2 vP;
      void main(){
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * length(modelMatrix[0].xyz) * 1.45;
        mv.z += 0.6;
        vP = position.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: NOISE3 + /* glsl */`
      uniform float uK, uSeed; uniform vec3 uCore, uMid, uDark; varying vec2 vP;
      void main(){
        float r = length(vP);
        if (r > 1.0) discard;
        vec2 q = vP * (2.6 - uK * 0.8) + uSeed;
        float n = fbm(vec3(q, uK * 2.4));
        float m = fbm(vec3(q * 2.3 + n * 1.5, uK * 3.6));
        float body = 1.0 - r * 1.15 + (n - 0.5) * 1.15 + (m - 0.5) * 0.75;
        float erode = body - uK * uK * 0.8 - 0.06;
        if (erode < 0.0) discard;
        float heat = clamp(body * 0.95 - uK * 0.95 + (m - 0.5) * 1.1 + 0.12, 0.0, 1.0);
        vec3 c = mix(uDark, uMid, smoothstep(0.06, 0.48, heat));
        c = mix(c, uCore, smoothstep(0.62, 0.98, heat));
        c *= mix(1.0, 0.32 + 0.68 * smoothstep(0.0, 0.35, heat), smoothstep(0.35, 0.9, uK));   // cools to smoke
        float a = smoothstep(0.0, 0.3, erode) * (1.0 - uK * uK * uK) * (1.0 - smoothstep(0.82, 1.0, r));
        gl_FragColor = vec4(c * 1.25, a * 0.95);
      }`,
    transparent: true, depthWrite: false,
  });
}

function ringMaterial(noiseTex) {
  return new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, tNoise: { value: noiseTex } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uK; uniform vec3 uColor, uCore; uniform sampler2D tNoise; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
        float ang = atan(p.y, p.x) / 6.2831853;
        float n = texture2D(tNoise, vec2(ang*3.0, r*0.6 - uK*0.5)).r;
        float front = 0.3 + 0.66*(1.0 - pow(1.0 - uK, 3.0));
        float d = front - r;
        float edge = smoothstep(0.0, 0.045, d) * (1.0 - smoothstep(0.045, 0.08 + n*0.2, d));
        float wisps = smoothstep(0.24, 0.0, d) * step(0.0, d) * smoothstep(0.56, 0.78, n) * 0.4;
        float a = (edge + wisps) * (1.0 - uK);
        gl_FragColor = vec4(mix(uColor, uCore, edge*edge*(1.0-uK)*0.7)*1.5, a*0.85);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// Scrolling energy sheath: pillars of light and fire tornadoes.
function sheathMaterial(noiseTex) {
  return new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uTwist: { value: 0 }, uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, tNoise: { value: noiseTex } },
    vertexShader: /* glsl */`
      uniform float uTime, uTwist; varying vec2 vUv; varying float vFres;
      void main(){
        vUv = uv; vec3 p = position;
        p.x += sin(p.y*3.0 + uTime*9.0)*0.09*uTwist; p.z += cos(p.y*3.0 + uTime*9.0)*0.09*uTwist;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFres = abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uK, uTime, uTwist; uniform vec3 uColor, uCore; uniform sampler2D tNoise; varying vec2 vUv; varying float vFres;
      void main(){
        float n = texture2D(tNoise, vec2(vUv.x*2.0 + vUv.y*uTwist - uTime*uTwist*1.3, vUv.y*0.8 - uTime*1.7)).r;
        float m = texture2D(tNoise, vec2(vUv.x*4.0, vUv.y*1.7 - uTime*2.9)).g;
        float e = smoothstep(0.5, 0.8, n*0.65 + m*0.5);
        float fade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float life = smoothstep(0.0, 0.12, uK) * (1.0 - smoothstep(0.6, 1.0, uK));
        float a = (e*0.95 + 0.04) * fade * life * (0.3 + 0.7*vFres);
        gl_FragColor = vec4(mix(uColor, uCore, e*e*0.7)*1.25, a*0.7);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// Six-sided crystal with a long body and a pointed tip, brighter towards the top.
export function crystalGeometry() {
  const body = new THREE.CylinderGeometry(0.17, 0.2, 0.66, 6, 1, true).translate(0, 0.33, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(0.17, 0.34, 6, 1, true).translate(0, 0.83, 0).toNonIndexed();
  const pos = [...body.attributes.position.array, ...tip.attributes.position.array];
  const col = [];
  for (let i = 0; i < pos.length; i += 3) {
    const k = clamp(pos[i + 1], 0, 1);
    col.push(0.22 + k * 0.78, 0.5 + k * 0.5, 0.82 + k * 0.18);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Glassy ice with a frosty fresnel edge.
export function iceMaterial(opacity) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.07, metalness: 0.15, transparent: true, opacity, emissive: 0x0a3a8a, emissiveIntensity: 0.7, clearcoat: 1, flatShading: true });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
      totalEmissiveRadiance += vec3(0.45, 0.82, 1.0) * rimF * rimF * 1.5;`);
  };
  mat.customProgramCacheKey = () => 'ice-rim';
  return mat;
}

// Camera-facing ribbon used for hero trails, sparks of the ultimate and lightning.
export class Ribbon {
  constructor(scene, points = 40) {
    this.n = points;
    this.pts = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(points * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.info = new THREE.BufferAttribute(new Float32Array(points * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('info', this.info);
    const idx = [];
    for (let i = 0; i < points - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uRainbow: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: `attribute vec2 info; varying vec2 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor, uCore; uniform float uRainbow, uTime, uAlpha; varying vec2 vI;
        vec3 hue(float h){ return clamp(abs(mod(h*6.0 + vec3(0.0,4.0,2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main(){
          float side = abs(vI.y);                       // 0 centre → 1 edge
          float age = vI.x;                             // 0 head → 1 tail
          float body = 1.0 - smoothstep(0.15, 1.0, side);
          vec3 c = uColor;
          if (uRainbow > 0.5) c = pow(hue(fract(vI.y*0.42 + 0.5 - uTime*0.8 + age*0.6)), vec3(2.2)) * 0.95 + 0.04;
          float streak = 0.82 + 0.18*sin(vI.y*17.0 + age*30.0 - uTime*26.0);
          c = mix(c, uCore, (1.0 - smoothstep(0.0, 0.3, side)) * (1.0 - age) * (uRainbow > 0.5 ? 0.45 : 0.9));
          float a = body * (1.0 - age) * (1.0 - age*age) * streak * uAlpha;
          gl_FragColor = vec4(c*1.7, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this._t = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._v = new THREE.Vector3();
  }

  setColors(el, rainbow = false) {
    this.material.uniforms.uColor.value.set(el.mid);
    this.material.uniforms.uCore.value.set(el.core);
    this.material.uniforms.uRainbow.value = rainbow ? 1 : 0;
  }

  // Rebuild from a polyline; widths taper towards the tail.
  build(points, width, camera, ages) {
    const n = Math.min(points.length, this.n);
    this.mesh.visible = n > 1;
    if (n < 2) return;
    for (let i = 0; i < this.n; i++) {
      const k = Math.min(i, n - 1);
      const p = points[k];
      const a = points[Math.max(0, k - 1)], b = points[Math.min(n - 1, k + 1)];
      this._t.subVectors(b, a);
      this._v.subVectors(camera.position, p);
      this._s.crossVectors(this._t, this._v).normalize();
      const age = ages ? ages[k] : k / (n - 1);
      const w = (i >= n ? 0 : width * (1 - age * 0.75)) * 0.5;
      this.pos.setXYZ(i * 2, p.x + this._s.x * w, p.y + this._s.y * w, p.z + this._s.z * w);
      this.pos.setXYZ(i * 2 + 1, p.x - this._s.x * w, p.y - this._s.y * w, p.z - this._s.z * w);
      this.info.setXY(i * 2, age, -1);
      this.info.setXY(i * 2 + 1, age, 1);
    }
    this.pos.needsUpdate = true;
    this.info.needsUpdate = true;
  }
}

export class Trail {
  constructor(scene, width = 0.8, life = 0.45) {
    this.ribbon = new Ribbon(scene, 48);
    this.width = width;
    this.life = life;
    this.points = [];
  }
  push(p) {
    const head = this.points[0];
    if (head && head.p.distanceToSquared(p) < 0.012) return;
    this.points.unshift({ p: p.clone(), t: 0 });
    if (this.points.length > 48) this.points.pop();
  }
  update(dt, camera) {
    for (const q of this.points) q.t += dt;
    while (this.points.length && this.points[this.points.length - 1].t > this.life) this.points.pop();
    this.ribbon.material.uniforms.uTime.value += dt;
    this.ribbon.build(this.points.map((q) => q.p), this.width, camera, this.points.map((q) => q.t / this.life));
  }
  clear() { this.points.length = 0; this.ribbon.mesh.visible = false; }
}

class Pool {
  constructor(make) { this.make = make; this.items = []; }
  get() {
    let it = this.items.find((i) => !i.active);
    if (!it) { it = this.make(); this.items.push(it); }
    it.active = true;
    it.t = 0;
    return it;
  }
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class VFX {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.time = 0;
    this.noise = noiseTexture();
    const atlas = particleAtlas();
    this.add = new Particles(scene, atlas, 2400, true);
    this.alpha = new Particles(scene, atlas, 900, false);
    this.anim = [];
    this.blazes = new Set();
    this.lights = Array.from({ length: 3 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 9, 1.6);
      l.position.set(0, -10, 0);
      scene.add(l);
      return { light: l, peak: 0, t: 1, dur: 1 };
    });
    this.lightBoost = 1;
    this.onDim = null;
    this.stoneColor = 0x8a8a86;
    this.chipMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), 90);
    this.chipMesh.frustumCulled = false;
    this.chipMesh.castShadow = true;
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0), tone = new THREE.Color();
    this.chips = Array.from({ length: 90 }, (_, i) => {
      this.chipMesh.setMatrixAt(i, hidden);
      this.chipMesh.setColorAt(i, tone.setScalar(rand(0.55, 1)));
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 0, t: 1, life: 1 };
    });
    this.chipHead = 0;
    this.stone = new THREE.Color(0x8a8890);
    scene.add(this.chipMesh);

    this.haloTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)');
      gr.addColorStop(0.72, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const tube = new THREE.CylinderGeometry(1, 0.42, 1, 28, 12, true).translate(0, 0.5, 0);
    const mesh = (geo, mat, order) => {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = order;
      m.frustumCulled = false;
      scene.add(m);
      return { mesh: m, active: false, t: 0 };
    };
    this.bursts = new Pool(() => mesh(quad, burstMaterial(), 14));
    this.rings = new Pool(() => mesh(plane, ringMaterial(this.noise), 12));
    this.sheaths = new Pool(() => mesh(tube, sheathMaterial(this.noise), 13));
    const decals = Object.fromEntries(['scorch', 'frost', 'crack', 'ember', 'arcs', 'swirl'].map((k) => [k, decalTexture(k)]));
    this.decalTex = decals;
    this.decals = new Pool(() => mesh(plane, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 2));
    this.bolts = new Pool(() => ({ glow: new Ribbon(scene, 26), core: new Ribbon(scene, 26), active: false, t: 0, pts: Array.from({ length: 24 }, () => v3(0, 0, 0)), a: v3(0, 0, 0), b: v3(0, 0, 0) }));

    const shardGeo = crystalGeometry();
    const iceMat = iceMaterial(0.92);
    this.spikes = new Pool(() => {
      const group = new THREE.Group();
      for (let i = 0; i < 11; i++) group.add(new THREE.Mesh(shardGeo, iceMat));
      group.visible = false;
      scene.add(group);
      return { mesh: group, active: false, t: 0 };
    });
  }

  // Run a callback for `dur` seconds of effect time.
  tween(dur, fn, done, delay = 0) { this.anim.push({ t: -delay, dur, fn, done }); }

  light(pos, color, peak, dur = 0.5) {
    const l = this.lights.reduce((a, b) => (a.light.intensity < b.light.intensity ? a : b));
    l.light.color.set(color);
    l.light.position.set(pos.x, Math.max(1.2, pos.y + 0.8), pos.z);
    l.peak = peak * this.lightBoost; l.t = 0; l.dur = dur;
    l.light.intensity = l.peak;
  }

  // Standing flames that flare up, burn for a while and die down.
  blaze(pos, { n = 7, radius = 0.8, w = 0.5, h = 0.95, dur = 1.8, delay = 0, el = ELEMENTS.fire, ring = false } = {}) {
    if (this.blazes.size >= 7) return;
    const list = Array.from({ length: n }, (_, i) => {
      const a = ring ? (i / n) * TAU + rand(-0.2, 0.2) : rand(0, TAU), r = ring ? radius : Math.sqrt(Math.random()) * radius, k = rand(0.65, 1.25);
      return { x: Math.cos(a) * r, y: rand(0, 0.08), z: Math.sin(a) * r, w: w * k, h: h * k };
    });
    const m = flames(list, { core: el === ELEMENTS.fire ? 0xffd46a : el.core, mid: el.mid, dark: el.dark, gain: 1.15 });
    m.position.set(pos.x, 0.08, pos.z);
    m.visible = false;
    this.scene.add(m);
    this.blazes.add(m);
    const u = m.material.uniforms;
    this.tween(dur, (k) => {
      m.visible = true;
      u.uGrow.value = backOut(Math.min(1, k * 5)) * (1 - 0.6 * k * k);
      u.uFade.value = 1 - clamp((k - 0.65) / 0.35, 0, 1);
    }, () => this.douse(m), delay);
  }

  douse(m) {
    if (!this.blazes.delete(m)) return;
    this.scene.remove(m);
    m.geometry.dispose();
    m.material.dispose();
  }

  burst(pos, el, size = 1.4, dur = 0.55, delay = 0) {
    for (let layer = 0; layer < 2; layer++) {
      const it = this.bursts.get();
      const m = it.mesh, u = m.material.uniforms;
      u.uCore.value.set(el.core); u.uMid.value.set(el.mid); u.uDark.value.set(el.dark);
      u.uSeed.value = rand(0, 50);
      m.position.copy(pos);
      const s = size * (layer ? 0.62 : 1);
      this.tween(dur * (layer ? 0.7 : 1), (k) => {
        m.visible = true;
        u.uK.value = k;
        m.scale.setScalar(s * (0.25 + 0.85 * easeOut(k)));
      }, () => { m.visible = false; it.active = false; }, delay);
    }
  }

  ring(pos, el, radius = 2.5, dur = 0.6, delay = 0, height = 0.08) {
    const it = this.rings.get();
    const m = it.mesh, u = m.material.uniforms;
    u.uColor.value.set(el.mid); u.uCore.value.set(el.core);
    m.position.set(pos.x, height, pos.z);
    m.scale.setScalar(radius);
    m.rotation.y = rand(0, TAU);
    this.tween(dur, (k) => { m.visible = true; u.uK.value = k; }, () => { m.visible = false; it.active = false; }, delay);
  }

  pillar(pos, el, radius = 0.8, height = 6, dur = 0.8, twist = 0.15, delay = 0) {
    const it = this.sheaths.get();
    const m = it.mesh, u = m.material.uniforms;
    u.uColor.value.set(el.mid); u.uCore.value.set(el.core);
    u.uTwist.value = twist;
    m.position.set(pos.x, 0, pos.z);
    this.tween(dur, (k) => {
      m.visible = true;
      u.uK.value = k;
      u.uTime.value = this.time;
      const w = radius * (0.35 + 0.65 * backOut(clamp(k * 3, 0, 1))) * (1 - k * 0.35);
      m.scale.set(w, height * (0.4 + 0.6 * easeOut(clamp(k * 2.5, 0, 1))), w);
      m.rotation.y = this.time * twist * 7;
    }, () => { m.visible = false; it.active = false; }, delay);
  }

  decal(pos, kind, color, size = 1.6, dur = 4, delay = 0, { grow = 0, spin = 0, flicker = 0, glow = 1 } = {}) {
    const it = this.decals.get();
    const m = it.mesh;
    m.material.map = this.decalTex[kind];
    m.material.color.set(color).multiplyScalar(glow);
    m.material.blending = kind === 'scorch' ? THREE.NormalBlending : THREE.AdditiveBlending;
    m.material.needsUpdate = true;
    m.position.set(pos.x, 0.035 + Math.random() * 0.01, pos.z);
    m.scale.setScalar(size);
    const turn = rand(0, TAU), seed = rand(0, 9);
    const base = kind === 'scorch' ? 0.7 : 0.9;
    this.tween(dur, (k) => {
      m.visible = true;
      const age = k * dur;
      // Spreads out quickly, then stays.
      if (grow) m.scale.setScalar(size * (0.2 + 0.8 * easeOut(clamp(age / grow, 0, 1))));
      m.rotation.y = turn + spin * age * (1 - k * 0.5);
      const shimmer = flicker ? 1 - flicker * (0.5 + 0.5 * Math.sin(this.time * 31 + seed) * Math.sin(this.time * 17)) : 1;
      m.material.opacity = base * (1 - k * k * k) * shimmer;
    }, () => { m.visible = false; it.active = false; }, delay);
  }

  // Stone chips torn out of the floor; they tumble, bounce once and sink.
  debris(pos, count = 8, power = 1, color = null) {
    for (let i = 0; i < count; i++) {
      const c = this.chips[this.chipHead];
      const tone = this._tone || (this._tone = new THREE.Color());
      tone.set(color ?? this.stone).multiplyScalar(rand(0.7, 1.15));
      this.chipMesh.setColorAt(this.chipHead, tone);
      this.chipMesh.instanceColor.needsUpdate = true;
      this.chipHead = (this.chipHead + 1) % this.chips.length;
      const a = rand(0, TAU), v = rand(1.2, 4.5) * power;
      c.p.set(pos.x + Math.cos(a) * 0.3, 0.15, pos.z + Math.sin(a) * 0.3);
      c.v.set(Math.cos(a) * v, rand(3, 7) * Math.sqrt(power), Math.sin(a) * v);
      c.r.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
      c.w.set(rand(-12, 12), rand(-12, 12), rand(-12, 12));
      c.s = rand(0.05, 0.13) * Math.min(1.4, power);
      c.t = 0; c.life = rand(0.9, 1.5);
    }
  }

  updateChips(dt) {
    const o = this._chip || (this._chip = new THREE.Object3D());
    let live = false;
    this.chips.forEach((c, i) => {
      if (c.t >= c.life) return;
      live = true;
      c.t += dt;
      c.v.y -= 18 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < c.s * 0.6 && c.v.y < 0) { c.p.y = c.s * 0.6; c.v.y *= -0.35; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.5); }
      c.r.addScaledVector(c.w, dt);
      o.position.copy(c.p);
      o.rotation.set(c.r.x, c.r.y, c.r.z);
      o.scale.setScalar(c.t >= c.life ? 0 : c.s * Math.min(1, (c.life - c.t) * 4));
      o.updateMatrix();
      this.chipMesh.setMatrixAt(i, o.matrix);
    });
    if (live) this.chipMesh.instanceMatrix.needsUpdate = true;
  }

  lightning(a, b, el = ELEMENTS.bolt, width = 0.45, dur = 0.32, delay = 0) {
    const it = this.bolts.get();
    it.a.copy(a); it.b.copy(b);
    it.glow.setColors(el); it.core.setColors({ mid: el.core, core: 0xffffff });
    let next = 0;
    const len = a.distanceTo(b);
    this.tween(dur, (k) => {
      if (k >= next) {
        next = k + 0.13;
        for (let i = 0; i < it.pts.length; i++) {
          const f = i / (it.pts.length - 1);
          const jitter = Math.sin(f * Math.PI) * Math.min(0.55, len * 0.12);
          it.pts[i].lerpVectors(it.a, it.b, f);
          if (i && i < it.pts.length - 1) {
            it.pts[i].x += rand(-jitter, jitter); it.pts[i].y += rand(-jitter, jitter) * 0.6; it.pts[i].z += rand(-jitter, jitter);
          }
        }
      }
      const flicker = (1 - k) * (0.6 + Math.random() * 0.4);
      const ages = it.pts.map(() => 0);
      for (const [rib, w] of [[it.glow, width], [it.core, width * 0.3]]) {
        rib.material.uniforms.uAlpha.value = flicker * 1.4;
        rib.build(it.pts, w, this.camera, ages);
      }
    }, () => { it.glow.mesh.visible = it.core.mesh.visible = false; it.active = false; }, delay);
  }

  iceSpikes(pos, scale = 1, delay = 0) {
    const it = this.spikes.get();
    const g = it.mesh;
    g.position.set(pos.x, 0, pos.z);
    g.children.forEach((c, i) => {
      const a = (i / g.children.length) * TAU + rand(-0.3, 0.3);
      const r = i < 2 ? rand(0, 0.2) : rand(0.45, 0.95) * scale;
      c.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      c.rotation.set(Math.sin(a) * rand(0.2, 0.6), rand(0, TAU), -Math.cos(a) * rand(0.2, 0.6));
      c.userData = { h: rand(0.7, 1.5) * scale * (i < 2 ? 1.35 : 1), w: rand(0.8, 1.4) * scale, d: rand(0, 0.12) };
    });
    let shattered = false;
    this.tween(1.25, (k) => {
      g.visible = true;
      for (const c of g.children) {
        const { h, w, d } = c.userData;
        const grow = backOut(clamp((k * 1.25 - d) / 0.2, 0, 1));
        const gone = clamp((k - 0.78) / 0.22, 0, 1);
        c.scale.set(w * grow * (1 - gone), h * grow * (1 - gone * 0.4), w * grow * (1 - gone));
      }
      if (!shattered && k > 0.76) {
        shattered = true;
        for (let i = 0; i < 26; i++) {
          this.add.emit({ x: pos.x + rand(-0.7, 0.7), y: rand(0.1, 1.2), z: pos.z + rand(-0.7, 0.7), vx: rand(-3, 3), vy: rand(1, 5), vz: rand(-3, 3), life: rand(0.5, 0.9), s0: rand(0.12, 0.34), s1: 0.02, spin: rand(-9, 9), color: 0x9fe6ff, boost: 1.8, gravity: 11, shape: SHAPE.shard });
        }
      }
    }, () => { g.visible = false; it.active = false; }, delay);
  }

  sparks(pos, color, count = 16, speed = 7, size = 0.16, up = 0.6) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), e = rand(-0.1, 1) * up, v = speed * rand(0.35, 1);
      this.add.emit({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v * Math.cos(e), vy: Math.sin(e) * v + 1, vz: Math.sin(a) * v * Math.cos(e), life: rand(0.25, 0.65), s0: size * rand(0.7, 1.5), s1: size * 0.2, color, boost: 3.2, gravity: 9, drag: 2.2, shape: SHAPE.streak, stretch: 0.45 });
    }
  }

  dust(pos, count = 10, color = 0xfff2d8, spread = 1) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), v = rand(0.8, 3) * spread;
      this.alpha.emit({ x: pos.x, y: 0.15, z: pos.z, vx: Math.cos(a) * v, vy: rand(0.1, 0.9), vz: Math.sin(a) * v, life: rand(0.4, 0.8), s0: 0.2, s1: rand(0.7, 1.2) * spread, rot: rand(0, TAU), spin: rand(-1, 1), color, alpha: 0.42, drag: 3.5, shape: SHAPE.smoke });
    }
  }

  glints(pos, color, count = 8, radius = 0.8, size = 0.4) {
    for (let i = 0; i < count; i++) {
      this.add.emit({ x: pos.x + rand(-radius, radius), y: pos.y + rand(-0.3, radius), z: pos.z + rand(-radius, radius), vy: rand(0.2, 1.1), life: rand(0.35, 0.8), s0: size * rand(0.5, 1.2), s1: 0.02, color, boost: 2.6, shape: SHAPE.glint, spin: rand(-2, 2), delay: rand(0, 0.18) });
    }
  }

  confetti(pos, count = 34, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), v = rand(1, 5) * power;
      this.alpha.emit({ x: pos.x, y: pos.y + 0.4, z: pos.z, vx: Math.cos(a) * v, vy: rand(4, 9) * power, vz: Math.sin(a) * v, life: rand(0.9, 1.7), s0: rand(0.14, 0.24), rot: rand(0, TAU), spin: rand(-12, 12), color: pick(RAINBOW), boost: 1.1, gravity: 11, drag: 1.4, shape: pick([SHAPE.confetti, SHAPE.confetti, SHAPE.star, SHAPE.heart]) });
    }
  }

  // Confetti drifting down around a winner.
  shower(pos, count = 60) {
    for (let i = 0; i < count; i++) {
      this.alpha.emit({ x: pos.x + rand(-2.6, 2.6), y: pos.y + rand(2.4, 5), z: pos.z + rand(-1.6, 1.4), vx: rand(-0.5, 0.5), vy: rand(-1.2, -0.4), vz: rand(-0.4, 0.4), life: rand(1.8, 2.8), s0: rand(0.1, 0.18), rot: rand(0, TAU), spin: rand(-9, 9), color: pick(RAINBOW), boost: 1.2, gravity: 1, drag: 0.7, shape: pick([SHAPE.confetti, SHAPE.confetti, SHAPE.star, SHAPE.heart]), delay: rand(0, 1.3) });
    }
  }

  flash(pos, el, size = 2.4, delay = 0) {
    this.add.emit({ x: pos.x, y: pos.y, z: pos.z, life: 0.22, s0: size * 0.7, s1: size * 1.5, color: el.mid, boost: 1.2, alpha: 0.7, shape: SHAPE.glow, delay });
    this.add.emit({ x: pos.x, y: pos.y, z: pos.z, life: 0.16, s0: size * 1.5, s1: size * 0.4, color: el.core, boost: 1.9, rot: rand(0, TAU), shape: SHAPE.glint, delay });
  }

  // Element-specific impact. `big` is used for reactions and the ultimate.
  impact(pos, element, big = false) {
    const el = ELEMENTS[element] || ELEMENTS.light;
    const s = big ? 1.9 : 1;
    this.flash(pos, el, (element === 'ice' ? 1.5 : 2) * s);
    this.ring(pos, el, 1.8 * s, 0.45 + 0.2 * s);
    this.light(pos, el.mid, 26 * s, 0.4 * s);
    this.sparks(pos, el.mid, Math.round(14 * s), 8 * s);
    if (element !== 'gloom') this.debris(pos, Math.round(5 * s), 0.8 * s);
    if (big) this.onDim?.(0.5);
    if (element === 'fire') {
      this.burst(pos, el, 1.05 * s, 0.6);
      this.decal(pos, 'scorch', 0x140804, 1.5 * s, 5);
      this.decal(pos, 'ember', 0xff5a10, 1.4 * s, 2.6, 0.05, { grow: 0.18, flicker: 0.4, glow: 1.7 });
      // Flames keep licking the scorched patch.
      this.blaze(pos, { n: Math.round(7 * s), radius: 0.85 * s, w: 0.45 * s, h: 0.85 * s, dur: big ? 2.4 : 1.6, delay: 0.12 });
      for (let i = 0; i < 14 * s; i++) {
        this.add.emit({ x: pos.x + rand(-0.5, 0.5), y: rand(0.2, 0.9), z: pos.z + rand(-0.5, 0.5), vx: rand(-1, 1), vy: rand(1.5, 4), vz: rand(-1, 1), life: rand(0.35, 0.8), s0: rand(0.4, 0.8) * s, s1: 0.05, color: pick([el.mid, el.mid, el.dark, 0xffc23a]), boost: 1.9, drag: 1.5, rot: rand(-0.3, 0.3), shape: SHAPE.flame, delay: rand(0, 0.15) });
        if (i % 2 === 0) this.alpha.emit({ x: pos.x + rand(-0.4, 0.4), y: 0.6, z: pos.z + rand(-0.4, 0.4), vy: rand(1, 2.2), vx: rand(-0.5, 0.5), life: rand(0.9, 1.5), s0: 0.4, s1: 1.5 * s, color: 0x2a1c1c, alpha: 0.35, drag: 0.8, shape: SHAPE.smoke, spin: rand(-1, 1), delay: 0.18 });
      }
    } else if (element === 'ice') {
      this.iceSpikes(pos, 0.95 * s);
      this.decal(pos, 'frost', 0x9fdcff, 2.2 * s, 5, 0, { grow: 0.35 });
      for (let i = 0; i < 12 * s; i++) {
        const a = rand(0, TAU);
        this.alpha.emit({ x: pos.x + Math.cos(a) * 0.3, y: 0.18, z: pos.z + Math.sin(a) * 0.3, vx: Math.cos(a) * rand(1.5, 3.5) * s, vz: Math.sin(a) * rand(1.5, 3.5) * s, vy: rand(0, 0.3), life: rand(0.7, 1.3), s0: 0.3, s1: rand(0.9, 1.5) * s, color: 0xd4eeff, alpha: 0.26, drag: 3, shape: SHAPE.smoke, spin: rand(-1, 1) });
      }
      for (let i = 0; i < 10 * s; i++) this.add.emit({ x: pos.x, y: pos.y, z: pos.z, vx: rand(-5, 5), vy: rand(2, 6), vz: rand(-5, 5), life: rand(0.5, 0.9), s0: rand(0.18, 0.36), s1: 0.04, spin: rand(-10, 10), color: 0xbfeaff, boost: 1.7, gravity: 13, shape: SHAPE.shard });
      for (let i = 0; i < 20 * s; i++) {
        this.add.emit({ x: pos.x, y: pos.y, z: pos.z, vx: rand(-4, 4), vy: rand(0, 4), vz: rand(-4, 4), life: rand(0.6, 1.2), s0: rand(0.14, 0.3), s1: 0.05, spin: rand(-4, 4), color: el.core, boost: 1.5, gravity: 2, drag: 3, shape: SHAPE.snow });
      }
    } else if (element === 'bolt') {
      this.lightning(v3(pos.x + rand(-1.5, 1.5), 9, pos.z - 2.5), pos, el, 0.7 * s, 0.34);
      for (let i = 0; i < 4 * s; i++) {
        const a = rand(0, TAU);
        this.lightning(pos, v3(pos.x + Math.cos(a) * 1.6 * s, 0.1, pos.z + Math.sin(a) * 1.6 * s), el, 0.2, 0.22, rand(0, 0.08));
      }
      this.onDim?.(big ? 0.65 : 0.4);
      this.decal(pos, 'crack', 0x2a1440, 1.5 * s, 4);
      this.decal(pos, 'arcs', 0xffe05a, 2.1 * s, 0.7, 0, { grow: 0.1, flicker: 0.8, glow: 1.9 });
      this.decal(pos, 'arcs', 0x9a5aff, 2.7 * s, 1.1, 0.06, { grow: 0.16, flicker: 0.9, glow: 1.5 });
      this.burst(pos, el, 0.7 * s, 0.32);
    } else if (element === 'wind') {
      this.pillar(pos, el, 0.7 * s, 2.4 * s, 0.65, 1);
      this.decal(pos, 'swirl', 0x8affc8, 2.3 * s, 1.3, 0, { grow: 0.3, spin: -7, glow: 1.2 });
      this.onGust?.(pos, big ? 1.1 : 0.7);
      for (let i = 0; i < 18 * s; i++) {
        const a = rand(0, TAU), r = rand(0.3, 1);
        this.alpha.emit({ x: pos.x + Math.cos(a) * r, y: rand(0.2, 1), z: pos.z + Math.sin(a) * r, vx: -Math.sin(a) * 6, vy: rand(1, 4), vz: Math.cos(a) * 6, life: rand(0.5, 1), s0: rand(0.16, 0.3), s1: 0.08, spin: rand(-10, 10), color: pick([0x66e05a, 0xb8f25a, 0x2fc58a, 0xffc2dd]), gravity: 4, drag: 2.4, shape: SHAPE.leaf });
      }
    } else if (element === 'gloom') {
      this.burst(pos, el, 0.9 * s, 0.5);
      for (let i = 0; i < 12; i++) this.alpha.emit({ x: pos.x, y: pos.y, z: pos.z, vx: rand(-2, 2), vy: rand(0, 2), vz: rand(-2, 2), life: rand(0.5, 1), s0: 0.3, s1: 1, color: 0x2a0a48, alpha: 0.7, drag: 2, shape: SHAPE.smoke });
    } else {
      this.glints(pos, el.core, 10);
    }
  }

  // Enemy defeated: pop into motes of freed light.
  // A festive burst: a ball of glittering trails that droop as they fade.
  firework(pos, color, second = 0xffffff) {
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), v = i % 3 ? 5.2 : 3;
      this.add.emit({ x: pos.x, y: pos.y, z: pos.z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v + 0.6, vz: Math.sin(b) * Math.sin(a) * v * 0.6, life: 0.9 + Math.random() * 0.8, s0: 0.2, s1: 0.02, color: i % 3 ? color : second, boost: 3.2, gravity: 2.6, drag: 2.2, shape: i % 5 ? SHAPE.glint : SHAPE.star });
    }
    this.add.emit({ x: pos.x, y: pos.y, z: pos.z, life: 0.3, s0: 3.2, s1: 0.4, color, boost: 2, shape: SHAPE.glow });
  }

  release(pos, size = 1) {
    this.flash(pos, ELEMENTS.light, 3 * size);
    this.pillar(pos, ELEMENTS.light, 0.5 * size, 4.5, 0.9, 0.05);
    this.ring(pos, ELEMENTS.light, 1.8 * size, 0.55);
    this.confetti(pos, Math.round(18 * size), 0.85);
    for (let i = 0; i < 14 * size; i++) {
      this.add.emit({ x: pos.x + rand(-0.4, 0.4), y: rand(0.3, 1), z: pos.z + rand(-0.4, 0.4), vx: rand(-1.5, 1.5), vy: rand(1.5, 4.5), vz: rand(-1.5, 1.5), life: rand(0.7, 1.4), s0: rand(0.14, 0.3), s1: 0.02, color: pick(RAINBOW), boost: 2.6, drag: 1.2, shape: pick([SHAPE.glint, SHAPE.glow, SHAPE.star]), delay: rand(0, 0.2) });
    }
  }

  meteor(target, onHit, delay = 0) {
    const start = v3(target.x + 3.5, 11, target.z - 5);
    const p = v3(0, 0, 0);
    let last = 0;
    this.tween(0.55, (k) => {
      p.lerpVectors(start, target, k * k);
      if (this.time - last > 0.012) {
        last = this.time;
        this.add.emit({ x: p.x, y: p.y, z: p.z, life: 0.16, s0: 1.3, s1: 0.5, color: 0xfff0b0, boost: 3, shape: SHAPE.glow });
        for (let i = 0; i < 3; i++) this.add.emit({ x: p.x + rand(-0.15, 0.15), y: p.y + rand(-0.15, 0.15), z: p.z + rand(-0.15, 0.15), vx: rand(-0.6, 0.6), vy: rand(-0.3, 1.2), vz: rand(-0.6, 0.6), life: rand(0.25, 0.55), s0: rand(0.5, 0.95), s1: 0.05, color: pick(RAINBOW), boost: 2, shape: pick([SHAPE.flame, SHAPE.glow, SHAPE.star]) });
      }
    }, () => {
      this.impact(target, 'fire', false);
      this.burst(target, ELEMENTS.light, 1.5, 0.6);
      onHit?.();
    }, delay);
  }

  ambient(kind, dt, bounds) {
    this._amb = (this._amb || 0) + dt;
    const rate = { pollen: 0.11, snow: 0.028, ember: 0.05, rain: 0.014, firefly: 0.07, bubble: 0.06 }[kind] || 0.1;
    while (this._amb > rate) {
      this._amb -= rate;
      const x = rand(-bounds.x, bounds.x), z = rand(-bounds.z, bounds.z);
      if (kind === 'snow') this.add.emit({ x, y: rand(4, 7), z, vx: rand(-0.3, 0.5), vy: rand(-1.4, -0.7), life: 4.5, s0: rand(0.06, 0.15), color: 0xdff4ff, alpha: 0.8, spin: rand(-1, 1), shape: SHAPE.snow });
      else if (kind === 'ember') this.add.emit({ x, y: rand(0, 0.6), z, vx: rand(-0.3, 0.3), vy: rand(0.6, 1.8), vz: rand(-0.3, 0.3), life: rand(1.6, 3), s0: rand(0.07, 0.15), s1: 0.02, color: pick([0xff6a1a, 0xffb02e, 0xff3b1a]), boost: 3, shape: SHAPE.glow });
      else if (kind === 'firefly') this.add.emit({ x, y: rand(0.3, 2.2), z, vx: rand(-0.5, 0.5), vy: rand(-0.2, 0.4), vz: rand(-0.5, 0.5), life: rand(2, 4), s0: rand(0.1, 0.2), s1: 0.03, color: pick([0xd8ff5a, 0xfff07a, 0x9affb0]), boost: 3.4, shape: SHAPE.glow })
      else if (kind === 'bubble') this.add.emit({ x, y: rand(0, 0.5), z, vx: rand(-0.2, 0.2), vy: rand(0.6, 1.5), life: rand(2.5, 4), s0: rand(0.08, 0.22), color: pick([0xcff6ff, 0x9ae8ff, 0xffd8f4]), boost: 1.5, shape: SHAPE.bubble })
      else if (kind === 'rain') this.add.emit({ x, y: 8, z, vx: 2, vy: -16, life: 0.52, s0: 0.11, color: 0x9bb8ff, alpha: 0.45, shape: SHAPE.streak, stretch: 0.55 });
      else this.add.emit({ x, y: rand(0.3, 2.6), z, vx: rand(-0.25, 0.25), vy: rand(-0.1, 0.3), vz: rand(-0.25, 0.25), life: rand(2.5, 4.5), s0: rand(0.07, 0.17), color: pick([0xfff2a0, 0xc8ff8a, 0xfff8e0]), boost: 2.4, shape: SHAPE.glow });
    }
  }

  update(dt) {
    this.time += dt;
    this.add.update(dt);
    this.alpha.update(dt);
    for (let i = this.anim.length - 1; i >= 0; i--) {
      const a = this.anim[i];
      a.t += dt;
      if (a.t < 0) continue;
      const k = Math.min(1, a.t / a.dur);
      a.fn(k);
      if (k >= 1) { this.anim.splice(i, 1); a.done?.(); }
    }
    this.updateChips(dt);
    for (const l of this.lights) {
      l.t += dt;
      l.light.intensity = l.peak * Math.max(0, 1 - l.t / l.dur) ** 2;
    }
  }

  // Cancel everything in flight (level restart or exit).
  clear() {
    const pending = this.anim.splice(0);
    pending.forEach((a) => a.done && (a.silent = true));
    for (const pool of [this.bursts, this.rings, this.sheaths, this.decals, this.spikes]) {
      pool.items.forEach((i) => { i.active = false; i.mesh.visible = false; });
    }
    this.bolts.items.forEach((i) => { i.active = false; i.glow.mesh.visible = i.core.mesh.visible = false; });
    [...this.blazes].forEach((m) => this.douse(m));
    this.lights.forEach((l) => { l.peak = 0; });
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.chips.forEach((c, i) => { c.t = c.life; this.chipMesh.setMatrixAt(i, hidden); });
    this.chipMesh.instanceMatrix.needsUpdate = true;
  }
}
