import { earn, eventAdd } from './economy.js';
import { RANKS, rankNeed } from './curves.js';
// Meta-progression: nine tails, the home island rebuilt with stars, spirit companions,
// daily quests and chests. Pure data and save logic; rendering lives elsewhere.
import { save, persist } from '../core/save.js';
import { seeded } from '../core/math.js';
import { BOSS_OF, ISLANDS } from './data.js';

export const MAX_STARS = ISLANDS * 15;

export const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
export const bossBeaten = (chapter) => (save.stars[chapter * 5 + 4] || 0) > 0;

// ---- tails --------------------------------------------------------------------------
// Each tail is a permanent power and can be seen on the fox.
export const TAILS = [
  { el: 'fire', need: () => true, how: { boss: null } },
  { el: 'light', need: () => bossBeaten(0), how: { boss: 0 } },
  { el: 'wind', need: () => totalStars() >= 12, how: { stars: 12 } },
  { el: 'ice', need: () => bossBeaten(1), how: { boss: 1 } },
  { el: 'bolt', need: () => totalStars() >= 27, how: { stars: 27 } },
  { el: 'fire', need: () => bossBeaten(2), how: { boss: 2 } },
  { el: 'wind', need: () => totalStars() >= 45, how: { stars: 45 } },
  { el: 'gloom', need: () => bossBeaten(3), how: { boss: 3 } },
  { el: 'light', need: () => save.endlessBest >= 10, how: { wave: 10 } },
];
export const tailList = () => TAILS.map((t, i) => (t.need() ? i : -1)).filter((i) => i >= 0);
export const tailCount = () => tailList().length;
export const hasTail = (n) => TAILS[n - 1].need();

// ---- the Keeper's path ------------------------------------------------------------------
// Everything the fox does earns light; each rank pays out, so no battle is ever wasted.
export const RANK_MAX = RANKS;
export { rankNeed };
export function rankInfo(xp = save.xp) {
  let rank = 1, into = xp;
  while (rank < RANK_MAX && into >= rankNeed(rank)) { into -= rankNeed(rank); rank++; }
  const need = rankNeed(rank);
  return { rank, into: rank === RANK_MAX ? need : into, need };
}
export const gainXp = (n) => { save.xp += Math.round(n); };
export function rankReward(rank) {
  if (rank === 5) return { hat: 'earmuffs' };
  if (rank === 12) return { hat: 'antlers' };
  if (rank % 10 === 0) return { hp: 8, coins: 200, whiskers: 1 };
  if (rank % 5 === 0) return { hp: 8, coins: 200 };
  return { coins: 60 + rank * 30 };
}
export const rankTitle = (rank) => Math.min(6, Math.floor(rank / 5));
export const rankHp = () => Array.from({ length: rankInfo().rank }, (_, i) => rankReward(i + 1)).reduce((a, r) => a + (r.hp || 0), 0);
export const rankClaimable = () => { const { rank } = rankInfo(); return save.rankClaimed < rank; };
// Rewards are collected one rank at a time, oldest first.
export function claimRank() {
  if (!rankClaimable()) return null;
  const rank = ++save.rankClaimed;
  const reward = rankReward(rank);
  if (reward.coins) save.coins += reward.coins;
  if (reward.hat && !save.hats.includes(reward.hat)) save.hats.push(reward.hat);
  if (reward.whiskers) earn(reward.whiskers, 'rank');
  persist();
  return { rank, ...reward };
}

// ---- home island ----------------------------------------------------------------------
// Stars are spent here (they are never lost for tails). Costs add up to the 75 available.
export const BUILDS = [
  { id: 'campfire', cost: 1, coins: 50, spirit: 'ember' },
  { id: 'den', cost: 2, coins: 120 },
  { id: 'garden', cost: 3, coins: 80, spirit: 'leaf' },
  { id: 'well', cost: 3, coins: 180 },
  { id: 'lamps', cost: 4, coins: 220 },
  { id: 'swing', cost: 4, coins: 260 },
  { id: 'windmill', cost: 5, coins: 320 },
  { id: 'pond', cost: 6, coins: 200, spirit: 'star' },
  { id: 'village', cost: 7, coins: 450 },
  { id: 'base', cost: 7, coins: 500 },
  { id: 'tower', cost: 8, coins: 700 },
  { id: 'beacon', cost: 10, coins: 2000 },
  { id: 'tree', cost: 7, coins: 900 },
  { id: 'pier', cost: 8, coins: 1500 },
];
export const spentStars = () => BUILDS.slice(0, save.home).reduce((a, b) => a + b.cost, 0);
export const freeStars = () => totalStars() - spentStars();
export const nextBuild = () => BUILDS[save.home] || null;
export const canBuild = () => !!nextBuild() && freeStars() >= nextBuild().cost;

export function build() {
  const b = nextBuild();
  if (!b || freeStars() < b.cost) return null;
  save.home++;
  save.coins += b.coins;
  if (b.spirit) unlockSpirit(b.spirit);
  persist();
  return b;
}

// ---- spirit companions --------------------------------------------------------------------
// every: player turns between casts.
export const SPIRITS = {
  ember: { every: 2, element: 'fire' },
  leaf: { every: 3, element: 'wind' },
  drop: { every: 3, element: 'light' },
  frost: { every: 3, element: 'ice' },
  bee: { every: 2, element: 'bolt' },
  star: { every: 2, element: 'light' },
  nib: { every: 3, element: 'ice' },
};
export const BOSS_SPIRIT = ['drop', 'frost', 'bee', null, 'nib'];
export const SPIRIT_MAX = 5;
export const spiritCost = (level) => 180 * level + 20 * level * level;

// Returns true when the spirit is new, so the caller can stage a reveal.
export function unlockSpirit(id) {
  if (!id || save.spirits[id]) return false;
  save.spirits[id] = 1;
  if (!save.spirit) save.spirit = id;
  save.reveals.push(id);
  persist();
  return true;
}

export function upgradeSpirit(id) {
  const level = save.spirits[id];
  if (!level || level >= SPIRIT_MAX || save.coins < spiritCost(level)) return false;
  save.coins -= spiritCost(level);
  save.spirits[id] = level + 1;
  persist();
  return true;
}

// ---- daily quests ---------------------------------------------------------------------------
export const QUESTS = {
  react: [3, 6], win: [2, 3], combo: [6, 9], ult: [1, 2], orbs: [6, 10], props: [6, 12], kills: [15, 25],
};
export const QUEST_REWARD = 120;
export const QUEST_BONUS = 400;
const today = () => new Date().toLocaleDateString('en-CA');

export function quests() {
  const day = today();
  if (save.quests.day !== day) {
    const r = seeded([...day].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000 + 1);
    const ids = Object.keys(QUESTS);
    const list = [];
    while (list.length < 3) {
      const id = ids.splice(Math.floor(r() * ids.length), 1)[0];
      const [lo, hi] = QUESTS[id];
      list.push({ id, goal: lo + Math.round(r() * (hi - lo)), progress: 0, claimed: false });
    }
    save.quests = { day, list, bonus: false };
    persist();
  }
  return save.quests;
}

// `best` quests (longest combo) keep the maximum instead of adding up.
export function track(id, amount = 1) {
  const q = quests().list.find((x) => x.id === id);
  if (!q || q.claimed) return false;
  const before = q.progress;
  q.progress = Math.min(q.goal, id === 'combo' ? Math.max(q.progress, amount) : q.progress + amount);
  return before < q.goal && q.progress >= q.goal;
}

export const questsReady = () => quests().list.some((q) => !q.claimed && q.progress >= q.goal)
  || (!save.quests.bonus && save.quests.list.every((q) => q.claimed));

export function claimQuest(i) {
  const q = quests().list[i];
  if (!q || q.claimed || q.progress < q.goal) return false;
  q.claimed = true;
  save.coins += QUEST_REWARD;
  gainXp(40);
  eventAdd(8);
  save.dust += 40;
  persist();
  return true;
}

export function claimBonus() {
  const q = quests();
  if (q.bonus || !q.list.every((x) => x.claimed)) return false;
  q.bonus = true;
  save.coins += QUEST_BONUS;
  save.dust += 150;
  persist();
  return true;
}

// ---- chests ----------------------------------------------------------------------------------
export const CHEST_EVERY = 3;
// Returns the coins inside when this win fills the chest, otherwise null.
export function chestProgress(chapter) {
  save.chest++;
  if (save.chest < CHEST_EVERY) return null;
  save.chest = 0;
  return 150 + chapter * 80 + Math.floor(Math.random() * 120);
}

// ---- journal, bestiary, island star chests, next goal ------------------------------------
export const pageCount = () => Object.values(save.stars).filter((s) => s > 0).length;
export const pageOpen = (i) => (save.stars[i] || 0) > 0;

export const BEASTS = ['wisp', 'bat', 'shroom', 'golem', 'slime', 'ghost', 'puff', 'guard', 'moth', 'bomb', 'magpie', 'snowman', 'gift', 'jelly', 'penguin', 'mole', 'sleeper', 'frog', 'snail', 'cactus', 'raccoon', 'hare', 'gummy', 'ginger', 'bell', 'tease', 'mouse', 'jack', 'cap', 'yeti', 'drake', 'gloom', 'nib', 'frogking', 'dreamer', 'nutcracker', 'kraken'];
const BOSSES = BOSS_OF;
export const beastTiers = (type) => (BOSSES.includes(type) ? [[1, 150], [3, 400]] : type === 'magpie' ? [[1, 100], [5, 300]] : [[10, 80], [40, 250]]);
export const meetBeast = (type) => {
  if (!BEASTS.includes(type) || type in save.bestiary) return false;
  save.bestiary[type] = 0;
  persist();
  return true;
};
export const countBeast = (type) => { if (BEASTS.includes(type)) save.bestiary[type] = (save.bestiary[type] || 0) + 1; };
export const beastNext = (type) => beastTiers(type)[save.beastClaim[type] || 0] || null;
export const beastReady = (type) => { const n = beastNext(type); return !!n && (save.bestiary[type] || 0) >= n[0]; };
export const beastsReady = () => BEASTS.some(beastReady);
export function claimBeast(type) {
  if (!beastReady(type)) return 0;
  const coins = beastNext(type)[1];
  save.beastClaim[type] = (save.beastClaim[type] || 0) + 1;
  save.coins += coins;
  persist();
  return coins;
}

export const STAR_TIERS = [[5, 150], [10, 300], [15, 700]];
export const islandStars = (c) => [0, 1, 2, 3, 4].reduce((a, s) => a + (save.stars[c * 5 + s] || 0), 0);
export const starChestReady = (c) => { const tier = STAR_TIERS[save.starChest[c] || 0]; return !!tier && islandStars(c) >= tier[0]; };
export function claimStarChest(c) {
  if (!starChestReady(c)) return 0;
  const coins = STAR_TIERS[save.starChest[c] || 0][1];
  save.starChest[c] = (save.starChest[c] || 0) + 1;
  save.coins += coins;
  persist();
  return coins;
}

// What winning the next level will bring: always something to look forward to.
export function nextGoal() {
  if (canBuild()) return { kind: 'build', id: nextBuild().id };
  const id = save.stars[save.unlocked] ? null : save.unlocked;
  if (id === null) return totalStars() < MAX_STARS ? { kind: 'stars', left: MAX_STARS - totalStars() } : { kind: 'abyss', best: save.endlessBest };
  const chapter = Math.floor(id / 5), boss = id % 5 === 4;
  const gifts = ['page'];
  if (boss) gifts.push('tail', ...(BOSS_SPIRIT[chapter] && !save.spirits[BOSS_SPIRIT[chapter]] ? ['spirit'] : []));
  if (save.chest === CHEST_EVERY - 1) gifts.push('chest');
  return { kind: 'level', id, chapter, stage: id % 5, gifts };
}
