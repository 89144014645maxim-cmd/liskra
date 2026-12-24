export const ENEMY = {
  wisp: { hp: 34, atk: 7, cd: 2, move: 1.1, coins: 3 },
  bat: { hp: 24, atk: 5, cd: 2, move: 0.9, coins: 3, ranged: 'gloom' },
  shroom: { hp: 62, atk: 10, cd: 3, move: 0.7, coins: 5 },
  golem: { hp: 80, atk: 14, cd: 3, move: 0.45, coins: 7, armor: 0.55 },
  slime: { hp: 44, atk: 8, cd: 2, move: 0.9, coins: 4, split: 'slimelet' },
  slimelet: { hp: 14, atk: 3, cd: 2, move: 1.2, coins: 1 },
  ghost: { hp: 46, atk: 9, cd: 2, move: 1.0, coins: 5, phase: true },
  puff: { hp: 40, atk: 11, cd: 3, move: 0.8, coins: 5, volatile: true },
  // Shield blocks rams from the front; bounce off a wall and hit from behind.
  guard: { hp: 56, atk: 10, cd: 3, move: 0.45, coins: 7, guard: true },
  // Never attacks, heals the most wounded friend: a priority target.
  moth: { hp: 32, atk: 0, cd: 2, move: 0.6, coins: 6, healer: true },
  // Counts down out loud, then blows up in the hero's face.
  bomb: { hp: 56, atk: 22, cd: 1, move: 0, coins: 6, bomb: 3, volatile: true },
  // Steals a moment of your time: catch it before it flies off with the loot.
  magpie: { hp: 60, atk: 0, cd: 1, move: 1.8, coins: 40, thief: 3 },
  // Falls apart into a head that tries to rebuild itself.
  snowman: { hp: 58, atk: 9, cd: 3, move: 0.5, coins: 6, split: 'snowhead', splitN: 1 },
  snowhead: { hp: 20, atk: 0, cd: 1, move: 0.9, coins: 2, rebuild: 'snowman' },
  // Shut every other turn; open it pays generously.
  gift: { hp: 54, atk: 12, cd: 2, move: 0.6, coins: 18, phase: true, shut: true },
  jelly: { hp: 40, atk: 8, cd: 2, move: 0.9, coins: 5, ranged: 'bolt', zap: true },
  // A stolen memory: harmless, and breaking it gives the fox her strength back.
  jar: { hp: 26, atk: 0, cd: 9, move: 0, coins: 2, memory: true },
  // Rammed, it slides off and bowls into everyone in its way.
  penguin: { hp: 64, atk: 9, cd: 3, move: 0.6, coins: 8, bowl: true },
  // Underground every other turn, then up somewhere new.
  mole: { hp: 44, atk: 10, cd: 2, move: 0, coins: 7, burrow: true, ranged: 'wind' },
  // Asleep: the first ram hits three times as hard, and then she is cross.
  sleeper: { hp: 70, atk: 13, cd: 2, move: 0.8, coins: 9, sleeper: true },
  // Eats your orbs and grows; beat it and it gives everything back.
  frog: { hp: 74, atk: 8, cd: 3, move: 0.5, coins: 10, glutton: true },
  // Pops into her shell after the first ram; the shell flings the fox back harder.
  snail: { hp: 58, atk: 9, cd: 3, move: 0.35, coins: 8, shell: true },
  // Stings whoever rams it until fire takes the needles.
  cactus: { hp: 62, atk: 10, cd: 3, move: 0.3, coins: 8, prickly: true },
  // Drums the others into attacking sooner; a ram knocks him off the beat.
  raccoon: { hp: 48, atk: 7, cd: 2, move: 0.7, coins: 10, drummer: true },
  // Bubbles her friends; beat her and every bubble bursts.
  hare: { hp: 42, atk: 8, cd: 2, move: 0.9, coins: 10, conjurer: true },
  // The natives of the big islands, each with a trick of its own.
  gummy: { hp: 52, atk: 8, cd: 3, move: 0.4, coins: 8, sticky: true },
  ginger: { hp: 66, atk: 8, cd: 2, move: 0.7, coins: 9, crumbly: true },
  bell: { hp: 58, atk: 8, cd: 3, move: 0.3, coins: 9, chime: true, ranged: 'ice' },
  tease: { hp: 28, atk: 8, cd: 2, move: 0.6, coins: 9, dodge: true },
  mouse: { hp: 32, atk: 8, cd: 2, move: 0, coins: 8, scurry: true },
  jack: { hp: 46, atk: 10, cd: 2, move: 0, coins: 11, jack: true },
  cap: { hp: 430, atk: 15, cd: 2, move: 0.3, coins: 60, boss: true, ranged: 'wind', minion: 'wisp' },
  yeti: { hp: 505, atk: 17, cd: 2, move: 0.3, coins: 80, boss: true, ranged: 'ice', minion: 'bat' },
  drake: { hp: 500, atk: 14, cd: 2, move: 0.3, coins: 100, boss: true, ranged: 'fire', minion: 'wisp' },
  gloom: { hp: 500, atk: 14, cd: 2, move: 0.3, coins: 150, boss: true, ranged: 'gloom', minion: 'bat' },
  nib: { hp: 700, atk: 14, cd: 2, move: 0.3, coins: 200, boss: true, ranged: 'ice', minion: 'jar', forget: true },
  // The giants of the big islands.
  frogking: { hp: 620, atk: 13, cd: 2, move: 0.3, coins: 250, boss: true, ranged: 'wind', minion: 'slime' },
  dreamer: { hp: 700, atk: 13, cd: 2, move: 0.3, coins: 300, boss: true, ranged: 'bolt', minion: 'wisp' },
  nutcracker: { hp: 360, atk: 12, cd: 2, move: 0.3, coins: 400, boss: true, ranged: 'fire', minion: 'bomb' },
  kraken: { hp: 520, atk: 12, cd: 2, move: 0.3, coins: 500, boss: true, ranged: 'ice', minion: 'jelly' },
};

const w = 'wisp', b = 'bat', s = 'shroom', g = 'golem', m = 'slime', h = 'ghost', p = 'puff', u = 'guard', o = 'moth', x = 'bomb', i = 'snowman', k = 'jelly', n = 'gift';
const q = 'penguin', d = 'mole', z = 'sleeper', f = 'frog';
const a = 'snail', c = 'cactus', r = 'raccoon', y = 'hare';

// Five islands of five stages; the fifth is always the boss.
export const LEVELS = [
  [[[w, w], [w, w, w]], [[w, w, b], [m, w, z]], [[b, x, w], [q, w, w], [w, w, x, b]], [[s, w, w], [u, w, d], [s, u, b, w]], [[w, m, w], ['cap']]],
  [[[w, h, q], [a, w, w, b]], [[s, r, b], [f, w, m]], [[w, x, h, w], [g, o, h], [u, x, b]], [[u, m, z], [h, q, y, w, x], [g, r]], [[s, o, h], ['yeti']]],
  [[[p, w, d], [c, p, w, b, p]], [[u, y, x], [f, o, p, q]], [[p, x, w, o, b], [u, g], [m, g, p, x]], [[g, h, x, b], [u, o, s], [u, g, p, x]], [[u, o, p], ['drake']]],
  [[[u, h, z, m], [o, p, d, x]], [[g, u, h], [x, p, o, b, h, p]], [[m, o, u], [g, u, h, x], [p, x, o, w, p, p]], [[u, m, h, o], [x, g, p], [u, g, h, p, x]], [[u, o], ['gloom']]],
  [[[i, w], [i, k, w]], [[n, a, q], [k, c, i]], [[i, n, h], [k, o, f], [i, x, k, d]], [[n, g, o], [i, i, k, x], [u, n, k, p, h]], [[i, k, n], ['nib']]],
  // The second story: two big islands where creatures come in crowds.
  [
    [[w, w, w, w, m, w, w, w], [w, m, b, w, w, m, b, w], [p, w, w, m, q, w, w, p]],
    [[m, w, f, w, m, w, y, w], [n, w, p, w, w, p, w, n, w], [r, m, w, b, b, w, m, w, a]],
    [[w, w, q, x, w, w, m, w], [p, p, w, y, w, f, w, p, w], [m, q, w, r, b, w, z, b, w, w]],
    [[n, w, w, m, w, a, w, w, n], [x, w, p, r, w, p, w, x, w], [y, m, f, w, w, m, q, w, w], [p, n, w, x, r, b, w, b, p, w]],
    [[w, m, w, w, y, w, m, w], [p, n, w, f, w, p, n, w, w], ['frogking', m, w, w, m]],
  ],
  [
    [[h, w, i, w, h, w, w, i], [w, k, w, h, d, w, k, w, w], [i, h, w, b, w, b, w, h, i]],
    [[k, w, z, w, k, w, w, d, w], [i, u, w, h, o, w, h, u, i], [d, k, x, w, n, w, x, k, d]],
    [[h, h, w, q, o, q, w, h, w], [i, w, k, c, w, c, k, w, i], [u, z, d, w, x, w, x, w, d, z]],
    [[w, h, i, k, o, k, i, h, w], [g, w, p, d, w, d, p, w, g], [u, h, o, x, w, n, x, h, u, w], [i, k, g, h, p, o, p, h, k, i]],
    [[h, w, k, w, i, w, k, w, h], [g, p, o, u, d, z, w, p, w, k], ['dreamer', h, w, w, h]],
  ],
  // The Clockwork Workshop: fewer creatures, one idea per level.
  [
    [[w, w, b, w, w], [b, m, x, m, b], [w, s, o, s, w, x]],
    [[m, w, w, s, s], [h, o, h, w, w, b], [u, m, o, m, x]],
    [[s, w, s, w], [b, w, m, w, b], [s, w, p, w, s]],
    [[w, m, s, w, m, s], [g, b, p, o, p, b, g], [u, g, h, x, h, g, u]],
    [[w, x, o, x, w], [u, p, z, p, u], ['nutcracker', w, w]],
  ],
  // The Moonlit Lagoon: a great event of the sea on every level.
  [
    [[w, k, w, w, k, w], [a, w, m, m, w, a], [k, p, w, w, p, k]],
    [[w, w, p, w, w, w], [m, w, x, x, w, m], [k, w, a, w, w, k]],
    [[k, w, w, w, k], [u, w, o, w, w, u], [f, w, p, w, k, w]],
    [[m, w, w, w, w, m], [a, k, o, w, k, a], [u, w, f, w, p, w, w]],
    [[w, k, w, w, k], [m, p, w, w, p, m], ['kraken', w, w]],
  ],
];

// The newcomers of each big island take the place of plain shadelings, wave by wave.
const NEWCOMERS = {
  25: [[1, 'gummy'], [2, 'gummy', 'gummy']], 26: [[0, 'ginger'], [2, 'ginger', 'ginger']], 27: [[0, 'gummy', 'ginger'], [2, 'gummy']],
  28: [[1, 'ginger', 'gummy'], [3, 'gummy', 'ginger']], 29: [[0, 'gummy'], [1, 'ginger', 'ginger'], [2, 'ginger']],
  30: [[0, 'bell'], [2, 'bell', 'bell']], 31: [[0, 'tease'], [2, 'tease']], 32: [[0, 'bell', 'tease'], [2, 'bell']],
  33: [[1, 'tease', 'bell'], [3, 'bell', 'tease']], 34: [[0, 'tease'], [1, 'bell', 'tease'], [2, 'bell']],
  35: [[0, 'mouse'], [1, 'mouse', 'mouse'], [2, 'mouse']], 36: [[0, 'jack'], [1, 'jack'], [2, 'jack', 'jack']],
  37: [[1, 'mouse'], [2, 'mouse']], 38: [[0, 'jack'], [1, 'mouse', 'jack'], [2, 'jack']], 39: [[0, 'mouse', 'jack'], [1, 'jack', 'mouse']],
};
for (const [id, waves] of Object.entries(NEWCOMERS)) {
  for (const [wave, ...types] of waves) {
    const list = LEVELS[Math.floor(id / 5)][id % 5][wave];
    for (const type of types) { const i = list.indexOf('wisp'); if (i < 0) list.push(type); else list[i] = type; }
  }
}

export const BOSS_OF = ['cap', 'yeti', 'drake', 'gloom', 'nib', 'frogking', 'dreamer', 'nutcracker', 'kraken'];
// The first five islands tell the original story; endless modes keep to them.
export const STORY_ISLANDS = 5;
export const FINALE = STORY_ISLANDS * 5 - 1;
// The island whose palette the creatures and props of a later one share.
export const lookOf = (chapter) => [0, 1, 2, 3, 4, 0, 1, 2, 4][chapter] ?? 0;
export const isCrowd = (chapter) => chapter >= STORY_ISLANDS;
export const ISLANDS = LEVELS.length;
export const LAST_LEVEL = ISLANDS * 5 - 1;

// The last island meets a fully grown fox, so it takes an extra step up.
// Where creatures come in crowds, each one is frailer and hits more softly.
export const stageScale = (chapter, stage) => ({
  hp: (1.1 + chapter * 0.72 + stage * 0.13 + (chapter >= 4 ? 0.9 : 0)) * (chapter === 7 ? 0.5 : chapter === 8 ? 0.95 : isCrowd(chapter) ? 0.8 - stage * 0.02 : 1),
  atk: (1.1 + chapter * 0.42 + stage * 0.07) * (chapter === 7 ? 0.3 : chapter === 8 ? 0.4 : isCrowd(chapter) ? 0.47 : 1),
});

export function endlessWave(n) {
  if (n % 5 === 0) return BOSS_OF[(n / 5 - 1) % STORY_ISLANDS];
  const pool = n < 3 ? [w, w, m] : n < 7 ? [w, b, s, m, h, x, u, i, q, z, a, c] : [w, b, s, g, m, h, p, u, o, x, i, k, 'gift', q, d, z, f, a, c, r, y];
  const count = Math.min(6, 2 + Math.floor(n / 2));
  return Array.from({ length: count }, () => pool[Math.floor(Math.random() * pool.length)]);
}

export const PERKS = [
  { id: 'claws', rarity: 'rare', stack: true, icon: 'claw', color: '#ff6a3a' },
  { id: 'coat', rarity: 'common', stack: true, icon: 'heart', color: '#ff5c8a' },
  { id: 'bounce', rarity: 'rare', icon: 'bounce', color: '#3fd8ff' },
  { id: 'minis', rarity: 'epic', icon: 'twins', color: '#ffc93a' },
  { id: 'trail', rarity: 'epic', icon: 'flame', color: '#ff8a1f' },
  { id: 'vamp', rarity: 'common', icon: 'drop', color: '#7dffb0' },
  { id: 'alchemy', rarity: 'epic', icon: 'flask', color: '#c58cff' },
  { id: 'chain', rarity: 'epic', icon: 'bolt', color: '#ffd426' },
  { id: 'boom', rarity: 'rare', icon: 'burst', color: '#ff5a2a' },
  { id: 'greed', rarity: 'common', icon: 'coin', color: '#ffd45a' },
  { id: 'star', rarity: 'rare', icon: 'star', color: '#8ab6ff' },
  { id: 'shield', rarity: 'common', icon: 'shield', color: '#6ff0ff' },
  { id: 'walls', rarity: 'rare', icon: 'wall', color: '#a8ff5a' },
  { id: 'giant', rarity: 'common', icon: 'paw', color: '#ffac6a' },
];

export function rollPerks(owned, n = 3) {
  const weight = { common: 10, rare: 7, epic: 4 };
  const pool = PERKS.filter((p) => p.stack || !owned.includes(p.id));
  const out = [];
  while (out.length < n && pool.length) {
    let roll = Math.random() * pool.reduce((a, p) => a + weight[p.rarity], 0);
    const i = pool.findIndex((p) => (roll -= weight[p.rarity]) <= 0);
    out.push(...pool.splice(Math.max(0, i), 1));
  }
  return out;
}

export const UPGRADES = ['power', 'hp', 'ult', 'luck'];
export { upgradePrice as upgradeCost, UPGRADE_LEVELS as UPGRADE_MAX } from './curves.js';
export const DAILY = [100, 150, 200, 300, 400, 500, 900];
// Whiskers that come on top of the coins, by day of the week.
export const DAILY_WHISKERS = { 6: 1 };
