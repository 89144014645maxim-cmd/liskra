// Spoken lines (Russian). Clips live next to the page in voice/<id>.mp3, are fetched when first
// needed and played through the game's audio graph; music steps back while somebody speaks.
// Recorded by tools/voice/; voiceClips.json lists what exists and how long each clip is.
import CLIPS from './voiceClips.json';
import { save } from './save.js';
import { getLang } from './i18n.js';
import { audioOut, duck } from './audio.js';

// A bark never cuts anything off; an announcement gives way to dialogue and narration.
const LEVEL = { bark: 0, call: 1, talk: 2 };
const KEEP = 48;
const cache = new Map();
let current = null;

export const voiced = (id) => !!save.voice && getLang() === 'ru' && id in CLIPS;

function load(id) {
  let p = cache.get(id);
  if (p) { cache.delete(id); cache.set(id, p); return p; }
  const out = audioOut();
  if (!out) return Promise.resolve(null);
  p = fetch(`${window.LISKRA_VOICE || 'voice/'}${id}.mp3`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
    // The callback form also works on older iOS.
    .then((data) => new Promise((ok, fail) => out.ctx.decodeAudioData(data, ok, fail)))
    .catch(() => { cache.delete(id); return null; });
  cache.set(id, p);
  if (cache.size > KEEP) cache.delete(cache.keys().next().value);
  return p;
}

export function preload(ids) {
  if (audioOut()) ids.filter(voiced).forEach(load);
}

export function stopVoice() {
  const was = current;
  current = null;
  if (!was) return;
  try { was.src?.stop(); } catch { /* already ended */ }
  duck(false);
}

/** Speaks a clip if it may; returns its length in seconds, or 0 when nothing will be heard. */
export function speak(id, { level = 'call', delay = 0, pan = 0, onEnd } = {}) {
  const out = audioOut();
  if (!out || !voiced(id)) return 0;
  const rank = LEVEL[level];
  if (current && (rank < current.rank || rank === LEVEL.bark)) return 0;
  stopVoice();
  const me = { rank, src: null };
  current = me;
  const done = () => {
    if (current !== me) return;
    current = null;
    duck(false);
    onEnd?.();
  };
  load(id).then((buffer) => {
    if (current !== me) return;
    if (!buffer) return done();
    const src = out.ctx.createBufferSource();
    src.buffer = buffer;
    if (pan && out.ctx.createStereoPanner) {
      const p = out.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      src.connect(p); p.connect(out.voiceBus);
    } else src.connect(out.voiceBus);
    src.onended = done;
    me.src = src;
    if (rank) duck(true);
    src.start(out.ctx.currentTime + delay);
  });
  return CLIPS[id];
}

/** One of several takes of the same moment, e.g. sayOne('fox_launch', 4). */
export const sayOne = (prefix, count, opts) => speak(`${prefix}_${Math.floor(Math.random() * count)}`, opts);
