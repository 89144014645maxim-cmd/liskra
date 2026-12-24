// DOM interface layer: screens, HUD that tracks 3D actors, banners and dialogs.
import * as THREE from 'three';
import { t, getLang, setLang } from '../core/i18n.js';
import { save, persist } from '../core/save.js';
import { sfx, applyVolumes } from '../core/audio.js';
import { speak, stopVoice, preload } from '../core/voice.js';
import { icon } from './icons.js';
import { LEVELS, PERKS, UPGRADES, UPGRADE_MAX, upgradeCost, DAILY, LAST_LEVEL } from '../game/data.js';
import { SKINS } from '../actors/hero.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { STORY } from '../game/story.js';
import { pick, rand } from '../core/math.js';
import { metaScreens } from './meta.js';
import { economyScreens } from './economy.js';
import { DAILY_WHISKERS } from '../game/data.js';
import { earn } from '../game/economy.js';
import { journalScreens } from './journal.js';
import { longScreens } from './long.js';
import { seasonScreens } from './season.js';
import { titan, titanReady, seasonReady } from '../game/season.js';
import { sticker } from './stickers.js';
import { burst, centerOf } from './fx.js';
import { charmSVG } from './charmArt.js';
import { charm, skyOpen, roadOpen, anyLight } from '../game/growth.js';
import { event, eventReady, lampRate, lampStored } from '../game/economy.js';
import { analytics } from '../core/analytics.js';
import { HATS } from '../actors/hats.js';
import { questsReady, CHEST_EVERY, nextGoal, pageCount, beastsReady, rankInfo, rankTitle, rankClaimable } from '../game/meta.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const fill = (key, x) => t(key).replace('{x}', x);
const today = () => new Date().toLocaleDateString('en-CA');
const yesterday = () => new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
const SPEAKER = { fox: '#ff8a1f', owl: '#1f9aa8', cap: '#d92c48', yeti: '#3a86e0', drake: '#d8441c', gloom: '#7438d8', zarya: '#e8a020', nib: '#1f8a9a' };

export class UI {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
    this.float = document.getElementById('float');
    this.screen = null;
    this.hud = null;
    this.enemyEls = new Map();
    this.floaters = [];
    this._v = new THREE.Vector3();
    // Golden buttons shed sparks when pressed.
    this.root.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.btn.gold, .nav.big, .float');
      if (b && !b.disabled) burst({ x: e.clientX, y: e.clientY }, { count: 10, speed: 170, size: 4 });
    });
  }

  // ---- plumbing ------------------------------------------------------------
  show(node, { keepHud = false } = {}) {
    this.screen?.remove();
    this.screen = node;
    if (!keepHud) this.clearHud();
    if (node) this.root.appendChild(node);
    return node;
  }

  on(node, selector, fn, sound = true) {
    node.querySelectorAll(selector).forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sound) sfx.tap();
      fn(b, e);
    }));
  }

  coinsPill() { return `<div class="pill">${icon('coin')}<span class="coins">${save.coins}</span></div>`; }

  rankButton() {
    const { rank, into, need } = rankInfo();
    return `<button class="rankbtn" data-a="path" aria-label="${t('path')}" style="--p:${Math.round((into / need) * 100)}"><i class="disp">${rank}</i>${rankClaimable() ? '<span class="dot"></span>' : ''}</button>`;
  }

  // The light earned in this battle pours into the rank bar.
  xpHTML(before) {
    const was = rankInfo(before), now = rankInfo();
    const up = now.rank > was.rank;
    return `<div class="xp${up ? ' up' : ''}"><i class="disp">${now.rank}</i><div><small>${up ? t('rankUp') : t('rt' + rankTitle(now.rank))} · +${save.xp - before}</small>
      <div class="meter"><i style="--from:${up ? 0 : (was.into / was.need) * 100}%;width:${(now.into / now.need) * 100}%"></i></div></div></div>`;
  }

  // ---- title -----------------------------------------------------------------
  // The very first visit: one button, straight into the story.
  welcome() {
    const node = el(`<div class="screen title welcome">
      <div class="topbar"><span style="flex:1"></span><button class="btn ghost square" data-a="settings" aria-label="${t('settings')}">${icon('gear')}</button></div>
      <div class="logo"><h1>${t('title')}</h1><p>${t('subtitle')}</p></div>
      <div style="flex:1"></div>
      <div class="menu"><button class="btn big pulse" data-a="play">${t('play')}</button></div></div>`);
    this.show(node);
    this.on(node, '[data-a="settings"]', () => this.settings(() => this.title()));
    this.on(node, '[data-a="play"]', () => { analytics.step('play'); this.app.startBattle({ chapter: 0, stage: 0 }); });
  }

  title() {
    if (!save.unlocked && !Object.keys(save.stars).length) return this.welcome();
    const dailyReady = save.daily.last !== today();
    const ev = save.unlocked >= 2 ? event() : null;
    const lamp = lampRate() && lampStored() >= lampRate() ? lampStored() : 0;
    const side = (a, art, label, dot, extra = '') => `<button class="float${extra}" data-a="${a}">${sticker(art)}<span>${label}</span>${dot ? '<span class="dot"></span>' : ''}</button>`;
    const node = el(`<div class="screen title">
      <div class="topbar">${this.rankButton()}${this.coinsPill()}${skyOpen() ? this.dustPill() : ''}${this.wsPill()}<span style="flex:1"></span><button class="btn ghost square" data-a="settings" aria-label="${t('settings')}">${icon('gear')}</button></div>
      <div class="logo"><h1>${t('title')}</h1><p>${t('subtitle')}</p></div>
      <div class="floats left">
        ${side('quests', 'quests', t('quests'), questsReady())}
        ${side('daily', 'daily', t('daily'), dailyReady)}
        ${side('journal', 'journal', t('journalShort'), pageCount() > save.journalSeen || beastsReady())}
        ${save.unlocked >= 2 ? side('season', 'season', t('seasonShort'), seasonReady()) : ''}
      </div>
      <div class="floats right">
        ${ev ? side('event', 'event', fill('daysShort', ev.daysLeft), eventReady(), ev.winter ? ' winter' : '') : ''}
        ${lamp ? side('lamp', 'lamp', `+${lamp}`, true) : ''}
        ${roadOpen() ? (save.stars[LAST_LEVEL] ? side('story', 'road', t('story'), false) : side('starroad', 'road', t('road'), !save.road.best)) : ''}
        ${roadOpen() ? side('titan', 'titan', t('titanShort'), titanReady() || (titan().left > 0 && titan().share < 1)) : ''}
        ${roadOpen() ? side('endless', 'abyss', t('endless'), false) : ''}
      </div>
      <div style="flex:1"></div>
      <div class="menu">
        ${save.unlocked && !save.stars[LAST_LEVEL] ? this.goalHTML(nextGoal()) : ''}
        ${skyOpen() ? this.formCard() : ''}
        ${this.dockHTML()}
      </div></div>`);
    this.show(node);
    this.on(node, '[data-goal]', () => this.followGoal(nextGoal()));
    this.on(node, '[data-a]', (b) => {
      const a = b.dataset.a;
      if (a === 'play' || a === 'road') {
        analytics.step('play');
        // The story leads the way until it is told; then the road takes over.
        if (save.stars[LAST_LEVEL]) { this.wipe(); this.road(); }
        else this.app.openMap();
      }
      if (a === 'starroad') { this.wipe(); this.road(); }
      if (a === 'story') this.app.openMap();
      if (a === 'home') this.app.openHome();
      if (a === 'path') this.path();
      if (a === 'journal') this.journal();
      if (a === 'whiskers') this.whiskers(() => this.title());
      if (a === 'event') this.eventScreen();
      if (a === 'titan') this.titanScreen();
      if (a === 'season') this.seasonScreen();
      if (a === 'lamp') this.lamp();
      if (a === 'quests') this.quests();
      if (a === 'shop') this.shop('up');
      if (a === 'daily') this.daily();
      if (a === 'settings') this.settings(() => this.title());
      if (a === 'sky') { if (skyOpen()) this.sky(undefined, () => this.title()); else this.toast(t('skyLocked')); }
      if (a === 'charms') { if (roadOpen()) this.charms(undefined, () => this.title()); else this.toast(t('charmsLocked')); }
      if (a === 'endless') this.app.startBattle({ endless: true });
    });
    this.countPower(node);
  }

  // The strength number rolls up to its new value, with sparks.
  countPower(node) {
    const box = node.querySelector('.power');
    if (!box) return;
    const from = +box.textContent, to = +box.dataset.to;
    save.powerSeen = to;
    persist();
    if (to <= from) return;
    let shown = from, ticks = 0;
    const tick = () => {
      if (!box.isConnected) return;
      shown = Math.min(to, shown + Math.max(1, Math.ceil((to - from) / 28)));
      box.textContent = shown;
      if (ticks++ % 4 === 0) { burst(centerOf(box), { count: 7, speed: 120, size: 4 }); sfx.coin(); }
      if (shown < to) setTimeout(tick, 40);
    };
    setTimeout(tick, 500);
  }

  toast(text) {
    const n = el(`<div class="hint">${text}</div>`);
    this.root.appendChild(n);
    setTimeout(() => n.remove(), 2000);
  }

  // ---- shop ---------------------------------------------------------------------
  shop(tab) {
    analytics.step('shop');
    const offer = this.app.platform.offer();
    const upIcons = { power: ['claw', '#ff6a3a'], hp: ['heart', '#ff5c8a'], ult: ['star', '#8a6aff'], luck: ['coin', '#f0a020'] };
    const hatRows = () => Object.entries(HATS).map(([id, h]) => {
      const own = save.hats.includes(id), on = save.hat === id;
      return `<div class="item"><i style="--c:${h.color}">${icon('star')}</i><div><b>${t('hat_' + id)}</b></div>
        <button class="btn ${on ? 'ghost' : own ? 'blue' : 'gold'}" data-hat="${id}" ${!own && (h.rank || h.event || save.coins < h.price) ? 'disabled' : ''}>${on ? t('takeOff') : own ? t('equip') : h.rank ? `${icon('lock')}${h.rank}` : h.event ? `${icon('lock')}${t('eventHat')}` : `${h.price} ${icon('coin')}`}</button></div>`;
    }).join('');
    const look = tab !== 'up';
    const rows = tab === 'hat' ? hatRows() : tab === 'up'
      ? UPGRADES.map((id) => {
        const lvl = save.up[id];
        const max = lvl >= UPGRADE_MAX;
        const cost = upgradeCost(lvl);
        return `<div class="item"><i style="--c:${upIcons[id][1]}">${icon(upIcons[id][0])}</i><div><b>${t('u_' + id)}</b><small>${t('u_' + id + 'D')}</small>
          <span class="meter thin"><i style="width:${(lvl / UPGRADE_MAX) * 100}%"></i><b>${t('lv').replace('{x}', lvl)} / ${UPGRADE_MAX}</b></span></div>
          <button class="btn gold" data-up="${id}" ${max || save.coins < cost ? 'disabled' : ''}>${max ? t('maxed') : `${cost} ${icon('coin')}`}</button></div>`;
      }).join('')
      : Object.entries(SKINS).filter(([id]) => id !== 'gloom' && (id !== 'aurora' || save.skins.includes(id))).map(([id, s]) => {
        const own = save.skins.includes(id);
        const on = save.skin === id;
        return `<div class="item"><i style="--c:#${s.fur.toString(16).padStart(6, '0')}">${icon('paw')}</i><div><b>${t('s_' + id)}</b></div>
          <button class="btn ${on ? 'ghost' : own ? 'blue' : 'gold'}" data-skin="${id}" ${on || (!own && save.coins < s.price) ? 'disabled' : ''}>${on ? t('equipped') : own ? t('equip') : `${s.price} ${icon('coin')}`}</button></div>`;
      }).join('');
    const node = el(`<div class="screen shade" style="${look ? 'background:linear-gradient(180deg,rgba(14,6,36,0) 30%,rgba(14,6,36,.7))' : ''}">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><span style="flex:1"></span>${this.wsPill()}${this.coinsPill()}</div>
      <div class="panel" style="margin:${look ? 'auto auto calc(var(--sab) + 12px)' : 'auto'};${look ? 'max-height:52%' : ''}">
        <div class="tabs"><button class="btn ${tab === 'up' ? '' : 'ghost'}" data-tab="up">${t('upgrades')}</button><button class="btn ${tab === 'skin' ? '' : 'ghost'}" data-tab="skin">${t('skins')}</button><button class="btn ${tab === 'hat' ? '' : 'ghost'}" data-tab="hat">${t('hats')}</button></div>
        <div class="scroll">${rows}
          ${offer ? `<div class="item"><i style="--c:#e0307c">${icon('gift')}</i><div><b>${t('offer')}</b><small>${t('offerDesc')}</small></div><button class="btn gold" data-a="offer">${offer.price}</button></div>` : ''}
          <div class="item"><i style="--c:#2a74e0">${icon('ad')}</i><div><b>+150</b><small>${t('forAd')}</small></div><button class="btn blue" data-a="ad">${icon('ad')}</button>${this.skipButton('ad')}</div>
        </div></div></div>`);
    this.show(node);
    this.app.previewSkin(look);
    const again = () => {
      const top = node.querySelector('.scroll').scrollTop;
      this.shop(tab);
      this.screen.querySelector('.scroll').scrollTop = top;
    };
    this.on(node, '[data-a="back"]', () => { this.app.previewSkin(false); this.title(); });
    this.on(node, '[data-tab]', (b) => this.shop(b.dataset.tab));
    this.on(node, '[data-up]', (b) => {
      const id = b.dataset.up, cost = upgradeCost(save.up[id]);
      if (save.coins < cost) return;
      save.coins -= cost;
      save.up[id]++;
      analytics.track('upgrade', { id });
      analytics.step('upgrade');
      persist();
      sfx.perk();
      this.app.celebrate();
      again();
    });
    this.on(node, '[data-hat]', (b) => {
      const id = b.dataset.hat;
      if (!save.hats.includes(id)) {
        if (HATS[id].rank || HATS[id].event || save.coins < HATS[id].price) return;
        save.coins -= HATS[id].price;
        save.hats.push(id);
        analytics.track('hat_buy', { id });
        sfx.perk();
        this.app.celebrate();
      }
      save.hat = save.hat === id ? '' : id;
      persist();
      this.app.hero.setHat(save.hat);
      this.app.hero.pet();
      again();
    });
    this.on(node, '[data-skin]', (b) => {
      const id = b.dataset.skin;
      if (!save.skins.includes(id)) {
        if (save.coins < SKINS[id].price) return;
        save.coins -= SKINS[id].price;
        save.skins.push(id);
        analytics.track('skin_buy', { id });
      }
      save.skin = id;
      persist();
      sfx.perk();
      this.app.setSkin(id);
      again();
    });
    this.reward(node, 'ad', 'shop_coins', () => { save.coins += 150; persist(); sfx.coin(); again(); });
    this.on(node, '[data-a="whiskers"]', () => { this.app.previewSkin(false); this.whiskers(() => this.shop(tab)); });
    this.on(node, '[data-a="offer"]', async () => { if (await this.app.platform.buy('keeper_pack')) again(); });
  }

  daily() {
    const claimed = save.daily.last === today();
    const streak = save.daily.last === today() || save.daily.last === yesterday() ? save.daily.streak : 0;
    const idx = claimed ? (streak - 1) % 7 : streak % 7;
    const missed = !claimed && !streak && save.daily.streak > 1 && save.daily.last ? Math.round((Date.parse(today()) - Date.parse(save.daily.last)) / 864e5) : 0;
    const canKeep = missed > 1 && missed <= 4;
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:none">
      <div class="ribbon disp">${t('daily')}</div>
      <div class="days">${DAILY.map((c, i) => `<div class="day ${i === idx && !claimed ? 'now' : i < idx || (claimed && i === idx) ? 'done' : ''}">${t('day')} ${i + 1}${icon(i === 6 ? 'gift' : 'coin')}<b>${c}</b>${skyOpen() ? `<em class="dust">${icon('dust')}${40 * (i + 1)}</em>` : ''}${DAILY_WHISKERS[i] ? `<em>${icon('whisker')}+${DAILY_WHISKERS[i]}</em>` : ''}</div>`).join('')}</div>
      ${canKeep ? `<p class="muted">${t('streakLost')}</p>${this.adRow('keep', t('keepStreak'), 'gold')}` : ''}
      ${claimed ? `<p class="muted">${t('tomorrow')}</p>` : `<button class="btn ${canKeep ? 'ghost' : 'gold big'}" data-a="claim">${t('claim')}</button>`}
      <button class="btn ghost" data-a="back">${t('back')}</button></div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.title());
    if (canKeep) this.reward(node, 'keep', 'keep_streak', () => { save.daily.last = yesterday(); persist(); this.daily(); });
    this.on(node, '[data-a="claim"]', () => {
      save.coins += DAILY[idx];
      if (skyOpen()) save.dust += 40 * (idx + 1);
      if (DAILY_WHISKERS[idx]) { earn(DAILY_WHISKERS[idx], 'daily'); this.whiskerToast(DAILY_WHISKERS[idx]); }
      save.daily = { last: today(), streak: streak + 1 };
      analytics.track('daily_claim', { day: idx + 1 });
      persist();
      sfx.coin(0); sfx.coin(2); sfx.coin(4);
      this.app.celebrate();
      this.daily();
    });
  }

  settings(back, inBattle = false) {
    const onOff = (v) => t(v ? 'on' : 'off');
    const q = { auto: 'qAuto', high: 'qHigh', low: 'qLow' };
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:none">
      <div class="ribbon disp">${inBattle ? t('pause') : t('settings')}</div>
      ${(getLang() === 'ru' ? ['sound', 'music', 'voice', 'vibro'] : ['sound', 'music', 'vibro']).map((k) => `<div class="set"><span>${t(k)}</span><button class="btn ${save[k] ? '' : 'ghost'}" data-t="${k}">${onOff(save[k])}</button></div>`).join('')}
      <div class="set"><span>${t('quality')}</span><button class="btn blue" data-a="quality">${t(q[save.quality])}</button></div>
      ${inBattle ? '' : `<div class="set"><span>${t('lang')}</span><button class="btn blue" data-a="lang">${getLang() === 'ru' ? 'Русский' : 'English'}</button></div>`}
      ${inBattle ? `<button class="btn big" data-a="back">${t('resume')}</button><button class="btn ghost" data-a="quit">${t('quit')}</button>` : `<button class="btn" data-a="back">${t('back')}</button>`}
      </div></div>`);
    this.show(node, { keepHud: inBattle });
    let taps = 0;
    if (!inBattle) this.on(node, '.ribbon', () => { if (++taps === 5) this.stats(); }, false);
    this.on(node, '[data-t]', (b) => { save[b.dataset.t] = !save[b.dataset.t]; persist(); applyVolumes(); this.settings(back, inBattle); });
    this.on(node, '[data-a="quality"]', () => {
      save.quality = { auto: 'high', high: 'low', low: 'auto' }[save.quality];
      persist();
      this.app.applyQuality();
      this.settings(back, inBattle);
    });
    this.on(node, '[data-a="lang"]', () => {
      setLang(getLang() === 'ru' ? 'en' : 'ru');
      save.lang = getLang();
      persist();
      this.settings(back, inBattle);
    });
    this.on(node, '[data-a="back"]', back);
    this.on(node, '[data-a="quit"]', () => (this.app.battle?.road ? this.app.openRoad() : this.app.battle?.titan ? this.app.openTitan() : this.app.openMap()));
  }

  // ---- battle HUD ------------------------------------------------------------------
  battle(b) {
    this.show(null);
    const hud = el(`<div class="screen hud">
      <div class="enemies"></div>
      <div class="topbar"><button class="btn ghost square" data-a="pause" aria-label="${t('pause')}">${icon('pause')}</button><div class="pill wave" style="padding-left:16px"></div>${`<div class="pill">${icon('coin')}<span class="run">0</span></div>`}</div>
      <div class="perkrow"></div>
      <div class="combo"><b class="stroke">×2</b><span class="stroke">${t('combo')}</span></div>
      <div class="elem"><i></i><span></span></div>
      <div class="herobar"><div class="bar"><em></em><i></i><b></b></div></div>
      <button class="ult" style="--p:0" data-a="ult" aria-label="${t('ult')}"><i>${icon('paw')}</i></button>
      </div>`);
    this.hud = hud;
    this.root.appendChild(hud);
    this.enemyEls.clear();
    this.on(hud, '[data-a="pause"]', () => this.app.pause());
    this.on(hud, '[data-a="ult"]', () => this.app.battle?.useUlt(), false);
    this.element(this.app.hero.element);
    this.update(0);
  }

  clearHud() {
    this.hud?.remove();
    this.hud = null;
    this.enemyEls.clear();
    this.float.innerHTML = '';
    this.floaters.length = 0;
    this.root.querySelectorAll('.hint,.finger,.banner,.react,.praise,.ultflash,.turnflag,.meet').forEach((n) => n.remove());
  }

  element(id) {
    if (!this.hud) return;
    const box = this.hud.querySelector('.elem');
    box.style.setProperty('--c', ELEMENTS[id].ui);
    box.querySelector('i').innerHTML = icon(id);
    box.querySelector('span').textContent = t('el_' + id);
  }

  project(v) {
    this._v.copy(v).project(this.app.camera);
    return [(this._v.x * 0.5 + 0.5) * window.innerWidth, (-this._v.y * 0.5 + 0.5) * window.innerHeight];
  }

  update(dt) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.node.remove(); this.floaters.splice(i, 1); continue; }
      const [x, y] = f.to ? [0, 0] : this.project(f.follow ? f.follow() : f.at);
      if (f.to) {
        const e = k * k;
        const bx = f.from[0] + f.dx * Math.sin(k * Math.PI), by = f.from[1] - 60 * Math.sin(k * Math.PI);
        f.node.style.transform = `translate(${bx + (f.to[0] - bx) * e}px, ${by + (f.to[1] - by) * e}px)`;
      } else {
        const pop = k < 0.15 ? 0.4 + (k / 0.15) * 1.0 : k < 0.3 ? 1.4 - ((k - 0.15) / 0.15) * 0.4 : 1;
        // Long labels stay fully on screen.
        f.half ??= f.node.offsetWidth / 2;
        const half = f.half * Math.max(1, pop) + 12;
        const cx = Math.min(window.innerWidth - half, Math.max(half, x + f.dx * k));
        f.node.style.transform = `translate(${cx}px, ${y - (f.follow ? 50 : 55 * (1 - (1 - k) ** 2))}px) translate(-50%,-50%) scale(${pop})`;
        f.node.style.opacity = k > 0.72 ? (1 - k) / 0.28 : 1;
      }
    }
    const b = this.app.battle;
    if (!this.hud || !b) return;
    const layer = this.hud.querySelector('.enemies');
    for (const e of b.enemies) {
      // No health bar while a boss is still in the air.
      if (e.dead || e.fall) continue;
      let n = this.enemyEls.get(e);
      if (!n) {
        const boss = e.def.boss;
        n = el(`<div class="enemy${boss ? ' boss' : ''}">${boss ? `<b class="name">${t('n_' + e.type)}</b>` : ''}<span class="cd"></span><div class="bar"><em></em><i></i><s></s></div></div>`);
        n._bite = n.querySelector('s');
        n._cd = n.querySelector('.cd');
        n._hp = n.querySelector('i');
        n._lag = n.querySelector('em');
        layer.appendChild(n);
        this.enemyEls.set(e, n);
      }
      this._p = this._p || new THREE.Vector3();
      const [x, y] = this.project(this._p.set(e.pos.x, (e.labelTop ?? e.top) + 0.1, e.pos.z));
      // Bosses near the far wall must not slide under the top bar.
      n.style.transform = `translate(${x}px, ${Math.max(y - 34, e.def.boss ? 96 : 60)}px)`;
      const k = Math.max(0, e.hp / e.maxHp);
      if (n._k !== k) { n._k = k; n._hp.style.transform = n._lag.style.transform = `scaleX(${k})`; }
      // The slice of health the aimed shot would take; a full bite means it goes down.
      const bite = Math.min(k, (b.aimHits?.get(e) || 0) * 0.92 / e.maxHp);
      const mark = `${bite.toFixed(3)}/${k.toFixed(3)}`;
      if (n._m !== mark) {
        n._m = mark;
        n._bite.style.left = `${(k - bite) * 100}%`;
        n._bite.style.width = `${bite * 100}%`;
        n.classList.toggle('aimed', bite > 0);
        n.classList.toggle('doomed', bite > 0 && bite >= k - 0.001);
      }
      if (e.chief && !n._chief) { n._chief = true; n.classList.add('chief'); }
      const cd = e.frozen > 0 ? 'ice' : e.asleep ? 'z' : e.under ? '⛏' : e.def.memory ? '♥' : e.def.rebuild ? `☃${e.turnsLeft}` : e.def.drummer && b.enemies.some((o) => o !== e && !o.dead) ? '♪' : e.cd;
      if (n._c !== cd) { n._c = cd; if (cd === 'ice') n._cd.innerHTML = icon('ice'); else n._cd.textContent = cd; n._cd.classList.toggle('ice', cd === 'ice'); n._cd.classList.toggle('soon', cd !== '♪' && e.cd <= 1 && e.frozen <= 0 && !e.def.memory && !e.asleep && !e.under); }
    }
    const hp = b.hp / b.maxHp;
    const bar = this.hud.querySelector('.herobar .bar');
    if (bar._hp !== b.hp + '/' + b.maxHp) {
      bar._hp = b.hp + '/' + b.maxHp;
      bar.querySelector('i').style.transform = bar.querySelector('em').style.transform = `scaleX(${hp})`;
      bar.querySelector('b').innerHTML = `${icon('heart')}${Math.ceil(b.hp)} / ${b.maxHp}`;
      bar.classList.toggle('low', hp < 0.35);
    }
    const ult = this.hud.querySelector('.ult');
    ult.style.setProperty('--p', b.ult);
    ult.classList.toggle('ready', b.ult >= 100);
    const wave = this.hud.querySelector('.wave');
    const part = `${Math.min(b.wave + 1, b.waveCount)}/${b.waveCount}`;
    const label = b.titan ? t('turnsLeft').replace('{x}', b.turnsLeft) : b.endless ? `${t('wave')} ${b.wave + 1}` : b.road ? `${t('stage')} ${b.road.n} · ${part}` : `${t('wave')} ${part}`;
    if (wave.textContent !== label) wave.textContent = label;
    const task = b.goal === 'rescue' ? `${t('chipRescue')} <b>${3 - b.cagesLeft}/3</b>` : b.goal === 'chief' && b.wave === b.waveCount - 1 ? t('chipChief') : '';
    let chip = this.hud.querySelector('.task');
    if (!chip && task) { chip = el('<div class="pill task"></div>'); this.hud.appendChild(chip); }
    if (chip && chip._t !== task) { chip._t = task; chip.innerHTML = task; chip.hidden = !task; }
    this.hud.querySelector('.run').textContent = b.coins;
    const row = this.hud.querySelector('.perkrow');
    if (row.childElementCount !== b.perks.length) {
      row.innerHTML = b.perks.slice(-8).map((id) => {
        const p = PERKS.find((q) => q.id === id);
        return `<i style="color:${p.color}">${icon(p.icon)}</i>`;
      }).join('');
    }
  }

  hideEnemy(e) {
    this.enemyEls.get(e)?.remove();
    this.enemyEls.delete(e);
  }

  addFloater(html, cls, at, color, life = 0.95, scale = 1) {
    if (this.floaters.length > 40) return;
    const node = el(`<div class="${cls}" style="color:${color}">${html}</div>`);
    if (scale !== 1) node.style.fontSize = `${19 * scale}px`;
    this.float.appendChild(node);
    this.floaters.push({ node, at: at.clone(), t: 0, life, dx: rand(-26, 26) });
  }

  damage(at, n, color, big) { this.addFloater(n, `dmg${big ? ' big' : ''}`, at, color); }
  comic(at, word, big) { this.addFloater(word, `comic${big ? ' big' : ''}`, at, '#fff45a', 0.8); }

  // Speech bubbles stay with whoever is talking; one at a time keeps them readable.
  say(follow, text) {
    const now = performance.now();
    if (now - (this.saidAt || 0) < 1100 || this.floaters.length > 40) return false;
    this.saidAt = now;
    this.addFloater(text, 'say', follow(), '#3a2456', 1.7);
    Object.assign(this.floaters[this.floaters.length - 1], { follow, dx: 0 });
    return true;
  }

  eventBadge(id) {
    this.hud?.querySelector('.event')?.remove();
    if (id) this.hud?.appendChild(el(`<div class="event e-${id}">${icon('star')}${t(`ev_${id}`)}</div>`));
  }

  floatText(at, text, color, scale) { this.addFloater(text, 'dmg', at, color, 1.15, scale); }

  coinBurst(at, count, total) {
    if (!this.hud) return;
    const from = this.project(at);
    const target = this.hud.querySelector('.run').parentElement.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const node = el(`<div class="fly-coin">${icon('coin')}</div>`);
      this.float.appendChild(node);
      this.floaters.push({ node, from: [from[0] - 12, from[1] - 12], to: [target.left + 8, target.top + 6], t: -i * 0.05, life: 0.75, dx: rand(-90, 90), at });
      node.style.transform = 'translate(-99px,-99px)';
    }
    sfx.coin(1);
  }

  once(html, ms) {
    const n = el(html);
    this.root.appendChild(n);
    setTimeout(() => n.remove(), ms);
    return n;
  }

  waveBanner(title, sub) {
    this.once(`<div class="banner"><h2 class="stroke${sub ? ' warn' : ''}">${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>`, 1550);
  }
  reaction(name, color) {
    this.root.querySelectorAll('.react').forEach((n) => n.remove());
    this.once(`<div class="react disp stroke" style="color:${color}">${name}!</div>`, 1350);
  }
  praise(combo) {
    const words = getLang() === 'ru' ? ['ВОТ ЭТО ДА!', 'СУПЕР!', 'ОГОНЬ!', 'НЕВЕРОЯТНО!'] : ['WOW!', 'SUPER!', 'ON FIRE!', 'UNREAL!'];
    const word = Math.floor(Math.random() * words.length);
    speak(`a_praise_${word}`);
    this.once(`<div class="praise disp stroke">${words[word]} ×${combo}</div>`, 1150);
  }
  // Manga-style slash across the screen with the hero's face.
  cutin(portrait, text, color) {
    this.root.querySelectorAll('.cutin').forEach((n) => n.remove());
    this.once(`<div class="cutin" style="--c:${color}"><i></i><img src="${portrait}" alt=""><b class="disp stroke">${text}</b></div>`, 1250);
  }
  ultReady() {
    const u = this.hud?.querySelector('.ult');
    if (u) this.toast(t('ultReady'));
  }
  combo(n) {
    const box = this.hud?.querySelector('.combo');
    if (!box) return;
    box.classList.remove('on', 'hot');
    if (n < 2) return;
    void box.offsetWidth;
    box.querySelector('b').textContent = `×${n}`;
    box.classList.add('on');
    if (n >= 5) box.classList.add('hot');
  }
  turn(mine) {
    this.root.querySelectorAll('.turnflag').forEach((n) => n.remove());
    const n = el(`<div class="turnflag" style="color:${mine ? '#b8ffb0' : '#ff9ab0'}">${mine ? t('turn') : t('enemyTurn')}</div>`);
    this.root.appendChild(n);
  }

  hint(text, finger = false) {
    this.clearHint();
    this.root.appendChild(el(`<div class="hint">${text}</div>`));
    if (finger) this.root.appendChild(el('<div class="finger"></div>'));
  }
  clearHint() { this.root.querySelectorAll('.hint,.finger').forEach((n) => n.remove()); }

  // ---- perks ------------------------------------------------------------------------
  perks(list, choose, reroll) {
    const color = { common: '#8ab6ff', rare: '#ffd45a', epic: '#ff6ad8' };
    let rerolled = false;
    const render = (items) => {
      const node = el(`<div class="screen shade" style="justify-content:center;gap:16px">
        <h2 class="stroke">${t('choose')}</h2>
        <div class="cards">${items.map((p, i) => `<button class="card" data-i="${i}" style="--r:${color[p.rarity]};--c:${p.color};animation-delay:${i * 0.09}s">
          <i>${icon(p.icon)}</i><span><u>${t(p.rarity)}</u><b>${t('p_' + p.id)}</b><small>${t('p_' + p.id + 'D')}</small></span></button>`).join('')}</div>
        ${rerolled ? '' : this.adRow('reroll', t('reroll'))}</div>`);
      this.clearHint();
      this.screen?.remove();
      this.screen = node;
      this.root.appendChild(node);
      let done = false;
      this.on(node, '.card', (b) => {
        if (done) return;
        done = true;
        this.screen.remove();
        this.screen = null;
        choose(items[+b.dataset.i]);
      });
      this.reward(node, 'reroll', 'reroll', () => { if (!done) { rerolled = true; render(reroll()); } });
    };
    sfx.perk();
    render(list);
  }

  // ---- results --------------------------------------------------------------------------
  victory(stars, coins, win, onNext, onMap) {
    const before = this.app.battle?.xpBefore ?? save.xp;
    const road = win.road;
    const cards = (win.cards || []).map((c, i) => `<i class="loot-card" style="animation-delay:${1.5 + i * 0.3}s">${charmSVG(c.id, charm(c.id).rarity)}<b>${c.fresh ? t('fresh') : '+1'}</b></i>`).join('');
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:calc(100% - 60px)">
      <div class="ribbon disp">${road ? `${t('stage')} ${road} ✓` : t('victory')}</div>
      <div class="stars">${[1, 2, 3].map((k) => icon('star', k <= stars ? 'on' : '')).join('')}</div>
      <div class="rewards"><div class="reward">${icon('coin')}<span class="total">+0</span></div>
        ${win.dust ? `<div class="reward dust${win.doubled ? ' doubled' : ''}">${icon('dust')}<span class="dusttotal">+${win.dust}</span>${win.doubled ? '<em>×2</em>' : ''}</div>` : ''}</div>
      ${cards ? `<div class="lootrow">${cards}</div>` : ''}
      <p class="bonusline">${win.percent ? `<span>${icon('fire')}${t('streak')} ×${win.streak} · +${win.percent}%</span>` : ''}<span>${icon('burst')}+${win.lights}</span></p>
      ${this.xpHTML(before)}
      ${road ? '' : `<div class="meter"><i style="width:${((save.chest || CHEST_EVERY) / CHEST_EVERY) * 100}%"></i><b>${icon('gift')}${save.chest || CHEST_EVERY} / ${CHEST_EVERY}</b></div>`}
      ${road || roadOpen() || win.first ? '' : this.goalHTML(nextGoal())}
      ${win.first ? '' : this.adRow('double', t('double'))}
      ${onNext ? `<button class="btn big" data-a="next">${t('next')}</button>` : ''}
      <div class="row2">${anyLight() && !win.first ? `<button class="btn blue" data-a="power">${icon('dust')}${t('canLight')}</button>` : ''}
      <button class="btn ghost" data-a="map">${road ? t('toRoad') : t('toMap')}</button></div></div></div>`);
    this.show(node);
    if (rankInfo().rank > rankInfo(before).rank) setTimeout(() => node.isConnected && speak('a_rankUp'), 1600);
    node.querySelectorAll('.stars .on').forEach((s, i) => {
      s.style.animationDelay = `${0.35 + i * 0.35}s`;
      setTimeout(() => sfx.star(i), 420 + i * 350);
    });
    node.querySelectorAll('.loot-card').forEach((c, i) => setTimeout(() => {
      if (!node.isConnected) return;
      burst(centerOf(c), { count: 18 });
      sfx.mote();
    }, 1650 + i * 300));
    const total = node.querySelector('.total');
    let shown = 0, earned = coins;
    const tick = () => {
      shown = Math.min(earned, shown + Math.ceil(earned / 30));
      total.textContent = `+${shown}`;
      if (shown % 3 === 0) sfx.coin();
      if (shown < earned && node.isConnected) setTimeout(tick, 35);
    };
    setTimeout(tick, 1300);
    this.reward(node, 'double', 'double', () => {
      save.coins += coins;
      save.dust += win.dust || 0;
      persist();
      earned = coins * 2;
      shown = coins;
      tick();
      const dust = node.querySelector('.dusttotal');
      if (dust) { dust.textContent = `+${win.dust * 2}`; burst(centerOf(dust), { count: 26 }); }
      node.querySelector('.adrow').remove();
      this.app.celebrate();
    });
    this.on(node, '[data-a="next"]', onNext);
    this.on(node, '[data-a="power"]', () => {
      if (road) this.app.openRoad('sky');
      else { this.app.menuScene(); this.sky(undefined, () => this.app.openMap()); }
    });
    // On the result screen the goal card only informs.
    const goal = node.querySelector('.goal');
    if (goal) goal.disabled = true;
    this.on(node, '[data-a="map"]', onMap);
  }

  defeat(battle, coins, canRevive, onRevive, onRetry, onMap, onPower, onShop) {
    // A lost fight should end with something to do about it.
    const upgrade = !battle.endless && UPGRADES.some((id) => save.up[id] < UPGRADE_MAX && save.coins >= upgradeCost(save.up[id]));
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:none">
      <div class="ribbon disp">${t('defeat')}</div>
      ${battle.endless ? `<p class="disp">${t('reached')} ${battle.wave + 1}</p><p class="muted">${t('record')}: ${save.endlessBest}</p>` : ''}
      ${battle.road ? `<p class="muted">${t('roadEase')}</p>` : ''}
      ${canRevive ? this.adRow('revive', t('revive'), 'gold big pulse') : ''}
      ${save.streak > 1 && canRevive && !battle.endless ? `<p class="muted">${t('streakKeep').replace('{x}', save.streak)}</p>` : ''}
      ${coins ? `<div class="reward">${icon('coin')}<span>+${coins}</span></div>` : ''}
      ${upgrade ? `<button class="btn blue" data-a="shop">${icon('coin')}${t('grow')}</button>` : ''}
      ${!battle.endless && anyLight() ? `<button class="btn blue" data-a="power">${icon('dust')}${t('canLight')}</button>` : ''}
      <button class="btn" data-a="retry">${t('restart')}</button>
      <button class="btn ghost" data-a="map">${t('giveUp')}</button></div></div>`);
    this.show(node, { keepHud: true });
    this.reward(node, 'revive', 'revive', () => { this.screen.remove(); this.screen = null; onRevive(); });
    this.on(node, '[data-a="retry"]', onRetry);
    this.on(node, '[data-a="map"]', onMap);
    this.on(node, '[data-a="power"]', onPower);
    this.on(node, '[data-a="shop"]', onShop);
  }

  // ---- story dialog -------------------------------------------------------------------------
  dialog(key, onLine, done) {
    const lines = STORY[key];
    preload(lines.map((_, k) => `${key}_${k}`));
    const node = el(`<div class="screen dialog"><button class="btn ghost skip" data-a="skip">${getLang() === 'ru' ? 'Пропустить' : 'Skip'}</button></div>`);
    this.show(node);
    let i = -1, typing = 0, full = '', shown = 0, bubble = null;
    const stop = () => { clearInterval(typing); typing = 0; };
    const finish = () => { stop(); stopVoice(); onLine(null); done(); };
    const next = () => {
      if (typing) { stop(); bubble.querySelector('span').textContent = full; onLine(lines[i][0], lines[i][1], false); return; }
      i++;
      if (i >= lines.length) return finish();
      const [who, mood, ru, en] = lines[i];
      full = getLang() === 'ru' ? ru : en;
      shown = 0;
      bubble?.remove();
      bubble = el(`<div class="bubble" style="--c:${SPEAKER[who]}"><b class="disp">${t('n_' + who)}</b><span></span><em>▸</em></div>`);
      node.appendChild(bubble);
      onLine(who, mood, true);
      const pitch = { fox: 620, owl: 440, cap: 220, yeti: 160, drake: 300, gloom: 190, zarya: 500 }[who];
      // With a recorded line the mouth moves and the letters run for as long as the voice does.
      const line = i;
      const sec = speak(`${key}_${line}`, { level: 'talk', onEnd: () => { if (line === i && !typing) onLine(who, mood, false); } });
      typing = setInterval(() => {
        shown += 1;
        bubble.querySelector('span').textContent = full.slice(0, shown);
        if (!sec && shown % 3 === 0) sfx.talk(pitch);
        if (shown >= full.length) { stop(); if (!sec) onLine(who, mood, false); }
      }, sec ? Math.max(18, Math.min(75, (sec * 900) / full.length)) : 28);
    };
    node.addEventListener('click', next);
    this.on(node, '[data-a="skip"]', finish);
    next();
  }

  adOverlay() {
    return new Promise((resolve) => {
      const n = el(`<div class="screen adv">${icon('ad')}<h3>${t('adDemo')}</h3><p class="muted">${t('adNote')}</p></div>`);
      n.firstElementChild.style.fontSize = '64px';
      this.root.appendChild(n);
      setTimeout(() => { n.remove(); resolve(true); }, 1600);
    });
  }
}

Object.assign(UI.prototype, metaScreens, economyScreens);

Object.assign(UI.prototype, journalScreens, longScreens, seasonScreens);
