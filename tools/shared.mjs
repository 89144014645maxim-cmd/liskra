// What every build needs: the fonts, the style sheet and the third-party licences.
import { readFileSync } from 'node:fs';

const RANGES = {
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212',
};
const FACES = [['rubik', 'Rubik', [500, 800]], ['unbounded', 'Unbounded', [900]]];

// `url(name, path)` says how a font file is referred to: inline data or a separate file.
export function styleSheet(url) {
  const fonts = [];
  for (const [pkg, family, weights] of FACES) {
    for (const w of weights) for (const [subset, range] of Object.entries(RANGES)) {
      const name = `${pkg}-${subset}-${w}-normal.woff2`;
      const src = url(name, `node_modules/@fontsource/${pkg}/files/${name}`);
      fonts.push(`@font-face{font-family:${family};font-weight:${w === 500 ? '400 500' : w === 800 ? '600 800' : 900};font-display:swap;src:url(${src}) format('woff2');unicode-range:${range}}`);
    }
  }
  return fonts.join('\n') + '\n' + readFileSync('src/ui/styles.css', 'utf8').replace(/\n\s*\n/g, '\n');
}

export const notices = [['three.js', 'node_modules/three/LICENSE'], ['Rubik font', 'node_modules/@fontsource/rubik/LICENSE'], ['Unbounded font', 'node_modules/@fontsource/unbounded/LICENSE'], ['KayKit scenery models', 'third_party/KayKit-LICENSE.txt']]
  .map(([name, file]) => `${name}\n${readFileSync(file, 'utf8')}`).join('\n\n');

export const banner = `/*!\n${notices.replaceAll('*/', '* /')}\n*/\n`;
