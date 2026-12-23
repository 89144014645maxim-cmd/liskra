// The victory treasure chest.
import * as THREE from 'three';
import { clamp, Spring } from '../core/math.js';

export class Chest {
  constructor(scene) {
    this.scene = scene;
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a4a22, roughness: 0.55 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc84a, metalness: 0.9, roughness: 0.22, emissive: 0x4a2a00 });
    const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    add(g, new THREE.BoxGeometry(1.3, 0.66, 0.86), wood, 0, 0.33, 0);
    for (const x of [-0.56, 0, 0.56]) add(g, new THREE.BoxGeometry(0.12, 0.7, 0.9), gold, x, 0.33, 0);
    // A rim, not a slab: the treasure has to show when the lid swings back.
    for (const z of [-0.43, 0.43]) add(g, new THREE.BoxGeometry(1.34, 0.09, 0.07), gold, 0, 0.66, z);
    for (const x of [-0.64, 0.64]) add(g, new THREE.BoxGeometry(0.07, 0.09, 0.9), gold, x, 0.66, 0);
    const coin = new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14);
    const hoard = new THREE.InstancedMesh(coin, gold, 70), o = new THREE.Object3D();
    for (let i = 0; i < 70; i++) {
      // Heaped highest in the middle.
      const x = Math.sin(i * 12.9898) * 0.5, z = Math.sin(i * 78.233) * 0.3;
      o.position.set(x, 0.66 + Math.max(0, 0.2 * (1 - (x / 0.55) ** 2 - (z / 0.36) ** 2)) + (i % 5) * 0.012, z);
      o.rotation.set(Math.sin(i * 3.1) * 0.6, i, Math.sin(i * 5.7) * 0.6);
      o.updateMatrix();
      hoard.setMatrixAt(i, o.matrix);
    }
    hoard.visible = false;
    g.add(hoard);
    this.hoard = hoard;
    const jewel = new THREE.OctahedronGeometry(0.11);
    for (const [x, z, color] of [[-0.3, 0.1, 0x4cc9ff], [0.28, -0.06, 0x6aff9a], [0.04, 0.18, 0xff5aa0]]) {
      add(hoard, jewel, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.15 }), x, 0.9, z);
    }
    this.lid = new THREE.Group();
    this.lid.position.set(0, 0.68, -0.43);
    const dome = new THREE.CylinderGeometry(0.43, 0.43, 1.3, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    add(this.lid, dome, wood, 0, 0, 0.43);
    // The underside, seen once the lid is open: red velvet.
    const velvet = new THREE.MeshStandardMaterial({ color: 0xa01c44, roughness: 0.9, emissive: 0x3a0414 });
    add(this.lid, new THREE.PlaneGeometry(1.3, 0.86).rotateX(Math.PI / 2), velvet, 0, 0.002, 0.43);
    for (const x of [-0.56, 0, 0.56]) add(this.lid, new THREE.TorusGeometry(0.44, 0.05, 8, 24, Math.PI).rotateY(Math.PI / 2), gold, x, 0, 0.43);
    add(this.lid, new THREE.OctahedronGeometry(0.12), new THREE.MeshStandardMaterial({ color: 0xff5aa0, emissive: 0xd01870, emissiveIntensity: 1.6 }), 0, 0.06, 0.9);
    this.glow = add(g, new THREE.PlaneGeometry(1.2, 0.76).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb830).multiplyScalar(1.5) }), 0, 0.665, 0);
    this.glow.visible = false;
    g.add(this.lid);
    g.scale.setScalar(1.35);
    scene.add(g);
    this.group = g;
    this.t = 0;
    this.open = -1;
    this.drop = 0;
    this.sq = new Spring(1, 240, 9);
  }

  get position() { return this.group.position; }

  update(dt) {
    this.t += dt;
    const fall = clamp(this.t / 0.55, 0, 1);
    this.group.position.y = 6 * (1 - fall * fall);
    if (fall >= 1 && !this.drop) { this.drop = 1; this.sq.x = 0.6; this.onLand?.(); }
    const s = clamp(this.sq.update(dt), 0.5, 1.6), k = 1.35;
    this.group.scale.set(k / Math.sqrt(s), k * s, k / Math.sqrt(s));
    if (this.open < 0) {
      // Something inside wants out.
      const burst = Math.max(0, Math.sin(this.t * 3.2)) ** 6;
      this.group.rotation.z = Math.sin(this.t * 34) * 0.08 * burst;
      this.lid.rotation.x = -Math.abs(Math.sin(this.t * 34)) * 0.09 * burst;
    } else {
      this.open += dt;
      this.group.rotation.z = 0;
      const o = clamp(this.open / 0.4, 0, 1);
      this.lid.rotation.x = -1.95 * o - Math.sin(this.open * 14) * 0.22 * Math.exp(-this.open * 4);
      this.glow.visible = true;
      this.hoard.visible = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  }
}
