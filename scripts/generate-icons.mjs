// Gera os PNGs do app (favicon, ícones do PWA e do iOS) a partir dos SVGs em public/.
// Uso: npm run icons   (precisa do Chromium do Playwright)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

// Usa o Playwright instalado no sistema (não é dependência do projeto).
const { chromium } = createRequire(import.meta.url)('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = (name) => readFileSync(join(root, 'public', name), 'utf8');

const jobs = [
  { src: 'favicon.svg', out: 'favicon-32.png', size: 32 },
  { src: 'icons/icon.svg', out: 'icons/icon-192.png', size: 192 },
  { src: 'icons/icon.svg', out: 'icons/icon-512.png', size: 512 },
  { src: 'icons/icon-maskable.svg', out: 'icons/icon-maskable-512.png', size: 512 },
  { src: 'icons/icon-maskable.svg', out: 'apple-touch-icon.png', size: 180 },
  // Ícone da barra de notificações (Android): silhueta branca em fundo transparente.
  { src: 'icons/badge.svg', out: 'icons/badge-96.png', size: 96 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const job of jobs) {
  await page.setViewportSize({ width: job.size, height: job.size });
  const markup = svg(job.src).replace('<svg ', `<svg width="${job.size}" height="${job.size}" `);
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  await page.locator('svg').screenshot({ path: join(root, 'public', job.out), omitBackground: true });
  console.log('gerado', job.out);
}
await browser.close();
