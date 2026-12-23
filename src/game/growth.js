// The player's long progression: stardust, constellations, charms, radiance forms and the road.
import { save, persist } from '../core/save.js';
import { analytics } from '../core/analytics.js';
import { rankInfo } from './meta.js';
import { grantOnce } from './economy.js';
import {
  SKY_IDS, SKY_PER_LIGHT, SKY_MAX, PER_TIER, lightCost, FORMS, formOf, FORM_BONUS,
  RARITY, CHARM_STEPS, CHARM_MAX, CHARM_COPIES, charmPrice, slotsAt, stageDust, cardsAt, DOUBLE_WINS, UPGRADE_STEP,
} from './curves.js';

export const skyOpen = () => save.unlocked >= 2;
export const roadOpen = () => save.unlocked >= 5;

// ---- stardust and constellations -------------------------------------------------------------
export const lightsIn = (id) => save.lit[id] || 0;
export const totalLights = () => SKY_IDS.reduce((a, id) => a + lightsIn(id), 0);
export const nextCost = () => lightCost(totalLights());
export const canLight = (id) => lightsIn(id) < SKY_MAX && save.dust >= nextCost();
export const anyLight = () => SKY_IDS.some(canLight);
export function gainDust(n) {
  const got = Math.max(0, Math.round(n));
  save.dust += got;
  persist();
  return got;
}
// Lights one star; says what it completed.
export function light(id) {
  if (!canLight(id)) return null;
  const before = totalLights();
  save.dust -= nextCost();
  save.lit[id] = lightsIn(id) + 1;
  analytics.track('star_light', { id });
  if (totalLights() === 1) analytics.step('first_star');
  persist();
  const form = formOf(before + 1);
  return { index: (save.lit[id] - 1) % PER_TIER, tierDone: save.lit[id] % PER_TIER === 0, form: form > formOf(before) ? form : 0 };
}

export const nextForm = () => {
  const lights = totalLights(), at = formOf(lights);
  return at >= FORMS.length ? null : { form: at + 1, lights, from: at ? FORMS[at - 1] : 0, need: FORMS[at] };
};

// ---- charms ----------------------------------------------------------------------------------
// [id, rarity, stat]
export const CHARMS = [
  ['acorn', 'common', 'hp'], ['bell', 'common', 'ult'], ['feather', 'common', 'combo'], ['shell', 'common', 'coins'],
  ['mitten', 'common', 'guard'], ['candy', 'common', 'regen'], ['pebble', 'common', 'dmg'], ['clover', 'common', 'crit'],
  ['button', 'common', 'boss'], ['yarn', 'common', 'pet'], ['snowflake', 'common', 'react'], ['match', 'common', 'dust'],
  ['lantern', 'rare', 'dmg'], ['honey', 'rare', 'hp'], ['mirror', 'rare', 'react'], ['compass', 'rare', 'dust'],
  ['drum', 'rare', 'combo'], ['moon', 'rare', 'ult'], ['cup', 'rare', 'regen'], ['whistle', 'rare', 'pet'],
  ['crown', 'epic', 'dmg'], ['crystal', 'epic', 'hp'], ['comet', 'epic', 'crit'], ['egg', 'epic', 'guard'],
].map(([id, rarity, stat]) => ({ id, rarity, stat }));
export const charm = (id) => CHARMS.find((c) => c.id === id);
export const owned = (id) => save.charms[id] || null;
// Charm bonuses per level; healing after a wave is a much smaller share than the others.
export const charmValue = (id, level) => {
  const c = charm(id);
  return RARITY[c.rarity].per * level * (c.stat === 'regen' ? 0.2 : 1);
};
const spentOn = (state) => CHARM_STEPS.slice(0, state.lv - 1).reduce((a, b) => a + b, 0);
export const charmFull = (id) => { const s = owned(id); return !!s && spentOn(s) + s.n >= CHARM_COPIES; };
export const copiesNeeded = (id) => (owned(id) && owned(id).lv < CHARM_MAX ? CHARM_STEPS[owned(id).lv - 1] : 0);
export const upgradePriceOf = (id) => charmPrice(owned(id)?.lv || 1, charm(id).rarity);
export const charmReady = (id) => { const s = owned(id); return !!s && s.lv < CHARM_MAX && s.n >= copiesNeeded(id) && save.coins >= upgradePriceOf(id); };
export const anyCharmReady = () => CHARMS.some((c) => charmReady(c.id));
export const slots = () => slotsAt(totalLights());

function addCard(id) {
  const state = save.charms[id];
  if (state) { state.n++; return { id, fresh: false }; }
  save.charms[id] = { lv: 1, n: 0 };
  // A new charm goes straight on if there is a free place for it.
  if (save.worn.length < slots()) save.worn.push(id);
  return { id, fresh: true };
}
// Cards only ever come for charms that still have somewhere to grow.
export function drawCards(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const open = CHARMS.filter((c) => !charmFull(c.id));
    if (!open.length) break;
    const rarities = [...new Set(open.map((c) => c.rarity))];
    let roll = Math.random() * rarities.reduce((a, r) => a + RARITY[r].weight, 0);
    const rarity = rarities.find((r) => (roll -= RARITY[r].weight) <= 0) || rarities[0];
    const pool = open.filter((c) => c.rarity === rarity);
    out.push(addCard(pool[Math.floor(Math.random() * pool.length)].id));
  }
  persist();
  return out;
}
export function upgradeCharm(id) {
  if (!charmReady(id)) return false;
  save.coins -= upgradePriceOf(id);
  save.charms[id].n -= copiesNeeded(id);
  save.charms[id].lv++;
  analytics.track('charm_up', { id });
  persist();
  return true;
}
export function wear(id) {
  const at = save.worn.indexOf(id);
  if (at >= 0) save.worn.splice(at, 1);
  else {
    if (!owned(id)) return;
    if (save.worn.length >= slots()) save.worn.shift();
    save.worn.push(id);
  }
  persist();
}

// ---- everything added up ----------------------------------------------------------------------
export function stats() {
  const s = { dmg: 1, hp: 1, ult: 1, coins: 1, react: 1, dust: 1, regen: 0, combo: 0, crit: 0, boss: 0, guard: 0, pet: 0 };
  for (const id of SKY_IDS) {
    const [stat, per] = SKY_PER_LIGHT[id];
    s[stat] += per * lightsIn(id);
  }
  for (const id of save.worn) if (owned(id)) s[charm(id).stat] += charmValue(id, owned(id).lv);
  s.form = formOf(totalLights());
  s.dmg *= (1 + FORM_BONUS * s.form) * (1 + 0.005 * (rankInfo().rank - 1));
  s.hp *= 1 + FORM_BONUS * s.form;
  s.guard = Math.min(0.5, s.guard);
  s.crit = Math.min(0.6, s.crit);
  return s;
}
// One number that grows with every step, shown on the title screen.
export function power() {
  const s = stats();
  const hit = 15 * (1 + UPGRADE_STEP.power * save.up.power) * s.dmg * (1 + s.crit);
  const life = (100 + UPGRADE_STEP.hp * save.up.hp) * s.hp;
  return Math.round(hit * 6 + life);
}

// ---- road rewards -------------------------------------------------------------------------------
const today = () => new Date().toLocaleDateString('en-CA');
export function doubleLeft() {
  return save.today.day === today() ? Math.max(0, DOUBLE_WINS - save.today.wins) : DOUBLE_WINS;
}
// Pays out a finished road stage, won or lost.
export function roadReward(spec, won, cleared, dustBonus = 1) {
  const n = spec.n, share = stats().dust * dustBonus;
  if (!won) {
    save.road.fails++;
    // Every wave beaten still pays, so no attempt is wasted.
    return { dust: gainDust(stageDust(n) * share * 0.35 * (cleared / spec.waves.length)), cards: [], doubled: false };
  }
  if (save.today.day !== today()) save.today = { day: today(), wins: 0 };
  const doubled = save.today.wins < DOUBLE_WINS;
  save.today.wins++;
  const dust = gainDust(stageDust(n) * share * (doubled ? 2 : 1));
  const cards = drawCards(cardsAt(n));
  if (n % 100 === 0) grantOnce(`road${n}`, 1);
  save.road = { stage: n + 1, best: Math.max(save.road.best, n), fails: 0 };
  if (n % 10 === 0) analytics.step(`road_${n}`);
  persist();
  return { dust, cards, doubled };
}
