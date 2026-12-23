// Two reasons to come back: the giant of the week (a shared health bar worn down over several
// days) and the season trail, a reward track with a free and a paid line.
import { save, persist } from '../core/save.js';
import { analytics } from '../core/analytics.js';
import { earn } from './economy.js';
import { drawCards, gainDust, power } from './growth.js';

const DAY = 864e5;
const EPOCH = new Date(2026, 0, 5);   // a Monday
const dayNo = (now) => Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / DAY);
const today = () => new Date().toLocaleDateString('en-CA');

// Coins, stardust, charm cards and whiskers all handed out in one place.
export function give(prize, from) {
  const got = { ...prize };
  if (got.skin) {
    if (save.skins.includes(got.skin)) { delete got.skin; got.coins = (got.coins || 0) + 1500; }
    else save.skins.push(got.skin);
  }
  if (got.coins) save.coins += got.coins;
  if (got.dust) got.dust = gainDust(got.dust);
  if (got.cards) got.cards = drawCards(got.cards);
  if (got.whiskers) earn(got.whiskers, from);
  persist();
  return got;
}
const merge = (list) => list.reduce((sum, p) => {
  for (const [k, v] of Object.entries(p)) sum[k] = k === 'cards' ? [...(sum[k] || []), ...v] : k === 'skin' ? v : (sum[k] || 0) + v;
  return sum;
}, {});

// ---- the giant of the week -------------------------------------------------------------------
export const TITAN_BOSSES = ['cap', 'yeti', 'drake'];
export const TITAN_TRIES = 3;    // free attempts a day
export const TITAN_EXTRA = 2;    // more for an ad or a whisker
export const TITAN_TURNS = 6;
// [share of its health knocked off, prize]
export const TITAN_REWARDS = [
  [0.05, { coins: 300, dust: 40 }], [0.25, { cards: 3, dust: 60 }], [0.45, { coins: 700, dust: 100 }],
  [0.7, { cards: 5, dust: 150 }], [1, { whiskers: 1, coins: 1200, dust: 300 }],
];
// About ten well-aimed attempts (twenty careless ones) for the whole bar: a few days of free tries.
const TITAN_HITS = 300;

export function titan(now = new Date()) {
  const week = Math.floor(dayNo(now) / 7), key = `t${week}`;
  if (save.titan.key !== key) {
    // Anything earned last week and not collected is handed over.
    if (save.titan.key) titanClaimAll();
    save.titan = { key, hp: 0, dealt: 0, claimed: 0, day: '', used: 0, extra: 0 };
  }
  if (save.titan.day !== today()) Object.assign(save.titan, { day: today(), used: 0, extra: 0 });
  const s = save.titan;
  const boss = TITAN_BOSSES[((week % TITAN_BOSSES.length) + TITAN_BOSSES.length) % TITAN_BOSSES.length];
  const share = s.hp ? Math.min(1, s.dealt / s.hp) : 0;
  return { ...s, boss, share, week, daysLeft: Math.max(1, 7 - (dayNo(now) - week * 7)), left: Math.max(0, TITAN_TRIES + s.extra - s.used), canBuy: s.extra < TITAN_EXTRA };
}
export const titanReady = () => {
  const s = titan(), next = TITAN_REWARDS[s.claimed];
  return !!next && s.share >= next[0] - 1e-6;
};
export function titanClaimAll() {
  const s = save.titan, share = s.hp ? s.dealt / s.hp : 0, got = [];
  while (TITAN_REWARDS[s.claimed] && share >= TITAN_REWARDS[s.claimed][0] - 1e-6) {
    analytics.track('titan_claim', { id: String(s.claimed + 1) });
    got.push(give(TITAN_REWARDS[s.claimed++][1], 'titan'));
  }
  return got.length ? merge(got) : null;
}
export function titanMore() { titan(); save.titan.extra++; persist(); }
// An attempt is spent the moment the fight starts; its health is fixed on the first one of the week.
export function titanStart() {
  const info = titan();
  if (!info.left || info.share >= 1) return false;
  save.titan.used++;
  if (!save.titan.hp) save.titan.hp = Math.round((power() / 16) * TITAN_HITS);
  persist();
  return true;
}
export function titanHit(dmg) {
  save.titan.dealt = Math.min(save.titan.hp, save.titan.dealt + dmg);
  persist();
}

// ---- the season trail --------------------------------------------------------------------------
export const SEASON_DAYS = 28;
export const TIERS = 30;
export const TIER_STEP = 260;
export const PASS_ID = 'season_pass';
export const SEASON_SKIN = 'aurora';
export const BOOST = 200;          // once a day for an ad or a whisker
const SOFT_CAP = 400;              // points a day before they slow down

export const freePrize = (n) => (n % 10 === 0 ? { whiskers: 1, dust: 150 } : n % 5 === 0 ? { cards: 3 } : n % 2 === 0 ? { dust: 40 + n * 2 } : { coins: 150 + n * 15 });
export const passPrize = (n) => (n === TIERS ? { skin: SEASON_SKIN, whiskers: 4, cards: 10 } : n % 10 === 0 ? { whiskers: 3, cards: 6 } : n % 5 === 0 ? { cards: 6 } : n % 2 === 0 ? { dust: 100 + n * 6 } : { coins: 400 + n * 40 });

export function season(now = new Date()) {
  const index = Math.floor(dayNo(now) / SEASON_DAYS), key = `s${index}`;
  if (save.season.key !== key) {
    if (save.season.key) seasonClaim();
    save.season = { key, xp: 0, free: 0, pass: 0, premium: false, day: '', today: 0, boost: false };
  }
  if (save.season.day !== today()) Object.assign(save.season, { day: today(), today: 0, boost: false });
  const s = save.season;
  return { ...s, number: index + 1, tier: Math.min(TIERS, Math.floor(s.xp / TIER_STEP)), into: s.xp % TIER_STEP, daysLeft: Math.max(1, SEASON_DAYS - (dayNo(now) - index * SEASON_DAYS)) };
}
export function seasonAdd(n) {
  season();
  const s = save.season;
  const full = Math.max(0, Math.min(n, SOFT_CAP - s.today));
  s.today += n;
  s.xp = Math.min(TIERS * TIER_STEP, s.xp + Math.round(full + (n - full) * 0.1));
}
export const seasonReady = () => {
  const s = season();
  return s.tier > s.free || (s.premium && s.tier > s.pass);
};
export function seasonClaim() {
  const s = save.season, tier = Math.min(TIERS, Math.floor(s.xp / TIER_STEP)), got = [];
  while (s.free < tier) got.push(give(freePrize(++s.free), 'season'));
  while (s.premium && s.pass < tier) got.push(give(passPrize(++s.pass), 'season'));
  return got.length ? merge(got) : null;
}
export function seasonBoost() {
  season();
  if (save.season.boost) return false;
  save.season.boost = true;
  save.season.xp = Math.min(TIERS * TIER_STEP, save.season.xp + BOOST);
  persist();
  return true;
}
export function unlockPass() {
  season();
  save.season.premium = true;
  persist();
}
