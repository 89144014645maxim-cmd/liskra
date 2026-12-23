// How long does the long progression last? Plays out days of two active hours against the real
// price and strength formulas. The player model is an assumption, not measured data:
// an attempt takes about 2.3 minutes, and the win chance follows how strong the fox is for the stage.
import {
  SKY_IDS, SKY_PER_LIGHT, SKY_MAX, LIGHTS_MAX, lightCost, formOf, FORM_BONUS, stageDust, stageCoins, stageXp, DOUBLE_WINS, cardsAt,
  CHARM_STEPS, RARITY, charmPrice, slotsAt, UPGRADE_LEVELS, upgradePrice, UPGRADE_STEP, rankNeed, RANKS, expected,
} from '../src/game/curves.js';

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const DAY = 7200;

function run({ hours = 2, skill = 0.85, quiet = false, days = 200 } = {}) {
  const p = { lit: {}, dust: 0, coins: 0, up: [0, 0, 0, 0], charms: [], xp: 0, stage: 1, fails: 0, worn: [] };
  const charms = [...Array(12).fill('common'), ...Array(8).fill('rare'), ...Array(4).fill('epic')].map((rarity, i) => ({ rarity, stat: ['dmg', 'hp', 'crit', 'dust'][i % 4], lv: 0, n: 0 }));
  const spent = (c) => CHARM_STEPS.slice(0, c.lv - 1).reduce((a, b) => a + b, 0);
  const total = () => SKY_IDS.reduce((a, id) => a + (p.lit[id] || 0), 0);
  const rank = () => { let r = 1, x = p.xp; while (r < RANKS && x >= rankNeed(r)) { x -= rankNeed(r); r++; } return r; };
  const stats = () => {
    const s = { dmg: 1, hp: 1, dust: 1, crit: 0, coins: 1 };
    for (const id of SKY_IDS) { const [k, v] = SKY_PER_LIGHT[id]; if (k in s) s[k] += v * (p.lit[id] || 0); }
    const best = charms.filter((c) => c.lv).sort((a, b) => RARITY[b.rarity].per * b.lv - RARITY[a.rarity].per * a.lv).slice(0, slotsAt(total()));
    for (const c of best) if (c.stat in s) s[c.stat] += RARITY[c.rarity].per * c.lv;
    const form = formOf(total()), r = rank();
    s.dmg *= (1 + FORM_BONUS * form) * (1 + 0.005 * (r - 1)) * (1 + UPGRADE_STEP.power * p.up[0]) * (1 + s.crit);
    s.hp = (100 + UPGRADE_STEP.hp * p.up[1] + 8 * Math.floor(r / 5)) * s.hp * (1 + FORM_BONUS * form);
    return s;
  };
  const spend = () => {
    for (;;) {
      const t = total(), cost = lightCost(t);
      if (t >= LIGHTS_MAX || p.dust < cost) break;
      p.dust -= cost;
      const id = SKY_IDS.filter((k) => (p.lit[k] || 0) < SKY_MAX).sort((a, b) => (p.lit[a] || 0) - (p.lit[b] || 0))[0];
      p.lit[id] = (p.lit[id] || 0) + 1;
    }
    for (;;) {
      const up = p.up.map((lv, i) => [lv < UPGRADE_LEVELS ? upgradePrice(lv) : Infinity, i]).sort((a, b) => a[0] - b[0])[0];
      const ready = charms.filter((c) => c.lv && c.lv < 10 && c.n >= CHARM_STEPS[c.lv - 1]).sort((a, b) => charmPrice(a.lv, a.rarity) - charmPrice(b.lv, b.rarity))[0];
      const charmCost = ready ? charmPrice(ready.lv, ready.rarity) : Infinity;
      if (charmCost <= up[0] && p.coins >= charmCost) { p.coins -= charmCost; ready.n -= CHARM_STEPS[ready.lv - 1]; ready.lv++; }
      else if (p.coins >= up[0]) { p.coins -= up[0]; p.up[up[1]]++; } else break;
    }
  };
  const draw = (count) => {
    for (let i = 0; i < count; i++) {
      const open = charms.filter((c) => !c.lv || spent(c) + c.n < 60);
      if (!open.length) return;
      const kinds = [...new Set(open.map((c) => c.rarity))];
      let roll = rnd() * kinds.reduce((a, k) => a + RARITY[k].weight, 0);
      const kind = kinds.find((k) => (roll -= RARITY[k].weight) <= 0) || kinds[0];
      const pool = open.filter((c) => c.rarity === kind);
      const c = pool[Math.floor(rnd() * pool.length)];
      if (c.lv) c.n++; else c.lv = 1;
    }
  };
  const done = {};
  const mark = (key, day) => { done[key] ??= day; };
  const rows = [];
  for (let day = 1; day <= days; day++) {
    // Daily gift, three quests and their bonus.
    p.dust += 40 * (((day - 1) % 7) + 1) + 3 * 40 + 150;
    p.coins += 280 + 450;
    let time = 0, wins = 0, attempts = 0;
    while (time < hours * 3600) {
      const n = p.stage, s = stats(), want = expected(n);
      const strength = Math.sqrt((s.dmg / want.dmg) * (s.hp / want.hp));
      const chance = Math.max(0.12, Math.min(0.97, skill + 1.6 * (strength - 1) + 0.07 * Math.min(4, p.fails)));
      const length = n < 8 ? 80 : n % 10 === 0 ? 170 : 140;
      time += length;
      attempts++;
      if (rnd() < chance) {
        const mutated = n >= 6 && n % 10 !== 0 && rnd() < 0.55;
        const bonus = mutated ? [1.4, 1.3, 1.5, 1.6, 1, 1, 1.1, 1, 1][Math.floor(rnd() * 9)] : 1;
        p.dust += Math.round(stageDust(n) * s.dust * bonus * (wins < DOUBLE_WINS ? 2 : 1));
        p.coins += Math.round((stageCoins(n) + 90) * s.coins * (1 + UPGRADE_STEP.luck * p.up[3]));
        p.xp += stageXp(n);
        draw(cardsAt(n));
        wins++; p.stage++; p.fails = 0;
      } else {
        p.dust += Math.round(stageDust(n) * s.dust * 0.35 * 0.5);
        p.coins += 40;
        p.fails++;
      }
      spend();
    }
    const lights = total(), maxed = charms.filter((c) => c.lv >= 10).length, ups = p.up.reduce((a, b) => a + b, 0);
    for (const [k, at] of [['form4', 25], ['form7', 170], ['form9', 330], ['form12', 720]]) if (lights >= at) mark(k, day);
    if (maxed === charms.length) mark('charms', day);
    if (ups === 200) mark('upgrades', day);
    if (lights === LIGHTS_MAX) mark('sky', day);
    if ([1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 75, 90].includes(day)) rows.push({ day, stage: p.stage, lights, form: formOf(lights), upgrades: ups, charmLv: charms.reduce((a, c) => a + c.lv, 0), winRate: Math.round((wins / attempts) * 100), strength: +Math.sqrt((stats().dmg / expected(p.stage).dmg) * (stats().hp / expected(p.stage).hp)).toFixed(2) });
    if (done.sky && done.charms) break;
  }
  if (!quiet) console.table(rows);
  return done;
}

console.log('two hours a day, typical player:', JSON.stringify(run()));
for (const [label, options] of [['two hours, skilled', { skill: 0.95 }], ['two hours, weak', { skill: 0.65 }], ['one hour', { hours: 1 }], ['four hours', { hours: 4 }]]) console.log(label + ':', JSON.stringify(run({ ...options, quiet: true, days: 400 })));
