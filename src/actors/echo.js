// Zarya, the first keeper: a nine-tailed fox made of light. A translucent Hero with the
// same small interface the story and the camera expect from a creature.
import * as THREE from 'three';
import { TAU, rand, elasticOut, clamp } from '../core/math.js';
import { Hero } from './hero.js';
import { SHAPE } from '../gfx/textures.js';

export class Echo {
  constructor(scene, vfx, size = 1.9) {
    this.vfx = vfx;
    this.size = size;
    this.hero = new Hero(scene, vfx, 'zarya', { size, tails: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
    this.hero.aura = new THREE.Color(0.06, 0.035, 0.01);
    this.hero.setElement('light');
    this.hero.ground.material.opacity = 0.7;
    this.hero.glow = 0.55;
    for (const o of [this.hero.root, this.hero.tail]) o.traverse((m) => {
      if (!m.material?.isMeshStandardMaterial) return;
      m.material.transparent = true;
      m.material.opacity = 0.82;
      m.castShadow = false;
    });
    this.face = this.hero.face;
    this.talking = false;
    this.flying = false;
    this.spawnT = 0;
    this.top = 1.55 * size;
    this.radius = 0.7 * size;
  }

  get pos() { return this.hero.position; }

  update(dt, time) {
    const h = this.hero;
    this.spawnT += dt;
    if (!this.flying) {
      const mood = h.face.mood;
      h.setState('talk');
      h.face.mood = mood;
      h.talking = this.talking;
    }
    h.root.scale.setScalar(this.size * Math.max(0.01, elasticOut(clamp(this.spawnT / 0.8, 0, 1))));
    h.update(dt, time);
    // Motes of light drifting off the ghost.
    for (let i = 0; i < 2; i++) {
      if (Math.random() > dt * 22) continue;
      const a = rand(0, TAU), r = rand(0.2, 0.8) * this.size;
      this.vfx.add.emit({ x: h.position.x + Math.cos(a) * r, y: rand(0.1, 1.4) * this.size, z: h.position.z + Math.sin(a) * r * 0.5, vy: rand(0.4, 1.4), life: rand(0.8, 1.6), s0: rand(0.08, 0.2), s1: 0.01, color: Math.random() < 0.5 ? 0xfff0b0 : 0xffc878, boost: 2.6, shape: SHAPE.glint });
    }
  }

  dispose() { this.hero.dispose(); }
}
