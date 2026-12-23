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
    add(g, new THREE.BoxGeometry(1.34, 0.08, 0.9), gold, 0, 0.66, 0);
    this.lid = new THREE.Group();
    this.lid.position.set(0, 0.68, -0.43);
    const dome = new THREE.CylinderGeometry(0.43, 0.43, 1.3, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    add(this.lid, dome, wood, 0, 0, 0.43);
    for (const x of [-0.56, 0, 0.56]) add(this.lid, new THREE.TorusGeometry(0.44, 0.05, 8, 24, Math.PI).rotateY(Math.PI / 2), gold, x, 0, 0.43);
    add(this.lid, new THREE.OctahedronGeometry(0.12), new THREE.MeshStandardMaterial({ color: 0xff5aa0, emissive: 0xd01870, emissiveIntensity: 1.6 }), 0, 0.06, 0.9);
    this.glow = add(g, new THREE.PlaneGeometry(1.14, 0.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe08a).multiplyScalar(2.5) }), 0, 0.64, 0);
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
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  }
}
