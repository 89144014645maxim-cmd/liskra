// Smooth one-piece bodies: soft shapes are melted together as distance fields and meshed once
// (surface nets), so limbs and muzzles grow out of a body instead of being balls stuck to it.
import * as THREE from 'three';

export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const ellipsoid = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / rx, py / ry, pz / rz);
  return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
};
// A capsule that may be thicker at one end.
export const limb = (a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len));
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (ra + (rb - ra) * t);
  };
};
// parts: [field, blend radius]
export const melt = (parts) => (x, y, z) => {
  let d = parts[0][0](x, y, z);
  for (let i = 1; i < parts.length; i++) d = smin(d, parts[i][0](x, y, z), parts[i][1]);
  return d;
};

export function gradient(sdf, x, y, z, out, e = 0.004) {
  return out.set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).normalize();
}

export function surfaceNet(sdf, min, max, step) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1);
  const [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    field[at(i, j, k)] = sdf(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  }
  const pos = [], nor = [], idx = [], v = new THREE.Vector3();
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const val = new Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { val[c] = field[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])]; if (val[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      if (val[a] < 0 === val[b] < 0) continue;
      const t = val[a] / (val[a] - val[b]), p = corners[a], q = corners[b];
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; m++;
    }
    cell[at(i, j, k)] = pos.length / 3;
    const px = min[0] + (i + x / m) * step, py = min[1] + (j + y / m) * step, pz = min[2] + (k + z / m) * step;
    pos.push(px, py, pz);
    gradient(sdf, px, py, pz, v);
    nor.push(v.x, v.y, v.z);
  }
  // Every grid edge that crosses the surface joins the four cells around it.
  for (let axis = 0; axis < 3; axis++) {
    const d = [0, 0, 0], u = [0, 0, 0], w = [0, 0, 0];
    d[axis] = 1; u[(axis + 1) % 3] = 1; w[(axis + 2) % 3] = 1;
    for (let k = w[2] + u[2]; k < nz - d[2]; k++) for (let j = w[1] + u[1]; j < ny - d[1]; j++) for (let i = w[0] + u[0]; i < nx - d[0]; i++) {
      const a = field[at(i, j, k)] < 0, b = field[at(i + d[0], j + d[1], k + d[2])] < 0;
      if (a === b) continue;
      const q = [
        cell[at(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])], cell[at(i - w[0], j - w[1], k - w[2])],
        cell[at(i, j, k)], cell[at(i - u[0], j - u[1], k - u[2])],
      ];
      if (q.includes(-1)) continue;
      if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A tube along a curve with a radius that changes along its length; `shape` may be called
// again with new points to bend it (tails, horns, wing bones).
export function taper(points, radius, { seg = 24, sides = 14 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const count = (seg + 1) * (sides + 1) + 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const idx = [];
  for (let j = 0; j < seg; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, b = a + sides + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  for (let i = 0; i < sides; i++) { const a = seg * (sides + 1) + i; idx.push(a, a + 1, count - 1); }
  g.setIndex(idx);
  const at = new THREE.Vector3(), tan = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), ref = new THREE.Vector3();
  const pos = g.attributes.position, nor = g.attributes.normal;
  g.userData.shape = () => {
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      curve.getPoint(t, at);
      curve.getTangent(t, tan);
      ref.set(0, Math.abs(tan.y) > 0.95 ? 0 : 1, Math.abs(tan.y) > 0.95 ? 1 : 0);
      n.crossVectors(ref, tan).normalize();
      b.crossVectors(tan, n).normalize();
      const r = radius(t);
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const x = n.x * c + b.x * s, y = n.y * c + b.y * s, z = n.z * c + b.z * s, k = j * (sides + 1) + i;
        pos.setXYZ(k, at.x + x * r, at.y + y * r, at.z + z * r);
        nor.setXYZ(k, x, y, z);
      }
    }
    pos.setXYZ(count - 1, at.x + tan.x * radius(1), at.y + tan.y * radius(1), at.z + tan.z * radius(1));
    nor.setXYZ(count - 1, tan.x, tan.y, tan.z);
    pos.needsUpdate = nor.needsUpdate = true;
  };
  g.userData.shape();
  g.userData.curve = curve;
  return g;
}

// Vertex colours (and any extra per-vertex numbers) worked out from where each vertex sits.
export function colorize(g, fn) {
  const p = g.attributes.position, nor = g.attributes.normal;
  const colors = new Float32Array(p.count * 3), skin = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), s = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    n.fromBufferAttribute(nor, i);
    s[0] = s[1] = s[2] = 0;
    fn(c, v, n, s, i);
    colors.set([c.r, c.g, c.b], i * 3);
    skin.set(s, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 3));
  return g;
}
