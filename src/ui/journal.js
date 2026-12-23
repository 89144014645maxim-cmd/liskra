// The island map, the Lantern's diary (memories and creatures), and the small cards that
// keep the player curious: what was just remembered, who just appeared, what comes next.
import { t, getLang } from '../core/i18n.js';
import { speak, stopVoice } from '../core/voice.js';
import { save } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon } from './icons.js';
import { scenery } from './scenery.js';
import { LEVELS, BOSS_OF } from '../game/data.js';
import { PAGES, TEASERS } from '../game/journal.js';
import { goalOf } from '../game/arenas.js';
import {
  pageCount, pageOpen, BEASTS, beastNext, beastReady, beastsReady, claimBeast, STAR_TIERS, islandStars, claimStarChest,
} from '../game/meta.js';
import { analytics } from '../core/analytics.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const lang = () => (getLang() === 'ru' ? 0 : 1);
const page = (i) => ({ title: PAGES[i][lang() * 2], text: PAGES[i][lang() * 2 + 1] });
const GIFT_ICON = { page: 'book', tail: 'fire', spirit: 'star', chest: 'gift' };
// Where the five stones of each island path sit: [x %, y px].
const SPOT = [[20, 34], [52, 78], [80, 138], [50, 196], [24, 258]];
const PAGE_COUNT = LEVELS.length * 5;

export const journalScreens = {
  // ---- what comes next ------------------------------------------------------------
  goalHTML(goal) {
    if (goal.kind === 'level') {
      return `<button class="goal" data-goal="level"><small>${t('goalNext')}</small><b>${t('level')} ${goal.chapter + 1}-${goal.stage + 1}</b>
        <span>${goal.gifts.map((g) => `<i class="g-${g}">${icon(GIFT_ICON[g])}${t(`gift_${g}`)}</i>`).join('')}</span></button>`;
    }
    const [title, text, ic] = goal.kind === 'build' ? [t(`b_${goal.id}`), t('goalBuild'), 'home']
      : goal.kind === 'stars' ? [t('goalStars'), `${goal.left} ★`, 'star']
        : [t('endless'), t('goalAbyss'), 'infinity'];
    return `<button class="goal" data-goal="${goal.kind}"><small>${t('goalNext')}</small><b>${title}</b><span><i>${icon(ic)}${text}</i></span></button>`;
  },

  followGoal(goal) {
    if (goal.kind === 'level') this.app.startBattle({ chapter: goal.chapter, stage: goal.stage });
    else if (goal.kind === 'build') this.app.openHome();
    else if (goal.kind === 'abyss') this.app.startBattle({ endless: true });
    else this.app.openMap();
  },

  // ---- map --------------------------------------------------------------------------
  map() {
    const face = this.app.portrait('happy');
    const islands = LEVELS.map((stages, c) => {
      const open = save.unlocked >= c * 5;
      const stars = islandStars(c);
      const boss = this.app.creaturePortrait(BOSS_OF[c]);
      const beaten = pageOpen(c * 5 + 4);
      const nodes = stages.map((_, s) => {
        const id = c * 5 + s, locked = id > save.unlocked, got = save.stars[id] || 0;
        const inside = s === 4 ? `<img src="${boss}" alt="" class="${open ? '' : 'dark'}">` : locked ? icon('lock') : String(s + 1);
        return `<button class="node${s === 4 ? ' boss' : ''}${locked ? ' locked' : ''}${id === save.unlocked && !got ? ' current' : ''}" style="left:${SPOT[s][0]}%;top:${SPOT[s][1]}px" data-id="${id}" ${locked ? 'disabled' : ''}>
          ${id === save.unlocked && !got ? `<img class="here" src="${face}" alt="">` : ''}<i class="disp">${inside}</i>${open && goalOf(id) ? `<u class="task-${goalOf(id)}" aria-label="${t(goalOf(id) === 'rescue' ? 'goalRescue' : 'goalChief')}"></u>` : ''}
          <span>${[1, 2, 3].map((k) => icon('star', k <= got ? 'on' : '')).join('')}</span></button>`;
      }).join('');
      const claimed = save.starChest[c] || 0;
      const chests = STAR_TIERS.map(([need, coins], i) => {
        const state = i < claimed ? 'done' : i === claimed && stars >= need ? 'ready' : '';
        return `<button class="starchest ${state}" data-chest="${c}" ${state === 'ready' ? '' : 'disabled'}>${icon('gift')}<b>${state === 'done' ? '✓' : `${need}★`}</b><small>${coins}</small></button>`;
      }).join('');
      const teaser = beaten ? t('isleDone') : open ? TEASERS[c][lang()] : '???';
      return `<section class="isle b${c}${open ? '' : ' veiled'}">
        <header><h3>${open ? t(`b${c + 1}`) : '???'}</h3><p>${teaser}</p><em>${icon('star', 'on')}${stars}/15</em></header>
        <div class="trail">${scenery(c, open)}<svg class="route" viewBox="0 0 100 300" preserveAspectRatio="none"><path d="M20 34 C36 40 40 66 52 78 S84 108 80 138 S62 184 50 196 S30 232 24 258"/></svg>${nodes}</div>
        <footer>${chests}</footer></section>`;
    }).join('');
    const node = el(`<div class="screen map shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${t('map')}</h3>${this.coinsPill()}</div>
      <div class="scroll">${islands}</div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.app.openTitle());
    this.on(node, '.node:not(.locked)', (b) => {
      const id = +b.dataset.id;
      this.app.startBattle({ chapter: Math.floor(id / 5), stage: id % 5 });
    });
    this.on(node, '.starchest.ready', (b) => {
      const coins = claimStarChest(+b.dataset.chest);
      if (!coins) return;
      sfx.chest();
      this.toast(`+${coins}`);
      const top = node.querySelector('.scroll').scrollTop;
      this.map();
      this.screen.querySelector('.scroll').scrollTop = top;
    });
    const cur = node.querySelectorAll('.isle')[Math.floor(save.unlocked / 5)];
    const scroll = node.querySelector('.scroll');
    if (cur) scroll.scrollTop = Math.max(0, cur.offsetTop - scroll.offsetTop + SPOT[save.unlocked % 5][1] - 190);
  },

  // ---- diary ------------------------------------------------------------------------
  journal(tab = 'memory') {
    save.journalSeen = pageCount();
    const memory = () => LEVELS.map((stages, c) => `<h4>${save.unlocked >= c * 5 ? t(`b${c + 1}`) : '???'}</h4>${stages.map((_, s) => {
      const i = c * 5 + s;
      return pageOpen(i)
        ? `<button class="leaf" data-page="${i}"><i>${i + 1}</i><b>${page(i).title}</b>${icon('play')}</button>`
        : `<div class="leaf locked"><i>${i + 1}</i><b>${t('pageLocked')} ${c + 1}-${s + 1}</b>${icon('lock')}</div>`;
    }).join('')}`).join('');
    const beasts = () => `<div class="beasts">${BEASTS.map((type) => {
      const met = type in save.bestiary, next = beastNext(type), kills = save.bestiary[type] || 0;
      return `<div class="beast${met ? '' : ' unmet'}">
        <img data-look="${type}" alt="">
        <b>${met ? t(`n_${type}`) : '???'}</b><small>${met ? t(`h_${type}`) : t('unmet')}</small>
        ${!met ? '' : beastReady(type) ? `<button class="btn gold" data-claim="${type}">+${next[1]} ${icon('coin')}</button>`
          : `<span class="count"><i style="width:${next ? Math.min(100, (kills / next[0]) * 100) : 100}%"></i><u>${next ? `${kills}/${next[0]}` : '★'}</u></span>`}</div>`;
    }).join('')}</div>`;
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${t('journal')}</h3>${this.coinsPill()}</div>
      <div class="panel" style="margin:auto">
        <div class="tabs"><button class="btn ${tab === 'memory' ? 'gold' : 'ghost'}" data-tab="memory">${t('memories')} ${pageCount()}/${PAGE_COUNT}</button><button class="btn ${tab === 'beasts' ? 'gold' : 'ghost'}" data-tab="beasts">${t('beasts')}${beastsReady() ? '<span class="dot"></span>' : ''}</button></div>
        <div class="scroll">${tab === 'memory' ? memory() : beasts()}</div></div></div>`);
    this.show(node);
    // Portraits are rendered one per frame so opening the page never stutters.
    const pending = [...node.querySelectorAll('[data-look]')];
    const paint = () => {
      const img = pending.shift();
      if (!img || !node.isConnected) return;
      img.src = this.app.creaturePortrait(img.dataset.look);
      setTimeout(paint, 16);
    };
    paint();
    this.on(node, '[data-a="back"]', () => this.app.openTitle());
    this.on(node, '[data-tab]', (b) => this.journal(b.dataset.tab));
    this.on(node, '[data-page]', (b) => this.memory(+b.dataset.page, () => this.journal('memory')));
    this.on(node, '[data-claim]', (b) => {
      if (!claimBeast(b.dataset.claim)) return;
      sfx.coin();
      analytics.track('beast_claim', { id: b.dataset.claim });
      this.journal('beasts');
    });
  },

  // One remembered page, written out slowly over a floating shard of light.
  memory(i, done) {
    const p = page(i);
    const node = el(`<div class="screen memory">
      <div class="motes">${Array.from({ length: 22 }, (_, k) => `<s style="left:${(k * 47) % 100}%;animation-delay:${-(k * 0.63) % 6}s;animation-duration:${5 + (k % 5)}s"></s>`).join('')}</div>
      <div class="shard"><i></i></div>
      <div class="scrap"><small>${t('newPage')} · ${i + 1}/${PAGE_COUNT}</small><h2 class="disp">${p.title}</h2><p></p></div>
      <button class="btn big" data-a="ok">${t('onward')}</button></div>`);
    this.show(node);
    sfx.reveal();
    const out = node.querySelector('p'), button = node.querySelector('[data-a="ok"]');
    button.classList.add('wait');
    let shown = 0;
    const sec = speak(`page_${i}`, { level: 'talk', delay: 0.5 });
    const type = setInterval(() => {
      shown += 1;
      out.textContent = p.text.slice(0, shown);
      if (!sec && shown % 4 === 0) sfx.talk(480);
      if (shown >= p.text.length || !node.isConnected) { clearInterval(type); button.classList.remove('wait'); }
    }, sec ? Math.max(20, Math.min(70, (sec * 900) / p.text.length)) : 30);
    // A tap on the page shows the rest at once.
    node.addEventListener('click', () => { shown = p.text.length - 1; });
    this.on(node, '[data-a="ok"]', () => { clearInterval(type); stopVoice(); done(); });
  },

  // A newcomer introduces itself without stopping the fight.
  enemyCard(type, image) {
    const node = el(`<button class="meet"><img src="${image}" alt=""><div><small>${t('newBeast')}</small><b>${t(`n_${type}`)}</b><p>${t(`h_${type}`)}</p></div></button>`);
    const close = () => { clearTimeout(timer); node.remove(); };
    const timer = setTimeout(close, 3200);
    node.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    this.root.appendChild(node);
  },

  // A starry iris that hides the cut between two places.
  wipe() {
    this.root.parentElement.querySelector('.wipe')?.remove();
    const node = el(`<div class="wipe">${Array.from({ length: 14 }, (_, k) => `<s style="--a:${k * 25.7}deg;--d:${26 + (k % 3) * 9}vmax"></s>`).join('')}</div>`);
    this.root.parentElement.appendChild(node);
    setTimeout(() => node.remove(), 750);
  },
};
