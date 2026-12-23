// Every sound and the music are synthesised at runtime (see synth.js): no downloads and no
// licences to clear. Instruments are rendered once per note and then replayed from memory.
import { save } from './save.js';
import * as S from './synth.js';

let ctx = null, sfxBus = null, musicBus = null, reverb = null;
let muted = false, musicTimer = 0, step = 0, theme = 0, nextAt = 0, intense = false, layer = 0;
const cache = new Map();

function buf(key, make) {
  let b = cache.get(key);
  if (!b) {
    const data = make(ctx.sampleRate);
    b = ctx.createBuffer(1, data.length, ctx.sampleRate);
    b.getChannelData(0).set(data);
    cache.set(key, b);
  }
  return b;
}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -16;
  master.ratio.value = 4;
  // Roll off the top end: nothing in this game should ever sound sharp.
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 9000;
  master.connect(soft); soft.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.connect(master);
  reverb = ctx.createConvolver();
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.3, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < ch.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.3; ch[i] = low * (1 - i / ch.length) ** 3; }
  }
  reverb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.35;
  reverb.connect(wet); wet.connect(master);
  applyVolumes();
  startMusic();
  // Warm the cache for the sounds needed in the first seconds.
  setTimeout(() => ['mew', 'yip', 'wheee', 'ouch', 'squeak'].forEach((n) => buf(n, S.VOICES[n])), 300);
}

export function applyVolumes() {
  if (!ctx) return;
  sfxBus.gain.value = save.sound && !muted ? 0.75 : 0;
  musicBus.gain.value = save.music && !muted ? 0.3 : 0;
}

export function setMuted(m) {
  muted = m;
  applyVolumes();
  if (ctx) (m ? ctx.suspend() : ctx.resume()).catch(() => {});
}

function play(key, make, { vol = 1, rate = 1, at = 0, bus = sfxBus, verb = 0.12 } = {}) {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = buf(key, make);
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(g); g.connect(bus);
  if (verb) { const send = ctx.createGain(); send.gain.value = verb; g.connect(send); send.connect(reverb); }
  src.start(ctx.currentTime + at);
}

// Equal-tempered note relative to middle C, snapped to whole semitones so buffers are reused.
const hz = (n) => 261.63 * 2 ** (n / 12);
const inst = (name) => (n, opts) => play(`${name}${n}`, (sr) => S[name](sr, hz(n)), opts);
const marimba = inst('marimba'), kalimba = inst('kalimba'), chime = inst('chime'), pluck = inst('pluck'), bass = inst('bass');
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const step5 = (i) => PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];
const say = (name, opts = {}) => play(name, S.VOICES[name], { vol: 0.55, rate: 0.95 + Math.random() * 0.1, ...opts });
const bloop = (f, opts = {}, rise = 1.9) => play(`bub${f}_${rise}`, (sr) => S.bubble(sr, f, rise), opts);
const air = (sec, a, b, opts = {}) => play(`air${sec}_${a}_${b}`, (sr) => S.whoosh(sr, sec, a, b), opts);
const soft = (f, opts = {}) => play(`thud${f}`, (sr) => S.thud(sr, f), opts);
const crunchy = (sec, tone, opts = {}) => play(`crunch${sec}_${tone}`, (sr) => S.crunch(sr, sec, tone), opts);
const spring = (f, opts = {}) => play(`boing${f}`, (sr) => S.boing(sr, f), opts);

export const sfx = {
  tap() { bloop(520, { vol: 0.45 }); },
  stretch(p) { marimba(Math.round(-5 + p * 12), { vol: 0.16 }); },
  launch(p) {
    air(0.42, 350, 2600, { vol: 0.35 + p * 0.35 });
    spring(200, { vol: 0.25 });
    say(Math.random() < 0.5 ? 'wheee' : 'yip', { vol: 0.4 + p * 0.2 });
  },
  wall(c) { marimba(step5(c) - 12, { vol: 0.45 }); soft(150, { vol: 0.25 }); },
  // Each hit of a combo climbs the scale, so a long chain plays a tune.
  hit(c) {
    soft(130, { vol: 0.7 });
    marimba(step5(c), { vol: 0.6, verb: 0.25 });
    kalimba(step5(c) + 12, { vol: 0.25, at: 0.03, verb: 0.3 });
    layer = c;
  },
  crit() { soft(80, { vol: 1 }); crunchy(0.35, 0.18, { vol: 0.55 }); },
  pop() { bloop(330, { vol: 0.6 }, 2.6); crunchy(0.14, 0.5, { vol: 0.2 }); },
  coin(i = 0) { kalimba(19, { vol: 0.28, at: i * 0.06 }); kalimba(24, { vol: 0.28, at: i * 0.06 + 0.07, verb: 0.25 }); },
  fire() { air(0.62, 1400, 220, { vol: 0.65 }); crunchy(0.55, 0.22, { vol: 0.3, at: 0.08 }); },
  ice() { crunchy(0.24, 0.55, { vol: 0.3 }); [16, 19, 23, 28].forEach((n, i) => chime(n, { vol: 0.2, at: i * 0.045, verb: 0.6 })); },
  bolt() { [0, 0.05, 0.09].forEach((at, i) => bloop(900 - i * 180, { vol: 0.34, at }, 0.35)); crunchy(0.2, 0.5, { vol: 0.35 }); soft(100, { vol: 0.35, at: 0.04 }); },
  wind() { air(0.75, 260, 1500, { vol: 0.75 }); chime(9, { vol: 0.14, at: 0.15, verb: 0.7 }); chime(16, { vol: 0.12, at: 0.3, verb: 0.7 }); },
  reaction() {
    soft(70, { vol: 1 });
    air(0.7, 3000, 200, { vol: 0.55 });
    [0, 4, 7, 12, 16].forEach((n, i) => marimba(n, { vol: 0.45, at: 0.04 + i * 0.05, verb: 0.5 }));
    chime(24, { vol: 0.3, at: 0.3, verb: 0.8 });
  },
  orb() { [0, 4, 7, 12].forEach((n, i) => kalimba(n + 12, { vol: 0.3, at: i * 0.05, verb: 0.55 })); },
  hurt() { soft(100, { vol: 0.8 }); say('ouch', { vol: 0.6 }); },
  enemyShot() { bloop(240, { vol: 0.4 }, 0.55); say('gloop', { vol: 0.3 }); },
  ult() {
    air(1.5, 200, 4200, { vol: 0.6 });
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((n, i) => { kalimba(n, { vol: 0.35, at: i * 0.085, verb: 0.7 }); chime(n + 12, { vol: 0.14, at: i * 0.085 + 0.04, verb: 0.9 }); });
    say('cheer', { at: 0.75, vol: 0.7 });
  },
  perk() { [0, 7, 16].forEach((n, i) => kalimba(n + 7, { vol: 0.4, at: i * 0.08, verb: 0.5 })); },
  star(i) { chime(step5(5 + i * 2), { vol: 0.5, verb: 0.7 }); kalimba(step5(5 + i * 2), { vol: 0.3 }); },
  win() {
    [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [9, 0.54], [12, 0.66], [16, 0.82]].forEach(([n, at]) => { marimba(n, { vol: 0.55, at, verb: 0.35 }); kalimba(n + 12, { vol: 0.2, at, verb: 0.5 }); });
    [-12, -5, 0].forEach((n) => pluck(n, { vol: 0.4, at: 0.82 }));
    say('cheer', { at: 0.3 });
  },
  lose() { [7, 4, 2, -3].forEach((n, i) => kalimba(n, { vol: 0.45, at: i * 0.26, verb: 0.6 })); say('sigh', { at: 0.2, vol: 0.6 }); },
  talk(pitch) { say(`talk${Math.floor(Math.random() * 4)}`, { vol: 0.34, rate: (pitch / 420) * (0.92 + Math.random() * 0.18), verb: 0.05 }); },
  voice(name, vol = 0.5) { say(name, { vol }); },
  // Little cues: light returning, a fuse ticking down, a healing chime.
  mote() { play('mote', (sr) => S.chime(sr, 1318, 0.3), { vol: 0.14, rate: 0.9 + Math.random() * 0.35 }); },
  tick(n) { play('tick', (sr) => S.marimba(sr, 660, 0.25), { vol: 0.6, rate: n <= 1 ? 1.5 : 1.1 }); },
  heal() { play('heal', (sr) => S.chime(sr, 784, 0.8), { vol: 0.4 }); play('heal2', (sr) => S.chime(sr, 1175, 0.7), { vol: 0.3, at: 0.14 }); },
  boing(i = 0) { spring(230 + i * 20, { vol: 0.6 }); bloop(420, { vol: 0.25 }, 2.2); },
  crate() { crunchy(0.32, 0.2, { vol: 0.75 }); soft(170, { vol: 0.5 }); marimba(-8, { vol: 0.3, at: 0.02 }); },
  splash() { air(0.3, 2200, 500, { vol: 0.5 }); [0, 1, 2].forEach((i) => bloop(380 + i * 130, { vol: 0.35, at: i * 0.06 }, 2.4)); },
  explode() { soft(62, { vol: 1 }); air(0.6, 2600, 140, { vol: 0.8 }); crunchy(0.5, 0.15, { vol: 0.6, at: 0.03 }); },
  portal() { air(0.45, 250, 3200, { vol: 0.45 }); [0, 7, 14, 21].forEach((n, i) => chime(n, { vol: 0.18, at: i * 0.04, verb: 0.8 })); },
  chest() { [0, 1, 2].forEach((i) => soft(150 + i * 25, { vol: 0.45, at: i * 0.18 })); },
  reveal() { [0, 4, 7, 11, 12, 16, 19, 24].forEach((n, i) => chime(n + 7, { vol: 0.28, at: i * 0.06, verb: 0.8 })); air(0.8, 400, 3500, { vol: 0.35 }); },
  build(i = 0) { soft(120, { vol: 0.7 }); marimba(step5(i % 8), { vol: 0.6, verb: 0.3 }); crunchy(0.18, 0.25, { vol: 0.3 }); },
};

export function setMusicTheme(i, isIntense = false) { theme = i; intense = isIntense; layer = 0; }

// Little songs: a chord per bar and two 16-step melody phrases per theme (null = rest).
const _ = null;
const SONGS = [
  { bpm: 96, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]],               // grove: bright
    tune: [[12, _, 16, _, 19, _, 16, 14, 12, _, 9, _, 7, _, _, _], [9, _, 12, _, 14, 16, 14, _, 12, _, 9, 7, 9, _, _, _]] },
  { bpm: 82, chords: [[-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-5, -1, 2]],               // frost: music box
    tune: [[16, _, _, 19, _, _, 21, _, 19, _, 16, _, _, _, 14, _], [12, _, 14, _, 16, _, _, 19, _, _, 16, _, 12, _, _, _]] },
  { bpm: 108, chords: [[-3, 0, 4], [-5, -1, 2], [-7, -3, 0], [-8, -4, -1]],           // canyon: playful
    tune: [[9, _, 12, 14, _, 16, _, 14, 12, _, 14, _, 9, _, _, _], [16, _, 14, 12, _, 14, _, 12, 11, _, 12, _, 8, _, 9, _]] },
  { bpm: 104, chords: [[-3, 0, 4], [-7, -3, 0], [-10, -7, -3], [-8, -4, -1]],         // citadel: mysterious
    tune: [[21, _, _, 16, _, _, 19, _, 17, _, 16, _, 12, _, _, _], [14, _, 16, _, 17, _, 21, _, 20, _, _, 16, _, _, _, _]] },
  { bpm: 76, chords: [[0, 4, 7], [-7, -3, 0], [-3, 0, 4], [-5, -1, 2]],               // home: lullaby
    tune: [[12, _, _, 7, 9, _, 12, _, 16, _, _, 14, 12, _, _, _], [9, _, _, 12, 14, _, 12, _, 7, _, _, _, _, _, _, _]] },
  { bpm: 90, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]],               // quiet shore: winter bells
    tune: [[19, _, 19, _, 19, _, _, _, 19, _, 16, _, 12, _, 14, _], [17, _, 16, _, 14, _, 12, _, 16, _, _, 19, _, _, 24, _]] },
];
// Songs are listed with the home lullaby fifth, so the fifth island takes the last slot.
export const islandTheme = (chapter) => (chapter >= HOME_THEME ? chapter + 1 : chapter);
export const HOME_THEME = 4;

function startMusic() {
  clearInterval(musicTimer);
  nextAt = ctx.currentTime + 0.1;
  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || !save.music) return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    const song = SONGS[theme];
    const dt = 60 / (song.bpm * (intense ? 1.18 : 1)) / 2;
    while (nextAt < ctx.currentTime + 0.25) {
      const at = nextAt - ctx.currentTime, i = step % 16, bar = Math.floor(step / 8);
      const chord = song.chords[bar % 4];
      const out = { at, bus: musicBus, verb: 0.3 };
      // Ukulele strum: down on the beat, light up-strokes between.
      if (i % 8 === 0 || i % 8 === 3 || i % 8 === 6) chord.forEach((n, k) => pluck(n, { ...out, vol: i % 8 ? 0.2 : 0.34, at: at + k * 0.016 }));
      if (i % 4 === 0) bass(chord[0] - 12, { ...out, vol: 0.5, verb: 0 });
      const phrase = song.tune[Math.floor(step / 16) % 2];
      const n = phrase[i];
      // Every other pass the melody rests, so the loop can breathe.
      if (n !== null && Math.floor(step / 64) % 3 !== 2) (theme === 4 || theme === 1 || theme === 5 ? chime : marimba)(n, { ...out, vol: 0.34, verb: 0.45 });
      if (i % 2 === 1) play('shaker', S.shaker, { ...out, vol: i % 4 === 3 ? 0.22 : 0.12, verb: 0 });
      if (intense) {
        if (i % 4 === 0) play('kick', S.kick, { ...out, vol: 0.75, verb: 0 });
        if (i % 4 === 2) marimba(chord[1] - 12, { ...out, vol: 0.3 });
      }
      // Long combos add a sparkling arpeggio on top.
      if (layer >= 4) kalimba(chord[i % 3] + 12, { ...out, vol: Math.min(0.3, 0.08 + layer * 0.02) });
      if (i === 15) layer = Math.max(0, layer - 3);
      step++;
      nextAt += dt;
    }
  }, 80);
}

export function buzz(ms) {
  if (save.vibro && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(ms);
}
