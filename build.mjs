// Bundles the game into one self-contained HTML per target platform.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';

const fonts = [];
const RANGES = {
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212',
};
for (const [pkg, family, weights] of [['rubik', 'Rubik', [500, 800]], ['unbounded', 'Unbounded', [900]]]) {
  for (const w of weights) for (const [subset, range] of Object.entries(RANGES)) {
    const data = readFileSync(`node_modules/@fontsource/${pkg}/files/${pkg}-${subset}-${w}-normal.woff2`).toString('base64');
    fonts.push(`@font-face{font-family:${family};font-weight:${w === 500 ? '400 500' : w === 800 ? '600 800' : 900};font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2');unicode-range:${range}}`);
  }
}
const css = fonts.join('\n') + readFileSync('src/ui/styles.css', 'utf8').replace(/\n\s*\n/g, '\n');
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none' });
// Third-party licences travel with every build.
const notices = [['three.js', 'node_modules/three/LICENSE'], ['Rubik font', 'node_modules/@fontsource/rubik/LICENSE'], ['Unbounded font', 'node_modules/@fontsource/unbounded/LICENSE'], ['KayKit scenery models', 'third_party/KayKit-LICENSE.txt']]
  .map(([name, file]) => `${name}\n${readFileSync(file, 'utf8')}`).join('\n\n');
const js = `/*!\n${notices.replaceAll('*/', '* /')}\n*/\n` + out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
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
