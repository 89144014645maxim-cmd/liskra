// The release for one's own web server: a small page, long-cached hashed files, everything
// pre-compressed, a service worker for offline play, server configs, all zipped.
//   npm run release            → release/liskra-server.zip
//   METRICA_ID=123 npm run release
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, extname } from 'node:path';
import { styleSheet, banner } from './shared.mjs';

const OUT = 'dist/server', PUBLIC = `${OUT}/public`;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${PUBLIC}/assets`, { recursive: true });

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
const assets = [];
function asset(name, data) {
  const ext = extname(name), file = `assets/${name.slice(0, -ext.length)}.${hash(data)}${ext}`;
  writeFileSync(`${PUBLIC}/${file}`, data);
  assets.push(file);
  return file;
}

// Fonts as files: the browser fetches only the alphabets it needs.
const css = styleSheet((name, path) => asset(name, readFileSync(path)).replace('assets/', ''));
const cssFile = asset('style.css', css);

// The scenery models change far less often than the code, so they are cached on their own.
const models = asset('models.js', `window.LISKRA_MODELS=${readFileSync('src/world/models.json', 'utf8')};`);
const splitModels = { name: 'split-models', setup(b) {
  b.onLoad({ filter: /world[\\/]models\.json$/ }, () => ({ contents: 'module.exports = window.LISKRA_MODELS;', loader: 'js' }));
} };
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none', plugins: [splitModels], define: { LISKRA_RELEASE: 'true' } });
const game = asset('game.js', banner + out.outputFiles[0].text);

// Voice clips keep their names inside a folder stamped with their contents.
const clips = readdirSync('voice').filter((f) => f.endsWith('.mp3')).sort();
const voiceHash = createHash('sha256');
for (const f of clips) voiceHash.update(f).update(readFileSync(`voice/${f}`));
const voiceDir = `voice-${voiceHash.digest('hex').slice(0, 10)}`;
cpSync('voice', `${PUBLIC}/${voiceDir}`, { recursive: true });

cpSync('marketing/icon-512.png', `${PUBLIC}/icon-512.png`);
cpSync('deploy/icon-192.png', `${PUBLIC}/icon-192.png`);
writeFileSync(`${PUBLIC}/manifest.webmanifest`, JSON.stringify({
  name: 'Лискра: Хранитель Света', short_name: 'Лискра', lang: 'ru', start_url: './', scope: './',
  display: 'fullscreen', orientation: 'portrait', background_color: '#120a2c', theme_color: '#120a2c',
  icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })),
}, null, 1));

const metrica = Number(process.env.METRICA_ID) || 0;
const html = readFileSync('src/template.html', 'utf8')
  .replace(/<meta name="claude:search"[^>]*>\n/, '<meta name="description" content="Мобильная 3D-игра: запускай пушистого лиса-искру, соединяй стихии и верни свет островам.">\n')
  .replace('<!--SDK-->', `<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n<link rel="preload" href="${game}" as="script">`)
  .replace('window.LISKRA_METRICA = 0;', `window.LISKRA_METRICA = ${metrica}; window.LISKRA_VOICE = '${voiceDir}/';`)
  .replace('<style>/*CSS*/</style>', `<link rel="stylesheet" href="${cssFile}">`)
  .replace('<script>/*JS*/</script>', `<script src="${models}"></script>\n<script src="${game}"></script>\n<script>if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));</script>`);
writeFileSync(`${PUBLIC}/index.html`, html);

const shell = ['./', 'manifest.webmanifest', 'icon-192.png', ...assets];
const sw = readFileSync('deploy/sw.js', 'utf8')
  .replace('__VERSION__', hash(html + shell.join()))
  .replace('__VOICE__', voiceDir)
  .replace('__SHELL__', JSON.stringify(shell));
writeFileSync(`${PUBLIC}/sw.js`, sw);

// Compress once at build time, so the server never has to.
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
let plain = 0, packed = 0;
for (const file of walk(PUBLIC)) {
  if (!/\.(html|js|css|webmanifest)$/.test(file)) continue;
  const data = readFileSync(file);
  const br = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
  writeFileSync(`${file}.br`, br);
  writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }));
  plain += data.length; packed += br.length;
}

cpSync('deploy/htaccess', `${PUBLIC}/.htaccess`);
for (const f of ['nginx.conf', 'Dockerfile']) cpSync(`deploy/${f}`, `${OUT}/${f}`);
cpSync('deploy/README.md', `${OUT}/README.md`);

mkdirSync('release', { recursive: true });
rmSync('release/liskra-server.zip', { force: true });
execFileSync('zip', ['-qr9', join(process.cwd(), 'release/liskra-server.zip'), '.'], { cwd: OUT });
console.log(`page ${(html.length / 1024).toFixed(1)} KB · first load ${(packed / 1024).toFixed(0)} KB brotli (${(plain / 1024).toFixed(0)} KB raw) · ${clips.length} voice clips`);
console.log(`release/liskra-server.zip ${(statSync('release/liskra-server.zip').size / 1048576).toFixed(1)} MB`);
