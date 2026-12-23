// Pure sample generators for soft, toy-like sounds. No DOM or WebAudio here, so the same
// code renders in the game and in the offline preview script.
const TAU = Math.PI * 2;

const buffer = (sr, sec) => new Float32Array(Math.ceil(sr * sec));
let seed = 1;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const att = (t, a) => (t < a ? Math.sin((t / a) * Math.PI / 2) : 1);

function normalize(out, peak = 0.9) {
  let max = 1e-6;
  for (const v of out) max = Math.max(max, Math.abs(v));
  const k = peak / max;
  // Short fade so no buffer ever ends with a click.
  const tail = Math.min(out.length, 600);
  for (let i = 0; i < out.length; i++) out[i] *= k * Math.min(1, (out.length - i) / tail);
  return out;
}

// Additive voice: [ratio, amplitude, decay seconds] per partial.
function partials(sr, sec, freq, list, attack = 0.004) {
  const out = buffer(sr, sec);
  for (const [ratio, amp, decay] of list) {
    const f = freq * ratio;
    if (f > sr * 0.4) continue;
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      out[i] += Math.sin(TAU * f * t) * amp * Math.exp(-t / decay) * att(t, attack);
    }
  }
  return out;
}

// Wooden mallet bar.
export function marimba(sr, f) {
  const out = partials(sr, 0.9, f, [[1, 1, 0.24], [3.93, 0.16, 0.05], [9.2, 0.03, 0.02], [0.5, 0.12, 0.18]]);
  let low = 0;
  for (let i = 0; i < sr * 0.02; i++) { low += (noise() - low) * 0.12; out[i] += low * 0.22 * (1 - i / (sr * 0.02)); }
  return normalize(out, 0.8);
}

// Thumb piano: warm, round, a little shimmer.
export function kalimba(sr, f) {
  return normalize(partials(sr, 1.3, f, [[1, 1, 0.42], [2.003, 0.22, 0.2], [3.01, 0.07, 0.09], [1.004, 0.3, 0.5], [5.4, 0.05, 0.025]], 0.006), 0.75);
}

// Celesta-like chime with only harmonic partials, so it never sounds like tin.
export function chime(sr, f) {
  return normalize(partials(sr, 1.6, f, [[1, 1, 0.55], [2, 0.3, 0.3], [4, 0.08, 0.12], [1.002, 0.35, 0.6]], 0.01), 0.7);
}

// Karplus-Strong nylon string (ukulele).
export function pluck(sr, f) {
  const out = buffer(sr, 1.1);
  const n = Math.max(2, Math.round(sr / f));
  const line = new Float32Array(n);
  let low = 0;
  for (let i = 0; i < n; i++) { low += (noise() - low) * 0.42; line[i] = low; }
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const a = line[p], b = line[(p + 1) % n];
    line[p] = (a + b) * 0.5 * 0.9958;
    out[i] = a * att(i / sr, 0.003);
    p = (p + 1) % n;
  }
  return normalize(out, 0.75);
}

export function bass(sr, f) {
  return normalize(partials(sr, 0.7, f, [[1, 1, 0.26], [2, 0.3, 0.12], [3, 0.08, 0.06]], 0.012), 0.8);
}

export function shaker(sr) {
  const out = buffer(sr, 0.11);
  let low = 0, low2 = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr, n = noise();
    low += (n - low) * 0.7; low2 += (low - low2) * 0.25;
    out[i] = (low - low2) * Math.sin(Math.min(1, t / 0.03) * Math.PI / 2) * Math.exp(-t / 0.028);
  }
  return normalize(out, 0.5);
}

export function kick(sr) {
  const out = buffer(sr, 0.3);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    ph += TAU * (48 + 80 * Math.exp(-t / 0.035)) / sr;
    out[i] = Math.sin(ph) * Math.exp(-t / 0.09) * att(t, 0.004);
  }
  return normalize(out, 0.9);
}

// Soft rising "bloop".
export function bubble(sr, f, rise = 1.9, sec = 0.16) {
  const out = buffer(sr, sec);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr, k = t / sec;
    ph += TAU * f * (1 + (rise - 1) * k * k) / sr;
    out[i] = Math.sin(ph) * att(t, 0.006) * (1 - k) ** 1.6;
  }
  return normalize(out, 0.8);
}

// Cartoon spring.
export function boing(sr, f = 220) {
  const out = buffer(sr, 0.55);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    const wob = Math.sin(TAU * 17 * t) * 0.34 * Math.exp(-t / 0.17);
    ph += TAU * f * (1 + 0.7 * (1 - Math.exp(-t / 0.05)) + wob) / sr;
    out[i] = (Math.sin(ph) + 0.28 * Math.sin(ph * 2) + 0.08 * Math.sin(ph * 3)) * Math.exp(-t / 0.16) * att(t, 0.006);
  }
  return normalize(out, 0.8);
}

// Padded impact: a round thump with a puff of air.
export function thud(sr, f = 130) {
  const out = buffer(sr, 0.24);
  let ph = 0, low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    ph += TAU * f * (0.55 + 0.75 * Math.exp(-t / 0.03)) / sr;
    low += (noise() - low) * 0.09;
    out[i] = Math.sin(ph) * Math.exp(-t / 0.07) * att(t, 0.003) + low * 1.3 * Math.exp(-t / 0.035);
  }
  return normalize(out, 0.9);
}

// Air movement: noise through a sweeping low-pass with a bell-shaped envelope.
export function whoosh(sr, sec = 0.5, from = 300, to = 2600) {
  const out = buffer(sr, sec);
  let a = 0, b = 0;
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length;
    const c = 1 - Math.exp(-TAU * (from * (to / from) ** k) / sr);
    a += (noise() - a) * c; b += (a - b) * c;
    out[i] = (b - b * b * b * 0.2) * Math.sin(Math.PI * k) ** 1.5;
  }
  return normalize(out, 0.7);
}

export function crunch(sr, sec = 0.3, tone = 0.3, grains = 26) {
  const out = buffer(sr, sec);
  for (let g = 0; g < grains; g++) {
    const start = Math.floor(((noise() + 1) / 2) ** 2 * out.length * 0.7);
    const len = Math.floor(sr * (0.006 + (noise() + 1) * 0.008));
    let low = 0;
    const amp = 1 - start / out.length;
    for (let i = 0; i < len && start + i < out.length; i++) {
      low += (noise() - low) * tone;
      out[start + i] += low * amp * Math.sin((i / len) * Math.PI);
    }
  }
  return normalize(out, 0.75);
}

// Formant voice: the fox, the creatures and the dialogue gibberish.
// pitch: [[time 0..1, Hz]...], vowels: [[time, F1, F2]...]
export function voice(sr, sec, pitch, vowels, { breath = 0.04, vibrato = 0, bright = 1.25, tremble = 0 } = {}) {
  const out = buffer(sr, sec);
  const lerpAt = (points, k, idx) => {
    if (k <= points[0][0]) return points[0][idx];
    for (let i = 1; i < points.length; i++) {
      if (k <= points[i][0]) {
        const [a, b] = [points[i - 1], points[i]];
        return a[idx] + (b[idx] - a[idx]) * ((k - a[0]) / (b[0] - a[0] || 1));
      }
    }
    return points[points.length - 1][idx];
  };
  const filters = [{ x1: 0, x2: 0, y1: 0, y2: 0, gain: 1 }, { x1: 0, x2: 0, y1: 0, y2: 0, gain: 0.6 }];
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr, k = i / out.length;
    const f0 = lerpAt(pitch, k, 1) * (1 + Math.sin(TAU * 7 * t) * vibrato);
    ph += TAU * f0 / sr;
    let src = 0;
    for (let h = 1; h <= 9 && h * f0 < sr * 0.35; h++) src += Math.sin(ph * h) / h ** bright;
    src += noise() * breath;
    let y = src * 0.16;
    filters.forEach((s, n) => {
      const fc = lerpAt(vowels, k, n + 1), w = TAU * fc / sr;
      const alpha = Math.sin(w) / (2 * (n ? 7 : 4.5));
      const a0 = 1 + alpha;
      const v = (alpha * src - alpha * s.x2 + 2 * Math.cos(w) * s.y1 - (1 - alpha) * s.y2) / a0;
      s.x2 = s.x1; s.x1 = src; s.y2 = s.y1; s.y1 = v;
      y += v * s.gain;
    });
    const env = att(t, 0.018) * Math.min(1, (sec - t) / (sec * 0.35));
    out[i] = y * env * (tremble ? 0.7 + 0.3 * Math.sin(TAU * tremble * t) : 1);
  }
  return normalize(out, 0.72);
}

const A = [850, 1350], I = [380, 2500], U = [400, 900], E = [520, 2000], O = [520, 1000];
const v = (at, f) => [at, ...f];

// Named character noises.
export const VOICES = {
  mew: (sr) => voice(sr, 0.34, [[0, 620], [0.35, 880], [1, 690]], [v(0, I), v(0.45, A), v(1, U)], { vibrato: 0.012 }),
  yip: (sr) => voice(sr, 0.17, [[0, 560], [0.5, 930], [1, 840]], [v(0, E), v(1, I)]),
  wheee: (sr) => voice(sr, 0.55, [[0, 560], [0.6, 980], [1, 900]], [v(0, U), v(0.3, I), v(1, I)], { vibrato: 0.03 }),
  ouch: (sr) => voice(sr, 0.3, [[0, 800], [0.25, 720], [1, 380]], [v(0, A), v(1, O)], { breath: 0.1 }),
  hehe: (sr) => {
    const one = voice(sr, 0.13, [[0, 720], [1, 830]], [v(0, E), v(1, I)], { breath: 0.14 });
    const two = voice(sr, 0.16, [[0, 800], [1, 940]], [v(0, E), v(1, I)], { breath: 0.14 });
    const out = buffer(sr, 0.36);
    out.set(one); out.set(two, Math.floor(sr * 0.17));
    return out;
  },
  sigh: (sr) => voice(sr, 0.6, [[0, 520], [1, 300]], [v(0, A), v(1, U)], { breath: 0.2 }),
  yawn: (sr) => voice(sr, 0.9, [[0, 420], [0.4, 640], [1, 300]], [v(0, U), v(0.4, A), v(1, U)], { breath: 0.12, vibrato: 0.015 }),
  cheer: (sr) => voice(sr, 0.42, [[0, 700], [0.4, 1050], [1, 960]], [v(0, E), v(0.5, A), v(1, I)], { vibrato: 0.035 }),
  squeak: (sr) => voice(sr, 0.14, [[0, 900], [0.4, 1250], [1, 700]], [v(0, I), v(1, E)]),
  gloop: (sr) => voice(sr, 0.26, [[0, 260], [0.4, 180], [1, 300]], [v(0, O), v(1, U)], { bright: 1.5 }),
  grumble: (sr) => voice(sr, 0.5, [[0, 150], [0.5, 190], [1, 120]], [v(0, O), v(1, U)], { bright: 1, tremble: 16, breath: 0.1 }),
  spooky: (sr) => voice(sr, 0.7, [[0, 340], [0.5, 480], [1, 320]], [v(0, U), v(1, O)], { vibrato: 0.06, bright: 1.7 }),
  hoo: (sr) => voice(sr, 0.3, [[0, 430], [0.2, 470], [1, 390]], [v(0, U), v(1, U)], { bright: 2, breath: 0.06 }),
  roar: (sr) => voice(sr, 0.8, [[0, 190], [0.3, 260], [1, 110]], [v(0, O), v(0.4, A), v(1, O)], { bright: 0.9, tremble: 24, breath: 0.25 }),
  achoo: (sr) => voice(sr, 0.3, [[0, 700], [0.25, 1100], [1, 420]], [v(0, A), v(0.5, U), v(1, U)], { breath: 0.45, bright: 1.6 }),
  snore: (sr) => voice(sr, 0.9, [[0, 190], [0.5, 250], [1, 170]], [v(0, O), v(1, U)], { breath: 0.3, bright: 2.2, tremble: 9 }),
  talk0: (sr) => voice(sr, 0.09, [[0, 400], [1, 430]], [v(0, A), v(1, A)]),
  talk1: (sr) => voice(sr, 0.08, [[0, 430], [1, 390]], [v(0, I), v(1, E)]),
  talk2: (sr) => voice(sr, 0.09, [[0, 380], [1, 420]], [v(0, O), v(1, U)]),
  talk3: (sr) => voice(sr, 0.085, [[0, 410], [1, 410]], [v(0, E), v(1, A)]),
};
