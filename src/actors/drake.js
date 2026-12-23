// Cinder, the ember drake: one smooth body with real scales, coals glowing between the belly
// plates, bony wings, ridged horns and a tail that never keeps still.
import * as THREE from 'three';
import { TAU, rand, clamp, lerp, damp } from '../core/math.js';
import { Face } from './face.js';
import { flames } from '../gfx/flame.js';
import { SHAPE } from '../gfx/textures.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { ellipsoid, limb, melt, surfaceNet, gradient, taper, colorize } from '../gfx/blob.js';

const C = (hex) => new THREE.Color(hex);
const BACK = C(0x8e0f22), SIDE = C(0xe23e16), WARM = C(0xff7424), BELLY = C(0xffcf72), CREAM = C(0xffe8b4);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Scales or belly plates are drawn in the shader: aSkin = (around, along, zone). Zone 0 is
// scaled, 1 is plated belly with a glow in the seams, -1 is smooth hide.
function hide(glow, { rough = 0.42, self = 0.1, side = THREE.FrontSide } = {}) {
  // Velvety rather than lacquered: a soft sheen on the silhouette, hardly any gloss.
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: Math.max(rough, 0.72), metalness: 0, clearcoat: 0.06, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xff9a50), side });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.vertexShader = 'attribute vec3 aSkin; varying vec3 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSkin = aSkin;');
    sh.fragmentShader = `uniform float uGlow; varying vec3 vSkin;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float plate = clamp(1.0 - abs(vSkin.z - 1.0) * 2.0, 0.0, 1.0);
        float scaly = clamp(1.0 - abs(vSkin.z) * 2.0, 0.0, 1.0);
        vec2 q = vec2(vSkin.x, vSkin.y);
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = fract(q) - vec2(0.5, 0.0);
        float dome = clamp(1.0 - length(vec2(f.x * 1.7, (f.y - 0.62) * 1.25)), 0.0, 1.0);
        // Scales smaller than a few pixels melt into smooth hide instead of sparkling.
        float fine = 1.0 - smoothstep(0.07, 0.24, max(fwidth(vSkin.x), fwidth(vSkin.y)));
        scaly *= fine;
        float band = fract(vSkin.y * 0.62);
        float seam = smoothstep(0.2, 0.02, min(band, 1.0 - band));
        float relief = scaly * pow(dome, 0.6) * 0.026 + plate * (1.0 - seam) * pow(sin(band * 3.14159), 0.35) * 0.03;
        diffuseColor.rgb *= mix(1.0, 0.84 + 0.3 * pow(dome + 1e-4, 0.6), scaly);
        diffuseColor.rgb *= 1.0 - plate * seam * 0.6;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          vec3 grad = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
          normal = normalize(abs(det) * normal - grad * 1.6);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * ${self.toFixed(2)};
        totalEmissiveRadiance += vec3(1.0, 0.36, 0.08) * rim * rim * rim * 0.7;
        totalEmissiveRadiance += vec3(1.0, 0.42, 0.04) * plate * seam * uGlow * 2.4;`);
  };
  mat.customProgramCacheKey = () => `drake-hide-${self}`;
  return mat;
}

const solid = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

// The point where a ray from `c` leaves the body, and the surface normal there.
function skinPoint(sdf, c, dir, out, normal) {
  let t = 1.8;
  for (let i = 0; i < 60; i++) {
    out.set(c[0] + dir.x * t, c[1] + dir.y * t, c[2] + dir.z * t);
    const d = sdf(out.x, out.y, out.z);
    if (d < 0.002) break;
    t -= Math.max(d * 0.8, 0.003);
  }
  gradient(sdf, out.x, out.y, out.z, normal);
  return out;
}

// The painted eyes and mouth, laid exactly over the muzzle and cheeks.
const SPAN = [2.1, 1.75];
const faceDir = (u, v, out) => {
  const phi = Math.PI / 2 - SPAN[0] / 2 + u * SPAN[0], th = Math.PI / 2 - SPAN[1] / 2 + v * SPAN[1];
  return out.set(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
};
function skinFace(sdf, face, center) {
  const m = new THREE.Mesh(once('face', () => faceShell(sdf, center)), new THREE.MeshStandardMaterial({
    map: face.texture, transparent: true, roughness: 0.3, emissive: 0xffffff, emissiveMap: face.texture,
    emissiveIntensity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  }));
  m.renderOrder = 2;
  return m;
}
function faceShell(sdf, center) {
  const nu = 44, nv = 38, pos = [], nor = [], uv = [], idx = [];
  const dir = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    skinPoint(sdf, center, faceDir(i / nu, j / nv, dir), p, n);
    pos.push(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012);
    nor.push(n.x, n.y, n.z);
    uv.push(i / nu, 1 - j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// A golden fin: a curved, flattened spike.
function fin(h, w, mat) {
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  s.quadraticCurveTo(-w * 0.35, h * 0.55, -w * 0.45, h);
  s.quadraticCurveTo(w * 0.75, h * 0.55, w, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -0.015);
  return mesh(g, mat);
}

function wing(side, glow) {
  const root = new THREE.Group(), flip = new THREE.Group();
  flip.scale.x = side;
  root.add(flip);
  const elbow = [0.62, 0.52, -0.12], wrist = [1.08, 1.02, -0.16];
  const tips = [[2.3, 1.3, -0.22], [2.12, 0.46, -0.12], [1.52, -0.06, -0.06], [0.82, -0.24, -0.04], [0.06, -0.42, 0]];
  // Skin between the fingers, scalloped along the trailing edge and billowing backwards.
  const pos = [], idx = [], along = [];
  const W = new THREE.Vector3(...wrist), A = new THREE.Vector3(), B = new THREE.Vector3(), edge = new THREE.Vector3(), p = new THREE.Vector3();
  const sheet = (from, a, b, scallop) => {
    const nt = 14, ns = 9, base = pos.length / 3;
    for (let j = 0; j <= nt; j++) {
      const t = j / nt;
      edge.copy(a).lerp(b, t).lerp(from, Math.sin(Math.PI * t) * scallop);
      for (let i = 0; i <= ns; i++) {
        const s = i / ns;
        p.copy(from).lerp(edge, s);
        p.z -= Math.sin(Math.PI * t) * s * 0.17;
        pos.push(p.x, p.y, p.z);
        along.push([s, t]);
      }
    }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) {
      const k = base + j * (ns + 1) + i, m = k + ns + 1;
      idx.push(k, k + 1, m, k + 1, m + 1, m);
    }
  };
  for (let i = 0; i < tips.length - 1; i++) sheet(W, A.fromArray(tips[i]), B.fromArray(tips[i + 1]), 0.2);
  sheet(new THREE.Vector3(...elbow), W.clone(), new THREE.Vector3(...tips[4]), 0.02);
  sheet(new THREE.Vector3(0, 0, 0), new THREE.Vector3(...elbow), new THREE.Vector3(...tips[4]), 0.0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const deep = C(0x7c0a2e), mid = C(0xd82c20), hot = C(0xff9a24);
  colorize(g, (c, v, n, skin, i) => {
    const [s, t] = along[i];
    c.copy(deep).lerp(mid, smooth(0.05, 0.6, s)).lerp(hot, smooth(0.55, 1, s) * (0.55 + 0.45 * Math.sin(Math.PI * t)));
    skin[2] = -1;
  });
  const skinMesh = mesh(g, hide(glow, { rough: 0.55, self: 0.34, side: THREE.DoubleSide }));
  skinMesh.receiveShadow = false;
  flip.add(skinMesh);
  const bone = hide(glow, { rough: 0.4, self: 0.14 });
  const rod = (points, r0, r1) => {
    const geo = taper(points, (t) => lerp(r0, r1, t), { seg: 16, sides: 10 });
    flip.add(mesh(colorize(geo, (c, v, n, skin) => { c.copy(BACK).lerp(SIDE, 0.35); skin[2] = -1; }), bone));
  };
  rod([[0, 0, 0], [0.3, 0.34, -0.06], elbow], 0.12, 0.085);
  rod([elbow, [0.84, 0.82, -0.14], wrist], 0.09, 0.07);
  for (let i = 0; i < 3; i++) {
    const t = tips[i];
    rod([wrist, [lerp(wrist[0], t[0], 0.55), lerp(wrist[1], t[1], 0.55) + 0.13, lerp(wrist[2], t[2], 0.55)], t], 0.06, 0.012);
  }
  const claw = mesh(taper([wrist, [1.1, 1.2, -0.14], [1.24, 1.32, -0.1]], (t) => 0.055 * (1 - t) + 0.006, { seg: 10, sides: 8 }), solid(0xfff0d0, { roughness: 0.25 }));
  flip.add(claw);
  return root;
}

// Meshing the soft body takes a moment on a phone, so it happens once.
const built = {};
const once = (key, make) => (built[key] ||= make());

export function buildDrake(e) {
  const glow = { value: 0.6 };
  const all = new THREE.Group();
  e.body.add(all);

  // ---- body -----------------------------------------------------------------------------------
  const torso = melt([
    [ellipsoid(0, 0.74, -0.12, 0.66, 0.7, 0.6), 0],
    [ellipsoid(0, 0.62, 0.14, 0.52, 0.56, 0.48), 0.2],
    [limb([0, 1.05, -0.02], [0, 1.66, 0.1], 0.36, 0.3), 0.26],
    ...[-1, 1].flatMap((s) => [
      [ellipsoid(s * 0.55, 0.4, 0.02, 0.33, 0.37, 0.44), 0.1],
      [ellipsoid(s * 0.57, 0.14, 0.42, 0.24, 0.16, 0.33), 0.1],
      [limb([s * 0.5, 1.02, 0.18], [s * 0.56, 0.82, 0.56], 0.18, 0.13), 0.08],
      [limb([s * 0.56, 0.82, 0.56], [s * 0.3, 0.72, 0.76], 0.13, 0.11), 0.05],
      [ellipsoid(s * 0.27, 0.71, 0.78, 0.14, 0.12, 0.12), 0.05],
    ]),
  ]);
  const bodyGeo = once('body', () => colorize(surfaceNet(torso, [-1.05, -0.05, -0.85], [1.05, 2.05, 1.02], 0.034), (c, v, n, skin) => {
    const back = smooth(0.1, -0.5, v.z + Math.abs(v.x) * 0.1);
    c.copy(SIDE).lerp(BACK, clamp(back + smooth(0.9, 1.5, v.y) * 0.35, 0, 1));
    // The plated front: a tall oval from the throat down to between the feet.
    const half = lerp(0.42, 0.2, smooth(0.8, 1.6, v.y));
    const belly = smooth(half + 0.04, half - 0.04, Math.abs(v.x)) * smooth(0.2, 0.55, n.z) * smooth(0.1, 0.22, v.z) * smooth(1.85, 1.6, v.y);
    const arm = smooth(0.1, 0.02, Math.hypot(Math.abs(v.x) - 0.38, v.y - 0.76, v.z - 0.72) - 0.2);
    const front = belly * (1 - arm);
    c.lerp(WARM, smooth(0.45, 0.05, v.y) * 0.8);
    c.lerp(BELLY, front).lerp(CREAM, front * smooth(1.0, 0.4, v.y));
    skin[0] = (Math.atan2(v.x, v.z) / TAU) * 22;
    // One continuous coordinate, so the plate edges stay clean.
    skin[1] = v.y * 9 + Math.min(v.x * v.x, 0.2) * 12;
    skin[2] = front > 0.5 ? 1 : 0;
  }));
  const body = mesh(bodyGeo, hide(glow));
  all.add(body);

  const claw = solid(0xfff0d0, { roughness: 0.22, emissive: 0x2a1c08 });
  const talon = (x, y, z, ry, size = 1) => {
    const m = mesh(taper([[0, 0, 0], [0, 0.005, 0.09], [0, -0.05, 0.15]], (t) => 0.048 * (1 - t) + 0.004, { seg: 8, sides: 8 }), claw, x, y, z);
    m.rotation.y = ry;
    m.scale.setScalar(size);
    all.add(m);
  };
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) {
    talon(s * 0.57 + i * 0.12, 0.1, 0.7 - Math.abs(i) * 0.04, i * 0.3, 1.15);
    talon(s * 0.25 + i * 0.07, 0.68 - Math.abs(i) * 0.01, 0.86, i * 0.2 - s * 0.3, 0.75);
  }

  // Spines down the back.
  const gold = solid(0xffb020, { roughness: 0.3, metalness: 0.25, emissive: 0x7a2c00 });
  const n = new THREE.Vector3(), p = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let i = 0; i < 5; i++) {
    const a = 0.25 + i * 0.36;
    skinPoint(torso, [0, 0.78, -0.12], dir.set(0, Math.cos(a), -Math.sin(a)), p, n);
    const f = fin(0.36 - i * 0.035, 0.13 - i * 0.01, gold);
    f.position.copy(p).addScaledVector(n, -0.03);
    f.rotation.set(-a, 0, 0);
    f.rotateY(Math.PI / 2);
    all.add(f);
  }

  // ---- head -----------------------------------------------------------------------------------
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0.22);
  const skull = melt([
    [ellipsoid(0, 0.06, -0.04, 0.6, 0.54, 0.52), 0],
    [ellipsoid(0, -0.23, 0.34, 0.37, 0.23, 0.35), 0.16],
    [ellipsoid(0, -0.36, 0.16, 0.3, 0.17, 0.32), 0.12],
    ...[-1, 1].flatMap((s) => [
      [ellipsoid(s * 0.36, -0.14, 0.14, 0.27, 0.23, 0.26), 0.14],
      [ellipsoid(s * 0.25, 0.33, 0.27, 0.19, 0.11, 0.17), 0.15],
      [ellipsoid(s * 0.12, -0.13, 0.63, 0.085, 0.07, 0.085), 0.08],
    ]),
  ]);
  const headGeo = once('head', () => colorize(surfaceNet(skull, [-0.82, -0.62, -0.66], [0.82, 0.68, 0.82], 0.028), (c, v, nn, skin) => {
    c.copy(SIDE).lerp(BACK, clamp(smooth(0.18, 0.56, v.y) + smooth(0.0, -0.45, v.z), 0, 1));
    const muzzle = smooth(0.42, 0.25, Math.hypot(v.x * 0.95, (v.y + 0.3) * 1.35, (v.z - 0.46) * 0.8));
    const chin = smooth(-0.24, -0.4, v.y) * smooth(-0.05, 0.2, v.z);
    c.lerp(WARM, muzzle * 0.95).lerp(BELLY, chin);
    skin[0] = (Math.atan2(v.x, v.z) / TAU) * 20;
    skin[1] = v.y * 8.5;
    // Smooth where the face is painted, scaled on the crown and cheeks.
    skin[2] = -Math.max(smooth(-0.05, 0.22, v.z) * smooth(0.42, 0.28, v.y), chin);
  }));
  head.add(mesh(headGeo, hide(glow, { self: 0.12 })));

  e.face = new Face({
    size: 512, irisA: '#3a0c00', irisB: '#ffc814', sclera: '#fff6da', pupil: '#140200', line: '#3a0804', lid: '#b81f14', brow: '#4a0608',
    cheek: 'rgba(255,190,90,0.45)', nose: null, eyeY: 190, eyeDx: 114, eyeRx: 70, eyeRy: 76, mouthY: 394, slit: true,
  });
  head.add(skinFace(skull, e.face, [0, 0, 0]));

  // Nostrils and two little fangs.
  const soot = solid(0x3a0602, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    skinPoint(skull, [0, -0.22, 0.3], dir.set(s * 0.25, 0.22, 0.92).normalize(), p, n);
    const hole = mesh(new THREE.SphereGeometry(0.036, 12, 10), soot);
    hole.position.copy(p).addScaledVector(n, -0.012);
    hole.scale.set(0.8, 1.1, 0.6);
    hole.rotation.z = -s * 0.5;
    head.add(hole);
    skinPoint(skull, [0, 0, 0], faceDir(0.5 + s * 0.098, 0.5 + (410 - 256) / 512, dir), p, n);
    const tooth = mesh(new THREE.ConeGeometry(0.038, 0.13, 10).rotateX(Math.PI), claw);
    tooth.position.copy(p).addScaledVector(n, 0.02);
    tooth.position.y -= 0.04;
    head.add(tooth);
  }

  // Ridged horns, ear frills and a crest.
  const horn = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.7, emissive: 0x160a02 });
  const ivory = C(0xfff0cc), bronze = C(0x9a4a1a);
  for (const s of [-1, 1]) {
    const big = taper([[s * 0.3, 0.4, -0.08], [s * 0.5, 0.7, -0.16], [s * 0.6, 0.98, -0.34], [s * 0.52, 1.14, -0.58]], (t) => (0.135 * (1 - t) ** 0.8 + 0.008) * (1 + Math.sin(t * 34) * 0.09 * (1 - t)), { seg: 40, sides: 16 });
    colorize(big, (c, v, nn, skin, i) => c.copy(bronze).lerp(ivory, smooth(0.05, 0.6, Math.floor(i / 17) / 40)));
    head.add(mesh(big, horn));
    const small = taper([[s * 0.46, 0.2, -0.22], [s * 0.66, 0.36, -0.36], [s * 0.72, 0.52, -0.54]], (t) => 0.08 * (1 - t) + 0.006, { seg: 16, sides: 12 });
    colorize(small, (c, v, nn, skin, i) => c.copy(bronze).lerp(ivory, Math.floor(i / 13) / 16));
    head.add(mesh(small, horn));
    const frill = new THREE.Group();
    frill.position.set(s * 0.52, -0.06, -0.12);
    [[0.42, 0.11, 1.05], [0.34, 0.1, 1.55], [0.26, 0.085, 2.05]].forEach(([h, w, a]) => {
      const f = fin(h, w, gold);
      f.rotation.set(-0.25, -s * 0.35, -s * a);
      frill.add(f);
    });
    head.add(frill);
    (e.frills ||= []).push(frill);
  }
  // A little crown of three fins facing forward, then one more down the back of the head.
  for (const [x, a, h] of [[0, -0.1, 0.34], [-0.17, 0.02, 0.22], [0.17, 0.02, 0.22], [0, 0.75, 0.26]]) {
    skinPoint(skull, [0, 0, -0.04], dir.set(x * 1.6, Math.cos(a), -Math.sin(a)).normalize(), p, n);
    const f = fin(h, h * 0.36, gold);
    f.position.copy(p).addScaledVector(n, -0.035);
    f.rotation.set(-a, 0, -x * 1.6);
    head.add(f);
  }
  all.add(head);

  // ---- wings and tail ---------------------------------------------------------------------------
  const wings = [-1, 1].map((s) => {
    const w = wing(s, glow);
    w.position.set(s * 0.42, 1.18, -0.42);
    all.add(w);
    return w;
  });

  const tailPoints = [[0, 0.42, -0.5], [0.36, 0.24, -0.92], [0.92, 0.2, -0.82], [1.26, 0.36, -0.34], [1.3, 0.72, 0.02], [1.14, 1.0, 0.12]];
  const tailGeo = taper(tailPoints, (t) => 0.3 * (1 - t) ** 0.85 + 0.045, { seg: 44, sides: 18 });
  colorize(tailGeo, (c, v, nn, skin, i) => {
    const t = Math.floor(i / 19) / 44;
    c.copy(BACK).lerp(SIDE, smooth(0, 0.5, t)).lerp(WARM, smooth(0.6, 1, t));
    skin[0] = ((i % 19) / 18) * 8;
    skin[1] = t * 15;
  });
  const tail = mesh(tailGeo, hide(glow));
  tail.frustumCulled = false;
  all.add(tail);
  const curve = tailGeo.userData.curve;
  const spines = Array.from({ length: 6 }, (_, i) => {
    const f = fin(0.2 - i * 0.015, 0.08, gold);
    all.add(f);
    return f;
  });
  const fire = flames([{ x: 0, y: 0, z: 0, w: 0.55, h: 0.85 }, { x: 0.08, y: -0.02, z: 0.04, w: 0.34, h: 0.55 }, { x: -0.08, y: -0.02, z: -0.02, w: 0.34, h: 0.5 }], { gain: 1.25 });
  all.add(fire);

  // ---- life -------------------------------------------------------------------------------------
  let breath = 0, puff = 1.2;
  const at = new THREE.Vector3(), tan = new THREE.Vector3(), mouth = new THREE.Vector3();
  const spit = (count, speed, spread) => {
    mouth.set(0, -0.32, 0.72);
    head.updateWorldMatrix(true, false);
    head.localToWorld(mouth);
    for (let i = 0; i < count; i++) e.vfx.add.emit({ x: mouth.x + rand(-0.1, 0.1), y: mouth.y + rand(-0.06, 0.06), z: mouth.z, vx: rand(-spread, spread), vy: rand(-0.5, 0.8), vz: rand(speed * 0.5, speed), life: rand(0.3, 0.65), s0: rand(0.18, 0.42), s1: 0.05, color: i % 3 ? 0xff7a1a : 0xffd04a, boost: 2.4, drag: 2.2, shape: SHAPE.flame });
  };
  e.onShoot = () => { breath = 1.1; };
  e.anim.push((t, dt) => {
    const rage = e.maxHp && e.hp < e.maxHp * 0.4 ? 1 : 0;
    breath = Math.max(0, breath - dt);
    // Rear back, then throw the head forward with the fire.
    const rear = breath > 0.7 ? (1.1 - breath) / 0.4 : breath / 0.7;
    const thrust = breath > 0 && breath <= 0.7;
    const inhale = Math.sin(t * 2.2);
    body.scale.set(1 + inhale * 0.012, 1 + inhale * 0.018, 1 + inhale * 0.022);
    head.position.set(0, 1.98 + inhale * 0.045 + (thrust ? -0.08 * rear : rear * 0.14), 0.22 + (thrust ? 0.3 * rear : -rear * 0.2));
    head.rotation.set(-0.3 + Math.sin(t * 1.3) * 0.05 + (thrust ? 0.2 * rear : -0.3 * rear), Math.sin(t * 0.7) * 0.16, Math.sin(t * 0.9) * 0.06);
    const flap = Math.sin(t * (rage || breath > 0 ? 6.5 : 3.1));
    wings.forEach((w, i) => {
      const s = i ? 1 : -1;
      w.rotation.set(0.05, s * (0.05 - flap * 0.34), s * (flap * 0.2 + (breath > 0 ? 0.18 : 0)));
    });
    e.frills?.forEach((f, i) => { f.rotation.y = (i ? 1 : -1) * Math.sin(t * 5 + i) * 0.14 * (1 + rage); });
    glow.value = 0.55 + Math.sin(t * (rage ? 7 : 2.6)) * 0.25 + rage * 0.6 + (breath > 0 ? 0.9 : 0);

    curve.points.forEach((c, i) => {
      const k = i / (tailPoints.length - 1), [x, y, z] = tailPoints[i];
      c.set(x + Math.sin(t * 1.9 - i * 0.8) * 0.16 * k, y + Math.sin(t * 2.6 - i * 0.6) * 0.09 * k * k, z + Math.cos(t * 1.9 - i * 0.8) * 0.12 * k);
    });
    tailGeo.userData.shape();
    spines.forEach((f, i) => {
      const u = 0.12 + i * 0.13;
      curve.getPoint(u, at);
      curve.getTangent(u, tan);
      f.position.set(at.x, at.y + 0.3 * (1 - u) ** 0.85 + 0.02, at.z);
      f.rotation.set(0, Math.atan2(tan.x, tan.z) + Math.PI / 2, 0);
    });
    curve.getPoint(1, at);
    fire.position.copy(at);

    if (breath > 0 && breath < 0.66) {
      // A widening cone of fire: a white-hot core at the lips, rolling orange further out.
      spit(Math.ceil(dt * 120), 6, 0.5);
      for (let i = Math.ceil(dt * 150); i > 0; i--) e.vfx.add.emit({ x: mouth.x + rand(-0.08, 0.08), y: mouth.y + rand(-0.05, 0.05), z: mouth.z + 0.1, vx: rand(-2.2, 2.2), vy: rand(-1.4, 0.5), vz: rand(4.5, 8.5), life: rand(0.35, 0.7), s0: rand(0.25, 0.4), s1: rand(0.8, 1.35), color: i % 3 === 0 ? 0xffc03a : i % 3 === 1 ? 0xff6a10 : 0xe8340a, boost: 1.9, drag: 2, shape: i % 2 ? SHAPE.flame : SHAPE.glow });
    }
    else if ((puff -= dt) < 0) {
      puff = rand(1.6, 3.2) / (1 + rage);
      spit(5, 1.1, 0.25);
      head.localToWorld(mouth.set(0, -0.02, 0.74));
      for (const s of [-1, 1]) e.vfx.add.emit({ x: mouth.x + s * 0.13, y: mouth.y, z: mouth.z, vx: s * 0.3, vy: rand(0.5, 0.9), vz: rand(0.2, 0.6), life: 0.9, s0: 0.12, s1: 0.42, color: 0x8a5a6a, boost: 0.7, shape: SHAPE.glow });
    }
    if (Math.random() < dt * (6 + rage * 12)) e.vfx.add.emit({ x: e.pos.x + rand(-1.2, 1.2), y: rand(0.1, 0.5), z: e.pos.z + rand(-0.6, 0.9), vy: rand(0.7, 1.8), life: rand(0.8, 1.5), s0: rand(0.07, 0.15), s1: 0.01, color: ELEMENTS.fire.mid, boost: 3, drag: 0.4, shape: SHAPE.glint });
  });
  all.scale.setScalar(1.22);
  e.radius = 1.55; e.top = 3.6;
  // The bar sits clear above the horns, not across his face.
  e.labelTop = 4.9;
}
