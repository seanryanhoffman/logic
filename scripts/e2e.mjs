// Browser smoke test of the built app: the main screens, a review, backup export and import,
// persistence across reloads, and working offline. Runs against `vite preview` of dist/.
// Set SCREENSHOTS=dir to also save screenshots (used at the end of each milestone).
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { findChrome } from './find-chrome.mjs';

const PORT = 4173;
const URL = `http://localhost:${PORT}/logic/`;
const shots = process.env.SCREENSHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const server = spawn(join('node_modules', '.bin', 'vite'), ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
let serverSaid = '';
server.stderr.on('data', (d) => { serverSaid += d; });
const AT_ONCE = 3;
const output = new AsyncLocalStorage();
const say = (line) => output.getStore()?.push(line) ?? console.log(line);
let failed = false;
const errors = [];

function check(cond, what) {
  if (!cond) throw new Error(`Failed: ${what}`);
  say(`  ok  ${what}`);
}
/** What's on the page follows a moment after a tap, on a slow machine a long one: ask until it's true. */
async function soon(fn, what) {
  let was;
  for (const end = Date.now() + 10_000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if ((was = await fn())) break;
  check(was, what);
}

async function waitForServer() {
  for (let i = 0; i < 300 && server.exitCode === null; i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`preview server did not start\n${serverSaid}`);
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
}

function watch(page) {
  const lines = output.getStore();
  if (lines) {
    (lines.pages ??= []).push(page);
    page.on('requestfailed', (r) => { (page.lost ??= []).push(`${r.url()} ${r.failure()?.errorText}`); });
  }
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text()}`); });
}

// A fresh phone whose log already holds a review (two days ago, rated Easy) of every bundled card
// except `unseen`, so a session starts straight at the cards under test.
// A `!` line in src/content.ts keeps an unfinished course out of the app.
const isDraft = (id) => readFileSync('src/content.ts', 'utf8').includes(`!../content/${id}/`);
const COURSE_FILES = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory() && !isDraft(d.name)).map((d) => join('content', d.name, 'course.json'));
const courseCards = () => COURSE_FILES.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).decks.flatMap((d) => d.cards));

/** What a section's pages show when it fails: on GitHub's machines there's no other way to see it. */
async function lookAt(page) {
  const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('(no answer)'), 5000))]).catch((e) => `(${e.message.split('\n')[0]})`);
  const seen = await soon(page.evaluate(() => `${location.href} ${document.readyState}, service worker ${navigator.serviceWorker.controller?.state ?? 'none'}\n${document.body.innerText.slice(0, 700)}`));
  return [`The page shows: ${seen}`, ...(page.lost ?? []).slice(-12).map((x) => `  not loaded: ${x}`)];
}

/** A phone on which every card but `unseen` was studied two days ago; the `due` ones are due again. */
async function seededPhone(name, unseen, scale, due = []) {
  const ids = courseCards().map((k) => k.id);
  const keep = (id) => !unseen.some((u) => (u.endsWith('/') ? id.startsWith(u) : id === u));
  const at = Date.now() - 2 * 86400e3;
  const reviews = ids.filter(keep).map((cardId) => ({ id: `seed-${cardId}`, cardId, rating: due.includes(cardId) ? 1 : 4, reviewedAt: at, durationMs: 5000, deviceId: 'seed', scheduler: 'fsrs-7' }));
  const file = join(tmpdir(), `logic-e2e-${name}.json`);
  writeFileSync(file, JSON.stringify({ format: 'logic-backup', version: 1, exportedAt: new Date().toISOString(), deviceId: 'seed', settings: { newCardsPerDay: 20, sessionMinutes: 60 }, reviews }));
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  const p = await c.newPage();
  watch(p);
  await p.goto(URL);
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await p.getByTestId('import-input').setInputFiles(file);
  await p.getByText(/Imported:/).waitFor();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  return { c, p };
}

async function rateGood(p, done) {
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByText(new RegExp(`^${done} done`)).waitFor();
}

const browser = await (async () => {
  await waitForServer();
  return chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
})();

const scale = shots ? 2 : 1;

// Independent sections, run a few at a time. Each prints its results together when it ends.
// ONLY=word runs just the sections whose name contains it.
const sections = [];
const section = (name, run) => sections.push({ name, run });

section('a file that doesn’t load', async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, serviceWorkers: 'block' });
  const p = await c.newPage();
  let lose = 1;
  await p.route(/assets\/course-/, (r) => (lose > 0 && lose-- ? r.abort() : r.continue()));
  await p.goto(URL);
  await p.getByRole('heading', { name: 'Today' }).waitFor();
  check(true, 'the app tries again when one of its files is cut off');
  lose = Infinity;
  await p.reload();
  await p.getByText(/A part of the app didn’t load/).waitFor();
  check(true, 'and says so when that doesn’t help');
  lose = 0;
  await p.getByRole('link', { name: 'try again' }).click();
  await p.getByRole('heading', { name: 'Today' }).waitFor();
  check(true, 'and can be started again from there');
  await c.close();
});

section('main path', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: scale, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page);

  say('home');
  await page.goto(URL);
  await page.getByRole('heading', { name: 'Today' }).waitFor();
  await soon(async () => (await page.getByTestId('due-count').textContent()) === '0', 'nothing is due on a fresh install');
  await soon(async () => Number(await page.getByTestId('new-count').textContent()) > 0, 'new cards are available');
  await soon(async () => await page.getByText('Getting started').isVisible(), 'the orientation course is listed');
  await shot(page, '1-home-desktop');

  say('session');
  await page.getByRole('button', { name: /Start today's session \(60 min\)/ }).click();
  const front = await page.getByTestId('card-front').textContent();
  check(Boolean(front?.trim()), 'a card is shown');
  await soon(async () => await page.getByText('New', { exact: true }).isVisible(), 'it is marked as new');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await soon(async () => await page.getByTestId('card-back').isVisible(), 'the answer appears');
  await soon(async () => await page.getByRole('button', { name: /Good/ }).isVisible(), 'rating buttons appear with intervals');
  await shot(page, '2-answer-desktop');
  await page.getByRole('button', { name: /Good/ }).click();
  await page.getByText(/1 done/).waitFor();
  // The computer-skills side lane is mixed into the main course from day one, lesson first.
  await page.getByTestId('lesson').waitFor();
  await soon(async () => await page.getByRole('heading', { name: 'Files and folders' }).isVisible(), 'the side lane starts in the first session, with its lesson');
  await page.getByRole('button', { name: 'Start practice' }).click();
  await soon(async () => (await page.getByTestId('card-front').textContent()) !== front, 'the next card follows');
  await page.keyboard.press(' ');
  await page.keyboard.press('1');
  await page.getByText(/2 done/).waitFor();
  check(true, 'keyboard: space shows the answer, 1 rates Again');
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByText('2 reviews recorded on this device.').waitFor();
  check(true, 'two reviews were saved');

  say('persistence');
  await page.reload();
  await page.getByText('2 reviews recorded on this device.').waitFor();
  check(true, 'reviews survive a reload');

  say('progress');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Progress' }).click();
  await page.getByRole('heading', { name: 'Progress' }).waitFor();
  await soon(async () => (await page.getByTestId('cards-started').textContent()) === '2', 'progress counts the two cards studied');
  await soon(async () => (await page.getByTestId('retention').textContent()) === '–', 'retention waits for real reviews (first sights don\'t count)');
  await soon(async () => /done about/.test(await page.getByTestId('progress-fol').textContent()), 'each course has a projected finish date');
  await soon(async () => !(await page.getByText(/streak/i).count()), 'no streaks');

  say('backup export');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await soon(async () => await page.getByTestId('sync-off').isVisible(), 'sync says plainly that it is switched off');
  await shot(page, '3-settings-desktop');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const file = await download.path();
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  check(backup.format === 'logic-backup' && backup.reviews.length === 2, 'the backup file holds both reviews');

  say('backup import on a fresh device');
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  const phone = await ctx2.newPage();
  watch(phone);
  await phone.goto(URL);
  await phone.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await phone.getByTestId('import-input').setInputFiles(file);
  await phone.getByText(/Imported: 2 new reviews added, 0 already here/).waitFor();
  check(true, 'import adds the reviews');
  await phone.getByTestId('import-input').setInputFiles(file);
  await phone.getByText(/Imported: 0 new reviews added, 2 already here/).waitFor();
  check(true, 'importing the same file again adds nothing');
  await phone.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await phone.getByText('2 reviews recorded on this device.').waitFor();
  await shot(phone, '4-home-phone');
  await phone.getByRole('button', { name: /Start today's session/ }).click();
  await phone.getByRole('button', { name: 'Show answer' }).click();
  await shot(phone, '5-answer-phone');
  await phone.getByRole('button', { name: 'End session' }).click();

  say('logic lab (phone)');
  await phone.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  const sentence = phone.getByTestId('sentence-input');
  await sentence.click();
  await phone.keyboard.type('P -> Q');
  await soon(async () => (await sentence.inputValue()) === 'P → Q', 'typed shortcuts turn into symbols');
  await soon(async () => (await phone.getByTestId('classification').textContent()).startsWith('Contingent'), 'a sentence is classified');
  await soon(async () => (await phone.locator('[data-testid=truth-table] tbody tr').count()) === 4, 'its truth table has four rows');
  await sentence.fill('');
  await phone.keyboard.type('P ');
  await phone.getByRole('toolbar', { name: 'Logic symbols' }).getByRole('button', { name: '∨', exact: true }).click();
  await phone.keyboard.type(' ~P');
  await soon(async () => (await sentence.inputValue()) === 'P ∨ ¬P', 'the symbol bar inserts at the cursor');
  await soon(async () => (await phone.getByTestId('classification').textContent()).startsWith('A tautology'), 'a tautology is recognised');
  await shot(phone, '6-lab-sentence-phone');

  await phone.getByRole('tab', { name: 'Argument' }).click();
  await phone.getByLabel('Premise 1').fill('\\Ex F(x)');
  await phone.getByLabel('Conclusion').fill('\\Ax F(x)');
  await phone.getByRole('button', { name: 'Test validity' }).click();
  const verdict = await phone.getByTestId('verdict').textContent();
  check(verdict.startsWith('Invalid') && verdict.includes('Domain: 1, 2'), 'an invalid FOL argument gets a counter-model');
  await shot(phone, '7-lab-argument-phone');
  await phone.getByLabel('Premise 1').fill('P & Q');
  await phone.getByLabel('Conclusion').fill('Q & P');
  await phone.getByRole('button', { name: 'Test validity' }).click();
  await soon(async () => (await phone.getByTestId('verdict').textContent()).startsWith('Valid'), 'a valid TFL argument is confirmed');

  await phone.getByRole('button', { name: 'Prove it' }).click();
  await soon(async () => (await phone.getByLabel('Line 1 formula').inputValue()) === 'P ∧ Q', 'the proof starts from the premises');
  await phone.getByRole('button', { name: '+ Line' }).click();
  await phone.getByLabel('Line 2 formula').fill('Q');
  await phone.getByLabel('Line 2 rule').click();
  await phone.getByRole('toolbar', { name: 'Rules' }).getByRole('button', { name: '∧E', exact: true }).click();
  await phone.keyboard.type('1');
  await soon(async () => (await phone.getByLabel('Line 2 rule').inputValue()) === '∧E 1', 'the rule bar fills in the rule');
  await phone.getByRole('button', { name: '+ Line' }).click();
  await phone.getByLabel('Line 3 formula').fill('P');
  await phone.getByLabel('Line 3 rule').fill('&E 1');
  await phone.getByRole('button', { name: '+ Line' }).click();
  await phone.getByLabel('Line 4 formula').fill('Q & P');
  await phone.getByLabel('Line 4 rule').fill('&I 2, 3');
  await phone.getByRole('button', { name: 'Check proof' }).click();
  await soon(async () => (await phone.getByTestId('proof-status').textContent()).startsWith('Proof complete'), 'a correct proof is accepted');
  await shot(phone, '8-lab-proof-phone');
  await phone.getByLabel('Line 2 formula').fill('R');
  await phone.getByRole('button', { name: 'Check proof' }).click();
  await soon(async () => await phone.getByTestId('proof-line-2').evaluate((el) => el.classList.contains('bad')), 'a wrong step is flagged on its line');
  await soon(async () => !(await phone.getByTestId('proof-status').textContent()).startsWith('Proof complete'), 'the proof is no longer complete');
  await shot(phone, '9-lab-proof-mistake-phone');

  say('lojban lab (phone)');
  await phone.getByRole('tab', { name: 'Lojban' }).click();
  const jbo = phone.getByTestId('lojban-input');
  const jboVerdict = phone.getByTestId('lojban-verdict');
  await jbo.fill('.ui mi dunda lo cukta poi xunre ku lo cmalu nixli');
  await jboVerdict.getByText('Grammatical.', { exact: true }).waitFor({ timeout: 30_000 });
  const jboView = phone.getByTestId('lojban-view');
  await soon(async () => (await jboView.locator('.meaning').first().textContent()).startsWith('mi1 [donor] gives/donates gift/present lo cukta poi xunre ku2'), 'a Lojban sentence reads as its definition with the words in place');
  await soon(async () => await phone.getByText('This checks grammar, not meaning.').isVisible(), 'the page says it checks grammar, not meaning');
  await phone.getByRole('group', { name: 'Words' }).getByRole('button', { name: /dunda/ }).click();
  await soon(async () => (await phone.getByTestId('word-card').textContent()).includes('root word'), 'tapping a word shows its dictionary entry');
  await shot(phone, '30-lojban-phone');
  await jbo.fill('mi klana lo zarci');
  await soon(async () => (await phone.getByTestId('lojban-unknown').textContent()).includes('klama'), 'a word that isn\'t in the dictionary gets near matches');
  await jbo.fill('mi citka lo plise je lo badna');
  await jboVerdict.getByText('Not grammatical yet.').waitFor();
  await phone.getByRole('button', { name: 'Use mi citka lo plise .e lo badna' }).waitFor();
  await shot(phone, '31-lojban-mistake-phone');
  await phone.getByRole('button', { name: 'Use mi citka lo plise .e lo badna' }).click();
  await jboVerdict.getByText('Grammatical.', { exact: true }).waitFor();
  check(true, 'a mistake is located, and a suggested fix parses');







  say('offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'Today' }).waitFor({ timeout: 5000 });
  check(true, 'the app opens with the network off');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await page.getByRole('tab', { name: 'Lojban' }).click();
  await page.getByTestId('lojban-input').fill('mi klama lo zarci');
  await page.getByTestId('lojban-verdict').getByText('Grammatical.', { exact: true }).waitFor({ timeout: 15_000 });
  check(true, 'Lojban is checked with the network off');
  await ctx.setOffline(false);
});

section('course 1 cards (phone)', async () => {
  const { c, p } = await seededPhone('cards', [
    'fol/negation-conjunction/barcelona', 'fol/characteristic-tables/not', 'fol/validity-by-table/modus-ponens',
    'fol/conditional-subproofs/r-if-e', 'fol/conditional-subproofs/affirm', 'fol/biconditional/iff-mp',
  ], scale);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  await soon(async () => (await p.getByTestId('card-front').textContent()) === 'Mary is not in Barcelona.', 'a symbolize card comes first');
  await p.getByTestId('symbolize-input').click();
  await p.keyboard.type('P');
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await p.getByText(/aren't in the key|isn't in the key/).waitFor();
  await soon(async () => !(await p.getByRole('button', { name: /Good/ }).isVisible()), 'a letter outside the key is refused without counting');
  await p.getByTestId('symbolize-input').fill('');
  await p.getByTestId('symbolize-input').click();
  await p.keyboard.type('~B');
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'a right symbolization is marked right');
  await soon(async () => !(await p.getByRole('button', { name: /Again/ }).isVisible()), 'a right answer can\'t be rated Again');
  await shot(p, '10-symbolize-phone');
  await rateGood(p, 1);

  await p.getByLabel('Row 1, column 1').click();
  await p.getByLabel('Row 1, column 1').click();
  await p.getByLabel('Row 2, column 1').click();
  await p.getByRole('button', { name: 'Check table' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'a filled-in truth table is graded');
  await shot(p, '11-truthtable-phone');
  await rateGood(p, 2);

  await p.getByRole('group', { name: 'Choices' }).getByRole('button', { name: 'Invalid' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Not quite'), 'a wrong validity verdict is marked wrong');
  await soon(async () => (await p.locator('button.rate').count()) === 1, 'a wrong answer can only be rated Again');
  await shot(p, '12-validity-phone');
  await p.getByRole('button', { name: /Again/ }).click();
  await p.getByText(/^3 done/).waitFor();

  await soon(async () => (await p.getByTestId('card-front').textContent()) === 'Which rule justifies line 4?', 'a name-the-rule card follows');
  await p.getByRole('group', { name: 'Choices' }).getByRole('button', { name: '→E', exact: true }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'naming the rule is graded');
  await rateGood(p, 4);

  await p.getByRole('button', { name: /^Line 3: P/ }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'tapping the wrong line of a proof is graded');
  await shot(p, '13-fixproof-phone');
  await rateGood(p, 5);

  await soon(async () => (await p.getByTestId('card-front').textContent()).startsWith('Prove'), 'a proof card follows');
  await soon(async () => (await p.getByLabel('Line 2 formula').inputValue()) === 'Q', 'it starts from the premises');
  await p.getByRole('button', { name: '+ Line' }).click();
  await p.getByLabel('Line 3 formula').fill('P');
  await p.getByLabel('Line 3 rule').fill('<->E 1, 2');
  await p.getByRole('button', { name: 'Check proof' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'a finished proof is marked right');
  await shot(p, '14-proof-phone');
  await rateGood(p, 6);
  await p.getByRole('button', { name: 'End session' }).click();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Progress' }).click();
  const proofCards = courseCards().filter((k) => k.kind === 'proof').length;
  await soon(async () => Number(await p.getByTestId('proofs').textContent()) === proofCards, 'solved proofs (the seeded ones and the one just written) show on the progress page');
  await shot(p, '18-progress-phone');
  await c.close();
});

section('a sandbox task (phone)', async () => {
  const { c, p } = await seededPhone('task', ['skills/making-things/do-mkdir'], scale);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  await p.getByText('Sandbox ready').waitFor({ timeout: 90_000 });
  check(true, 'the sandbox boots in the browser');
  const check1 = p.getByRole('button', { name: 'Check' });
  await check1.click();
  await p.getByTestId('task-message').getByText(/no folder called photos/).waitFor();
  check(true, 'Check explains what is missing on an untouched sandbox');
  await p.getByTestId('terminal').click();
  await p.keyboard.type('mkdir photos\n');
  await p.locator('.xterm-rows').getByText('mkdir photos').waitFor();
  await p.getByRole('button', { name: 'Reset' }).click();
  await p.locator('.xterm-rows').getByText('mkdir photos').waitFor({ state: 'detached', timeout: 30_000 });
  await p.getByText('Sandbox ready').waitFor({ timeout: 30_000 });
  await p.getByTestId('task-message').waitFor({ state: 'detached', timeout: 30_000 });
  check(true, 'Reset clears the screen and the old message');
  await check1.click();
  await p.getByTestId('task-message').getByText(/no folder called photos/).waitFor();
  check(true, 'Reset puts the sandbox back (the folder is gone)');
  await p.getByTestId('terminal').click();
  await p.keyboard.type('mkdir photos\n');
  await p.locator('.xterm-rows').getByText('mkdir photos').waitFor();
  await shot(p, '20-sandbox-task-phone');
  await check1.click();
  await p.getByTestId('feedback').getByText('Right.').waitFor();
  check(true, 'the task passes once it is done in the terminal');
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByText('1 card reviewed').waitFor();
  check(true, 'a done task can be rated and recorded');
  await c.close();
});

section('lessons and the course page (phone)', async () => {
  const { c, p } = await seededPhone('lesson', ['fol/proofs-intro-conjunction/'], scale);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  await p.getByTestId('lesson').waitFor();
  await soon(async () => await p.getByRole('heading', { name: 'Proofs, reiteration and conjunction' }).isVisible(), 'a new deck opens with its lesson');
  await soon(async () => (await p.locator('.lesson .proof-view').count()) === 1, 'the lesson shows a worked proof');
  await shot(p, '15-lesson-phone');
  await p.getByRole('button', { name: 'Start practice' }).click();
  await soon(async () => (await p.getByTestId('card-front').textContent()).startsWith('What is a natural deduction proof'), 'practice starts after the lesson');
  await p.getByRole('button', { name: 'End session' }).click();
  await p.getByRole('button', { name: /First-order logic/ }).click();
  await p.getByRole('heading', { name: 'First-order logic' }).waitFor();
  await soon(async () => await p.getByText('Natural deduction for truth-functional logic').isVisible(), 'the course page lists its units');
  await soon(async () => await p.getByText(/forall x: Calgary/).isVisible(), 'the course page credits its source');
  await shot(p, '16-course-phone');
  await p.getByRole('button', { name: 'Read the lesson: Characteristic truth tables' }).click();
  await soon(async () => (await p.locator('.lesson table.truth').count()) === 5, 'a lesson can be reread from the course page, tables and all');
  await shot(p, '17-lesson-tables-phone');
  await c.close();
});

section('model cards, Lojban and the map (phone)', async () => {
  const { c, p } = await seededPhone('models', [
    'fol/one-quantifier/all-form', 'fol/truth-in-fol/h-to-g', 'fol/counter-models/swap', 'fol/jbo-quantifiers/ro-gerku',
  ], scale);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const options = p.getByRole('group', { name: 'Choices' });
  await soon(async () => !(await options.textContent()).includes('`'), 'formulas in choices are formatted, not shown with raw marks');
  await options.getByRole('button', { name: '∀x (D(x) → B(x))', exact: true }).click();
  await rateGood(p, 1);

  await p.getByRole('list', { name: 'The model' }).getByText(/H.*: Ann, Bo/).waitFor();
  check(true, 'an evaluate card shows its model');
  await p.getByRole('group', { name: 'Choices' }).getByRole('button', { name: 'False' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'the truth value is graded by the model checker');
  await shot(p, '25-evaluate-phone');
  await rateGood(p, 2);

  await p.getByRole('button', { name: 'R(1, 1)' }).click();
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await p.getByTestId('model-message').getByText(/premise 1 .* is false/).waitFor();
  check(true, 'a model that misses says which part fails');
  await p.getByRole('button', { name: 'R(2, 2)' }).click();
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'a counter-model is accepted once it works');
  await soon(async () => (await p.locator('button.rate').count()) === 2, 'after a miss it can only be rated Again or Hard');
  await shot(p, '26-countermodel-phone');
  await p.getByRole('button', { name: /Hard/ }).click();
  await p.getByText(/^3 done/).waitFor();

  await soon(async () => (await p.locator('.front .jbo').textContent()) === 'ro da poi gerku cu blabi', 'a Lojban sentence is shown as Lojban');
  await p.getByTestId('symbolize-input').click();
  await p.keyboard.type('\\Ax (G(x) -> B(x))');
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'its translation into logic is graded');
  await shot(p, '27-lojban-phone');
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByText('4 cards reviewed').waitFor();
  await p.getByRole('region', { name: 'Session finished' }).getByRole('button', { name: 'Back to Today' }).click();

  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Map' }).click();
  await p.getByRole('heading', { name: 'Map', exact: true }).waitFor();
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(wide <= 0, 'the map fits a phone screen without sideways scrolling');
  await p.getByRole('button', { name: /^Quantifiers,/ }).click();
  const panel = p.getByTestId('map-panel');
  await soon(async () => await panel.getByText('Used by').isVisible(), 'a concept shows what uses it');
  await soon(async () => (await p.locator('.graph-lines path.needs').count()) === 2, 'the lines to what it needs light up');
  await p.waitForFunction(() => {
    const node = document.querySelector('.gnode.on').getBoundingClientRect();
    return node.bottom <= document.querySelector('.map-panel').getBoundingClientRect().top;
  });
  check(true, 'the panel leaves the chosen concept in view');
  if (shots) await p.screenshot({ path: join(shots, '28-map-phone.png') });
  await panel.getByRole('button', { name: 'Multiple generality' }).click();
  await soon(async () => await panel.getByRole('heading', { name: 'Multiple generality' }).isVisible(), 'a link jumps to the other concept');
  await panel.getByRole('button', { name: 'Read: More than one quantifier' }).click();
  await p.getByTestId('lesson').waitFor();
  await p.getByRole('button', { name: '← Map' }).click();
  await soon(async () => await panel.getByRole('heading', { name: 'Multiple generality' }).isVisible(), 'a concept opens its lesson, and Back returns to it');
  await p.getByRole('button', { name: 'All subjects' }).click();
  await p.getByRole('button', { name: /^\d+\. .*, not built yet/ }).first().click();
  await soon(async () => await panel.getByText("This course hasn't been built yet.").isVisible(), 'the subject map shows what is still to come');
  if (shots) await p.screenshot({ path: join(shots, '29-subjects-phone.png') });
  await c.close();
});

section('Lojban cards (phone)', async () => {
  const { c, p } = await seededPhone('lojban', [
    'lojban/five-places/klama', 'lojban/five-places/places-dunda', 'lojban/five-places/dunda-word',
    'lojban/descriptions/hear-mi-pinxe-lo-ckafi', 'lojban/descriptions/say-lo-gerku-cu-viska-mi', 'lojban/descriptions/write-lo-gerku-cu-pinxe-lo-djacu',
  ], scale);
  // Notes each sound that plays through to its end.
  await p.evaluate(() => {
    window.heard = 0;
    const real = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!this.counted) this.addEventListener('ended', () => window.heard++);
      this.counted = true;
      return real.call(this);
    };
  });
  const heard = async (n) => p.waitForFunction((k) => window.heard >= k, n, { timeout: 15_000 });
  await p.getByRole('button', { name: /Start today's session/ }).click();
  await p.getByText('klama', { exact: true }).waitFor();
  await heard(1);
  check(true, 'a new word is spoken');
  await p.getByRole('button', { name: 'Show answer' }).click();
  await soon(async () => (await p.getByTestId('card-back').textContent()).startsWith('x1 goes to x2 from x3'), 'its meaning lists its places');
  await shot(p, '32-word-phone');
  await rateGood(p, 1);

  const choices = p.getByRole('group', { name: 'Choices' });
  await choices.getByRole('button', { name: 'the giver' }).click();
  await choices.getByRole('button', { name: 'the gift' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right'), 'places tapped in order are right');
  await shot(p, '33-places-phone');
  await rateGood(p, 2);

  const box = p.getByTestId('jbo-input');
  await box.fill('dunta');
  await box.press('Enter');
  await p.getByText('One letter off. Try once more.').waitFor();
  await box.fill('dunda');
  await box.press('Enter');
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Right') && (await p.locator('button.rate').count()) === 2, 'a slip in spelling gets one more try, and then counts as Hard at best');
  await p.getByRole('button', { name: /Hard/ }).click();
  await p.getByText(/^3 done/).waitFor();

  const before = await p.evaluate(() => window.heard);
  await heard(before + 1);
  await choices.getByRole('button', { name: 'mi pinxe lo djacu' }).click();
  await soon(async () => (await p.getByTestId('feedback').textContent()).includes('You picked'), 'a wrong pick by ear can be compared with the right one');
  await shot(p, '34-listen-phone');
  await p.getByRole('button', { name: /Again/ }).click();
  await p.getByText(/^4 done/).waitFor();

  const panel = p.getByTestId('speak-panel');
  await panel.getByRole('button', { name: 'Record' }).click();
  await panel.getByRole('button', { name: 'Stop recording' }).waitFor();
  await p.waitForTimeout(800);
  await panel.getByRole('button', { name: 'Stop recording' }).click();
  const n = await p.evaluate(() => window.heard);
  await panel.getByRole('button', { name: 'Compare' }).click();
  await heard(n + 2);
  check(true, 'a recording plays back right after the model');
  await panel.getByRole('button', { name: 'Shadow' }).click();
  await panel.getByRole('button', { name: /Stop \(2 of 3\)/ }).waitFor({ timeout: 15_000 });
  check(true, 'shadowing repeats the sentence');
  await shot(p, '35-say-phone');
  await p.getByRole('button', { name: 'I said it' }).click();
  await rateGood(p, 5);

  const write = async (t) => { await box.fill(t); await box.press('Enter'); };
  await write('lo gerku cu pinxe lo');
  await p.getByTestId('write-problem').waitFor({ timeout: 30_000 });
  await soon(async () => await p.locator('button.rate').count() === 0, 'an ungrammatical try is explained and can be fixed');
  await write('lo gerku pinxe lo djacu');
  await p.getByTestId('write-problem').getByText(/no main predicate/).waitFor();
  check(true, 'a missing cu is explained, not counted as right');
  await write('lo gerku cu pinxe lo tcati');
  await soon(async () => (await p.getByTestId('feedback').textContent()).startsWith('Grammatical, but'), 'a sentence that says something else isn\'t counted as right');
  await shot(p, '36-write-phone');
  await p.getByRole('button', { name: /Again/ }).click();
  await p.getByText(/^6 done/).waitFor();
  await p.getByRole('button', { name: 'End session' }).click();

  await p.getByRole('button', { name: /^Lojban/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Talking about things: lo and cu' }).click();
  const h = await p.evaluate(() => window.heard);
  await p.locator('.phrase button.play').first().click();
  await heard(h + 1);
  check(true, 'lesson examples can be heard');
  await shot(p, '37-lojban-lesson-phone');
  await p.getByRole('button', { name: '← Lojban' }).click();
  await p.getByRole('button', { name: 'Open: Speaking practice' }).click();
  await p.getByTestId('speak-panel').waitFor();
  await p.getByRole('button', { name: 'Next sentence' }).click();
  check(true, 'speaking practice walks through studied sentences');
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Progress' }).click();
  await soon(async () => Number(await p.getByTestId('words').textContent()) > 100, 'progress counts the Lojban words studied');
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Lojban/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Counting' }).click();
  const [ok] = await p.evaluate(async () => {
    const { play } = HTMLMediaElement.prototype;
    return new Promise((r) => {
      HTMLMediaElement.prototype.play = function () { this.addEventListener('ended', () => r([true])); this.addEventListener('error', () => r([false])); return play.call(this); };
      document.querySelector('.phrase button.play').click();
    });
  });
  check(ok, 'the voice works offline');
  await c.close();
});

section('practice (phone)', async () => {
  const { c, p } = await seededPhone('practice', ['lojban/no-english/think-lo-gerku-cu-sipna'], scale);
  await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const home = () => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();

  // A card with a picture and a Lojban question, and no English until it's answered.
  await p.getByRole('button', { name: /^Start today's session/ }).click();
  const front = p.getByTestId('card-front');
  await front.waitFor();
  await soon(async () => (await front.textContent()).includes('ma sipna') && !(await p.locator('.card').textContent()).includes('The dog'), 'a «think» card shows a picture and a Lojban question, and no English');
  await p.getByTestId('jbo-input').fill("lo gerku");
  await p.getByTestId('jbo-input').press('Enter');
  await p.getByTestId('feedback').getByText('Right.').waitFor();
  await soon(async () => (await p.getByTestId('feedback').textContent()).includes('The dog is asleep.'), 'a short answer to the question counts, and then the English shows');
  await shot(p, '40-think-card-phone');
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByRole('button', { name: 'Back to Today' }).first().click();

  // The daily line, checked as it's typed, kept, and counted.
  await p.getByRole('button', { name: 'Write today’s line' }).click();
  await p.getByTestId('prompt').waitFor();
  await p.getByTestId('lojban-input').fill('mi gunka gi’e tatpi');
  await p.getByText('Grammatical.', { exact: true }).waitFor();
  await shot(p, '41-daily-line-phone');
  await p.getByRole('button', { name: 'Save the line' }).click();
  await p.getByTestId('journal').getByText('mi gunka gi’e tatpi').waitFor();
  await p.reload();
  await p.getByText('You’ve written your line for today.').waitFor();
  check(true, 'the daily line is checked, saved, and still there after a reload');

  // A drill: right and wrong answers, a result, and no review added.
  const before = await p.getByText(/reviews recorded/).textContent();
  await p.getByRole('button', { name: 'One-minute drill' }).click();
  await p.getByRole('button', { name: 'Start: Words' }).waitFor();
  await shot(p, '42-drills-phone');
  await p.getByRole('button', { name: 'Start: Words' }).click();
  for (let i = 0; i < 4; i++) {
    await p.locator('[data-testid=drill-question] .option:not([disabled])').first().click();
    await p.locator('[data-testid=drill-question] .option.right').waitFor();
    if (i === 0) await shot(p, '43-drill-phone');
    await p.locator('[data-testid=drill-question] .option:not([disabled])').first().waitFor();
  }
  await p.getByRole('button', { name: 'Stop' }).click();
  await p.getByTestId('drill-result').getByText(/^\d of 4 right$/).waitFor();
  await p.getByRole('button', { name: 'Other drills' }).click();
  await p.getByRole('button', { name: 'Start: Places' }).click();
  await p.getByTestId('drill-question').getByText(/^Place \d of/).waitFor();
  await p.getByRole('button', { name: 'Stop' }).click();
  await home();
  await soon(async () => (await p.getByText(/reviews recorded/).textContent()) === before, 'drills run, give a result, and add no review');

  // A reading: tap a word, listen first, English on request, the questions.
  await p.getByRole('button', { name: /^Lojban/ }).click();
  await p.getByRole('button', { name: 'Open: Readings' }).click();
  await p.getByTestId('readings').getByText(/You know \d+% of the words/).first().waitFor();
  await shot(p, '44-readings-phone');
  await p.getByRole('button', { name: 'Read: The new cat' }).click();
  const third = p.getByTestId('reading-line').nth(2);
  await third.getByRole('button', { name: 'barda', exact: true }).click();
  await third.getByTestId('word-card').waitFor();
  await soon(async () => (await third.getByTestId('word-card').textContent()).includes('x1 is big'), 'tapping a word in a reading shows its dictionary entry');
  await soon(async () => !(await third.textContent()).includes('The dog is big'), 'the English stays hidden until asked for');
  await third.getByRole('button', { name: 'English' }).click();
  await third.getByText('The dog is big and red.').waitFor();
  await shot(p, '45-reading-phone');
  await p.getByRole('button', { name: 'Listen first' }).click();
  await soon(async () => !(await third.textContent()).includes('lo gerku cu barda'), 'listen first hides the text');
  await p.getByRole('button', { name: 'Show the text' }).click();
  await p.getByRole('button', { name: 'a friend' }).click();
  await p.getByRole('button', { name: "the dog's bread" }).click();
  await p.getByRole('button', { name: 'lo gerku', exact: true }).last().click();
  await p.getByTestId('reading-done').waitFor();
  check(true, 'a reading’s questions are checked and kept');
  await p.getByRole('button', { name: '← Lojban' }).click();

  // The bridge to Claude: the message, a pasted answer with a good line and a bad one, and a reply.
  await p.getByRole('button', { name: 'Open: Talk with Claude' }).click();
  await p.getByRole('button', { name: 'Animals' }).click();
  await p.getByRole('button', { name: 'Copy the message' }).click();
  await p.getByText(/copied\. Paste it/).waitFor();
  const message = await p.evaluate(() => navigator.clipboard.readText());
  check(message.includes('animals') && message.includes(' gerku') && message.includes('"J:"'), 'the message for Claude has the topic, the words studied and the layout');
  await shot(p, '46-claude-phone');
  await p.getByTestId('bridge-reply').fill('**J:** xu do nelci lo mlatu\nE: Do you like cats?\nJ: mi nelci lo\nE: I like it.');
  await p.getByTestId('line-ok').waitFor();
  await p.getByTestId('line-bad').getByText(/Don’t learn from this line/).waitFor();
  await p.getByRole('button', { name: /Copy a note asking Claude to fix it/ }).click();
  await p.getByText(/A note about the rejected lines/).waitFor();
  await soon(async () => (await p.evaluate(() => navigator.clipboard.readText())).includes('J: mi nelci lo'), 'a pasted answer is checked line by line, with a note to send back about the bad one');
  await p.getByTestId('bridge-lines').scrollIntoViewIfNeeded();
  await shot(p, '47-claude-answer-phone');
  await p.getByTestId('lojban-input').fill('mi nelci lo mlatu');
  await p.getByRole('button', { name: 'Copy my line' }).click();
  await p.getByText(/Your line is copied/).waitFor();

  // Everything practised is in the progress page and the backup, and comes back on another device.
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Progress' }).click();
  await p.getByTestId('own-lines').getByText('2', { exact: true }).waitFor(); // the line is saved a moment after it's copied
  check(true, 'progress counts lines of your own');
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export backup' }).click()]);
  const saved = JSON.parse(readFileSync(await download.path(), 'utf8'));
  check(saved.version === 3 && saved.practice.length === 4, `the backup holds the practice log (${saved.practice.length} entries)`);
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  watch(p2);
  await p2.goto(URL);
  await p2.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await p2.getByTestId('import-input').setInputFiles(await download.path());
  await p2.getByText(/Practice: 4 new/).waitFor();
  await p2.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await p2.getByText('You’ve written your line for today.').waitFor();
  check(true, 'the practice log comes back from a backup on another device');
  await c2.close();
  await c.close();
});

section('Prolog (phone)', async () => {
  const { c, p } = await seededPhone('prolog', ['prolog/variables/ask-who', 'prolog/rules/child', 'prolog/different/dif-1'], scale);
  // The app installs itself for offline use on the first visit; files used before that aren't kept.
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const program = p.getByTestId('program-input');
  const question = p.getByTestId('question-input');
  const problem = p.getByTestId('test-problem');

  // A question: one that asks something else, then the right one under another name.
  await question.fill('parent(fay, X)');
  await question.press('Enter');
  await problem.getByText('That asks something else').waitFor({ timeout: 30_000 });
  await question.fill('parent(Who, fay');
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await problem.getByText('That question has a problem.').waitFor();
  await question.fill('parent(Who, fay).');
  await question.press('Enter');
  await p.getByTestId('feedback').getByText('Right.').waitFor();
  await soon(async () => (await p.getByTestId('reply').textContent()).includes('Who = eve'), 'a question is right when its answers match, whatever its variables are called');
  await soon(async () => !(await p.getByRole('button', { name: /Easy/ }).count()), 'after a wrong try it doesn’t count as easy');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();
  await p.getByText(/^1 done/).waitFor();

  // A program: unreadable, wrong, then right.
  await program.fill('child(C, P) :- parent(P, C)');
  await p.getByRole('button', { name: 'Run the tests' }).click();
  await p.getByTestId('program-notes').getByText(/full stop/).waitFor();
  check(true, 'a missing full stop is explained in plain English');
  await program.fill('child(C, P) :- parent(C, P).');
  await p.getByRole('button', { name: 'Run the tests' }).click();
  await problem.getByText(/should give/).waitFor();
  await shot(p, '46-program-card-phone');
  await program.fill('');
  await program.pressSequentially('child(C, P)');
  await p.getByRole('toolbar', { name: 'Signs for your program' }).getByRole('button', { name: ':-' }).click();
  await program.pressSequentially('parent(P, C).');
  await soon(async () => (await program.inputValue()) === 'child(C, P) :- parent(P, C).', 'the row of signs types into the program');
  await p.getByRole('button', { name: 'Run the tests' }).click();
  await p.getByTestId('feedback').getByText('Every test passes.').waitFor();
  check(true, 'a program is run on its tests in the real Prolog');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();
  await p.getByText(/^2 done/).waitFor();

  await p.getByRole('group', { name: 'Choices' }).getByRole('button', { name: 'false', exact: true }).click();
  await p.getByTestId('feedback').getByText('Right.').waitFor();
  check(true, 'a "what does Prolog say" card is graded');
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByRole('button', { name: 'Back to Today' }).first().click();

  // The Lab: answers, more answers, printing, an endless question, and offline.
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Prolog' }).click();
  const reply = p.getByTestId('reply');
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await reply.getByText('Who = cat').waitFor();
  await shot(p, '47-prolog-lab-phone');
  await program.fill("n(X) :- between(1, 7, X).\nloop :- loop.\nhi :- format('Hello, ~w!~n', [world]).\n:- dynamic(seen/1).");
  await question.fill('n(X)');
  await question.press('Enter');
  await reply.getByText('X = 5').waitFor();
  await soon(async () => !(await reply.textContent()).includes('X = 6'), 'answers come a few at a time');
  await reply.getByRole('button', { name: 'More answers' }).click();
  await reply.getByText('X = 7').waitFor();
  await soon(async () => !(await reply.getByRole('button', { name: 'More answers' }).count()), 'and end when there are no more');
  await question.fill('hi, assertz(seen(it))');
  await question.press('Enter');
  await reply.getByText('Hello, world!').waitFor();
  await question.fill('seen(X)');
  await question.press('Enter');
  await reply.getByText('X = it').waitFor();
  check(true, 'printed text shows, and the Lab remembers facts between questions');
  await question.fill('loop');
  await question.press('Enter');
  await reply.getByText(/went on searching without end/).waitFor({ timeout: 30_000 });
  check(true, 'a question that never ends is stopped');
  await question.fill('n(1)');
  await question.press('Enter');
  await reply.getByText('true').waitFor();

  // A lesson, with its example run and changed on the spot.
  const today = () => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await today();
  await p.getByRole('button', { name: /^Prolog/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Rules: if', exact: true }).click();
  await soon(async () => (await p.evaluate(() => window.scrollY)) === 0, 'a lesson opens at its top');
  await shot(p, '48-prolog-lesson-phone');
  await p.getByRole('button', { name: 'Try it' }).first().click();
  await soon(async () => (await program.inputValue()).includes('grandparent(X, Z) :-') && (await question.inputValue()) === 'grandparent(ann, Who)', '"Try it" opens a lesson’s example');
  await question.fill('grandparent(X, dan)');
  await question.press('Enter');
  await reply.getByText('X = ann').waitFor();

  await c.setOffline(true);
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Prolog' }).click();
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await reply.getByText('Who = cat').waitFor();
  check(true, 'Prolog works offline once it has been used');
  await c.close();
});

section('Python (phone)', async () => {
  const { c, p } = await seededPhone('python', ['python/text/fstring', 'python/mistakes/stops-at', 'python/returning/fix-return', 'python/if/arrange-if', 'python/glosser-data/find-english'], scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const program = p.getByTestId('program-input');
  const problem = p.getByTestId('test-problem');
  const feedback = p.getByTestId('feedback');
  const tests = p.getByRole('button', { name: 'Run the tests' });
  const next = async (n) => { await p.getByRole('button', { name: /Good|Hard/ }).first().click(); await p.getByText(new RegExp(`^${n} done`)).waitFor(); };

  // What does it print: typed, and picked.
  await p.getByTestId('output-input').fill('3 plus 1 is 4');
  await p.getByRole('button', { name: 'Check' }).click();
  await feedback.getByText('Right.').waitFor();
  await next(1);
  await p.getByRole('group', { name: 'Choices' }).getByRole('button').filter({ hasText: /^aNameError$|^a\s*NameError$/ }).click();
  await feedback.getByText('Right.').waitFor();
  check(true, '"what does it print" cards are graded, typed and picked');
  await shot(p, '53-python-output-phone');
  await next(2);

  // A program: unreadable, printing instead of returning, then right.
  await program.fill('def cube(n)\n    return n ** 3');
  await tests.click();
  await p.getByTestId('program-notes').getByText(/colon/).waitFor({ timeout: 40_000 });
  check(true, 'a missing colon is explained in plain English');
  await program.fill('def cube(n):\n    print(n ** 3)');
  await tests.click();
  await problem.getByText(/prints its answer but/).waitFor({ timeout: 10_000 });
  await shot(p, '54-python-code-phone');
  await program.fill('');
  await program.pressSequentially('def cube(n):');
  await program.press('Enter');
  await program.pressSequentially('return n ** 3');
  await soon(async () => (await program.inputValue()) === 'def cube(n):\n    return n ** 3', 'the editor indents after a colon');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor();
  await soon(async () => !(await p.getByRole('button', { name: /Easy/ }).count()), 'a program is run on its tests in the real Python');
  await next(3);

  // Shuffled lines: wrong order, then right.
  const pool = p.getByTestId('pool');
  const tap = async (list) => { for (const l of list) await pool.getByRole('button').filter({ hasText: l }).first().click(); };
  await tap(['def larger', 'return b', 'if a > b', 'return a']);
  await tests.click();
  await p.getByTestId('program-notes').or(problem).first().waitFor();
  for (let i = 0; i < 4; i++) await p.getByTestId('arranged').getByRole('button').first().click();
  await tap(['def larger', 'if a > b', 'return a', 'return b']);
  await shot(p, '55-python-arrange-phone');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor();
  check(true, 'shuffled lines are run in the order chosen');
  await next(4);

  // A program on the real word list.
  await p.getByText('words.tsv').first().click();
  await p.getByText(/The first 6 of 1,866 lines/).waitFor();
  await program.fill('def find(english):\n    return sorted(w for w in words if words[w][0] == "gismu" and words[w][1] == english)');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor();
  check(true, 'a program works on the real word list');
  await p.getByRole('button', { name: /Good/ }).click();
  await p.getByRole('button', { name: 'Back to Today' }).first().click();

  // The Lab: running, typed input, looking at names, an endless loop, and offline.
  const lab = async () => {
    await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
    await p.getByRole('tab', { name: 'Python' }).click();
  };
  await lab();
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'every Lab tab fits the width of a phone');
  const run = p.getByRole('button', { name: 'Run', exact: true });
  const reply = p.getByTestId('reply');
  const line = p.getByTestId('question-input');
  await program.fill('name = input("Name? ")\nprint(f"coi la {name}")\nn = len(name)');
  await p.getByTestId('typed-input').fill('alis');
  await run.click();
  await reply.getByText('coi la alis').waitFor();
  await line.fill('n * 2');
  await line.press('Enter');
  await p.getByTestId('looked').getByText('8', { exact: true }).waitFor();
  check(true, 'the Lab runs a program with typed input, and looks at its names');
  await shot(p, '56-python-lab-phone');
  await program.fill('print(len(open("words.tsv").readlines()), "lines")');
  await run.click();
  await reply.getByText('1866 lines').waitFor();
  await p.getByText('words.tsv').first().click();
  const [saved] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save a copy' }).click()]);
  await soon(async () => saved.suggestedFilename() === 'words.tsv' && readFileSync(await saved.path(), 'utf8').split('\n').length === 1867, 'the word list is in the Lab, and can be saved');
  await program.fill('n = 0\nwhile True:\n    n += 1');
  await run.click();
  await reply.getByText(/went on without end/).waitFor({ timeout: 30_000 });
  check(true, 'a loop that never ends is stopped');

  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await p.getByRole('button', { name: /^Python/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Making your own', exact: true }).click();
  await shot(p, '57-python-lesson-phone');
  await p.getByRole('button', { name: 'Try it' }).first().click();
  await run.click();
  await reply.getByText('16').waitFor();
  check(true, '"Try it" runs a lesson’s example');

  await c.setOffline(true);
  await p.reload();
  await lab();
  await program.fill('print(6 * 7)');
  await run.click();
  await reply.getByText('42').waitFor({ timeout: 40_000 });
  check(true, 'Python works offline once it has been used');
  await c.close();
});

section('Algorithms (phone)', async () => {
  const { c, p } = await seededPhone('algorithms', ['recipes/trace-best', 'recipes/smallest', 'growth/square', 'hidden/pair-sum', 'walks/post'].map((x) => `algorithms/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const program = p.getByTestId('program-input');
  const tests = p.getByRole('button', { name: 'Run the tests' });
  const box = (id) => p.locator(`[data-id="${id}"]`);
  const next = async (n) => { await p.getByRole('button', { name: /Good|Hard/ }).first().click(); await p.getByText(new RegExp(`^${n} done`)).waitFor(); };

  // Do the algorithm by hand: take one tap back, then right.
  const tap = async (ids) => { for (const id of ids) await box(id).first().click(); };
  const inRow = async (ids) => { for (const id of ids) await box(id).getByRole('button').or(p.locator(`button[data-id="${id}"]`)).first().click(); };
  await inRow(['0', '1']);
  await p.getByRole('button', { name: 'Undo' }).click();
  await inRow(['2', '4']);
  await p.getByText('3 of 3 tapped: 3, 6, 8').waitFor();
  await shot(p, '77-algorithms-tap-phone');
  await p.getByRole('button', { name: 'Check' }).click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'boxes tapped in the order the algorithm visits them');
  await next(1);

  // A name that isn't allowed.
  await program.fill('def smallest(xs):\n    return min(xs)');
  await tests.click();
  await p.getByTestId('test-problem').getByText(/without min this time/).waitFor({ timeout: 40_000 });
  await program.fill('def smallest(xs):\n    best = xs[0]\n    for x in xs:\n        if x < best:\n            best = x\n    return best');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor();
  check(true, 'a program that takes the shortcut is sent back');
  await next(2);

  // How does the work grow? Wrong, with the measurements to see why.
  await p.getByRole('group', { name: 'Choices' }).getByRole('button').filter({ hasText: 'One more n, twice the work' }).click();
  await p.getByTestId('measured').getByText('25,761').waitFor();
  await shot(p, '78-algorithms-growth-phone');
  check(true, 'a guess about growth is answered with counted steps');
  await p.getByRole('button', { name: /Again/ }).click();

  // Right, but slow; then fast enough.
  await program.fill('def has_pair(xs, target):\n    for i in range(len(xs)):\n        for j in range(i):\n            if xs[i] + xs[j] == target:\n                return True\n    return False');
  await tests.click();
  await p.getByTestId('test-problem').getByText(/The answer is right, but/).waitFor({ timeout: 40_000 });
  await shot(p, '79-algorithms-too-slow-phone');
  await program.fill('def has_pair(xs, target):\n    seen = set()\n    for x in xs:\n        if target - x in seen:\n            return True\n        seen.add(x)\n    return False');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor();
  check(true, 'a right but slow program is told how many steps it takes');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // A tree, in the wrong order.
  await tap(['F', 'B', 'A', 'D', 'G', 'I']);
  await p.getByRole('button', { name: 'Check' }).click();
  await feedback.getByText('The order is A, D, B, I, G, F.').waitFor();
  await shot(p, '80-algorithms-tree-phone');
  check(true, 'a wrong walk through a tree shows the right one');

  // Lessons with drawings, and the study planner on the real concept map, without a network.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Algorithms and data structures/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: The shortest way by road', exact: true }).click();
  const drawing = p.getByTestId('watch').first();
  for (let i = 0; i < 6; i++) await drawing.getByRole('button', { name: 'Next' }).click();
  await drawing.getByText('7 of 7').waitFor();
  await drawing.scrollIntoViewIfNeeded();
  await shot(p, '81-algorithms-lesson-phone');
  await drawing.getByRole('button', { name: 'Start again' }).click();
  await drawing.getByText('1 of 7').waitFor();
  check(true, 'a lesson’s drawing can be stepped through');
  await p.getByRole('button', { name: '← Algorithms and data structures' }).click();
  await p.getByRole('button', { name: 'Read the lesson: The project: the study planner', exact: true }).click();
  await p.getByRole('button', { name: 'Try it' }).last().click();
  await p.getByRole('button', { name: 'Run', exact: true }).last().click();
  await p.getByTestId('reply').last().getByText(/Day 5/).waitFor({ timeout: 40_000 });
  await shot(p, '82-algorithms-planner-phone');
  check(true, 'the study planner runs on the real concept map, offline');
  await c.close();
});

section('SQL (phone)', async () => {
  const { c, p } = await seededPhone('sql', ['rows/mixed', 'text/substr', 'null/and-false', 'left-join/never', 'constraints/make-room', 'indexes/index-rafsi', 'families/both'].map((x) => `sql/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const sql = p.getByTestId('sql-input');
  const go = p.getByRole('button', { name: 'Run and check' });
  const next = async (n) => { await p.getByRole('button', { name: /Good|Hard/ }).first().click(); await p.getByText(new RegExp(`^${n} done`)).waitFor(); };

  // Tap the rows a query keeps: one too many, then taken back.
  const row = (name) => p.locator('table.tapped tbody tr').filter({ hasText: name });
  for (const n of ['Ann', 'Cleo', 'Ben', 'Eva', 'Ben']) await row(n).click();
  await shot(p, '83-sql-rows-phone');
  await p.getByRole('button', { name: 'Check 3 rows' }).click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'the rows a query keeps can be tapped');
  await next(1);

  // What does it give: typed, and picked wrong.
  await p.getByTestId('result-input').fill('lam');
  await p.getByRole('button', { name: 'Check' }).click();
  await feedback.getByText('Right.').waitFor();
  await next(2);
  await p.getByRole('group', { name: 'Choices' }).getByRole('button').filter({ hasText: 'NULL' }).click();
  await feedback.getByText('Not quite.').waitFor();
  check(true, '"what does it give" cards are graded, typed and picked');
  await p.getByRole('button', { name: /Again/ }).click();

  // A query: a slip that SQLite points out, a wrong table, one that only fits these rows, then right.
  await sql.fill('SELECT nam FROM person');
  await go.click();
  await p.getByText(/Do you mean name\?/).waitFor({ timeout: 30_000 });
  check(true, 'a mistake in SQL is explained in plain English');
  await sql.fill('SELECT name FROM person');
  await go.click();
  await problem.getByText('5 rows too many.').waitFor();
  await shot(p, '84-sql-wrong-phone');
  await sql.fill("SELECT name FROM person WHERE name = 'Eva'");
  await go.click();
  await problem.getByText(/1 row missing/).waitFor();
  check(true, 'an answer that only fits the rows shown is caught by other data');
  await sql.fill('SELECT name FROM person\nWHERE NOT EXISTS (SELECT 1 FROM loan WHERE loan.person = person.id)');
  await go.click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'a query is judged by its table, not by its wording');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // A design that lets a bad fact in.
  await sql.fill('CREATE TABLE room (name TEXT UNIQUE NOT NULL, seats INTEGER)');
  await go.click();
  await problem.getByText(/should be refused/).waitFor();
  await shot(p, '85-sql-design-phone');
  await sql.fill('CREATE TABLE room (name TEXT UNIQUE NOT NULL, seats INTEGER CHECK (seats > 0))');
  await go.click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'a design is tried on facts that should and shouldn’t go in');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // An index on the wrong column, then on the right one.
  await sql.fill('CREATE INDEX i ON rafsi (rafsi)');
  await go.click();
  await problem.getByText(/still takes/).waitFor({ timeout: 30_000 });
  await sql.fill('CREATE INDEX i ON rafsi (word)');
  await go.click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'an index has to make the search faster');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // The dictionary, and the same question put to Prolog.
  await sql.fill("SELECT word, gloss FROM word\nWHERE word IN (SELECT compound FROM part WHERE word = 'djacu')\n  AND word IN (SELECT compound FROM part WHERE word = 'pluta')");
  await go.click();
  await feedback.getByText('Right.').waitFor();
  await p.getByRole('button', { name: 'Ask Prolog too' }).click();
  await p.getByTestId('twin').getByText(/same/).waitFor({ timeout: 60_000 });
  await shot(p, '86-sql-prolog-phone');
  check(true, 'Prolog gives the same answer over the same facts');
  await p.getByRole('button', { name: /Good|Hard|Easy/ }).first().click();

  // A lesson, and a lesson’s query changed; then the Lab with the learner’s own reviews, offline.
  await p.reload();
  await p.getByRole('button', { name: /^Databases and SQL/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Joining two tables', exact: true }).click();
  await p.getByRole('cell', { name: 'Frankenstein' }).first().waitFor();
  await shot(p, '87-sql-lesson-phone');
  await p.getByRole('button', { name: 'Try it' }).first().click();
  await sql.fill('SELECT count(*) AS pairs FROM book JOIN author');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByTestId('reply').getByRole('cell', { name: '120', exact: true }).waitFor();
  check(true, '"Try it" runs a lesson’s query, changed or not');

  await c.setOffline(true);
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'SQL' }).click();
  await p.getByTestId('database-pick').selectOption('reviews');
  await sql.fill("SELECT lesson, rating FROM review JOIN card ON card.id = review.card WHERE card.id = 'sql/null/and-false'");
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByRole('cell', { name: 'When it isn’t known' }).waitFor({ timeout: 30_000 });
  await soon(async () => (await p.getByRole('row').filter({ hasText: 'When it isn’t known' }).getByRole('cell').last().textContent()) === '1', 'the Lab can ask about your own reviews, offline');
  await sql.fill('DELETE FROM review;\nSELECT count(*) AS left FROM review');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByRole('cell', { name: '0', exact: true }).waitFor();
  await sql.fill('SELECT course, count(*) AS reviews\nFROM review JOIN card ON card.id = review.card\nGROUP BY course\nORDER BY reviews DESC');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByRole('cell', { name: 'First-order logic' }).waitFor();
  await shot(p, '88-sql-lab-phone');
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'deleting in the Lab touches only a copy, and it fits a phone');
  await c.close();
});

section('Computers (phone)', async () => {
  const { c, p } = await seededPhone('computers', ['negative/set-neg', 'three/or', 'three/mixed', 'one-bit/build-bit', 'jumps/loop', 'jumps/times', 'instruction-bits/read-jump'].map((x) => `computers/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const checkIt = p.getByRole('button', { name: 'Check', exact: true });
  const good = () => p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // Bits to set: 1101, from the left.
  const bit = (n) => p.getByRole('button', { name: new RegExp(`^${n} bit from the right`) });
  for (const n of ['4th', '3rd', '1st']) await bit(n).click();
  await checkIt.click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'bits can be set by hand');
  await good();

  // A chip: a slip in the writing, a wrong one, then a right one.
  const chip = p.getByTestId('chip-input');
  await chip.fill('chip Or(a, b) -> out\n  out = Nnad(Not(a), Not(b))');
  await checkIt.click();
  await problem.getByText(/Do you mean/).waitFor();
  await chip.fill('chip Or(a, b) -> out\n  out = Not(Nand(a, b))');
  await checkIt.click();
  await problem.getByRole('table').waitFor();
  await shot(p, '89-chip-wrong-phone');
  check(true, 'a wrong chip is shown the case where it fails');
  await chip.fill('chip Or(a, b) -> out\n  out = Nand(Not(a), Not(b))');
  await p.getByRole('button', { name: 'Draw it' }).click();
  await p.getByRole('button', { name: 'a is 0. Switch it.' }).click();
  await p.getByRole('button', { name: 'a is 1. Switch it.' }).waitFor();
  await checkIt.click();
  await feedback.getByText('Right.').waitFor();
  await shot(p, '90-chip-right-phone');
  check(true, 'a chip is drawn, can be switched, and is judged by what it does');
  await good();

  // Tap the gates that give a 1.
  await p.getByRole('button', { name: /^Or, part 1/ }).click();
  await p.getByRole('button', { name: /^And, part 3/ }).click();
  await p.getByRole('button', { name: /^And, part 3, picked/ }).click();
  await p.getByRole('button', { name: /^Nand, part 4/ }).click();
  await shot(p, '91-wires-phone');
  await p.getByRole('button', { name: 'Check 2 gates' }).click();
  await feedback.getByText('Right.').waitFor();
  check(true, 'lit gates can be tapped in a drawing');
  await good();

  // A chip that remembers, wrong first.
  await chip.fill('chip Bit(in, load) -> out\n  out = Dff(in)');
  await checkIt.click();
  await problem.getByRole('table').waitFor();
  await p.getByRole('button', { name: 'Show the answer' }).click();
  await feedback.getByText('Here is one way:').waitFor();
  await feedback.getByRole('button', { name: 'Tick' }).click();
  await feedback.getByRole('table', { name: /ticks so far/ }).waitFor();
  check(true, 'a chip that remembers can be ticked');
  await p.getByRole('button', { name: /Again/ }).click();

  // What does a program leave, then a program of one's own.
  await p.getByTestId('trace-input').fill('6');
  await checkIt.click();
  await feedback.getByText('Not quite.').waitFor();
  check(true, '"what does it leave" is graded, and the program can then be run');
  await p.getByRole('button', { name: /Again/ }).click();
  const twig = p.getByTestId('twig-input');
  await twig.fill('  mov r3, r1');
  await checkIt.click();
  await problem.getByText(/no instruction/).waitFor();
  await twig.fill('  set r3, 42');
  await checkIt.click();
  await problem.getByText(/should be/).waitFor();
  await shot(p, '92-twig-wrong-phone');
  check(true, 'a program that only fits the first start is caught by another');
  await twig.fill('again:\n  jz r2, done\n  add r3, r3, r1\n  addi r2, r2, -1\n  jz r0, again\ndone:');
  await checkIt.click();
  await feedback.getByText('Right.').waitFor();
  await feedback.getByRole('button', { name: 'Step' }).click();
  await feedback.getByText('1 step.').waitFor();
  check(true, 'a program for Twig is judged by what it leaves, and can be stepped through');
  await good();
  await p.getByTestId('bits-input').fill('−3');
  await checkIt.click();
  await feedback.getByText('Right.').waitFor();
  await shot(p, '93-instruction-bits-phone');
  check(true, 'an instruction can be read from its bits, with either kind of minus sign');
  await good();

  // A lesson with a chip that takes instructions, and the Lab, offline.
  await p.reload();
  await p.getByRole('button', { name: /^How computers work/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: The path of the numbers', exact: true }).click();
  const second = p.getByTestId('live-chip').nth(1);
  for (const [i, s] of ['addi r1, r0, 7', 'addi r2, r0, 5', 'add r3, r1, r2'].entries()) {
    await second.getByRole('textbox', { name: 'ins, an instruction' }).fill(s);
    if (i < 2) await second.getByRole('button', { name: 'Tick' }).click();
  }
  await soon(async () => (await second.getByTestId('chip-outs').textContent()) === 'result 12', 'a processor in a lesson does the instructions typed into it');
  await shot(p, '94-computers-lesson-phone');

  await c.setOffline(true);
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Computer' }).click();
  await p.getByTestId('program-pick').selectOption('Times');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByRole('button', { name: 'Run it on the gates too' }).click({ timeout: 30_000 });
  await p.getByTestId('on-gates').waitFor();
  await soon(async () => /same/.test(await p.getByTestId('on-gates').textContent()), 'the gates give the same answer as the emulator, offline');
  await p.getByTestId('program-pick').selectOption('Catch');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByTestId('twig-text').waitFor({ timeout: 30_000 });
  await shot(p, '95-computer-lab-phone');
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the game runs, and it fits a phone');
  await p.getByRole('tab', { name: 'Chips' }).click();
  await p.getByTestId('chip-pick').selectOption('Alu');
  await p.getByRole('textbox', { name: /^x, a number/ }).fill('100');
  await p.getByRole('textbox', { name: /^y, a number/ }).fill('-30');
  await soon(async () => (await p.getByTestId('chip-outs').textContent()) === 'out 70', 'chips from the course can be tried in the Lab');
  await shot(p, '96-chip-lab-phone');
  await c.close();
});

section('JavaScript (phone)', async () => {
  const course = JSON.parse(readFileSync('content/javascript/course.json', 'utf8'));
  const cardOf = (id) => course.decks.flatMap((d) => d.cards).find((k) => k.id === `javascript/${id}`);
  const { c, p } = await seededPhone('javascript', ['blocks/fizz', 'functions/count-all', 'arrows/no-return', 'modules/make-module', 'attributes/link', 'flex/row', 'events/counter', 'formula-pieces/pieces', 'proof-checker/wrong-lines'].map((x) => `javascript/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const program = p.getByTestId('program-input');
  const press = (name) => p.getByRole('button', { name, exact: true }).click();
  const right = () => feedback.getByText(/Right\.|Every test passes|does all of it/).first().waitFor({ timeout: 30_000 });
  const next = () => p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // Lines in order: one of them doesn't belong.
  const fizz = cardOf('blocks/fizz');
  for (const l of fizz.lines) await p.getByTestId('pool').getByRole('button').filter({ hasText: l.trim() }).first().click();
  await press('Run the tests');
  await right();
  check(true, 'JavaScript lines can be put in order');
  await next();

  // A program: a slip in the writing, a wrong one, then a right one.
  await program.fill('function average(...numbers) {\n  return numbers.length;\n');
  await press('Run the tests');
  await p.getByTestId('program-notes').waitFor({ timeout: 30_000 });
  await program.fill('function average(...numbers) {\n  return numbers.length;\n}');
  await press('Run the tests');
  await problem.getByText(/should give/).waitFor();
  await shot(p, '97-js-wrong-phone');
  await program.fill(cardOf('functions/count-all').solution.join('\n'));
  await press('Run the tests');
  await right();
  check(true, 'a JavaScript program is judged by what it gives');
  await next();

  await p.getByTestId('output-input').fill('4');
  await press('Check');
  await feedback.getByText('Not quite.').waitFor();
  check(true, '"what does it give" is graded for JavaScript');
  await p.getByRole('button', { name: /Again/ }).click();

  await program.fill('export const half = (n) => n / 2;\nexport const PI2 = Math.PI * 2;');
  await press('Run the tests');
  await right();
  check(true, 'a file that another program imports can be written');
  await next();

  // Pages: HTML, CSS and a script, each wrong first.
  await p.getByTestId('html-input').fill('<p>See <a>the dictionary</a>.</p>');
  await press('Check the page');
  await problem.waitFor({ timeout: 30_000 });
  await p.getByTestId('html-input').fill('<p>See <a href="./words.html">the dictionary</a>.</p>');
  await press('Check the page');
  await right();
  check(true, 'a page is judged by opening it and following its link');
  await next();
  await p.getByTestId('css-input').fill('.bar { gap: 12px; }');
  await press('Check the page');
  await problem.getByText(/should be about/).waitFor({ timeout: 30_000 });
  await shot(p, '98-css-wrong-phone');
  await p.getByTestId('css-input').fill('.bar { display: flex; gap: 12px; }');
  await press('Check the page');
  await right();
  check(true, 'a layout is judged by where things stand');
  await next();
  await p.getByTestId('js-input').fill('document.querySelector("more").addEventListener("click", () => {});');
  await press('Check the page');
  await p.getByText(/a missing dot or/).waitFor({ timeout: 30_000 });
  await p.getByTestId('js-input').fill(cardOf('events/counter').solution.js.join('\n'));
  await press('Check the page');
  await right();
  await shot(p, '99-page-right-phone');
  check(true, 'a script is tried by pressing the buttons, and a null is explained');
  await next();

  // Logic signs come first among the keys; the capstone runs on all its proofs.
  await p.getByRole('toolbar').getByRole('button', { name: '¬', exact: true }).click();
  await soon(async () => /¬/.test(await program.inputValue()), 'signs that are on no keyboard have keys');
  await program.fill(cardOf('formula-pieces/pieces').solution.join('\n'));
  await press('Run the tests');
  await right();
  await next();
  await program.fill('function wrongLines(text) {\n  return [];\n}');
  await press('Run the tests');
  await problem.waitFor({ timeout: 30_000 });
  await program.fill(cardOf('proof-checker/wrong-lines').solution.join('\n'));
  await press('Run the tests');
  await right();
  await shot(p, '100-checker-right-phone');
  check(true, 'the proof checker is compared with the app’s on 400 proofs');
  await next();

  // A lesson with a live page, and the Lab, offline.
  await p.reload();
  await p.getByRole('button', { name: /^JavaScript and the web/ }).click();
  await press('Read the lesson: When something is pressed');
  const page = p.getByTestId('page-view').first();
  await page.scrollIntoViewIfNeeded();
  const inside = p.frameLocator('[data-testid=page-view] iframe').first();
  await inside.getByRole('button', { name: 'Press me' }).click();
  await inside.getByText('Pressed 1 times.').waitFor();
  await shot(p, '101-js-lesson-phone');
  check(true, 'pages in lessons are alive');

  await c.setOffline(true);
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'JavaScript' }).click();
  await program.fill('const words = ["gerku", "mlatu"];\nsetTimeout(() => console.log("later"), 1000);\nconsole.log(words.map((w) => w.length));');
  await press('Run');
  await p.getByText('later').last().waitFor({ timeout: 30_000 });
  await program.fill('while (true) {}');
  await press('Run');
  await p.getByText(/went on without end|goes on without end/).first().waitFor({ timeout: 30_000 });
  check(true, 'JavaScript runs in the Lab without a connection, and one that never ends is stopped');
  await p.getByRole('tab', { name: 'A page' }).click();
  await p.frameLocator('[data-testid=page-view] iframe').first().getByRole('button', { name: 'Press me' }).click();
  await p.frameLocator('[data-testid=page-view] iframe').first().getByText('Pressed 1 times.').waitFor();
  await shot(p, '102-page-lab-phone');
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a page can be made in the Lab, and it fits a phone');
  await c.close();
});

section('Automata (phone)', async () => {
  const course = JSON.parse(readFileSync('content/automata/course.json', 'utf8'));
  const cardOf = (id) => course.decks.flatMap((d) => d.cards).find((k) => k.id === `automata/${id}`);
  const { c, p } = await seededPhone('automata', ['languages/ends-zero', 'following/walk-three', 'building/begins-ab', 'every-way/walk-ends', 'operations/diff-star', 'pumping/pump-anbn', 'two-trees/two-ways-1', 'tape/append', 'lojban-last/lojban-grammar'].map((x) => `automata/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).click();
  const right = () => feedback.getByText(/Right\.|Every test passes|You win/).first().waitFor({ timeout: 60_000 });
  const next = () => p.getByRole('button', { name: /Good|Hard/ }).first().click();
  const again = () => p.getByRole('button', { name: /Again/ }).click();
  const state = (name) => p.getByRole('button', { name: new RegExp(`^State ${name}\\b`) }).click();
  const lang = p.getByTestId('lang-input');
  const word = p.getByTestId('word-input');

  // Which words belong: one left out.
  for (const w of ['100', '10']) await press(w);
  await press('Check 2 words');
  await feedback.getByText('Not quite.').waitFor();
  await soon(async () => /0110/.test(await feedback.textContent()), 'the words of a language are picked, and a missing one is shown');
  await shot(p, '103-belongs-phone');
  await again();

  // Follow a machine through a word, with a step back.
  for (const s of ['B', 'A']) await state(s);
  await press('Undo');
  for (const s of ['C', 'B', 'B', 'C']) await state(s);
  await shot(p, '104-walk-phone');
  await press('Taken');
  await right();
  check(true, 'a machine is followed by tapping its states');
  await next();

  // Write a machine: a slip, one that's wrong, one that's right.
  await lang.fill('start S\naccept yes\nS a -> A\nA b ->');
  await press('Check');
  await p.getByTestId('slip').waitFor();
  await lang.fill('start S\naccept yes\nS a -> A\nA b -> yes');
  await press('Check');
  await soon(async () => /aba/.test(await problem.textContent()), 'a wrong machine is shown the shortest word it gets wrong');
  await shot(p, '105-machine-wrong-phone');
  await press('Try a word');
  await word.fill('aba');
  await press('To the end');
  await p.getByTestId('lang-says').getByText(/isn’t taken/).waitFor();
  await lang.fill('start S\naccept yes\nS a -> one\none b -> yes\nyes a,b -> yes\nS b -> no\none a -> no\nno a,b -> no');
  await press('Check');
  await right();
  check(true, 'a machine that differs from the solution, but takes the same words, is right');
  await next();

  // A machine with guesses can be in several states.
  for (const [n, states] of [['a', 'AB'], ['b', 'AC'], ['a', 'AB'], ['b', 'AC']]) {
    for (const s of states) await state(s);
    await press(`After ${n}: 2`);
  }
  await press('Taken');
  await right();
  await shot(p, '106-guesses-phone');
  check(true, 'with guesses, every state it can be in is tapped');
  await next();

  await word.fill('ab');
  await press('Check');
  await problem.getByText(/is taken by the second/).waitFor();
  await word.fill('ba');
  await press('Check');
  await right();
  check(true, 'a word that tells two expressions apart is found');
  await next();

  // The pumping game: a word that's too short, then a win.
  await word.fill('aabb');
  await press('Play this word');
  await p.getByTestId('split').waitFor();
  await press('Another word');
  await word.fill('aaaabbbb');
  await press('Play this word');
  await press('Once');
  await problem.getByText(/still in the language/).waitFor();
  await press('Twice');
  await right();
  await shot(p, '107-pumping-phone');
  check(true, 'the pumping game can be won');
  await next();

  // One word, two trees; the same tree twice doesn't count.
  const rule = async (...which) => { for (const r of which) await press(r === 'S' ? 'S → S S' : 'S → ( )'); };
  await rule('S', 'S', '(', '(', '(');
  await problem.getByText(/one tree/).waitFor();
  await rule('S', 'S', '(', '(', '(');
  await problem.getByText(/same tree/).waitFor();
  for (let i = 0; i < 5; i++) await press('Undo');
  await rule('S', '(', 'S', '(', '(');
  await right();
  await soon(async () => (await feedback.getByTestId('tree').count()) === 2, 'a word is derived in two ways, and both trees are drawn');
  await shot(p, '108-two-trees-phone');
  await next();

  // A Turing machine is judged by what it leaves.
  await lang.fill('start go\naccept done\ngo 0,1 -> R go\ngo _ -> 1 S done');
  await press('Check');
  await problem.waitFor();
  await lang.fill(cardOf('tape/append').solution.join('\n'));
  await press('Check');
  await right();
  check(true, 'a Turing machine is judged by what it leaves on the tape');
  await next();

  // The capstone: a grammar against camxes.
  await press('Run the tests');
  await problem.waitFor({ timeout: 90_000 });
  await shot(p, '109-grammar-wrong-phone');
  await p.getByTestId('program-input').fill(cardOf('lojban-last/lojban-grammar').solution.join('\n'));
  await press('Run the tests');
  await right();
  check(true, 'a grammar is compared with camxes on thousands of rows of words');
  await next();

  // A lesson with a machine that can be stepped through and changed.
  await p.reload();
  await p.getByRole('button', { name: /^Automata and formal languages/ }).click();
  await press('Read the lesson: Building Turing machines');
  const live = p.getByTestId('live-lang').first();
  await live.getByRole('button', { name: 'Step', exact: true }).click();
  await live.getByRole('button', { name: 'To the end' }).click();
  await soon(async () => /1100/.test(await live.getByTestId('lang-says').textContent()), 'a Turing machine in a lesson adds one');
  await shot(p, '110-automata-lesson-phone');
  await live.getByRole('button', { name: 'Change it' }).click();
  await live.getByTestId('lang-input').fill('start right\naccept right');
  await live.getByText('0 of 0').waitFor();
  await live.getByTestId('lang-input').fill('start right\nright 0 ->');
  await live.getByTestId('slip').waitFor();
  await live.getByRole('button', { name: 'Back to the example' }).click();
  await live.getByTestId('machine').waitFor();

  // The Lab, offline.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Machines' }).click();
  await p.getByRole('tab', { name: 'Expression', exact: true }).click();
  await press('The smallest machine');
  await soon(async () => ((await lang.inputValue()).match(/->/g) ?? []).length === 8, 'an expression is turned into its smallest machine');
  await press('Compare it with another');
  await p.getByRole('textbox', { name: 'The other one' }).fill('(a|b)*ab');
  await soon(async () => /differ/.test(await p.getByTestId('compared').textContent()), 'two languages are compared');
  await p.getByRole('textbox', { name: 'The other one' }).fill('(a|b)*abb');
  await soon(async () => /exactly the same/.test(await p.getByTestId('compared').textContent()), 'and are proved to be the same');
  await shot(p, '111-machine-lab-phone');
  await p.getByRole('tab', { name: 'Rules in order' }).click();
  await press('Open camxes’s grammar');
  await p.waitForFunction(() => document.querySelector('[data-testid=word-input]').value === 'mi nelci lo mlatu', null, { timeout: 30_000 });
  await p.getByTestId('lang-says').getByText('It fits, from beginning to end.').waitFor({ timeout: 30_000 });
  await word.fill('mi nelci lo lo');
  await p.getByTestId('lang-says').getByText(/It fits only|It doesn’t fit/).waitFor({ timeout: 30_000 });
  await shot(p, '112-camxes-lab-phone');
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'all of camxes runs in the Lab from its own text, and it fits a phone');
  await c.close();
});

section('Modal logic (phone)', async () => {
  const { c, p } = await seededPhone('modal', ['truth-at/box-1', 'scope/no-split', 'strict/box-and', 'new-worlds/dia-and-no', 'until/u-build', 'muddy/cube', 'no-third/dem', 'third/k-and'].map((x) => `modal/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).click();
  const right = () => feedback.getByText(/Right\./).first().waitFor();
  const next = () => p.getByRole('button', { name: /Good|Hard|Again/ }).first().click();
  const world = (w) => p.locator(`[data-world="${w}"]`).first().click();
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // Tap the worlds where a sentence is true; a wrong set is shown for what it is.
  await world(1);
  await press('Check');
  await feedback.getByText(/It’s true at 2, 3, 4/).waitFor();
  await shot(p, '122-worlds-phone');
  check(true, 'the worlds where a sentence is true are shown after a wrong answer');
  await next();

  // Build a model.
  const put = async (...names) => { for (const n of names) await p.getByRole('button', { name: n, exact: true }).click(); };
  await press('Add a world');
  await put('1 sees 2', 'A at 2');
  await press('Check');
  await problem.waitFor();
  await shot(p, '123-model-phone');
  await press('Add a world');
  await put('1 sees 3', 'B at 3');
  await press('Check');
  await right();
  await fits('a model with worlds');
  check(true, 'a model with worlds is built to tell two sentences apart');
  await next();

  // A proof with a strict subproof: the first try takes the box off outside.
  await press('+ Line');
  await p.getByLabel('Line 2 formula').fill('A & B');
  await p.getByLabel('Line 2 rule').fill('□E 1');
  await press('Check proof');
  await p.getByText(/strict subproof/).first().waitFor();
  await press('Delete line 2');
  await press('+ Strict subproof');
  for (const [i, [f, rule]] of [['A ∧ B', '□E 1'], ['A', '∧E 3']].entries()) {
    await press('+ Line');
    await p.getByLabel(`Line ${i + 3} formula`).fill(f);
    await p.getByLabel(`Line ${i + 3} rule`).fill(rule);
  }
  await press('End subproof');
  await p.getByLabel('Line 5 formula').fill('[]A');
  await p.getByLabel('Line 5 rule').fill('□I 2-4');
  await press('Check proof');
  await feedback.getByText(/Done, after 1 check/).waitFor();
  await shot(p, '124-box-proof-phone');
  check(true, 'a proof with a box is checked, and a box can’t be taken off outside a strict subproof');
  await next();

  // A tree, one line at a time.
  const row = (n) => p.locator(`[data-row="${n}"]`).first().click();
  await row(1);
  await p.getByTestId('offers').waitFor();
  await shot(p, '125-tree-phone');
  const offer = (text) => p.getByTestId('offers').getByRole('button').filter({ hasText: text }).first().click();
  await offer(/^1\.1\s*F/);
  await problem.waitFor();
  await offer(/^1\.1\s*T/);
  await row(3);
  await offer(/^1\.1\s*F\s*A ∧ B/);
  await row(5);
  await row(2);
  await offer(/^1\.2\s*T/);
  await row(3);
  await offer(/^1\.2\s*F\s*A ∧ B/);
  await shot(p, '126-tree-growing-phone');
  await row(9);
  await feedback.getByTestId('tree-outcome').getByText(/One branch stays open/).waitFor();
  await feedback.getByTestId('worlds').waitFor();
  await shot(p, '127-tree-done-phone');
  await fits('a tree');
  check(true, 'a tree is grown line by line, and its open branch is a model');
  await next();

  // Time in a single line: moments, not worlds.
  for (let i = 0; i < 3; i++) await press('Add a world');
  await put('1 sees 2', '2 sees 3', '2 sees 4', 'M at 2', 'M at 3', 'B at 4');
  await press('Check');
  await problem.getByText(/doesn’t branch/).waitFor();
  await put('2 sees 4', '3 sees 4');
  await press('Check');
  await right();
  check(true, 'a stretch of time is built, and it mayn’t branch when it’s a single line');
  await next();

  // Knowledge: the cube of three children.
  for (const w of ['b', 'ab', 'bc', 'abc']) await world(w);
  await press('Check');
  await right();
  await shot(p, '128-knowledge-phone');
  await fits('a model of who knows what');
  check(true, 'worlds where someone knows something are tapped');
  await next();

  // Intuitionistic logic: what's true stays true.
  await press('Add a world');
  await put('1 leads to 2', 'A at 1');
  await press('Check');
  await problem.waitFor();
  await put('A at 1', 'A at 2');
  await press('Add a world');
  await put('1 leads to 3', 'B at 3');
  await press('Check');
  await right();
  check(true, 'a model that grows shows that a classical law has no constructive proof');
  await next();

  // Three values.
  const values = p.getByTestId('values-fill').locator('button.cell');
  const least = (a, b) => (a === '0' || b === '0' ? 3 : a === '½' || b === '½' ? 2 : 1);
  for (let r = 0; r < 9; r++) {
    const v = await p.getByTestId('values-fill').locator('tbody tr').nth(r).locator('td.letter').allTextContents();
    for (let i = 0; i < least(...v); i++) await values.nth(r).click();
  }
  await shot(p, '129-three-values-phone');
  await press('Check table');
  await right();
  check(true, 'a table with three values is filled in');
  await next();

  // Lessons and the Lab, offline.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Modal/ }).click();
  await press('Read the lesson: Truth at a world');
  const ask = p.getByTestId('worlds-ask').first();
  await ask.fill('◇B');
  await p.getByTestId('worlds-said').first().getByText('True at 1, 2, 3.').waitFor();
  await shot(p, '130-modal-lesson-phone');
  check(true, 'a lesson shows where any sentence is true');
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Worlds' }).first().click();
  await p.getByTestId('worlds-ask').fill('<>A -> []A');
  await p.getByTestId('worlds-said').waitFor();
  await shot(p, '131-worlds-lab-phone');
  await fits('the Lab with worlds');
  await p.getByRole('tab', { name: 'Trees', exact: true }).click();
  await press('To the end');
  await p.getByTestId('tree-outcome').getByText(/Every branch is closed/).waitFor();
  await p.getByTestId('tree-conclusion').fill('[][]B');
  await press('To the end');
  await p.getByTestId('tree-outcome').getByText(/One branch stays open/).waitFor();
  await shot(p, '132-trees-lab-phone');
  await fits('the Lab with trees');
  await p.getByRole('tab', { name: 'Proofs', exact: true }).last().click();
  await press('Check proof');
  await p.getByTestId('proof-status').getByText(/Every line is correct/).waitFor();
  await p.getByRole('tab', { name: 'Values', exact: true }).click();
  await p.getByLabel('Logic', { exact: true }).selectOption('LP');
  await p.getByTestId('values-said').getByText(/yes, on every row/).waitFor();
  await shot(p, '133-values-lab-phone');
  check(true, 'the Lab grows trees, checks proofs with boxes and works out many-valued tables');
  await c.close();
});

section('Higher-order logic and types (phone)', async () => {
  const { c, p } = await seededPhone('hol', ['putting-in/twice', 'more-inputs/swap', 'find-type/flip', 'find-type/dup', 'property-variables/no-cat-has', 'put-in/everything-true', 'antt-holes/hole-three'].map((x) => `hol/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).click();
  const right = () => feedback.getByText(/Right\./).first().waitFor();
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await feedback.waitFor({ state: 'detached' }); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // Work a term out by tapping the λ that takes what stands after it.
  const lam = (n) => p.locator('button.lam.tap').nth(n).click();
  await lam(1);
  await problem.waitFor();
  await lam(0);
  await shot(p, '134-reduce-phone');
  await lam(0);
  await lam(0);
  await right();
  await fits('a term being worked out');
  check(true, 'a λ-term is worked out by tapping, and a λ with nothing to take says so');
  await next();

  // Write a term.
  const term = p.getByTestId('lambda-input');
  await term.fill('\\f x y. f x y');
  await press('Check');
  await problem.waitFor();
  await term.fill('\\g a b. g b a');
  await press('Check');
  await right();
  check(true, 'a function is written, whatever its inputs are called');
  await next();

  // Say a type, with letters of one's own.
  const type = p.getByTestId('type-input');
  await type.fill('(A -> B -> C) -> A -> B -> C');
  await press('Check');
  await problem.waitFor();
  await type.fill('(P -> Q -> R) -> Q -> P -> R');
  await press('Check');
  await right();
  await next();
  await type.fill('(A -> A -> B) -> A -> B');
  await press('Check');
  await right();
  await shot(p, '135-type-phone');
  await fits('a type');
  check(true, 'the type of a term is said with any letters');
  await next();

  // Write a sentence that quantifies over properties; a wrong one is shown a case that tells it apart.
  const sentence = p.getByTestId('hol-input');
  await sentence.fill('∃X (X(a) & ∃x (C(x) & X(x)))');
  await press('Check');
  await problem.waitFor();
  await shot(p, '136-hol-phone');
  await sentence.fill('¬C(a)');
  await press('Check');
  await problem.getByText(/with a variable for a property/).waitFor();
  await sentence.fill('∃X (X(a) ∧ ∀x (C(x) → ¬X(x)))');
  await press('Check');
  await right();
  check(true, 'a sentence about properties is judged by what it means');
  await next();

  // A proof that puts a property in.
  await press('+ Line');
  await p.getByLabel('Line 3 formula').fill('L(a, c) → L(b, c)');
  await p.getByLabel('Line 3 rule').fill('∀E 1: \\x. L(x, c)');
  await press('+ Line');
  await p.getByLabel('Line 4 formula').fill('L(b, c)');
  await p.getByLabel('Line 4 rule').fill('→E 3, 2');
  await press('Check proof');
  await right();
  await shot(p, '137-hol-proof-phone');
  await fits('a proof of higher order');
  check(true, 'a proof puts a property in for X');
  await next();

  // AnTT itself: a hole shows its goal, a wrong answer its place, a right one passes.
  const antt = p.getByTestId('antt-input');
  const out = p.getByTestId('antt-out');
  await press('Check');
  await out.waitFor({ timeout: 90_000 });
  await out.getByText(/⊢ B/).first().waitFor();
  await shot(p, '138-antt-hole-phone');
  const sig = 'spread : {A B C : Type 0} → (A → B) × (A → C) → A → B × C\n';
  await antt.fill(`${sig}spread p a = (p.1 a, p.0 a)`);
  await press('Check');
  await out.getByText(/Line 2/).first().waitFor({ timeout: 90_000 });
  await antt.fill(`${sig}spread p a = (p.0 a, p.1 a)`);
  await press('Check');
  await right();
  await fits('an AnTT file');
  check(true, 'AnTT runs on the phone: it shows a goal, refuses a wrong proof and accepts a right one');
  await next();

  // Offline, after it has been used once: a lesson, and every side of the Lab.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Higher-order/ }).click();
  await press('Read the lesson: Working out is putting in');
  await p.getByTestId('steps-said').first().waitFor();
  await shot(p, '139-lambda-lesson-phone');
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Types' }).first().click();
  await p.getByTestId('lab-term').fill('\\f x. f (f x)');
  await p.getByTestId('typed-said').waitFor();
  await shot(p, '140-terms-lab-phone');
  await fits('the Lab with terms');
  await p.getByRole('tab', { name: 'Sentences', exact: true }).click();
  await p.getByTestId('lab-hol').fill('∀X (X(a) → X(b)) → a = b');
  await p.getByTestId('lab-hol-said').getByText(/True in every model/).waitFor();
  await p.getByRole('tab', { name: 'Proofs', exact: true }).last().click();
  await press('Check proof');
  await p.getByTestId('proof-status').getByText(/Every line is correct/).waitFor();
  await p.getByRole('tab', { name: 'AnTT', exact: true }).click();
  await press('Check');
  await out.waitFor({ timeout: 90_000 });
  await shot(p, '141-antt-lab-phone');
  await antt.fill('from std.Path use ◌≡◌, refl\nfrom std.Nat use ℕ, ◌+◌, add_comm\n\nswap : (n m : ℕ) → n + m ≡ m + n\nswap = add_comm');
  await press('Check');
  await out.getByText(/AnTT accepts all of it/).waitFor({ timeout: 90_000 });
  await fits('the Lab with AnTT');
  check(true, 'the Lab works terms out, tries sentences, checks proofs and runs AnTT with its library, offline');
  await c.close();
});

if (!isDraft('rattle')) section('Rattle (phone)', async () => {
  const { c, p } = await seededPhone('rattle', ['moving/used-after', 'moving/chain', 'ensures/smaller', 'never-crashes/ends-in-consonant'].map((x) => `rattle/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const right = (timeout = 30_000) => feedback.getByText(/Right\./).first().waitFor({ timeout });
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await p.waitForTimeout(150); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);
  const cardOf = (id) => JSON.parse(readFileSync('content/rattle/course.json', 'utf8')).decks.flatMap((d) => d.cards).find((k) => k.id === `rattle/${id}`);

  // Tap the place that the compiler refuses.
  const spots = cardOf('moving/used-after');
  await p.locator('[data-spot]').first().waitFor();
  const places = await p.locator('[data-spot]').count();
  const wrong = [...Array(places).keys()].find((n) => !spots.right.includes(n));
  await p.locator(`[data-spot="${wrong}"]`).click();
  await press('Check');
  await problem.waitFor();
  for (const n of spots.right) await p.locator(`[data-spot="${n}"]`).click();
  await press('Check');
  await right();
  await shot(p, '154-spots-phone');
  await fits('a program with places to tap');
  check(true, 'the line that the compiler refuses is found by tapping');
  await next();

  // What does it print?
  await p.getByTestId('output-input').fill(cardOf('moving/chain').answer);
  await press('Check');
  await right();
  await next();

  // A contract: one that promises too little, then a right one.
  const promise = cardOf('ensures/smaller');
  const antt = p.getByTestId('antt-input');
  await antt.fill(promise.others[0].answer.join('\n'));
  await press('Check');
  await problem.waitFor({ timeout: 90_000 });
  await shot(p, '155-promise-phone');
  await fits('a contract that promises too little');
  await antt.fill(promise.solution.join('\n'));
  await press('Check');
  await right(60_000);
  check(true, 'a contract is judged by proof: too little is told apart from right');
  await next();

  // A program: without a runner the learner compares it.
  const program = cardOf('never-crashes/ends-in-consonant');
  await p.getByTestId('rattle-input').fill(program.start.join('\n').replace('fn ends', 'fn other'));
  await p.getByText('This line has to stay as it is').waitFor();
  await p.getByTestId('rattle-input').fill(program.solution.join('\n'));
  await press('Compare it myself');
  await p.getByTestId('card-back').getByText('Yours is right if:').waitFor();
  await shot(p, '156-rattle-program-phone');
  await fits('a whole Rattle program');
  check(true, 'a Rattle program is compared with the app’s own when there’s no runner');
  await p.getByRole('button', { name: /Good/ }).first().click();
  await p.waitForTimeout(200);

  // The Lab, with the network off: a statement that's false, with the numbers that show it, and a true one.
  await p.goto(URL);
  await c.setOffline(true);
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Rattle', exact: true }).click();
  const out = p.getByTestId('antt-out');
  await p.getByTestId('antt-input').fill('grows : (n : ℕ) → n + 1 < 256\ngrows n = omega');
  await press('Check');
  await out.getByText(/255/).first().waitFor({ timeout: 90_000 });
  await shot(p, '157-lab-rattle-phone');
  await p.getByTestId('antt-input').fill('grows : (n : ℕ) → n < 255 → n + 1 < 256\ngrows n h = omega');
  await press('Check');
  await out.getByText(/AnTT accepts all of it/).waitFor({ timeout: 90_000 });
  await p.getByRole('tab', { name: 'A program', exact: true }).click();
  await p.getByRole('button', { name: 'Copy for Rattle' }).waitFor();
  await fits('the Lab with Rattle');
  check(true, 'the Lab proves things about Rattle programs offline and shows numbers when they’re false');
  await c.close();
});

section('Compilers (phone)', async () => {
  const ids = ['tour/bigger-digit', 'strength/plus-times', 'stack/calc', 'stack/trace-1', 'still-needed/line-1', 'sharing/share-1', 'garbage/swept-1', 'numbers-in-words/formula'].map((x) => `compilers/${x}`);
  const { c, p } = await seededPhone('compilers', ids, scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await c.setOffline(true);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const right = () => feedback.getByText(/Right\./).first().waitFor({ timeout: 30_000 });
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await p.waitForTimeout(150); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);
  const cards = JSON.parse(readFileSync('content/compilers/course.json', 'utf8')).decks.flatMap((d) => d.cards);
  const cardOf = (id) => cards.find((k) => k.id === `compilers/${id}`);

  // A program in Sprig: one that doesn't read, one that does something else, a right one.
  const sprig = cardOf('tour/bigger-digit');
  await p.getByTestId('sprig-input').waitFor();
  await p.getByTestId('sprig-input').fill('print(1');
  await press('Run the tests');
  await p.getByTestId('program-notes').waitFor();
  await p.getByTestId('sprig-input').fill(sprig.others[0].join('\n'));
  await press('Run the tests');
  await p.getByText('It should give').waitFor();
  await shot(p, '158-sprig-card-phone');
  await fits('a program in Sprig that does something else');
  await p.getByTestId('sprig-input').fill(sprig.solution.join('\n'));
  await press('Run the tests');
  await right();
  await next();

  // Brackets where the grammar puts them.
  const brackets = p.getByTestId('brackets-input');
  await brackets.fill('(1 + 2) * 3 - 4');
  await press('Check');
  await problem.waitFor();
  await brackets.fill('(1 + (2 * 3)) - 4');
  await press('Check');
  await right();
  await shot(p, '159-brackets-phone');
  await fits('an expression with its tree');
  await next();

  // What's on the stack after each line; then write for the machine, and step through it.
  await p.getByTestId('stack-2').waitFor();
  await p.getByTestId('stack-2').fill('4 10');
  await press('Check');
  await problem.getByText(/other way round/).waitFor();
  for (const [line, stack] of [[2, '10 4'], [3, '6'], [5, '18']]) await p.getByTestId(`stack-${line}`).fill(stack);
  await press('Check');
  await right();
  await shot(p, '160-stack-card-phone');
  await fits('what’s on the stack');
  await next();
  await p.getByTestId('stem-input').fill('push 1\nprint');
  await press('Check');
  await problem.waitFor();
  await p.getByTestId('stem-input').fill(cardOf('stack/calc').solution.join('\n'));
  await press('Check');
  await right();
  for (let i = 0; i < 5; i++) await press('Step');
  await shot(p, '161-stem-card-phone');
  await fits('the stack machine');
  await next();

  // What's still needed, registers, and garbage: wrong first, then right.
  await p.locator('[data-live="2.c"]').click();
  await press('Check');
  await problem.getByText(/isn’t needed/).waitFor();
  await p.locator('[data-live="2.c"]').click();
  for (const x of ['2.a', '2.b', '3.c', '4.a']) await p.locator(`[data-live="${x}"]`).click();
  await shot(p, '162-live-card-phone');
  await fits('names to tap');
  await press('Check');
  await right();
  await next();
  for (const x of ['a.r1', 'b.r1', 'c.r1', 'd.r1']) await p.locator(`[data-share="${x}"]`).click();
  await press('Check');
  await problem.getByText(/can’t share/).waitFor();
  await p.locator('[data-share="c.r2"]').click();
  await shot(p, '163-share-card-phone');
  await fits('registers to share out');
  await press('Check');
  await right();
  await next();
  await p.locator('[data-thing="B"]').click();
  await press('Check');
  await problem.getByText(/can still get at/).waitFor();
  for (const x of ['B', 'D', 'E']) await p.locator(`[data-thing="${x}"]`).click();
  await press('Check');
  await right();
  await shot(p, '164-heap-card-phone');
  await fits('a picture of memory');
  await next();

  // The same language in Lojban.
  const spati = cardOf('numbers-in-words/formula');
  await p.getByTestId('sprig-input').fill(spati.others[0].join('\n'));
  await press('Run the tests');
  await p.getByText('It should give').waitFor();
  await p.getByTestId('sprig-input').fill(spati.solution.join('\n'));
  await press('Run the tests');
  await right();
  await shot(p, '165-spati-card-phone');
  await fits('a program in Spati');
  check(true, 'all card kinds of Course 16 tell wrong from right, offline');
  await p.getByRole('button', { name: /Hard/ }).first().click();
  await p.waitForTimeout(200);

  // The Lab: a program through all its stages down to Twig, how many steps each way takes, then Spati and the stack machine.
  await p.goto(URL);
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Compiler', exact: true }).click();
  await p.getByTestId('sprig-input').fill('print(6 * 7);');
  await press('Run');
  await p.getByTestId('sprig-out').getByText('42').waitFor();
  await press('How many steps?');
  await p.getByTestId('compare').waitFor();
  for (const stage of ['Tree', 'Stack machine', 'Twig', 'Small window', 'Names', 'Fast Twig']) { await p.getByRole('tablist', { name: 'Stages' }).getByRole('tab', { name: stage, exact: true }).click(); await fits(`the Lab’s compiler at “${stage}”`); }
  await p.getByTestId('twig').getByRole('button', { name: 'Run', exact: true }).click();
  await p.getByTestId('twig-text').getByText('42').waitFor();
  await shot(p, '166-lab-compiler-phone');
  await p.getByRole('tab', { name: 'Spati', exact: true }).click();
  await p.getByRole('button', { name: 'A line of dots', exact: true }).click();
  await press('Run');
  await p.getByTestId('twig-screen').first().waitFor();
  await shot(p, '167-lab-spati-phone');
  await fits('the Lab with Spati');
  // A program that asks for a key gets keys to touch, though its machine code writes the place of the key as [r0 - 1].
  await p.getByTestId('sprig-input').fill("ko ciska li mo'e lo batke");
  await press('Run');
  await p.getByRole('tablist', { name: 'Stages' }).getByRole('tab', { name: 'Fast Twig', exact: true }).click();
  await p.getByTestId('twig').getByRole('button', { name: 'Left', exact: true }).waitFor();
  await p.getByRole('tablist', { name: 'Parts' }).getByRole('tab', { name: 'Stack machine', exact: true }).click();
  await press('To the end');
  await p.getByTestId('stem-out').getByText('42').waitFor();
  check(true, 'the Lab compiles Sprig and Spati down to Twig and runs the stack machine, offline');
  await c.close();
});

section('Networking (phone)', async () => {
  const ids = ['ethernet/tap-src', 'forwarding/longest', 'ip-header/say-inside', 'neighbours/second-round', 'send-wait/get-twice', 'which-copy/receiver', 'handshake/numbers', 'slow-start/one-missing'].map((x) => `networking/${x}`);
  const { c, p } = await seededPhone('networking', ids, scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await c.setOffline(true);
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const right = () => feedback.getByText(/Right\./).first().waitFor({ timeout: 30_000 });
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await p.waitForTimeout(150); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);
  const cards = JSON.parse(readFileSync('content/networking/course.json', 'utf8')).decks.flatMap((d) => d.cards);
  const cardOf = (id) => cards.find((k) => k.id === `networking/${id}`);
  const fill = async (kind, values) => { for (const [k, v] of Object.entries(values)) await p.getByTestId(`${kind}-${k}`).fill(String(v)); };
  const tap = (n) => p.locator(`[data-byte="${n}"]`).first().click();

  // A packet's bytes: the wrong ones, too few, all of them.
  await tap(0);
  await tap(5);
  await press('Check');
  await problem.getByText(/somewhere else/).waitFor();
  await p.locator('[data-byte="6"]').first().click();
  await press('Check');
  await problem.getByText(/only a part/).waitFor();
  await tap(11);
  await shot(p, '168-packet-card-phone');
  await fits('a packet to tap');
  await press('Check');
  await right();
  await p.locator('[data-field="eth.type"]').first().click();
  await next();

  // The line of a table, by the longest prefix.
  await p.locator('[data-route="2"]').click();
  await problem.getByText(/fits more closely/).waitFor();
  await p.locator('[data-route="0"]').click();
  await problem.getByText(/isn’t in/).waitFor();
  await p.locator('[data-route="1"]').click();
  await right();
  await shot(p, '169-forward-card-phone');
  await fits('a routing table');
  await next();

  // What stands in a field.
  await p.getByTestId('packet-input').fill('udp');
  await press('Check');
  await problem.waitFor();
  await p.getByTestId('packet-input').fill('tcp');
  await p.getByTestId('packet-input').press('Enter');
  await right();
  await next();

  // What routers believe.
  await press('Check');
  await problem.getByText(/every box/).waitFor();
  await fill('cell', { 'A.C': 5, 'B.D': 3, 'A.D': 6 });
  await press('Check');
  await problem.getByText(/One entry/).waitFor();
  await fill('cell', { 'A.C': 3 });
  await shot(p, '170-rounds-card-phone');
  await fits('tables of routers');
  await press('Check');
  await right();
  await next();

  // The bad line, played by hand, and a protocol tried against everything.
  const move = (m) => p.locator(`[data-move="${m}"]`).click();
  for (const m of ['next', 'arrive-receiver-0', 'arrive-sender-0']) await move(m);
  await press('Start over');
  for (const m of ['next', 'arrive-receiver-0', 'lose-sender-0', 'late-sender']) await move(m);
  await shot(p, '171-mishap-card-phone');
  await fits('a bad line to play');
  await move('arrive-receiver-0');
  await right();
  await next();
  const receiver = cardOf('which-copy/receiver').solution;
  const part = receiver.slice(receiver.indexOf('receiver')).join('\n');
  await p.getByTestId('protocol-input').fill(part.replace('deliver', 'delver'));
  await press('Try everything');
  await p.getByTestId('protocol-errors').waitFor();
  await p.getByTestId('protocol-input').fill(part.replace('want0: got d1 -> send a1 -> want0\n', ''));
  await press('Try everything');
  await p.getByTestId('trace').waitFor();
  await shot(p, '172-protocol-card-phone');
  await fits('a protocol that breaks');
  await p.getByTestId('protocol-input').fill(part);
  await press('Try everything');
  await right();
  await next();

  // Numbers in a conversation, and how much is on the way.
  await fill('talk', { '1.seq': 700, '2.seq': 40, '2.ack': 700, '3.seq': 701, '3.ack': 41 });
  await press('Check');
  await problem.getByText(/line 2/).waitFor();
  await fill('talk', { '2.ack': 701 });
  await shot(p, '173-talk-card-phone');
  await fits('a conversation');
  await press('Check');
  await right();
  await next();
  await fill('round', { 6: 10, 7: 1, 8: 2 });
  await press('Check');
  await problem.getByText(/round 7/).waitFor();
  await fill('round', { 7: 5, 8: 6 });
  await press('Check');
  await right();
  await shot(p, '174-window-card-phone');
  await fits('how a window grows');
  check(true, 'all card kinds of Course 17 tell wrong from right, offline');
  await p.getByRole('button', { name: /Hard/ }).first().click();
  await p.waitForTimeout(200);

  // The Lab: bytes from outside, a protocol, ways, two on one line.
  await p.goto(URL);
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Network', exact: true }).click();
  await press('Ping');
  await p.locator('summary').filter({ hasText: 'ICMP' }).first().waitFor();
  await p.getByTestId('hex-input').fill('45 00 0');
  await p.getByText(/aren’t whole bytes/).waitFor();
  await press('A name looked up');
  await fits('the Lab with a packet');
  await shot(p, '175-lab-packet-phone');
  await p.getByRole('tab', { name: 'Protocol', exact: true }).click();
  await press('Wait for an answer');
  await press('Try everything');
  await p.getByTestId('finding').getByText(/It breaks/).waitFor();
  await press('Numbers 0 and 1');
  await press('Try everything');
  await p.getByTestId('finding').getByText(/It holds/).waitFor();
  await fits('the Lab with a protocol');
  await p.getByRole('tab', { name: 'Ways', exact: true }).click();
  await p.getByTestId('links-input').fill('A-B 1, B-C 2, A-C 9');
  await fits('the Lab with ways');
  await p.getByRole('tab', { name: 'Sharing', exact: true }).click();
  await press('Lose another');
  await press('Try it with one less instead of half');
  await shot(p, '176-lab-sharing-phone');
  await fits('the Lab with two on one line');
  check(true, 'the Lab reads packets, tries protocols, and shows ways and windows');
  await c.close();
});

section('Security (phone)', async () => {
  const ids = ['attack-trees/mailbox', 'next-door/flip-ok', 'sql-injection/get-in', 'the-wall/open-web', 'the-enemy/be-enemy', 'say-whos-it/name-it'].map((x) => `security/${x}`);
  const { c, p } = await seededPhone('security', ids, scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  // The SQL-injection card needs SQLite, which loads from the network the first time (like the SQL course), so the cards run online; the Lab, all plain JavaScript, is tried offline below.
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const front = p.getByTestId('card-front');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const solved = () => p.getByRole('button', { name: /Good|Hard|Again/ }).first().waitFor({ timeout: 30_000 });
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await p.waitForTimeout(150); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);
  const cards = JSON.parse(readFileSync('content/security/course.json', 'utf8')).decks.flatMap((d) => d.cards);
  const sol = (id) => cards.find((k) => k.id === `security/${id}`).solution;

  // 1. An attack tree: too little spent leaves a way in; the cheapest safe set closes it.
  await front.waitFor();
  await press('Check');
  await problem.waitFor();
  for (const n of [/updates every week/, /a password manager/, /never send the list/]) await p.getByRole('checkbox', { name: n }).check();
  await shot(p, '177-defend-card-phone');
  await fits('an attack tree');
  await press('Check');
  await solved();
  await next();

  // 2. Memory: too few bytes don't reach the flag; the right line flips it.
  await p.getByTestId('fill-input').fill('AAAA');
  await press('Run it');
  await problem.waitFor();
  await p.getByTestId('fill-input').fill(sol('next-door/flip-ok'));
  await press('Run it');
  await solved();
  await shot(p, '178-fill-card-phone');
  await fits('a memory to fill');
  await next();

  // 3. SQL injection: a real login fails, a comment gets in.
  await p.getByTestId('field-name').fill('admin');
  await p.getByTestId('field-pw').fill('x');
  await press('Try it');
  await problem.waitFor({ timeout: 30_000 });
  const inj = sol('sql-injection/get-in');
  await p.getByTestId('field-name').fill(inj[0]);
  await p.getByTestId('field-pw').fill(inj[1]);
  await press('Try it');
  await solved();
  await shot(p, '179-crack-card-phone');
  await fits('a database to break into');
  await next();

  // 4. A firewall: a bare deny stops the web; the right rules let it through and nothing else.
  await p.getByTestId('wall-input').fill('otherwise deny');
  await press('Try every packet');
  await problem.waitFor();
  await p.getByTestId('wall-input').fill(sol('the-wall/open-web').join('\n'));
  await press('Try every packet');
  await solved();
  await shot(p, '180-wall-card-phone');
  await fits('a firewall to finish');
  await next();

  // 5. Playing the enemy: the worked attack is shown.
  await press('Show the answer');
  await solved();
  await shot(p, '181-intruder-card-phone');
  await fits('a protocol to break');
  await next();

  // 6. Fixing a protocol: the reflection stays open until the name is named.
  await press('Let the enemy try');
  await p.getByTestId('found').waitFor({ timeout: 30_000 });
  await p.getByTestId('proto-input').fill(sol('say-whos-it/name-it').join('\n'));
  await press('Let the enemy try');
  await solved();
  await shot(p, '182-secure-card-phone');
  await fits('a protocol to mend');
  check(true, 'all six card kinds of Course 18 tell wrong from right');
  await p.getByRole('button', { name: /Again/ }).first().click();
  await p.waitForTimeout(200);

  // The Lab, offline: a protocol with an enemy, a firewall, ways in, and what a password is worth — all plain JavaScript.
  await c.setOffline(true);
  await p.goto(URL);
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Security', exact: true }).click();
  await press('Look for an attack');
  await p.getByTestId('found').waitFor({ timeout: 30_000 });
  await fits('the Lab with a protocol');
  await shot(p, '183-lab-protocol-phone');
  await p.getByRole('tab', { name: 'A firewall', exact: true }).click();
  await p.getByTestId('verdict').waitFor();
  await fits('the Lab with a firewall');
  await p.getByRole('tab', { name: 'Ways in', exact: true }).click();
  await p.getByTestId('cheapest').waitFor();
  await fits('the Lab with ways in');
  await p.getByRole('tab', { name: 'A password', exact: true }).click();
  await p.getByTestId('worth-long').fill('8');
  await p.getByTestId('worth').waitFor();
  await fits('the Lab with a password');
  await shot(p, '184-lab-password-phone');
  check(true, 'the Lab runs the enemy, a firewall, attack trees and password strength, offline');
  await c.close();
});

section('Operating systems (phone)', async () => {
  const { c, p } = await seededPhone('os', ['cutting-in/rr-two', 'not-a-place/fork-address', 'pages/page-1', 'full/fifo-1', 'races/lose-one', 'locks/count-lock', 'finding/read-top', 'own-heap/round'].map((x) => `os/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const right = () => feedback.getByText(/Right\./).first().waitFor();
  const next = async () => { await p.getByRole('button', { name: /Good|Hard|Again/ }).first().click(); await feedback.waitFor({ state: 'detached' }); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // Say who runs when.
  for (const x of 'AAB') await press(x);
  await press('C');
  await press('Check');
  await problem.waitFor();
  await press('Take one back');
  for (const x of 'BCCAAB') await press(x);
  await press('Check');
  await right();
  await shot(p, '142-schedule-phone');
  await fits('who runs when');
  check(true, 'processes are given their turns by tapping, and the first wrong turn is named');
  await next();

  // What does it print?
  await p.getByTestId('output-input').fill('5');
  await press('Check');
  await right();
  await next();

  // Translate an address.
  const address = p.getByTestId('address-input');
  await address.fill('0x7f03');
  await press('Check');
  await problem.waitFor();
  await address.fill('0xcf03');
  await press('Check');
  await right();
  await shot(p, '143-translate-phone');
  await fits('an address');
  check(true, 'an address is translated by hand');
  await next();

  // Say which page goes.
  for (let i = 0; i < 3; i++) await press('There’s a free place');
  await press('B has to go');
  await problem.waitFor();
  await press('A has to go');
  await press('B has to go');
  await shot(p, '144-evict-phone');
  await press('It’s there');
  await right();
  await fits('memory that’s full');
  check(true, 'pages are thrown out by a rule, one visit at a time');
  await next();

  // Find an order that goes wrong.
  await press('Step A');
  await press('Step A');
  await press('Back one step');
  await press('Step B');
  await press('Step A');
  await press('Step B');
  await right();
  await shot(p, '145-race-phone');
  await fits('two threads');
  check(true, 'an order of steps that loses a count is found');
  await next();

  // Make it right in every order.
  await p.getByTestId('thread-A').fill('lock(m);\nn = n + 1;\nunlock(m);');
  await press('Try every order');
  await problem.waitFor();
  await p.getByTestId('thread-B').fill('lock(m);\nn = n + 1;\nunlock(m);');
  await press('Try every order');
  await right();
  await shot(p, '146-sync-phone');
  check(true, 'a lock in one thread isn’t enough, in both it is');
  await next();

  // Tap the blocks a disk reads.
  const place = (x) => p.locator(`[data-place="${x}"]`).first().click();
  for (const x of ['inode 0', 'data 0', 'inode 4', 'data 4']) await place(x);
  await press('Check');
  await right();
  await shot(p, '147-disk-phone');
  await fits('a disk');
  check(true, 'the way through a disk to a file is tapped');
  await next();

  // C, on the practice Linux: a mistake for the compiler, a wrong answer, a right one.
  const program = p.getByTestId('program-input');
  await program.fill('int round_up(int n) {\n  return n / 8 * 8 + 8\n}');
  await press('Compile and run');
  await p.getByTestId('program-notes').waitFor({ timeout: 90_000 });
  await program.fill('int round_up(int n) {\n  return n / 8 * 8 + 8;\n}');
  await press('Compile and run');
  await problem.waitFor({ timeout: 30_000 });
  await shot(p, '148-c-card-phone');
  await program.fill('int round_up(int n) {\n  return (n + 7) / 8 * 8;\n}');
  await press('Compile and run');
  await feedback.getByText(/Right\./).first().waitFor({ timeout: 30_000 });
  await fits('a C program');
  check(true, 'C is compiled and run on the phone: it shows the compiler’s complaint, a wrong result and a right one');
  await next();

  // Offline: a lesson with a program to run, and every side of the Lab.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Operating systems/ }).click();
  await press('Read the lesson: Threads');
  await p.getByTestId('lesson').waitFor();
  await press('Try it');
  await press('Compile and run');
  await p.getByTestId('reply').getByText('49').first().waitFor({ timeout: 90_000 });
  await shot(p, '149-c-lesson-phone');
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Systems' }).click();
  await press('Compile and run');
  await p.getByTestId('reply').waitFor({ timeout: 90_000 });
  await fits('the Lab with C');
  for (const [i, [tab, id]] of [['Whose turn', 'plan'], ['Memory', 'space'], ['Threads', 'threads'], ['Disk', 'disk']].entries()) {
    await p.getByRole('tab', { name: tab, exact: true }).click();
    await p.getByTestId(id).first().waitFor();
    await shot(p, `${150 + i}-lab-${id}-phone`);
    await fits(`the Lab with ${id}`);
  }
  check(true, 'lessons run C, and all five sides of the Lab work, offline');
  await c.close();
});

section('Metalogic (phone)', async () => {
  const { c, p } = await seededPhone('metalogic', ['members/write-odd', 'parts/both', 'combining/dist-proof', 'structure/build-1', 'expressing/last-two', 'resolution/all-four', 'about-numbers/odd', 'theory-q/x-plus-1'].map((x) => `metalogic/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const press = (name) => p.getByRole('button', { name, exact: true }).click();
  const right = () => feedback.getByText(/Right\./).first().waitFor();
  const next = () => p.getByRole('button', { name: /Good|Hard/ }).first().click();

  // Write out a set: what can't be read isn't a miss, a missing member is.
  const set = p.getByTestId('set-answer');
  await set.fill('{1, 3, 5');
  await press('Check');
  await problem.waitFor();
  await set.fill('{7, 5, 3, 1, 1}');
  await press('Check');
  await right();
  await soon(async () => (await p.locator('button.rate').count()) > 2, 'a set is right in any order, and a slip in writing isn’t a miss');
  await next();

  await p.getByTestId('set-A').fill('{{1}}');
  await press('Check');
  await problem.waitFor();
  await shot(p, '113-sets-phone');
  await p.getByTestId('set-A').fill('{1, 2, {1}}');
  await press('Check');
  await right();
  check(true, 'any set of which the facts hold is right');
  await next();

  // The steps of a proof, with one that doesn't belong.
  const pool = p.getByTestId('pool');
  const step = (text) => pool.getByRole('button', { name: text }).click();
  await step(/^Take any x that is in A ∪ B/);
  await press('Check');
  await problem.getByText(/start from what’s in A ∩ B/).waitFor();
  await p.getByTestId('arranged').getByRole('button').first().click();
  for (const t of [/^Take any x that is in A ∩ B/, /^Then x is in A and/, /^In particular/, /^So x is in A or/, /^x was any member/]) await step(t);
  await shot(p, '114-steps-phone');
  await press('Check');
  await right();
  check(true, 'the steps of a proof are put in order, and a step that doesn’t belong is explained');
  await next();

  // Build a structure.
  const holdsOf = p.getByRole('group', { name: 'What F holds of' }).getByRole('button');
  await holdsOf.first().click();
  await press('Check');
  await problem.waitFor();
  await holdsOf.first().click();
  await holdsOf.nth(1).click();
  await press('R(2, 1)');
  await press('Check');
  await right();
  check(true, 'a structure is built to make sentences true and false');
  await next();

  // A formula that picks out one thing in a drawn structure.
  const formula = p.getByTestId('express-input');
  await p.getByTestId('structure').waitFor();
  await formula.fill('∃y R(x,y)');
  await press('Check');
  await problem.waitFor();
  await shot(p, '115-express-phone');
  await formula.fill('∃y∃z (R(z,y) ∧ (R(y,x) ∧ ∃u R(x,u)))');
  await press('Check');
  await right();
  check(true, 'another formula that’s true of the same thing is right');
  await next();

  // Resolution: two clauses at a time.
  const clause = (n) => p.getByTestId('clauses').getByRole('button').nth(n - 1).click();
  await clause(1); await clause(1);
  for (const [a, b] of [[1, 2], [3, 4], [5, 6]]) { await clause(a); await clause(b); }
  await right();
  await feedback.getByText('□').first().waitFor();
  await shot(p, '116-resolution-phone');
  check(true, 'clauses are combined until the empty one is reached');
  await next();

  await formula.fill('∃y x = y + y');
  await press('Check');
  await problem.waitFor();
  await formula.fill('¬∃y x = 2 × y');
  await press('Check');
  await right();
  await feedback.getByTestId('number-strip').waitFor();
  await shot(p, '117-odd-numbers-phone');
  check(true, 'a formula about numbers is right if it’s true of the same numbers');
  await next();

  // A proof about numbers, typed with ' for the stroke.
  const lines = [["∀y a + y' = (a + y)'", '∀E 2'], ["a + 1 = (a + 0)'", '∀E 3'], ['a + 0 = a', '∀E 1'], ["a + 1 = a'", '=E 5, 4'], ["∀x x + 1 = x'", '∀I 6']];
  for (const [i, [f, rule]] of lines.entries()) {
    await press('+ Line');
    await p.getByLabel(`Line ${i + 3} formula`).fill(f);
    await p.getByLabel(`Line ${i + 3} rule`).fill(rule);
  }
  await press('Check proof');
  await right();
  await shot(p, '118-number-proof-phone');
  check(true, 'a proof about numbers is checked');
  await next();

  // A lesson, and the Lab, offline.
  await c.setOffline(true);
  await p.reload();
  await p.getByRole('button', { name: /^Metalogic/ }).click();
  await press('Read the lesson: Talking about numbers');
  const about = p.getByTestId('about').last();
  await soon(async () => /True of 2, 3, 5, 7, 11/.test(await about.getByTestId('number-strip').getAttribute('aria-label')), 'a lesson shows which numbers are prime by a formula');
  await shot(p, '119-metalogic-lesson-phone');
  await p.reload();
  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
  await p.getByRole('tab', { name: 'Metalogic' }).click();
  await p.getByTestId('set-said').nth(3).waitFor();
  await soon(async () => (await p.getByTestId('set-said').count()) >= 4, 'the Lab works out sets');
  await p.getByRole('tab', { name: 'Numbers', exact: true }).click();
  await p.getByTestId('number-strip').first().waitFor();
  await shot(p, '120-numbers-lab-phone');
  await p.getByRole('tab', { name: 'Prover', exact: true }).click();
  await press('Look for a proof');
  await p.getByTestId('prover').getByText(/It follows/).waitFor();
  await p.getByLabel('Conclusion').last().fill('∀x M(x)');
  await press('Look for a proof');
  await p.getByTestId('prover').getByText(/It doesn’t follow/).waitFor();
  await shot(p, '121-prover-lab-phone');
  await soon(async () => await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the prover answers both ways, and it fits a phone');
  await c.close();
});

section('Probability (phone)', async () => {
  const { c, p } = await seededPhone('probability', ['base-rates/burglar', 'separation/two-paths', 'building/plant', 'sentences/first-table', 'evidence/test', 'conditioning/repair'].map((x) => `probability/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const problem = p.getByTestId('test-problem');
  const checkIt = () => p.getByRole('button', { name: 'Check', exact: true }).click();
  const tests = p.getByRole('button', { name: 'Run the tests' });
  const next = async (n) => { await p.getByRole('button', { name: /Good|Hard/ }).first().click(); await p.getByText(new RegExp(`^${n} done`)).waitFor(); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // A number: unreadable, then right as a sum, and the same by counting.
  const number = p.getByTestId('number-input');
  await number.fill('1 /');
  await checkIt();
  await p.getByRole('alert').waitFor();
  await number.fill('0.95 / (0.95 + 9.99)');
  await p.getByText(/That comes to .*8\.7%/).waitFor();
  await checkIt();
  await feedback.getByText('Right.').waitFor();
  await soon(async () => /8\.7%/.test(await p.getByTestId('answer-number').textContent()), 'a chance can be answered with a sum, and unreadable input isn’t marked wrong');
  await shot(p, '58-chance-phone');
  await next(1);

  // Does learning about one thing tell you about another?
  await p.getByRole('button', { name: 'No, it can’t' }).click();
  await feedback.getByText('Right.').waitFor();
  await soon(async () => (await feedback.getByText(/is blocked/).count()) === 2, 'an independence question shows each path and what blocks it');
  await shot(p, '59-independent-phone');
  await next(2);

  // Building a network: a wrong table, then right.
  const builder = p.getByTestId('network-builder');
  const thing = (id) => builder.locator(`[data-id="${id}"]`);
  await fits('the network builder');
  await thing('wilts').getByRole('button', { name: 'forget' }).click();
  await thing('wilts').getByRole('button', { name: 'heatwave' }).click();
  const chances = async (id, list) => { for (const [i, x] of list.entries()) await thing(id).getByRole('textbox').nth(i).fill(x); };
  await chances('forget', ['0.3']);
  await chances('heatwave', ['20%']);
  await chances('wilts', ['0.9', '0.4', '0.5', '0.05']);
  await checkIt();
  await problem.waitFor();
  await shot(p, '60-network-phone');
  await chances('wilts', ['0.9', '0.5', '0.4', '0.05']);
  await checkIt();
  await feedback.getByText('That’s the network.').waitFor();
  await soon(async () => !(await p.getByRole('button', { name: /Easy/ }).count()), 'a network is built and checked, table by table');
  await next(3);

  // Chances for the rows of a truth table.
  const rows = p.locator('.chances').getByRole('textbox');
  for (const [i, x] of ['0.3', '0.1', '0.2', '0.4'].entries()) await rows.nth(i).fill(x);
  await checkIt();
  await problem.waitFor();
  for (const [i, x] of ['1/4', '0', '1/2', '1/4'].entries()) await rows.nth(i).fill(x);
  await checkIt();
  await feedback.getByText('Every condition holds.').waitFor();
  check(true, 'any table of chances that meets the conditions is right');
  await shot(p, '61-chances-phone');
  await next(4);

  // ProbLog, then WebPPL.
  const program = p.getByTestId('program-input');
  await program.fill('0.01::ill.\n0.9::positive :- ill.\n0.05::positive :- \\+ ill.');
  await tests.click();
  await problem.waitFor({ timeout: 40_000 });
  await program.fill('0.01::ill.\n0.9::positive :- ill.\n0.05::positive :- \\+ ill.\nevidence(positive).');
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor({ timeout: 20_000 });
  check(true, 'a ProbLog program is judged by the chances it gives');
  await shot(p, '62-problog-phone');
  await next(5);
  await tests.click();
  await problem.waitFor({ timeout: 20_000 });
  await program.fill((await program.inputValue()).replace('  return rain;', '  condition(wet);\n  return rain;'));
  await tests.click();
  await feedback.getByText('Every test passes.').waitFor({ timeout: 20_000 });
  check(true, 'a WebPPL program is judged by the distribution it gives');
  await shot(p, '63-webppl-phone');
  await p.getByRole('button', { name: /Good|Hard/ }).first().click();
  await p.getByRole('button', { name: 'Back to Today' }).first().click();

  // The Lab.
  const lab = async (tool) => {
    await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
    await p.getByRole('tab', { name: 'Probability' }).click();
    await p.getByRole('group', { name: 'Probability tools' }).getByRole('button', { name: tool }).click();
  };
  const answer = p.getByTestId('net-answer');
  await lab('Network');
  const first = await answer.textContent();
  await p.getByTestId('net-question').fill('rain | wet, sprinkler');
  await p.waitForFunction((t) => document.querySelector('[data-testid=net-answer]')?.textContent !== t, first);
  await soon(async () => Number(/([\d.]+)%/.exec(await answer.textContent())[1]) < Number(/([\d.]+)%/.exec(first)[1]), 'the Lab’s network answers questions, and explaining away shows');
  await p.getByText('How much each number matters').click();
  await fits('the network tool');
  await shot(p, '64-network-lab-phone');
  await p.getByRole('button', { name: 'Add a thing' }).click();
  await p.getByTestId('net-notes').fill('About my lawn.');
  const [copy] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save a copy' }).click()]);
  const saved = JSON.parse(readFileSync(await copy.path(), 'utf8'));
  check(JSON.stringify(saved).includes('About my lawn.') && JSON.stringify(saved).includes('thing4'), 'a network can be saved to a file');
  await p.reload();
  await lab('Network');
  await soon(async () => (await p.getByTestId('net-notes').inputValue()) === 'About my lawn.', 'and it’s still there after a reload');
  const exact = /([\d.]+)%/.exec(await answer.textContent())[1];
  const run = p.getByRole('button', { name: 'Run', exact: true });
  for (const lang of ['ProbLog', 'WebPPL']) {
    await lab('Network');
    await p.getByRole('button', { name: `As ${lang}` }).click();
    await run.click();
    await p.getByText(`${exact}%`).first().waitFor({ timeout: 40_000 });
  }
  check(true, 'the same network gives the same answer as ProbLog and as WebPPL');
  await lab('Sentences');
  await p.getByTestId('sentence-question').fill('P(A -> B)');
  await p.getByTestId('sentence-answer').getByText(/80%/).waitFor();
  check(true, 'sentences of logic get their chance from a table');
  await shot(p, '65-sentences-lab-phone');

  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await p.getByRole('button', { name: /^Probability/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Telling it what you saw', exact: true }).click();
  await p.getByTestId('lesson').getByTestId('chance-bars').first().waitFor();
  await soon(async () => await p.getByText(/67\.8%/).isVisible(), 'a lesson shows a program with the chances it gives');
  await shot(p, '66-problog-lesson-phone');

  await c.setOffline(true);
  await p.reload();
  for (const lang of ['ProbLog', 'WebPPL']) {
    await lab(lang);
    await run.click();
    await p.getByText(/55\.5%/).first().waitFor({ timeout: 40_000 });
  }
  check(true, 'ProbLog and WebPPL work offline once they have been used');
  await c.close();
});

section('Lojprob (phone)', async () => {
  const { c, p } = await seededPhone('lojprob', ['claims/write-given', 'two-clues/bob', 'capstone/own'].map((x) => `lojprob/${x}`), scale);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const feedback = p.getByTestId('feedback');
  const checkIt = () => p.getByRole('button', { name: 'Check', exact: true }).click();
  const next = async (n) => { await p.getByRole('button', { name: /Good/ }).first().click(); await p.getByText(new RegExp(`^${n} done`)).waitFor(); };
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // One sentence: a mistake, which doesn't count yet, then right.
  await p.getByTestId('jbo-input').fill("ba carvi mu cu'o'o lo nu lo tsani");
  await checkIt();
  await p.getByTestId('write-problem').waitFor({ timeout: 30_000 });
  await soon(async () => !(await feedback.count()), 'a Lojprob sentence that isn’t grammatical can be mended');
  await p.getByTestId('jbo-input').fill("lo nu ba carvi cu mu cu'o'o lo nu lo tsani cu grusi");
  await checkIt();
  await feedback.getByText('Right.').waitFor();
  await shot(p, '72-lojprob-write-phone');
  await next(1);

  // A change of mind: a sum that's off, a story that's off, then right.
  const input = p.getByTestId('update-input');
  const ILL = 'lo nu la .bob. cu bilma';
  const story = (cough, end) => ["ni'u xa la'a'o la .bob. cu bilma", `lo nu la .bob. cu kafke cu ${cough} ja'o'o ${ILL}`, `lo nu la .bob. cu glare cu xa ja'o'o ${ILL}`, `lo nu la .bob. cu kafke cu re ku'a'o lo nu la .bob. cu glare kei ${ILL}`, `ja'o ${end} la'a'o la .bob. cu bilma`].join('\n');
  await input.fill(story('ze', 'ze'));
  await checkIt();
  await p.getByTestId('update-problem').getByText(/it’s \+5/).waitFor({ timeout: 30_000 });
  check(true, 'a change of mind that forgets the overlap is caught, with the running total');
  await fits('the sum');
  await shot(p, '73-lojprob-sum-phone');
  await input.fill(story('ze', 'mu'));
  await checkIt();
  await feedback.getByText('Right.').waitFor();
  await soon(async () => !(await p.getByRole('button', { name: /Easy/ }).count()), 'the right passage is right, after a slip');
  await next(2);

  // The capstone: your own story, which needs three clues.
  const dog = 'lo gerku cu bilma';
  const two = ["ni'u re la'a'o " + dog, `lo nu lo gerku cu na citka cu xa ja'o'o lo nu ${dog}`, `lo nu lo gerku cu tatpi cu ci ja'o'o lo nu ${dog}`, `lo nu lo gerku cu tatpi cu re ku'a'o lo nu lo gerku cu na citka kei lo nu ${dog}`];
  await input.fill([...two, `ja'o mu la'a'o ${dog}`].join('\n.i '));
  await checkIt();
  await p.getByTestId('update-problem').getByText('Use at least 3 clues. This has 2.').waitFor();
  await input.fill([...two, `lo nu lo gerku cu bajra cu ni'u bi ja'o'o lo nu ${dog}`, `lo nu lo gerku cu bajra cu pa ku'a'o lo nu lo gerku cu na citka gi'e tatpi kei lo nu ${dog}`, `ja'o ni'u vo la'a'o ${dog}`].join('\n.i '));
  await checkIt();
  await feedback.getByText('It parses, it has no traps, and it adds up.').waitFor();
  check(true, 'the capstone takes any story with three clues that adds up');
  await shot(p, '74-lojprob-capstone-phone');
  await p.getByRole('button', { name: /Good/ }).first().click();
  await p.getByRole('button', { name: 'Back to Today' }).first().click();

  // The Lab: Lojban mode offers Lojprob, which finds a trap.
  const lab = async () => {
    await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Lab' }).click();
    await p.getByRole('tab', { name: 'Lojban' }).click();
  };
  await lab();
  await p.getByTestId('lojban-input').fill("ci la'a'o ba carvi");
  await p.getByRole('button', { name: /Lojprob/ }).last().click();
  await p.getByTestId('lojprob-claims').getByText(/\+3 dB, 2 to 1 \(67%\)/).waitFor({ timeout: 30_000 });
  await p.getByTestId('lojban-input').fill("la .bob. ba klama ci la'a'o");
  await p.getByTestId('lojprob-trap').waitFor();
  await soon(async () => /covers only the word before it/.test(await p.getByTestId('lojprob-trap').textContent()), 'the Lab reads Lojprob’s claims and finds a trap');
  await fits('the Lojprob side of the Lab');
  await shot(p, '75-lojprob-lab-phone');

  await p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await p.getByRole('button', { name: /^Lojprob/ }).click();
  await p.getByRole('button', { name: 'Read the lesson: Two clues, one sum', exact: true }).click();
  await p.getByTestId('lesson').waitFor();
  await shot(p, '76-lojprob-lesson-phone');

  await c.setOffline(true);
  await p.reload();
  await lab();
  await p.getByTestId('lojban-input').fill("lo nu ba carvi cu mu cu'o'o");
  await p.getByTestId('lojprob-claims').getByText(/\+5 dB/).waitFor({ timeout: 30_000 });
  check(true, 'Lojprob is read with the network off, and the Lab remembers the choice');
  await c.close();
});

section('How sure are you? (phone)', async () => {
  const basics = JSON.parse(readFileSync('content/probability/course.json', 'utf8')).decks.flatMap((d) => d.cards).filter((k) => k.kind === 'basic').slice(0, 2).map((k) => k.id);
  const { c, p } = await seededPhone('sure', [], scale, basics);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  const nav = (name) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name }).click();
  const fits = async (what) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} fits the width of a phone`);

  // On a review: how sure comes before the answer.
  await p.getByRole('button', { name: /Start today's session/ }).click();
  const before = p.getByRole('group', { name: 'How sure are you that you know it?' });
  await before.waitFor();
  await shot(p, '67-sure-card-phone');
  await before.getByRole('button', { name: '90%' }).click();
  await rateGood(p, 1);
  await before.getByRole('button', { name: '70%' }).click();
  await p.getByRole('button', { name: /Again/ }).click();
  await p.getByText(/^2 done/).waitFor();
  await soon(async () => (await before.count()) === 0, 'a review asks how sure you are, and not twice about one card');
  await p.getByRole('button', { name: 'End session' }).click();

  // Five claims, one of them reported.
  await p.getByRole('button', { name: 'Weigh some claims' }).click();
  await p.getByRole('button', { name: 'Five claims' }).click();
  const question = p.getByTestId('sure-question');
  for (let i = 0; i < 5; i++) {
    await p.getByText(`${i + 1} of 5.`).waitFor();
    if (i === 1) { await fits('a claim'); await shot(p, '68-claim-phone'); }
    await question.getByRole('button', { name: i === 4 ? '99%' : '80%', exact: true }).click();
    const answer = p.getByTestId('sure-answer');
    await answer.waitFor();
    if (i === 0) {
      await soon(async () => /^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(await answer.getByRole('link').first().getAttribute('href')), 'an answer links to its source');
      await answer.getByRole('button', { name: 'This is wrong' }).first().click();
      await answer.getByText(/Taken out/).waitFor();
    }
    if (i === 1) await shot(p, '69-claim-answer-phone');
    await p.getByRole('button', { name: /Next|Finish/ }).click();
  }
  await soon(async () => /Brier score 0\.\d{3}/.test(await p.getByTestId('round-result').textContent()), 'a round of claims ends with its Brier score');
  await p.getByRole('button', { name: 'See your chart' }).click();
  const answers = await p.getByTestId('answers').textContent();
  check(Number(answers) >= 2 && Number(answers) <= 6, `the chart counts claims and review cards, without the reported one (${answers})`);
  await soon(async () => await p.getByTestId('calibration').isVisible(), 'the calibration chart is drawn');

  // Ranges.
  await p.getByRole('button', { name: 'Three ranges' }).click();
  await p.getByLabel('From').fill('9');
  await p.getByLabel('to', { exact: true }).fill('3');
  await soon(async () => await p.getByRole('button', { name: 'That’s my range' }).isDisabled(), 'a range the wrong way round isn’t accepted');
  for (let i = 0; i < 3; i++) {
    await p.getByText(`${i + 1} of 3.`).waitFor();
    await p.getByLabel('From').fill(i === 2 ? '0.1' : '0');
    await p.getByLabel('to', { exact: true }).fill(i === 2 ? '0.2' : '99,000,000');
    if (i === 1) await shot(p, '70-range-phone');
    await p.getByRole('button', { name: 'That’s my range' }).click();
    await p.getByTestId('sure-answer').getByText(i === 2 ? 'Your range misses it.' : 'Your range holds it.').waitFor();
    await p.getByRole('button', { name: /Next|Finish/ }).click();
  }
  await p.getByRole('button', { name: 'See your chart' }).click();
  await soon(async () => (await p.getByTestId('ranges-held').textContent()).includes('2 of 3'), 'ranges are counted');

  // A forecast, and its day.
  await nav('Today');
  await p.getByRole('button', { name: /^Probability/ }).click();
  await p.getByRole('button', { name: 'Open: Forecast journal' }).click();
  await p.getByLabel('What exactly?').fill('I’ll have weighed a hundred claims');
  const inDays = (d) => new Date(Date.now() + d * 86400e3);
  await p.getByLabel('By when?').fill(await p.evaluate(() => { const d = new Date(Date.now() + 2 * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
  await p.getByLabel(/How sure\?/).fill('30');
  await p.getByRole('button', { name: 'Write it down' }).click();
  await p.getByTestId('open-forecasts').getByText(/a hundred claims/).waitFor();
  await fits('the forecast journal');
  await shot(p, '71-forecasts-phone');
  await soon(async () => (await p.getByTestId('due-forecasts').count()) === 0, 'a forecast waits for its day');
  await p.clock.setFixedTime(inDays(3));
  await c.setOffline(true);
  await p.reload();
  await p.getByText(/A forecast of yours has come due/).waitFor();
  await p.getByRole('button', { name: 'Settle it' }).click();
  await p.getByTestId('due-forecasts').getByRole('button', { name: 'It didn’t' }).click();
  await p.getByTestId('settled-forecasts').getByText(/You said 30%\. It didn’t happen/).waitFor();
  check(true, 'on its day the app asks what happened, offline too');
  await nav('Today');
  await p.getByRole('button', { name: 'Weigh some claims' }).click();
  await p.getByRole('button', { name: 'Forecasts', exact: true }).click();
  await soon(async () => (await p.getByTestId('answers').textContent()) === '1', 'a settled forecast joins the chart');
  await p.getByRole('button', { name: 'Five claims' }).click();
  await question.waitFor();
  check(true, 'claims work offline');
  await c.setOffline(false);

  // Into a backup and back.
  await nav('Settings');
  const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export backup' }).click()]);
  const saved = JSON.parse(readFileSync(await download.path(), 'utf8'));
  const kinds = saved.practice.map((r) => r.kind).sort().join(' ');
  check(kinds === 'claim claim claim claim claim doubt forecast outcome range range range sure sure', `the backup holds them all (${kinds})`);
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  watch(p2);
  await p2.goto(URL);
  await p2.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await p2.getByTestId('import-input').setInputFiles(await download.path());
  await p2.getByText(/Practice: 13 new/).waitFor();
  check(true, 'and they come back on another device');
  await c2.close();
  await c.close();
});

section('nano, and skipping a unit (phone)', async () => {
  const { c, p } = await seededPhone('skip', ['skills/editing/do-new', 'skills/wsl/'], scale);
  // The page itself pastes the command the moment "ready" first shows: a program started at once must
  // still know the screen's size.
  await p.evaluate(() => {
    const seen = new MutationObserver(() => {
      const box = document.querySelector('.xterm-helper-textarea');
      if (!box || document.querySelector('[data-testid=sandbox-status]')?.textContent !== 'Sandbox ready') return;
      seen.disconnect();
      const data = new DataTransfer();
      data.setData('text/plain', 'nano shopping.txt\r');
      box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    seen.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await p.getByRole('button', { name: /Start today's session/ }).click();
  await p.getByText('Sandbox ready').waitFor({ timeout: 90_000 });
  const keys = p.getByRole('toolbar', { name: 'Terminal keys' });
  const ctrl = async (k) => { await keys.getByRole('button', { name: 'Ctrl', exact: true }).click(); await p.keyboard.type(k); };
  await p.getByTestId('terminal').click();
  await p.locator('.xterm-rows').getByText(/GNU nano/).waitFor({ timeout: 20_000 });
  await p.keyboard.type('milk\neggs');
  await ctrl('o');
  await p.locator('.xterm-rows').getByText('Write to File: shopping.txt').waitFor();
  await soon(async () => (await p.locator('.xterm-rows > div').first().textContent()).includes('GNU nano'), 'nano draws to fit the screen');
  const size = () => p.evaluate(() => [document.querySelectorAll('.xterm-rows > div').length, document.querySelector('.xterm-screen').style.width].join());
  const before = await size();
  for (const height of [700, 780, 844]) await p.setViewportSize({ width: 390, height });
  await p.setViewportSize({ width: 800, height: 390 });
  await p.waitForFunction((was) => document.querySelector('.xterm-screen').style.width !== was, before.split(',')[1]);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction((was) => document.querySelector('.xterm-screen').style.width === was, before.split(',')[1]);
  await soon(async () => (await size()) === before, 'the terminal follows a turned phone and keeps its height');
  // Linux has to know the new width before the next key: nano draws only at a key, for the width it knows then.
  await p.locator('.sandbox-term[data-told]').waitFor();
  // Not a full-page shot: that resizes the page for a moment, and nano would be redrawing when Enter comes.
  if (shots) await p.screenshot({ path: join(shots, '38-nano-phone.png') });
  await p.keyboard.press('Enter');
  await p.locator('.xterm-rows').getByText(/Wrote 2 lines/).waitFor().catch(async (e) => { throw new Error(`${e.message}\nThe terminal shows:\n${await p.locator('.xterm-rows').innerText()}\nFocus: ${await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}`); });
  await ctrl('x');
  await p.locator('.xterm-rows').getByText(/GNU nano/).waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Check' }).click();
  await p.getByTestId('feedback').getByText('Right.').waitFor();
  check(true, 'the Ctrl key on the key row saves and leaves nano');
  await rateGood(p, 1);

  await p.getByTestId('lesson').waitFor();
  await shot(p, '39-wsl-lesson-phone');
  await p.getByRole('button', { name: /Take a short check to skip it/ }).click();
  const answers = new Map(courseCards().filter((k) => k.kind === 'choice').map((k) => [k.id, k]));
  const byPrompt = new Map([...answers.values()].map((k) => [k.prompt.replace(/[`*«»]/g, ''), k]));
  for (let i = 1; i <= 5; i++) {
    await p.getByText(new RegExp(`question ${i} of 5`)).waitFor();
    const card = byPrompt.get(await p.getByTestId('card-front').textContent());
    await p.getByRole('group', { name: 'Choices' }).getByRole('button').nth(card.answer).click();
    if (i === 1) await shot(p, '40-unit-check-phone');
    await p.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await p.getByText('5 of 5 right').waitFor();
  await p.getByRole('button', { name: 'Skip unit 4' }).click();
  await p.getByText('Unit 4: Linux on your laptop (skipped)').waitFor();
  check(true, 'passing the check skips the unit');
  await p.reload();
  await soon(async () => (await p.getByTestId('new-count').textContent()) === '0', 'its cards are no longer offered, also after a reload');
  await p.getByRole('button', { name: /^Computer skills/ }).click();
  await p.getByRole('button', { name: 'Study this unit after all' }).click();
  await p.getByRole('button', { name: '← Today' }).click();
  await soon(async () => Number(await p.getByTestId('new-count').textContent()) > 0, 'and it can be brought back');
  await c.close();
});

try {
  const todo = sections.filter((x) => x.name.includes(process.env.ONLY ?? ''));
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let x = todo.shift(); x; x = todo.shift()) {
      const lines = [x.name];
      try {
        await output.run(lines, x.run);
      } catch (e) {
        if (!failed) { failed = true; for (const page of lines.pages ?? []) if (!page.isClosed()) lines.push(...await lookAt(page)); }
        throw e;
      } finally {
        console.log(lines.join('\n'));
      }
    }
  }));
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
