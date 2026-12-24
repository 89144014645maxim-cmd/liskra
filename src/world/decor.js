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

// A toy workshop on holiday eve: towers of blocks, presents, turning cogs, a train and the clock.
export function toys({ add, group, std, r, spots, outside, sway, dz }) {
  const paints = [0xe8485a, 0x3a9ae8, 0xf0a830, 0x50b860, 0x9a68d8];
  const mats = paints.map((c) => std(c, { roughness: 0.4 }));
  const cream = std(0xfff4dc, { roughness: 0.5 });
  const gold = std(0xffc83a, { metalness: 0.85, roughness: 0.3, emissive: 0x3a2400 });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const cogShape = new THREE.Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU, rad = i % 4 < 2 ? 1 : 0.78;
    cogShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
  }
  cogShape.holes.push(new THREE.Path().absarc(0, 0, 0.3, 0, TAU, true));
  const cog = new THREE.ExtrudeGeometry(cogShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
  spots.forEach(([x, z], i) => {
    if (i % 3 === 0) {
      let y = 0;
      for (let k = 0; k < 2 + (i % 2); k++) {
        const s = 1 - k * 0.2;
        const m = add(cube, mats[(i + k) % 5], x, y + s / 2, z);
        m.scale.setScalar(s); m.rotation.y = (r() - 0.5) * 0.7;
        y += s;
      }
    } else if (i % 3 === 1) {
      const s = 0.8 + r() * 0.6;
      add(cube, mats[i % 5], x, s / 2, z).scale.setScalar(s);
      add(cube, cream, x, s / 2, z).scale.set(s * 1.03, s * 1.03, s * 0.18);
      add(cube, cream, x, s / 2, z).scale.set(s * 0.18, s * 1.04, s * 1.04);
      for (const side of [-1, 1]) add(new THREE.TorusGeometry(s * 0.16, s * 0.06, 8, 16), cream, x + side * s * 0.14, s * 1.1, z).rotation.z = side * 0.7;
    } else {
      const size = 0.7 + r() * 0.6;
      const m = add(cog, gold, x, size + 0.1, z);
      m.scale.setScalar(size);
      const dir = i % 2 ? 1 : -1;
      sway((t) => { m.rotation.z = t * 0.5 * dir; });
    }
  });
  const ball = new THREE.SphereGeometry(0.3, 20, 14);
  for (let i = 0; i < 22; i++) {
    const [x, z] = outside(0.7);
    add(ball, mats[i % 5], x, 0.22, z).scale.setScalar(0.5 + r() * 0.7);
  }
  // The clock tower, one minute short of midnight.
  const at = -12.5 - dz;
  add(cube, std(0x8a3a4a, { roughness: 0.7 }), 0, 2.4, at).scale.set(3, 4.8, 1.6);
  add(new THREE.ConeGeometry(2.5, 2, 4), std(0x2a6a7a, { roughness: 0.5 }), 0, 5.8, at).rotation.y = Math.PI / 4;
  const dial = painted(256, 256, (g) => {
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(128, 128, 124, 0, TAU); g.fill();
    g.strokeStyle = '#c8902a'; g.lineWidth = 12; g.stroke();
    g.fillStyle = '#3a2440';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.arc(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98, i % 3 ? 6 : 11, 0, TAU); g.fill(); }
    g.strokeStyle = '#3a2440'; g.lineCap = 'round';
    g.lineWidth = 13; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 62); g.stroke();
    g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(119, 42); g.stroke();
  });
  add(new THREE.CircleGeometry(1.25, 48), new THREE.MeshBasicMaterial({ map: dial, transparent: true }), 0, 3.4, at + 0.82, false);
  const pendulum = new THREE.Group();
  pendulum.position.set(0, 1.9, at + 0.9);
  const rod = add(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), gold, 0, -0.6, 0);
  const bob = add(new THREE.SphereGeometry(0.28, 20, 14), gold, 0, -1.25, 0);
  pendulum.add(rod, bob);
  group.add(pendulum);
  sway((t) => { pendulum.rotation.z = Math.sin(t * 2.2) * 0.45; });
  // A toy train on its way round behind the far wall.
  const track = -9.3 - dz;
  for (const s of [-0.22, 0.22]) add(cube, gold, 0, 0.06, track + s).scale.set(20, 0.06, 0.06);
  const cars = [0, 1, 2, 3].map((i) => {
    const car = new THREE.Group();
    car.add(add(cube, mats[i], 0, 0.55, 0));
    car.children[0].scale.set(1.05, i ? 0.55 : 0.8, 0.7);
    if (!i) car.add(add(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 14), gold, 0.3, 1.15, 0));
    else { const load = add(cube, mats[(i + 2) % 5], 0, 1, 0); load.scale.setScalar(0.38); load.rotation.y = i; car.add(load); }
    for (const [wx, wz] of [[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]]) car.add(add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 16).rotateX(Math.PI / 2), cream, wx, 0.2, wz));
    car.position.z = track;
    group.add(car);
    return car;
  });
  sway((t) => cars.forEach((car, i) => { car.position.x = ((t * 1.6 - i * 1.25 + 40) % 20) - 10; }));
  // Strings of party lights sagging between the posts.
  const bulb = new THREE.SphereGeometry(0.09, 10, 8);
  const glows = paints.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.9) }));
  for (let i = 0; i < 60; i++) {
    const u = (i % 20) / 19, z = -7.5 - dz - Math.floor(i / 20) * 1.6, x = -8 + u * 16;
    add(bulb, glows[i % 5], x, 3.1 - Math.sin(u * Math.PI * 4) ** 2 * 0.5 + Math.floor(i / 20) * 0.5, z, false);
  }
}

// The floor of a moonlit lagoon: corals, pearl shells, swaying weed, jellyfish, fish and light.
export function reef({ add, group, std, r, spots, outside, sway, dz }) {
  const paints = [0xff6a8a, 0xffa04a, 0xc86af0, 0x3ad8c8, 0xffd04a];
  const corals = paints.map((c) => std(c, { roughness: 0.55, emissive: new THREE.Color(c).multiplyScalar(0.22) }));
  const branch = new THREE.CylinderGeometry(0.07, 0.13, 1, 8).translate(0, 0.5, 0);
  const knob = new THREE.SphereGeometry(0.11, 12, 10);
  const brain = new THREE.IcosahedronGeometry(0.6, 2);
  const fan = new THREE.CircleGeometry(0.9, 24, 0, Math.PI);
  const limb = (x, y, z, tilt, turn, len, mat) => {
    const m = add(branch, mat, x, y, z);
    m.rotation.set(Math.cos(turn) * tilt, 0, Math.sin(turn) * tilt);
    m.scale.set(1, len, 1);
    const up = new THREE.Vector3(0, len, 0).applyEuler(m.rotation);
    return [x + up.x, y + up.y, z + up.z];
  };
  spots.forEach(([x, z], i) => {
    const mat = corals[i % 5];
    if (i % 3 === 0) {
      for (let k = 0; k < 4; k++) {
        const end = limb(x, 0, z, 0.35 + r() * 0.4, k * 1.7 + r(), 0.8 + r() * 0.8, mat);
        const tip = limb(end[0], end[1], end[2], 0.6 + r() * 0.4, k * 1.7 + 1.4, 0.45, mat);
        add(knob, mat, ...tip);
      }
    } else if (i % 3 === 1) {
      const m = add(brain, mat, x, 0.3, z);
      m.scale.set(0.8 + r() * 0.7, 0.6 + r() * 0.4, 0.8 + r() * 0.7);
      add(fan, std(paints[(i + 2) % 5], { side: THREE.DoubleSide, emissive: new THREE.Color(paints[(i + 2) % 5]).multiplyScalar(0.3), transparent: true, opacity: 0.85 }), x, 0.7, z - 0.2).scale.setScalar(0.9 + r() * 0.6);
    } else {
      const weed = std(0x2aa878, { roughness: 0.7, emissive: 0x0a3a28 });
      for (let k = 0; k < 5; k++) {
        const h = 1.2 + r() * 1.6;
        const m = add(new THREE.CylinderGeometry(0.02, 0.09, h, 6, 6).translate(0, h / 2, 0), weed, x + (r() - 0.5) * 0.9, 0, z + (r() - 0.5) * 0.9);
        sway((t) => { m.rotation.z = Math.sin(t * 1.3 + i + k) * 0.22; });
      }
    }
  });
  // Open shells, each cradling a pearl.
  const shell = std(0xffd8e8, { roughness: 0.3, side: THREE.DoubleSide, emissive: 0x4a2a3a });
  const half = new THREE.SphereGeometry(0.62, 24, 10, 0, TAU, 0, Math.PI / 2.6);
  for (let i = 0; i < 6; i++) {
    const [x, z] = outside(1.3);
    add(half, shell, x, 0.45, z).rotation.x = Math.PI;
    const lid = add(half, shell, x, 0.35, z - 0.35);
    lid.rotation.x = -1;
    add(new THREE.SphereGeometry(0.24, 20, 14), std(0xfff6ff, { roughness: 0.06, metalness: 0.3, emissive: 0x8a5aa0 }), x, 0.34, z);
  }
  // Glowing anemones and pebbles.
  const lamp = paints.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5) }));
  for (let i = 0; i < 40; i++) {
    const [x, z] = outside(0.6);
    add(knob, lamp[i % 5], x, 0.12, z, false).scale.setScalar(0.5 + r() * 0.9);
  }
  // Jellyfish drifting at the sides.
  const bell = new THREE.SphereGeometry(0.42, 24, 14, 0, TAU, 0, Math.PI / 2);
  const thread = new THREE.CylinderGeometry(0.018, 0.008, 0.8, 5).translate(0, -0.4, 0);
  [0xff8ae0, 0x7ae8ff, 0xc89aff, 0xff8ae0, 0x7ae8ff, 0xffd08a].forEach((c, i) => {
    const jelly = new THREE.Group();
    const skin = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.3), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    jelly.add(add(bell, skin, 0, 0, 0, false));
    for (let k = 0; k < 6; k++) jelly.add(add(thread, skin, Math.cos(k) * 0.26, 0, Math.sin(k) * 0.26, false));
    const side = i % 2 ? 1 : -1, x = side * (6.4 + r() * 1.2), z = -9 + i * 3, base = 1.6 + r() * 2;
    group.add(jelly);
    sway((t) => {
      const pulse = Math.sin(t * 2.2 + i * 1.3);
      jelly.position.set(x + Math.sin(t * 0.4 + i) * 0.6, base + Math.sin(t * 0.9 + i) * 0.5, z - dz * 0.3);
      jelly.scale.set(1 - pulse * 0.1, 1 + pulse * 0.16, 1 - pulse * 0.1);
    });
  });
  // Two shoals circling behind the far wall.
  const body = new THREE.SphereGeometry(0.16, 12, 10).scale(1.8, 1, 0.6);
  const tail = new THREE.ConeGeometry(0.14, 0.24, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3);
  for (let i = 0; i < 16; i++) {
    const fish = new THREE.Group();
    const mat = corals[(i < 8 ? 1 : 4)];
    fish.add(add(body, mat, 0, 0, 0, false), add(tail, mat, -0.38, 0, 0, false));
    group.add(fish);
    const school = i < 8 ? 0 : 1, k = i % 8;
    sway((t) => {
      const a = t * (school ? -0.45 : 0.55) + k * 0.28 + school * 3;
      fish.position.set(Math.cos(a) * (5.5 + (k % 3) * 0.4), 2.2 + school * 1.8 + Math.sin(a * 3 + k) * 0.25, -10.5 - dz + Math.sin(a) * 1.8);
      fish.rotation.y = -a - (school ? -1 : 1) * Math.PI / 2;
    });
  }
  // Shafts of moonlight falling through the water.
  const shaft = painted(32, 128, (g) => {
    const down = g.createLinearGradient(0, 0, 0, 128);
    down.addColorStop(0, 'rgba(255,255,255,0.9)'); down.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = down;
    for (let x = 0; x < 32; x++) { g.globalAlpha = Math.sin((x / 31) * Math.PI) ** 2; g.fillRect(x, 0, 1, 128); }
  });
  [[-5.5, -9], [-1.5, -12], [3, -10.5], [6, -8]].forEach(([x, z], i) => {
    const mat = new THREE.MeshBasicMaterial({ map: shaft, color: 0x9ae8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = add(new THREE.PlaneGeometry(1.9, 10), mat, x, 4.4, z - dz, false);
    beam.receiveShadow = false;
    beam.rotation.z = 0.28;
    sway((t) => { mat.opacity = 0.2 + Math.sin(t * 0.7 + i * 1.9) * 0.12; beam.position.x = x + Math.sin(t * 0.25 + i) * 0.7; });
  });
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
