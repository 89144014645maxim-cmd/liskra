// Turn-based slingshot combat: aim → fly (bounces, hits, orbs) → gloom turn.
// Elemental statuses combine into reactions; waves are separated by a perk choice.
import { eventAdd } from './economy.js';
import { titan, titanHit, TITAN_TURNS } from './season.js';
import { stats } from './growth.js';
import { roadStage, MUTATORS } from './road.js';
import { UPGRADE_STEP, stageCoins, stageXp } from './curves.js';
import * as THREE from 'three';
import { TAU, clamp, rand, pick, easeOut, lerp } from '../core/math.js';
import { save, persist } from '../core/save.js';
import { analytics } from '../core/analytics.js';
import { meetBeast, countBeast, gainXp, rankHp } from './meta.js';
import { Echo } from '../actors/echo.js';
import { t } from '../core/i18n.js';
import { sfx, buzz, setMusicTheme, islandTheme } from '../core/audio.js';
import { speak, sayOne } from '../core/voice.js';
import { Creature } from '../actors/enemies.js';
import { ELEMENTS, Trail } from '../gfx/vfx.js';
import { SHAPE, starTexture } from '../gfx/textures.js';
import { BOUNDS } from '../world/world.js';
import { ENEMY, LEVELS, stageScale, endlessWave, rollPerks, lookOf, isCrowd } from './data.js';
import { furQuality } from '../actors/fur.js';
import { Gimmick, GIMMICKS, WARD } from './gimmicks.js';
import { SeaEvent, SEA_EVENTS } from './events.js';

// How much speed is left after gum, and how far a bell carries.
const GUM = 0.35, CHIME = 3;
import { Props } from './props.js';
import { ARENAS, goalOf, CAGE_SPOTS } from './arenas.js';
import { Spirit } from '../actors/spirits.js';
import { flames } from '../gfx/flame.js';
import { track, hasTail, SPIRITS } from './meta.js';

const MAX_SPEED = 25;
// Surprises that change the rules for one wave.
export const EVENTS = { starfall: '#ffe14a', pinball: '#6fe8ff', goldrush: '#ffb52a', giant: '#ff7ad9' };
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const REACTIONS = {
  'fire+ice': 'steam', 'bolt+fire': 'plasma', 'bolt+ice': 'shatter',
  'fire+wind': 'tornado', 'ice+wind': 'blizzard', 'bolt+wind': 'storm',
};
const ORB_ELEMENTS = ['fire', 'ice', 'bolt', 'wind'];

export class Battle {
  constructor(app, { chapter, stage, endless, road, titan: giant }) {
    this.app = app;
    const { scene, vfx, hero } = app;
    this.scene = scene;
    this.vfx = vfx;
    this.hero = hero;
    // A road stage carries its own waves, strength and twist.
    this.road = road ? roadStage(road) : null;
    // The giant of the week: one huge boss and a handful of turns to hurt it.
    this.titan = giant ? titan() : null;
    this.chapter = chapter = this.road ? this.road.island : chapter;
    this.stage = stage = this.road ? (this.road.boss ? 4 : 1) : this.titan ? 4 : stage;
    this.endless = !!endless;
    this.waves = this.road ? this.road.waves : endless ? null : this.titan ? [this.titan.boss] : LEVELS[chapter][stage];
    this.stats = stats();
    this.wave = 0;
    this.enemies = [];
    this.orbs = [];
    this.projectiles = [];
    this.minis = [];
    this.timers = [];
    this.perks = [];
    this.coins = 0;
    this.clock = 0;
    this.stateT = 0;
    this.state = 'intro';
    this.maxHp = Math.round((100 + save.up.hp * UPGRADE_STEP.hp + (hasTail(2) ? 10 : 0) + (hasTail(9) ? 15 : 0) + rankHp()) * this.stats.hp);
    this.xpBefore = save.xp;
    this.hp = this.maxHp;
    this.ult = hasTail(8) ? 30 : 0;
    this.pricked = new Set();
    this.coinMult = (hasTail(7) ? 1.2 : 1) * this.stats.coins * (MUTATORS[this.road?.mutator]?.coins || 1);
    this.shots = [];
    this.stars = [];
    this.event = null;
    this.dashHints = 0;
    this.flights = [];
    this.dash = null;
    this.combo = 0;
    this.turns = 0;
    this.revived = false;
    this.shielded = false;
    this.wallCharge = 0;
    this.stoneCharge = 0;
    this.trail = new Trail(scene, 1.15, 0.5);
    this.miniTrails = [new Trail(scene, 0.4, 0.22), new Trail(scene, 0.4, 0.22)];

    const dotGeo = new THREE.CircleGeometry(0.13, 16).rotateX(-Math.PI / 2);
    this.dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }), 46);
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    this.dots.renderOrder = 18;
    scene.add(this.dots);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: 0x6ff0ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bubble.visible = false;
    scene.add(this.bubble);

    hero.setVisible(true);
    hero.setState('idle');
    hero.root.scale.setScalar(hero.size);
    hero.setPosition(0, BOUNDS.z - 1.9);
    hero.setElement(['fire', 'ice', 'fire', 'bolt', 'ice', 'fire', 'bolt', 'fire', 'bolt'][chapter] || 'fire');
    // A crowd wears thinner fur, so that a phone keeps up.
    furQuality.creatures = isCrowd(chapter) ? 5 : 16;
    // The throw carries further on a longer field.
    this.reach = BOUNDS.z / 6.1;
    hero.vel.set(0, 0, 0);
    this.props = new Props(this);
    this.strands = [];
    // The level's own stones are there before anyone arrives, so nobody spawns inside them.
    if (!this.endless && !this.titan) {
      const level = this.road ? (this.road.n * 7) % ARENAS.length : chapter * 5 + this.stage;
      for (const [x, z, radius] of ARENAS[level]) this.props.create('rock', radius, [x, z]);
      this.goal = this.road ? null : goalOf(level);
      if (this.goal === 'rescue') CAGE_SPOTS.forEach((spot) => this.props.create('cage', undefined, spot));
      if (GIMMICKS[level]) this.gimmick = new Gimmick(this, GIMMICKS[level]);
      if (SEA_EVENTS[level]) this.gimmick = new SeaEvent(this, SEA_EVENTS[level]);
      if (level === 1 && !save.seen.rock) this.after(1.6, () => { save.seen.rock = 1; persist(); this.app.ui.toast(t('tutRock')); });
    }
    const id = save.spirit;
    if (id && save.spirits[id]) {
      this.spirit = new Spirit(scene, vfx, id);
      this.spiritLevel = save.spirits[id];
      this.spiritWait = SPIRITS[id].every - 1;
    }
    // Before facing the giant the fox picks one gift, so no two attempts are alike.
    if (this.titan) this.after(0.4, () => app.ui.perks(rollPerks(this.perks), (perk) => {
      this.takePerk(perk);
      this.startWave();
    }, () => rollPerks(this.perks)));
    else this.startWave();
  }

  takePerk(perk) {
    this.perks.push(perk.id);
    analytics.track('perk', { id: perk.id });
    if (perk.id === 'coat') { this.maxHp += 30; this.hp = Math.min(this.maxHp, this.hp + 40); }
  }

  get turnsLeft() { return Math.max(0, TITAN_TURNS - this.turns); }

  // Timers run on game time so hit-stop and pause also pause the logic.
  after(sec, fn) { this.timers.push({ t: sec, fn }); }

  setState(s) { this.state = s; this.stateT = 0; }

  has(id) { return this.perks.includes(id); }
  count(id) { return this.perks.filter((p) => p === id).length; }
  get radius() { return (this.has('giant') ? 0.8 : 0.62) * (this.event === 'giant' ? 1.4 : 1); }
  get power() { return 15 * (1 + save.up.power * UPGRADE_STEP.power) * this.stats.dmg * (1 + 0.3 * this.count('claws')) * (hasTail(6) ? 1.1 : 1) * (hasTail(9) ? 1.15 : 1) * (this.event === 'giant' ? 1.2 : 1); }
  get waveCount() { return this.waves ? this.waves.length : Infinity; }
  alive() { return this.enemies.filter((e) => !e.dead); }

  startWave() {
    this.setState('intro');
    // Stones a furious boss brought down crumble before the next wave.
    for (const p of this.props.items.filter((q) => q.fallen)) { this.vfx.dust(v3(p.x, 0.3, p.z), 14, 0xd8c8b0, 1.2); this.props.remove(p); }
    analytics.wave(this.wave + 1);
    let types = this.waves ? this.waves[this.wave] : endlessWave(this.wave + 1);
    types = typeof types === 'string' ? [types] : [...types];
    // A thief sneaks in now and then: always on the third level, the first time round.
    const level = this.chapter * 5 + this.stage;
    if (!this.endless && this.wave === 1 && level >= 2 && !types.some((k) => ENEMY[k].boss) && (level === 2 || Math.random() < 0.25)) types.push('magpie');
    const boss = types.some((k) => ENEMY[k].boss);
    setMusicTheme(islandTheme(this.chapter), boss);
    if (boss) { sfx.bossIntro(); speak('a_boss', { delay: 0.7 }); }
    // The level's task is announced when it first matters.
    const hunt = this.goal === 'chief' && this.wave === this.waves.length - 1;
    if (this.gimmick && !this.wave) { const k = this.gimmick.kind; this.app.ui.waveBanner(t(`g_${k}`), t(`g_${k}Sub`)); speak(`a_g_${k}`, { delay: 0.3 }); }
    else if (this.goal === 'rescue' && !this.wave) { this.app.ui.waveBanner(t('goalRescue'), t('goalRescueSub')); speak('a_goalRescue', { delay: 0.3 }); }
    else if (hunt) { this.app.ui.waveBanner(t('goalChief'), t('goalChiefSub')); speak('a_goalChief', { delay: 0.3 }); }
    else this.app.ui.waveBanner(boss ? t('boss') : `${t('wave')} ${this.wave + 1}${this.waves ? ` / ${this.waves.length}` : ''}`, boss ? t('n_' + types.find((k) => ENEMY[k].boss)) : '');
    this.shielded = this.has('shield');
    this.startEvent(this.pickEvent(boss, level));
    types.forEach((type, i) => this.after(0.15 + i * 0.14, () => this.spawn(type)));
    this.after(0.3 + types.length * 0.14 + (boss ? 1.1 : 0.5), () => {
      if (hunt) this.crown();
      const go = () => { this.spawnOrbs(); this.startTurn(); };
      const bossActor = boss && this.alive().find((e) => e.def.boss);
      if (bossActor) this.app.bossIntro(this, bossActor, go);
      else go();
    });
    this.after(0.35 + types.length * 0.14, () => this.props.populate(boss));
  }

  pickEvent(boss, level) {
    if (boss) return null;
    const forced = MUTATORS[this.road?.mutator]?.event;
    if (forced) return forced;
    // The second level always shows a star fall, so the surprise is learned early.
    if (!this.endless && level === 1 && this.wave === 1) return 'starfall';
    if ((this.endless ? this.wave : level) < 2 || Math.random() > 0.38) return null;
    return pick(Object.keys(EVENTS).filter((id) => id !== this.lastEvent));
  }

  startEvent(id) {
    this.clearStars();
    this.event = id;
    if (id) this.lastEvent = id;
    this.hero.root.scale.setScalar(this.hero.size * (this.has('giant') ? 1.22 : 1) * (id === 'giant' ? 1.45 : 1));
    this.after(0.05, () => this.app.ui.eventBadge(id));
    if (!id) return;
    this.after(1.2, () => {
      this.app.ui.reaction(t(`ev_${id}`), EVENTS[id]);
      speak(`a_ev_${id}`, { delay: 0.2 });
      sfx.reveal();
      const p = this.hero.position;
      this.vfx.ring(p, ELEMENTS.light, id === 'giant' ? 4 : 2.6, 0.6);
      if (id === 'giant') { this.hero.sq.kick(9); this.app.shake(0.6); sfx.voice('roar', 0.35); this.vfx.dust(p, 30, 0xffe0f0, 2); }
    });
    if (id === 'starfall') for (let i = 0; i < 9; i++) this.after(1.3 + i * 0.09, () => this.dropStar(i));
  }

  dropStar(i) {
    const x = Math.sin(i * 2.4) * (BOUNDS.x - 0.8), z = -BOUNDS.z + 1.4 + (i / 8) * (BOUNDS.z * 2 - 2.8);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), color: 0xffe27a, transparent: true, depthWrite: false }));
    sprite.scale.setScalar(0.9);
    sprite.renderOrder = 20;
    this.scene.add(sprite);
    // Never inside a boulder, where it could not be picked up.
    const [sx, sz] = this.props.clear(x, z, 0.45);
    this.stars.push({ x: sx, z: sz, sprite, t: 0 });
    this.vfx.pillar(v3(x, 0.3, z), ELEMENTS.light, 0.35, 5, 0.4, 0.2);
    sfx.mote();
  }

  collectStar(i) {
    const s = this.stars[i], at = v3(s.x, 0.8, s.z);
    this.scene.remove(s.sprite);
    s.sprite.material.dispose();
    this.stars.splice(i, 1);
    this.coins += 4;
    this.addUlt(5);
    this.vfx.glints(at, 0xffe27a, 12, 0.8);
    this.vfx.ring(at, ELEMENTS.light, 1.3, 0.3);
    this.app.ui.coinBurst(at, 2, this.coins);
    sfx.star(Math.min(2, 8 - this.stars.length));
    if (!this.stars.length) {
      this.coins += 40;
      this.app.ui.reaction(t('allStars'), '#ffe14a');
      this.vfx.confetti(at, 60, 1.3);
      this.app.ui.coinBurst(at, 8, this.coins);
    }
  }

  clearStars() {
    for (const s of this.stars) { this.scene.remove(s.sprite); s.sprite.material.dispose(); }
    this.stars.length = 0;
  }

  // ---- mid-air dash: once per throw, towards the finger -------------------------------
  dashTo(x, z) {
    if (this.state !== 'fly' || this.dashed) return;
    const h = this.hero, p = h.position, v = h.vel;
    const dx = x - p.x, dz = z - p.z, len = Math.hypot(dx, dz);
    if (len < 0.3) return;
    this.dashed = true;
    const speed = Math.max(Math.hypot(v.x, v.z), MAX_SPEED * 0.85);
    v.set((dx / len) * speed, 0, (dz / len) * speed);
    this.stateT = Math.min(this.stateT, 3);
    h.setState('fly');
    h.bounce(0.7);
    h.flip = 1;
    const el = ELEMENTS[h.element], at = v3(p.x, 0.65, p.z);
    this.vfx.ring(at, el, 3.4, 0.45);
    this.vfx.ring(at, ELEMENTS.light, 2.2, 0.35, 0.05);
    this.vfx.impact(at, h.element);
    for (let i = 0; i < 26; i++) this.vfx.add.emit({ x: at.x, y: at.y, z: at.z, vx: -(dx / len) * rand(3, 11) + rand(-2, 2), vy: rand(-0.5, 2.5), vz: -(dz / len) * rand(3, 11) + rand(-2, 2), life: rand(0.35, 0.8), s0: rand(0.16, 0.4), s1: 0.02, color: pick([0xffffff, el.mid, el.core, 0xffe14a]), boost: 2.6, drag: 2.5, shape: pick([SHAPE.star, SHAPE.glint, SHAPE.heart]), spin: rand(-6, 6) });
    for (const e of this.alive()) {
      e.hitCd = 0;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > e.radius + 1.7) continue;
      e.hit((e.pos.x - p.x) * 0.5, (e.pos.z - p.z) * 0.5, 0.9);
      this.damage(e, this.power * 0.4, { element: h.element, react: true });
    }
    this.app.slowmo(0.3, 0.12);
    this.app.wave(at, 0.9);
    this.app.punch(0.8);
    this.app.shake(0.3);
    this.app.ui.floatText(at, t('dash'), '#ffffff', 1.2);
    sfx.launch(1);
    sfx.voice('wheee', 0.55);
    buzz(30);
    this.app.tutorialDone('dash');
  }

  quest(id, n = 1) {
    if (track(id, n)) this.app.ui.toast(t('questDone'));
  }

  freeSpot(radius) {
    let best = null, bestScore = -1;
    for (let i = 0; i < 24; i++) {
      const x = rand(-BOUNDS.x + radius, BOUNDS.x - radius);
      const z = rand(-BOUNDS.z + radius + 0.4, BOUNDS.z - 4.5);
      let score = Math.hypot(x - this.hero.position.x, z - this.hero.position.z) - 1;
      for (const e of this.alive()) score = Math.min(score, Math.hypot(x - e.pos.x, z - e.pos.z) - e.radius - radius);
      for (const p of this.props?.items || []) score = Math.min(score, Math.hypot(x - p.x, z - p.z) - (p.flat && p.zone ? 0.5 : p.radius) - radius);
      if (score > bestScore) { bestScore = score; best = [x, z]; }
      if (score > 0.5) break;
    }
    return best;
  }

  spawn(type, where = null) {
    const d = ENEMY[type];
    const scale = this.road ? this.roadStrength() : this.endless ? { hp: 1 + this.wave * 0.18 + this.wave ** 2 * 0.012, atk: 1 + this.wave * 0.09 + this.wave ** 2 * 0.006 } : stageScale(this.chapter, this.stage);
    const biome = lookOf(this.endless ? this.app.world.index : this.chapter);
    const c = new Creature(this.scene, this.vfx, type, biome);
    if (this.titan && d.boss) { c.baseScale *= 1.22; c.radius *= 1.18; c.top *= 1.2; }
    const [x, z] = where || (d.boss ? [0, 2.9 - BOUNDS.z] : this.gimmick?.spot() || this.freeSpot(c.radius));
    c.pos.set(x, 0, z);
    // Boulders make shots harder to line up, so their levels get slightly softer creatures.
    const rocky = this.props.items.some((p) => p.heavy) ? 0.9 : 1;
    // Boss health grows gently: their stats already rise from island to island.
    const hpScale = rocky * (d.boss && this.road ? scale.hp * 0.72 : d.boss && !this.endless ? (isCrowd(this.chapter) ? 2.6 + (this.chapter - 5) * 0.4 : 1.3 + this.chapter * 0.42) : scale.hp);
    const atkScale = d.boss && this.road ? scale.atk * 0.8 : d.boss && !this.endless ? 1 + this.chapter * 0.22 : scale.atk;
    if (d.scurry) c.run = Math.random() < 0.5 ? -1 : 1;
    if (d.jack) c.hidden = true;
    Object.assign(c, { def: d, maxHp: Math.round(d.hp * hpScale), atk: Math.round(d.atk * atkScale), cd: d.cd + (Math.random() < 0.4 ? 1 : 0), burn: 0, hitCd: 0, bossTurns: 0 });
    // One creature of the elite's kind grows big, bright and tough.
    if (this.road?.elite === type && !this.eliteSpawned && this.wave === this.waves.length - 1) {
      this.eliteSpawned = true;
      c.maxHp = Math.round(c.maxHp * 2.6);
      c.atk = Math.round(c.atk * 1.25);
      c.makeElite();
    }
    c.hp = c.maxHp;
    if (this.titan) {
      // Strength follows the fox, so the giant is a fair fight at any point of the game.
      const share = this.power / 15;
      c.atk = Math.round(d.atk * (this.maxHp / 100) * (d.boss ? 0.8 : 0.45));
      c.maxHp = c.hp = Math.round(d.hp * share * 0.9);
      if (d.boss) { c.titan = true; c.maxHp = save.titan.hp; c.hp = Math.max(1, save.titan.hp - save.titan.dealt); }
    }
    this.enemies.push(c);
    if (d.bomb) c.setCount(d.bomb);
    if (d.rebuild) c.turnsLeft = 2;
    if (d.sleeper) Object.assign(c, { asleep: true, naps: 3 });
    if (d.glutton) c.eaten = 0;
    if (d.thief) c.turnsLeft = d.thief;
    // Nothing competes with the swipe hint in the very first fight.
    if (meetBeast(type) && !d.boss && !(this.chapter === 0 && this.stage === 0 && !save.stars[0])) this.after(0.6, () => !c.dead && this.app.introduce(type));
    const at = v3(x, 0.4, z);
    this.vfx.pillar(at, d.boss ? ELEMENTS.gloom : ELEMENTS.light, c.radius * 0.9, d.boss ? 9 : 4, 0.7, 0.2);
    if (d.boss) {
      // Boss entrance: the camera looks up, then the floor cracks on landing.
      this.app.focus(v3(x, 1.2, z), 0.36);
      sfx.ult();
      c.dropIn(14, 0.9, () => {
        this.vfx.ring(at, ELEMENTS.gloom, 6, 0.8);
        this.vfx.ring(at, ELEMENTS.light, 4, 0.6, 0.1);
        this.vfx.dust(at, 46, 0xfff0d8, 2.6);
        this.vfx.debris(at, 30, 2);
        this.vfx.decal(at, 'crack', 0xd0a0ff, 6, 3.5);
        this.app.world.gust(at, 1.4);
        this.app.shake(1);
        this.app.wave(at, 1.6);
        this.app.flash(0xe0b0ff, 0.35);
        this.app.hitstop(0.12);
        sfx.explode();
        this.after(0.2, () => sfx.voice('roar', 0.8));
        this.after(0.9, () => this.app.focus(null));
        buzz([40, 60, 90]);
      });
    } else {
      this.after(0.45, () => {
        if (c.dead) return;
        this.vfx.ring(at, ELEMENTS.light, c.radius * 2.4, 0.5);
        this.vfx.dust(at, 9, 0xfff0d8, c.radius * 1.4);
        sfx.pop();
      });
    }
    return c;
  }

  spawnOrbs() {
    while (this.orbs.length < 2) {
      const others = this.orbs.map((o) => o.el);
      const el = pick(ORB_ELEMENTS.filter((e) => e !== this.hero.element && !others.includes(e)));
      const spot = this.freeSpot(0.6);
      const x = spot[0], z = this.orbs.length ? rand(0.4, 3) : spot[1];
      const p = ELEMENTS[el];
      const group = new THREE.Group();
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.mid).multiplyScalar(1.15) }));
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), new THREE.MeshPhysicalMaterial({ color: p.mid, transparent: true, opacity: 0.45, roughness: 0.02, clearcoat: 1, emissive: p.dark, emissiveIntensity: 0.8, depthWrite: false }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.mid).multiplyScalar(1.4) }));
      group.add(core, shell, ring);
      if (el === 'fire') group.add(flames([{ x: 0, y: -0.22, z: 0, w: 0.72, h: 1.05 }], { gain: 1.4 }));
      const halo = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.vfx.haloTex, color: p.mid, transparent: true, opacity: 0.9, depthWrite: false }));
      halo.position.y = -0.6;
      group.add(halo);
      group.position.set(x, 0.65, z);
      this.scene.add(group);
      this.orbs.push({ el, group, ring, t: rand(0, 6), born: 0 });
      this.vfx.ring(group.position, p, 1.2, 0.5);
    }
  }

  removeOrb(o) {
    this.scene.remove(o.group);
    o.group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });   // the shared halo texture stays alive
    this.orbs.splice(this.orbs.indexOf(o), 1);
  }

  // While the fox thinks, somebody is always up to something.
  antics(dt) {
    if ((this.anticT = (this.anticT ?? 1.2) - dt) > 0) return;
    this.anticT = rand(0.9, 2);
    const free = this.alive().filter((e) => !e.gag && !e.walk && !e.def.memory);
    if (!free.length) return;
    const e = pick(free);
    const kinds = e.def.boss ? ['laugh', 'sneeze', 'yawn', 'tongue'] : e.flying ? ['tongue', 'laugh', 'sneeze', 'spin', 'dance'] : ['tongue', 'laugh', 'sneeze', 'spin', 'dance', 'yawn', 'flop'];
    const kind = pick(kinds.filter((k) => k !== this.lastGag));
    if (!e.playGag(kind)) return;
    this.lastGag = kind;
    if (kind === 'sneeze') this.after(0.8, () => { if (e.dead) return; sfx.voice('achoo', 0.6); this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('achoo'), '#e8fbff', 1.2); });
    else if (kind === 'tongue') { if (Math.random() < 0.6) this.chatter(e, 'say_taunt'); else sfx.voice('squeak', 0.5); }
    else if (kind !== 'dance') sfx.voice(kind === 'yawn' ? 'yawn' : kind === 'laugh' ? 'hehe' : kind === 'spin' ? 'wheee' : 'squeak', 0.4);
  }

  mock() {
    const all = this.alive().filter((e) => !e.def.memory);
    all.forEach((e, i) => this.after(i * 0.09, () => !e.dead && e.playGag(i % 3 === 2 ? 'tongue' : 'laugh')));
    if (!all.length) return;
    sfx.voice('hehe', 0.7);
    this.chatter(pick(all), 'say_taunt');
  }

  // The strongest creature of the last wave leads the others.
  crown() {
    const pool = this.alive().filter((e) => !e.def.boss && !e.def.bomb && !e.def.thief && !e.def.memory && !e.def.rebuild && !e.def.split && !e.def.burrow);
    const e = pool.sort((a, b) => b.maxHp - a.maxHp)[0] || this.alive()[0];
    if (!e) return;
    e.chief = true;
    e.maxHp = e.hp = Math.round(e.maxHp * 1.8);
    if (!e.elite) e.makeElite();
    const at = v3(e.pos.x, 0.1, e.pos.z);
    this.vfx.pillar(at, ELEMENTS.light, 0.8, 7, 1.2, 0.4);
    this.vfx.ring(at, ELEMENTS.light, 2.4, 0.6);
  }

  get cagesLeft() { return this.props.items.filter((p) => p.type === 'cage').length; }

  freed(at) {
    this.app.ui.floatText(at, t('freed'), '#fff27a', 1.4);
    this.quest('props');
    this.addUlt(12);
    for (let i = 0; i < 8; i++) this.after(i * 0.06, () => this.shots.push({
      from: at.clone().add(v3(rand(-0.6, 0.6), rand(0, 0.9), rand(-0.6, 0.6))), to: this.hero.position, lift: 1.6, element: 'light', shape: SHAPE.glow, t: 0, p: v3(),
      done: () => { const h = this.hero.position; this.vfx.glints(v3(h.x, 0.9, h.z), 0xfff27a, 3, 0.3); sfx.mote(); },
    }));
    if (!this.cagesLeft) this.goalDone = true;
  }

  // The task is done: whoever is left runs away.
  winByGoal() {
    if (this.state === 'over') return;
    const rest = this.alive();
    rest.forEach((e, i) => {
      e.dead = true;
      this.app.ui.hideEnemy(e);
      if (!i) this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('flee'), '#c8e8ff', 1.2);
      this.after(0.1 + i * 0.12, () => e.die(() => {
        const at = v3(e.pos.x, 0.6, e.pos.z);
        this.vfx.dust(at, 14, 0xfff2d8, 1.2);
        sfx.pop();
        this.after(0.1, () => { this.enemies.splice(this.enemies.indexOf(e), 1); e.dispose(); });
      }));
    });
    this.projectiles.length = 0;
    this.wave = this.waveCount;
    this.victory();
  }

  // Cages still shut after the last wave: more guards arrive.
  reinforce() {
    this.wave--;
    this.setState('intro');
    this.app.ui.waveBanner(t('reinforce'), '');
    speak('a_reinforce', { delay: 0.2 });
    [].concat(this.waves[0]).slice(0, 2).forEach((type, i) => this.after(0.2 + i * 0.15, () => this.spawn(type)));
    this.after(1.2, () => this.startTurn());
  }

  startTurn() {
    if (this.state === 'over') return;
    if (this.goalDone) return this.winByGoal();
    if (!this.alive().length) return this.waveCleared();
    if (this.titan && this.turns >= TITAN_TURNS) return this.titanEnd();
    this.setState('aim');
    this.gimmick?.turn();
    for (const e of this.alive()) if (e.def.jack) e.setShell(e.cd > 1 && e.frozen <= 0);
    this.spiritDone = false;
    this.combo = 0;
    this.app.ui.combo(0);
    this.hero.setState('idle');
    this.app.platform.gameplay(true);
    this.app.ui.turn(true);
    this.after(1.6, () => {
      const list = this.alive().filter((e) => !e.asleep && !e.under);
      if (this.state !== 'aim' || this.hero.state === 'aim' || !list.length || Math.random() > 0.55) return;
      const e = pick(list);
      e.face?.react('smug', 1.6);
      e.sq.kick(3);
      this.chatter(e, 'say_taunt');
    });
    this.app.tutorial(this);
  }

  // ---- input ----------------------------------------------------------------
  canAim() { return this.state === 'aim'; }

  aim(dx, dz, power) {
    if (!this.canAim()) return;
    const len = Math.hypot(dx, dz) || 1;
    if (this.hero.state !== 'aim') this.hero.setState('aim');
    this.hero.aim.set(dx / len, 0, dz / len);
    const prev = this.hero.pull;
    this.hero.pull = power;
    if (Math.floor(power * 8) !== Math.floor(prev * 8)) { sfx.stretch(power); buzz(8); }
    this.preview(dx / len, dz / len, power);
  }

  // Until the first throw, a hand shows the gesture and the aim line shows where it leads.
  guide() {
    const hand = this.app.ui.root.querySelector('.finger');
    const e = hand && this.canAim() && !this.app.drag && this.alive().find((o) => !o.under);
    const beat = (this.clock % 2.2) / 2.2;
    const show = !!e && beat > 0.1 && beat < 0.86;
    if (this.ghost && !show && !this.app.drag?.vec) this.cancelAim();   // never cancel a real drag
    this.ghost = show;
    if (!hand) return;
    hand.style.opacity = show ? 1 : 0;
    if (!show) return;
    const h = this.hero.position, dx = e.pos.x - h.x, dz = e.pos.z - h.z, l = Math.hypot(dx, dz) || 1;
    const raw = clamp((beat - 0.22) / 0.48, 0, 1), k = raw * raw * (3 - 2 * raw);
    this.hero.aim.set(dx / l, 0, dz / l);
    this.hero.pull = k * 0.9;
    if (this.hero.state !== 'aim') this.hero.setState('aim');
    this.preview(dx / l, dz / l, 0.15 + k * 0.85);
    const from = this.app.ui.project(h), to = this.app.ui.project(v3(h.x + (dx / l) * 2, h.y, h.z + (dz / l) * 2));
    const sx = to[0] - from[0], sy = to[1] - from[1], n = Math.hypot(sx, sy) || 1;
    hand.style.transform = `translate(${from[0] + (sx / n) * 150 * k}px, ${from[1] + 100 + (sy / n) * 150 * k}px)`;
    hand.classList.toggle('press', beat < 0.7);
  }

  // Damage of one ram, without luck: the same rules as strike().
  strikePower(e, combo, dz, stones = this.stoneCharge) {
    if (e.bubble || (e.def.guard && dz < -0.35 && e.frozen <= 0)) return 0;
    let dmg = this.power * (1 + Math.min(combo, 14) * 0.12 * (1 + this.stats.combo));
    if (!combo) dmg *= 1 + this.wallCharge * 0.25;
    dmg *= 1 + Math.min(stones, 3) * 0.35;
    if (e.asleep && e.frozen <= 0) dmg *= 3;
    if (e.warded) dmg *= WARD;
    if (e.def.jack && !e.hidden) dmg *= 1.5;
    if (e.phased) dmg *= 0.4;
    if (e.def.armor && e.frozen <= 0) dmg *= e.def.armor;
    if (e.hidden) dmg *= e.def.jack ? 0.4 : 0.15;
    if (e.def.boss) dmg *= 1 + this.stats.boss;
    return dmg;
  }

  cancelAim() {
    this.aimHits = null;
    this.dots.visible = false;
    this.hero.pull = 0;
    if (this.canAim()) this.hero.setState('idle');
  }

  preview(dx, dz, power) {
    const speed = MAX_SPEED * this.reach * lerp(0.35, 1, power);
    let x = this.hero.position.x, z = this.hero.position.z, vx = dx * speed, vz = dz * speed;
    const r = this.radius, path = [];
    let bounces = 0, travelled = 0, target = null;
    // What this shot would do, so the health bars can show it before the finger lets go.
    const hits = new Map(), lastHit = new Map();
    let combo = 0, stones = 0, touched = -1;
    for (let i = 0; i < 200 && bounces < 3 && travelled < 17; i++) {
      const h = 1 / 120;
      const belt = this.gimmick?.push(x, z);
      if (belt) { vx += belt[0] * h; vz += belt[1] * h; }
      x += vx * h; z += vz * h; travelled += Math.hypot(vx, vz) * h;
      if (Math.abs(x) > BOUNDS.x - r) { x = Math.sign(x) * (BOUNDS.x - r); vx *= -1; bounces++; }
      if (Math.abs(z) > BOUNDS.z - r) { z = Math.sign(z) * (BOUNDS.z - r); vz *= -1; bounces++; }
      for (const e of this.alive()) {
        if (e.under || (e.def.dodge && e.dodged !== this.turns + 1 && e.frozen <= 0)) continue;
        const ex = x - e.pos.x, ez = z - e.pos.z, d = Math.hypot(ex, ez), min = r + e.radius;
        if (d < min) {
          if (e.def.sticky && e.frozen <= 0 && i * h - (lastHit.get(e) ?? -1) > 0.22) { vx *= GUM; vz *= GUM; }
          target = target || e;
          const nx = ex / d, nz = ez / d, dot = vx * nx + vz * nz;
          if (i * h - (lastHit.get(e) ?? -1) > 0.22) {
            lastHit.set(e, i * h);
            const hit = this.strikePower(e, combo, -nz, stones);
            if (hit) combo++;
            hits.set(e, (hits.get(e) || 0) + hit);
          }
          if (dot < 0) { vx -= 2 * dot * nx; vz -= 2 * dot * nz; bounces++; }
          x = e.pos.x + nx * min; z = e.pos.z + nz * min;
        }
      }
      for (const p of this.props.items) {
        if (!p.solid) continue;
        const ex = x - p.x, ez = z - p.z, d = Math.hypot(ex, ez), min = r + p.radius;
        if (d < min) {
          const nx = ex / d, nz = ez / d, dot = vx * nx + vz * nz;
          if (dot < 0) {
            vx -= 2 * dot * nx; vz -= 2 * dot * nz; bounces++;
            if (p.type === 'rock' && i * h - touched > 0.1) { stones++; touched = i * h; }
          }
          x = p.x + nx * min; z = p.z + nz * min;
        }
      }
      path.push([x, z, travelled]);
    }
    this.aimHits = power > 0.15 ? hits : null;
    if (target && power > 0.3) {
      target.face?.react('surprised', 0.3);
      target.tremble = 0.2;
      if (this.threatened !== target) {
        this.threatened = target;
        target.sq.kick(-2.5);
        if (hits.size === 1 && Math.random() < 0.3) this.chatter(target, 'say_scare');   // a bubble must not cover a second health bar
      }
    }
    const o = this._dummy || (this._dummy = new THREE.Object3D());
    const spacing = 0.42, offset = (this.clock * 2.4) % spacing;
    let n = 0, next = offset + 1.15;
    for (const [px, pz, d] of path) {
      if (d < next || n >= 46) continue;
      next += spacing;
      o.position.set(px, 0.14, pz);
      o.scale.setScalar((1.15 - (n / 46) * 0.75) * (0.55 + power * 0.55));
      o.updateMatrix();
      this.dots.setMatrixAt(n++, o.matrix);
    }
    this.dots.count = n;
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.material.color.set(ELEMENTS[this.hero.element].core).lerp(new THREE.Color(ELEMENTS[this.hero.element].mid), 0.6).multiplyScalar(1.6);
    this.dots.visible = power > 0.1;
  }

  launch(dx, dz, power) {
    this.aimHits = null;
    this.pricked = new Set();
    if (!this.canAim()) return;
    this.dots.visible = false;
    this.hero.pull = 0;
    if (power < 0.12) { this.cancelAim(); if (power < 0.04) this.hero.pet(); return; }
    analytics.step('shot');
    const len = Math.hypot(dx, dz) || 1;
    const speed = MAX_SPEED * this.reach * lerp(0.35, 1, power);
    this.hero.vel.set((dx / len) * speed, 0, (dz / len) * speed);
    this.setState('fly');
    this.turns++;
    this.combo = 0;
    this.stoneCharge = 0;
    this.dashed = false;
    this.mocked = false;
    if (!save.seen.dash && this.turns >= 2 && this.dashHints < 2) {
      this.dashHints++;
      this.after(0.16, () => {
        if (this.state !== 'fly' || this.dashed) return;
        this.app.slowmo(0.16, 1.7);
        this.app.ui.hint(t('tutDash'));
        speak('hint_tutDash');
      });
    }
    this.trailHit = new Set();
    this.trail.width = 1.15;
    this.hero.setState('fly');
    this.trail.clear();
    this.trail.ribbon.setColors(ELEMENTS[this.hero.element]);
    const shout = power > 0.55 && Math.random() < 0.4 && sayOne('fox_launch', 4, { level: 'bark' });
    sfx.launch(power, !!shout);
    buzz(25);
    const p = this.hero.position;
    this.vfx.dust(p, 14, 0xfff2d8, 1.3);
    this.vfx.ring(p, ELEMENTS[this.hero.element], 2.2, 0.4);
    this.app.shake(0.2 * power);
    this.app.punch(power);
    this.app.tutorialDone('drag');
    if (this.has('minis')) {
      const a = Math.atan2(dz, dx);
      this.minis = [-0.55, 0.55].map((off, i) => {
        this.miniTrails[i].clear();
        this.miniTrails[i].ribbon.setColors(ELEMENTS[this.hero.element]);
        return { p: v3(p.x, 0.5, p.z), v: v3(Math.cos(a + off) * speed * 0.8, 0, Math.sin(a + off) * speed * 0.8), life: 1.5, hit: new Set(), trail: this.miniTrails[i] };
      });
    }
  }

  // ---- flight -----------------------------------------------------------------
  stepFlight(dt) {
    const h = this.hero, p = h.position, v = h.vel, r = this.radius;
    const drag = (this.has('bounce') ? 0.62 : hasTail(3) ? 0.85 : 0.95) * (this.event === 'pinball' ? 0.45 : 1);
    let left = dt;
    while (left > 0 && this.state === 'fly') {
      const s = Math.min(left, 1 / 240);
      left -= s;
      const belt = this.gimmick?.push(p.x, p.z);
      if (belt) { v.x += belt[0] * s; v.z += belt[1] * s; }
      p.x += v.x * s; p.z += v.z * s;
      let speed = Math.hypot(v.x, v.z);
      const grip = this.props.dragAt(p.x, p.z);
      const slowed = Math.max(0, speed * Math.exp(-drag * grip * s) - 3.2 * grip * s);
      v.multiplyScalar(speed > 0 ? slowed / speed : 0);
      speed = slowed;

      const wallX = BOUNDS.x - r, wallZ = BOUNDS.z - r;
      if (Math.abs(p.x) > wallX) { p.x = Math.sign(p.x) * wallX; v.x *= -0.96; this.wallBounce(v3(Math.sign(p.x) * BOUNDS.x, 0.5, p.z), speed); }
      if (Math.abs(p.z) > wallZ) { p.z = Math.sign(p.z) * wallZ; v.z *= -0.96; this.wallBounce(v3(p.x, 0.5, Math.sign(p.z) * BOUNDS.z), speed); }

      for (const e of this.alive()) {
        if (e.under) continue;
        const ex = p.x - e.pos.x, ez = p.z - e.pos.z, d = Math.hypot(ex, ez) || 0.001, min = r + e.radius;
        if (d >= min) continue;
        if (e.def.dodge && this.dodge(e, v)) continue;
        const nx = ex / d, nz = ez / d, dot = v.x * nx + v.z * nz;
        if (dot < 0) { v.x -= 2 * dot * nx; v.z -= 2 * dot * nz; v.multiplyScalar(0.93); }
        p.x = e.pos.x + nx * min; p.z = e.pos.z + nz * min;
        if (e.hitCd <= 0) this.strike(e, -nx, -nz);
      }
      for (const q of [...this.props.items]) {
        if (q.type === 'ice' || q.cool > 0) continue;
        const ex = p.x - q.x, ez = p.z - q.z, d = Math.hypot(ex, ez) || 0.001, min = r + q.radius * (q.type === 'portal' ? 0.2 : 1);
        if (d >= min) continue;
        if (!this.props.hit(q, h)) continue;
        const nx = ex / d, nz = ez / d, dot = v.x * nx + v.z * nz;
        // Mushrooms throw the fox back faster than it came.
        if (dot < 0) { v.x -= 2 * dot * nx; v.z -= 2 * dot * nz; v.multiplyScalar(speed < 12 ? (q.heavy ? 1.18 : 1.3) : 1.05); if (q.type === 'rock') this.ricochet(q); }
        p.x = q.x + nx * min; p.z = q.z + nz * min;
        h.bounce(1);
      }
      for (const o of [...this.orbs]) {
        if (Math.hypot(p.x - o.group.position.x, p.z - o.group.position.z) < r + 0.42) this.collect(o);
      }
      for (let i = this.stars.length - 1; i >= 0; i--) {
        if (Math.hypot(p.x - this.stars[i].x, p.z - this.stars[i].z) < r + 0.45) this.collectStar(i);
      }
    }
    // Enemies can push the hero past a wall; keep them inside.
    p.x = clamp(p.x, -BOUNDS.x + r, BOUNDS.x - r);
    p.z = clamp(p.z, -BOUNDS.z + r, BOUNDS.z - r);

    const speed = Math.hypot(v.x, v.z);
    const at = v3(p.x, 0.65, p.z);
    this.trail.push(at);
    this.trail.ribbon.setColors(ELEMENTS[h.element], this.combo >= 5);
    const el = ELEMENTS[h.element];
    if (Math.random() < dt * 60) this.vfx.add.emit({ x: p.x + rand(-0.3, 0.3), y: rand(0.3, 0.9), z: p.z + rand(-0.3, 0.3), vx: -v.x * 0.08 + rand(-1, 1), vy: rand(0.2, 1.6), vz: -v.z * 0.08 + rand(-1, 1), life: rand(0.3, 0.8), s0: rand(0.14, 0.32), s1: 0.02, color: this.combo >= 5 ? pick([0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff]) : pick([el.mid, el.core]), boost: 2.4, drag: 2, shape: pick([SHAPE.glint, SHAPE.glow, h.element === 'wind' ? SHAPE.leaf : h.element === 'ice' ? SHAPE.snow : SHAPE.star]), spin: rand(-6, 6) });

    if (this.has('trail')) {
      for (const e of this.alive()) {
        if (this.trailHit.has(e)) continue;
        if (this.trail.points.some((q) => q.t > 0.12 && Math.hypot(q.p.x - e.pos.x, q.p.z - e.pos.z) < e.radius + 0.3)) {
          this.trailHit.add(e);
          this.vfx.impact(v3(e.pos.x, 0.5, e.pos.z), 'fire');
          sfx.fire();
          this.damage(e, this.power * 0.45, { element: 'fire', react: true });
        }
      }
    }
    // A ring of sparks shows the dash is still available.
    if (!this.dashed && Math.random() < dt * 30) {
      const a = this.clock * 9;
      this.vfx.add.emit({ x: p.x + Math.cos(a) * 1.05, y: 0.3, z: p.z + Math.sin(a) * 1.05, life: 0.25, s0: 0.22, s1: 0.02, color: 0xffffff, boost: 2.2, shape: SHAPE.glint });
    }
    if ((speed < 1.6 && !this.minis.length) || this.stateT > (this.event === 'pinball' ? 8 : 6)) this.land();
    else if (speed < 1.6) { v.set(0, 0, 0); if (h.state === 'fly') h.setState('idle'); }
  }

  // A bank shot off a boulder: the fox comes away charged.
  ricochet(stone) {
    if (this.stoneCharge >= 3) return;
    this.stoneCharge++;
    const at = v3(stone.x, 0.6 + this.stoneCharge * 0.85, stone.z);
    this.app.ui.floatText(at, `${t('ricochet')} +${this.stoneCharge * 35}%`, '#ffe14a', 1 + this.stoneCharge * 0.12);
    this.vfx.ring(v3(stone.x, 0.1, stone.z), ELEMENTS.light, 1.6, 0.35);
    this.trail.width = 1.15 + this.stoneCharge * 0.2;
  }

  wallBounce(at, speed) {
    if (speed < 2) return;
    this.hero.bounce(clamp(speed / MAX_SPEED, 0.3, 1));
    const el = ELEMENTS[this.hero.element];
    if (this.event === 'goldrush') {
      this.coins += 2;
      this.app.ui.coinBurst(at, 3, this.coins);
      this.vfx.glints(at, 0xffd45a, 8, 0.5);
    }
    this.vfx.sparks(at, el.mid, 10, 5);
    this.vfx.ring(at, el, 1.1, 0.35);
    this.vfx.dust(at, 6);
    sfx.wall(Math.min(12, this.combo));
    this.app.shake(0.1);
    this.app.wave(at, 0.25);
    buzz(12);
    if (this.has('walls')) this.wallCharge = Math.min(3, this.wallCharge + 1);
  }

  collect(o) {
    const el = ELEMENTS[o.el];
    this.hero.setElement(o.el);
    this.hero.face.react('wheee', 0.8);
    const at = o.group.position.clone();
    this.vfx.impact(at, o.el);
    this.vfx.glints(at, el.core, 14, 1);
    this.app.wave(at, 0.6);
    this.app.flash(el.mid, 0.18);
    this.app.ui.floatText(at, t('el_' + o.el), el.ui, 1.25);
    this.app.ui.element(o.el);
    this.trail.ribbon.setColors(el, this.combo >= 5);
    sfx.orb();
    sfx[o.el]();
    buzz(20);
    this.removeOrb(o);
    this.quest('orbs');
    this.app.tutorialDone('orb');
  }

  // Hero rams a creature.
  strike(e, dx, dz) {
    e.hitCd = 0.22;
    // The knight's shield faces the camera side; rams from there just clang.
    if (e.def.guard && dz < -0.35 && e.frozen <= 0) {
      const at = v3(e.pos.x - dx * e.radius * 0.9, 0.6, e.pos.z - dz * e.radius * 0.9);
      e.block();
      this.hero.bounce(1);
      this.vfx.sparks(at, 0xbfd8ff, 26, 9);
      this.vfx.ring(at, ELEMENTS.ice, 1.7, 0.35);
      this.vfx.flash(at, ELEMENTS.light, 1.1);
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('shieldHint'), '#bfd8ff', 1.1);
      this.app.shake(0.3);
      this.app.hitstop(0.07);
      sfx.wall(3);
      buzz(30);
      return;
    }
    if (e.def.prickly && !e.bald && e.frozen <= 0 && !e.bubble) {
      if (this.hero.element === 'fire') {
        e.setBald();
        this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('singed'), '#ffb060', 1.3);
      } else if (!this.pricked.has(e)) {
        this.pricked.add(e);
        this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('pricked'), '#d8ff90', 1.1);
        this.hurt(e.atk * 0.35, 'wind');
        if (this.state !== 'fly') return;
      }
    }
    if (e.def.drummer) e.offbeat = true;
    this.combo++;
    const comboMult = 1 + Math.min(this.combo - 1, 14) * 0.12 * (1 + this.stats.combo);
    let dmg = this.power * comboMult * (1 + this.wallCharge * 0.25);
    // A sleeper takes the first ram full in the tummy.
    const nap = e.asleep && e.frozen <= 0;
    if (nap) dmg *= 3;
    this.wallCharge = 0;
    const el = this.hero.element;
    const at = v3(e.pos.x - dx * e.radius * 0.8, 0.7, e.pos.z - dz * e.radius * 0.8);
    e.hit(dx, dz, e.def.boss ? 0.7 : 1);
    this.hero.bounce(1);
    this.vfx.impact(at, el);
    this.vfx.flash(at, ELEMENTS.light, 1.6);
    sfx.hit(Math.min(12, this.combo), e.pos.x);
    sfx[el]();
    this.app.hitstop(this.combo > 6 ? 0.075 : 0.045);
    this.app.shake(0.24 + Math.min(this.combo, 10) * 0.02);
    this.app.wave(at, 0.45);
    this.app.aberrate(0.5);
    buzz(18);
    this.app.ui.combo(this.combo);
    this.quest('combo', this.combo);
    this.trail.width = 1.15 * (1 + Math.min(this.combo, 10) * 0.065);
    if (this.combo === 5) {
      this.app.flash(0xffffff, 0.2);
      this.hero.face.react('happy', 1);
      this.app.cutin('happy', `×5 ${t('combo')}`, '#ff4d9a');
    }
    if (this.combo >= 8) {
      this.app.world.party(2.5);
      this.vfx.ring(at, { core: 0xffffff, mid: pick([0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff]), dark: 0 }, 3.6, 0.6);
    }
    this.addUlt(4);
    // Squeezed between the fox and a wall: flattened like a pancake.
    const wx = Math.abs(e.pos.x) > BOUNDS.x - e.radius - 0.55 && Math.sign(e.pos.x) === Math.sign(dx) && Math.abs(dx) > 0.55;
    const wz = Math.abs(e.pos.z) > BOUNDS.z - e.radius - 0.55 && Math.sign(e.pos.z) === Math.sign(dz) && Math.abs(dz) > 0.55;
    const flat = !e.def.boss && (wx || wz);
    const top = v3(e.pos.x + rand(-0.3, 0.3), e.top * 0.75, e.pos.z);
    if (flat) {
      dmg *= 1.35;
      e.squish();
      this.app.ui.comic(top, t('squish'), true);
      this.vfx.dust(v3(e.pos.x + (wx ? Math.sign(dx) * e.radius : 0), 0.4, e.pos.z + (wz ? Math.sign(dz) * e.radius : 0)), 18, 0xfff0d8, 1.6);
      sfx.boing();
    } else if (this.combo % 3 === 1 || Math.random() < 0.25) this.app.ui.comic(top, pick(t('comic')), this.combo >= 5);
    this.damage(e, dmg, { element: el, react: true, direct: true, dir: [dx, dz] });
    // The ninth radiance form: every sixth ram calls a star down.
    if (this.stats.form >= 9 && this.combo % 6 === 0) this.after(0.15, () => this.starStrike(e));
    if (e.def.bowl && !e.dead && e.frozen <= 0 && !e.skate) this.bowl(e, dx, dz);
    if (e.def.shell && !e.dead && e.frozen <= 0 && !e.hidden) {
      e.setShell(true);
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('tucked'), '#e8c0ff', 1.1);
    } else if (e.hidden && !e.dead) {
      // The closed shell is a springboard.
      const v = this.hero.vel, speed = Math.hypot(v.x, v.z);
      if (speed > 0.5) v.multiplyScalar(Math.min(MAX_SPEED * this.reach, speed * 1.45) / speed);
      sfx.boing();
    }
    this.tricks(e);
    if (!e.dead && Math.random() < 0.2) this.chatter(e, 'say_ouch');
    if (this.has('chain') && this.combo % 4 === 0) this.chain(e, 3, this.power * 0.7, 'bolt');
  }

  // The answers of the island natives to being rammed.
  tricks(e) {
    const at = v3(e.pos.x, 0.7, e.pos.z), up = v3(e.pos.x, e.top, e.pos.z), V = this.vfx;
    if (e.def.sticky && e.frozen <= 0 && !e.dead) {
      this.hero.vel.multiplyScalar(GUM);
      this.app.ui.floatText(up, t('stuck'), '#ff8ac8', 1.2);
      this.strand(e);
      sfx.voice('squeak', 0.5);
    }
    if (e.def.crumbly && e.bites < 3) {
      e.bite();
      V.debris(at, 14, 0.8, 0xc8782c);
      sfx.crate();
      this.heal(Math.round(this.maxHp * 0.04));
      if (!e.dead) {
        e.atk = Math.round(e.atk * 1.12);
        this.chatter(e, 'say_bite');
      }
    }
    if (e.def.chime && e.frozen <= 0 && e.rang !== this.turns) {
      e.rang = this.turns;
      e.ring();
      sfx.reaction();
      this.app.ui.floatText(up, t('chime'), '#8ad8ff', 1.4);
      for (let i = 0; i < 3; i++) this.after(i * 0.12, () => V.ring(v3(at.x, 0.3, at.z), ELEMENTS.ice, 2.5 + i * 1.6, 0.55));
      this.alive().filter((o) => o !== e && Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < CHIME + o.radius).forEach((o, i) => this.after(0.1 + i * 0.06, () => {
        if (o.dead) return;
        o.hit((o.pos.x - at.x) * 0.3, (o.pos.z - at.z) * 0.3, 1);
        this.damage(o, this.power * 0.6, { element: 'ice' });
      }));
    }
  }

  // Gum stretches from the fox back to where she got stuck.
  strand(e) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xff5cac, emissive: 0x60103a, roughness: 0.2, transparent: true });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), mat);
    this.scene.add(mesh);
    this.strands.push({ mesh, e, t: 0 });
  }

  stepStrands(dt) {
    for (let i = this.strands.length - 1; i >= 0; i--) {
      const s = this.strands[i], h = this.hero.position;
      s.t += dt;
      const from = v3(s.e.pos.x, 0.55, s.e.pos.z), to = v3(h.x, 0.55, h.z), len = from.distanceTo(to);
      s.mesh.position.copy(from);
      s.mesh.lookAt(to);
      const thin = Math.max(0.012, 0.13 / (1 + len));
      s.mesh.scale.set(thin, thin, len);
      s.mesh.material.opacity = 1 - Math.max(0, s.t - 0.6) * 3;
      if (s.t > 0.93 || len > 5 || s.e.dead) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose(); s.mesh.material.dispose();
        this.strands.splice(i, 1);
      }
    }
  }

  // The first ram of every turn finds only snow and laughter.
  dodge(e, v) {
    if (e.frozen > 0 || e.asleep) return false;
    if (e.dodged === this.turns) return this.clock - e.dodgedAt < 0.5;
    e.dodged = this.turns;
    e.dodgedAt = this.clock;
    const len = Math.hypot(v.x, v.z) || 1;
    let nx = -v.z / len, nz = v.x / len;
    if (Math.abs(e.pos.x + nx * 1.7) > BOUNDS.x - e.radius) { nx = -nx; nz = -nz; }
    const x = clamp(e.pos.x + nx * 1.7, -BOUNDS.x + e.radius, BOUNDS.x - e.radius);
    const z = clamp(e.pos.z + nz * 1.7, -BOUNDS.z + e.radius, BOUNDS.z - 3);
    this.vfx.dust(v3(e.pos.x, 0.3, e.pos.z), 16, 0xeaf6ff, 1.2);
    e.walk = v3(x - e.pos.x, 0, z - e.pos.z);
    e.walkT = 0;
    e.face?.react('tongue', 1.4);
    this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('miss'), '#bfe8ff', 1.3);
    sfx.voice('wheee', 0.5);
    return true;
  }

  // A speech bubble over a creature (or the fox).
  chatter(who, key, follow) {
    const hero = who === this.hero;
    const list = t(key), i = Math.floor(Math.random() * list.length);
    if (!this.app.ui.say(follow || (() => (hero ? v3(who.position.x, 2, who.position.z) : v3(who.pos.x, who.top + 0.3, who.pos.z))), list[i])) return;
    // Who is speaking decides the voice: the fox, a big grumbler or a squeaky little one.
    const kind = hero ? 'fox' : key === 'say_yum' ? 'imp' : key === 'say_woke' || key === 'say_morning' || who.def.boss || who.radius > 0.6 ? 'brute' : 'imp';
    speak(`${key}_${kind}_${i}`, { level: 'bark', pan: hero ? 0 : who.pos.x / 5 });
  }

  chain(from, count, dmg, element) {
    const targets = this.alive().filter((e) => e !== from)
      .sort((a, b) => a.pos.distanceToSquared(from.pos) - b.pos.distanceToSquared(from.pos)).slice(0, count);
    let prev = from;
    targets.forEach((e, i) => {
      const a = v3(prev.pos.x, 0.8, prev.pos.z), b = v3(e.pos.x, 0.8, e.pos.z);
      this.after(i * 0.07, () => {
        this.vfx.lightning(a, b, ELEMENTS.bolt, 0.4, 0.3);
        this.vfx.flash(b, ELEMENTS.bolt, 1.4);
        sfx.bolt();
        if (!e.dead) { e.hit(0, 0, 0.5); this.damage(e, dmg, { element }); }
      });
      prev = e;
    });
  }

  damage(e, amount, { element, react = false, direct = false, reaction = false, dir = [0, 0] } = {}) {
    if (e.dead || (e.under && amount < 9999)) return;
    if (e.bubble && amount < 9999) return this.pop(e);
    if (e.asleep) this.wake(e, true);
    let pending = null;
    if (react && element) {
      if (e.status && e.status !== element) {
        pending = REACTIONS[[e.status, element].sort().join('+')];
        e.setStatus(null);
        e.burn = 0;
      } else {
        this.applyStatus(e, element, dir);
      }
    }
    let dmg = amount;
    // The golden ward lets only a trickle through until the lamps burn.
    if (e.warded && amount < 9999) {
      dmg *= WARD;
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('warded'), '#8af4ff', 0.9);
    }
    if (e.phased && direct && !pending) {
      dmg *= 0.4;
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t(e.def.shut ? 'shut' : 'phased'), '#d8c8ff', 0.9);
    }
    if (direct && e.def.armor && !pending && e.frozen <= 0) {
      dmg *= e.def.armor;
      if (Math.random() < 0.4) this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('blocked'), '#cfd8e8', 0.9);
    }
    if (direct && e.hidden) dmg *= e.def.jack ? 0.4 : 0.15;
    if (direct && e.def.jack && !e.hidden) dmg *= 1.5;
    if (e.def.boss) dmg *= 1 + this.stats.boss;
    const crit = direct && Math.random() < this.stats.crit;
    if (crit) {
      dmg *= 2;
      const at = v3(e.pos.x, e.top * 0.9, e.pos.z);
      this.app.ui.floatText(at, t('crit'), '#ffe14a', 1.3);
      this.vfx.sparks(at, 0xffe14a, 18, 9);
      sfx.crit();
    }
    dmg = Math.max(1, Math.round(dmg * rand(0.92, 1.08)));
    if (e.titan) titanHit(Math.min(dmg, e.hp));
    e.hp -= dmg;
    const big = reaction || this.combo >= 5;
    this.app.ui.damage(v3(e.pos.x + rand(-0.4, 0.4), e.top * 0.3, e.pos.z), dmg, reaction ? '#ffffff' : ELEMENTS[element || 'light'].ui, big);
    if (e.def.thief && direct) {
      const extra = 3;
      this.coins += extra;
      this.app.ui.coinBurst(v3(e.pos.x, 1, e.pos.z), 4, this.coins);
      sfx.coin();
    }
    if (e.hp <= 0) this.kill(e);
    if (pending) this.react(pending, e);
  }

  applyStatus(e, element, dir) {
    e.setStatus(element);
    if (element === 'fire') e.burn = 2;
    if (element === 'ice' && !e.def.boss) e.setFrozen(1);
    if (element === 'wind' && !e.def.boss) this.shove(e, dir[0] * 0.8, dir[1] * 0.8);
    if (element === 'bolt') {
      const near = this.alive().find((o) => o !== e && o.pos.distanceTo(e.pos) < 2.6);
      if (near) this.chain(e, 1, this.power * 0.35, 'bolt');
    }
  }

  shove(e, dx, dz) {
    if (e.def.boss) return;
    e.slide = e.slide || v3();
    e.slide.x += dx * 5;
    e.slide.z += dz * 5;
  }

  react(kind, origin) {
    const center = v3(origin.pos.x, 0.6, origin.pos.z);
    const mult = (this.has('alchemy') ? 1.6 : 1) * (hasTail(4) ? 1.15 : 1);
    this.quest('react');
    this.props.blast(center, 2.8);
    const base = this.power * mult * this.stats.react;
    const within = (rad) => this.alive().filter((e) => Math.hypot(e.pos.x - center.x, e.pos.z - center.z) < rad + e.radius);
    const nm = t('r_' + kind);
    const colors = { steam: '#bfefff', plasma: '#e58cff', shatter: '#8fe8ff', tornado: '#ffa040', blizzard: '#aee4ff', storm: '#ffe14a' };
    this.app.ui.reaction(nm, colors[kind]);
    this.app.hitstop(0.14);
    this.app.world.darken(0.6);
    this.app.shake(0.75);
    this.app.aberrate(1.4);
    this.app.wave(center, 1.3);
    this.app.punch(1);
    sfx.reaction(kind);
    speak(`a_r_${kind}`);
    buzz([30, 40, 50]);
    this.addUlt(8);
    const hitAll = (list, dmg, fx) => list.forEach((e, i) => this.after(0.05 + i * 0.05, () => {
      if (e.dead) return;
      e.hit((e.pos.x - center.x) * 0.3, (e.pos.z - center.z) * 0.3, 1.4);
      fx?.(e);
      this.damage(e, dmg, { reaction: true });
    }));
    const V = this.vfx, E = ELEMENTS;

    if (kind === 'steam') {
      V.impact(center, 'fire', true);
      V.burst(center, { core: 0xf0fbff, mid: 0x8fc8e4, dark: 0x3c5c94 }, 1.6, 0.75);
      V.ring(center, E.ice, 4.2, 0.7);
      for (let i = 0; i < 40; i++) V.alpha.emit({ x: center.x, y: 0.4, z: center.z, vx: rand(-6, 6), vy: rand(0, 4), vz: rand(-6, 6), life: rand(0.8, 1.6), s0: 0.6, s1: 2.3, color: 0xcfe6f4, alpha: 0.3, drag: 3, shape: SHAPE.smoke, spin: rand(-1, 1) });
      this.app.flash(0xeaf8ff, 0.45);
      hitAll(within(3), base * 2.4);
    } else if (kind === 'plasma') {
      const pl = { core: 0xffc8fa, mid: 0xf028d0, dark: 0x4a10c8 };
      V.burst(center, pl, 2.1, 0.65);
      V.ring(center, pl, 4, 0.6);
      V.pillar(center, pl, 0.6, 9, 0.8, 0.4);
      for (let i = 0; i < 9; i++) { const a0 = (i / 9) * TAU; V.lightning(center, v3(center.x + Math.cos(a0) * 3.2, 0.1, center.z + Math.sin(a0) * 3.2), pl, 0.35, 0.4, rand(0, 0.15)); }
      V.sparks(center, pl.mid, 40, 12);
      V.light(center, pl.mid, 70, 0.7);
      this.app.flash(0xff8af0, 0.35);
      hitAll(within(3), base * 2.6, (e) => V.lightning(center, v3(e.pos.x, 0.8, e.pos.z), pl, 0.6, 0.35));
    } else if (kind === 'shatter') {
      V.impact(center, 'ice', true);
      V.iceSpikes(center, 1.5);
      V.lightning(v3(center.x, 10, center.z - 2), center, E.bolt, 1.3, 0.45);
      V.decal(center, 'crack', 0xcdeeff, 3, 2.5);
      this.app.flash(0xdff6ff, 0.5);
      hitAll([origin], base * 4.2);
      hitAll(within(2.2).filter((e) => e !== origin), base * 1.4);
    } else if (kind === 'tornado') {
      V.pillar(center, E.fire, 1.15, 5.5, 1.3, 1.2);
      V.pillar(center, E.fire, 1.6, 3.2, 1.2, 1.7);
      V.blaze(center, { n: 12, radius: 1.5, w: 0.9, h: 2.4, dur: 1.5, ring: true });
      V.blaze(center, { n: 5, radius: 0.5, w: 1.1, h: 3.4, dur: 1.4 });
      V.pillar(center, E.wind, 0.6, 6.5, 1.2, 2.2);
      V.burst(center, E.fire, 1.5, 0.7);
      for (let i = 0; i < 70; i++) {
        const a0 = i * 0.55, h0 = (i / 70) * 4.5, rr = 0.5 + h0 * 0.3;
        V.alpha.emit({ x: center.x + Math.cos(a0) * rr, y: 0.2 + h0, z: center.z + Math.sin(a0) * rr, vx: -Math.sin(a0) * 4.5, vy: rand(0.5, 2), vz: Math.cos(a0) * 4.5, life: rand(0.5, 0.9), s0: rand(0.5, 0.9), s1: 0.1, color: pick([0xff5a10, 0xff9a18, 0xc81e1e]), boost: 1.4, drag: 3, shape: SHAPE.flame, rot: rand(-0.5, 0.5), delay: i * 0.008 });
      }
      V.ring(center, E.fire, 4.5, 0.9);
      V.decal(center, 'scorch', 0x140804, 3.4);
      V.light(center, E.fire.mid, 60, 1.2);
      for (let i = 0; i < 60; i++) {
        const a = rand(0, TAU), rr = rand(0.5, 2);
        V.add.emit({ x: center.x + Math.cos(a) * rr, y: rand(0, 1), z: center.z + Math.sin(a) * rr, vx: -Math.sin(a) * 8, vy: rand(2, 8), vz: Math.cos(a) * 8, life: rand(0.5, 1.2), s0: rand(0.3, 0.8), s1: 0.05, color: pick([0xff7a18, 0xffc43a, 0xd4143c]), boost: 2, drag: 2, shape: SHAPE.flame, delay: rand(0, 0.5) });
      }
      const list = within(3.8);
      list.forEach((e) => this.shove(e, (center.x - e.pos.x) * 0.35, (center.z - e.pos.z) * 0.35));
      hitAll(list, base * 1.9, (e) => { e.burn = 2; e.setStatus('fire'); });
    } else if (kind === 'blizzard') {
      V.burst(center, E.ice, 1.8, 0.6);
      V.ring(center, E.ice, 5, 0.8);
      V.pillar(center, E.ice, 0.9, 5, 1.1, 1);
      V.decal(center, 'frost', 0x8ad8ff, 4.2);
      for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU; V.iceSpikes(v3(center.x + Math.cos(a0) * 2.4, 0, center.z + Math.sin(a0) * 2.4), 0.45, 0.1 + i * 0.015); }
      for (let i = 0; i < 80; i++) V.add.emit({ x: center.x, y: rand(0.2, 2), z: center.z, vx: rand(-9, 9), vy: rand(-1, 2), vz: rand(-9, 9), life: rand(0.7, 1.4), s0: rand(0.1, 0.34), color: 0xdff6ff, boost: 1.6, drag: 2.6, spin: rand(-6, 6), shape: SHAPE.snow });
      this.app.flash(0xcfefff, 0.4);
      hitAll(within(4.2), base * 1.3, (e) => { V.iceSpikes(e.pos, 0.6); if (!e.def.boss) e.setFrozen(2); });
    } else if (kind === 'storm') {
      this.app.flash(0xfff6b0, 0.45);
      const list = this.alive();
      for (let i = 0; i < Math.max(4, list.length); i++) {
        const e = list[i % list.length];
        if (!e) break;
        this.after(i * 0.11, () => {
          const to = v3(e.pos.x, 0.5, e.pos.z);
          V.impact(to, 'bolt');
          sfx.bolt();
          this.app.shake(0.3);
          if (!e.dead) { e.hit(0, 0, 0.8); this.damage(e, base * (i < list.length ? 1.5 : 0.6), { reaction: true }); }
        });
      }
    }
    this.app.tutorialDone('react');
  }

  kill(e) {
    e.dead = true;
    e.hp = 0;
    // The friends jump out of their skins.
    for (const o of this.alive()) { o.face?.react('surprised', 0.9); o.sq.kick(6); }
    if (e.chief) { this.goalDone = true; this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('chiefDown'), '#ffe14a', 1.5); }
    countBeast(e.type);
    gainXp(e.def.boss ? 25 : 2);
    this.addUlt(10);
    this.quest('kills');
    const coins = Math.round(e.def.coins * (1 + save.up.luck * UPGRADE_STEP.luck) * (this.has('greed') ? 1.5 : 1) * this.coinMult);
    const here = v3(e.pos.x, 0.6, e.pos.z);
    // A rebuilt snowman stays broken the second time.
    if (e.def.split && !e.rebuilt) {
      for (const s of e.def.splitN === 1 ? [0.5] : [-1, 1]) {
        const child = this.spawn(e.def.split, [clamp(e.pos.x + s * 0.8, -BOUNDS.x + 0.6, BOUNDS.x - 0.6), e.pos.z]);
        child.spawnT = 0.15;
      }
      sfx.splash();
      this.vfx.debris(here, 16, 1, e.def.splitN === 1 ? 0xeaf6ff : 0x7ae88a);
    }
    if (e.def.zap) this.after(0.25, () => this.zap(here));
    if (e.def.memory) this.remember(here);
    e.skate = null;
    e.setBubble(false);
    if (e.def.conjurer) this.alive().forEach((o) => o.bubble && this.pop(o));
    if (e.def.prickly) this.after(0.4, () => {
      if (this.state === 'over') return;
      this.app.ui.floatText(here, t('flowerHeal'), '#ff9ac8', 1.1);
      this.vfx.glints(here, 0xff7ab8, 14, 0.8);
      this.heal(Math.round(this.maxHp * 0.08));
    });
    if (e.eaten) this.spitBack(e);
    // Nobody left above ground: the moles have to come out.
    this.after(0.6, () => { const rest = this.alive(); if (rest.length && rest.every((o) => o.under)) rest.forEach((o) => this.surface(o)); });
    if (e.def.shut) { this.vfx.confetti(here, 44, 1.3); this.fireworks(1); }
    if (e.def.volatile) this.after(0.3, () => this.props.explode(here, 2.3, this.power * 1.4));
    // Kill-cam on the last foe standing.
    if (!e.def.boss && !this.alive().length && this.state !== 'ult') {
      this.app.slowmo(0.3, 0.8);
      this.app.focus(v3(e.pos.x, 0.9, e.pos.z), 0.42);
      this.after(0.4, () => { if (this.state !== 'over') this.app.focus(null); });
    }
    this.coins += coins;
    this.app.ui.hideEnemy(e);
    if (e.def.boss) {
      // Cinematic boss defeat: the camera dives in, slow motion, a chain of blasts, release.
      this.app.slowmo(0.3, 1.6);
      this.app.focus(v3(e.pos.x, 1, e.pos.z), 0.55);
      const dive = this.app.focusPoint;
      this.after(1.6, () => { if (this.app.focusPoint === dive) this.app.focus(null); });
      this.after(0.8, () => { this.app.ui.waveBanner(t('bossDown'), ''); this.fireworks(3); speak('a_bossDown'); });
      for (let i = 0; i < 6; i++) this.after(i * 0.12, () => {
        const at = v3(e.pos.x + rand(-1, 1), rand(0.4, 2.4), e.pos.z + rand(-1, 1));
        this.vfx.burst(at, pick([ELEMENTS.light, ELEMENTS.fire, ELEMENTS.gloom]), rand(0.8, 1.5), 0.5);
        this.vfx.sparks(at, 0xfff0a0, 20, 10);
        this.app.shake(0.45);
        sfx.crit();
      });
    }
    // Now and then the loser leaves in style, with a few last words.
    const exit = !e.def.boss && !e.def.split && !e.def.volatile && !e.def.memory && Math.random() < 0.55 ? pick(['rocket', 'balloon']) : undefined;
    if (exit) {
      sfx.voice(exit === 'rocket' ? 'wheee' : 'squeak', 0.7);
      const at = v3();
      this.chatter(e, 'say_bye', () => (e.popAt ? at.copy(e.popAt).setY(e.popAt.y + 0.7) : v3(e.pos.x, e.top, e.pos.z)));
    }
    this.after(e.def.boss ? 0.7 : 0.02, () => e.die(() => {
      const at = exit && e.popAt ? e.popAt.clone() : v3(e.pos.x, 0.7, e.pos.z);
      this.vfx.release(at, e.def.boss ? 2.6 : 1);
      // The stolen light flies back into the fox's lantern.
      const motes = e.def.boss ? 9 : 2;
      for (let i = 0; i < motes; i++) this.after(i * 0.07, () => this.shots.push({
        from: at.clone().add(v3(rand(-0.6, 0.6), rand(0, 0.8), rand(-0.6, 0.6))), to: this.hero.position, lift: 0.8, element: 'light', shape: SHAPE.star, t: 0, p: v3(),
        done: () => { const h = this.hero.position; this.vfx.glints(v3(h.x, 0.9, h.z), 0xfff0a0, 3, 0.3); sfx.mote(); },
      }));
      this.deathShow(at, e.def.boss);
      this.app.wave(at, e.def.boss ? 1.6 : 0.7);
      this.app.shake(e.def.boss ? 1 : 0.35);
      if (e.def.boss) { this.app.flash(0xffffff, 0.7); sfx.reaction(); }
      sfx.pop();
      this.app.ui.coinBurst(at, Math.min(8, 1 + Math.floor(coins / 4)), this.coins);
      this.after(0.1, () => {
        this.enemies.splice(this.enemies.indexOf(e), 1);
        e.dispose();
      });
    }, exit));
    if (this.has('vamp')) this.heal(6);
    if (e.def.boss) this.alive().forEach((m) => this.after(0.9, () => this.damage(m, 9999, {})));
  }

  // Every pop looks a little different.
  deathShow(at, boss) {
    const V = this.vfx;
    const RAINBOW = [0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff, 0xff8ad0];
    let kind;
    do { kind = Math.floor(Math.random() * 5); } while (kind === this.lastShow);
    this.lastShow = kind;
    const spray = (n, o) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(0.3, 1); V.add.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * o.v * s, vy: rand(o.up[0], o.up[1]), vz: Math.sin(a) * o.v * s, life: rand(o.life[0], o.life[1]), s0: rand(o.s[0], o.s[1]), s1: o.s1 ?? 0.02, color: pick(o.colors), boost: o.boost ?? 2, gravity: o.g ?? 3, drag: o.drag ?? 2, shape: o.shape, spin: rand(-6, 6), delay: o.delay ? rand(0, o.delay) : 0 }); } };
    if (kind === 0) spray(22, { v: 3, up: [1, 4], life: [0.8, 1.6], s: [0.22, 0.4], colors: [0xff6a9a, 0xff9ac0], g: -1, shape: SHAPE.heart, boost: 1.6 });
    else if (kind === 1) spray(30, { v: 4, up: [0, 3], life: [0.9, 1.8], s: [0.16, 0.42], colors: [0x9fe8ff, 0xd0f8ff, 0xc8a0ff], g: -2, shape: SHAPE.bubble, boost: 1.4 });
    else if (kind === 2) for (let k = 0; k < 3; k++) {
      // Little fireworks.
      const p = v3(at.x + rand(-1, 1), at.y + rand(1.2, 2.4), at.z + rand(-0.8, 0.8)), c = pick(RAINBOW);
      this.after(0.1 + k * 0.14, () => {
        for (let i = 0; i < 34; i++) { const a = rand(0, TAU), b = Math.acos(rand(-1, 1)); V.add.emit({ x: p.x, y: p.y, z: p.z, vx: Math.sin(b) * Math.cos(a) * 5, vy: Math.cos(b) * 5, vz: Math.sin(b) * Math.sin(a) * 5, life: rand(0.5, 1), s0: 0.16, s1: 0.02, color: c, boost: 3, gravity: 3.5, drag: 3, shape: SHAPE.glint }); }
        sfx.pop();
      });
    } else if (kind === 3) spray(26, { v: 4.5, up: [1, 5], life: [0.9, 1.6], s: [0.2, 0.36], colors: RAINBOW, g: 6, shape: SHAPE.star });
    else spray(34, { v: 2.5, up: [2, 5], life: [1.2, 2.2], s: [0.16, 0.3], colors: [0x8ae86a, 0xffd0e8, 0xffffff, 0xffc44a], g: 2.5, drag: 2.5, shape: this.chapter === 1 ? SHAPE.snow : this.chapter === 2 ? SHAPE.flame : SHAPE.leaf });
    if (boss) for (let k = 0; k < 8; k++) this.after(0.2 + k * 0.18, () => { V.confetti(v3(rand(-3, 3), 0.5, rand(-4, 2)), 24, 1.4); sfx.pop(); });
  }

  // The companion takes its turn after the fox. Returns how long the gloom should wait.
  spiritTurn() {
    const s = this.spirit;
    if (!s || !this.alive().some((e) => !e.under)) return 0;
    if (++this.spiritWait < SPIRITS[s.id].every) return 0;
    this.spiritWait = 0;
    s.cast();
    const k = (1 + (this.spiritLevel - 1) * 0.3) * (1 + this.stats.pet);
    const foes = this.alive().filter((e) => !e.under);
    const from = () => v3(s.position.x, s.body.position.y, s.position.z);
    const shoot = (to, element, done, delay = 0) => this.after(delay, () => this.shots.push({ from: from(), to, element, shape: s.shape, t: 0, done, p: v3() }));
    const aimAt = (e) => v3(e.pos.x, e.top * 0.45, e.pos.z);
    const V = this.vfx;
    this.app.ui.floatText(from(), t('sp_' + s.id), '#fff0a0', 1.1);
    sfx.voice('yip', 0.45);
    if (s.id === 'ember') {
      const e = foes.reduce((a, b) => (b.hp < a.hp ? b : a));
      shoot(aimAt(e), 'fire', () => { V.impact(aimAt(e), 'fire', true); sfx.fire(); this.damage(e, this.power * 1.1 * k, { element: 'fire', react: true }); });
    } else if (s.id === 'leaf') {
      shoot(v3(this.hero.position.x, 0.8, this.hero.position.z), 'wind', () => {
        this.shielded = true;
        V.ring(this.hero.position, ELEMENTS.wind, 2.6, 0.6);
        V.confetti(this.hero.position, 16, 0.6);
        sfx.perk();
      });
      const e = foes.reduce((a, b) => (b.pos.distanceTo(this.hero.position) < a.pos.distanceTo(this.hero.position) ? b : a));
      shoot(aimAt(e), 'wind', () => { V.impact(aimAt(e), 'wind'); sfx.wind(); this.shove(e, (e.pos.x - this.hero.position.x) * 0.4, -0.8); this.damage(e, this.power * 0.6 * k, { element: 'wind', react: true }); }, 0.15);
    } else if (s.id === 'drop') {
      shoot(v3(this.hero.position.x, 1.2, this.hero.position.z), 'light', () => {
        const h = this.hero.position;
        this.heal(Math.round(12 * k));
        sfx.splash();
        V.pillar(h, ELEMENTS.ice, 0.8, 4, 0.8, 0.6);
        for (let i = 0; i < 26; i++) V.add.emit({ x: h.x + rand(-0.6, 0.6), y: rand(0.1, 0.6), z: h.z + rand(-0.6, 0.6), vy: rand(1, 3), life: rand(0.6, 1.2), s0: rand(0.1, 0.26), color: 0x9fe8ff, boost: 2, shape: SHAPE.bubble });
      });
    } else if (s.id === 'frost') {
      const e = foes.reduce((a, b) => (b.cd < a.cd ? b : a));
      shoot(aimAt(e), 'ice', () => {
        V.impact(aimAt(e), 'ice', true);
        sfx.ice();
        if (!e.def.boss && !e.dead) e.setFrozen(1);
        this.damage(e, this.power * 0.6 * k, { element: 'ice', react: true });
      });
    } else if (s.id === 'bee') {
      [...foes].sort(() => Math.random() - 0.5).slice(0, 3).forEach((e, i) => shoot(aimAt(e), 'bolt', () => { V.impact(aimAt(e), 'bolt'); sfx.bolt(); this.damage(e, this.power * 0.55 * k, { element: 'bolt', react: true }); }, i * 0.14));
    } else if (s.id === 'nib') {
      shoot(v3(this.hero.position.x, 1.1, this.hero.position.z), 'light', () => {
        this.heal(Math.round(9 * k));
        this.addUlt(22 * k);
        sfx.reveal();
        V.ring(this.hero.position, ELEMENTS.ice, 2.4, 0.6);
        for (let i = 0; i < 18; i++) V.add.emit({ x: this.hero.position.x + rand(-0.7, 0.7), y: rand(0.3, 1.2), z: this.hero.position.z + rand(-0.5, 0.5), vy: rand(0.6, 1.8), life: rand(0.8, 1.4), s0: rand(0.14, 0.3), s1: 0.02, color: pick([0xff9ac0, 0x8fe8ff, 0xffe0a0]), boost: 2.2, shape: SHAPE.heart });
      });
    } else {
      foes.forEach((e, i) => shoot(aimAt(e), 'light', () => { V.flash(aimAt(e), ELEMENTS.light, 1.4); V.glints(aimAt(e), 0xfff0a0, 8, 0.5); sfx.orb(); this.damage(e, this.power * 0.3 * k, { element: 'light' }); }, i * 0.1));
      this.addUlt(14 * k);
    }
    return 0.9;
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt / 0.45;
      const k = Math.min(1, s.t);
      s.p.lerpVectors(s.from, s.to, k * k);
      s.p.y += Math.sin(k * Math.PI) * 1.8 + (s.lift || 0) * k;
      const el = ELEMENTS[s.element];
      this.vfx.add.emit({ x: s.p.x, y: s.p.y, z: s.p.z, life: 0.06, s0: 0.8, color: el.mid, boost: 2.6, shape: SHAPE.glow });
      for (let n = 0; n < 2; n++) this.vfx.add.emit({ x: s.p.x + rand(-0.12, 0.12), y: s.p.y + rand(-0.12, 0.12), z: s.p.z + rand(-0.12, 0.12), vy: rand(-0.4, 0.6), life: rand(0.25, 0.5), s0: rand(0.16, 0.34), s1: 0.02, color: pick([el.mid, el.core]), boost: 2.4, shape: s.shape, spin: rand(-6, 6) });
      if (k >= 1) { this.shots.splice(i, 1); s.done(); }
    }
  }

  land() {
    this.hero.vel.set(0, 0, 0);
    this.hero.setState('idle');
    this.hero.bounce(0.6);
    this.minis = [];
    const p = v3(this.hero.position.x, 0.4, this.hero.position.z);
    this.vfx.dust(p, 8);
    this.setState('resolve');
    if (this.has('boom') && this.combo > 0) {
      this.vfx.impact(p, this.hero.element, true);
      this.app.wave(p, 0.8);
      this.app.shake(0.5);
      sfx.crit();
      this.props.blast(p, 2.4);
      this.alive().filter((e) => e.pos.distanceTo(this.hero.position) < 2.4 + e.radius)
        .forEach((e) => { e.hit(e.pos.x - p.x, e.pos.z - p.z, 1); this.damage(e, this.power * 1.5, { element: this.hero.element, react: true }); });
    }
    this.app.ui.clearHint();
    if (this.combo >= 6) { this.hero.cheer(); this.app.ui.praise(this.combo); this.chatter(this.hero, 'say_yay'); }
    if (this.combo >= 8) this.fireworks(Math.min(4, this.combo - 6));
    else if (this.combo === 0) { this.hero.face.react('sad', 0.9); this.chatter(this.hero, 'say_oops'); }
  }

  // ---- gloom turn ---------------------------------------------------------------
  gloomTurn() {
    this.setState('enemy');
    this.app.ui.turn(false);
    let delay = 0.1;
    // Halfway down, a boss loses its temper before anyone else moves.
    const boss = !this.titan && this.alive().find((e) => e.def.boss && !e.raged && e.hp <= e.maxHp / 2);
    if (boss) { this.enrage(boss); delay += 2.2; }
    for (const e of this.alive()) if (e.def.phase) { e.setPhased(!e.phased); if (e.def.shut) sfx.tick(e.phased ? 1 : 2); }
    for (const e of this.alive()) if (e.hidden) e.setShell(false);
    // The drum goes first, so the beat shortens everyone's countdown this turn.
    for (const e of this.alive()) if (e.def.drummer && e.frozen <= 0) { this.after(delay, () => !e.dead && this.drum(e)); delay += 0.5; }
    for (const e of this.alive()) {
      if (e.burn > 0) {
        e.burn--;
        const target = e;
        this.after(delay, () => {
          if (target.dead) return;
          this.vfx.burst(v3(target.pos.x, 0.6, target.pos.z), ELEMENTS.fire, 0.6, 0.4);
          target.hit(0, 0, 0.3);
          this.damage(target, this.power * 0.4, { element: 'fire' });
          if (target.burn === 0 && target.status === 'fire') target.setStatus(null);
        });
        delay += 0.08;
      }
    }
    for (const e of this.alive()) {
      if (e.frozen > 0) {
        e.setFrozen(e.frozen - 1);
        this.after(delay, () => this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('frozen'), '#9fe4ff', 0.9));
        continue;
      }
      if (e.def.bomb) { this.after(delay, () => !e.dead && this.tick(e)); delay += 0.45; continue; }
      if (e.def.rebuild) { this.after(delay, () => !e.dead && this.reassemble(e)); delay += 0.4; continue; }
      if (e.def.memory) continue;
      // A drummer with a band only drums; left alone, he fights.
      if (e.def.drummer && this.alive().length > 1) { this.after(delay, () => !e.dead && this.advance(e)); continue; }
      if (e.def.conjurer && this.alive().some((o) => this.canBubble(o, e))) {
        if (--e.cd <= 0) { e.cd = e.def.cd; this.after(delay, () => !e.dead && this.blow(e)); delay += 0.7; }
        else this.after(delay, () => !e.dead && this.advance(e));
        continue;
      }
      if (e.asleep) { if (--e.naps <= 0) this.after(delay, () => !e.dead && e.asleep && this.wake(e, false)); continue; }
      if (e.def.burrow) { this.after(delay, () => !e.dead && this.dig(e)); delay += 0.6; continue; }
      if (e.def.glutton && this.orbs.length) { this.after(delay, () => !e.dead && this.gobble(e)); delay += 0.75; }
      if (e.def.thief) { this.after(delay, () => !e.dead && this.sneak(e)); delay += 0.35; continue; }
      e.cd--;
      if (e.def.healer && e.cd <= 0) {
        e.cd = e.def.cd;
        this.after(delay, () => !e.dead && this.mend(e));
        delay += 0.55;
        continue;
      }
      if (e.cd > 0) { this.after(delay, () => !e.dead && this.advance(e)); continue; }
      e.cd = e.def.cd;
      this.after(delay, () => !e.dead && this.enemyAttack(e));
      delay += e.def.boss ? 1.1 : isCrowd(this.chapter) ? 0.22 : 0.45;
    }
    this.after(delay + 0.8, () => {
      if (this.state !== 'enemy') return;
      this.spawnOrbs();
      this.startTurn();
    });
  }

  enrage(boss) {
    boss.raged = true;
    this.addUlt(35);
    boss.atk = Math.round(boss.atk * 1.08);
    const at = v3(boss.pos.x, 0.1, boss.pos.z), app = this.app, V = this.vfx;
    app.focus(v3(boss.pos.x, 1.3, boss.pos.z), 0.5);
    const look = app.focusPoint;
    this.after(1.7, () => { if (app.focusPoint === look) app.focus(null); });
    app.ui.waveBanner(t('rage'), t('rageSub'));
    speak('a_rage', { delay: 0.3 });
    boss.face?.react('angry', 3);
    boss.sq.kick(7);
    sfx.voice('roar', 0.9);
    app.world.darken(0.7);
    for (let i = 0; i < 3; i++) this.after(i * 0.22, () => {
      V.ring(at, i === 1 ? ELEMENTS.fire : ELEMENTS.gloom, 3 + i * 1.8, 0.7);
      app.shake(0.6); app.wave(at, 1.1); buzz(30);
    });
    V.pillar(at, ELEMENTS.fire, boss.radius * 1.1, 9, 1.6, 0.6);
    V.decal(at, 'crack', 0xff7a50, 7, 4);
    app.flash(0xff5030, 0.3);
    // The roar brings two stones down: the field changes, and so do the bank shots.
    this.after(0.7, () => {
      for (let i = 0; i < 2; i++) {
        const [x, z] = this.freeSpot(0.6);
        this.props.create('rock', 0.55, [x, z]).fallen = true;
        const spot = v3(x, 0.2, z);
        V.debris(spot, 18, 1.2);
        V.dust(spot, 18, 0xd8c8b0, 1.6);
        V.pillar(spot, ELEMENTS.fire, 0.4, 8, 0.4, 0.2);
      }
      sfx.explode();
      app.shake(0.8);
    });
  }

  // A salute for something spectacular.
  fireworks(n) {
    for (let i = 0; i < n; i++) this.after(0.1 + i * 0.22, () => {
      this.vfx.firework(v3(rand(-3, 3), rand(2.4, 4.6), rand(-4.5, 0)), pick([0xff4d6d, 0xffd04a, 0x4cd8ff, 0x8affb0, 0xc98cff]), pick([0xffffff, 0xfff0a0, 0xff9ac0]));
      this.app.shake(0.14);
      sfx.pop();
    });
  }

  wake(e, rude) {
    e.asleep = false;
    e.cd = e.def.cd;
    const at = v3(e.pos.x, e.top, e.pos.z);
    this.app.ui.floatText(at, t(rude ? 'woke' : 'yawned'), rude ? '#ff8ab0' : '#bfe0ff', rude ? 1.4 : 1.1);
    e.face?.react(rude ? 'angry' : 'sleepy', 2);
    e.sq.kick(rude ? 7 : 3);
    sfx.voice(rude ? 'squeak' : 'mew', 0.5);
    this.after(0.35, () => !e.dead && this.chatter(e, rude ? 'say_woke' : 'say_morning'));
    if (rude) this.vfx.sparks(at, 0xfff0a0, 22, 8);
  }

  // The penguin slides off across the arena.
  bowl(e, dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    e.skate = v3((dx / l) * 15, 0, (dz / l) * 15);
    e.skated = new Set();
    e.walk = e.slide = null;
    sfx.voice('wheee', 0.55);
    this.vfx.ring(v3(e.pos.x, 0.1, e.pos.z), ELEMENTS.ice, 2.2, 0.4);
  }

  stepSkate(e, dt) {
    const v = e.skate;
    e.pos.addScaledVector(v, dt);
    for (const [axis, limit] of [['x', BOUNDS.x], ['z', BOUNDS.z]]) {
      const max = limit - e.radius;
      if (Math.abs(e.pos[axis]) <= max) continue;
      e.pos[axis] = Math.sign(e.pos[axis]) * max;
      v[axis] *= -1;
      this.vfx.sparks(v3(e.pos.x, 0.5, e.pos.z), 0xbfeaff, 14, 6);
      sfx.wall(4);
    }
    // The penguin glances off the boulders too.
    for (const p of this.props.items) {
      if (!p.heavy) continue;
      const nx = e.pos.x - p.x, nz = e.pos.z - p.z, d = Math.hypot(nx, nz) || 0.001, min = p.radius + e.radius;
      const dot = (v.x * nx + v.z * nz) / d;
      if (d >= min || dot >= 0) continue;
      v.x -= (2 * dot * nx) / d; v.z -= (2 * dot * nz) / d;
      e.pos.x = p.x + (nx / d) * min; e.pos.z = p.z + (nz / d) * min;
      sfx.wall(4);
    }
    for (const o of this.alive()) {
      if (o === e || o.under || e.skated.has(o)) continue;
      const nx = o.pos.x - e.pos.x, nz = o.pos.z - e.pos.z, d = Math.hypot(nx, nz) || 0.001;
      if (d > e.radius + o.radius) continue;
      e.skated.add(o);
      const at = v3(o.pos.x, 0.8, o.pos.z);
      o.hit(nx / d, nz / d, o.def.boss ? 0.7 : 1.4);
      this.shove(o, (nx / d) * 1.4, (nz / d) * 1.4);
      this.combo++;
      this.app.ui.combo(this.combo);
      this.vfx.impact(at, 'ice');
      this.app.shake(0.4);
      this.app.hitstop(0.05);
      sfx.boing();
      sfx.hit(Math.min(12, this.combo), e.pos.x);
      this.damage(o, this.power * 1.2, {});
      if (e.skated.size === 2) {
        this.app.ui.floatText(v3(e.pos.x, 2, e.pos.z), t('strikeAll'), '#ffe14a', 1.8);
        speak('a_strike');
        this.fireworks(2);
        this.addUlt(12);
      }
    }
    v.multiplyScalar(Math.exp(-1.5 * dt));
    if (v.length() < 2.6 || e.frozen > 0) e.skate = null;
  }

  drum(e) {
    const rest = this.alive().filter((o) => o !== e);
    if (e.offbeat) {
      e.offbeat = false;
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('offbeat'), '#bfe0ff', 1.2);
      return;
    }
    const slow = rest.filter((o) => o.cd > 1 && !o.def.memory && !o.def.bomb);
    if (!slow.length) return;
    e.drumRoll();
    const at = v3(e.pos.x, 0.1, e.pos.z);
    for (let i = 0; i < 3; i++) this.vfx.ring(at, ELEMENTS.fire, 2 + i * 1.3, 0.5, i * 0.14);
    for (let i = 0; i < 3; i++) this.after(i * 0.14, () => sfx.boing());
    this.app.shake(0.2);
    slow.forEach((o) => {
      o.cd--;
      o.sq.kick(5);
      this.app.ui.floatText(v3(o.pos.x, o.top, o.pos.z), t('hurry'), '#ffb0c0', 0.9);
    });
  }

  canBubble(o, by) { return o !== by && !o.dead && !o.under && !o.bubble && !o.def.boss && !o.def.memory && !o.def.conjurer; }

  blow(e) {
    if (e.frozen > 0) return;
    const list = this.alive().filter((o) => this.canBubble(o, e));
    if (!list.length) return;
    // The toughest friend left gets the bubble.
    const o = list.reduce((a, b) => (b.hp > a.hp ? b : a));
    e.conjure();
    sfx.voice('hoo', 0.4);
    this.shots.push({
      from: v3(e.pos.x + 0.6, 1.3, e.pos.z), to: v3(o.pos.x, o.top * 0.5, o.pos.z), lift: 1.4, element: 'ice', shape: SHAPE.bubble, t: 0, p: v3(),
      done: () => {
        if (o.dead) return;
        o.setBubble(true);
        this.app.ui.floatText(v3(o.pos.x, o.top, o.pos.z), t('bubbled'), '#bfeaff', 1.1);
        sfx.pop();
      },
    });
  }

  pop(e) {
    e.setBubble(false);
    const at = v3(e.pos.x, e.top * 0.5, e.pos.z);
    this.vfx.ring(at, ELEMENTS.ice, e.radius * 3, 0.4);
    this.vfx.glints(at, 0xbfeaff, 20, 0.9);
    this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('popped'), '#dff4ff', 1.2);
    e.sq.kick(4);
    sfx.pop();
  }

  // Down into the mound, or up out of it somewhere else.
  dig(e) {
    if (e.frozen > 0) return;
    if (e.under) {
      this.surface(e);
      if (--e.cd <= 0) { e.cd = e.def.cd; this.after(0.35, () => !e.dead && this.enemyAttack(e)); }
      return;
    }
    // Never hide when there is nobody else to hit.
    if (!this.alive().some((o) => o !== e && !o.under)) {
      if (--e.cd <= 0) { e.cd = e.def.cd; this.enemyAttack(e); }
      return;
    }
    e.under = true;
    e.burn = 0;
    e.setStatus(null);
    e.onBurrow(true);
    this.vfx.debris(v3(e.pos.x, 0.3, e.pos.z), 14, 0.9, 0x8a5a3a);
    this.vfx.dust(e.pos, 16, 0xd8b08a, 1.2);
    sfx.boing();
  }

  surface(e) {
    if (!e.under) return;
    const spot = this.freeSpot(e.radius);
    e.pos.set(spot[0], 0, spot[1]);
    e.under = false;
    e.onBurrow(false);
    e.face?.react('smug', 1.6);
    const at = v3(spot[0], 0.4, spot[1]);
    this.vfx.debris(at, 20, 1.2, 0x8a5a3a);
    this.vfx.ring(v3(spot[0], 0.1, spot[1]), ELEMENTS.wind, 2.2, 0.45);
    this.vfx.dust(at, 18, 0xd8b08a, 1.4);
    this.app.ui.floatText(v3(spot[0], e.top, spot[1]), t('peekaboo'), '#ffd8a0', 1.3);
    sfx.voice('yip', 0.4);
  }

  // The frog's tongue snatches the nearest orb.
  gobble(e) {
    if (e.frozen > 0 || !this.orbs.length) return;
    const o = this.orbs.reduce((a, b) => (b.group.position.distanceTo(e.pos) < a.group.position.distanceTo(e.pos) ? b : a));
    this.orbs.splice(this.orbs.indexOf(o), 1);   // no longer there for the fox
    e.squashNode.updateWorldMatrix(true, false);
    const mouth = e.squashNode.localToWorld(v3(0, 0.45, 0.66));
    const target = o.group.position.clone();
    const tongue = new THREE.Group();
    const pink = new THREE.MeshStandardMaterial({ color: 0xff6a8a, roughness: 0.3, emissive: 0x5a1020 });
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 1, 10).translate(0, 0.5, 0), pink);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), pink);
    tongue.add(rope, tip);
    this.scene.add(tongue);
    const tool = { tongue, orb: o };
    (this.tongues ||= new Set()).add(tool);
    e.face?.react('surprised', 0.6);
    sfx.boing();
    const up = v3(0, 1, 0), dir = v3(), end = v3();
    this.vfx.tween(0.6, (k) => {
      const reach = k < 0.45 ? k / 0.45 : Math.max(0, 1 - (k - 0.45) / 0.55);
      end.lerpVectors(mouth, target, reach);
      dir.subVectors(end, mouth);
      rope.position.copy(mouth);
      rope.scale.y = Math.max(0.01, dir.length());
      rope.quaternion.setFromUnitVectors(up, dir.normalize());
      tip.position.copy(end);
      if (k >= 0.45) { o.group.position.copy(end); o.group.scale.setScalar(Math.max(0.15, reach)); }
    }, () => {
      this.dropTongue(tool);
      if (e.dead) return;
      e.eaten++;
      e.baseScale *= 1.1;
      e.radius *= 1.07;
      e.top *= 1.08;
      e.sq.kick(8);
      e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.2));
      e.face?.react('happy', 1.6);
      this.vfx.ring(v3(e.pos.x, 0.1, e.pos.z), ELEMENTS[o.el], 2.4, 0.5);
      this.vfx.glints(v3(e.pos.x, 1, e.pos.z), ELEMENTS[o.el].mid, 16, 0.8);
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('yum'), '#b8ff7a', 1.4);
      this.chatter(e, 'say_yum');
      sfx.heal();
    });
  }

  dropTongue(tool) {
    for (const g of [tool.tongue, tool.orb.group]) {
      this.scene.remove(g);
      g.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
    }
    this.tongues.delete(tool);
  }

  // Everything the frog swallowed comes back with interest.
  spitBack(e) {
    const from = v3(e.pos.x, 0.9, e.pos.z);
    this.addUlt(25 * e.eaten);
    this.coins += 12 * e.eaten;
    this.app.ui.floatText(v3(e.pos.x, e.top + 0.3, e.pos.z), t('spat'), '#b8ff7a', 1.4);
    for (let i = 0; i < e.eaten * 6; i++) this.after(i * 0.05, () => this.shots.push({
      from: from.clone().add(v3(rand(-0.6, 0.6), rand(0, 0.8), rand(-0.6, 0.6))), to: this.hero.position, lift: 1, element: pick(ORB_ELEMENTS), shape: SHAPE.star, t: 0, p: v3(),
      done: () => { sfx.mote(); },
    }));
    this.vfx.confetti(from, 30, 1.1);
  }

  // Losing the same road stage again and again makes it a little kinder.
  roadStrength() {
    const ease = 1 - 0.08 * Math.min(4, save.road.stage === this.road.n ? save.road.fails : 0);
    const m = MUTATORS[this.road.mutator] || {};
    return { hp: this.road.scale.hp * ease * (m.hp || 1), atk: this.road.scale.atk * ease * (m.atk || 1) };
  }

  starStrike(e) {
    if (e.dead || this.state === 'over') return;
    const at = v3(e.pos.x, 0.5, e.pos.z);
    this.vfx.pillar(at, ELEMENTS.light, 0.55, 9, 0.6, 0.2);
    this.vfx.ring(at, ELEMENTS.light, 2.2, 0.45);
    this.vfx.glints(at, 0xfff0a0, 16, 0.9);
    this.app.shake(0.3);
    sfx.mote();
    this.damage(e, this.power * 0.6, {});
  }

  // A popped jellyfish shares its spark with everyone around.
  zap(at) {
    const near = this.alive().filter((o) => Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < 3.8 + o.radius);
    this.vfx.ring(at, ELEMENTS.bolt, 3.8, 0.5);
    near.forEach((o, i) => this.after(i * 0.09, () => {
      if (o.dead) return;
      const to = v3(o.pos.x, o.top * 0.5, o.pos.z);
      this.vfx.lightning(at, to, ELEMENTS.bolt, 0.5, 0.35);
      this.vfx.impact(to, 'bolt');
      sfx.bolt();
      o.hit(o.pos.x - at.x, o.pos.z - at.z, 0.6);
      this.damage(o, this.power * 1.1, { element: 'bolt', react: true });
    }));
  }

  // A broken memory jar gives its warmth back.
  remember(at) {
    this.addUlt(40);
    this.heal(Math.round(this.maxHp * 0.12));
    this.app.ui.floatText(v3(at.x, 1.8, at.z), t('remembered'), '#ffe08a', 1.5);
    this.hero.face.react('happy', 1.2);
    sfx.reveal();
    this.vfx.pillar(v3(at.x, 0, at.z), ELEMENTS.light, 0.8, 5, 0.8, 0.4);
    for (let i = 0; i < 10; i++) this.after(i * 0.05, () => this.shots.push({
      from: at.clone().add(v3(rand(-0.4, 0.4), rand(0, 0.6), rand(-0.4, 0.4))), to: this.hero.position, lift: 0.8, element: 'light', shape: SHAPE.heart, t: 0, p: v3(),
      done: () => { const h = this.hero.position; this.vfx.glints(v3(h.x, 0.9, h.z), 0xff9ac0, 3, 0.3); sfx.mote(); },
    }));
  }

  // The snow head wobbles twice, then pulls itself a new body.
  reassemble(e) {
    const at = v3(e.pos.x, 0.5, e.pos.z);
    if (--e.turnsLeft > 0) {
      e.sq.kick(5);
      this.vfx.dust(e.pos, 8, 0xf0f8ff, 0.8);
      this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), '☃ ' + e.turnsLeft, '#bfe8ff', 1.3);
      return;
    }
    e.dead = true;
    this.app.ui.hideEnemy(e);
    this.enemies.splice(this.enemies.indexOf(e), 1);
    e.dispose();
    const c = this.spawn(e.def.rebuild, [at.x, at.z]);
    c.rebuilt = true;
    c.hp = Math.round(c.maxHp * 0.6);
    this.vfx.debris(at, 22, 1.2, 0xeaf6ff);
    this.vfx.ring(at, ELEMENTS.ice, 2.6, 0.5);
    this.app.ui.floatText(v3(at.x, c.top, at.z), t('rebuilt'), '#bfe8ff', 1.4);
    sfx.splash();
  }

  // The Forgetling hides the fox's courage in a jar: her ultimate drains into it.
  forget(e) {
    const h = this.hero.position;
    const x = clamp(e.pos.x + (Math.random() < 0.5 ? -1 : 1) * rand(1.9, 2.8), -BOUNDS.x + 0.8, BOUNDS.x - 0.8);
    const jar = this.spawn(e.def.minion, [x, clamp(e.pos.z + rand(1.2, 2.6), -BOUNDS.z + 1, 1.5)]);
    const to = v3(jar.pos.x, 0.8, jar.pos.z);
    this.ult = 0;
    e.sq.kick(5);
    this.hero.face.react('surprised', 1.6);
    this.app.flash(0x6ac8ff, 0.3);
    sfx.voice('squeak', 0.4);
    for (let i = 0; i < 12; i++) this.after(i * 0.06, () => this.shots.push({
      from: v3(h.x + rand(-0.5, 0.5), rand(0.7, 1.5), h.z + rand(-0.4, 0.4)), to, lift: 0.4, element: 'light', shape: SHAPE.glint, t: 0, p: v3(), done: () => this.vfx.glints(to, 0xffd890, 3, 0.25),
    }));
    this.app.ui.floatText(v3(h.x, 2.2, h.z), t('forgot'), '#bfe8ff', 1.3);
    this.after(0.5, () => this.chatter(this.hero, 'say_forgot'));
  }

  // Firecracker pumpkin: one number down, and at zero it goes off.
  tick(e) {
    e.setCount(e.count - 1);
    e.sq.kick(5);
    const at = v3(e.pos.x, 0.7, e.pos.z);
    if (e.count > 0) {
      this.vfx.ring(at, ELEMENTS.fire, 1.2 + (3 - e.count) * 0.4, 0.4);
      sfx.tick(e.count);
      return;
    }
    e.dead = true;
    this.app.ui.hideEnemy(e);
    this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), t('boom'), '#ffb050', 1.8);
    this.props.explode(at, 2.4, this.power * 1.2);
    this.vfx.decal(at, 'scorch', 0x140804, 3.6);
    this.enemies.splice(this.enemies.indexOf(e), 1);
    e.dispose();
    this.hurt(e.atk, 'fire');
  }

  // The moth heals the most battered friend along a ribbon of light.
  mend(e) {
    const friend = this.alive().filter((o) => o !== e && o.hp < o.maxHp)
      .sort((a, b) => (b.maxHp - b.hp) - (a.maxHp - a.hp))[0];
    e.sq.kick(4);
    if (!friend) return this.advance(e);
    const n = Math.min(friend.maxHp - friend.hp, Math.round(friend.maxHp * 0.3));
    const a = v3(e.pos.x, 1, e.pos.z), b = v3(friend.pos.x, friend.top * 0.5, friend.pos.z), p = v3();
    for (let i = 0; i < 28; i++) {
      const k = i / 27;
      p.lerpVectors(a, b, k);
      this.vfx.add.emit({ x: p.x, y: p.y + Math.sin(k * Math.PI) * 1.1, z: p.z, vy: rand(0, 0.5), life: 0.5, s0: 0.26, s1: 0.03, color: i % 2 ? 0x7dffb0 : 0xe8fff0, boost: 2.6, delay: k * 0.3, shape: i % 3 ? SHAPE.glint : SHAPE.heart });
    }
    sfx.heal();
    this.after(0.3, () => {
      if (friend.dead) return;
      friend.hp = Math.min(friend.maxHp, friend.hp + n);
      friend.sq.kick(4);
      this.vfx.ring(v3(friend.pos.x, 0.1, friend.pos.z), ELEMENTS.wind, friend.radius * 2.6, 0.5);
      this.app.ui.floatText(v3(friend.pos.x, friend.top, friend.pos.z), `+${n}`, '#7dffa8', 1.2);
    });
  }

  // The magpie hops away from the fox and finally flies off with the sack.
  sneak(e) {
    if (e.frozen > 0) return;
    if (--e.turnsLeft <= 0) {
      e.dead = true;
      this.app.ui.hideEnemy(e);
      this.app.ui.toast(t('thiefGone'));
      sfx.voice('hehe', 0.5);
      this.flights.push({ e, t: 0 });
      return;
    }
    const spot = this.freeSpot(e.radius);
    e.walk = v3(spot[0] - e.pos.x, 0, spot[1] - e.pos.z);
    e.walkT = 0;
    e.sq.kick(-5);
    this.vfx.dust(e.pos, 8, 0xffe8b0, 0.8);
    this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), String(e.turnsLeft), '#ffd45a', 1.3);
  }

  // Zarya's echo sprints across the field through every foe.
  echoDash() {
    const echo = new Echo(this.scene, this.vfx, 2.3);
    echo.flying = true;
    echo.hero.setState('fly');
    const foes = this.alive().sort((a, b) => b.pos.z - a.pos.z);
    const points = [v3(-6, 0, 7), ...foes.map((e) => v3(e.pos.x, 0, e.pos.z)), v3(3.5, 0, -7.5)];
    if (points.length < 3) points.splice(1, 0, v3(0, 0, 0));
    this.dash = { echo, curve: new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.6), t: 0, hit: new Set(), at: v3() };
    this.miniTrails[0].clear();
    this.miniTrails[0].ribbon.setColors(ELEMENTS.light);
    this.app.ui.floatText(v3(0, 2.4, 2), t('zarya'), '#fff0b0', 1.6);
    speak('a_zarya', { level: 'talk' });
    sfx.voice('wheee', 0.7);
    sfx.reveal();
  }

  updateDash(dt) {
    const d = this.dash;
    if (!d) return;
    d.t += dt / 1.7;
    const k = Math.min(1, d.t), h = d.echo.hero;
    d.curve.getPointAt(k, d.at);
    d.curve.getTangentAt(k, h.vel).multiplyScalar(18);
    h.root.position.copy(d.at);
    d.echo.update(dt, this.clock);
    const trail = v3(d.at.x, 0.9, d.at.z);
    this.miniTrails[0].push(trail);
    for (let i = 0; i < 3; i++) this.vfx.add.emit({ x: d.at.x + rand(-0.7, 0.7), y: rand(0.1, 1.8), z: d.at.z + rand(-0.7, 0.7), vy: rand(0.2, 1.4), life: rand(0.6, 1.4), s0: rand(0.16, 0.4), s1: 0.02, color: pick([0xfff0b0, 0xffc878, 0xffffff]), boost: 2.6, drag: 1.5, shape: pick([SHAPE.glint, SHAPE.star, SHAPE.heart]), spin: rand(-4, 4) });
    for (const e of this.alive()) {
      if (d.hit.has(e) || Math.hypot(d.at.x - e.pos.x, d.at.z - e.pos.z) > e.radius + 1) continue;
      d.hit.add(e);
      const at = v3(e.pos.x, 0.8, e.pos.z);
      this.vfx.impact(at, 'fire');
      this.vfx.ring(at, ELEMENTS.light, 2.6, 0.5);
      this.app.shake(0.4);
      this.app.hitstop(0.05);
      sfx.hit(3 + d.hit.size);
      e.hit(h.vel.x * 0.03, h.vel.z * 0.03, 1.2);
      this.damage(e, this.power * 1.4, { element: 'light', reaction: true });
    }
    if (k >= 1) {
      this.vfx.release(v3(d.at.x, 1.2, d.at.z), 1.6);
      d.echo.dispose();
      this.dash = null;
    }
  }

  // Creatures creep towards the hero between attacks.
  advance(e) {
    if (e.def.boss || this.gimmick?.holds) return;
    const dx = this.hero.position.x - e.pos.x, dz = this.hero.position.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 2) return;
    e.walk = v3((dx / d) * e.def.move + rand(-0.4, 0.4), 0, (dz / d) * e.def.move);
    e.walkT = 0;
    e.sq.kick(-3);
    this.vfx.dust(e.pos, 5, 0xc8b0e0, 0.6);
  }

  enemyAttack(e) {
    const target = v3(this.hero.position.x, 0.6, this.hero.position.z);
    if (e.def.boss) {
      e.bossTurns++;
      if (!e.def.forget && e.bossTurns % 3 === 2 && this.alive().length < 4) {
        this.app.ui.floatText(v3(e.pos.x, e.top, e.pos.z), '!!', '#ff7ad9', 1.5);
        this.spawn(e.def.minion);
        this.spawn(e.def.minion);
        return;
      }
      if (e.def.forget && e.bossTurns % 3 === 2 && this.alive().filter((o) => o.def.memory).length < 2) return this.forget(e);
    }
    if (e.def.ranged) {
      const kind = e.def.ranged;
      const shots = e.def.boss ? 3 : 1;
      e.hit(0, -0.6, 0.6);
      e.face?.react('angry', 1);
      e.flashT = 0;
      e.onShoot?.();
      for (let i = 0; i < shots; i++) this.after(0.18 + i * 0.16, () => {
        if (e.dead) return;
        sfx.enemyShot();
        this.projectiles.push({ from: v3(e.pos.x, e.top * 0.6, e.pos.z), to: target.clone().add(v3((i - (shots - 1) / 2) * 0.4, 0, 0)), t: 0, kind, dmg: e.atk / shots, p: v3() });
      });
    } else {
      e.attack(this.hero.position, () => this.hurt(e.atk, 'gloom'));
    }
  }

  hurt(amount, element) {
    if (this.state === 'over') return;
    const p = v3(this.hero.position.x, 0.7, this.hero.position.z);
    if (this.shielded) {
      this.shielded = false;
      this.vfx.ring(p, ELEMENTS.ice, 2.4, 0.5);
      this.vfx.sparks(p, 0x9ff4ff, 30, 8);
      this.app.ui.floatText(p, t('blocked'), '#8ff4ff', 1.3);
      sfx.ice();
      return;
    }
    const dmg = Math.round(amount * rand(0.9, 1.1) * (1 - this.stats.guard));
    this.hp = Math.max(0, this.hp - dmg);
    this.hero.hurt();
    this.vfx.impact(p, element);
    this.app.ui.damage(p, dmg, '#ff5470', true);
    this.app.shake(0.55);
    this.app.aberrate(1);
    this.app.flash(0xff1040, 0.22);
    this.app.hitstop(0.08);
    sfx.hurt(!!(Math.random() < 0.5 && sayOne('fox_hurt', 3, { level: 'bark' })));
    buzz(60);
    if (this.hp <= 0) this.defeat();
  }

  heal(n) {
    if (this.hp >= this.maxHp) return;
    this.hp = Math.min(this.maxHp, this.hp + n);
    const p = v3(this.hero.position.x, 0.7, this.hero.position.z);
    this.vfx.glints(p, 0x7dffb0, 9);
    this.app.ui.floatText(p, `+${n}`, '#7dffa8', 1.1);
  }

  addUlt(n) {
    const before = this.ult;
    this.ult = Math.min(100, this.ult + n * (1 + save.up.ult * UPGRADE_STEP.ult) * this.stats.ult * (this.has('star') ? 2 : 1) * (hasTail(5) ? 1.15 : 1));
    if (before < 100 && this.ult >= 100) { this.app.ui.ultReady(); sfx.perk(); }
  }

  // Spirit Fox: cinematic cast, meteor shower on everything, rainbow finale.
  useUlt() {
    if (this.ult < 100 || this.state !== 'aim') return;
    this.ult = 0;
    this.quest('ult');
    this.app.tutorialDone('ult');
    this.cancelAim();
    this.app.ui.turn(true);
    this.setState('ult');
    const h = this.hero, p = h.position, V = this.vfx;
    h.setState('cast');
    this.app.cutin('determined', t('ult'), '#ffb52a');
    this.app.world.setDim(1);
    this.app.focus(v3(p.x, 1.2, p.z), 0.55);
    this.app.slowmo(0.55, 1.1);
    sfx.ult();
    speak('a_ult', { delay: 0.15 });
    buzz([20, 60, 20, 60, 80]);
    V.pillar(p, ELEMENTS.light, 1.4, 10, 1.6, 0.6);
    V.ring(p, ELEMENTS.light, 3.5, 1);
    for (let i = 0; i < 90; i++) {
      const a = rand(0, TAU), rr = rand(2, 4);
      V.add.emit({ x: p.x + Math.cos(a) * rr, y: rand(0.2, 3), z: p.z + Math.sin(a) * rr, vx: -Math.cos(a) * rr * 2.2, vy: rand(-0.5, 1), vz: -Math.sin(a) * rr * 2.2, life: rand(0.6, 0.95), s0: rand(0.15, 0.4), s1: 0.02, color: pick([0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff]), boost: 3, drag: 1, shape: SHAPE.glint, delay: rand(0, 0.5) });
    }
    // A ring of fire rises around the fox as the sky opens.
    V.blaze(p, { n: 16, radius: 1.8, w: 0.98, h: 1.9, dur: 2.2, ring: true, delay: 0.15 });
    this.after(1.0, () => {
      this.app.focus(null);
      this.app.wave(v3(p.x, 1, p.z), 1.4);
      const list = this.alive();
      if (save.seen.s10) this.after(0.5, () => this.echoDash());
      list.forEach((e, i) => {
        for (let k = 0; k < 2; k++) {
          const target = v3(e.pos.x + (k ? rand(-0.4, 0.4) : 0), 0.3, e.pos.z + (k ? rand(-0.4, 0.4) : 0));
          V.meteor(target, () => {
            this.app.shake(0.5);
            this.app.wave(target, 0.7);
            this.app.flash(0xffd080, 0.16);
            sfx.fire();
            sfx.hit(4 + i);
            if (!e.dead) { e.hit(rand(-0.5, 0.5), rand(-0.5, 0.5), 1.2); this.damage(e, this.power * 2.3, { element: 'fire', reaction: k === 1 }); }
          }, i * 0.16 + k * 0.55);
        }
      });
      for (let i = 0; i < 6; i++) V.meteor(v3(rand(-BOUNDS.x, BOUNDS.x), 0.1, rand(-BOUNDS.z, BOUNDS.z)), null, rand(0, 1.3));
      this.after(1, () => this.props.blast(v3(), 20));
      this.after(1.5 + list.length * 0.16, () => {
        const colors = [0xff4d6d, 0xffe14a, 0x3dfaa4, 0x4cc9ff, 0xa06bff];
        colors.forEach((c, i) => V.ring(v3(0, 0, 0), { core: 0xffffff, mid: c, dark: c }, 8, 0.9, i * 0.09, 0.1 + i * 0.02));
        this.app.flash(0xffffff, 0.5);
        this.app.wave(v3(0, 0, 0), 1.6);
        this.app.shake(0.8);
        sfx.reaction();
        this.app.world.setDim(0);
        h.setState('idle');
        h.cheer();
        this.after(0.9, () => this.state === 'ult' && this.startTurn());
      });
    });
  }

  waveCleared() {
    if (this.state === 'perk' || this.state === 'over') return;
    this.wave++;
    if (this.stats.regen && this.hp > 0) this.heal(Math.round(this.maxHp * this.stats.regen));
    if (this.endless) { gainXp(12); eventAdd(3); save.dust += 3; persist(); }
    if (this.titan) return this.titanEnd();
    if (this.goalDone) return this.winByGoal();
    if (this.goal === 'rescue' && this.cagesLeft && this.wave >= this.waves.length) return this.reinforce();
    if (this.waves && this.wave >= this.waves.length) return this.victory();
    this.setState('perk');
    this.app.platform.gameplay(false);
    this.hero.setState('victory');
    this.after(0.9, () => {
      this.app.ui.perks(rollPerks(this.perks), (perk) => {
        this.takePerk(perk);
        this.event = null;
        this.hero.root.scale.setScalar(this.hero.size * (this.has('giant') ? 1.22 : 1));
        sfx.perk();
        const p = v3(this.hero.position.x, 0.5, this.hero.position.z);
        this.vfx.pillar(p, ELEMENTS.light, 0.9, 6, 0.9, 0.5);
        this.vfx.glints(p, 0xfff0a0, 18, 1.2);
        this.hero.setState('idle');
        this.startWave();
      }, () => rollPerks(this.perks));
    });
  }

  victory() {
    this.setState('over');
    this.app.platform.gameplay(false);
    this.hero.setState('victory');
    this.app.slowmo(0.6, 0.6);
    this.after(0.4, () => {
      sfx.win();
      speak('a_victory', { delay: 0.3 });
      this.after(1.8, () => sayOne('fox_win', 2));
      const p = v3(this.hero.position.x, 0.5, this.hero.position.z);
      for (let i = 0; i < 4; i++) this.after(i * 0.35, () => {
        this.vfx.confetti(v3(rand(-3, 3), 0.5, rand(-3, 3)), 40, 1.2);
        sfx.pop();
      });
      this.vfx.pillar(p, ELEMENTS.light, 1.2, 9, 1.8, 0.3);
      for (let i = 0; i < 3; i++) this.vfx.ring(v3(p.x, 0, p.z), ELEMENTS.light, 2 + i, 0.9, i * 0.18, 0.1);
      this.vfx.shower(p, 90);
      this.vfx.glints(p, 0xfff0a0, 24, 1.4);
      this.app.flash(0xfff0c0, 0.35);
      this.app.ui.clearHud();
      this.app.triumph(this.hero.position);
    });
    const ratio = this.hp / this.maxHp;
    const stars = ratio >= 0.75 ? 3 : ratio >= 0.4 ? 2 : 1;
    const bonus = Math.round((this.road ? stageCoins(this.road.n) : 40 + this.chapter * 20 + this.stage * 5) * (1 + save.up.luck * UPGRADE_STEP.luck) * this.coinMult);
    this.quest('win');
    if (stars === 3 || this.stage === 4) for (let i = 0; i < 3; i++) this.after(0.5 + i * 0.45, () => this.fireworks(2));
    gainXp(this.road ? stageXp(this.road.n) : 30 + stars * 6 + this.chapter * 6);
    this.spirit?.cheer();
    this.after(2.6, () => this.app.onVictory(this, stars, this.coins + bonus));
  }

  // Time is up, or the giant is down.
  titanEnd() {
    if (this.state === 'over') return;
    this.setState('over');
    this.app.platform.gameplay(false);
    this.hero.setState(this.hp > 0 ? 'victory' : 'defeat');
    this.app.slowmo(0.6, 0.5);
    persist();
    sfx.win();
    this.vfx.confetti(v3(this.hero.position.x, 0.5, this.hero.position.z), 50, 1.3);
    this.after(1.4, () => this.app.onTitan(this));
  }

  defeat() {
    if (this.titan) return this.titanEnd();
    if (this.state === 'over') return;
    this.setState('over');
    this.app.platform.gameplay(false);
    this.hero.setState('defeat');
    this.app.slowmo(0.35, 1);
    this.projectiles.length = 0;
    sfx.lose();
    speak('a_defeat', { delay: 0.4 });
    this.after(2.2, () => sayOne('fox_lose', 1));
    this.after(0.9, () => this.app.onDefeat(this));
  }

  revive() {
    analytics.levelResume();
    this.revived = true;
    this.hp = this.maxHp;
    this.ult = 100;
    this.timers.length = 0;
    this.shots.length = 0;
    this.projectiles.length = 0;
    const p = v3(this.hero.position.x, 0.5, this.hero.position.z);
    this.vfx.pillar(p, ELEMENTS.fire, 1.3, 9, 1.4, 1);
    this.vfx.impact(p, 'fire', true);
    this.app.wave(p, 1.4);
    this.app.flash(0xffd080, 0.6);
    this.hero.setState('idle');
    this.hero.cheer();
    this.alive().forEach((e) => { e.cd = e.def.cd + 1; });
    this.app.ui.ultReady();
    this.setState('intro');
    this.after(0.8, () => this.startTurn());
  }

  // ---- per frame ------------------------------------------------------------------
  update(dt) {
    this.clock += dt;
    this.stateT += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i];
      if (!timer) continue;
      timer.t -= dt;
      if (timer.t <= 0) { this.timers.splice(i, 1); timer.fn(); }
    }

    if (!save.seen.drag || this.ghost) this.guide();
    if (this.state === 'aim' || this.state === 'enemy') this.antics(dt);
    if (this.state === 'fly') this.stepFlight(dt);
    else if (this.state === 'resolve') {
      // A throw that touched nobody is very funny to everyone but the fox.
      if (this.mocked === false) { this.mocked = true; if (!this.combo) this.mock(); }
      const busy = this.enemies.some((e) => e.dead || e.skate) || this.shots.length;
      if (this.stateT > 0.55 && !busy && (!this.timers.length || this.stateT > 4)) {
        if (this.goalDone) this.winByGoal();
        else if (!this.alive().length) this.waveCleared();
        else if (!this.spiritDone && this.spirit) {
          this.spiritDone = true;
          this.stateT = this.spiritTurn() ? 0 : this.stateT;
        } else { this.spiritDone = false; this.gloomTurn(); }
      }
    } else if ((this.state === 'aim') && !this.alive().length && !this.enemies.length) this.waveCleared();
    else if (this.state === 'ult' && this.stateT > 8) this.startTurn();

    for (let i = this.minis.length - 1; i >= 0; i--) {
      const m = this.minis[i];
      m.life -= dt;
      m.p.addScaledVector(m.v, dt);
      m.v.multiplyScalar(Math.exp(-1.1 * dt));
      if (Math.abs(m.p.x) > BOUNDS.x - 0.25) { m.p.x = Math.sign(m.p.x) * (BOUNDS.x - 0.25); m.v.x *= -1; }
      if (Math.abs(m.p.z) > BOUNDS.z - 0.25) { m.p.z = Math.sign(m.p.z) * (BOUNDS.z - 0.25); m.v.z *= -1; }
      m.trail.push(m.p);
      this.vfx.add.emit({ x: m.p.x, y: m.p.y, z: m.p.z, life: 0.08, s0: 0.75, color: ELEMENTS[this.hero.element].mid, boost: 2.2, shape: SHAPE.glow });
      for (const q of [...this.props.items]) {
        if (!q.zone && !q.solid && Math.hypot(m.p.x - q.x, m.p.z - q.z) < q.radius + 0.25) this.props.hit(q, this.hero);
      }
      for (const e of this.alive()) {
        if (e.under || m.hit.has(e) || Math.hypot(m.p.x - e.pos.x, m.p.z - e.pos.z) > e.radius + 0.3) continue;
        m.hit.add(e);
        e.hit(m.v.x * 0.03, m.v.z * 0.03, 0.6);
        this.vfx.flash(m.p, ELEMENTS[this.hero.element], 1.2);
        this.vfx.sparks(m.p, ELEMENTS[this.hero.element].mid, 8, 5);
        this.damage(e, this.power * 0.4, { element: this.hero.element });
      }
      if (m.life <= 0) { this.vfx.glints(m.p, 0xffffff, 5, 0.3); this.minis.splice(i, 1); }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const s = this.projectiles[i];
      s.t += dt / 0.7;
      const k = Math.min(1, s.t);
      s.p.lerpVectors(s.from, s.to, k);
      s.p.y += Math.sin(k * Math.PI) * 2.2;
      const el = ELEMENTS[s.kind];
      this.vfx.add.emit({ x: s.p.x, y: s.p.y, z: s.p.z, life: 0.1, s0: 1, color: el.mid, boost: 2, shape: SHAPE.glow });
      this.vfx.add.emit({ x: s.p.x + rand(-0.1, 0.1), y: s.p.y + rand(-0.1, 0.1), z: s.p.z + rand(-0.1, 0.1), vy: rand(-0.5, 0.8), life: 0.35, s0: rand(0.25, 0.5), s1: 0.03, color: pick([el.mid, el.core]), boost: 2, shape: { fire: SHAPE.flame, ice: SHAPE.snow, wind: SHAPE.leaf, gloom: SHAPE.smoke }[s.kind], spin: rand(-6, 6) });
      if (k >= 1) { this.projectiles.splice(i, 1); this.hurt(s.dmg, s.kind); }
    }

    const hp = this.hero.position;
    for (const e of this.enemies) {
      e.hitCd -= dt;
      if (e.walk) {
        e.walkT += dt;
        const k = Math.min(1, e.walkT / 0.45);
        const step = dt / 0.45;
        e.pos.x += e.walk.x * step;
        e.pos.z += e.walk.z * step;
        e.body.position.y = Math.sin(k * Math.PI) * 0.35;
        if (k >= 1) { e.walk = null; e.body.position.y = 0; }
      }
      if (e.skate && !e.dead) this.stepSkate(e, dt);
      if (e.def.scurry && !e.dead && !e.walk && e.frozen <= 0 && !e.bubble && (this.state === 'aim' || this.state === 'fly')) {
        e.pos.x += e.run * 1.6 * dt;
        if (Math.abs(e.pos.x) > BOUNDS.x - e.radius) { e.pos.x = Math.sign(e.pos.x) * (BOUNDS.x - e.radius); e.run *= -1; }
      }
      if (e.slide) {
        e.pos.addScaledVector(e.slide, dt);
        e.slide.multiplyScalar(Math.exp(-7 * dt));
      }
      // Keep creatures apart and inside the arena.
      if (!e.dead && !e.def.boss && !e.skate) {
        for (const o of this.alive()) {
          if (o === e) continue;
          const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), min = (e.radius + o.radius) * 0.95;
          if (d < min && d > 0.001) { const push = ((min - d) / d) * 0.5; e.pos.x += dx * push; e.pos.z += dz * push; }
        }
        [e.pos.x, e.pos.z] = this.props.clear(e.pos.x, e.pos.z, e.radius * 0.9);
        e.pos.x = clamp(e.pos.x, -BOUNDS.x + e.radius, BOUNDS.x - e.radius);
        e.pos.z = clamp(e.pos.z, -BOUNDS.z + e.radius, BOUNDS.z - e.radius);
      }
      e.update(dt, this.clock, hp);
    }

    for (const o of this.orbs) {
      o.t += dt;
      o.born = Math.min(1, o.born + dt * 2);
      o.group.position.y = 0.68 + Math.sin(o.t * 2.6) * 0.12;
      o.group.scale.setScalar(1.18 * easeOut(o.born) * (1 + Math.sin(o.t * 5) * 0.05));
      o.ring.rotation.set(o.t * 1.6, o.t * 2.1, 0);
      if (Math.random() < dt * 9) {
        const g = o.group.position;
        this.vfx.add.emit({ x: g.x + rand(-0.4, 0.4), y: g.y + rand(-0.2, 0.2), z: g.z + rand(-0.4, 0.4), vy: rand(0.3, 1), life: rand(0.5, 0.9), s0: rand(0.12, 0.28), s1: 0.02, color: ELEMENTS[o.el].mid, boost: 2.6, shape: { fire: SHAPE.flame, ice: SHAPE.snow, bolt: SHAPE.glint, wind: SHAPE.leaf }[o.el], spin: rand(-4, 4) });
      }
    }

    this.hero.scared = this.state !== 'over' && this.hp / this.maxHp < 0.3;
    this.updateDash(dt);
    for (const s of this.stars) {
      s.t += dt;
      s.sprite.position.set(s.x, 0.75 + Math.sin(s.t * 3 + s.x) * 0.16 + Math.max(0, 1 - s.t * 3) * 3, s.z);
      s.sprite.material.rotation = Math.sin(s.t * 2 + s.z) * 0.5;
      if (Math.random() < dt * 4) this.vfx.add.emit({ x: s.x + rand(-0.3, 0.3), y: rand(0.4, 1.2), z: s.z, vy: 0.5, life: 0.5, s0: 0.14, s1: 0.01, color: 0xfff0a0, boost: 2.6, shape: SHAPE.glint });
    }
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i], e = f.e;
      f.t += dt;
      e.pos.y = f.t * f.t * 9;
      e.pos.x += dt * 4 * f.t;
      if (f.t < 1.1) continue;
      this.flights.splice(i, 1);
      this.enemies.splice(this.enemies.indexOf(e), 1);
      e.dispose();
    }
    this.props.update(dt);
    this.gimmick?.update(dt);
    this.stepStrands(dt);
    this.updateShots(dt);
    this.spirit?.update(dt, this.clock, hp, hp.x > 0 ? -1 : 1);

    this.bubble.visible = this.shielded;
    if (this.shielded) {
      this.bubble.position.set(hp.x, 0.75, hp.z);
      this.bubble.scale.setScalar(1.05 + Math.sin(this.clock * 4) * 0.04);
    }
    this.trail.update(dt, this.app.camera);
    this.miniTrails.forEach((tr) => tr.update(dt, this.app.camera));
  }

  dispose() {
    this.state = 'over';
    this.timers.length = 0;
    this.shots.length = 0;
    this.clearStars();
    this.dash?.echo.dispose();
    this.dash = null;
    this.hero.scared = false;
    this.gimmick?.dispose();
    this.strands.forEach((s) => { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); });
    this.props.dispose();
    [...(this.tongues || [])].forEach((tool) => this.dropTongue(tool));
    this.spirit?.dispose();
    [...this.orbs].forEach((o) => this.removeOrb(o));
    this.enemies.forEach((e) => e.dispose());
    this.enemies.length = 0;
    for (const tr of [this.trail, ...this.miniTrails]) {
      this.scene.remove(tr.ribbon.mesh);
      tr.ribbon.mesh.geometry.dispose();
      tr.ribbon.material.dispose();
    }
    for (const m of [this.dots, this.bubble]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.app.world.setDim(0);
    this.vfx.clear();
    this.hero.vel.set(0, 0, 0);
    this.hero.root.scale.setScalar(this.hero.size);
  }
}
