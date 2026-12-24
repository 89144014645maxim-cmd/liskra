import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, damp, rand } from './core/math.js';
import { loadSave, save, persist } from './core/save.js';
import { setLang, t } from './core/i18n.js';
import { Home, SPOTS } from './world/home.js';
import { Spirit } from './actors/spirits.js';
import { Chest } from './actors/chest.js';
import { tailList, unlockSpirit, BOSS_SPIRIT, chestProgress } from './game/meta.js';
import { platform } from './core/platform.js';
import { grantOnce, backfill, event, eventAdd, streakBonus, STREAK_STEP, STREAK_MAX } from './game/economy.js';
import { analytics } from './core/analytics.js';
import { Echo } from './actors/echo.js';
import { holidaySeason } from './actors/hats.js';
import { STORY } from './game/story.js';
import { unlockAudio, setMuted, setMusicTheme, islandTheme, sfx, buzz, HOME_THEME } from './core/audio.js';
import { speak } from './core/voice.js';
import { PostFX } from './gfx/post.js';
import { VFX, ELEMENTS, Trail } from './gfx/vfx.js';
import { flames } from './gfx/flame.js';
import { blobShadow } from './gfx/textures.js';
import { World, BOUNDS } from './world/world.js';
import { Hero } from './actors/hero.js';
import { Creature } from './actors/enemies.js';
import { furQuality } from './actors/fur.js';
import { Battle } from './game/battle.js';
import { BOSS_OF, LEVELS, ISLANDS, STORY_ISLANDS, FINALE, LAST_LEVEL } from './game/data.js';
import { UI } from './ui/ui.js';
import { Aura } from './actors/aura.js';
import { titan, titanStart } from './game/season.js';
import { roadStage } from './game/road.js';
import { stats, gainDust, roadReward, skyOpen, roadOpen } from './game/growth.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PITCH = (47 * Math.PI) / 180;

// Islands go from noon to sunset and meet their boss at night.
const timeOfStage = (stage) => (stage >= 4 ? 'night' : stage >= 2 ? 'dusk' : 'day');
// The title screen follows the player's own clock.
const timeOfClock = (h = new Date().getHours()) => (h >= 21 || h < 6 ? 'night' : h >= 17 || h < 8 ? 'dusk' : 'day');

class App {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.34;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 200);
    this.post = new PostFX(this.renderer);
    this.tier = save.quality === 'low' ? 'low' : 'high';
    furQuality.layers = this.tier === 'low' ? 8 : 16;

    this.vfx = new VFX(this.scene, this.camera);
    this.world = new World(this.scene, this.vfx.noise);
    this.world.sun.shadow.mapSize.setScalar(this.tier === 'low' ? 512 : 2048);
    this.vfx.onDim = (v) => this.world.darken(v);
    this.vfx.onGust = (pos, strength) => this.world.gust(pos, strength);
    this.portraits = new Map();
    this.hero = new Hero(this.scene, this.vfx, save.skin, { tails: tailList(), hat: save.hat });
    this.aura = new Aura(this.scene, this.vfx);
    this.form = 0;
    this.home = new Home(this.scene, this.vfx);
    this.pet = null;
    this.chest = null;
    this.shot = null;
    this.swoop = 0;
    this.timers = [];
    this.spots = SPOTS;
    this.platform = platform;
    this.ui = new UI(this);

    this.battle = null;
    this.mode = 'boot';
    this.paused = false;
    this.actors = [];
    this.time = 0;
    this.last = performance.now();
    this.stop = 0;
    this.slow = { t: 0, k: 1 };
    this.keptShaders = new Set();
    this.trauma = 0;
    this.fovKick = 0;
    this.camPos = v3(0, 20, 20);
    this.camTarget = v3();
    this.focusPoint = null;
    this.stats = { t: 0, n: 0, checked: false };

    this.resize();
    addEventListener('resize', () => this.resize());
    this.bindInput();

    platform.demoOverlay = () => this.ui.adOverlay();
    platform.onAdStart = () => { this.adRunning = true; setMuted(true); };
    platform.onAdEnd = () => { this.adRunning = false; setMuted(document.hidden); this.last = performance.now(); };
    document.addEventListener('visibilitychange', () => {
      setMuted(document.hidden || this.adRunning);
      if (document.hidden) {
        analytics.hide(this.mode);
        if (this.mode === 'battle' && !this.paused && this.battle?.state !== 'over' && this.battle?.state !== 'perk') this.pause();
        platform.gameplay(false);
      } else this.last = performance.now();
    });
  }

  // ---- display ------------------------------------------------------------------
  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const budget = this.tier === 'low' ? 0.75e6 : 1.9e6;
    const ratio = Math.min(window.devicePixelRatio || 1, this.tier === 'low' ? 1.35 : 2, Math.max(1, Math.sqrt(budget / (w * h))));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.post.setSize(Math.round(w * ratio), Math.round(h * ratio), this.tier === 'low' ? 0 : 4, this.tier !== 'low');
    this.camera.aspect = w / h;
    this.fit();
    this.camera.updateProjectionMatrix();
  }

  // Fit the arena by width on tall screens and by length (with HUD margins) on wide ones.
  fit() {
    const tan = Math.tan(THREE.MathUtils.degToRad(18));
    this.dist = Math.max((BOUNDS.x + 0.45) / (tan * this.camera.aspect), (BOUNDS.z + 0.15) / tan);
  }

  applyQuality() {
    const tier = save.quality === 'low' ? 'low' : 'high';
    if (tier === this.tier) return;
    this.setTier(tier);
  }

  setTier(tier) {
    this.tier = tier;
    furQuality.layers = tier === 'low' ? 8 : 16;
    this.world.sun.shadow.mapSize.setScalar(tier === 'low' ? 512 : 2048);
    this.world.sun.shadow.map?.dispose();
    this.world.sun.shadow.map = null;
    this.resize();
    if (this.mode !== 'battle') this.setSkin(save.skin);
  }

  // Automatic mode steps down once if the phone cannot hold a smooth frame rate.
  watchFps(dt) {
    const s = this.stats;
    if (s.checked || save.quality !== 'auto' || this.mode === 'boot' || document.hidden) return;
    s.t += dt;
    s.n++;
    if (s.t < 4) return;
    s.checked = true;
    if (s.n / s.t < 40 && this.tier !== 'low') this.setTier('low');
  }

  // ---- effects shared with gameplay ------------------------------------------------
  hitstop(t) { this.stop = Math.max(this.stop, t); }
  after(sec, fn) { this.timers.push({ t: sec, fn }); }
  slowmo(k, t) { this.slow = { k, t }; }
  shake(v) { this.trauma = Math.min(1, this.trauma + v * 0.7); }
  punch(v) { this.fovKick = Math.max(this.fovKick, v * 1.6); }
  aberrate(v) { const u = this.post.composite.uniforms.uAberration; u.value = Math.min(1.1, u.value + v * 0.6); }
  flash(color, amount) {
    const u = this.post.composite.uniforms.uFlash.value;
    const c = new THREE.Color(color);
    u.set(c.r, c.g, c.b, Math.max(u.w, amount * 0.6));
  }
  wave(pos, strength) {
    const p = pos.clone().project(this.camera);
    this.post.wave(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, strength, 0.85, 0.75);
  }
  focus(point, amount = 0.5) { this.focusPoint = point ? { p: point, amount } : null; }

  // The winning shot: close to the fox, swinging slowly around it.
  triumph(point) { this.focusPoint = { p: point, orbit: this.time }; }

  // Fireworks over the island for a while.
  festival(seconds) { this.fireworks = { left: seconds, next: 0 }; }

  updateFireworks(dt) {
    const f = this.fireworks;
    if (!f || this.mode === 'battle') { this.fireworks = null; return; }
    f.left -= dt;
    f.next -= dt;
    if (f.next < 0) {
      f.next = rand(0.25, 0.6);
      const colors = [0xff4d6d, 0xffd04a, 0x4cd8ff, 0x8affb0, 0xc98cff, 0xff8ad0];
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.vfx.firework(v3(rand(-3.6, 3.6), rand(2.6, 6.5), rand(-5, -0.5)), color, colors[Math.floor(Math.random() * colors.length)]);
      sfx.pop();
    }
    if (f.left <= 0) this.fireworks = null;
  }

  celebrate() {
    this.vfx.confetti(v3(this.hero.position.x, 0.6, this.hero.position.z + 0.3), 36, 0.9);
    this.hero.cheer();
  }

  setSkin(id) {
    const { x, z } = this.hero.position;
    const element = this.hero.element;
    this.hero.dispose();
    this.hero = new Hero(this.scene, this.vfx, id, { tails: tailList(), hat: save.hat });
    this.hero.setElement(element);
    this.hero.setPosition(x, z);
    if (this.mode === 'menu') this.hero.cheer();
  }

  previewSkin(on) { this.preview = on; this.pet?.setVisible(!on); }

  // The chosen companion keeps the fox company outside battles.
  syncPet() {
    const id = save.spirit;
    if (this.pet?.id === id) return;
    this.pet?.dispose();
    this.pet = id ? new Spirit(this.scene, this.vfx, id) : null;
  }

  // ---- screens --------------------------------------------------------------------
  clearActors() {
    this.actors.forEach((a) => a.dispose());
    this.actors = [];
  }

  leaveBattle() {
    this.chest?.dispose();
    this.chest = null;
    // Does nothing if the level already ended in a win or a defeat.
    analytics.levelQuit();
    if (!this.battle) return;
    if (this.battle.coins) { save.coins += this.battle.coins; this.battle.coins = 0; persist(); }
    this.battle.dispose();
    this.battle = null;
    platform.gameplay(false);
  }

  loadWorld(chapter, time, home = false) {
    this.world.load(chapter, time, home);
    this.fit();
    // After dark the spells become the main light source.
    this.vfx.lightBoost = 1 + this.world.night * 1.1;
    this.scene.environmentIntensity = (this.world.biome.env ?? 0.34) * 0.72;
    this.post.composite.uniforms.uGrade.value.set(...(this.world.biome.grade || [1, 1, 1]));
    this.vfx.stone.setRGB(...this.world.biome.stone.map((c) => (c / 255) * 1.1), THREE.SRGBColorSpace);
  }

  // A studio shot of the hero's face, rendered once per outfit for the close-up banners.
  portrait(mood) {
    const key = `${save.skin}|${mood}|${tailList().length}|${save.hat}`;
    if (this.portraits.has(key)) return this.portraits.get(key);
    const url = this.studio((scene, camera, mute) => {
      const hero = new Hero(scene, mute, save.skin, { size: 1, tails: tailList(), hat: save.hat });
      hero.ground.visible = false;
      hero.lookUp = -0.06;
      hero.face.mood = mood;
      hero.face.blinkT = 9;
      hero.update(1 / 60, 0);
      camera.position.set(0.3, 1.12, save.hat ? 4 : 3.5);
      camera.lookAt(0.06, save.hat ? 1.14 : 1.04, 0);
      return () => hero.dispose();
    });
    this.portraits.set(key, url);
    return url;
  }

  // Renders one model on a transparent background and returns it as a picture.
  studio(build) {
    const S = 320, r = this.renderer;
    const scene = new THREE.Scene();
    scene.environment = this.scene.environment;
    scene.environmentIntensity = 0.25;
    const sun = new THREE.DirectionalLight(0xfff0dc, 1.5);
    sun.position.set(-3, 5, 6);
    const rim = new THREE.DirectionalLight(0xffb0e0, 1.6);
    rim.position.set(5, 3, -4);
    scene.add(new THREE.HemisphereLight(0xfff6ee, 0x6a4a78, 1.05), sun, rim);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    const free = build(scene, camera, { add: { emit() {} }, alpha: { emit() {} } });
    const target = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(target);
    r.clear();
    r.render(scene, camera);
    const pixels = new Uint8Array(S * S * 4);
    r.readRenderTargetPixels(target, 0, 0, S, S, pixels);
    r.setRenderTarget(null);
    r.setClearColor(clear, alpha);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const image = new ImageData(S, S);
    for (let y = 0; y < S; y++) image.data.set(pixels.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    canvas.getContext('2d').putImageData(image, 0, 0);
    free();
    target.dispose();
    return canvas.toDataURL('image/png');
  }

  cutin(mood, text, color) { this.ui.cutin(this.portrait(mood), text, color); }

  creaturePortrait(type) {
    if (this.portraits.has(type)) return this.portraits.get(type);
    const mute = { add: { emit() {} }, alpha: { emit() {} }, sparks() {}, release() {} };
    const url = this.studio((scene, camera) => {
      const c = new Creature(scene, mute, type, type === 'yeti' ? 1 : type === 'drake' ? 2 : 0);
      c.spawnT = 5;
      for (let i = 0; i < 3; i++) c.update(1 / 60, 0.4, null);
      const h = c.top;
      camera.position.set(h * 0.25, h * 0.75, h * 2.5 + 0.6);
      camera.lookAt(0, h * 0.5, 0);
      return () => c.dispose();
    });
    this.portraits.set(type, url);
    return url;
  }

  introduce(type) {
    if (!this.battle) return;
    this.ui.enemyCard(type, this.creaturePortrait(type));
    if (!speak(`meet_${type}`, { delay: 0.3 })) sfx.voice('hoo', 0.4);
  }

  menuScene() {
    this.leaveBattle();
    this.clearActors();
    this.timers.length = 0;
    this.growing = null;
    this.paused = false;
    this.mode = 'menu';
    this.preview = false;
    this.focusPoint = null;
    this.shot = null;
    this.buildFocus = null;
    this.loadWorld(0, timeOfClock(), true);
    this.world.setDim(0);
    setMusicTheme(HOME_THEME, false);
    this.home.show(save.home);
    if (this.hero.tails.join() !== tailList().join()) this.setSkin(save.skin);
    this.syncPet();
    this.pet?.setVisible(true);
    if (this.pet) this.pet.placed = false;
    this.hero.setVisible(true);
    this.hero.setState('idle');
    this.hero.setElement('fire');
    this.hero.vel.set(0, 0, 0);
    this.hero.setPosition(0, 1.5);
  }

  openTitle() {
    this.menuScene();
    this.showReveals(() => this.ui.title());
  }

  // The long-progression screens sit over the living title scene.
  openRoad(then = 'road') {
    platform.interstitial();
    this.ui.wipe();
    this.menuScene();
    this.showReveals(() => (then === 'sky' ? this.ui.sky(undefined, () => this.ui.road()) : this.ui.road()));
  }

  openTitan() {
    this.ui.wipe();
    this.menuScene();
    this.showReveals(() => this.ui.titanScreen());
  }

  startTitan() {
    if (!titanStart()) return this.ui.titanScreen();
    this.startBattle({ titan: true });
    this.battle.titanBefore = save.titan.dealt;
  }

  // An attempt on the giant is over, however it ended.
  onTitan(battle) {
    analytics.levelWin(1);
    const coins = battle.coins + 80;
    save.coins += coins;
    battle.coins = 0;
    eventAdd(15);
    persist();
    this.mode = 'battle';
    this.ui.clearHud();
    this.ui.titanResult(save.titan.dealt - battle.titanBefore, coins);
  }

  refreshForm() { this.form = stats().form; }

  openMap() {
    platform.interstitial();
    if (this.mode !== 'boot') this.ui.wipe();
    this.menuScene();
    this.showReveals(() => this.ui.map());
  }

  openHome() {
    if (this.mode !== 'home') this.menuScene();
    this.mode = 'home';
    analytics.step('island');
    this.hero.setPosition(-0.2, 2.2);
    this.ui.home();
  }

  // ---- cinematics -----------------------------------------------------------------
  // Newly woken tails and newly met spirits each get their own moment.
  showReveals(done) {
    const list = tailList();
    const queue = [
      ...list.filter((i) => !save.tailsSeen.includes(i)).map((tail) => ({ tail })),
      ...save.reveals.map((spirit) => ({ spirit })),
      // The long progression announces itself once it opens.
      ...(skyOpen() && !save.seen.sky_open ? [{ note: 'sky' }] : []),
      ...(roadOpen() && !save.seen.road_open ? [{ note: 'road' }] : []),
      // A present for the winter holidays.
      ...(holidaySeason() && save.unlocked > 1 && !save.hats.includes('santa') ? [{ hat: 'santa' }] : []),
    ];
    if (!queue.length) return done();
    const back = this.mode === 'home' ? 'home' : 'menu';
    this.mode = 'reveal';
    this.ui.show(null);
    if (this.hero.tails.join() !== list.join()) this.setSkin(save.skin);
    const next = () => {
      this.shot?.spirit?.dispose();
      this.shot = null;
      const item = queue.shift();
      if (!item) {
        this.mode = back;
        this.hero.setState('idle');
        this.syncPet();
        this.pet?.setVisible(true);
        return done();
      }
      this.pet?.setVisible(false);
      const h = this.hero.position;
      sfx.reveal();
      buzz([30, 50, 80]);
      this.flash(0xfff2c8, 0.6);
      this.vfx.pillar(h, ELEMENTS.light, 1.3, 9, 1.6, 0.5);
      this.vfx.ring(h, ELEMENTS.light, 3.6, 0.9);
      this.wave(v3(h.x, 1.2, h.z), 1);
      if (item.note) {
        save.seen[`${item.note}_open`] = 1;
        persist();
        this.hero.face.react('wheee', 2.2);
        this.vfx.confetti(h, 40, 1);
        this.shot = { p: h, h: 1.9, size: 2.4, pitch: 0.14 };
        this.ui.reveal(t('newWorld'), t(`open_${item.note}`), t(`open_${item.note}D`), next);
      } else if (item.hat) {
        save.hats.push(item.hat);
        save.hat = item.hat;
        persist();
        this.hero.setHat(item.hat);
        this.hero.face.react('wheee', 2.2);
        this.vfx.confetti(h, 50, 1.1);
        this.shot = { p: h, h: 1.9, size: 2.4, pitch: 0.14 };
        this.ui.reveal(t('gift_holiday'), t(`hat_${item.hat}`), t('holidayText'), next);
      } else if (item.tail !== undefined) {
        const fan = this.hero.fan[list.indexOf(item.tail) - 1];
        if (fan) { fan.grow = 0; this.growing = fan; }
        this.hero.setState('idle');
        this.hero.face.react('wheee', 2.2);
        this.shot = { p: h, h: 1.75, size: 2.9, pitch: 0.16 };
        save.tailsSeen.push(item.tail);
        persist();
        this.ui.reveal(t('newTail'), `${t('tail')} ${list.indexOf(item.tail) + 1} / 9`, t(`tp_${item.tail + 1}`), next);
      } else {
        const spirit = new Spirit(this.scene, this.vfx, item.spirit);
        spirit.size = 2.1;
        spirit.height = spirit.rig.walker ? 0.8 : 1.2;
        this.shot = { spirit, p: v3(h.x + 0.15, 0, h.z + 1.5), h: 1.15, size: 1.45, pitch: 0.14 };
        spirit.root.position.copy(this.shot.p);
        spirit.placed = true;
        spirit.cheer();
        this.hero.setState('idle');
        this.hero.face.react('wheee', 1.5);
        analytics.track('spirit_new', { id: item.spirit });
        save.reveals.splice(save.reveals.indexOf(item.spirit), 1);
        persist();
        this.ui.reveal(t('newSpirit'), t(`spn_${item.spirit}`), t(`spd_${item.spirit}`), next);
      }
    };
    next();
  }

  // A chest drops onto the battlefield and bursts open when tapped.
  // Hides bumpers, crates and orbs for a close look; returns the way back.
  clearStage() {
    const clutter = this.battle ? [...this.battle.props.items, ...this.battle.orbs].map((o) => o.group) : [];
    clutter.forEach((g) => { g.visible = false; });
    return () => clutter.forEach((g) => { g.visible = true; });
  }

  openChest(coins, done) {
    const chest = new Chest(this.scene);
    this.chest = chest;
    // The stage is cleared for the treasure.
    const restore = this.clearStage();
    const z = 0.6;
    chest.position.set(0, 6, z);
    // Behind the chest and to the side, so nothing hides the treasure.
    this.hero.setPosition(-1.6, z - 1.2);
    this.hero.setState('victory');
    this.focus(v3(0, 0.8, z), 0.72);
    chest.onLand = () => {
      sfx.chest();
      speak('a_chest', { delay: 0.9 });
      this.shake(0.5);
      this.vfx.dust(v3(0, 0.2, z), 26, 0xfff0d8, 1.8);
      this.vfx.ring(v3(0, 0, z), ELEMENTS.light, 3.4, 0.6);
    };
    this.ui.chest(() => {
      analytics.track('chest_open');
      chest.open = 0;
      const p = v3(0, 0.9, z);
      sfx.reveal();
      buzz([40, 60, 120]);
      this.flash(0xfff0b0, 0.55);
      this.wave(p, 1.4);
      this.vfx.pillar(p, ELEMENTS.light, 0.9, 10, 2.2, 0.3);
      this.vfx.confetti(p, 70, 1.3);
      for (let i = 0; i < 60; i++) this.vfx.add.emit({ x: rand(-0.5, 0.5), y: 1, z: z + rand(-0.3, 0.3), vx: rand(-2.5, 2.5), vy: rand(3, 9), vz: rand(-2, 2), life: rand(0.9, 1.8), s0: rand(0.14, 0.34), s1: 0.02, color: 0xffd45a, boost: 2.6, gravity: 8, drag: 1, delay: rand(0, 0.5), shape: i % 2 ? 1 : 0 });
      return coins;
    }, () => {
      restore();
      chest.dispose();
      this.chest = null;
      this.focus(null);
      done();
    });
  }

  startBattle(opts) {
    this.leaveBattle();
    this.clearActors();
    this.paused = false;
    this.shot = null;
    this.home.clear();
    this.pet?.setVisible(false);
    const road = opts.road ? roadStage(opts.road) : null;
    const chapter = opts.titan ? BOSS_OF.indexOf(titan().boss) : road ? road.island : opts.endless ? Math.floor(rand(0, STORY_ISLANDS - 0.01)) : opts.chapter;
    this.loadWorld(chapter, road ? road.time : opts.endless ? ['day', 'dusk', 'night'][Math.floor(rand(0, 2.99))] : timeOfStage(opts.stage));
    this.refreshForm();
    setMusicTheme(islandTheme(chapter), false);
    this.portrait('happy');
    this.portrait('determined');
    const number = opts.endless || road || opts.titan ? 0 : chapter * 5 + opts.stage + 1;
    const kind = opts.titan ? 'titan' : road ? 'road' : opts.endless ? 'endless' : null;
    analytics.levelStart(kind || `${chapter + 1}-${opts.stage + 1}`, number);
    analytics.step(kind || 'battle');
    this.ui.wipe();
    this.mode = 'battle';
    this.focusPoint = null;
    this.swoop = 1.6;
    this.camPos.set(-9, this.dist * 0.34, this.dist * 0.5 + 3);
    this.camTarget.set(1.5, 0.5, -4);
    const begin = () => {
      this.clearActors();
      this.ui.show(null);
      this.battle = new Battle(this, { ...opts, chapter });
      this.ui.battle(this.battle);
    };
    const id = chapter * 5 + opts.stage;
    const scene = opts.endless || road || opts.titan ? null : id === 0 ? 'intro' : STORY[`s${id}`] ? `s${id}` : null;
    if (scene && !save.seen[scene]) {
      this.ui.show(null);
      this.hero.setVisible(true);
      this.hero.setState('idle');
      this.hero.setPosition(-0.7, 2.6);
      this.story(scene, () => { this.mode = 'battle'; begin(); });
    } else begin();
  }

  // Cinematic dialog with the real 3D actors; the camera follows whoever speaks.
  story(key, done, existing = {}) {
    if (save.seen[key]) return done();
    const previous = this.mode;
    this.mode = 'story';
    const temp = [];
    const cast = { ...existing };
    // Boss scenes are staged: the fox steps aside so that both can be seen.
    const bossScene = /_(in|out)$/.test(key);
    const home = this.hero.position.clone();
    const rival = bossScene ? Object.values(existing)[0]?.pos || v3(0, 0, -2.6) : null;
    if (rival) this.hero.setPosition(rival.x - 1.6, rival.z + 3.2);
    const restore = rival ? this.clearStage() : null;
    // Portrait screens separate two characters by depth: a higher, wider shot
    // puts the rival above and the fox below, leaning towards whoever speaks.
    const stageShot = (toFox) => {
      const f = this.hero.position, k = toFox ? 0.62 : 0.42;
      return { p: v3(rival.x + (f.x - rival.x) * k, 0, rival.z + (f.z - rival.z) * k), h: 1.55, size: 2.7, pitch: 0.52 };
    };
    const actor = (who) => {
      if (who === 'fox') return this.hero;
      if (!cast[who]) {
        const a = who === 'zarya' ? new Echo(this.scene, this.vfx) : new Creature(this.scene, this.vfx, who, 0);
        const h = this.hero.position;
        if (who === 'owl') a.pos.set(h.x + (rival ? 2.7 : 2.25), 0, h.z - (rival ? 1.5 : 0.3));
        else if (who === 'zarya') a.pos.set(rival ? rival.x + 0.9 : h.x - 0.4, 0, rival ? rival.z + 0.9 : h.z - 2.6);
        else a.pos.set(0, 0, -2.6);
        a.spawnT = 0;
        cast[who] = a;
        temp.push(a);
        this.actors.push(a);
        this.vfx.pillar(a.pos, ELEMENTS.light, a.radius, 5, 0.8, 0.3);
      }
      return cast[who];
    };
    let partner = null;
    this.ui.dialog(key, (who, mood, talking) => {
      for (const c of [this.hero, ...Object.values(cast)]) {
        c.talking = false;
        if (c.twin) c.twin.talking = false;
      }
      if (!who) return;
      const a = actor(who);
      // Step the hero out of shot when someone behind is speaking.
      const at = a === this.hero ? null : a.pos;
      this.hero.setVisible(!at || Math.abs(at.x - this.hero.position.x) > 1.2 || at.z > this.hero.position.z - 2);
      if (a === this.hero) {
        a.setState('talk');
        a.face.mood = mood;
        a.talking = talking;
        this.speaker = rival ? stageShot(true) : this.twoShot(a.position, 1.45, 1.7, partner);
        partner = null;
      } else {
        this.hero.face.mood = 'idle';
        a.face.mood = mood;
        if (a.twin) a.twin.talking = talking; else a.talking = talking;
        this.speaker = rival ? stageShot(false) : this.twoShot(a.pos, a.top * 0.55, a.top, this.hero.root.visible ? this.hero.position : null);
        partner = a.pos;
      }
    }, () => {
      save.seen[key] = 1;
      persist();
      this.speaker = null;
      this.hero.setVisible(true);
      temp.forEach((a) => {
        this.vfx.release(v3(a.pos.x, 1, a.pos.z), 0.8);
        a.dispose();
        this.actors.splice(this.actors.indexOf(a), 1);
      });
      for (const c of Object.values(existing)) if (c.face) c.face.mood = 'angry';
      this.hero.setState('idle');
      this.hero.talking = false;
      this.mode = previous;
      if (rival) { this.hero.setPosition(home.x, home.z); restore(); }
      done();
    });
  }

  // A dialogue shot that keeps the listener in the picture when they are close by.
  twoShot(p, h, size, other) {
    if (!other || Math.abs(other.z - p.z) > 2 || Math.abs(other.x - p.x) > 3.2) return { p, h, size };
    const mid = v3(p.x + (other.x - p.x) * 0.45, p.y, p.z + (other.z - p.z) * 0.45);
    const wide = Math.max(size, (Math.max(Math.abs(p.x - mid.x), Math.abs(other.x - mid.x)) + 0.85) / 0.86);
    // closeUp aims a third of the size below h, so widening must not lower the view.
    return { p: mid, h: h + (wide - size) * 0.35, size: wide };
  }

  bossIntro(battle, boss, done) {
    const key = `${boss.type}_in`;
    if (battle.endless || battle.road || battle.titan || save.seen[key]) return done();
    this.story(key, () => {
      if (this.battle !== battle) return;
      this.ui.battle(battle);
      done();
    }, { [boss.type]: boss });
  }

  onVictory(battle, stars, coins) {
    if (battle.road) return this.onRoadVictory(battle, stars, coins);
    const id = battle.chapter * 5 + battle.stage;
    analytics.levelWin(stars);
    const firstClear = !save.stars[id];
    // A run of wins pays extra, and every win feeds the current event.
    const bonusCoins = streakBonus(coins);
    save.streak++;
    const win = { streak: save.streak, percent: Math.round(Math.min(STREAK_MAX, save.streak - 1) * STREAK_STEP * 100), lights: eventAdd(10 + stars * 3) };
    const loot = {};
    coins += bonusCoins;
    const ending = id === FINALE && !save.endingSeen;
    save.stars[id] = Math.max(save.stars[id] || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(LAST_LEVEL, id + 1));
    save.coins += coins;
    battle.coins = 0;
    if (battle.stage === 4) unlockSpirit(BOSS_SPIRIT[battle.chapter]);
    const bossGift = battle.stage === 4 ? grantOnce(`boss${battle.chapter}`, 1) : 0;
    // The first win is for the stars alone; the whiskers are explained after the second.
    const first = firstClear && id === 0;
    const introGift = id > 0 ? grantOnce('intro', 2) : 0;
    const dust = gainDust((firstClear ? 30 + battle.chapter * 10 : 8 + battle.chapter * 2) * stats().dust);
    if (ending) grantOnce('ending', 3);
    const bonus = chestProgress(battle.chapter);
    if (bonus) save.coins += bonus;
    persist();
    // Celebrate first; the diary page and presents wait until the player moves on.
    const recall = (then) => {
      if (!firstClear) return then();
      this.mode = 'battle';
      this.ui.clearHud();
      this.ui.memory(id, then);
    };
    const gift = (then) => {
      if (!introGift) return then();
      this.mode = 'battle';
      this.ui.clearHud();
      this.ui.reveal(t('wsGift'), `${t('wsName')} +${introGift}`, t('wsIntro'), then);
    };
    const onward = (then) => () => recall(() => gift(then));
    const results = () => {
      if (ending && !save.endingSeen) {
        // The whole story is told: a feast on the home island, then back to the map.
        save.endingSeen = true;
        persist();
        analytics.step('ending');
        return onward(() => {
          this.menuScene();
          this.festival(40);
          this.ui.ending(() => this.openMap());
        })();
      }
      this.mode = 'battle';
      if (bossGift) this.ui.whiskerToast(bossGift);
      this.ui.victory(stars, coins, { ...win, ...loot, dust, first },
        id < LAST_LEVEL ? onward(() => { platform.interstitial(); this.showReveals(() => this.startBattle({ chapter: Math.floor((id + 1) / 5), stage: (id + 1) % 5 })); }) : null,
        onward(() => this.openMap()));
    };
    const panel = () => {
      if (!bonus) return results();
      this.mode = 'battle';
      this.ui.clearHud();
      this.openChest(bonus, results);
    };
    if (battle.stage === 4 && !save.seen[`${BOSS_OF[battle.chapter]}_out`]) {
      this.ui.clearHud();
      this.focusPoint = null;
      this.hero.setPosition(-0.6, 1.6);
      this.story(`${BOSS_OF[battle.chapter]}_out`, panel);
    } else panel();
  }

  onRoadVictory(battle, stars, coins) {
    analytics.levelWin(stars);
    const spec = battle.road;
    const bonus = streakBonus(coins);
    save.streak++;
    coins += bonus;
    save.coins += coins;
    battle.coins = 0;
    const win = { streak: save.streak, percent: Math.round(Math.min(STREAK_MAX, save.streak - 1) * STREAK_STEP * 100), lights: eventAdd(6 + stars * 2) };
    const loot = roadReward(spec, true, spec.waves.length);
    persist();
    this.mode = 'battle';
    this.ui.clearHud();
    this.ui.victory(stars, coins, { ...win, ...loot, road: spec.n },
      () => { platform.interstitial(); this.startBattle({ road: save.road.stage }); },
      () => this.openRoad());
  }

  onDefeat(battle) {
    analytics.levelLose();
    if (battle.endless) save.endlessBest = Math.max(save.endlessBest, battle.wave + 1);
    const coins = battle.coins;
    save.coins += coins;
    battle.coins = 0;
    persist();
    const opts = battle.road ? { road: battle.road.n } : battle.endless ? { endless: true } : { chapter: battle.chapter, stage: battle.stage };
    // The streak survives if the player gets back up. A road stage pays for the waves beaten,
    // once, when the player gives up on this attempt.
    let settled = false;
    const lose = () => {
      if (settled || battle.endless) return;
      settled = true;
      save.streak = 0;
      if (battle.road) {
        const { dust } = roadReward(battle.road, false, battle.wave);
        if (dust) this.ui.dustToast(dust);
      }
      persist();
    };
    if (battle.revived) lose();
    this.ui.defeat(battle, coins, !battle.revived,
      () => battle.revive(),
      () => { lose(); platform.interstitial(); this.startBattle(opts); },
      () => { lose(); if (battle.road) this.openRoad(); else this.openMap(); },
      () => {
        lose();
        if (battle.road) return this.openRoad('sky');
        this.ui.wipe();
        this.menuScene();
        this.ui.sky(undefined, () => this.openMap());
      },
      () => { lose(); this.ui.wipe(); this.menuScene(); this.ui.shop('up'); });
  }

  pause() {
    if (this.mode !== 'battle' || this.paused || this.battle?.state === 'over' || this.battle?.state === 'perk') return;
    this.paused = true;
    this.battle.cancelAim();
    this.drag = null;
    platform.gameplay(false);
    this.ui.settings(() => {
      this.paused = false;
      this.ui.screen.remove();
      this.ui.screen = null;
      platform.gameplay(true);
    }, true);
  }

  // ---- tutorial -------------------------------------------------------------------
  tutorial(b) {
    this.ui.clearHint();
    if (!save.seen.drag) { this.teach('drag'); return this.ui.hint(t('drag'), true); }
    if (!save.seen.react && b.alive().some((e) => e.status && e.status !== this.hero.element)) { this.teach('tutReact'); return this.ui.hint(t('tutReact')); }
    if (!save.seen.orb && b.turns >= 1 && b.orbs.length) { this.teach('tutOrb'); return this.ui.hint(t('tutOrb')); }
    if (!save.seen.count && b.turns >= 2) {
      save.seen.count = 1;
      persist();
      this.teach('tutCount');
      this.ui.hint(t('tutCount'));
    }
  }

  // Fonya reads a hint aloud once; the written one may come back on later turns.
  teach(key) {
    this.taught ??= new Set();
    if (!this.taught.has(key) && speak(`hint_${key}`, { delay: 0.3 })) this.taught.add(key);
  }

  tutorialDone(key) {
    if (!save.seen[key]) { save.seen[key] = 1; persist(); }
    // Learning a mechanic for the first time earns a whisker.
    if (['react', 'dash', 'ult'].includes(key) && grantOnce(`learn_${key}`, 1)) this.ui.whiskerToast(1);
    this.ui.clearHint();
  }

  // ---- input ------------------------------------------------------------------------
  bindInput() {
    const c = this.canvas;
    const vector = (e) => {
      // Direct control: swipe up and the fox flies up.
      const dx = e.clientX - this.drag.x;
      const dz = (e.clientY - this.drag.y) / Math.sin(PITCH);
      const full = Math.min(window.innerWidth, window.innerHeight) * 0.34;
      return [dx, dz, clamp(Math.hypot(dx, dz) / full, 0, 1)];
    };
    c.addEventListener('pointerdown', (e) => {
      if (this.mode === 'menu' || this.mode === 'home') {
        if (this.tickle(e)) return;
        if (this.hero.pet()) analytics.track('pet');
        return;
      }
      // A tap while flying makes the fox dash towards it.
      if (this.mode === 'battle' && !this.paused && this.battle?.state === 'fly') {
        const spot = this.groundPoint(e);
        if (spot) this.battle.dashTo(spot.x, spot.z);
        return;
      }
      if (this.mode !== 'battle' || this.paused || !this.battle?.canAim() || this.drag) return;
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      c.setPointerCapture?.(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id || !this.battle) return;
      this.drag.vec = vector(e);
      const [dx, dz, power] = this.drag.vec;
      if (power > 0.06) this.battle.aim(dx, dz, power);
      else this.battle.cancelAim();
    });
    const end = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      if (e.type === 'pointerup' && this.battle && !this.paused) this.battle.launch(...vector(e));
      else this.battle?.cancelAim();
      this.drag = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    addEventListener('contextmenu', (e) => e.preventDefault());
    const unlock = () => unlockAudio();
    addEventListener('pointerdown', unlock, { capture: true });
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      // The same key closes the pause it opened.
      if (this.paused) this.ui.screen?.querySelector('[data-a="back"]')?.click();
      else this.pause();
    });
  }

  // Was the companion tapped? Then it gets the attention.
  tickle(e) {
    const pet = this.battle ? this.battle.spirit : this.pet;
    if (!pet?.root.visible) return false;
    const p = v3(pet.position.x, pet.body.position.y, pet.position.z).project(this.camera);
    const dx = (p.x + 1) * window.innerWidth / 2 - e.clientX, dy = (1 - p.y) * window.innerHeight / 2 - e.clientY;
    if (Math.hypot(dx, dy) > 52) return false;
    pet.tickle();
    sfx.voice('yip', 0.55);
    analytics.track('pet_friend');
    return true;
  }

  // A studio picture of a companion for the friends screen.
  spiritPortrait(id) {
    const key = `spirit:${id}`;
    if (this.portraits.has(key)) return this.portraits.get(key);
    const mute = { add: { emit() {} }, alpha: { emit() {} } };
    const url = this.studio((scene, camera) => {
      const pet = new Spirit(scene, mute, id);
      pet.spawnT = 5;
      pet.wait = 99;
      pet.phase = 0;
      pet.face.blinkT = 9;
      pet.shadow.visible = false;
      pet.update(1 / 60, 0.3, v3(0, 0, 0), 0);
      pet.root.position.set(0, 0, 0);
      pet.body.rotation.set(-0.05, 0.22, 0);
      const y = pet.body.position.y + (id === 'leaf' ? 0.12 : 0.02);
      camera.position.set(0, y + 0.3, id === 'leaf' ? 3.5 : 3);
      camera.lookAt(0, y, 0);
      return () => pet.dispose();
    });
    this.portraits.set(key, url);
    return url;
  }

  // Where on the arena floor the finger is.
  groundPoint(e) {
    const ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), this.camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6), new THREE.Vector3());
  }

  // ---- camera ------------------------------------------------------------------------
  updateCamera(dt) {
    const pos = this._cp || (this._cp = v3());
    const target = this._ct || (this._ct = v3());
    let speed = 4.5;
    const aspect = this.camera.aspect;
    const closeUp = (p, lift, size, pitch) => {
      const d = Math.max(size * 4.2, (size * 0.86) / (Math.tan(THREE.MathUtils.degToRad(18)) * aspect));
      target.set(p.x, p.y + lift, p.z);
      pos.set(target.x, target.y + d * Math.sin(pitch), target.z + d * Math.cos(pitch));
    };
    if (this.mode === 'reveal' && this.shot) {
      const s = this.shot;
      closeUp(s.p, s.h - s.size * 0.3, s.size, s.pitch);
      pos.x += Math.sin(this.time * 0.6) * 0.5;
    } else if (this.mode === 'home') {
      const d = Math.max(17, 4.3 / (Math.tan(THREE.MathUtils.degToRad(18)) * aspect));
      speed = 3;
      if (this.buildFocus) {
        const [x, z, lift] = this.buildFocus;
        target.set(x, lift, z + 0.6);
        pos.set(target.x + Math.sin(this.time * 0.5) * 2, target.y + d * 0.24, target.z + d * 0.46);
      } else {
        target.set(0, 0.6, -0.9);
        pos.set(Math.sin(this.time * 0.18) * 2.2, target.y + d * Math.sin(0.55), target.z + d * Math.cos(0.55));
      }
    } else if (this.mode === 'story' && this.speaker) {
      closeUp(this.speaker.p, this.speaker.h - this.speaker.size * 0.35, this.speaker.size, this.speaker.pitch ?? 0.3);
    } else if (this.mode === 'menu' || (this.mode === 'story' && !this.speaker) || this.mode === 'boot') {
      const sway = Math.sin(this.time * 0.25) * 0.35;
      closeUp(this.hero.position, this.preview ? -0.55 : 1.05, this.preview ? 2.15 : 2.35, 0.27);
      pos.x += sway;
    } else {
      target.set(0, 0, 0.35);
      if (this.battle && this.battle.state === 'fly') {
        target.x = this.hero.position.x * 0.07;
        target.z += this.hero.position.z * 0.06;
      }
      // Lean in towards the fox while the shot is being drawn back.
      let dist = this.dist;
      if (this.drag && this.battle?.canAim()) {
        const k = clamp(this.hero.pull, 0, 1);
        target.x += (this.hero.position.x - target.x) * 0.16 * k;
        target.z += (this.hero.position.z - target.z) * 0.16 * k;
        dist *= 1 - 0.07 * k;
        speed = 3.5;
      }
      pos.set(target.x * 1.4 + Math.sin(this.time * 0.3) * 0.12, dist * Math.sin(PITCH), target.z + dist * Math.cos(PITCH));
      if (this.focusPoint?.orbit !== undefined) {
        const { p, orbit } = this.focusPoint, a = Math.sin((this.time - orbit) * 0.7) * 0.5;
        speed = 3.2;
        closeUp(p, 1.05, 2.25, 0.34);
        const back = pos.z - target.z;
        pos.x = target.x + Math.sin(a) * back;
        pos.z = target.z + Math.cos(a) * back;
      } else if (this.focusPoint) {
        speed = 3.5;
        const { p, amount } = this.focusPoint;
        target.lerp(p, amount * 1.1);
        pos.lerp(v3(p.x, p.y + this.dist * 0.34, p.z + this.dist * 0.34), amount);
      }
    }
    if (this.mode === 'boot') { this.camPos.copy(pos); this.camTarget.copy(target); }
    if (this.swoop > 0) { this.swoop -= dt; if (this.mode === 'battle') speed = Math.min(speed, 2.6); }
    this.camPos.lerp(pos, 1 - Math.exp(-speed * dt));
    this.camTarget.lerp(target, 1 - Math.exp(-speed * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const s = this.trauma * this.trauma;
    const n = (k) => Math.sin(this.time * k) * Math.sin(this.time * k * 1.73 + 1.3);
    this.camera.position.x += n(47) * s * 0.55;
    this.camera.position.y += n(59) * s * 0.4;
    this.camera.rotation.z += n(41) * s * 0.035;
    this.fovKick = damp(this.fovKick, 0, 9, dt);
    const fov = 36 + this.fovKick;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    // Fog follows the camera distance so every screen shape gets the same depth cue.
    if (this.scene.fog) {
      const d = this.camera.position.distanceTo(this.camTarget);
      this.scene.fog.near = d + 3;
      this.scene.fog.far = d + 38;
    }
  }

  // ---- loop --------------------------------------------------------------------------
  frame(now) {
    const real = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += real;
    this.watchFps(real);
    if ((this.frames = (this.frames || 0) + 1) % 30 === 0) this.keepShaders();
    if (!document.hidden) analytics.tick(real);
    let dt = this.paused || this.adRunning ? 0 : real;
    if (this.stop > 0) { this.stop -= real; dt *= 0.04; }
    else if (this.slow.t > 0) { this.slow.t -= real; dt *= this.slow.k; }
    this.gameTime = (this.gameTime || 0) + dt;

    this.battle?.update(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i];
      if ((timer.t -= dt) <= 0) { this.timers.splice(i, 1); timer.fn(); }
    }
    this.hero.lookUp = this.mode === 'battle' ? -0.56 : -0.3;
    this.hero.glow = 0.22 + this.world.night * 0.36;
    if (this.hero.root.visible) this.hero.update(dt, this.gameTime);
    this.aura.set(this.form, save.worn);
    this.aura.update(dt, this.gameTime, this.hero);
    for (const a of this.actors) a.update(dt, this.gameTime, this.hero.position);
    this.home.update(dt);
    if (this.fireworks) this.updateFireworks(dt);
    if (this.mode !== 'battle') this.pet?.root.visible && this.pet.update(dt, this.gameTime, this.hero.position, -1);
    this.shot?.spirit?.update(dt, this.gameTime, v3(this.shot.p.x + 1.05, 0, this.shot.p.z - 0.15), -1);
    this.chest?.update(dt);
    if (this.growing) {
      this.growing.grow = Math.min(1, this.growing.grow + dt * 0.8);
      const tip = this.hero.position;
      if (Math.random() < dt * 40) this.vfx.add.emit({ x: tip.x + rand(-1.4, 1.4), y: rand(0.4, 3), z: tip.z + rand(-0.8, 0.2), vy: rand(0.2, 1), life: rand(0.5, 1.1), s0: rand(0.12, 0.3), s1: 0.02, color: this.growing.tip.getHex(), boost: 3, shape: 1 });
      if (this.growing.grow >= 1) this.growing = null;
    }
    this.world.update(dt, this.gameTime, this.hero.position);
    if (dt > 0) this.vfx.ambient(this.world.biome?.amb, dt, BOUNDS);
    this.vfx.update(dt);
    this.updateCamera(real);
    this.ui.update(dt || (this.paused ? 0 : real));

    const u = this.post.composite.uniforms;
    u.uFlash.value.w = Math.max(0, u.uFlash.value.w - real * 2.4);
    u.uAberration.value = damp(u.uAberration.value, 0, 7, real);
    const low = this.battle && this.mode === 'battle' && this.battle.hp > 0 && this.battle.hp / this.battle.maxHp < 0.3;
    u.uDanger.value = damp(u.uDanger.value, low ? 0.6 : 0, 4, real);
    u.uSat.value = damp(u.uSat.value, this.battle?.state === 'over' && this.battle.hp <= 0 ? 0.25 : 1.12, 3, real);
    u.uBloom.value = (this.tier === 'low' ? 0.5 : 0.6) + this.world.night * 0.14;
    // Nothing of the 3D scene shows through the night sky, so it isn't drawn there.
    if (!this.ui.screen?.classList.contains('covering')) this.post.render(this.scene, this.camera, dt);
  }

  // Shaders built in the middle of play freeze a phone for a moment. The ones a
  // first fight needs are built behind the menu, on a stage that is never drawn.
  async warmUp() {
    const stage = new THREE.Scene(), zero = v3(0, 0, 0);
    const spare = new VFX(stage, this.camera);
    // Its lamps would be counted on top of the real ones and give other shaders.
    spare.lights.forEach(({ light }) => stage.remove(light));
    for (const type of ['wisp', 'bat', 'shroom', 'slime', 'guard']) new Creature(stage, spare, type, 0);
    // The elemental orbs, their fire, the fox's trail and the soft shadows.
    stage.add(
      new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial()),
      new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.45, clearcoat: 1, depthWrite: false })),
      flames([{ x: 0, y: 0, z: 0, w: 0.7, h: 1 }]),
      blobShadow(0.5),
    );
    new Trail(stage);
    for (const element of ['fire', 'ice', 'wind', 'volt']) spare.impact(zero, element, true);
    spare.pillar(zero, ELEMENTS.light);
    // The game draws into the effects buffer, and shaders differ by where they draw.
    this.renderer.setRenderTarget(this.post.main);
    const ready = this.renderer.compileAsync(stage, this.camera, this.scene);
    this.renderer.setRenderTarget(null);
    await ready;
    this.keepShaders(stage);
    this.keepShaders();
  }

  // A shader is thrown away with its last material and built again at the next
  // fight, so one material of every kind is never released.
  keepShaders(root = this.scene) {
    root.traverse((o) => {
      const material = o.material;
      if (!material || Array.isArray(material)) return;
      const program = this.renderer.properties.get(material).currentProgram;
      if (!program || this.keptShaders.has(program)) return;
      this.keptShaders.add(program);
      material.dispose = () => {};
    });
  }

  async start() {
    await Promise.race([platform.init(), new Promise((r) => setTimeout(r, 4000))]);
    const owed = backfill();
    event();
    if (save.lang) setLang(save.lang);
    analytics.init();
    await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]);
    this.menuScene();
    this.mode = 'boot';
    this.frame(performance.now());
    this.mode = 'menu';
    this.ui.title();
    if (owed) this.ui.whiskerToast(owed);
    document.getElementById('loading')?.remove();
    platform.ready();
    this.warmUp().catch((e) => console.warn('warm up skipped', e));
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (!this.manual) this.frame(now);
    };
    requestAnimationFrame(loop);
  }
}

function fail(err) {
  console.error(err);
  const box = document.getElementById('loading');
  if (box) box.innerHTML = '<p style="padding:24px;text-align:center;font-size:17px">Не удалось запустить 3D-графику. Открой игру в свежей версии Chrome или Safari.<br><br>3D graphics failed to start.</p>';
}

try {
  loadSave();
  if (save.lang) setLang(save.lang);
  const app = new App();
  // A hook for the test scripts; the server release drops it.
  if (typeof LISKRA_RELEASE === 'undefined') window.__liskra = { app, save };
  app.start().catch(fail);
} catch (err) {
  fail(err);
}
