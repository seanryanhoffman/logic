import { DefaultScheduler, type Grade } from 'ts-fsrs';
import type { Rating, ReviewRecord } from './types';

// FSRS-7 through ts-fsrs, with fuzz off so replaying the same log always gives the same schedule.
export const SCHEDULER_ID = 'ts-fsrs@6.0.1/FSRS-7/r0.9';

const create = () =>
  DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9, enableFuzz: false, maximumInterval: 36_500 });

export type Scheduler = Awaited<ReturnType<typeof create>>;
export type CardState = ReturnType<Scheduler['newCard']>;

let cached: Promise<Scheduler> | undefined;

export function getScheduler(): Promise<Scheduler> {
  cached ??= create();
  return cached;
}

// Our ratings use the same numbers as FSRS grades: 1 Again, 2 Hard, 3 Good, 4 Easy.
const GRADES: Record<Rating, Grade> = { 1: 1, 2: 2, 3: 3, 4: 4 };

/** Orders records the same way on every device: by time, then by id. */
export function compareRecords(a: ReviewRecord, b: ReviewRecord): number {
  return a.reviewedAt - b.reviewedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Recomputes every reviewed card's state by replaying the log. Cards never reviewed are absent. */
export function replay(scheduler: Scheduler, records: readonly ReviewRecord[]): Map<string, CardState> {
  const states = new Map<string, CardState>();
  for (const r of [...records].sort(compareRecords)) {
    const now = new Date(r.reviewedAt);
    const card = states.get(r.cardId) ?? scheduler.newCard({ now });
    states.set(r.cardId, scheduler.review({ card, grade: GRADES[r.rating], now }).card);
  }
  return states;
}

/** Applies one new review to a card state (the same step replay takes). */
export function applyReview(scheduler: Scheduler, state: CardState | undefined, r: ReviewRecord): CardState {
  const now = new Date(r.reviewedAt);
  const card = state ?? scheduler.newCard({ now });
  return scheduler.review({ card, grade: GRADES[r.rating], now }).card;
}

/** When each rating would bring the card back, for the labels on the rating buttons. */
export function previewDue(scheduler: Scheduler, state: CardState | undefined, now: Date): Record<Rating, Date> {
  const card = state ?? scheduler.newCard({ now });
  const out = {} as Record<Rating, Date>;
  for (const p of scheduler.preview({ card, now })) out[p.grade as Rating] = p.card.dueAt;
  return out;
}

export function isDue(state: CardState, now: Date): boolean {
  return state.dueAt.getTime() <= now.getTime();
}
