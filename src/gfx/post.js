// Mobile-friendly HDR pipeline: scene → half-float target → mip-chain bloom → one composite
// pass with screen-space shockwaves, chromatic punch, grading, vignette and filmic tonemap.
import * as THREE from 'three';

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN = /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv + uTexel*vec2(-1.0,-1.0)).rgb + texture2D(tMap, vUv + uTexel*vec2(1.0,-1.0)).rgb
         + texture2D(tMap, vUv + uTexel*vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uTexel*vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  if (uThreshold > 0.0) {
    float l = max(c.r, max(c.g, c.b));
    c *= max(0.0, l - uThreshold) / max(l, 1e-4);
    c = min(c, vec3(12.0));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += (texture2D(tMap, vUv + uTexel*vec2(1.0,0.0)).rgb + texture2D(tMap, vUv - uTexel*vec2(1.0,0.0)).rgb
      + texture2D(tMap, vUv + uTexel*vec2(0.0,1.0)).rgb + texture2D(tMap, vUv - uTexel*vec2(0.0,1.0)).rgb) * 2.0;
  c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb
     + texture2D(tMap, vUv + uTexel*vec2(1.0,-1.0)).rgb + texture2D(tMap, vUv + uTexel*vec2(-1.0,1.0)).rgb;
  gl_FragColor = vec4(c / 16.0 * 0.56, 1.0);
}`;

// Contact shading from the depth buffer: corners, feet and the folds between things darken.
const AO = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
vec3 viewAt(vec2 uv){
  vec4 v = uInvProj * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
void main(){
  if (texture2D(tDepth, vUv).x > 0.9999) { gl_FragColor = vec4(1.0); return; }
  vec3 c = viewAt(vUv);
  vec3 r = viewAt(vUv + vec2(uTexel.x, 0.0)) - c, l = c - viewAt(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewAt(vUv + vec2(0.0, uTexel.y)) - c, b = c - viewAt(vUv - vec2(0.0, uTexel.y));
  // The shorter step on each side keeps normals honest across edges.
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  vec2 reach = uRadius * vec2(uProj[0][0], uProj[1][1]) * 0.5 / -c.z;
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float occ = 0.0;
  for (int i = 0; i < AO_SAMPLES; i++) {
    float k = (float(i) + 0.5) / float(AO_SAMPLES), a = float(i) * 2.39996 + spin;
    vec3 v = viewAt(vUv + vec2(cos(a), sin(a)) * sqrt(k) * reach) - c;
    float d2 = dot(v, v);
    occ += max(0.0, dot(v, n) / sqrt(d2 + 1e-4) - 0.08) * max(0.0, 1.0 - d2 / (uRadius * uRadius));
  }
  float ao = pow(clamp(1.0 - occ / float(AO_SAMPLES) * 3.6, 0.0, 1.0), 1.35);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(34.0, 52.0, -c.z)), -c.z / 100.0, 0.0, 1.0);
}`;

// Smooths the sampling noise without bleeding across depth edges.
const BLUR = /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  float z = texture2D(tMap, vUv).g, sum = 0.0, total = 0.0;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
    vec2 s = texture2D(tMap, vUv + (vec2(float(x), float(y)) + 0.5) * uTexel).rg;
    float w = max(0.02, 1.0 - abs(s.g - z) * 140.0);
    sum += s.r * w; total += w;
  }
  gl_FragColor = vec4(sum / total);
}`;

const COMPOSITE = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAO; uniform float uAO;
uniform vec4 uWaves[6];      // uv.x, uv.y, radius, strength
uniform vec4 uFlash;         // rgb, amount
uniform float uAspect, uAberration, uBloom, uExposure, uSat, uTime, uVignette, uDanger;
uniform vec3 uGrade;
varying vec2 vUv;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv;
  float ringLight = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 w = uWaves[i];
    if (w.w <= 0.0) continue;
    vec2 d = uv - w.xy; d.x *= uAspect;
    float dist = length(d) + 1e-5;
    float band = exp(-pow((dist - w.z) * 22.0, 2.0));
    uv -= (d / dist) * band * w.w * 0.045 / vec2(uAspect, 1.0);
    ringLight += band * w.w * 0.12;
  }
  vec2 fromC = uv - 0.5;
  vec2 ab = fromC * (uAberration * 0.025 + 0.0012);
  vec3 col;
  col.r = texture2D(tScene, uv + ab).r;
  col.g = texture2D(tScene, uv).g;
  col.b = texture2D(tScene, uv - ab).b;
  // Glowing things are not shaded.
  if (uAO > 0.0) col *= mix(1.0, texture2D(tAO, uv).r, uAO * (1.0 - smoothstep(0.75, 1.5, max(col.r, max(col.g, col.b)))));
  col += texture2D(tBloom, uv).rgb * uBloom;
  col += ringLight;
  col *= uExposure * uGrade;
  col = aces(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = col * col * (3.0 - 2.0 * col) * 0.38 + col * 0.62;     // gentle S-curve
  float v = smoothstep(1.05, 0.25, length(fromC * vec2(0.9, 1.0)));
  col *= mix(1.0 - uVignette, 1.0, v);
  col = mix(col, vec3(0.75, 0.02, 0.12), uDanger * (1.0 - v) * (0.65 + 0.35 * sin(uTime * 6.0)));
  col = mix(col, uFlash.rgb, clamp(uFlash.a, 0.0, 0.85));
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col += (fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const mat = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra,
    });
    this.down = mat(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 } });
    this.up = mat(UP, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.ao = mat(`#define AO_SAMPLES 12\n${AO}`, { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.9 } });
    this.blur = mat(BLUR, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.aoRaw = this.aoSoft = null;
    this.composite = mat(COMPOSITE, {
      tScene: { value: null }, tBloom: { value: null }, tAO: { value: null }, uAO: { value: 0 },
      uWaves: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
      uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
      uAspect: { value: 1 }, uAberration: { value: 0 }, uBloom: { value: 0.75 }, uExposure: { value: 0.92 },
      uSat: { value: 1.18 }, uGrade: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uVignette: { value: 0.34 }, uDanger: { value: 0 },
    });
    this.waves = [];
    this.levels = 5;
    this.mips = [];
    this.main = null;
    this.samples = 4;
  }

  setSize(w, h, samples, shade = false) {
    this.dispose();
    const opts = { type: THREE.HalfFloatType, depthBuffer: true, samples };
    if (shade) opts.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = new THREE.WebGLRenderTarget(w, h, opts);
    this.aoRaw = this.aoSoft = null;
    if (shade) {
      const half = () => new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { depthBuffer: false });
      this.aoRaw = half();
      this.aoSoft = half();
    }
    this.composite.uniforms.uAO.value = shade ? 0.95 : 0;
    this.mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < this.levels; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, depthBuffer: false }));
    }
    this.composite.uniforms.uAspect.value = w / h;
  }

  dispose() {
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.aoRaw?.dispose();
    this.aoSoft?.dispose();
    this.mips.forEach((m) => m.dispose());
  }

  // Screen-space shockwave at a uv position.
  wave(uvx, uvy, strength = 1, speed = 0.9, life = 0.7) {
    this.waves.push({ x: uvx, y: uvy, t: 0, strength, speed, life });
    if (this.waves.length > 6) this.waves.shift();
  }

  pass(material, target, clear = true) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.autoClear = clear;
    this.renderer.render(this.scene, this.camera);
  }

  render(scene, camera, dt) {
    const r = this.renderer;
    r.autoClear = true;
    r.setRenderTarget(this.main);
    r.render(scene, camera);

    if (this.aoRaw) {
      const a = this.ao.uniforms;
      a.tDepth.value = this.main.depthTexture;
      a.uProj.value.copy(camera.projectionMatrix);
      a.uInvProj.value.copy(camera.projectionMatrixInverse);
      a.uTexel.value.set(1 / this.main.width, 1 / this.main.height);
      this.pass(this.ao, this.aoRaw);
      this.blur.uniforms.tMap.value = this.aoRaw.texture;
      this.blur.uniforms.uTexel.value.set(1 / this.aoRaw.width, 1 / this.aoRaw.height);
      this.pass(this.blur, this.aoSoft);
      this.composite.uniforms.tAO.value = this.aoSoft.texture;
    }

    let src = this.main;
    for (let i = 0; i < this.levels; i++) {
      const dst = this.mips[i];
      this.down.uniforms.tMap.value = src.texture;
      this.down.uniforms.uTexel.value.set(0.75 / src.width, 0.75 / src.height);
      this.down.uniforms.uThreshold.value = i === 0 ? 1.02 : 0;
      this.pass(this.down, dst);
      src = dst;
    }
    for (let i = this.levels - 1; i > 0; i--) {
      const from = this.mips[i];
      this.up.uniforms.tMap.value = from.texture;
      this.up.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
      this.pass(this.up, this.mips[i - 1], false);
    }

    const u = this.composite.uniforms;
    for (let i = 0; i < 6; i++) u.uWaves.value[i].w = 0;
    this.waves = this.waves.filter((w) => (w.t += dt) < w.life);
    this.waves.forEach((w, i) => {
      const k = w.t / w.life;
      u.uWaves.value[i].set(w.x, w.y, w.t * w.speed, w.strength * (1 - k) * (1 - k));
    });
    u.tScene.value = this.main.texture;
    u.tBloom.value = this.mips[0].texture;
    u.uTime.value = (u.uTime.value + dt) % 100;
    this.pass(this.composite, null);
    r.autoClear = true;
  }
}
