// The giant of the week and the season trail.
import { t } from '../core/i18n.js';
import { speak } from '../core/voice.js';
import { save } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon } from './icons.js';
import { analytics } from '../core/analytics.js';
import { charm } from '../game/growth.js';
import { charmSVG } from './charmArt.js';
import {
  titan, titanReady, titanClaimAll, titanMore, TITAN_REWARDS, TITAN_TURNS,
  season, seasonReady, seasonClaim, seasonBoost, freePrize, passPrize,
  TIERS, TIER_STEP, PASS_ID, SEASON_SKIN, BOOST,
} from '../game/season.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const fill = (key, x) => t(key).replace('{x}', x);
const count = (v) => (Array.isArray(v) ? v.length : v);
// What a prize holds, as little chips.
const chips = (p) => [
  p.skin ? `<b class="rare">${icon('paw')}${t(`s_${p.skin}`)}</b>` : '',
  p.whiskers ? `<b class="rare">${icon('whisker')}${p.whiskers}</b>` : '',
  p.cards ? `<b>${icon('gift')}${t('cardsShort').replace('{x}', count(p.cards))}</b>` : '',
  p.coins ? `<b>${icon('coin')}${p.coins}</b>` : '',
  p.dust ? `<b>${icon('dust')}${p.dust}</b>` : '',
].join('');

export const seasonScreens = {
  // A burst of everything just collected.
  haul(got, then) {
    const cards = (got.cards || []).map((c, i) => `<i class="loot-card" style="animation-delay:${0.2 + i * 0.12}s">${charmSVG(c.id, charm(c.id).rarity)}<b>${c.fresh ? t('fresh') : '+1'}</b></i>`).join('');
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:calc(100% - 60px)">
      <div class="ribbon disp">${t('haul')}</div>
      <div class="haul">${chips({ ...got, cards: 0 })}</div>
      ${cards ? `<div class="scroll"><div class="lootrow wrap">${cards}</div></div>` : ''}
      <button class="btn gold big" data-a="ok">${t('great')}</button></div></div>`);
    this.show(node);
    sfx.win();
    this.app.celebrate();
    this.on(node, '[data-a="ok"]', then);
  },

  titanScreen() {
    analytics.step('titan');
    const info = titan();
    const down = info.share >= 1;
    const rows = TITAN_REWARDS.map(([need, prize], i) => {
      const state = i < info.claimed ? 'done' : info.share >= need - 1e-6 ? 'ready' : 'locked';
      return `<div class="step ${state}${i === info.claimed ? ' next' : ''}"><i>${Math.round(need * 100)}%</i><span><u>${chips(prize)}</u></span>${state === 'done' ? '<em>✓</em>' : ''}</div>`;
    }).join('');
    const fight = down ? `<p class="disp">${fill('titanDown', info.daysLeft)}</p>`
      : info.left ? `<button class="btn big pulse" data-a="fight">${icon('bolt')}${t('titanFight')} <small>×${info.left}</small></button>`
        : info.canBuy ? `<p class="muted">${t('titanNone')}</p>${this.adRow('more', t('titanMore'), 'gold')}`
          : `<p class="muted">${t('titanTomorrow')}</p>`;
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3 class="wrap">${t('titan')}</h3>${this.coinsPill()}</div>
      <div class="panel path titan" style="margin:auto">
        <div class="giant"><img src="${this.app.creaturePortrait(info.boss)}" alt=""><i>👑</i></div>
        <b class="disp">${fill('titanName', t(`n_${info.boss}`))}</b>
        <div class="meter hp"><i style="width:${(1 - info.share) * 100}%"></i><b>${icon('heart')}${Math.ceil((1 - info.share) * 100)}%</b></div>
        <p class="muted">${fill('titanHint', TITAN_TURNS)} ${fill('evLeft', info.daysLeft)}</p>
        <div class="scroll">${rows}</div>
        ${titanReady() ? `<button class="btn gold big" data-a="claim">${t('claim')}</button>` : ''}
        ${fight}</div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="fight"]', () => this.app.startTitan());
    this.on(node, '[data-a="claim"]', () => { const got = titanClaimAll(); if (got) this.haul(got, () => this.titanScreen()); });
    this.reward(node, 'more', 'titan_try', () => { titanMore(); this.titanScreen(); });
  },

  titanResult(dealt, coins) {
    const info = titan();
    const part = info.hp ? dealt / info.hp : 0;
    const down = info.share >= 1;
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:none">
      <div class="ribbon disp">${t(down ? 'titanWin' : 'titanOver')}</div>
      <div class="lampglow">${icon('bolt')}<b class="disp">−${(Math.round(part * 1000) / 10).toFixed(1)}%</b></div>
      <div class="meter hp"><i style="width:${(1 - info.share) * 100}%"></i><b>${icon('heart')}${Math.ceil((1 - info.share) * 100)}%</b></div>
      ${coins ? `<div class="reward">${icon('coin')}<span>+${coins}</span></div>` : ''}
      ${titanReady() ? `<button class="btn gold big pulse" data-a="claim">${t('claim')}</button>` : ''}
      <button class="btn${titanReady() ? ' ghost' : ' big'}" data-a="ok">${t('next')}</button></div></div>`);
    this.show(node);
    if (down) speak('a_titanWin', { delay: 0.4 });
    this.on(node, '[data-a="ok"]', () => this.app.openTitan());
    this.on(node, '[data-a="claim"]', () => { const got = titanClaimAll(); if (got) this.haul(got, () => this.app.openTitan()); });
  },

  seasonScreen(top) {
    analytics.step('season');
    const info = season();
    const platform = this.app.platform;
    const product = platform.product(PASS_ID);
    // Portals without a shop show only the free line.
    const paid = info.premium || !!product || platform.name === 'demo';
    const cell = (tier, prize, taken, open, locked) => `<span class="cell${taken ? ' done' : ''}${open && !taken && !locked ? ' ready' : ''}${locked ? ' locked' : ''}"><u>${chips(prize)}</u>${taken ? '<em>✓</em>' : locked ? `<em>${icon('lock')}</em>` : ''}</span>`;
    const rows = Array.from({ length: TIERS }, (_, k) => {
      const n = k + 1, open = n <= info.tier;
      return `<div class="tier${open ? ' open' : ''}${n === info.tier + 1 ? ' next' : ''}"><i>${n}</i>${cell(n, freePrize(n), n <= info.free, open, false)}${paid ? cell(n, passPrize(n), n <= info.pass, open, !info.premium) : ''}</div>`;
    }).join('');
    const max = info.tier >= TIERS;
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3 class="wrap">${t('season')}</h3>${this.wsPill()}</div>
      <div class="panel path season" style="margin:auto">
        <div class="meter"><i style="width:${max ? 100 : (info.into / TIER_STEP) * 100}%"></i><b>${icon('star')}${t('tier')} ${info.tier}/${TIERS}${max ? '' : ` · ${info.into}/${TIER_STEP}`}</b></div>
        <p class="muted">${t('seasonHint')} ${fill('evLeft', info.daysLeft)}</p>
        <div class="heads"><i></i><span>${t('lineFree')}</span>${paid ? `<span class="pass">${t('linePass')}</span>` : ''}</div>
        <div class="scroll">${rows}</div>
        ${seasonReady() ? `<button class="btn gold big pulse" data-a="claim">${t('claimAll')}</button>` : ''}
        ${paid && !info.premium ? `<button class="btn pink" data-a="pass" ${product ? '' : 'disabled'}>${icon('gift')}${t('passBuy')}${product ? ` · ${product.price}` : ''}</button>` : ''}
        ${!info.boost && !max ? this.adRow('boost', `+${BOOST} ${icon('star')}`) : ''}
      </div></div>`);
    this.show(node);
    const scroll = node.querySelector('.scroll');
    const target = node.querySelector('.tier.next');
    scroll.scrollTop = top ?? (target ? Math.max(0, target.offsetTop - scroll.offsetTop - 60) : scroll.scrollHeight);
    const again = () => this.seasonScreen(scroll.scrollTop);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="claim"]', () => {
      const got = seasonClaim();
      if (got) this.haul(got, () => { if (got.skin) this.toast(fill('newSkin', t(`s_${SEASON_SKIN}`))); this.seasonScreen(); });
    });
    this.on(node, '[data-a="pass"]', async () => { if (await platform.buy(PASS_ID)) { this.app.celebrate(); again(); } });
    this.reward(node, 'boost', 'season_boost', () => { if (seasonBoost()) sfx.perk(); again(); });
  },
};
