// Dressing for the two big islands of the second story: a candy land and an aurora garden.
import * as THREE from 'three';
import { TAU } from '../core/math.js';

const CANDY = [0xff5a8a, 0xffd23a, 0x5ad8ff, 0x9aff7a, 0xc98cff, 0xff9a3a];

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const swirl = (color) => painted(128, 128, (g) => {
  g.fillStyle = '#fff6ea'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = `#${color.toString(16).padStart(6, '0')}`; g.lineWidth = 13; g.lineCap = 'round';
  g.beginPath();
  for (let a = 0; a < TAU * 4.2; a += 0.2) g.lineTo(64 + Math.cos(a) * a * 2.3, 64 + Math.sin(a) * a * 2.3);
  g.stroke();
});

// Lollipop woods, candy canes, gumdrops and giant doughnuts.
export function candy({ add, group, std, r, spots, outside, sway }) {
  const stick = std(0xfff4e8, { roughness: 0.5 });
  const faces = CANDY.map((c) => std(0xffffff, { map: swirl(c), roughness: 0.25, emissive: new THREE.Color(c).multiplyScalar(0.12) }));
  const rims = CANDY.map((c) => std(c, { roughness: 0.2, emissive: new THREE.Color(c).multiplyScalar(0.18) }));
  const stickGeo = new THREE.CylinderGeometry(0.07, 0.09, 1, 8).translate(0, 0.5, 0);
  const disc = new THREE.CylinderGeometry(0.72, 0.72, 0.22, 32).rotateX(Math.PI / 2);
  const rim = new THREE.TorusGeometry(0.72, 0.12, 10, 36);
  spots.forEach(([x, z], i) => {
    const k = i % CANDY.length, h = 1.3 + r() * 1.5, size = 0.7 + r() * 0.55;
    const head = new THREE.Group();
    head.position.set(x, h + size * 0.55, z);
    const front = add(disc, faces[k], 0, 0, 0);
    const edge = add(rim, rims[k], 0, 0, 0);
    head.add(front, edge);
    head.scale.setScalar(size);
    const trunk = add(stickGeo, stick, x, 0, z);
    trunk.scale.set(1, h, 1);
    group.add(head);
    sway((t) => { head.rotation.z = Math.sin(t * 1.2 + i) * 0.09; head.rotation.y = Math.sin(t * 0.7 + i * 2) * 0.25; });
  });
  const stripes = painted(32, 256, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 256);
    g.fillStyle = '#e8243c';
    for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 32, 16);
  });
  const path = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.9, 0], [0, 1.5, 0], [0.22, 1.78, 0], [0.5, 1.62, 0], [0.52, 1.35, 0]].map((p) => new THREE.Vector3(...p)));
  const cane = new THREE.TubeGeometry(path, 40, 0.11, 10);
  const caneMat = std(0xffffff, { map: stripes, roughness: 0.2 });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.set(5, 1); stripes.rotation = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const [x, z] = outside(0.7);
    const m = add(cane, caneMat, x, 0, z);
    m.rotation.y = x > 0 ? Math.PI : 0;
    m.scale.setScalar(0.7 + r() * 0.6);
  }
  const drop = new THREE.SphereGeometry(0.34, 20, 12, 0, TAU, 0, Math.PI / 2);
  for (let i = 0; i < 46; i++) {
    const [x, z] = outside(0.6);
    const m = add(drop, rims[i % CANDY.length], x, -0.02, z);
    m.scale.set(0.5 + r() * 0.8, 0.6 + r() * 0.9, 0.5 + r() * 0.8);
  }
  const dough = std(0xe8a860, { roughness: 0.75 });
  const ring = new THREE.TorusGeometry(0.62, 0.3, 14, 32).rotateX(Math.PI / 2);
  const icing = new THREE.TorusGeometry(0.62, 0.22, 12, 32).rotateX(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const [x, z] = outside(1.3);
    add(ring, dough, x, 0.2, z);
    add(icing, rims[(i * 2) % CANDY.length], x, 0.36, z);
  }
}

// Giant singing crystals, garlanded pines, sky lanterns and the northern lights.
export function aurora({ add, std, r, spots, outside, sway, dz }) {
  const glows = [0x46ffc8, 0x5ab4ff, 0xc97aff, 0xff7ad0];
  const crystals = glows.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.1, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.92 }));
  const shard = new THREE.ConeGeometry(0.3, 1.6, 6).translate(0, 0.8, 0);
  const snow = std(0xeef6ff, { roughness: 0.7 });
  const needles = std(0x1c5a68, { roughness: 0.85, flatShading: true });
  const bulb = new THREE.SphereGeometry(0.075, 10, 8);
  const lights = glows.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.9) }));
  spots.forEach(([x, z], i) => {
    if (i % 2) {
      for (let k = 0; k < 4; k++) {
        const m = add(shard, crystals[(i >> 1) % 4], x + (r() - 0.5) * 0.8, 0, z + (r() - 0.5) * 0.8);
        m.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7);
        m.scale.setScalar(k ? 0.4 + r() * 0.5 : 1 + r() * 0.6);
      }
    } else {
      const h = 0.85 + r() * 0.4;
      [[0.85, 1.1, 0.75], [0.66, 0.95, 1.45], [0.45, 0.8, 2.05]].forEach(([rad, tall, y]) => {
        add(new THREE.ConeGeometry(rad * h, tall * h, 9), needles, x, y * h, z);
        add(new THREE.ConeGeometry(rad * h * 0.55, tall * h * 0.42, 9), snow, x, (y + tall * 0.31) * h, z);
      });
      for (let k = 0; k < 9; k++) {
        const u = k / 9, a = u * TAU * 2.4, rad = (0.84 - u * 0.55) * h;
        add(bulb, lights[k % 4], x + Math.cos(a) * rad, (0.3 + u * 2) * h, z + Math.sin(a) * rad, false);
      }
    }
  });
  for (let i = 0; i < 24; i++) {
    const [x, z] = outside(0.8);
    add(shard, crystals[i % 4], x, -0.1, z).scale.setScalar(0.2 + r() * 0.3);
  }
  const paper = std(0xffc878, { emissive: 0xff8a30, emissiveIntensity: 1.5, roughness: 0.5 });
  const lantern = new THREE.CylinderGeometry(0.2, 0.15, 0.36, 12);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1, x = side * (6 + r() * 2), z = -9 + r() * 16, base = 1.4 + r() * 2.4;
    const m = add(lantern, paper, x, base, z, false);
    sway((t) => { m.position.y = base + Math.sin(t * 0.8 + i) * 0.35; m.position.x = x + Math.sin(t * 0.35 + i * 2) * 0.4; });
  }
  // Three ribbons of northern light behind the far shore.
  [[0x46ffc8, 2.6, 0], [0x7a8aff, 4, 1.7], [0xff7ad0, 5.2, 3.1]].forEach(([color, y, phase]) => {
    const geo = new THREE.PlaneGeometry(22, 2.2, 60, 1);
    const fade = painted(4, 64, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    });
    const mat = new THREE.MeshBasicMaterial({ map: fade, color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = add(geo, mat, 0, y, -13 - dz - phase, false);
    m.receiveShadow = false;
    const p = geo.attributes.position, base = p.array.slice();
    sway((t) => {
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3];
        p.setY(i, base[i * 3 + 1] + Math.sin(x * 0.55 + t * 0.7 + phase) * 0.6 + Math.sin(x * 1.3 - t * 0.45) * 0.22);
      }
      p.needsUpdate = true;
    });
  });
}
