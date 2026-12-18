import type { CardState } from './scheduler';
import type { PlacedCard, ReviewRecord } from './types';
import { studyDayStart } from './time';

// Builds a study session: due reviews first (mixed across courses), then new cards in content order
// up to the daily cap, filling the time budget with measured answer times.

export type SessionMode = 'hour' | 'quick' | 'more';

export interface SessionItem {
  cardId: string;
  isNew: boolean;
}

export interface SessionPlan {
  items: SessionItem[];
  budgetMinutes: number;
  estimatedMinutes: number;
  dueCount: number;
  newAvailableToday: number;
}

export interface SessionInput {
  cards: readonly PlacedCard[];
  states: ReadonlyMap<string, CardState>;
  records: readonly ReviewRecord[];
  now: Date;
  newCardsPerDay: number;
  budgetMinutes: number;
  /** Quick review: due cards only. */
  dueOnly?: boolean;
  /** Cards already in the running session, so "keep going" doesn't repeat them. */
  exclude?: ReadonlySet<string>;
}

const DEFAULT_REVIEW_SECONDS = 12;
const DEFAULT_NEW_SECONDS = 30;

/** Median answer time of recent reviews, in seconds, or a default with no history. */
export function typicalSeconds(records: readonly ReviewRecord[], fallback: number): number {
  const recent = records.slice(-200).map((r) => r.durationMs / 1000).filter((s) => s > 0);
  if (recent.length < 10) return fallback;
  recent.sort((a, b) => a - b);
  return recent[Math.floor(recent.length / 2)];
}

/** How many cards were seen for the first time during the current study day. */
export function newIntroducedToday(records: readonly ReviewRecord[], now: Date): number {
  const start = studyDayStart(now).getTime();
  const firstSeen = new Map<string, number>();
  for (const r of records) {
    const t = firstSeen.get(r.cardId);
    if (t === undefined || r.reviewedAt < t) firstSeen.set(r.cardId, r.reviewedAt);
  }
  let n = 0;
  for (const t of firstSeen.values()) if (t >= start && t <= now.getTime()) n++;
  return n;
}

/** Round-robin across courses so reviews from different subjects are mixed. */
function interleave(cards: PlacedCard[]): PlacedCard[] {
  const byCourse = new Map<string, PlacedCard[]>();
  for (const c of cards) {
    const list = byCourse.get(c.courseId) ?? [];
    list.push(c);
    byCourse.set(c.courseId, list);
  }
  const lists = [...byCourse.values()];
  const out: PlacedCard[] = [];
  for (let i = 0; out.length < cards.length; i++) {
    for (const l of lists) if (i < l.length) out.push(l[i]);
  }
  return out;
}

export function buildSession(input: SessionInput): SessionPlan {
  const { cards, states, records, now, exclude } = input;
  const reviewSec = typicalSeconds(records, DEFAULT_REVIEW_SECONDS);
  const newSec = Math.max(reviewSec * 2, DEFAULT_NEW_SECONDS);
  const budgetSec = input.budgetMinutes * 60;

  const due = cards
    .filter((c) => !exclude?.has(c.card.id))
    .filter((c) => {
      const s = states.get(c.card.id);
      return s !== undefined && s.dueAt.getTime() <= now.getTime();
    })
    .sort((a, b) => states.get(a.card.id)!.dueAt.getTime() - states.get(b.card.id)!.dueAt.getTime());

  const newLeft = Math.max(0, input.newCardsPerDay - newIntroducedToday(records, now));
  const fresh = cards
    .filter((c) => !states.has(c.card.id) && !exclude?.has(c.card.id))
    .sort((a, b) => a.position - b.position)
    .slice(0, newLeft);

  const items: SessionItem[] = [];
  let used = 0;
  for (const c of interleave(due)) {
    if (used + reviewSec > budgetSec && items.length > 0) break;
    items.push({ cardId: c.card.id, isNew: false });
    used += reviewSec;
  }
  if (!input.dueOnly) {
    for (const c of fresh) {
      // A new card is usually seen two or three times on its first day; budget for that.
      if (used + newSec > budgetSec) break;
      items.push({ cardId: c.card.id, isNew: true });
      used += newSec;
    }
  }
  return {
    items,
    budgetMinutes: input.budgetMinutes,
    estimatedMinutes: Math.ceil(used / 60),
    dueCount: due.length,
    newAvailableToday: fresh.length,
  };
}

/** Within a session, a card rated Again comes back once it's due again, if that's soon enough. */
export const REQUEUE_WINDOW_MS = 30 * 60 * 1000;
