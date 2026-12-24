// The natives of the three big islands. Each has a trick the body itself explains:
// sticky gum, a biscuit that loses limbs, a bell, a trickster, a wind-up mouse and a jack-in-the-box.
import * as THREE from 'three';
import { TAU, clamp, damp, rand, Spring } from '../core/math.js';
import { facePatch } from './face.js';

export function newFoes({ std, mesh, plush, gel, enemyFace, paws }) {
  const ball = (r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 24, 18), mat, x, y, z);
  const gold = () => std(0xffc83a, { metalness: 0.85, roughness: 0.25, emissive: 0x533000 });

  return {
    // The King of the Deep: a coral octopus under a shell crown, all curls and suckers.
    kraken(e) {
      const skin = plushy(plush, 0xc8489a, { length: 0.025, density: 60, rim: 0xff9ae0 });
      const soft = std(0xc8489a, { roughness: 0.4, emissive: 0x380828 });
      const sucker = std(0xffd0e8, { roughness: 0.35, emissive: 0x3a1a2a });
      const head = skin(new THREE.SphereGeometry(0.66, 48, 36));
      head.position.y = 1.02; head.scale.set(1.08, 1.12, 0.98);
      e.face = enemyFace({ size: 512, irisA: '#12041a', irisB: '#e0a020', lid: '#c8489a', brow: '#6a1a58', cheek: '#ff6a9a', eyeY: 196, eyeDx: 122, eyeRx: 66, eyeRy: 74, mouthY: 372, teeth: true });
      const face = facePatch(e.face, 0.695, null, 2, 1.6);
      face.position.y = 0.98; face.scale.set(1.08, 1.08, 0.98);
      const arms = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + TAU / 16, front = Math.sin(a) > 0;
        const curve = new THREE.CatmullRomCurve3([[0.3, 0.55, 0], [0.75, 0.2, 0], [1.15, 0.12, 0.05], [1.35, 0.35, 0.12], [1.2, 0.55, 0.16], [1.06, 0.42, 0.16]].map((p) => new THREE.Vector3(...p)));
        const geo = new THREE.TubeGeometry(curve, 40, 0.19, 12);
        // Thinner towards the tip.
        const pos = geo.attributes.position, c = new THREE.Vector3(), p = new THREE.Vector3();
        for (let s = 0; s <= 40; s++) {
          curve.getPointAt(s / 40, c);
          for (let r = 0; r <= 12; r++) {
            const j = s * 13 + r;
            p.fromBufferAttribute(pos, j).sub(c).multiplyScalar(1 - (s / 40) * 0.8).add(c);
            pos.setXYZ(j, p.x, p.y, p.z);
          }
        }
        geo.computeVertexNormals();
        const arm = new THREE.Group();
        arm.rotation.y = -a;
        arm.add(mesh(geo, soft));
        for (let k = 1; k < 6; k++) {
          curve.getPointAt(k / 7, c);
          arm.add(ball(0.06 * (1 - k / 9), sucker, c.x, c.y + 0.19 * (1 - (k / 7) * 0.8), c.z));
        }
        e.body.add(arm);
        arms.push({ arm, a, front });
      }
      const crown = new THREE.Group();
      crown.position.set(0, 1.76, 0);
      crown.add(mesh(new THREE.TorusGeometry(0.3, 0.06, 10, 32).rotateX(Math.PI / 2), gold()));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const tip = mesh(new THREE.ConeGeometry(0.075, 0.26, 10), gold(), Math.cos(a) * 0.3, 0.13, Math.sin(a) * 0.3);
        crown.add(tip, ball(0.055, std(0xfff4ff, { roughness: 0.08, metalness: 0.3, emissive: 0x6a3a7a }), Math.cos(a) * 0.3, 0.29, Math.sin(a) * 0.3));
      }
      e.body.add(head, face, crown);
      e.body.scale.setScalar(1.45);
      e.anim.push((t) => {
        arms.forEach(({ arm, a }, i) => { arm.rotation.y = -a + Math.sin(t * 2 + i * 1.7) * 0.16; arm.rotation.z = Math.sin(t * 2.6 + i) * 0.07; });
        head.scale.y = 1.12 + Math.sin(t * 2.4) * 0.04;
        crown.rotation.y = t * 0.5;
        crown.rotation.z = Math.sin(t * 1.6) * 0.08;
      });
      e.radius = 1.45; e.top = 3.2;
    },

    // Chewing gum with a sweet tooth: she blows bubbles until they burst over her own nose.
    gummy(e) {
      const skin = gel(0xff5cac, 0xffc8ea, 0.022, { roughness: 0.18, emissive: 0x3a0420 });
      const body = ball(0.46, skin, 0, 0.44, 0);
      body.scale.set(1.08, 0.95, 1);
      const puddle = mesh(new THREE.TorusGeometry(0.36, 0.13, 10, 36).rotateX(Math.PI / 2), skin, 0, 0.08, 0);
      puddle.scale.y = 0.6;
      const curl = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.04, 0.16, 0], [0.18, 0.22, 0], [0.22, 0.12, 0], [0.13, 0.09, 0]].map((p) => new THREE.Vector3(...p))), 30, 0.055, 8), skin, -0.02, 0.84, 0);
      e.face = enemyFace({ size: 512, irisA: '#2a0418', irisB: '#d8207a', lid: '#ff6ab8', brow: '#a81860', cheek: '#ff2a80', eyeY: 196, eyeDx: 120, eyeRx: 74, eyeRy: 84, mouthY: 384, teeth: false });
      const face = facePatch(e.face, 0.468, null, 2, 1.7);
      face.position.y = 0.44;
      face.scale.set(1.08, 0.95, 1);
      const bubble = ball(0.3, new THREE.MeshStandardMaterial({ color: 0xff9ad0, emissive: 0x80204a, transparent: true, opacity: 0.72, roughness: 0.08 }), 0, 0.26, 0.52);
      const shine = ball(0.06, new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.12, 0.12, 0.26);
      bubble.add(shine);
      const hands = [-1, 1].map((s) => ball(0.13, skin, s * 0.5, 0.34, 0.14));
      e.body.add(puddle, body, curl, face, bubble, ...hands);
      let puff = rand(0, 3), popped = false;
      e.anim.push((t, dt) => {
        skin.userData.uniforms.uTime.value = t;
        puff += dt || 0.016;
        const k = puff % 4.2;
        bubble.visible = k < 3.2;
        bubble.scale.setScalar(0.15 + Math.min(1, k / 3) * 1.05 + Math.sin(t * 9) * 0.02);
        if (k >= 3.2 && !popped) { popped = true; e.face.react('surprised', 0.7); e.sq.kick(-3); }
        if (k < 1) popped = false;
        hands.forEach((h, i) => { h.position.y = 0.34 + Math.sin(t * 3 + i * 2) * 0.05; });
      });
      e.radius = 0.54; e.top = 1.1;
    },

    // A gingerbread man. Every ram takes a bite out of him, and he takes it personally.
    ginger(e) {
      const dough = plushy(plush, 0xc8782c);
      const icing = std(0xfff6ea, { roughness: 0.4, emissive: 0x2a2620 });
      const body = dough(new THREE.SphereGeometry(0.32, 28, 20));
      body.position.y = 0.55; body.scale.set(1, 1.1, 0.7);
      const head = dough(new THREE.SphereGeometry(0.37, 32, 24));
      head.position.y = 1.08; head.scale.set(1.08, 1, 0.72);
      e.face = enemyFace({ size: 512, irisA: '#200c04', irisB: '#6a2a10', lid: '#c8782c', brow: '#fff6ea', cheek: '#ff6a7a', eyeY: 204, eyeDx: 112, eyeRx: 56, eyeRy: 66, mouthY: 358, teeth: true });
      const face = facePatch(e.face, 0.385, null, 1.9, 1.6);
      face.position.y = 1.08; face.scale.set(1.08, 1, 0.76);
      const limb = (x, y, angle, long) => {
        const g = new THREE.Group();
        g.position.set(x, y, 0);
        g.rotation.z = angle;
        const flesh = dough(new THREE.CapsuleGeometry(0.11, long, 6, 14));
        flesh.position.y = -long / 2 - 0.06;
        const cuff = mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 20).rotateX(Math.PI / 2), icing, 0, -long - 0.02, 0);
        g.add(flesh, cuff);
        e.body.add(g);
        return g;
      };
      const arms = [limb(-0.26, 0.74, -1.15, 0.26), limb(0.26, 0.74, 1.15, 0.26)];
      limb(-0.15, 0.36, -0.16, 0.18); limb(0.15, 0.36, 0.16, 0.18);
      const buttons = [0xff3a5a, 0x3ac86a, 0x3a8aff].map((c, i) => ball(0.055, std(c, { roughness: 0.15, emissive: c, emissiveIntensity: 0.25 }), 0, 0.68 - i * 0.14, 0.25));
      const zig = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
        const a = -1.3 + (i / 12) * 2.6;
        return new THREE.Vector3(Math.sin(a) * 0.39, 1.31 + (i % 2) * 0.07, Math.cos(a) * 0.25);
      })), 60, 0.028, 6);
      const hat = new THREE.Group();
      hat.position.set(0.16, 1.44, 0);
      hat.add(ball(0.13, std(0xff3a5a, { roughness: 0.12, emissive: 0x500010 }), 0, 0, 0), ball(0.04, icing, -0.04, 0.09, 0.08));
      e.body.add(body, head, face, mesh(zig, icing), hat, ...buttons);
      // What a bite takes: an arm, the other arm, then the sweet off his head.
      const parts = [arms[0], arms[1], hat];
      e.bites = 0;
      e.bite = () => { const part = parts[e.bites++]; if (part) part.visible = false; e.face.react('angry', 1.4); e.sq.kick(4); };
      e.anim.push((t) => {
        arms[0].rotation.z = -1.15 - Math.sin(t * 5) * 0.35;
        arms[1].rotation.z = 1.15 + Math.sin(t * 5 + 1.6) * 0.35;
      });
      e.radius = 0.5; e.top = 1.55;
    },

    // A frost bell in earmuffs. Ring him and everyone nearby gets an earful.
    bell(e) {
      const metal = new THREE.MeshStandardMaterial({ color: 0x8ad0ff, metalness: 0.65, roughness: 0.2, emissive: 0x0a3060, side: THREE.DoubleSide });
      const profile = [[0.56, 0], [0.52, 0.06], [0.44, 0.16], [0.39, 0.34], [0.37, 0.56], [0.33, 0.76], [0.22, 0.9], [0.001, 0.95]].map(([x, y]) => new THREE.Vector2(x, y));
      const swing = new THREE.Group();
      swing.position.y = 1.05;
      const hang = new THREE.Group();
      hang.position.y = -0.92;
      hang.add(mesh(new THREE.LatheGeometry(profile, 40), metal));
      hang.add(mesh(new THREE.TorusGeometry(0.53, 0.045, 8, 48).rotateX(Math.PI / 2), gold(), 0, 0.04, 0));
      e.face = enemyFace({ size: 512, irisA: '#04102a', irisB: '#1a6ad0', lid: '#8ad0ff', brow: '#1a4a90', cheek: '#ff8ac0', eyeY: 200, eyeDx: 110, eyeRx: 54, eyeRy: 62, mouthY: 368 });
      const face = facePatch(e.face, 0.41, (v) => { const k = 0.41 / Math.hypot(v.x, v.z); v.x *= k; v.z *= k; }, 1.9, 1.5);
      face.position.y = 0.46;
      hang.add(face);
      const fluff = plushy(plush, 0xff5a7a, { length: 0.08, density: 34 });
      for (const s of [-1, 1]) {
        const muff = fluff(new THREE.SphereGeometry(0.14, 22, 16));
        muff.position.set(s * 0.39, 0.66, 0);
        muff.scale.set(0.7, 1, 1);
        hang.add(muff);
      }
      hang.add(mesh(new THREE.TorusGeometry(0.39, 0.03, 8, 32, Math.PI), std(0x2a2a50), 0, 0.66, 0));
      hang.add(mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 20), gold(), 0, 1.02, 0));
      swing.add(hang);
      const clapper = ball(0.12, gold(), 0, 0.14, 0.1);
      e.body.add(swing, clapper);
      paws(e, 0x8ad0ff, 0.24, 0.34);
      const bounce = new Spring(0, 90, 3.2);
      e.ring = () => { bounce.v += 9; e.face.react('wheee', 1.2); };
      e.anim.push((t, dt) => {
        swing.rotation.z = Math.sin(t * 1.8) * 0.07 + bounce.update(dt || 0.016) * 0.45;
        clapper.position.x = -swing.rotation.z * 0.9;
      });
      e.radius = 0.58; e.top = 1.3;
    },

    // An arctic fox cub who thinks the first ram of every turn is a game of tag.
    tease(e) {
      const snow = plushy(plush, 0xe8f2ff, { length: 0.075, density: 44, rim: 0xa8d8ff });
      const body = snow(new THREE.SphereGeometry(0.3, 28, 20));
      body.position.set(0, 0.36, -0.08);
      const head = snow(new THREE.SphereGeometry(0.36, 32, 24));
      head.position.set(0, 0.8, 0.06); head.scale.set(1.12, 0.96, 0.96);
      e.face = enemyFace({ size: 512, irisA: '#04142a', irisB: '#3ac8e8', lid: '#e8f2ff', brow: '#8aa8c8', cheek: '#ff8aa8', eyeY: 196, eyeDx: 116, eyeRx: 68, eyeRy: 76, mouthY: 380 });
      const face = facePatch(e.face, 0.41, null, 2, 1.65);
      face.position.set(0, 0.8, 0.06); face.scale.set(1.08, 0.96, 0.96);
      const nose = ball(0.055, std(0x2a2a48, { roughness: 0.25 }), 0, 0.73, 0.47);
      const ears = [-1, 1].map((s) => {
        const ear = new THREE.Group();
        ear.position.set(s * 0.25, 1.08, 0.02);
        ear.rotation.z = -s * 0.35;
        const out = snow(new THREE.ConeGeometry(0.14, 0.32, 18));
        out.position.y = 0.1;
        ear.add(out, mesh(new THREE.ConeGeometry(0.07, 0.18, 14), std(0xff9ab8, { emissive: 0x401828 }), 0, 0.08, 0.09));
        e.body.add(ear);
        return ear;
      });
      const tail = new THREE.Group();
      tail.position.set(0.14, 0.34, -0.34);
      const brush = snow(new THREE.SphereGeometry(0.22, 24, 18));
      brush.position.set(0.26, 0.24, -0.04); brush.scale.set(0.9, 1.55, 0.9); brush.rotation.z = -0.75;
      tail.add(brush);
      const scarf = mesh(new THREE.TorusGeometry(0.25, 0.075, 12, 32).rotateX(Math.PI / 2), std(0x20b8a8, { roughness: 0.8 }), 0, 0.55, 0.02);
      e.body.add(body, head, face, nose, tail, scarf);
      paws(e, 0xc8dcf8, 0.18, 0.2);
      let cheek = rand(2, 5);
      e.anim.push((t, dt) => {
        tail.rotation.z = Math.sin(t * 3.2) * 0.3;
        ears.forEach((ear, i) => { ear.rotation.x = Math.max(0, Math.sin(t * 2.1 + i * 3)) * -0.25; });
        if ((cheek -= dt || 0.016) < 0) { cheek = rand(3, 6); e.face.react('tongue', 1.1); }
      });
      e.radius = 0.5; e.top = 1.45;
    },

    // A wind-up mouse that cannot stop: she runs from wall to wall, so time the shot.
    mouse(e) {
      const velvet = plushy(plush, 0x9aa0c8, { length: 0.04, density: 52, rim: 0xd0d8ff });
      const pink = std(0xffa0b8, { roughness: 0.55, emissive: 0x3a1420 });
      const turn = new THREE.Group();
      const body = velvet(new THREE.SphereGeometry(0.34, 32, 24));
      body.position.y = 0.42; body.scale.set(1, 0.95, 1.12);
      e.face = enemyFace({ size: 512, irisA: '#0a0414', irisB: '#5a2a90', lid: '#9aa0c8', brow: '#4a4a70', cheek: '#ff7a9a', eyeY: 180, eyeDx: 108, eyeRx: 54, eyeRy: 62, mouthY: 362, teeth: true });
      const face = facePatch(e.face, 0.385, null, 1.9, 1.55);
      face.position.y = 0.42; face.scale.set(1, 0.95, 1.1);
      const nose = ball(0.06, pink, 0, 0.36, 0.44);
      const ears = [-1, 1].map((s) => {
        const ear = velvet(new THREE.SphereGeometry(0.19, 22, 16));
        ear.position.set(s * 0.29, 0.75, -0.02); ear.scale.z = 0.4;
        const inner = mesh(new THREE.CircleGeometry(0.11, 24), pink, s * 0.29, 0.75, 0.085);
        turn.add(ear, inner);
        return ear;
      });
      const tail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.3, -0.36], [0.12, 0.2, -0.6], [-0.08, 0.34, -0.78], [0.06, 0.56, -0.82]].map((p) => new THREE.Vector3(...p))), 30, 0.028, 6), pink);
      const key = new THREE.Group();
      key.position.set(0, 0.84, -0.16);
      for (const s of [-1, 1]) key.add(mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 20), gold(), s * 0.1, 0.1, 0));
      key.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), gold(), 0, 0, 0));
      const wheels = [-1, 1].map((s) => mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 20).rotateZ(Math.PI / 2), std(0xd8404a, { roughness: 0.4 }), s * 0.3, 0.13, 0.04));
      for (const w of wheels) w.add(mesh(new THREE.BoxGeometry(0.11, 0.2, 0.035), gold()));
      turn.add(body, face, nose, tail, key, ...wheels);
      e.body.add(turn);
      e.anim.push((t, dt) => {
        turn.rotation.y = damp(turn.rotation.y, (e.run || 1) * 0.55, 8, dt || 0.016);
        key.rotation.y = t * 7;
        wheels.forEach((w) => { w.rotation.x = t * 9 * (e.run || 1); });
        ears[0].rotation.z = Math.sin(t * 14) * 0.08; ears[1].rotation.z = -ears[0].rotation.z;
      });
      e.radius = 0.46; e.top = 1.1;
    },

    // Jack stays in his box, and springs out only when he is about to strike.
    jack(e) {
      const red = std(0xe8384a, { roughness: 0.45 }), blue = std(0x3a7ae8, { roughness: 0.45 }), cream = std(0xfff2d8, { roughness: 0.6 });
      const box = new THREE.Group();
      box.add(mesh(new THREE.BoxGeometry(0.78, 0.58, 0.7), red, 0, 0.29, 0));
      for (const y of [0.04, 0.56]) box.add(mesh(new THREE.BoxGeometry(0.82, 0.07, 0.74), gold(), 0, y, 0));
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 0.07 : 0.17; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      box.add(mesh(new THREE.ShapeGeometry(star), std(0xffd84a, { emissive: 0x806000 }), 0, 0.3, 0.356));
      const lid = new THREE.Group();
      lid.position.set(0, 0.6, -0.35);
      lid.add(mesh(new THREE.BoxGeometry(0.82, 0.1, 0.74), blue, 0, 0.05, 0.37), ball(0.07, gold(), 0, 0.13, 0.66));
      const coil = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.62) * 0.15, i / 59, Math.sin(i * 0.62) * 0.15))), 160, 0.028, 6), gold(), 0, 0.3, 0);
      const head = new THREE.Group();
      head.add(mesh(new THREE.SphereGeometry(0.32, 32, 24), cream));
      e.face = enemyFace({ size: 512, irisA: '#140820', irisB: '#20a060', lid: '#fff2d8', brow: '#c82838', cheek: '#ff5a6a', eyeY: 196, eyeDx: 110, eyeRx: 56, eyeRy: 64, mouthY: 368, teeth: true });
      head.add(facePatch(e.face, 0.327, null, 2, 1.65));
      head.add(ball(0.075, std(0xff3a4a, { roughness: 0.2, emissive: 0x500010 }), 0, -0.02, 0.34));
      const curls = plushy(plush, 0xff8a20, { length: 0.09, density: 32 });
      for (const s of [-1, 1]) {
        const tuft = curls(new THREE.SphereGeometry(0.15, 20, 14));
        tuft.position.set(s * 0.31, 0.1, -0.02);
        head.add(tuft);
      }
      const hat = new THREE.Group();
      hat.position.set(0.05, 0.27, 0); hat.rotation.z = -0.22;
      hat.add(mesh(new THREE.ConeGeometry(0.19, 0.42, 24), blue, 0, 0.2, 0), ball(0.075, std(0xffe14a, { emissive: 0x705000 }), 0, 0.44, 0));
      head.add(hat);
      const ruff = mesh(new THREE.TorusGeometry(0.24, 0.07, 10, 20).rotateX(Math.PI / 2), cream, 0, -0.31, 0);
      ruff.geometry.scale(1, 0.6, 1);
      head.add(ruff);
      e.body.add(coil, head, box, lid);
      const pop = new Spring(0, 160, 9);
      pop.target = 0;
      e.onShell = (shut) => { pop.target = shut ? 0 : 1; if (!shut) e.face.react('laugh', 1.6); };
      e.anim.push((t, dt) => {
        const k = clamp(pop.update(dt || 0.016), -0.1, 1.3), up = Math.max(0, k);
        head.position.set(Math.sin(t * 5) * 0.05 * up, 0.3 + up * 0.85, 0);
        head.rotation.z = Math.sin(t * 5) * 0.14 * up;
        head.visible = coil.visible = up > 0.08;
        coil.scale.y = Math.max(0.05, up * 0.6);
        lid.rotation.x = -clamp(up * 2.4, 0, 1.9);
        // Shut, the box fidgets: somebody in there is giggling.
        box.rotation.z = up < 0.1 && Math.sin(t * 1.4) > 0.6 ? Math.sin(t * 26) * 0.06 : 0;
        lid.rotation.z = box.rotation.z;
      });
      e.radius = 0.55; e.top = 1.75;
    },
  };
}

// A soft, evenly coloured material of one kind, ready to wrap any shape.
function plushy(plush, color, look = {}) {
  return (geo) => plush(geo, color, { length: 0.03, density: 46, rim: 0xffffff, rimPower: 0.5, ...look });
}
