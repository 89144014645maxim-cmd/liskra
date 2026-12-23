import { skyOpen } from '../game/growth.js';
// Menus for the island, tails, spirit friends, daily quests, reveals and chests.
import { t } from '../core/i18n.js';
import { save, persist } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon } from './icons.js';
import {
  BUILDS, nextBuild, freeStars, totalStars, build, TAILS, SPIRITS, SPIRIT_MAX, spiritCost, upgradeSpirit,
  quests, claimQuest, claimBonus, QUEST_REWARD, QUEST_BONUS, BOSS_SPIRIT,
  RANK_MAX, rankInfo, rankReward, rankTitle, claimRank,
} from '../game/meta.js';
import { ELEMENTS } from '../gfx/vfx.js';
import { analytics } from '../core/analytics.js';

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const fill = (key, values) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), t(key));
const spiritColor = (id) => ({ drop: '#3fc8ff', light: '#7fd8ff' }[id] || ELEMENTS[SPIRITS[id].element].ui);
const howSpirit = (id) => {
  const build = BUILDS.find((b) => b.spirit === id);
  return build ? fill('howBuild', { x: t(`b_${build.id}`) }) : fill('howBoss', { x: t(`b${BOSS_SPIRIT.indexOf(id) + 1}`) });
};

const sheet = (ui, title, body, extra = '') => ui.show(el(`<div class="screen shade">
  <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${title}</h3>${extra || ui.coinsPill()}</div>
  <div class="panel" style="margin:auto"><div class="scroll">${body}</div></div></div>`));

// Developer screen (Russian only), opened by tapping the settings title five times.
const STEPS = [
  ['loaded', 'Игра загрузилась'], ['play', 'Нажал «Играть»'], ['battle', 'Начал бой'], ['shot', 'Сделал первый бросок'],
  ['win_01', 'Прошёл уровень 1'], ['win_02', 'Прошёл уровень 2'], ['win_03', 'Прошёл уровень 3'], ['win_05', 'Победил первого босса'],
  ['win_10', 'Победил второго босса'], ['win_15', 'Победил третьего босса'], ['win_20', 'Победил четвёртого босса'], ['win_25', 'Прошёл всю историю'],
  ['island', 'Открыл остров'], ['build', 'Что-то построил'], ['shop', 'Открыл мастерскую'], ['upgrade', 'Купил улучшение'], ['endless', 'Зашёл в Бездну'],
  ['day1', 'Вернулся на следующий день'], ['day7', 'Вернулся через неделю'],
];
const QUEST_ICON = { react: 'flask', win: 'star', combo: 'bounce', ult: 'paw', orbs: 'drop', props: 'burst', kills: 'claw' };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export const metaScreens = {
  stats() {
    const d = analytics.report();
    const ev = (name) => d.events[name] || 0;
    const levels = Object.entries(d.levels).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    const body = `<div class="stats">
      <p>Запусков: <b>${d.sessions}</b> · дней: <b>${d.days.length}</b> · в игре: <b>${clock(d.seconds)}</b><br>Реклама за награду: <b>${ev('ad_reward')}</b> · пропусков за усы: <b>${ev('ad_skip')}</b> · воскрешений: <b>${ev('revive')}</b></p>
      <table>${STEPS.map(([id, name]) => `<tr class="${id in d.steps ? '' : 'no'}"><td>${name}</td><td>${id in d.steps ? clock(d.steps[id]) : '—'}</td></tr>`).join('')}</table>
      <table><tr><th>Ур.</th><th>старт</th><th>побед</th><th>пораж.</th><th>выход</th><th>закрыл</th></tr>
        ${levels.map(([id, l]) => `<tr><td>${id}</td><td>${l.starts}</td><td>${l.wins}</td><td>${l.loses}</td><td>${l.quits}</td><td>${l.closed}</td></tr>`).join('')}</table>
      <button class="btn blue" data-a="copy">Скопировать отчёт</button>
      <textarea readonly hidden></textarea>
      <button class="btn ghost" data-a="reset">Сбросить статистику</button></div>`;
    const node = sheet(this, 'Статистика', body);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="copy"]', async (b) => {
      const text = JSON.stringify(analytics.report());
      try {
        await navigator.clipboard.writeText(text);
        b.textContent = 'Скопировано';
      } catch {
        // Some frames forbid the clipboard: show the text for copying by hand.
        const area = node.querySelector('textarea');
        area.value = text;
        area.hidden = false;
        area.select();
      }
    });
    let armed = false;
    this.on(node, '[data-a="reset"]', (b) => {
      if (!armed) { armed = true; b.textContent = 'Нажми ещё раз, чтобы стереть'; return; }
      analytics.reset();
      this.stats();
    });
  },

  home() {
    const next = nextBuild();
    const have = freeStars();
    const node = el(`<div class="screen home">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button>
        <div class="pill">${icon('star', 'on')}<span>${have}</span></div>${this.coinsPill()}</div>
      <div style="flex:1"></div>
      <div class="dock">
        <div class="meter"><i style="width:${(save.home / BUILDS.length) * 100}%"></i><b>${t('island')} ${save.home} / ${BUILDS.length}</b></div>
        ${next ? `<div class="item plan"><i style="--c:#f08c14">${icon('home')}</i><div><b>${t(`b_${next.id}`)}</b>
            <small>${fill('buildReward', { x: next.coins })}${next.spirit && !save.spirits[next.spirit] ? ` + ${t(`spn_${next.spirit}`)}` : ''}</small></div>
            <button class="btn gold ${have >= next.cost ? 'pulse' : ''}" data-a="build" ${have >= next.cost ? '' : 'disabled'}>${next.cost} ${icon('star')}</button></div>
          ${have >= next.cost ? '' : `<p class="muted">${fill('needStars', { x: next.cost - have })}</p>`}`
    : `<p class="muted">${t('islandDone')}</p>`}
        <div class="row"><button class="btn purple" data-a="tails">${icon('paw')}${t('tails')}</button><button class="btn blue" data-a="spirits">${icon('heart')}${t('spirits')}</button></div>
      </div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.app.openTitle());
    this.on(node, '[data-a="tails"]', () => this.tails());
    this.on(node, '[data-a="spirits"]', () => this.spirits());
    this.on(node, '[data-a="build"]', () => this.construct(), false);
  },

  construct() {
    const plan = nextBuild();
    if (!plan || !build()) return;
    analytics.track('build', { id: plan.id });
    analytics.step('build');
    const app = this.app;
    this.show(null);
    sfx.perk();
    const before = save.home - 1;
    app.home.show(before);
    const spots = app.spots;
    const [x, z] = spots[plan.id];
    app.buildFocus = [x, z, plan.id === 'beacon' ? 5 : plan.id === 'tower' ? 3 : 1];
    const time = app.home.construct(plan.id, (i, node) => {
      sfx.build(i);
      const p = { x: app.home.parts[plan.id].position.x + node.position.x, y: 0, z: app.home.parts[plan.id].position.z + node.position.z };
      app.vfx.dust(p, 3, 0xfff0d8, 0.6);
      if (i % 3 === 0) app.vfx.glints({ x: p.x, y: node.position.y + 0.3, z: p.z }, 0xfff0a0, 4, 0.4);
    });
    this.app.after(0.2 + time, () => {
      const at = { x, y: 0, z };
      sfx.reveal();
      app.vfx.pillar(at, ELEMENTS.light, 1.5, plan.id === 'beacon' ? 14 : 7, 1.6, 0.4);
      app.vfx.ring(at, ELEMENTS.light, 4, 0.8);
      app.vfx.confetti({ x, y: 1, z }, 60, 1.4);
      app.flash(0xfff0c0, plan.id === 'beacon' ? 0.8 : 0.35);
      this.once(`<div class="react disp stroke" style="color:#ffe14a">${t(`b_${plan.id}`)}!</div>`, 1500);
      this.once(`<div class="praise disp stroke">+${plan.coins}</div>`, 1500);
    });
    this.app.after(2.2 + time, () => {
      app.buildFocus = null;
      app.showReveals(() => this.home());
    });
  },

  tails() {
    const rows = TAILS.map((tail, i) => {
      const on = tail.need();
      const how = tail.how.stars ? fill('howStars', { x: `${Math.min(totalStars(), tail.how.stars)}/${tail.how.stars}` })
        : tail.how.wave ? fill('howWave', { x: tail.how.wave }) : tail.how.boss === null ? '' : fill('howBoss', { x: t(`b${tail.how.boss + 1}`) });
      return `<div class="item ${on ? '' : 'locked'}"><i style="--c:${ELEMENTS[tail.el].ui}">${icon(on ? 'paw' : 'lock')}</i><div><b>${t(`tp_${i + 1}`)}</b>${on ? '' : `<small>${how}</small>`}</div></div>`;
    }).join('');
    const node = sheet(this, t('tails'), rows);
    this.on(node, '[data-a="back"]', () => this.home());
  },

  spirits() {
    const rows = Object.keys(SPIRITS).map((id) => {
      const lvl = save.spirits[id];
      const chosen = save.spirit === id;
      const cost = lvl ? spiritCost(lvl) : 0;
      return `<div class="item ${lvl ? '' : 'locked'} ${chosen ? 'chosen' : ''}"><i class="face" style="--c:${spiritColor(id)}"><img src="${this.app.spiritPortrait(id)}" alt=""></i>
        <div><b>${t(`spn_${id}`)}</b><small>${lvl ? t(`spd_${id}`) : howSpirit(id)}</small>
        ${lvl ? `<span class="pips">${Array.from({ length: SPIRIT_MAX }, (_, i) => `<s class="${i < lvl ? 'on' : ''}"></s>`).join('')}</span>` : ''}</div>
        ${lvl ? `<span class="stack">${chosen ? `<em>${t('withYou')}</em>` : `<button class="btn blue" data-pick="${id}">${t('pickIt')}</button>`}
          ${lvl < SPIRIT_MAX ? `<button class="btn gold" data-up="${id}" ${save.coins < cost ? 'disabled' : ''}>${cost} ${icon('coin')}</button>` : ''}</span>` : ''}</div>`;
    }).join('');
    const node = sheet(this, t('spirits'), rows);
    const again = () => {
      const top = node.querySelector('.scroll').scrollTop;
      this.spirits();
      this.screen.querySelector('.scroll').scrollTop = top;
    };
    this.on(node, '[data-a="back"]', () => this.home());
    this.on(node, '[data-pick]', (b) => { save.spirit = b.dataset.pick; persist(); this.app.syncPet(); this.app.pet.cheer(); sfx.voice('yip'); again(); });
    this.on(node, '[data-up]', (b) => { if (upgradeSpirit(b.dataset.up)) { analytics.track('spirit_up', { id: b.dataset.up }); sfx.perk(); this.app.pet?.cheer(); again(); } });
  },

  // ---- the Keeper's path ----------------------------------------------------------
  path() {
    const { rank, into, need } = rankInfo();
    const rows = Array.from({ length: RANK_MAX - 1 }, (_, k) => {
      const n = k + 2, r = rankReward(n);
      const state = n <= save.rankClaimed ? 'done' : n <= rank ? 'ready' : 'locked';
      const prize = (r.hat ? `${icon('gift')}<b>${t('hat_' + r.hat)}</b>` : `${icon('coin')}<b>+${r.coins}</b>${r.hp ? `<em>${icon('heart')}+${r.hp}</em>` : ''}`)
        + (r.whiskers ? `<em>${icon('whisker')}+${r.whiskers}</em>` : '');
      const title = n % 5 === 0 ? `<small>${t('rt' + rankTitle(n))}</small>` : '';
      return `<div class="step ${state}${n === rank + 1 ? ' next' : ''}"><i>${n}</i><span>${title}<u>${prize}</u></span>${
        state === 'done' ? '<em>✓</em>' : n === save.rankClaimed + 1 && state === 'ready' ? `<button class="btn gold" data-a="claim">${t('claim')}</button>` : ''}</div>`;
    }).join('');
    const node = el(`<div class="screen shade">
      <div class="topbar"><button class="btn ghost square" data-a="back" aria-label="${t('back')}">${icon('back')}</button><h3>${t('path')}</h3>${this.coinsPill()}</div>
      <div class="panel path" style="margin:auto">
        <div class="rankhead"><i class="disp">${rank}</i><div><b class="disp">${t('rt' + rankTitle(rank))}</b><div class="meter"><i style="width:${(into / need) * 100}%"></i><b>${rank === RANK_MAX ? '★' : `${into} / ${need}`}</b></div></div></div>
        <p class="muted">${t('pathHint')}</p>
        <div class="scroll">${rows}</div></div></div>`);
    this.show(node);
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-a="claim"]', () => {
      const r = claimRank();
      if (!r) return;
      sfx.coin(0); sfx.coin(2); sfx.coin(4);
      this.app.celebrate();
      if (r.whiskers) this.whiskerToast(r.whiskers);
      analytics.track('rank_claim', { id: String(r.rank) });
      const top = node.querySelector('.scroll').scrollTop;
      this.path();
      this.screen.querySelector('.scroll').scrollTop = top;
    });
    const scroll = node.querySelector('.scroll');
    const focus = node.querySelector('.step.ready') || node.querySelector('.step.next');
    if (focus) scroll.scrollTop = Math.max(0, focus.offsetTop - scroll.offsetTop - 70);
  },

  // The last page of the first story, read over the fireworks.
  ending(done) {
    const friends = Object.keys(save.spirits).length;
    const node = el(`<div class="screen ending">
      <div class="logo"><p>${t('endKicker')}</p><h2 class="disp">${t('endTitle')}</h2></div>
      <div class="endcard">
        <p>${t('endText')}</p>
        <div class="endstats"><span>${icon('star', 'on')}<b>${totalStars()}</b>${t('endStars')}</span><span>${icon('heart')}<b>${friends}</b>${t('endFriends')}</span><span>${icon('book')}<b>${Object.keys(save.stars).length}</b>${t('endPages')}</span></div>
        <p class="muted">${t('endNext')}</p>
        <button class="btn big" data-a="ok">${t('onward')}</button></div></div>`);
    this.show(node);
    sfx.win();
    this.on(node, '[data-a="ok"]', done);
  },

  quests() {
    const q = quests();
    const allClaimed = q.list.every((x) => x.claimed);
    const rows = q.list.map((x, i) => `<div class="item"><i style="--c:#35b32e">${icon(x.claimed ? 'star' : QUEST_ICON[x.id])}</i><div><b>${fill(`q_${x.id}`, { x: x.goal })}</b>
      <span class="meter thin"><i style="width:${(x.progress / x.goal) * 100}%"></i><b>${x.progress}/${x.goal}</b></span></div>
      <button class="btn gold" data-q="${i}" ${x.claimed || x.progress < x.goal ? 'disabled' : ''}>${x.claimed ? '✓' : `${QUEST_REWARD} ${icon('coin')}`}</button></div>`).join('')
      + `<div class="item"><i style="--c:#e0307c">${icon('gift')}</i><div><b>${t('questBonus')}</b></div>
        <button class="btn gold" data-a="bonus" ${!allClaimed || q.bonus ? 'disabled' : ''}>${q.bonus ? '✓' : `${QUEST_BONUS} ${icon('coin')}`}</button></div>`
      + (skyOpen() ? `<p class="muted dustline">${fill('questDust', { q: 40, b: 150 })}</p>` : '');
    const node = sheet(this, t('quests'), rows);
    const reward = () => { sfx.coin(0); sfx.coin(2); sfx.coin(4); this.app.celebrate(); this.quests(); };
    this.on(node, '[data-a="back"]', () => this.title());
    this.on(node, '[data-q]', (b) => { if (claimQuest(+b.dataset.q)) { analytics.track('quest_claim'); reward(); } });
    this.on(node, '[data-a="bonus"]', () => { if (claimBonus()) reward(); });
  },

  reveal(kicker, title, desc, done) {
    const node = el(`<div class="screen reveal"><h2 class="disp stroke">${kicker}</h2><div style="flex:1"></div>
      <div class="card-in"><b class="disp">${title}</b><p>${desc}</p><button class="btn big" data-a="ok" disabled>${t('hooray')}</button></div></div>`);
    this.show(node);
    const ok = node.querySelector('[data-a="ok"]');
    setTimeout(() => { ok.disabled = false; }, 700);
    this.on(node, '[data-a="ok"]', done);
  },

  // `onOpen` returns the coins inside; `done` leaves the chest.
  chest(onOpen, done) {
    const node = el(`<div class="screen reveal"><h2 class="disp stroke">${t('chest')}</h2><div style="flex:1"></div>
      <div class="card-in"><div class="reward" hidden>${icon('coin')}<span></span></div><button class="btn big gold pulse" data-a="open">${t('open')}</button></div></div>`);
    this.show(node);
    let opened = false;
    const button = node.querySelector('[data-a="open"]');
    this.on(node, '[data-a="open"]', () => {
      if (opened) return done();
      opened = true;
      const coins = onOpen();
      const reward = node.querySelector('.reward');
      reward.hidden = false;
      reward.querySelector('span').textContent = `+${coins}`;
      button.insertAdjacentElement('beforebegin', el(this.adRow('x2', '×2')));
      this.reward(node, 'x2', 'chest_double', () => {
        save.coins += coins;
        persist();
        reward.querySelector('span').textContent = `+${coins * 2}`;
        node.querySelector('.adrow').remove();
        sfx.coin(2); sfx.coin(5);
        this.app.celebrate();
      });
      sfx.coin(0); sfx.coin(2); sfx.coin(4); sfx.coin(6);
      button.disabled = true;
      button.classList.remove('gold', 'pulse');
      button.textContent = t('next');
      setTimeout(() => { button.disabled = false; }, 900);
    });
  },
};
