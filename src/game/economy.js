// Cat whiskers (the premium currency) and the things that bring a player back:
// the lighthouse that saves coins while you are away, a limited-time event and win streaks.
import { save, persist } from '../core/save.js';
import { analytics } from '../core/analytics.js';
import { seasonAdd } from './season.js';

// ---- whiskers ------------------------------------------------------------------------------
// One whisker replaces one rewarded ad: the reward is the same.
export const SKIP_COST = 1;
// Sold in the portal shop. Ids must match the products created in the developer console.
export const PACKS = [['whiskers_s', 10], ['whiskers_m', 35], ['whiskers_l', 100]];
export const KEEPER_PACK = { coins: 5000, whiskers: 30 };

export function earn(n, from) {
  save.whiskers += n;
  analytics.track('whisker_earn', { from });
  persist();
}
// Gifts for milestones happen once per save.
export function grantOnce(id, n) {
  if (save.wsGot[id]) return 0;
  save.wsGot[id] = 1;
  earn(n, id);
  return n;
}
export function spend(place) {
  if (save.whiskers < SKIP_COST) return false;
  save.whiskers -= SKIP_COST;
  analytics.track('ad_skip', { place });
  persist();
  return true;
}
// Players who were already far along get what they would have earned.
export function backfill() {
  let n = 0;
  if (save.unlocked > 0) n += grantOnce('intro', 2);
  for (let c = 0; c < 5; c++) if (save.stars[c * 5 + 4]) n += grantOnce(`boss${c}`, 1);
  if (save.seen.react) n += grantOnce('learn_react', 1);
  if (save.seen.dash) n += grantOnce('learn_dash', 1);
  if (save.endingSeen) n += grantOnce('ending', 3);
  return n;
}

// ---- the lighthouse saves coins while you are away -----------------------------------------
const HOUR = 3600e3;
export const LAMP_HOURS = 8;
export const lampRate = () => (save.home ? 12 + save.home * 6 : 0);
export function lampStored(now = Date.now()) {
  if (!save.home) return 0;
  if (!save.lampAt || save.lampAt > now) { save.lampAt = now; persist(); }
  return Math.floor(Math.min(LAMP_HOURS, (now - save.lampAt) / HOUR) * lampRate());
}
// Worth showing once an hour of light has piled up.
export const lampReady = () => lampRate() > 0 && lampStored() >= lampRate();
export function lampCollect() {
  const coins = lampStored();
  if (!coins) return 0;
  save.coins += coins;
  save.lampAt = Date.now();
  analytics.track('lamp_collect');
  persist();
  return coins;
}

// ---- events ----------------------------------------------------------------------------------
// The New Year garland in mid-winter, a weekly firefly hunt the rest of the year.
export function eventInfo(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const winter = (m === 11 && d >= 15) || (m === 0 && d <= 14);
  let key, end;
  if (winter) {
    const first = m === 11 ? y : y - 1;
    key = `winter-${first}`;
    end = new Date(first + 1, 0, 15);
  } else {
    const monday = new Date(y, m, d - ((now.getDay() + 6) % 7));
    key = `week-${monday.toLocaleDateString('en-CA')}`;
    end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
  }
  return { key, winter, daysLeft: Math.max(1, Math.ceil((end - now) / 864e5)) };
}

const WINTER = [[40, { coins: 150 }], [100, { whiskers: 1 }], [180, { coins: 300 }], [280, { coins: 400 }], [400, { coins: 500 }], [540, { whiskers: 1 }], [700, { coins: 800 }], [900, { hat: 'garland', coins: 500, whiskers: 2 }]];
const WEEK = [[20, { coins: 120 }], [55, { coins: 200 }], [100, { coins: 250 }], [160, { whiskers: 1 }], [240, { coins: 500 }], [340, { coins: 600 }]];
export const eventTrack = () => (save.event.key.startsWith('winter') ? WINTER : WEEK);

export const eventReady = () => { const next = eventTrack()[save.event.claimed]; return !!next && save.event.points >= next[0]; };
function collect() {
  const prize = { ...eventTrack()[save.event.claimed][1] };
  save.event.claimed++;
  // The festive hat can only be won once; next winter it turns into coins.
  if (prize.hat && save.hats.includes(prize.hat)) { delete prize.hat; prize.coins += 700; }
  if (prize.hat) save.hats.push(prize.hat);
  if (prize.coins) save.coins += prize.coins;
  if (prize.whiskers) earn(prize.whiskers, 'event');
  persist();
  return prize;
}
export function event() {
  const info = eventInfo();
  if (save.event.key !== info.key) {
    // Anything reached but not collected is handed over, never lost.
    if (save.event.key) while (eventReady()) collect();
    save.event = { key: info.key, points: 0, claimed: 0 };
    persist();
  }
  return { ...info, ...save.event };
}
// The same fireflies also move the season trail along.
export function eventAdd(n) { event(); save.event.points += n; seasonAdd(n); persist(); return n; }
export function eventClaim() {
  event();
  if (!eventReady()) return null;
  analytics.track('event_claim', { id: String(save.event.claimed + 1) });
  return collect();
}

// ---- win streak ------------------------------------------------------------------------------
export const STREAK_STEP = 0.1;
export const STREAK_MAX = 5;
export const streakBonus = (coins) => Math.round(coins * Math.min(STREAK_MAX, save.streak) * STREAK_STEP);
