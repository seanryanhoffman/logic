import type { PageCard, PageFiles } from '../engine/types';
import type { JsError } from './engine';
import { checkInFrame, documentOf, type PageDone } from './page';

const TIME_LIMIT_MS = 8_000;
const DEFAULT_WIDTH = 360;
let count = 0;

/** What one test found, for the learner; null when it's as it should be. */
export function verdict(that: string, d: PageDone | null): { that?: string; text?: string; error?: JsError } | null {
  if (!d) return { text: 'The page didn’t answer in time. Does its script go on without end?' };
  if (d.trouble) return d.trouble.type === 'stopped' ? { text: 'The script went on without end, so it was stopped.' } : { error: d.trouble };
  return d.fail ? { that, text: d.fail } : null;
}

/** Opens the learner's page afresh for each of the card's tests, up to the first that fails. */
export async function tryPage(card: Pick<PageCard, 'tests'>, page: PageFiles) {
  for (const t of card.tests) {
    const id = `tried-${++count}`;
    const width = t.width ?? DEFAULT_WIDTH;
    const doc = documentOf({ id, page, stored: t.stored, test: t.js.join('\n'), width });
    const v = verdict(t.that, await checkInFrame(doc, id, width, TIME_LIMIT_MS));
    if (v) return v;
  }
  return null;
}
