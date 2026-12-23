// Dev helper: drive the built game in headless Chromium and capture screenshots.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
export async function open(opts = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: opts.viewport || { width: 390, height: 844 }, deviceScaleFactor: opts.scale || 1, hasTouch: true, locale: opts.locale || 'ru-RU' });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|GL Driver/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + e.stack?.slice(0, 500)));
  await page.goto('file://' + process.cwd() + '/dist/web/index.html');
  return { browser, page, errors };
}
