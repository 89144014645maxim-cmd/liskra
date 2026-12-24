// Screens of the long progression: the constellation sky, charms and the star road.
import { LAST_LEVEL } from '../game/data.js';
import { t } from '../core/i18n.js';
import { save } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon } from './icons.js';
import { charmSVG } from './charmArt.js';
import { sticker } from './stickers.js';
import { burst, comet, centerOf } from './fx.js';
import { analytics } from '../core/analytics.js';
import { canBuild } from '../game/meta.js';
import {
  lightsIn, totalLights, nextCost, canLight, anyLight, light, nextForm, CHARMS, charm, owned, charmValue, charmFull,
  copiesNeeded, upgradePriceOf, charmReady, upgradeCharm, wear, slots, power, doubleLeft, skyOpen, roadOpen,
} from '../game/growth.js';
import { SKY_IDS, SKY_PER_LIGHT, PER_TIER, TIERS, SKY_MAX, CHARM_MAX, RARITY, formOf, stageDust, stageCoins } from '../game/curves.js';
import { roadStage, MUTATORS, islandOfStage } from '../game/road.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const fill = (key, values) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), t(key));
const pct = (v) => `+${(Math.round(v * 1000) / 10).toLocaleString()}%`;
const TIER_COLOR = ['#e6ecff', '#ffd45a', '#ff8ac8', '#6ff0ff', '#b8ff6a'];
// Twelve stars for every figure, joined in order.
const SHAPES = {
  fox: [[20, 18], [34, 36], [50, 32], [66, 36], [80, 18], [78, 46], [88, 60], [66, 70], [50, 86], [34, 70], [12, 60], [22, 46]],
  bear: [[18, 30], [28, 14], [40, 28], [60, 28], [72, 14], [82, 30], [86, 54], [74, 74], [60, 84], [40, 84], [26, 74], [14, 54]],
  owl: [[28, 14], [50, 28], [72, 14], [78, 36], [72, 52], [86, 70], [66, 86], [50, 74], [34, 86], [14, 70], [28, 52], [22, 36]],
  cat: [[30, 12], [42, 26], [56, 24], [68, 12], [70, 38], [62, 50], [76, 72], [90, 52], [92, 76], [74, 88], [34, 88], [32, 46]],
  dragon: [[8, 62], [22, 44], [14, 24], [34, 36], [46, 14], [56, 40], [72, 26], [92, 34], [78, 48], [90, 72], [66, 62], [46, 80]],
  whale: [[8, 50], [22, 32], [44, 24], [64, 30], [76, 46], [90, 26], [94, 46], [82, 58], [70, 66], [50, 76], [28, 72], [12, 62]],
  rabbit: [[34, 6], [44, 34], [54, 32], [66, 6], [68, 36], [74, 52], [66, 68], [80, 84], [58, 90], [34, 86], [24, 66], [30, 46]],
  deer: [[20, 10], [32, 26], [24, 38], [42, 40], [50, 30], [58, 40], [76, 38], [68, 26], [80, 10], [64, 62], [50, 88], [36, 62]],
  wolf: [[18, 10], [36, 30], [52, 26], [68, 32], [76, 12], [76, 44], [92, 62], [74, 68], [60, 64], [50, 88], [34, 68], [20, 44]],
  phoenix: [[50, 10], [58, 30], [94, 12], [82, 42], [66, 52], [74, 88], [50, 68], [26, 88], [34, 52], [18, 42], [6, 12], [42, 30]],
  bee: [[50, 16], [62, 30], [86, 14], [92, 36], [66, 42], [66, 66], [50, 90], [34, 66], [34, 42], [8, 36], [14, 14], [38, 30]],
  unicorn: [[58, 4], [52, 28], [68, 30], [84, 46], [88, 64], [72, 70], [58, 54], [52, 72], [58, 92], [28, 92], [24, 56], [34, 32]],
};
const figure = (id, lit, color, under) => {
  const p = SHAPES[id];
  const lines = p.map((a, k) => {
    const b = p[(k + 1) % p.length];
    const on = k < lit && (k + 1 < lit || lit >= PER_TIER);
    return `<line data-l="${k}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" style="stroke:${on ? color : under}" class="${on ? 'on' : under !== 'transparent' ? 'was' : ''}" pathLength="1"/>`;
  }).join('');
  return `<polygon points="${p.map((q) => q.join(',')).join(' ')}" class="body" style="fill:${color};opacity:${0.05 + (lit / PER_TIER) * 0.13}"/>${lines}`;
};
const starAt = ([x, y], k, lit, color, under) => `<g class="st ${k < lit ? 'on' : k === lit ? 'next' : under !== 'transparent' ? 'was' : ''}" data-s="${k}" transform="translate(${x} ${y})" style="--c:${k < lit ? color : under !== 'transparent' ? under : '#8a86c8'}">
  <circle class="halo" r="6.500"/><path d="M0-4.600 1.350-1.400 4.600 0 1.350 1.400 0 4.600-1.350 1.400-4.600 0-1.350-1.400z"/></g>`;

export const longScreens = {
  dustPill() { return `<div class="pill dust">${icon('dust')}<span class="dustn">${save.dust}</span></div>`; },

  dustToast(n) {
    const node = el(`<div class="wstoast dust">${icon('dust')}<b class="disp">+${n}</b></div>`);
    this.root.appendChild(node);
    setTimeout(() => node.remove(), 2800);
  },

  // ---- the sky ---------------------------------------------------------------------------------
  sky(index, back) {
    analytics.step('sky');
    if (back) this.skyBack = back;
    let at = index ?? this.skyIndex;
    // Open on the figure closest to completing its circle.
    if (at === undefined) at = SKY_IDS.map((id, i) => [lightsIn(id) >= SKY_MAX ? -1 : lightsIn(id) % PER_TIER, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0][1];
    this.skyIndex = at;
    const id = SKY_IDS[at], n = lightsIn(id), full = n >= SKY_MAX;
    const tier = full ? TIERS - 1 : Math.floor(n / PER_TIER), lit = full ? PER_TIER : n % PER_TIER;
    const color = TIER_COLOR[tier], under = tier ? TIER_COLOR[tier - 1] : 'transparent';
    const [stat, per] = SKY_PER_LIGHT[id];
    const node = el(`<div class="screen sky">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><span style="flex:1"></span>${this.dustPill()}</div>
      <div class="skyhead"><h2 class="disp">${t(`sky_${id}`)}</h2>
        <div class="tiers">${Array.from({ length: TIERS }, (_, i) => `<s style="--c:${TIER_COLOR[i]}" class="${n >= (i + 1) * PER_TIER ? 'on' : i === tier ? 'now' : ''}"></s>`).join('')}</div>
        <p>${t(`st_${stat}`)} <b class="sval">${pct(per * n)}</b> <small>· ${pct(per)} ${t('perStar')}</small></p></div>
      <div class="starfield"><button class="arrow" data-turn="-1" aria-label="‹">‹</button>
        <svg class="figure" viewBox="-8 -6 116 112">${figure(id, lit, color, under)}${SHAPES[id].map((p, k) => starAt(p, k, lit, color, under)).join('')}</svg>
        <button class="arrow" data-turn="1" aria-label="›">›</button></div>
      <div class="skyfoot">
        <p class="skyform">${this.formLine()}</p>
        <div class="adrow"><button class="btn big gold" data-a="light" ${canLight(id) ? '' : 'disabled'}>${full ? t('skyFull') : `${t('lightStar')} <em>${icon('dust')}${nextCost()}</em>`}</button></div>
        <button class="btn ghost small" data-a="all" ${canLight(id) ? '' : 'disabled'}>${t('lightAll')}</button>
        <div class="figs">${SKY_IDS.map((other, i) => {
    const m = lightsIn(other);
    return `<button class="fig${i === at ? ' sel' : ''}" data-fig="${i}" style="--c:${TIER_COLOR[Math.min(TIERS - 1, Math.floor(m / PER_TIER))]}"><svg viewBox="-6 -6 112 112"><polygon points="${SHAPES[other].map((q) => q.join(',')).join(' ')}"/></svg><small>${m}/${SKY_MAX}</small></button>`;
  }).join('')}</div>
      </div></div>`);
    const already = this.screen?.classList.contains('sky');
    this.show(node);
    if (already) node.classList.add('covering');
    else setTimeout(() => node.classList.add('covering'), 450);
    const strip = node.querySelector('.figs'), sel = node.querySelector('.fig.sel');
    strip.scrollLeft = sel.offsetLeft - strip.clientWidth / 2 + sel.clientWidth / 2;
    this.on(node, '[data-a="back"]', () => (this.skyBack || (() => this.title()))());
    this.on(node, '[data-turn]', (b) => this.sky((at + +b.dataset.turn + SKY_IDS.length) % SKY_IDS.length));
    this.on(node, '[data-fig]', (b) => this.sky(+b.dataset.fig));
    let busy = false;
    const kindle = (all) => {
      if (busy || !canLight(id)) return;
      busy = true;
      const svg = node.querySelector('.figure');
      const step = () => {
        if (!node.isConnected) return;
        const got = light(id);
        if (!got) { this.sky(at); return; }
        const target = svg.querySelector(`[data-s="${got.index}"]`);
        const hue = TIER_COLOR[Math.min(TIERS - 1, Math.floor((lightsIn(id) - 1) / PER_TIER))];
        node.querySelector('.dustn').textContent = save.dust;
        comet(centerOf(node.querySelector('.pill.dust')), centerOf(target), () => {
          if (!node.isConnected) return;
          target.classList.remove('next', 'was');
          target.classList.add('on', 'fresh');
          target.style.setProperty('--c', hue);
          const prev = svg.querySelector(`[data-l="${(got.index + PER_TIER - 1) % PER_TIER}"]`);
          if (got.index > 0) { prev.style.stroke = hue; prev.classList.remove('was'); prev.classList.add('on'); }
          svg.querySelector(`[data-s="${got.index + 1}"]`)?.classList.add('next');
          burst(centerOf(target), { count: all ? 12 : 26, colors: [hue, '#ffffff', '#fff3a0'] });
          sfx.star(got.index % 3);
          node.querySelector('.sval').textContent = pct(per * lightsIn(id));
          this.app.refreshForm();
          if (got.form) return this.formReveal(got.form, () => this.sky(at));
          if (got.tierDone) {
            svg.classList.add('awake');
            burst(centerOf(svg), { count: 90, speed: 420, size: 8, colors: [hue, '#ffffff', '#fff3a0', '#ff8ac8'] });
            this.once(`<div class="react disp stroke" style="color:${hue}">${t('awakened')}</div>`, 1500);
            sfx.win();
            setTimeout(() => { if (node.isConnected) this.sky(at); }, 1600);
            return;
          }
          if (all && canLight(id)) step();
          else setTimeout(() => { if (node.isConnected) this.sky(at); }, all ? 250 : 130);
        }, hue, all ? 0.16 : 0.28);
      };
      step();
    };
    this.on(node, '[data-a="light"]', () => kindle(false), false);
    this.on(node, '[data-a="all"]', () => kindle(true), false);
  },

  formLine() {
    const next = nextForm();
    return next ? `${t('nextForm')} <b>${t(`form${next.form}`)}</b> ${fill('starsLeft', { x: next.need - next.lights })}` : t('formMax');
  },

  // A new effect around the fox deserves a moment of its own.
  formReveal(form, done) {
    this.app.menuScene();
    sfx.reveal();
    this.reveal(t('formNew'), t(`form${form}`), `${t(`formD${form}`)} ${t('formBonus')}`, done);
    this.app.celebrate();
  },

  // The title screen's progress card: the current form, total strength and the next form.
  formCard() {
    const next = nextForm(), form = formOf(totalLights()), now = power();
    const share = next ? ((next.lights - next.from) / (next.need - next.from)) * 100 : 100;
    return `<button class="formcard" data-a="sky"><i class="orb disp">${form || icon('dust')}</i><div>
      <small>${t('radiance')}${form ? ` · ${t(`form${form}`)}` : ''}</small>
      <b>${t('power')} <span class="power" data-to="${now}">${Math.min(save.powerSeen || now, now)}</span></b>
      <span class="meter"><i style="width:${share}%"></i><b>${next ? `${icon('star')}${next.lights}/${next.need} · ${t(`form${next.form}`)}` : t('formMax')}</b></span></div>
      ${anyLight() ? '<span class="dot"></span>' : ''}</button>`;
  },

  // ---- charms -----------------------------------------------------------------------------------
  charms(selected, back) {
    analytics.step('charms');
    if (back) this.charmBack = back;
    const open = slots();
    const slot = (i) => {
      const id = save.worn[i];
      if (i >= open) return `<div class="slot locked">${icon('lock')}<small>${[0, 30, 120][i]}★</small></div>`;
      return id ? `<button class="slot" data-c="${id}">${charmSVG(id, charm(id).rarity)}<small>${fill('lv', { x: owned(id).lv })}</small></button>` : '<div class="slot empty">+</div>';
    };
    // The charms she has come first.
    const cards = [...CHARMS].sort((a, b) => !!owned(b.id) - !!owned(a.id)).map((c) => {
      const s = owned(c.id);
      if (!s) return `<button class="ccard none" data-c="${c.id}" style="--r:${RARITY[c.rarity].color}">${charmSVG(c.id, c.rarity, { face: false })}<small>???</small></button>`;
      const need = copiesNeeded(c.id);
      return `<button class="ccard${save.worn.includes(c.id) ? ' worn' : ''}" data-c="${c.id}" style="--r:${RARITY[c.rarity].color}">${charmSVG(c.id, c.rarity)}<small>${fill('lv', { x: s.lv })}</small>
        <span class="bar"><i style="width:${need ? Math.min(100, (s.n / need) * 100) : 100}%"></i></span>${charmReady(c.id) ? '<span class="dot"></span>' : ''}</button>`;
    }).join('');
    let detail = '';
    if (selected) {
      const c = charm(selected), s = owned(selected), need = copiesNeeded(selected), price = upgradePriceOf(selected);
      detail = `<div class="detail" style="--r:${RARITY[c.rarity].color}">${charmSVG(c.id, c.rarity, { face: !!s })}<div>
        <b class="disp">${s ? t(`ch_${c.id}`) : '???'}</b><em>${t(c.rarity)}</em>
        <p>${t(`st_${c.stat}`)} <b>${pct(charmValue(c.id, s?.lv || 1))}</b>${s && s.lv < CHARM_MAX ? ` → <b>${pct(charmValue(c.id, s.lv + 1))}</b>` : ''}</p>
        ${!s ? `<p class="muted">${t('charmHint')}</p>` : s.lv >= CHARM_MAX ? `<p class="muted">${t('maxed')}</p>` : `<span class="meter thin"><i style="width:${Math.min(100, (s.n / need) * 100)}%"></i><b>${charmFull(c.id) ? t('cardsFull') : `${s.n} / ${need}`}</b></span>`}
        </div>${s ? `<div class="acts"><button class="btn ${save.worn.includes(c.id) ? 'ghost' : 'blue'}" data-a="wear">${save.worn.includes(c.id) ? t('takeOff') : t('equip')}</button>
          ${s.lv < CHARM_MAX ? `<button class="btn gold" data-a="up" ${charmReady(c.id) ? '' : 'disabled'}>${t('upgradeBtn')} ${price} ${icon('coin')}</button>` : ''}</div>` : ''}</div>`;
    }
    const node = el(`<div class="screen shade charms">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${t('charms')}</h3>${this.coinsPill()}</div>
      <div class="panel" style="margin:auto"><div class="slots">${[0, 1, 2].map(slot).join('')}</div>
        <div class="scroll"><div class="cgrid">${cards}</div></div>${detail || `<p class="muted">${t('charmHint')}</p>`}</div></div>`);
    const top = this.screen?.querySelector('.cgrid')?.parentElement.scrollTop || 0;
    this.show(node);
    node.querySelector('.scroll').scrollTop = top;
    this.on(node, '[data-a="back"]', () => (this.charmBack || (() => this.title()))());
    this.on(node, '[data-c]', (b) => this.charms(b.dataset.c));
    this.on(node, '[data-a="wear"]', () => { wear(selected); this.app.refreshForm(); sfx.perk(); this.charms(selected); });
    this.on(node, '[data-a="up"]', (b) => {
      const from = centerOf(b);
      if (!upgradeCharm(selected)) return;
      sfx.perk();
      this.charms(selected);
      burst(from, { count: 40 });
      const art = this.screen.querySelector('.detail .charm-art');
      art.classList.add('leveled');
      burst(centerOf(art), { count: 40, colors: [RARITY[charm(selected).rarity].color, '#ffffff'] });
    });
  },

  // ---- the star road -------------------------------------------------------------------------------
  road() {
    analytics.step('road_screen');
    const n = save.road.stage, spec = roadStage(n);
    const first = Math.floor((n - 1) / 10) * 10 + 1;
    const island = islandOfStage(n);
    const m = spec.mutator;
    const face = this.app.portrait('happy');
    const path = Array.from({ length: 10 }, (_, i) => {
      const k = first + i, state = k < n ? 'done' : k === n ? 'now' : '';
      const mark = k % 10 === 0 ? `<img src="${this.app.creaturePortrait(roadStage(k).boss)}" alt="">` : k % 5 === 0 ? icon('star') : k < n ? '✓' : k;
      return `<span class="node ${state}${k % 5 === 0 ? ' prize' : ''}${k % 10 === 0 ? ' boss' : ''}" style="--x:${Math.round(Math.sin(i * 1.15) * 34)}%">${k === n ? `<img class="me" src="${face}" alt="">` : ''}<i>${mark}</i></span>`;
    }).join('');
    const left = doubleLeft();
    const node = el(`<div class="screen shade road">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3 class="wrap">${t('roadTitle')}</h3>${this.dustPill()}</div>
      <div class="panel roadpanel isle b${island}" style="margin:auto">
        <b class="disp chapter">${t('chapter')} ${Math.floor((n - 1) / 10) + 1} · ${t(`b${island + 1}`)}</b>
        <div class="trail-road">${path}</div>
        <div class="stagecard">
          <div class="stagehead"><b class="disp">${t('stage')} ${n}</b>
            ${spec.boss ? `<em class="tag boss">${t('boss')}</em>` : spec.elite ? `<em class="tag elite">${t('elite')}</em>` : ''}
            ${m ? `<em class="tag" style="--c:${MUTATORS[m].color}">${t(`mu_${m}`)}</em>` : ''}</div>
          ${m ? `<p>${t(`muD_${m}`)}</p>` : ''}
          <div class="loot"><span>${icon('dust')}${Math.round(stageDust(n) * (MUTATORS[m]?.dust || 1) * (left ? 2 : 1))}</span><span>${icon('coin')}~${stageCoins(n)}</span>${spec.cards ? `<span>${icon('gift')}×${spec.cards}</span>` : ''}</div>
          <small>${left ? fill('doubleLeft', { x: left }) : t('doubleDone')}</small>
        </div>
        <button class="btn big pulse" data-a="go">${t('go')}</button>
        ${anyLight() ? `<button class="btn blue small" data-a="sky">${icon('dust')}${t('canLight')}</button>` : ''}
      </div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="go"]', () => this.app.startBattle({ road: n }));
    this.on(node, '[data-a="sky"]', () => this.sky(undefined, () => this.road()));
  },

  // The five buttons along the bottom of the title screen.
  dockHTML() {
    const item = (a, name, label, locked, dot, big) => `<button class="nav${big ? ' big' : ''}${locked ? ' locked' : ''}" data-a="${a}">${sticker(name)}<span>${label}</span>${locked ? `<i>${icon('lock')}</i>` : ''}${dot && !locked ? '<span class="dot"></span>' : ''}</button>`;
    return `<nav class="navbar">
      ${item('home', 'home', t('home'), false, canBuild())}
      ${item('charms', 'charm', t('charms'), !roadOpen(), CHARMS.some((c) => charmReady(c.id)))}
      <button class="nav big" data-a="play">${sticker('road')}<b class="disp">${t('play')}</b><small>${save.stars[LAST_LEVEL] ? `${t('stage')} ${save.road.stage}` : save.unlocked ? `${t('level')} ${Math.floor(save.unlocked / 5) + 1}-${(save.unlocked % 5) + 1}` : t('story')}</small></button>
      ${item('sky', 'sky', t('sky'), !skyOpen(), anyLight())}
      ${item('shop', 'shop', t('shopShort'), false, false)}
    </nav>`;
  },
};
