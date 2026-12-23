export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeIn = (t) => t * t * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const backOut = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
export const elasticOut = (t) =>
  t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * TAU) / 3) + 1;

// Critically tunable spring: used for squash & stretch, ears, tail, UI pops.
export class Spring {
  constructor(value = 0, stiffness = 180, damping = 14) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.k = stiffness;
    this.d = damping;
  }
  kick(v) { this.v += v; }
  update(dt) {
    let left = Math.min(dt, 0.066);
    while (left > 0) {
      const h = Math.min(left, 1 / 120);
      this.v += ((this.target - this.x) * this.k - this.v * this.d) * h;
      this.x += this.v * h;
      left -= h;
    }
    return this.x;
  }
}

// Deterministic RNG for procedural scenery, so each biome looks the same every visit.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
