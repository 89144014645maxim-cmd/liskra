// The star road: endless stages built from their number, so a stage is the same on every try.
import { seeded } from '../core/math.js';
import { BOSS_OF, STORY_ISLANDS } from './data.js';
import { roadScale, cardsAt } from './curves.js';

// When each creature first walks the road.
const ARRIVES = [['wisp', 1], ['bat', 1], ['shroom', 3], ['snail', 4], ['slime', 5], ['cactus', 7], ['raccoon', 11], ['hare', 16], ['ghost', 8], ['puff', 10], ['guard', 12], ['moth', 15], ['bomb', 18], ['penguin', 20], ['golem', 22], ['mole', 25], ['sleeper', 28], ['gift', 31], ['frog', 34], ['snowman', 37], ['jelly', 40]];
const LOCALS = [['wisp', 'slime', 'snail', 'sleeper'], ['bat', 'ghost', 'hare', 'penguin'], ['cactus', 'bomb', 'golem', 'mole'], ['raccoon', 'guard', 'moth', 'frog'], ['snowman', 'gift', 'jelly', 'hare']];
const AT_MOST = { raccoon: 1, hare: 1, cactus: 2, snail: 2, moth: 1, frog: 1, sleeper: 1, golem: 2, bomb: 2, guard: 2, gift: 2 };

export const MUTATORS = {
  tank: { dust: 1.4, hp: 1.35, color: '#c8a0ff' },
  swarm: { dust: 1.3, extra: 2, color: '#ff9a5a' },
  fury: { dust: 1.5, atk: 1.3, color: '#ff5a6a' },
  dusty: { dust: 1.6, color: '#8ae8ff' },
  rich: { dust: 1, coins: 2, color: '#ffd45a' },
  starfall: { dust: 1, event: 'starfall', color: '#ffe14a' },
  pinball: { dust: 1.1, event: 'pinball', color: '#6fe8ff' },
  goldrush: { dust: 1, event: 'goldrush', color: '#ffb52a' },
  giant: { dust: 1, event: 'giant', color: '#ff7ad9' },
};

export const islandOfStage = (n) => Math.floor((n - 1) / 10) % STORY_ISLANDS;
export const timeOfRoad = (n) => ['day', 'day', 'day', 'day', 'dusk', 'dusk', 'dusk', 'night', 'night', 'night'][(n - 1) % 10];

export function roadStage(n) {
  const r = seeded((n * 7919 + 13) % 100000 + 1);
  const one = (list) => list[Math.floor(r() * list.length)];
  const island = islandOfStage(n);
  const boss = n % 10 === 0 ? BOSS_OF[(n / 10 - 1) % STORY_ISLANDS] : null;
  const mutator = !boss && n >= 6 && r() < 0.55 ? one(Object.keys(MUTATORS)) : null;
  const known = ARRIVES.filter(([, at]) => n >= at).map(([type]) => type);
  const pool = [...known, ...LOCALS[island].filter((type) => known.includes(type))];
  const wave = (size) => {
    const out = [];
    for (let guard = 0; out.length < size && guard < 60; guard++) {
      const type = one(pool);
      if (out.filter((x) => x === type).length < (AT_MOST[type] || 3)) out.push(type);
    }
    return out;
  };
  const size = Math.min(5, 2 + Math.floor(n / 25));
  const extra = MUTATORS[mutator]?.extra || 0;
  const count = n < 8 || boss ? 2 : 3;
  const waves = Array.from({ length: count }, (_, i) => (boss && i === count - 1 ? [boss] : wave(Math.min(6, size + extra + (i === 2 ? 1 : 0)))));
  // Every fifth stage hides an elite in its last wave.
  const elite = !boss && n % 5 === 0 ? waves[count - 1][0] : null;
  return { n, island, time: timeOfRoad(n), waves, boss, elite, mutator, scale: roadScale(n), cards: cardsAt(n) };
}
