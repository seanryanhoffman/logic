import type { CardState } from './scheduler';
import type { CardKind, PlacedCard, ReviewRecord } from './types';
import { studyDayStart } from './time';
import { isUnitId } from './units';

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

// Rough minimum seconds per card kind, for planning: a whole proof takes far longer than a recall
// card, whatever the recent median says. Planning uses the larger of this and measured time.
const KIND_SECONDS: Record<CardKind, { review: number; first: number }> = {
  basic: { review: 0, first: 0 },
  choice: { review: 15, first: 30 },
  tfl: { review: 30, first: 60 },
  rule: { review: 12, first: 25 },
  symbolize: { review: 40, first: 75 },
  truthtable: { review: 60, first: 120 },
  fixproof: { review: 45, first: 90 },
  proof: { review: 150, first: 300 },
  task: { review: 45, first: 90 },
  evaluate: { review: 20, first: 40 },
  countermodel: { review: 90, first: 180 },
  word: { review: 0, first: 0 },
  places: { review: 15, first: 30 },
  listen: { review: 15, first: 30 },
  say: { review: 25, first: 45 },
  write: { review: 30, first: 60 },
  think: { review: 25, first: 45 },
  update: { review: 120, first: 240 },
  program: { review: 90, first: 180 },
  query: { review: 25, first: 50 },
  predict: { review: 20, first: 40 },
  code: { review: 90, first: 180 },
  page: { review: 90, first: 180 },
  output: { review: 25, first: 50 },
  tap: { review: 30, first: 60 }, growth: { review: 25, first: 50 }, arrange: { review: 45, first: 80 },
  number: { review: 30, first: 60 },
  chances: { review: 60, first: 120 },
  network: { review: 90, first: 180 },
  independent: { review: 20, first: 40 },
  model: { review: 90, first: 180 },
  sql: { review: 60, first: 120 }, rows: { review: 25, first: 50 }, result: { review: 20, first: 40 },
  chip: { review: 75, first: 150 }, wires: { review: 20, first: 40 }, bits: { review: 20, first: 35 }, asm: { review: 90, first: 180 }, trace: { review: 40, first: 60 },
  reduce: { review: 30, first: 60 }, lambda: { review: 60, first: 120 }, typeof: { review: 25, first: 50 }, hol: { review: 45, first: 90 }, holproof: { review: 150, first: 300 }, antt: { review: 100, first: 210 },
  c: { review: 90, first: 180 }, cout: { review: 25, first: 50 }, schedule: { review: 45, first: 80 }, translate: { review: 40, first: 70 }, evict: { review: 40, first: 75 }, race: { review: 45, first: 80 }, sync: { review: 100, first: 200 }, disk: { review: 40, first: 75 },
  promise: { review: 90, first: 180 }, spots: { review: 30, first: 55 }, runs: { review: 25, first: 50 }, rattle: { review: 150, first: 300 },
  sprig: { review: 90, first: 180 }, stem: { review: 60, first: 120 }, stack: { review: 35, first: 60 }, brackets: { review: 25, first: 45 }, live: { review: 35, first: 60 }, share: { review: 45, first: 80 }, heap: { review: 25, first: 45 },
  crack: { review: 45, first: 90 }, fill: { review: 45, first: 90 }, intruder: { review: 60, first: 120 }, secure: { review: 120, first: 240 }, wall: { review: 75, first: 150 }, defend: { review: 45, first: 80 },
  packet: { review: 35, first: 60 }, forward: { review: 20, first: 35 }, rounds: { review: 45, first: 80 }, talk: { review: 40, first: 70 }, mishap: { review: 45, first: 80 }, protocol: { review: 120, first: 240 }, window: { review: 35, first: 60 },
  language: { review: 75, first: 150 }, walk: { review: 25, first: 45 }, belongs: { review: 20, first: 40 }, derive: { review: 45, first: 80 }, example: { review: 30, first: 60 }, pump: { review: 45, first: 90 },
  worlds: { review: 25, first: 45 }, kripke: { review: 60, first: 120 }, tree: { review: 60, first: 100 }, values: { review: 50, first: 90 },
  set: { review: 30, first: 60 }, build: { review: 60, first: 120 }, express: { review: 60, first: 120 }, resolve: { review: 45, first: 90 }, steps: { review: 60, first: 100 },
};

/** Median answer time of recent reviews, in seconds, or a default with no history. */
export function typicalSeconds(records: readonly ReviewRecord[], fallback: number): number {
  const recent = records.slice(-200).map((r) => r.durationMs / 1000).filter((s) => s > 0);
  if (recent.length < 10) return fallback;
  recent.sort((a, b) => a - b);
  return recent[Math.floor(recent.length / 2)];
}

/** When each card was first seen. Entries about whole units (see units.ts) aren't cards. */
function firstSights(records: readonly ReviewRecord[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of records) {
    if (isUnitId(r.cardId)) continue;
    const t = out.get(r.cardId);
    if (t === undefined || r.reviewedAt < t) out.set(r.cardId, r.reviewedAt);
  }
  return out;
}

/** How many cards were seen for the first time during the current study day. */
export function newIntroducedToday(records: readonly ReviewRecord[], now: Date): number {
  const start = studyDayStart(now).getTime();
  const firstSeen = firstSights(records);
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

/** The side lane's share of each day's new cards (about 8 of the 25 minutes of new material). */
export const SIDE_SHARE = 1 / 3;

/** Today's new cards: the main course in order, with the side lane's share mixed in. A lane with
 *  nothing left gives its share to the other. */
export function pickNew(
  cards: readonly PlacedCard[],
  states: ReadonlyMap<string, unknown>,
  records: readonly ReviewRecord[],
  now: Date,
  perDay: number,
  exclude?: ReadonlySet<string>,
): PlacedCard[] {
  const laneOf = new Map(cards.map((c) => [c.card.id, c.lane]));
  const start = studyDayStart(now).getTime();
  const firstSeen = firstSights(records);
  const today = { main: 0, side: 0 };
  for (const [id, t] of firstSeen) if (t >= start && t <= now.getTime()) today[laneOf.get(id) ?? 'main']++;

  const unseen = cards.filter((c) => !states.has(c.card.id) && !exclude?.has(c.card.id)).sort((a, b) => a.position - b.position);
  const main = unseen.filter((c) => c.lane === 'main');
  const side = unseen.filter((c) => c.lane === 'side');
  const left = Math.max(0, perDay - today.main - today.side);
  let sideN = Math.min(side.length, Math.max(0, Math.ceil(perDay * SIDE_SHARE) - today.side), left);
  let mainN = Math.min(main.length, left - sideN);
  sideN = Math.min(side.length, left - mainN); // main ran out: the side lane may use the rest
  mainN = Math.min(main.length, left - sideN);
  const m = main.slice(0, mainN);
  const s = side.slice(0, sideN);
  // Spread the side lane's cards evenly through the main course's.
  const out: PlacedCard[] = [];
  const every = s.length ? Math.max(1, Math.floor(m.length / s.length)) : 0;
  let si = 0;
  m.forEach((c, i) => {
    out.push(c);
    if (every && (i + 1) % every === 0 && si < s.length) out.push(s[si++]);
  });
  while (si < s.length) out.push(s[si++]);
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

  const fresh = pickNew(cards, states, records, now, input.newCardsPerDay, exclude);

  const items: SessionItem[] = [];
  let used = 0;
  for (const c of interleave(due)) {
    const sec = Math.max(reviewSec, KIND_SECONDS[c.card.kind]?.review ?? 0);
    if (used + sec > budgetSec && items.length > 0) break;
    items.push({ cardId: c.card.id, isNew: false });
    used += sec;
  }
  if (!input.dueOnly) {
    for (const c of fresh) {
      // A new card is usually seen two or three times on its first day; budget for that.
      const sec = Math.max(newSec, KIND_SECONDS[c.card.kind]?.first ?? 0);
      if (used + sec > budgetSec) break;
      items.push({ cardId: c.card.id, isNew: true });
      used += sec;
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
