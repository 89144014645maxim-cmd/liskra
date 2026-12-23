// The big effects: weather of each island and layered sounds for elements and reactions.
// Pure sample generators like synth.js, so tools/sfx-preview.mjs can render them offline.
const TAU = Math.PI * 2;
const buffer = (sr, sec) => new Float32Array(Math.ceil(sr * sec));
let seed = 77;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const rnd = (a, b) => a + (noise() * 0.5 + 0.5) * (b - a);
const att = (t, a) => (t < a ? Math.sin((t / a) * Math.PI / 2) : 1);
const pole = (sr, hz) => 1 - Math.exp(-TAU * hz / sr);

function normalize(out, peak) {
  let max = 1e-6;
  for (const v of out) max = Math.max(max, Math.abs(v));
  const k = peak / max, tail = Math.min(out.length, 600);
  for (let i = 0; i < out.length; i++) out[i] *= k * Math.min(1, (out.length - i) / tail);
  return out;
}

// Noise through two one-pole filters; lo and hi may follow time.
function band(sr, sec, lo, hi, env) {
  const out = buffer(sr, sec);
  let a = 0, b = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr, n = noise();
    a += (n - a) * pole(sr, typeof hi === 'function' ? hi(t) : hi);
    b += (a - b) * pole(sr, typeof lo === 'function' ? lo(t) : lo);
    out[i] = (a - b) * env(t);
  }
  return out;
}

function mix(out, src, at = 0, gain = 1, sr = 0) {
  const from = Math.floor(at * sr);
  for (let i = 0; i < src.length && from + i < out.length; i++) out[from + i] += src[i] * gain;
  return out;
}

// A sine with a sweeping pitch.
function sweep(sr, sec, f0, f1, speed, decay, attack = 0.003) {
  const out = buffer(sr, sec);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / speed)) / sr;
    out[i] = Math.sin(ph) * Math.exp(-t / decay) * att(t, attack);
  }
  return out;
}

// Tiny wooden pops: fire, embers, breaking ice.
function crackle(sr, sec, count, lo, hi, decay, env = () => 1) {
  const out = buffer(sr, sec);
  for (let g = 0; g < count; g++) {
    const at = rnd(0, sec - 0.02), f = rnd(lo, hi), amp = rnd(0.2, 1) * env(at);
    const from = Math.floor(at * sr), n = Math.floor(sr * decay * 4);
    for (let i = 0; i < n && from + i < out.length; i++) out[from + i] += (Math.sin(TAU * f * i / sr) * 0.5 + noise() * 0.5) * amp * Math.exp(-i / sr / decay);
  }
  return out;
}

// The sharp little "contact" in front of every hit.
export function smack(sr) {
  return normalize(band(sr, 0.07, 900, 5200, (t) => att(t, 0.001) * Math.exp(-t / 0.012)), 0.8);
}

// Felt more than heard: the floor of a big hit.
export function sub(sr) {
  return normalize(sweep(sr, 0.7, 130, 38, 0.06, 0.22), 0.95);
}

export function blaze(sr) {
  const out = buffer(sr, 1.1);
  mix(out, band(sr, 1.1, 60, (t) => 300 + 2400 * Math.exp(-t / 0.22), (t) => att(t, 0.05) * Math.exp(-t / 0.33)), 0, 3, sr);
  mix(out, sweep(sr, 0.5, 190, 62, 0.08, 0.16, 0.02), 0, 0.7, sr);
  mix(out, crackle(sr, 1.1, 46, 500, 2600, 0.006, (t) => Math.exp(-t / 0.5)), 0, 0.5, sr);
  return normalize(out, 0.85);
}

export function howl(sr) {
  const out = buffer(sr, 1.4);
  const wob = (t) => 420 + 700 * Math.sin(Math.min(1, t / 1.4) * Math.PI) + 120 * Math.sin(TAU * 3.2 * t);
  mix(out, band(sr, 1.4, (t) => wob(t) * 0.7, (t) => wob(t) * 1.5, (t) => Math.sin(Math.PI * Math.min(1, t / 1.4)) ** 1.4), 0, 4, sr);
  mix(out, band(sr, 1.4, 120, 600, (t) => Math.sin(Math.PI * Math.min(1, t / 1.4))), 0, 1.6, sr);
  return normalize(out, 0.85);
}

export function thunder(sr) {
  const out = buffer(sr, 2.2);
  mix(out, band(sr, 0.18, 500, 6000, (t) => att(t, 0.002) * (Math.exp(-t / 0.02) + 0.6 * Math.exp(-((t - 0.055) ** 2) / 0.0002))), 0, 2.2, sr);
  const rolls = [rnd(0.2, 0.4), rnd(0.5, 0.7), rnd(0.9, 1.2)];
  const env = (t) => att(t, 0.015) * (Math.exp(-t / 0.3) + rolls.reduce((s, r, i) => s + (0.5 - i * 0.12) * Math.exp(-((t - r) ** 2) / 0.012), 0)) * Math.min(1, (2.2 - t) / 0.8);
  mix(out, band(sr, 2.2, 28, (t) => 90 + 700 * Math.exp(-t / 0.25), env), 0.02, 6, sr);
  return normalize(out, 0.95);
}

// Frost breaking: a burst of small glassy, soft-edged notes.
export function shards(sr) {
  const out = buffer(sr, 1.0);
  for (let g = 0; g < 26; g++) {
    const at = rnd(0, 0.28) ** 1.4, f = [1568, 1976, 2349, 2637, 3136][g % 5] * rnd(0.98, 1.02);
    mix(out, sweep(sr, 0.5, f * 1.02, f, 0.01, rnd(0.04, 0.16)), at, rnd(0.2, 0.7), sr);
  }
  mix(out, band(sr, 0.4, 2000, 7000, (t) => Math.exp(-t / 0.06)), 0, 0.8, sr);
  mix(out, crackle(sr, 0.5, 30, 1200, 4200, 0.004, (t) => 1 - t / 0.5), 0, 0.4, sr);
  return normalize(out, 0.75);
}

export function steamBurst(sr) {
  const out = buffer(sr, 1.3);
  mix(out, band(sr, 1.3, (t) => 700 + 900 * Math.exp(-t / 0.3), 7000, (t) => att(t, 0.04) * Math.exp(-t / 0.36)), 0, 1.6, sr);
  mix(out, sweep(sr, 0.8, 160, 42, 0.09, 0.2), 0, 0.9, sr);
  return normalize(out, 0.9);
}

export function zap(sr) {
  const out = buffer(sr, 0.9);
  let ph = 0, mod = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    mod += TAU * (46 + 90 * Math.exp(-t / 0.2)) / sr;
    ph += TAU * (320 + 900 * Math.exp(-t / 0.14) + 180 * Math.sin(mod)) / sr;
    out[i] = (Math.sin(ph) + 0.3 * Math.sin(ph * 2)) * att(t, 0.004) * Math.exp(-t / 0.22);
  }
  mix(out, crackle(sr, 0.7, 40, 1500, 5000, 0.003, (t) => 1 - t / 0.7), 0, 0.5, sr);
  return normalize(out, 0.7);
}

// Low horn and drums announcing a boss.
export function bossHorn(sr) {
  const out = buffer(sr, 2.6);
  const horn = (f, sec) => {
    const h = buffer(sr, sec);
    let ph = 0, low = 0;
    for (let i = 0; i < h.length; i++) {
      const t = i / sr;
      ph += TAU * f * (1 - 0.04 * Math.exp(-t / 0.08)) * (1 + 0.006 * Math.sin(TAU * 5.5 * t)) / sr;
      let s = 0;
      for (let n = 1; n <= 8; n++) s += Math.sin(ph * n) / n;
      low += (s - low) * pole(sr, 260 + 900 * att(t, 0.25));
      h[i] = low * att(t, 0.09) * Math.min(1, (sec - t) / 0.35);
    }
    return h;
  };
  mix(out, horn(98, 0.75), 0, 0.5, sr);
  mix(out, horn(73.4, 1.7), 0.8, 0.7, sr);
  mix(out, horn(110, 1.7), 0.8, 0.35, sr);
  for (const [at, g] of [[0, 0.8], [0.62, 0.5], [0.8, 1]]) mix(out, sweep(sr, 0.6, 150, 44, 0.04, 0.16), at, g, sr);
  return normalize(out, 0.9);
}

export function drumroll(sr) {
  const out = buffer(sr, 1.5);
  for (let t = 0, step = 0.085; t < 1.15; t += step, step = Math.max(0.038, step * 0.93)) {
    mix(out, band(sr, 0.1, 120, 1400, (x) => Math.exp(-x / 0.028)), t, 0.4 + t * 0.6, sr);
  }
  mix(out, sweep(sr, 0.35, 170, 60, 0.04, 0.12), 1.18, 1.2, sr);
  mix(out, band(sr, 0.35, 2500, 8000, (x) => Math.exp(-x / 0.12)), 1.18, 0.7, sr);
  return normalize(out, 0.85);
}

export function riser(sr) {
  const sec = 1.0;
  const out = buffer(sr, sec);
  mix(out, band(sr, sec, (t) => 100 + 1800 * (t / sec) ** 2, (t) => 500 + 6000 * (t / sec) ** 2, (t) => (t / sec) ** 2), 0, 1.5, sr);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length;
    ph += TAU * 180 * 2 ** (k * 2) / sr;
    out[i] += Math.sin(ph) * 0.18 * k * k;
  }
  return normalize(out, 0.7);
}

// ---- island weather: seamless loops ----------------------------------------------------------
const LOOP = 12;

function chirp(sr, out, at, f, gain) {
  for (let k = 0; k < 2 + Math.floor(rnd(0, 3)); k++) mix(out, sweep(sr, 0.11, f * rnd(0.75, 0.9), f * rnd(1.05, 1.3), 0.03, 0.045, 0.012), at + k * rnd(0.09, 0.15), gain, sr);
}
// Slowly breathing filtered noise. Whole numbers of cycles per loop keep the seam smooth.
const bed = (sr, lo, hi, cycles, depth, gain) => {
  const n = band(sr, LOOP + 1, lo, hi, (t) => 1 - depth + depth * (0.5 + 0.5 * Math.sin(TAU * cycles * t / LOOP)));
  for (let i = 0; i < n.length; i++) n[i] *= gain;
  return n;
};

const WEATHER = [
  // Mushroom grove: leaves and birds.
  (sr, out) => {
    mix(out, bed(sr, 250, 1500, 2, 0.6, 0.5));
    for (let i = 0; i < 9; i++) chirp(sr, out, rnd(0.3, LOOP - 1), rnd(2200, 3800), rnd(0.04, 0.11));
  },
  // Frozen island: a cold whistling wind.
  (sr, out) => {
    mix(out, bed(sr, 150, 700, 3, 0.75, 1.1));
    mix(out, band(sr, LOOP + 1, (t) => 820 + 160 * Math.sin(TAU * 2 * t / LOOP), (t) => 960 + 190 * Math.sin(TAU * 2 * t / LOOP), (t) => Math.max(0, Math.sin(TAU * 3 * t / LOOP)) ** 2), 0, 2.4);
  },
  // Volcano: rumbling ground, lava bubbles, embers.
  (sr, out) => {
    mix(out, bed(sr, 25, 140, 4, 0.5, 3.2));
    for (let i = 0; i < 22; i++) mix(out, sweep(sr, 0.16, rnd(90, 200), rnd(260, 420), 0.09, 0.05, 0.02), rnd(0, LOOP - 0.4), rnd(0.05, 0.2), sr);
    mix(out, crackle(sr, LOOP, 70, 600, 2400, 0.005), 0, 0.09, sr);
  },
  // Citadel: eerie air and thunder far away.
  (sr, out) => {
    mix(out, bed(sr, 90, 420, 2, 0.6, 1.2));
    mix(out, thunder(sr), 2.5, 0.12, sr);
    mix(out, thunder(sr), 8.2, 0.08, sr);
    mix(out, band(sr, LOOP + 1, 1300, 1500, (t) => Math.max(0, Math.sin(TAU * 2 * t / LOOP - 1)) ** 3), 0, 0.8);
  },
  // Home: a fireplace and crickets.
  (sr, out) => {
    mix(out, bed(sr, 60, 320, 5, 0.3, 0.8));
    mix(out, crackle(sr, LOOP, 90, 400, 2000, 0.005), 0, 0.14, sr);
    for (let at = 0.4; at < LOOP - 0.8; at += rnd(1.1, 2.2)) for (let k = 0; k < 4; k++) mix(out, sweep(sr, 0.035, 4300, 4300, 1, 0.015, 0.008), at + k * 0.055, 0.035, sr);
  },
  // Quiet shore: slow waves.
  (sr, out) => {
    for (const [at, g] of [[0, 1], [4, 0.8], [8, 0.95]]) mix(out, band(sr, 5, 90, (t) => 350 + 2100 * Math.sin(Math.PI * Math.min(1, t / 3.6)) ** 2, (t) => Math.sin(Math.PI * Math.min(1, t / 5)) ** 2.2), at, 1.6 * g, sr);
  },
];

export function ambience(sr, theme) {
  const raw = buffer(sr, LOOP + 1);
  seed = 101 + theme;
  WEATHER[theme](sr, raw);
  // Fold the last second over the first so the loop has no seam.
  const n = Math.floor(LOOP * sr), fade = Math.floor(sr);
  const out = raw.slice(0, n);
  for (let i = 0; i < fade && n + i < raw.length; i++) out[i] = out[i] * (i / fade) + raw[n + i] * (1 - i / fade);
  let max = 1e-6;
  for (const v of out) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] *= 0.6 / max;
  return out;
}
