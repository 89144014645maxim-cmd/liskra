// Living fire: camera-facing tongues shaped by scrolling noise, white-hot inside and ragged at the edges.
// One instanced draw renders any number of flames; the same maths shapes flame particles.
import * as THREE from 'three';
import { rand } from '../core/math.js';

export const FLAME_GLSL = /* glsl */`
float fh(vec2 p){ p = fract(p * vec2(0.3183099, 0.3678794) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y); }
// p.x in -1..1, p.y in -0.2..1. Returns "depth inside the flame": <= 0 is outside, 1 is the very core.
float flameShape(vec2 p, float t, float seed){
  float y = p.y, up = max(y, 0.0);
  float n1 = fn(vec2(p.x * 2.0 + seed, y * 2.2 - t * 3.1));
  float n2 = fn(vec2(p.x * 4.8 - seed, y * 4.4 - t * 5.6));
  float x = p.x + (n1 - 0.5) * 1.0 * up + (n2 - 0.5) * 0.4 * up + sin(t * 2.7 + seed + y * 3.0) * 0.12 * up;
  float w = y < 0.2 ? sqrt(max(0.0, 1.0 - pow((0.2 - y) / 0.38, 2.0))) : pow(max(0.0, 1.0 - (y - 0.2) / 0.82), 0.85);
  w *= 0.8;
  if (w < 0.01) return 0.0;
  return 1.0 - abs(x) / w + (n2 - 0.55) * 1.15 * up + (n1 - 0.5) * 0.5 * up;
}`;

const VERT = /* glsl */`
attribute vec3 iPos, iSize;
uniform float uGrow;
varying vec2 vP; varying float vSeed;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float sc = length(modelMatrix[0].xyz);
  float y = uv.y * 1.2 - 0.2;
  mv.xy += vec2((uv.x - 0.5) * iSize.x, y * iSize.y * uGrow) * sc * mix(0.55, 1.0, min(uGrow, 1.0));
  mv.z += iSize.x * sc * 0.6;
  gl_Position = projectionMatrix * mv;
  vP = vec2(uv.x * 2.0 - 1.0, y); vSeed = iSize.z;
}`;

const FRAG = FLAME_GLSL + /* glsl */`
uniform float uTime, uGain, uFade; uniform vec3 uCore, uMid, uDark;
varying vec2 vP; varying float vSeed;
void main(){
  float d = flameShape(vP, uTime, vSeed);
  float a = smoothstep(0.0, 0.42, d) * (1.0 - smoothstep(0.82, 1.0, vP.y));
  if (a < 0.004) discard;
  float heat = clamp(d * 1.15 - vP.y * 0.75 + 0.1, 0.0, 1.0);
  vec3 c = mix(uDark, uMid, smoothstep(0.02, 0.42, heat));
  c = mix(c, uCore, smoothstep(0.55, 1.0, heat));
  gl_FragColor = vec4(c * uGain * a, a * 0.72) * uFade;
}`;

// list: [{x, y, z, w, h}] in the parent's space; (x, y, z) is the root of the flame.
export function flames(list, { core = 0xffd46a, mid = 0xff6008, dark = 0xa80c02, gain = 1.25 } = {}) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const pos = new Float32Array(list.length * 3), size = new Float32Array(list.length * 3);
  list.forEach((f, i) => {
    pos.set([f.x, f.y, f.z], i * 3);
    size.set([f.w, f.h, rand(0, 40)], i * 3);
  });
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
  g.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 3));
  g.instanceCount = list.length;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGain: { value: gain }, uGrow: { value: 1 }, uFade: { value: 1 }, uCore: { value: new THREE.Color(core) }, uMid: { value: new THREE.Color(mid) }, uDark: { value: new THREE.Color(dark) } },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 18;
  mesh.onBeforeRender = () => { material.uniforms.uTime.value = performance.now() / 1000 % 1000; };
  return mesh;
}
