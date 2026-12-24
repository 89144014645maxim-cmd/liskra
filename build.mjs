// Bundles the game into one self-contained HTML per target platform (portals and quick tests).
// The release for one's own server is built by tools/release.mjs.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { styleSheet, banner } from './tools/shared.mjs';

const css = styleSheet((name, path) => `data:font/woff2;base64,${readFileSync(path).toString('base64')}`);
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none' });
const js = banner + out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const template = readFileSync('src/template.html', 'utf8');

const targets = {
  web: '',
  yandex: '<script src="/sdk.js"></script>',
  crazygames: '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
};
for (const [name, sdk] of Object.entries(targets)) {
  const metrica = Number(process.env.METRICA_ID) || 0;
  const html = template.replace('LISKRA_METRICA = 0', `LISKRA_METRICA = ${metrica}`).replace('<!--SDK-->', () => sdk).replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
  mkdirSync(`dist/${name}`, { recursive: true });
  writeFileSync(`dist/${name}/index.html`, html);
  if (existsSync('voice')) cpSync('voice', `dist/${name}/voice`, { recursive: true });
  console.log(name, (html.length / 1024).toFixed(0) + ' KB');
}

// The website (docs/, served by GitHub Pages) plays the same web build.
mkdirSync('docs/play', { recursive: true });
writeFileSync('docs/play/index.html', readFileSync('dist/web/index.html'));
if (existsSync('voice')) cpSync('voice', 'docs/play/voice', { recursive: true });
