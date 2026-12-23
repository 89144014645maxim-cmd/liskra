// The numbers of the long progression, free of browser APIs so the pacing can be simulated
// (see tools/pacing.mjs). Sized for about two months at two hours a day.

// ---- constellations: 12 figures × 12 stars × 5 tiers = 720 small steps -----------------------
export const SKY_IDS = ['fox', 'bear', 'owl', 'cat', 'dragon', 'whale', 'rabbit', 'deer', 'wolf', 'phoenix', 'bee', 'unicorn'];
export const SKY_PER_LIGHT = {
  fox: ['dmg', 0.01], bear: ['hp', 0.012], owl: ['ult', 0.008], cat: ['coins', 0.01], dragon: ['react', 0.01], whale: ['regen', 0.0015],
  rabbit: ['combo', 0.006], deer: ['crit', 0.005], wolf: ['boss', 0.01], phoenix: ['guard', 0.005], bee: ['pet', 0.012], unicorn: ['dust', 0.005],
};
export const PER_TIER = 12;
export const TIERS = 5;
export const SKY_MAX = PER_TIER * TIERS;
export const LIGHTS_MAX = SKY_MAX * SKY_IDS.length;
// Every light costs a little more than the one before, whichever constellation it joins.
export const lightCost = (total) => Math.round(15 + 1.75 * total);

// ---- radiance forms: visible new effects on the fox ------------------------------------------
export const FORMS = [3, 12, 25, 45, 75, 115, 170, 240, 330, 440, 570, 720];
export const formOf = (lights) => FORMS.filter((n) => lights >= n).length;
export const FORM_BONUS = 0.05;

// ---- the star road ----------------------------------------------------------------------------
export const stageDust = (n) => 10 + Math.floor(n / 20);
export const stageCoins = (n) => Math.round(60 + n * 0.25);
export const stageXp = (n) => 20 + Math.floor(n / 20);
export const DOUBLE_WINS = 12;            // the first wins of each day give twice the stardust
export const cardsAt = (n) => (n % 10 === 0 ? 3 : n % 5 === 0 ? 2 : n <= 2 ? 1 : 0);

// ---- charms -----------------------------------------------------------------------------------
export const CHARM_STEPS = [1, 2, 3, 4, 5, 8, 10, 12, 15];   // copies to reach levels 2…10
export const CHARM_MAX = CHARM_STEPS.length + 1;
export const CHARM_COPIES = CHARM_STEPS.reduce((a, b) => a + b, 0);
export const RARITY = {
  common: { per: 0.02, price: 1, weight: 60, color: '#8ab6ff' },
  rare: { per: 0.03, price: 2, weight: 30, color: '#ffd45a' },
  epic: { per: 0.04, price: 3, weight: 10, color: '#ff6ad8' },
};
export const charmPrice = (level, rarity) => 100 * level * RARITY[rarity].price;
export const slotsAt = (lights) => (lights >= 120 ? 3 : lights >= 30 ? 2 : 1);

// ---- coin upgrades ------------------------------------------------------------------------------
export const UPGRADE_LEVELS = 50;
export const upgradePrice = (level) => Math.round((140 + 80 * level + 16 * level * level) / 10) * 10;
export const UPGRADE_STEP = { power: 0.03, hp: 8, ult: 0.025, luck: 0.03 };
export const rankNeed = (rank) => 60 + rank * 35;
export const RANKS = 120;

// ---- how strong a player at road stage n is expected to be --------------------------------------
export const expectedDust = (n) => 1.45 * (10 * n + (n * n) / 40);
export const lightsFor = (dust) => Math.min(LIGHTS_MAX, Math.floor((-15 + Math.sqrt(225 + 3.5 * dust)) / 1.75));
export function expected(n) {
  const lights = lightsFor(expectedDust(n)), each = lights / SKY_IDS.length;
  const form = formOf(lights);
  const up = Math.min(UPGRADE_LEVELS, n / 50);
  const rank = Math.min(RANKS, 5 + Math.sqrt(n) * 2);
  const charm = Math.min(1, n / 2800);
  const dmg = (1 + 0.01 * each) * (1 + 0.005 * each) * (1 + 0.6 * charm) * (1 + FORM_BONUS * form) * (1 + UPGRADE_STEP.power * up) * (1 + 0.005 * rank);
  const hp = (100 + UPGRADE_STEP.hp * up + 8 * Math.floor(rank / 5)) * (1 + 0.012 * each) * (1 + 0.3 * charm) * (1 + FORM_BONUS * form);
  return { lights, dmg, hp };
}
// Enemy strength follows the expected fox, a little harder the further the road goes.
export function roadScale(n) {
  const x = expected(n), ease = Math.min(n, 40);
  return { hp: (1.15 + 0.027 * ease) * x.dmg * (1 + (0.45 * n) / 3000), atk: (0.9 + 0.013 * ease) * (x.hp / 100) * (1 + (0.3 * n) / 3000) };
}
