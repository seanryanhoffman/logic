import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll } from 'vitest';
import type { PageFiles, PageTest } from '../src/engine/types';
import { checkInFrame, documentOf, type PageDone } from '../src/js/page';
import { verdict } from '../src/js/pageClient';
import { findChrome } from '../scripts/find-chrome.mjs';

// Learners' pages, opened in a real browser the way the app opens them.

let browser: Browser | null = null;
let tab: Promise<Page> | null = null;
const open = () => (tab ??= (async () => {
  browser = await chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  // Not about:blank: a page like the app's, with an address of its own.
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><body></body>' }));
  await page.goto('http://localhost/');
  await page.evaluate(`window.checkInFrame = ${checkInFrame.toString()}`);
  return page;
})());
afterAll(async () => { await browser?.close(); browser = null; tab = null; });

let count = 0;
/** What a test finds on a page; without a test, only whether it opens without trouble. */
export async function openPage(page: PageFiles, t?: Partial<PageTest>): Promise<PageDone | null> {
  const id = `t${++count}`;
  const doc = documentOf({ id, page, stored: t?.stored, test: (t?.js ?? []).join('\n'), width: t?.width ?? 360 });
  const p = await open();
  return p.evaluate(([d, i, w]) => (window as unknown as { checkInFrame: typeof checkInFrame }).checkInFrame(d, i, w, 8000), [doc, id, t?.width ?? 360] as const);
}

/** The first thing wrong with a page, or null. */
export async function pageProblem(page: PageFiles, tests: readonly PageTest[]): Promise<string | null> {
  for (const t of tests) {
    const v = verdict(t.that, await openPage(page, t));
    if (v) return [v.that, v.text, v.error && `${v.error.type}: ${v.error.text} (line ${v.error.line})`].filter(Boolean).join(' | ');
  }
  return null;
}
