const KEY = 'liskra-save-v1';

const fresh = () => ({
  coins: 0, unlocked: 0, stars: {}, endlessBest: 0,
  up: { power: 0, hp: 0, ult: 0, luck: 0 },
  skins: ['spark'], skin: 'spark',
  seen: {}, daily: { last: '', streak: 0 },
  sound: true, music: true, voice: true, vibro: true, quality: 'auto', lang: '',
  noAds: false,
  home: 0, spirits: {}, spirit: '', reveals: [], chest: 0, tailsSeen: [0], bestiary: {}, beastClaim: {}, starChest: {}, journalSeen: 0, hats: [], hat: '',
  quests: { day: '', list: [], bonus: false },
  xp: 0, rankClaimed: 1, endingSeen: false,
  whiskers: 0, wsGot: {}, lampAt: 0, event: { key: '', points: 0, claimed: 0 }, streak: 0,
  v: 2, dust: 0, lit: {}, charms: {}, worn: [], road: { stage: 1, best: 0, fails: 0 }, today: { day: '', wins: 0 }, powerSeen: 0,
  titan: { key: '', hp: 0, dealt: 0, claimed: 0, day: '', used: 0, extra: 0 },
  season: { key: '', xp: 0, free: 0, pass: 0, premium: false, day: '', today: 0, boost: false },
});

export const save = fresh();
let cloudWrite = null;

// Coin upgrades went from 10 big levels to 50 small ones, and past wins now pay stardust.
function upgrade(data) {
  if (!data || data.v >= 2 || !data.up) return data;
  const up = Object.fromEntries(Object.entries(data.up).map(([k, v]) => [k, Math.min(50, v * 3)]));
  return { ...data, v: 2, up, dust: (data.dust || 0) + 35 * Object.keys(data.stars || {}).length };
}

function merge(raw) {
  const data = upgrade(raw);
  if (!data || typeof data !== 'object') return;
  const base = fresh();
  for (const k of Object.keys(base)) {
    if (data[k] === undefined || data[k] === null) continue;
    const def = base[k];
    if (typeof def === 'object' && !Array.isArray(def)) save[k] = { ...def, ...data[k] };
    else if (typeof def === typeof data[k]) save[k] = data[k];
  }
}

export function loadSave() {
  try { merge(JSON.parse(localStorage.getItem(KEY))); } catch { /* private mode: play without persistence */ }
  // Saves from before the fifth island stop at the old last level.
  if (save.unlocked === 19 && save.stars[19]) save.unlocked = 20;
  // And before the big islands, at level twenty five.
  if (save.unlocked === 24 && save.stars[24]) save.unlocked = 25;
  if (save.unlocked === 34 && save.stars[34]) save.unlocked = 35;
  if (save.unlocked === 39 && save.stars[39]) save.unlocked = 40;
  // Levels already won before the Keeper's path existed still count.
  if (!save.xp) save.xp = Object.keys(save.stars).length * 55;
}

let timer = 0;
export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ }
  if (cloudWrite) {
    clearTimeout(timer);
    timer = setTimeout(() => cloudWrite(save), 1500);
  }
}

// Platform cloud saves win only when they are further along than the local copy.
export function attachCloud(remote, writer) {
  cloudWrite = writer;
  if (!remote || !remote.up) return;
  const score = (s) => (s.road?.best || 0) * 300 + Object.values(s.lit || {}).reduce((a, b) => a + b, 0) * 150 + (s.unlocked || 0) * 10000 + (s.home || 0) * 200 + Object.values(s.stars || {}).reduce((a, b) => a + b, 0) * 100 + (s.coins || 0) / 1000;
  if (score(remote) > score(save)) { merge(remote); persist(); }
}
