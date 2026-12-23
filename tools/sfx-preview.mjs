// Renders the new effects and island weather to WAV files for listening and level checks.
import { writeFileSync, mkdirSync } from 'node:fs';
import * as L from '../src/core/sfxlab.js';

const SR = 44100, out = process.argv[2] || 'sfx-preview';
mkdirSync(out, { recursive: true });
function wav(name, data) {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + data.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  writeFileSync(`${out}/${name}.wav`, b);
}
const report = (name, d, ms) => {
  let peak = 0, sum = 0, bad = 0;
  for (const v of d) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  console.log(name.padEnd(11), (d.length / SR).toFixed(2).padStart(5), 's  peak', peak.toFixed(2), ' rms', Math.sqrt(sum / d.length).toFixed(3), ' render', ms, 'ms', bad ? `BAD ${bad}` : '');
};
for (const name of ['smack', 'sub', 'blaze', 'howl', 'thunder', 'shards', 'steamBurst', 'zap', 'bossHorn', 'drumroll', 'riser']) {
  const t = performance.now(), d = L[name](SR);
  report(name, d, Math.round(performance.now() - t));
  wav(name, d);
}
for (let i = 0; i < 6; i++) {
  const t = performance.now(), d = L.ambience(SR, i);
  report(`weather${i}`, d, Math.round(performance.now() - t));
  // The seam: the jump from the last sample to the first against a typical step.
  let step = 0;
  for (let k = 1; k < d.length; k++) step = Math.max(step, Math.abs(d[k] - d[k - 1]));
  console.log('            seam', Math.abs(d[0] - d[d.length - 1]).toFixed(3), 'largest step', step.toFixed(3));
  wav(`weather${i}`, d);
}
