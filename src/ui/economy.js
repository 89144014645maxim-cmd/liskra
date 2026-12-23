// Screens around cat whiskers: skipping ads, the whisker shop, the lighthouse and events.
import { t } from '../core/i18n.js';
import { save, persist } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon } from './icons.js';
import { analytics } from '../core/analytics.js';
import {
  SKIP_COST, PACKS, spend, lampStored, lampRate, lampCollect, LAMP_HOURS,
  event, eventTrack, eventReady, eventClaim,
} from '../game/economy.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const fill = (key, x) => t(key).replace('{x}', x);
const jingle = () => { sfx.coin(0); sfx.coin(2); sfx.coin(4); };

export const economyScreens = {
  wsPill() { return `<button class="pill ws" data-a="whiskers" aria-label="${t('wsTitle')}">${icon('whisker')}<span>${save.whiskers}</span></button>`; },

  whiskerToast(n) {
    const node = el(`<div class="wstoast">${icon('whisker')}<b class="disp">${t('wsName')} +${n}</b></div>`);
    this.root.appendChild(node);
    sfx.perk();
    setTimeout(() => node.remove(), 2800);
  },

  // A rewarded-ad button with its whisker twin beside it.
  adRow(act, label, cls = 'blue') {
    return `<div class="adrow"><button class="btn ${cls}" data-a="${act}">${icon('ad')}${label}</button>${this.skipButton(act)}</div>`;
  },
  skipButton(act) {
    return `<button class="btn pink skipw${save.whiskers < SKIP_COST ? ' empty' : ''}" data-w="${act}" aria-label="${t('skipAd')}">${icon('whisker')}<b>${SKIP_COST}</b></button>`;
  },
  // Wires both buttons of one reward: watch the ad, or pay a whisker and skip it.
  reward(node, act, place, give) {
    const both = () => node.querySelectorAll(`[data-a="${act}"],[data-w="${act}"]`);
    const run = async (pay) => {
      if (pay && save.whiskers < SKIP_COST) return this.toast(t('wsNone'));
      both().forEach((b) => { b.disabled = true; });
      const got = pay ? spend(place) : await this.app.platform.rewarded(place);
      if (got && pay) this.app.platform.quiet();
      if (got) give();
      else both().forEach((b) => { b.disabled = false; });
    };
    this.on(node, `[data-a="${act}"]`, () => run(false));
    this.on(node, `[data-w="${act}"]`, () => run(true));
  },

  whiskers(back) {
    analytics.step('whiskers');
    const platform = this.app.platform;
    event();
    const inEvent = eventTrack().reduce((a, [, p]) => a + (p.whiskers || 0), 0);
    const earn = [['bolt', '#ff6a3a', 'wsBoss', '+1'], ['paw', '#8a6aff', 'wsLearn', '+1'], ['gift', '#e0307c', 'wsDaily', '+1'], ['star', '#f0a020', 'wsRank', '+1'], ['burst', '#2aa87a', 'wsEvent', `+${inEvent}`]];
    // The plain web build has no store, so there the packs are only a preview.
    const packs = PACKS.map(([id, n]) => {
      const p = platform.product(id);
      if (!p && platform.name !== 'demo') return '';
      return `<div class="item"><i style="--c:#d8408a">${icon('whisker')}</i><div><b>${t(`pack_${id}`)}</b><small>${t('wsName')} +${n}</small></div>
        <button class="btn gold" data-buy="${id}" ${p ? '' : 'disabled'}>${p ? p.price : t('wsStore')}</button></div>`;
    }).join('');
    const offer = platform.offer();
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${t('wsTitle')}</h3>${this.wsPill()}</div>
      <div class="panel" style="margin:auto"><p class="muted">${t('wsAbout')}</p><div class="scroll">
        ${offer ? `<div class="item chosen"><i style="--c:#e0307c">${icon('gift')}</i><div><b>${t('offer')}</b><small>${t('offerDesc')}</small></div><button class="btn gold" data-buy="keeper_pack">${offer.price}</button></div>` : ''}
        ${packs}
        <h4 class="disp">${t('wsHow')}</h4>
        ${earn.map(([ic, c, key, n]) => `<div class="item slim"><i style="--c:${c}">${icon(ic)}</i><div><b>${t(key)}</b></div><em>${icon('whisker')}${n}</em></div>`).join('')}
      </div></div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', back);
    this.on(node, '[data-buy]', async (b) => { if (await platform.buy(b.dataset.buy)) { jingle(); this.app.celebrate(); this.whiskers(back); } });
  },

  lamp() {
    const stored = lampStored();
    const node = el(`<div class="screen shade"><div class="panel" style="max-height:none">
      <div class="ribbon disp">${t('lamp')}</div>
      <div class="lampglow">${icon('coin')}<b class="disp">+${stored}</b></div>
      <p class="muted">${fill('lampRate', lampRate()).replace('{h}', LAMP_HOURS)}</p>
      ${this.adRow('x2', `×2`, 'blue')}
      <button class="btn gold big" data-a="take">${t('claim')}</button></div></div>`);
    this.show(node);
    const done = (mult) => {
      const coins = lampCollect();
      if (mult > 1) { save.coins += coins * (mult - 1); persist(); }
      jingle();
      this.app.celebrate();
      this.title();
    };
    this.on(node, '[data-a="take"]', () => done(1));
    this.reward(node, 'x2', 'lamp_double', () => done(2));
  },

  eventScreen() {
    analytics.step('event');
    const ev = event();
    const track = eventTrack();
    const next = track.find(([need]) => need > ev.points);
    const rows = track.map(([need, prize], i) => {
      const state = i < ev.claimed ? 'done' : ev.points >= need ? 'ready' : 'locked';
      const gives = [
        prize.hat ? `<b>${icon('gift')}${t(`hat_${prize.hat}`)}</b>` : '',
        prize.coins ? `<b>${icon('coin')}+${prize.coins}</b>` : '',
        prize.whiskers ? `<b>${icon('whisker')}+${prize.whiskers}</b>` : '',
      ].join('');
      return `<div class="step ${state}${i === ev.claimed ? ' next' : ''}"><i>${need}</i><span><u>${gives}</u></span>${
        state === 'done' ? '<em>✓</em>' : state === 'ready' && i === ev.claimed ? `<button class="btn gold" data-a="claim">${t('claim')}</button>` : ''}</div>`;
    }).join('');
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3 class="wrap">${t(ev.winter ? 'evWinter' : 'evWeek')}</h3>${this.coinsPill()}</div>
      <div class="panel path evpanel${ev.winter ? ' winter' : ''}" style="margin:auto">
        <div class="garland">${Array.from({ length: 9 }, (_, i) => `<s style="--c:${['#ff3b5c', '#ffd23a', '#3fd8ff', '#7dff8a', '#c88cff'][i % 5]};animation-delay:${i * 0.17}s"></s>`).join('')}</div>
        <div class="meter"><i style="width:${next ? Math.min(100, (ev.points / next[0]) * 100) : 100}%"></i><b>${icon('burst')}${next ? `${ev.points} / ${next[0]}` : ev.points}</b></div>
        <p class="muted">${t('evHint')} ${fill('evLeft', ev.daysLeft)}</p>
        <div class="scroll">${rows}</div></div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="claim"]', () => {
      const prize = eventClaim();
      if (!prize) return;
      jingle();
      this.app.celebrate();
      if (prize.whiskers) this.whiskerToast(prize.whiskers);
      const top = node.querySelector('.scroll').scrollTop;
      this.eventScreen();
      this.screen.querySelector('.scroll').scrollTop = top;
    });
  },

  // Small cards over the title menu for whatever is waiting right now.
  chipsHTML() {
    const chips = [];
    if (save.unlocked >= 2) {
      const ev = event();
      chips.push(`<button class="chip${ev.winter ? ' winter' : ''}" data-a="event">${icon('burst')}<span><b>${t(ev.winter ? 'evWinter' : 'evWeek')}</b><small>${fill('evLeft', ev.daysLeft)}</small></span>${eventReady() ? '<span class="dot"></span>' : ''}</button>`);
    }
    if (lampRate() && lampStored() >= lampRate()) chips.push(`<button class="chip lamp" data-a="lamp">${icon('coin')}<span><b>+${lampStored()}</b><small>${t('lamp')}</small></span><span class="dot"></span></button>`);
    return chips.length ? `<div class="chips">${chips.join('')}</div>` : '';
  },
};
