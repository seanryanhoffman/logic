// Browser smoke test of the built app: the main screens, a review, backup export and import,
// persistence across reloads, and working offline. Runs against `vite preview` of dist/.
// Set SCREENSHOTS=dir to also save screenshots (used at the end of each milestone).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const PORT = 4173;
const URL = `http://localhost:${PORT}/logic/`;
const shots = process.env.SCREENSHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const server = spawn(join('node_modules', '.bin', 'vite'), ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
let failed = false;
const errors = [];

function check(cond, what) {
  if (!cond) throw new Error(`Failed: ${what}`);
  console.log(`  ok  ${what}`);
}

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('preview server did not start');
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
}

function watch(page) {
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text()}`); });
}

const browser = await (async () => {
  await waitForServer();
  return chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox'] });
})();

try {
  const scale = shots ? 2 : 1;
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: scale, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page);

  console.log('home');
  await page.goto(URL);
  await page.getByRole('heading', { name: 'logic' }).waitFor();
  check((await page.getByTestId('due-count').textContent()) === '0', 'nothing is due on a fresh install');
  check(Number(await page.getByTestId('new-count').textContent()) > 0, 'new cards are available');
  check(await page.getByText('Getting started').isVisible(), 'the orientation course is listed');
  await shot(page, '1-home-desktop');

  console.log('session');
  await page.getByRole('button', { name: /Start today's session \(60 min\)/ }).click();
  const front = await page.getByTestId('card-front').textContent();
  check(Boolean(front?.trim()), 'a card is shown');
  check(await page.getByText('New', { exact: true }).isVisible(), 'it is marked as new');
  await page.getByRole('button', { name: 'Show answer' }).click();
  check(await page.getByTestId('card-back').isVisible(), 'the answer appears');
  check(await page.getByRole('button', { name: /Good/ }).isVisible(), 'rating buttons appear with intervals');
  await shot(page, '2-answer-desktop');
  await page.getByRole('button', { name: /Good/ }).click();
  await page.getByText(/1 done/).waitFor();
  check((await page.getByTestId('card-front').textContent()) !== front, 'the next card follows');
  await page.keyboard.press(' ');
  await page.keyboard.press('1');
  await page.getByText(/2 done/).waitFor();
  check(true, 'keyboard: space shows the answer, 1 rates Again');
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByText('2 reviews recorded on this device.').waitFor();
  check(true, 'two reviews were saved');

  console.log('persistence');
  await page.reload();
  await page.getByText('2 reviews recorded on this device.').waitFor();
  check(true, 'reviews survive a reload');

  console.log('backup export');
  await page.getByRole('button', { name: 'Settings & backup' }).click();
  await shot(page, '3-settings-desktop');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const file = await download.path();
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  check(backup.format === 'logic-backup' && backup.reviews.length === 2, 'the backup file holds both reviews');

  console.log('backup import on a fresh device');
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  const phone = await ctx2.newPage();
  watch(phone);
  await phone.goto(URL);
  await phone.getByRole('button', { name: 'Settings & backup' }).click();
  await phone.getByTestId('import-input').setInputFiles(file);
  await phone.getByText(/Imported: 2 new reviews added, 0 already here/).waitFor();
  check(true, 'import adds the reviews');
  await phone.getByTestId('import-input').setInputFiles(file);
  await phone.getByText(/Imported: 0 new reviews added, 2 already here/).waitFor();
  check(true, 'importing the same file again adds nothing');
  await phone.getByRole('button', { name: '← Home' }).click();
  await phone.getByText('2 reviews recorded on this device.').waitFor();
  await shot(phone, '4-home-phone');
  await phone.getByRole('button', { name: /Start today's session/ }).click();
  await phone.getByRole('button', { name: 'Show answer' }).click();
  await shot(phone, '5-answer-phone');

  console.log('offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'logic' }).waitFor({ timeout: 5000 });
  check(true, 'the app opens with the network off');
  await ctx.setOffline(false);

  const real = errors.filter((e) => !/net::ERR_INTERNET_DISCONNECTED/.test(e));
  check(real.length === 0, `no console errors${real.length ? ': ' + real.join(' | ') : ''}`);
} catch (e) {
  failed = true;
  console.error(e instanceof Error ? e.message : e);
  if (errors.length) console.error(errors.join('\n'));
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? 'Browser test failed.' : 'Browser test passed.');
process.exit(failed ? 1 : 0);
