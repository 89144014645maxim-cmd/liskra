// Liskra: a fluffy fox spark. Rig with squash & stretch, spring ears, physical tail,
// painted face and a lantern charm. Also reused (dark palette, huge) for the Gloom.
import * as THREE from 'three';
import { TAU, rand, clamp, damp, Spring, lerp } from '../core/math.js';
import { Face, facePatch } from './face.js';
import { paint, furMesh } from './fur.js';
import { SHAPE, glowTexture, blobShadow } from '../gfx/textures.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { TAILS } from '../game/meta.js';
import { makeHat } from './hats.js';
import { flames } from '../gfx/flame.js';
import { FoxActor, DANCES } from './foxActs.js';
import { sfx } from '../core/audio.js';

export const SKINS = {
  spark: { fur: 0xff7518, light: 0xfff0d6, dark: 0x5a2410, inner: 0xff9eae, irisB: '#e8871f', lid: '#f07a22', brow: '#8a3a12', price: 0, rim: 0xffd09a },
  snow: { fur: 0xdfeeff, light: 0xffffff, dark: 0x5872b8, inner: 0xffb6d5, irisB: '#3bb8ff', lid: '#d5e6ff', brow: '#5b76b8', price: 900, rim: 0x9fd8ff },
  sakura: { fur: 0xff86b4, light: 0xfff2f6, dark: 0x8a2458, inner: 0xffd0e0, irisB: '#e0468c', lid: '#f984b0', brow: '#9c2e66', price: 1800, rim: 0xffd6ea },
  night: { fur: 0x3a3080, light: 0xb9b2ff, dark: 0x16102e, inner: 0x7a5cff, irisB: '#7a6cff', lid: '#44388c', brow: '#c9c0ff', price: 3200, rim: 0x8f7dff },
  gold: { fur: 0xffc21a, light: 0xfff8d0, dark: 0x8a4a00, inner: 0xff9a5a, irisB: '#ff9d00', lid: '#ffbc1a', brow: '#8a4a00', price: 6000, rim: 0xfff0a0 },
  zarya: { fur: 0xf2a048, light: 0xffe8c0, dark: 0xa04a26, inner: 0xffc890, irisB: '#ffc44a', lid: '#f0a858', brow: '#8a4a20', price: 0, rim: 0xffe08a },
  // The season trail's prize: northern lights.
  aurora: { fur: 0x2fd8b4, light: 0xeafff6, dark: 0x3a2a86, inner: 0xc89aff, irisB: '#9a5aff', lid: '#38d0b0', brow: '#1c7a70', price: 0, rim: 0x9affd8 },
  gloom: { fur: 0x22103a, light: 0x3b1c60, dark: 0x090312, inner: 0x8a2cff, irisB: '#c040ff', lid: '#2a1446', brow: '#b77bff', price: 0, rim: 0x9b3cff },
};

const deformHead = (v) => {
  const low = clamp((-v.y + 0.12) / 0.45, 0, 1);
  const side = clamp((Math.abs(v.x) - 0.18) / 0.3, 0, 1);
  v.x *= 1.1 + low * side * 0.2;           // chubby cheek tufts
  v.y *= 0.93;
  v.z *= 0.98 + clamp(-v.y, 0, 0.3) * 0.12 * (1 - side);
};

function deform(geo, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}

const TAIL_RINGS = 22, TAIL_SEG = 16;

export class Hero {
  constructor(scene, vfx, skinId = 'spark', { size = 1.66, gloom = false, tails = [0], hat = '' } = {}) {
    this.tails = tails;
    this.scene = scene;
    this.vfx = vfx;
    this.size = size;
    this.gloom = gloom;
    this.element = 'fire';
    this.state = 'idle';
    this.stateT = 0;
    this.vel = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.pull = 0;

    this.root = new THREE.Group();               // world position
    this.stretch = new THREE.Group();            // stretch along motion
    this.unstretch = new THREE.Group();
    this.spin = new THREE.Group();               // yaw, lean, flips
    this.squash = new THREE.Group();             // squash & stretch from the feet
    this.model = new THREE.Group();
    this.root.add(this.stretch); this.stretch.add(this.unstretch); this.unstretch.add(this.spin);
    this.spin.add(this.squash); this.squash.add(this.model);
    this.root.scale.setScalar(size);
    scene.add(this.root);
    // Contact shadow and a pool of element light under the paws.
    if (!gloom) {
      this.root.add(blobShadow(0.7, 0.64));
      this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glowTexture(), color: ELEMENTS.fire.mid, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.ground.position.y = 0.045;
      this.ground.renderOrder = 2;
      this.root.add(this.ground);
    }

    this.sq = new Spring(1, 260, 13);
    this.yaw = new Spring(0, 90, 15);
    this.leanX = new Spring(0, 130, 13);
    this.leanZ = new Spring(0, 130, 13);
    this.hop = new Spring(0, 170, 12);
    this.ears = [new Spring(0, 150, 9), new Spring(0, 150, 9)];
    this.headTilt = new Spring(0, 70, 10);
    this.flip = 0;
    this.twirl = 0;
    this.lookUp = -0.3;            // head pitch towards the camera
    this.idleT = rand(1.5, 3);
    this.bored = 0;
    this.scared = false;
    this.aura = null;               // constant glow for ghostly foxes
    this.actor = new FoxActor(this);
    this.phase = rand(0, 10);
    this.prevPos = new THREE.Vector3();
    this.build(SKINS[skinId] || SKINS.spark);
    this.hat = null;
    this.setHat(hat);
  }

  setHat(id) {
    if (this.hat) {
      this.head.remove(this.hat);
      this.hat.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });   // star texture is shared
    }
    this.hat = makeHat(id);
    if (this.hat) this.head.add(this.hat);
    this.tufts.forEach((n) => { n.visible = !this.hat; });   // the forelock hides under a hat
  }

  build(skin) {
    this.skin = skin;
    const c = (hex) => new THREE.Color(hex);
    const fur = c(skin.fur), light = c(skin.light), dark = c(skin.dark), inner = c(skin.inner);
    const sm = THREE.MathUtils.smoothstep;
    const furOpts = { rim: skin.rim, density: 46 };

    // Head
    const headGeo = deform(new THREE.SphereGeometry(0.5, 56, 44), deformHead);
    paint(headGeo, (out, v) => {
      // Cream muzzle and cheeks under an orange forehead with a soft widow's peak.
      const line = 0.02 - Math.abs(v.x) * 0.02 - Math.exp(-(v.x * v.x) * 60) * 0.07 + Math.exp(-(((Math.abs(v.x) - 0.2) ** 2)) * 40) * 0.1;
      const m = sm(v.z, -0.05, 0.2) * (1 - sm(v.y, line - 0.05, line + 0.04));
      out.copy(fur).lerp(light, m);
    }, (v) => (v.z > 0.22 && v.y < 0.3 && v.y > -0.36 && Math.abs(v.x) < 0.4 ? 0.1 : v.y < -0.1 ? 1.25 : 1));
    this.head = new THREE.Group();
    this.head.position.set(0, 0.92, 0.04);
    this.headSkin = furMesh(headGeo, { ...furOpts, length: 0.085 });
    this.head.add(this.headSkin);

    this.face = new Face({ lid: skin.lid, brow: skin.brow, irisB: skin.irisB, ...(this.gloom ? { glow: '#e5a0ff', brow: null, cheek: null, nose: '#000', line: '#c87bff', teeth: true } : {}) });
    this.head.add(facePatch(this.face, 0.517, deformHead));

    // Ears
    const earGeo = new THREE.ConeGeometry(0.21, 0.56, 28, 14, false).translate(0, 0.28, 0);
    deform(earGeo, (v) => {
      v.z *= 0.46;
      v.x *= 1 + Math.sin(clamp(v.y / 0.56, 0, 1) * Math.PI) * 0.25;
      v.z -= Math.sin(clamp(v.y / 0.56, 0, 1) * Math.PI) * 0.03;
    });
    paint(earGeo, (out, v, n) => {
      const t = v.y / 0.56;
      out.copy(fur);
      if (n.z > 0.45) out.lerp(inner, (1 - sm(Math.abs(v.x), 0.06, 0.13)) * (1 - sm(t, 0.55, 0.75)));
      out.lerp(dark, sm(t, 0.66, 0.84));
    }, (v, n) => (n.z > 0.45 && Math.abs(v.x) < 0.09 ? 0.25 : 0.9));
    this.earPivots = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 0.3, -0.04);
      pivot.rotation.z = -side * 0.42;
      const ear = furMesh(earGeo, { ...furOpts, length: 0.045, density: 52 });
      ear.rotation.y = side * 0.25;
      pivot.add(ear);
      this.head.add(pivot);
      return pivot;
    });

    // Forelock: three curled tufts.
    const tuftGeo = new THREE.ConeGeometry(0.075, 0.27, 14, 6).translate(0, 0.135, 0);
    deform(tuftGeo, (v) => { v.z += v.y * v.y * 1.6; v.z *= 0.8; });
    paint(tuftGeo, (out, v) => out.copy(fur).lerp(light, sm(v.y, 0.05, 0.25)));
    this.tufts = [[-0.09, 0.43, 0.12, 0.45], [0.02, 0.47, 0.13, -0.05], [0.12, 0.42, 0.11, -0.55]].map(([x, y, z, rz]) => {
      const tuft = furMesh(tuftGeo, { ...furOpts, length: 0.035 });
      tuft.position.set(x, y, z);
      tuft.rotation.z = rz;
      this.head.add(tuft);
      return tuft;
    });

    // Whiskers
    const wm = new THREE.LineBasicMaterial({ color: light, transparent: true, opacity: 0.75 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const pts = [new THREE.Vector3(side * 0.34, -0.14 - i * 0.07, 0.42), new THREE.Vector3(side * 0.56, -0.12 - i * 0.1, 0.44), new THREE.Vector3(side * 0.74, -0.15 - i * 0.13, 0.36)];
        this.head.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts).getPoints(10)), wm));
      }
    }

    // Body
    const bodyGeo = deform(new THREE.SphereGeometry(0.34, 40, 32), (v) => {
      const t = clamp(-v.y / 0.34, 0, 1);
      v.x *= 1 + t * 0.12; v.z *= 0.95 + t * 0.1; v.y *= 0.98;
    });
    paint(bodyGeo, (out, v) => {
      const belly = sm(v.z, 0.1, 0.24) * (1 - sm(Math.hypot(v.x, v.y * 0.8), 0.14, 0.24));
      out.copy(fur).lerp(light, belly);
    });
    this.body = furMesh(bodyGeo, { ...furOpts, length: 0.075 });
    this.body.position.set(0, 0.38, 0);

    // Paws
    const pawGeo = deform(new THREE.SphereGeometry(0.115, 24, 18), (v) => { v.y *= 0.82; v.z *= 1.22; });
    paint(pawGeo, (out, v) => out.copy(dark).lerp(fur, sm(v.y, 0.02, 0.08)));
    const paw = (x, y, z) => {
      const m = furMesh(pawGeo, { ...furOpts, length: 0.028, density: 56 });
      m.position.set(x, y, z);
      m.userData.base = m.position.clone();
      this.model.add(m);
      return m;
    };
    this.paws = [paw(-0.27, 0.42, 0.22), paw(0.27, 0.42, 0.22), paw(-0.2, 0.09, 0.12), paw(0.2, 0.09, 0.12)];

    // Collar with a lantern charm that glows with the current element.
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 12, 40), new THREE.MeshStandardMaterial({ color: 0x1f8f9c, roughness: 0.55 }));
    collar.position.set(0, 0.57, 0.04);
    collar.rotation.x = Math.PI / 2 + 0.16;
    this.charm = new THREE.Group();
    this.charm.position.set(0, 0.47, 0.42);
    this.gemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff8a2a, emissiveIntensity: 2.4, roughness: 0.15 });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), this.gemMat);
    gem.scale.y = 1.25;
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc44d, metalness: 0.85, roughness: 0.28, emissive: 0x4a2c00 });
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.05, 8), gold);
    cap.position.y = 0.115;
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20), gold);
    rimRing.rotation.x = Math.PI / 2;
    this.charm.add(gem, cap, rimRing);

    this.model.add(this.head, this.body, collar, this.charm);
    this.buildTail(fur, light, furOpts);
    this.buildFan(fur, light, furOpts);

    this.furs = [];
    this.root.traverse((o) => o.userData.fur && this.furs.push(o.userData.fur));
    this.furs.push(this.tail.userData.fur);
  }

  buildTail(fur, light, furOpts) {
    const count = (TAIL_RINGS + 1) * (TAIL_SEG + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const colors = new Float32Array(count * 3), aFur = new Float32Array(count), seed = new Float32Array(count * 3);
    const idx = [], col = new THREE.Color();
    for (let i = 0; i <= TAIL_RINGS; i++) {
      const t = i / TAIL_RINGS;
      for (let j = 0; j <= TAIL_SEG; j++) {
        const k = i * (TAIL_SEG + 1) + j, a = (j / TAIL_SEG) * TAU;
        col.copy(fur).lerp(light, THREE.MathUtils.smoothstep(t + Math.sin(a * 6) * 0.035, 0.66, 0.72));
        colors[k * 3] = col.r; colors[k * 3 + 1] = col.g; colors[k * 3 + 2] = col.b;
        aFur[k] = 0.5 + Math.sin(t * Math.PI) * 1.1;
        seed[k * 3] = Math.cos(a) * 0.2; seed[k * 3 + 1] = Math.sin(a) * 0.2; seed[k * 3 + 2] = t * 1.1;
        if (i < TAIL_RINGS && j < TAIL_SEG) idx.push(k, k + 1, k + TAIL_SEG + 1, k + 1, k + TAIL_SEG + 2, k + TAIL_SEG + 1);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('aFur', new THREE.BufferAttribute(aFur, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setIndex(idx);
    this.tail = furMesh(g, { ...furOpts, length: 0.085, density: 40 });
    this.tailGeo = g;
    this.scene.add(this.tail);                    // simulated in world space
    this.tailPts = [0, 1, 2, 3].map(() => new THREE.Vector3());
    this.tailVel = [0, 1, 2, 3].map(() => new THREE.Vector3());
    this.tailCurve = new THREE.CatmullRomCurve3(this.tailPts, false, 'catmullrom', 0.5);
    this.tailReady = false;
  }

  // Awakened tails spread behind the fox like a fan. They share one mesh shape and
  // swing on their own springs, so nine of them stay cheap.
  buildFan(fur, light, furOpts) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.45, -0.22), new THREE.Vector3(0.03, 1.02, -0.24), new THREE.Vector3(0.24, 1.44, -0.08)]);
    const rings = 14, seg = 12;
    const base = new THREE.TubeGeometry(curve, rings, 1, seg, false);
    const p = base.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    const along = new Float32Array(p.count);
    for (let i = 0; i <= rings; i++) {
      const u = i / rings, r = 0.055 + Math.sin(Math.min(1, u) ** 0.85 * Math.PI) * 0.135 + (i === rings ? -0.05 : 0);
      curve.getPointAt(u, c);
      for (let j = 0; j <= seg; j++) {
        const k = i * (seg + 1) + j;
        v.fromBufferAttribute(p, k).sub(c).normalize().multiplyScalar(r).add(c);
        p.setXYZ(k, v.x, v.y, v.z);
        along[k] = u;
      }
    }
    base.computeVertexNormals();
    this.fan = [];
    for (let n = 1; n < this.tails.length; n++) {
      const tip = new THREE.Color(this.gloom ? 0x9b3cff : ELEMENTS[TAILS[this.tails[n]].el].mid);
      const geo = base.clone();
      let k = 0;
      paint(geo, (out) => {
        const u = along[k++];
        out.copy(fur).lerp(light, THREE.MathUtils.smoothstep(u, 0.6, 0.72)).lerp(tip, THREE.MathUtils.smoothstep(u, 0.76, 0.95));
      }, (q) => 0.6 + Math.sin(clamp(q.y / 1.44, 0, 1) * Math.PI) * 0.8);
      const mesh = furMesh(geo, { ...furOpts, length: 0.06, density: 40 });
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.36, -0.26);
      pivot.add(mesh);
      this.model.add(pivot);
      // Fan out from the middle: left, right, left...
      const side = n % 2 ? -1 : 1, step = Math.ceil(n / 2);
      this.fan.push({ pivot, angle: side * (0.02 + step * 0.36), grow: 1, lag: new Spring(0, 60 + n * 9, 7), tip, n });
    }
    base.dispose();
  }

  updateFan(dt, t) {
    const flying = this.state === 'fly';
    const happy = this.state === 'victory' || this.state === 'cast';
    for (const f of this.fan) {
      f.lag.target = flying ? -1.35 : this.state === 'aim' ? -0.35 * this.pull : this.state === 'defeat' ? -1.2 : 0;
      const back = f.lag.update(dt);
      const wag = Math.sin(t * (happy ? 9 : 2.1) + f.n * 1.3) * (happy ? 0.16 : 0.07);
      f.pivot.rotation.set(back * 0.9 - (f.n % 3) * 0.06, 0, f.angle * (flying ? 0.55 : 1) + wag - this.leanZ.x * 0.5);
      f.pivot.scale.setScalar(Math.max(0.001, f.grow) * (1 - Math.abs(f.angle) * 0.06));
    }
  }

  setElement(el) {
    this.element = el;
    this.gemMat.emissive.set(ELEMENTS[el].mid);
    this.ground?.material.color.set(ELEMENTS[el].mid);
  }

  setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.stateT = 0;
    this.bored = 0;
    this.actor.stop();
    this.face.mood = {
      idle: 'idle', aim: 'focus', fly: 'wheee', victory: 'happy', defeat: 'sad', cast: 'determined', talk: 'idle',
    }[state] || 'idle';
    if (this.gloom && state !== 'defeat') this.face.mood = 'angry';
    if (state === 'fly') { this.flip = 1; this.sq.x = 1.45; this.sq.v = 0; }
    if (state === 'victory') {
      this.hop.kick(5);
      this.dance = Math.random() < 0.34 ? null : DANCES[Math.floor(Math.random() * DANCES.length)];
    }
  }

  // Touched by the player: a random cute answer (or a startled wake-up).
  pet() {
    if (this.gloom || (this.state !== 'idle' && this.state !== 'talk')) return false;
    this.bored = 0;
    this.idleT = rand(3, 5);
    this.actor.pet();
    return true;
  }

  bounce(strength = 1) {
    this.actor.stop();
    this.sq.x = 1 - 0.34 * strength;
    this.sq.v = 2;
    this.twirl = 1;
    this.ears.forEach((e) => e.kick(rand(5, 9) * strength));
    this.hat?.userData.kick?.();
  }

  hurt() {
    this.actor.stop();
    sfx.voice('ouch', 0.35);
    this.face.react('hurt', 0.9);
    this.sq.kick(-6);
    this.leanZ.kick(rand(-7, 7));
    this.leanX.kick(-6);
    this.flashT = 0.35;
  }

  cheer() { this.face.react('happy', 1.1); this.hop.kick(4.5); this.sq.kick(4); }

  get position() { return this.root.position; }

  setPosition(x, z) {
    this.root.position.set(x, 0, z);
    this.prevPos.copy(this.root.position);
    this.tailReady = false;
  }

  update(dt, time) {
    this.stateT += dt;
    const t = time + this.phase;
    const st = this.state;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const flying = st === 'fly';

    // Squash & stretch ----------------------------------------------------
    let sqTarget = 1, bodyBreath = 1 + Math.sin(t * 3.2) * 0.025;
    if (st === 'aim') sqTarget = 1 - this.pull * 0.22;
    if (st === 'defeat') sqTarget = 0.72;
    this.sq.target = sqTarget;
    // Idle antics and dances --------------------------------------------------
    if (st === 'idle' && !this.gloom) {
      this.idleT -= dt;
      this.bored += dt;
      if (this.scared) this.actor.stop();
      else if (this.bored > 24 && this.actor.act?.name !== 'sleep') this.actor.play('sleep');
      else if (!this.actor.act && this.idleT < 0) { this.actor.idle(); this.idleT = rand(4, 7); }
    }
    if (st === 'victory' && this.dance && !this.actor.act && this.stateT > 0.5) this.actor.play(this.dance);
    const pose = this.actor.update(dt);
    const sq = clamp(this.sq.update(dt) * pose.sq, 0.45, 1.7);
    this.squash.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));

    // Motion stretch along velocity
    const s = flying ? 1 + clamp(speed / 26, 0, 1) * 0.42 : 1;
    const dir = speed > 0.3 ? Math.atan2(this.vel.x, this.vel.z) : this.stretch.rotation.y;
    this.stretch.rotation.y = dir;
    this.unstretch.rotation.y = -dir;
    this.stretch.scale.set(1 / Math.sqrt(s), 1, s);

    // Facing: mostly towards the camera so the face stays readable.
    let yawT = Math.sin(t * 0.6) * 0.12, lx = 0, lz = 0;
    if (st === 'aim') { yawT = clamp(this.aim.x, -1, 1) * 0.8; lx = -this.aim.z * -0.22 * this.pull; lz = this.aim.x * 0.22 * this.pull; }
    if (flying) { yawT = clamp(this.vel.x * 0.09, -0.9, 0.9); lx = clamp(this.vel.z * 0.022, -0.4, 0.4); lz = clamp(-this.vel.x * 0.035, -0.55, 0.55); }
    this.yaw.target = yawT;
    this.leanX.target = lx;
    this.leanZ.target = lz;
    this.twirl = Math.max(0, this.twirl - dt * 2.6);
    this.flip = Math.max(0, this.flip - dt * 2.2);
    const twirlA = this.twirl > 0 ? (1 - this.twirl * this.twirl) * TAU : 0;
    const flipA = this.flip > 0 ? (1 - this.flip * this.flip) * TAU : 0;
    this.spin.position.y = 0.55 + pose.h;   // above the turning point, so flips stay airborne
    this.squash.position.y = -0.55;
    this.spin.rotation.set(this.leanX.update(dt) + flipA + pose.pitch, this.yaw.update(dt) + twirlA + pose.yaw, this.leanZ.update(dt) + pose.roll, 'YXZ');
    // Trembling when health is low.
    const shiver = this.scared && (st === 'idle' || st === 'aim') ? 1 : 0;
    this.spin.position.x = shiver * Math.sin(t * 46) * 0.018;
    if (shiver && Math.random() < dt * 2.5) {
      const q = this.root.position;
      this.vfx.add.emit({ x: q.x + (Math.random() < 0.5 ? -0.7 : 0.7) * this.size, y: 1.3 * this.size, z: q.z + 0.3, vy: -0.6, gravity: 2.5, life: 0.7, s0: 0.2 * this.size, s1: 0.1, color: 0x9fe0ff, boost: 1.4, shape: SHAPE.bubble });
    }

    // Hop / hover ----------------------------------------------------------
    this.hop.target = 0;
    let h = Math.max(0, this.hop.update(dt) * 0.3);
    if (st === 'victory' && !this.actor.act) {
      const c = (this.stateT % 0.8) / 0.8;
      h = Math.max(0, Math.sin(c * Math.PI)) * 0.75;
      if (c < dt / 0.8 + 0.01) { this.sq.kick(-3.5); if (Math.floor(this.stateT / 0.8) % 3 === 2) this.flip = 1; }
    }
    if (flying) h = 0.22 + Math.sin(this.stateT * 14) * 0.04;
    if (st === 'cast') h = Math.min(1.5, this.stateT * 2.4) + Math.sin(t * 9) * 0.05;

    // Face ------------------------------------------------------------------
    let lookX = Math.sin(t * 0.7) * 0.35, lookY = 0.1, headZ = Math.sin(t * 1.3) * 0.04, headX = this.lookUp;
    if (st === 'talk') this.face.talk = this.talking ? Math.abs(Math.sin(t * 13)) : 0;
    else this.face.talk = pose.talk ?? 0;
    if (st === 'aim') { lookX = this.aim.x; lookY = -this.aim.z * -0.6; headX = this.lookUp + 0.08 - this.pull * 0.1; }
    if (st === 'defeat') { headX = 0.12; headZ = 0.22; lookY = 0.7; }
    if (st === 'victory' || st === 'cast') { headX = this.lookUp - 0.12; lookY = -0.3; }
    if (shiver) { lookY = 0.4; headZ += Math.sin(t * 38) * 0.02; }
    lookX = pose.lookX ?? lookX;
    lookY = pose.lookY ?? lookY;

    this.face.look.x = lookX;
    this.face.look.y = lookY;
    this.face.update(dt);

    this.model.position.y = h;
    this.headTilt.target = 0;
    this.head.rotation.set(headX + pose.headX, pose.headY, headZ + pose.headZ + this.headTilt.update(dt), 'XYZ');
    this.head.position.y = 0.92 + Math.sin(t * 3.2 - 0.6) * 0.012;
    this.body.scale.set(1, bodyBreath, 1);

    // Ears
    let earBack = 0, earSpread = 0;
    if (flying) earBack = -0.85;
    if (st === 'aim') earBack = -0.55 * this.pull;
    if (st === 'defeat') { earBack = -0.5; earSpread = 0.75; }
    if (this.face.override === 'hurt') earSpread = 0.45;
    if (shiver) { earBack = -0.5; earSpread = 0.5; }
    earBack += pose.earBack;
    earSpread += pose.earSpread;
    this.earPivots.forEach((p, i) => {
      const side = i ? 1 : -1;
      this.ears[i].target = earBack + Math.sin(t * 2.1 + i * 2) * 0.05;
      p.rotation.x = this.ears[i].update(dt);
      p.rotation.z = -side * (0.42 + earSpread);
    });

    // Paws
    this.paws.forEach((p, i) => {
      const b = p.userData.base, side = i % 2 ? 1 : -1, front = i < 2;
      let x = b.x, y = b.y, z = b.z;
      if (flying) { x = b.x * 1.45; y = b.y + (front ? 0.14 : 0.05) + Math.sin(this.stateT * 18 + i) * 0.04; z = front ? 0.2 : -0.18; }
      else if (st === 'aim') { z = b.z + (front ? 0.1 : 0) * this.pull; x = b.x * (1 + this.pull * 0.35); }
      else if (st === 'victory' && front) { y = 0.72 + Math.sin(t * 16 + i * 3) * 0.08; x = side * 0.46; }
      else if (st === 'cast' && front) { y = 0.75; x = side * 0.48; }
      else if (st === 'talk' && i === 1 && this.talking) { y = b.y + 0.14 + Math.sin(t * 7) * 0.08; x = 0.38; }
      if (pose.paws[i]) [x, y, z] = pose.paws[i];
      p.position.x = damp(p.position.x, x, 16, dt);
      p.position.y = damp(p.position.y, y, 16, dt);
      p.position.z = damp(p.position.z, z, 16, dt);
    });

    if (this.ground) this.ground.material.opacity = (this.glow || 0.3) * (0.88 + Math.sin(t * 3.4) * 0.12);
    this.charm.rotation.z = -this.leanZ.x * 1.5 + Math.sin(t * 4) * 0.06;
    this.charm.rotation.y += dt * 1.4;

    this.hat?.userData.update?.(dt, t, speed, this.leanZ.x);
    this.updateFan(dt, t);
    this.updateFur(dt);
    this.updateTail(dt, t);
    this.prevPos.copy(this.root.position);
  }

  updateFur(dt) {
    // Fur lags behind movement and droops with gravity.
    const q = this._q || (this._q = new THREE.Quaternion());
    const sway = this._sway || (this._sway = new THREE.Vector3());
    this.head.getWorldQuaternion(q).invert();
    sway.copy(this.vel).multiplyScalar(-0.004);
    sway.y -= 0.022;
    sway.applyQuaternion(q);
    this.flashT = Math.max(0, (this.flashT || 0) - dt);
    for (const u of this.furs) {
      u.uSway.value.copy(sway);
      u.uTint.value.setRGB(this.flashT * 2.4, this.flashT * 0.2, this.flashT * 0.2);
      if (this.aura) u.uTint.value.add(this.aura);
    }
  }

  updateTail(dt, t) {
    this.root.updateMatrixWorld(true);
    const m = this.model.matrixWorld;
    const happy = this.state === 'victory' || this.face.override === 'happy';
    const wag = Math.sin(t * (happy ? 14 : 2.3)) * (happy ? 0.32 : 0.16);
    const flying = this.state === 'fly';
    const rest = flying
      ? [[0, 0.3, -0.28], [0, 0.36, -0.68], [0, 0.42, -1.02], [0, 0.5, -1.32]]
      : [[0.1, 0.22, -0.24], [0.52 + wag * 0.3, 0.2, -0.42], [0.88 + wag * 0.8, 0.55, -0.34], [0.8 + wag * 1.2, 1.0, -0.2]];
    const p = this._tp || (this._tp = new THREE.Vector3());
    for (let i = 0; i < 4; i++) {
      p.set(...rest[i]).applyMatrix4(m);
      if (i === 0 || !this.tailReady) { this.tailPts[i].copy(p); this.tailVel[i].set(0, 0, 0); continue; }
      const k = 150 - i * 28, d = 13 - i * 1.6;
      let left = Math.min(dt, 0.05);
      while (left > 0) {
        const h = Math.min(left, 1 / 120);
        this.tailVel[i].x += ((p.x - this.tailPts[i].x) * k - this.tailVel[i].x * d) * h;
        this.tailVel[i].y += ((p.y - this.tailPts[i].y) * k - this.tailVel[i].y * d) * h;
        this.tailVel[i].z += ((p.z - this.tailPts[i].z) * k - this.tailVel[i].z * d) * h;
        this.tailPts[i].addScaledVector(this.tailVel[i], h);
        left -= h;
      }
      // Keep segments from stretching apart.
      const max = 0.5 * this.size;
      p.subVectors(this.tailPts[i], this.tailPts[i - 1]);
      if (p.length() > max) this.tailPts[i].copy(this.tailPts[i - 1]).add(p.setLength(max));
    }
    this.tailReady = true;

    const pos = this.tailGeo.attributes.position, nor = this.tailGeo.attributes.normal;
    const c = this._c || (this._c = new THREE.Vector3());
    const tan = this._tan || (this._tan = new THREE.Vector3());
    const n1 = this._n1 || (this._n1 = new THREE.Vector3());
    const n2 = this._n2 || (this._n2 = new THREE.Vector3());
    n1.set(1, 0, 0).applyQuaternion(this.model.getWorldQuaternion(this._q2 || (this._q2 = new THREE.Quaternion())));
    for (let i = 0; i <= TAIL_RINGS; i++) {
      const u = i / TAIL_RINGS;
      this.tailCurve.getPoint(u, c);
      this.tailCurve.getTangent(u, tan);
      n1.addScaledVector(tan, -n1.dot(tan)).normalize();
      n2.crossVectors(tan, n1);
      const r = this.size * (0.07 + Math.sin(u ** 0.85 * Math.PI) * 0.19) * (i === TAIL_RINGS ? 0.05 : 1);
      for (let j = 0; j <= TAIL_SEG; j++) {
        const a = (j / TAIL_SEG) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const nx = n1.x * ca + n2.x * sa, ny = n1.y * ca + n2.y * sa, nz = n1.z * ca + n2.z * sa;
        const k = i * (TAIL_SEG + 1) + j;
        pos.setXYZ(k, c.x + nx * r, c.y + ny * r, c.z + nz * r);
        nor.setXYZ(k, nx, ny, nz);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.tail.userData.fur.uFurLen.value = 0.085 * this.size;

    // Living flame on the tail tip.
    this.flameT = (this.flameT || 0) + dt;
    const el = ELEMENTS[this.gloom ? 'gloom' : this.element];
    const tip = this.tailPts[3];
    // One continuous tongue of fire on the tail, with loose sparks and licks around it.
    if (!this.tipFlame) {
      this.tipFlame = flames([{ x: 0, y: -0.06, z: 0, w: 0.34, h: 0.56 }], { gain: 1.35 });
      this.scene.add(this.tipFlame);
    }
    this.tipFlame.position.copy(tip);
    this.tipFlame.scale.setScalar(this.root.scale.x * (1 + Math.min(0.5, this.vel.length() * 0.02)));
    this.tipFlame.visible = this.tail.visible;
    const fu = this.tipFlame.material.uniforms;
    fu.uCore.value.set(el === ELEMENTS.fire ? 0xffd46a : el.core); fu.uMid.value.set(el.mid); fu.uDark.value.set(el.dark);
    while (this.flameT > 0.06) {
      this.flameT -= 0.06;
      const sc = this.size;
      this.vfx.add.emit({ x: tip.x + rand(-0.05, 0.05) * sc, y: tip.y + 0.06, z: tip.z + rand(-0.05, 0.05) * sc, vx: rand(-0.2, 0.2), vy: rand(0.6, 1.3) * sc, vz: rand(-0.2, 0.2), life: rand(0.22, 0.45), s0: rand(0.24, 0.36) * sc, s1: 0.03, color: Math.random() < 0.4 ? el.core : el.mid, boost: 1.7, shape: this.element === 'ice' ? SHAPE.glint : SHAPE.flame, rot: rand(-0.25, 0.25) });
      if (Math.random() < 0.18) this.vfx.add.emit({ x: tip.x, y: tip.y, z: tip.z, vx: rand(-0.8, 0.8), vy: rand(0.5, 2), vz: rand(-0.8, 0.8), life: rand(0.4, 0.9), s0: 0.09 * sc, s1: 0.01, color: el.mid, boost: 3, drag: 2, shape: SHAPE.glint });
    }
    this.vfx.add.emit({ x: tip.x, y: tip.y + 0.08, z: tip.z, life: dt * 1.6 + 0.02, s0: 0.75 * this.size, color: el.mid, alpha: 0.5, shape: SHAPE.glow });
  }

  setVisible(v) { this.root.visible = v; this.tail.visible = v; if (this.tipFlame) this.tipFlame.visible = v; }

  dispose() {
    this.actor.stop();
    for (const o of [this.root, this.tail, this.tipFlame].filter(Boolean)) {
      this.scene.remove(o);
      o.traverse((m) => { m.geometry?.dispose(); if (m.material) { if (!m.material.map?.userData.shared) m.material.map?.dispose(); m.material.dispose(); } });
    }
    this.face.texture.dispose();
  }
}
