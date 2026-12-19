// Renders public/icon.svg to the PNG icons the app manifest and iPhone need. Run by hand when the
// icon changes: node scripts/make-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({ executablePath: findChrome() });
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png']]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  // The maskable and iPhone icons are cropped by the system, so the full square is filled.
  await page.setContent(`<style>html,body{margin:0;background:#121212}svg{width:${size}px;height:${size}px;display:block}</style>${svg.replace('rx="96"', 'rx="0"')}`);
  await page.screenshot({ path: new URL(`../public/${name}`, import.meta.url).pathname });
  await page.close();
}
await browser.close();
console.log('icons written');
