// Ring-buffered GPU particles: the CPU writes each particle once, motion is analytic in the shader.
import * as THREE from 'three';
import { FLAME_GLSL } from './flame.js';

const VERT = /* glsl */`
attribute vec4 iStart, iVel, iA, iColor, iB;
uniform float uTime;
varying vec2 vUv; varying vec4 vColor; varying vec2 vLocal; varying vec3 vFire;
void main(){
  float age = uTime - iStart.w;
  float k = age / max(iVel.w, 0.001);
  if (age < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float drag = max(iB.y, 0.001);
  float damp = exp(-drag * age);
  vec3 p = iStart.xyz + iVel.xyz * (1.0 - damp) / drag;
  p.y -= 0.5 * iB.x * age * age;
  if (p.y < 0.04 && iB.x > 0.0) p.y = 0.04;
  vec3 v = iVel.xyz * damp; v.y -= iB.x * age;
  float size = mix(iA.x, iA.y, 1.0 - (1.0 - k) * (1.0 - k));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec2 corner = position.xy;
  bool fire = abs(iB.z - 10.0) < 0.5;
  if (fire) corner.y *= 1.4;
  vLocal = uv; vFire = vec3(fire ? 1.0 : 0.0, fract(iStart.w * 7.31 + iStart.x * 3.7) * 40.0, k);
  if (iB.w > 0.0) {
    vec3 vv = (modelViewMatrix * vec4(v, 0.0)).xyz;
    float len = length(vv.xy);
    vec2 dir = len > 0.001 ? vv.xy / len : vec2(1.0, 0.0);
    corner.x *= 1.0 + iB.w * len;
    corner = vec2(dir.x * corner.x - dir.y * corner.y, dir.y * corner.x + dir.x * corner.y);
  } else {
    float a = fire ? clamp(iA.z, -0.4, 0.4) : iA.z + iA.w * age;   // flames always rise
    float c = cos(a), s = sin(a);
    corner = mat2(c, s, -s, c) * corner;
  }
  mv.xy += corner * size;
  gl_Position = projectionMatrix * mv;
  float shape = iB.z;
  vec2 cell = vec2(mod(shape, 4.0), 3.0 - floor(shape / 4.0));
  vUv = (cell + uv) * 0.25;
  float fade = smoothstep(0.0, 0.07, k) * (1.0 - smoothstep(0.55, 1.0, k));
  vColor = vec4(iColor.rgb, iColor.a * fade);
}`;

const FRAG = FLAME_GLSL + /* glsl */`
uniform sampler2D tAtlas; uniform float uTime; varying vec2 vUv; varying vec4 vColor; varying vec2 vLocal; varying vec3 vFire;
void main(){
  if (vFire.x > 0.5) {
    vec2 p = vec2(vLocal.x * 2.0 - 1.0, vLocal.y * 1.2 - 0.2);
    float d = flameShape(p, uTime, vFire.y) - vFire.z * vFire.z * 0.8;
    float fa = smoothstep(0.0, 0.45, d) * vColor.a;
    if (fa < 0.004) discard;
    float heat = clamp(d * 1.15 - p.y * 0.7 + 0.1, 0.0, 1.0);
    float lum = max(vColor.r, max(vColor.g, vColor.b));
    vec3 c = vColor.rgb * mix(0.5, 1.05, smoothstep(0.0, 0.5, heat));
    c += vec3(0.25, 0.45, 0.2) * lum * smoothstep(0.55, 1.0, heat);
    gl_FragColor = vec4(c, fa);
    return;
  }
  float a = texture2D(tAtlas, vUv).a * vColor.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

const col = new THREE.Color();

export class Particles {
  constructor(scene, atlas, max, additive) {
    this.max = max;
    this.head = 0;
    this.time = 0;
    this.dirtyFrom = -1;
    this.dirtyCount = 0;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    this.attrs = ['iStart', 'iVel', 'iA', 'iColor', 'iB'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    for (let i = 0; i < max; i++) this.attrs[0].array[i * 4 + 3] = -100;
    g.instanceCount = max;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, tAtlas: { value: atlas } },
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 20 : 19;
    scene.add(this.mesh);
  }

  // o: {x,y,z, vx,vy,vz, life, s0,s1, rot,spin, color, boost, alpha, gravity, drag, shape, stretch, delay}
  emit(o) {
    const i = this.head;
    this.head = (this.head + 1) % this.max;
    const [s, v, a, c, b] = this.attrs;
    const j = i * 4;
    col.set(o.color ?? 0xffffff);
    const boost = o.boost ?? 1;
    s.array[j] = o.x; s.array[j + 1] = o.y; s.array[j + 2] = o.z; s.array[j + 3] = this.time + (o.delay || 0);
    v.array[j] = o.vx || 0; v.array[j + 1] = o.vy || 0; v.array[j + 2] = o.vz || 0; v.array[j + 3] = o.life || 1;
    a.array[j] = o.s0 ?? 0.3; a.array[j + 1] = o.s1 ?? o.s0 ?? 0.3; a.array[j + 2] = o.rot || 0; a.array[j + 3] = o.spin || 0;
    c.array[j] = col.r * boost; c.array[j + 1] = col.g * boost; c.array[j + 2] = col.b * boost; c.array[j + 3] = o.alpha ?? 1;
    b.array[j] = o.gravity || 0; b.array[j + 1] = o.drag || 0; b.array[j + 2] = o.shape || 0; b.array[j + 3] = o.stretch || 0;
    if (this.dirtyFrom < 0) this.dirtyFrom = i;
    this.dirtyCount++;
  }

  update(dt) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
    if (this.dirtyFrom < 0) return;
    const whole = this.dirtyCount >= this.max || this.dirtyFrom + this.dirtyCount > this.max;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      if (!whole) a.addUpdateRange(this.dirtyFrom * 4, this.dirtyCount * 4);
      a.needsUpdate = true;
    }
    this.dirtyFrom = -1;
    this.dirtyCount = 0;
  }
}
