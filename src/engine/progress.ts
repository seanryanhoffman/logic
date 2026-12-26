import type { PracticeRecord } from './practice';
import type { CardState } from './scheduler';
import { SIDE_SHARE } from './session';
import { studyDayStart } from './time';
import type { CardDef, CourseDef, ReviewRecord } from './types';
import { skippedCards } from './units';

// The progress page's numbers, all worked out from the review log and the bundled courses.
// No streaks (the design rules them out): everything here is about what you know and how fast
// the courses are moving, not about unbroken days.

const DAY = 86_400_000;
/** A card counts as solid once the scheduler expects you to still recall it in three weeks. */
export const SOLID_DAYS = 21;
/** Pace is measured over this many study days back from today. */
export const PACE_WINDOW_DAYS = 14;

export interface CourseProgress {
  id: string;
  title: string;
  cards: number;
  started: number;
  solid: number;
  /** Cards passed over because the unit's check showed they're known already. */
  skipped: number;
  lessons: number;
  lessonsStarted: number;
  /** The day this course's last new card is expected, or null if it's already fully started. */
  finish: Date | null;
}

export interface Progress {
  /** Share of reviews in the last 30 days (not counting each card's first sight) that you recalled. */
  retention: { rate: number; reviews: number } | null;
  cardsStarted: number;
  cardsSolid: number;
  /** Proofs written that the checker accepted: distinct cards, and every accepted attempt. */
  proofsSolved: number;
  proofsWritten: number;
  /** For language courses: words studied, sentences written on cards that were accepted, minutes on
   *  speaking cards, and lines of your own (the daily line and answers to Claude). */
  language: { words: number; written: number; minutesSpeaking: number; lines: number };
  /** Minutes spent answering and practising, over the last 7 study days. */
  minutesLast7: number;
  /** Days with any review or practice in the last 30 study days. */
  daysStudiedLast30: number;
  /** New cards per day used for the projections, and whether it comes from your history. */
  pace: { perDay: number; measured: boolean };
  courses: CourseProgress[];
}

export interface ProgressInput {
  courses: readonly CourseDef[];
  records: readonly ReviewRecord[];
  practice?: readonly PracticeRecord[];
  states: ReadonlyMap<string, CardState>;
  now: Date;
  /** The daily cap on new cards, used for the pace until there is a week of history. */
  newCardsPerDay: number;
}

/** A practice screen left open in the background isn't practice, so one go counts for this much at most. */
const PRACTICE_CAP_MS = 10 * 60_000;

export function isSolid(s: CardState): boolean {
  if (!s.lastReviewAt) return false;
  return (s.dueAt.getTime() - new Date(s.lastReviewAt).getTime()) / DAY >= SOLID_DAYS;
}

export function computeProgress({ courses, records, practice = [], states, now, newCardsPerDay }: ProgressInput): Progress {
  const today = studyDayStart(now).getTime();
  const dayOf = (t: number) => Math.floor((t - today) / DAY); // 0 today, -1 yesterday, ...
  const cardOf = new Map<string, CardDef>();
  for (const c of courses) for (const d of c.decks) for (const k of d.cards) cardOf.set(k.id, k);

  // First sight of each card, and the retention and proof counts.
  const firstSeen = new Map<string, number>();
  let recalled = 0;
  let counted = 0;
  const proofsSolved = new Set<string>();
  let proofsWritten = 0;
  const words = new Set<string>();
  let written = 0;
  let msSpeaking = 0;
  let msLast7 = 0;
  const studyDays = new Set<number>();
  for (const r of [...records].sort((a, b) => a.reviewedAt - b.reviewedAt)) {
    const card = cardOf.get(r.cardId);
    if (!card) continue; // a card that no longer ships, or an entry about a whole unit
    const day = dayOf(r.reviewedAt);
    const first = !firstSeen.has(r.cardId);
    if (first) firstSeen.set(r.cardId, r.reviewedAt);
    if (!first && day > -30) {
      counted++;
      if (r.rating > 1) recalled++;
    }
    if (card.kind === 'word') words.add(card.word);
    if ((card.kind === 'write' || card.kind === 'think') && r.rating > 1) written++;
    if (card.kind === 'say') msSpeaking += r.durationMs;
    if (card.kind === 'proof' && r.rating > 1) {
      proofsSolved.add(r.cardId);
      proofsWritten++;
    }
    if (day > -7) msLast7 += r.durationMs;
    if (day > -30) studyDays.add(day);
  }

  for (const p of practice) {
    const day = dayOf(p.at);
    if (day > -7) msLast7 += Math.min(p.durationMs, PRACTICE_CAP_MS);
    if (day > -30) studyDays.add(day);
  }

  // Pace: new cards introduced per day over the recent window, counted from the first study day
  // inside it, once there is a week of history. Before that, the daily cap.
  const firstDay = firstSeen.size ? dayOf(Math.min(...firstSeen.values())) : 0;
  const span = Math.min(PACE_WINDOW_DAYS, 1 - firstDay);
  const recentNew = [...firstSeen.values()].filter((t) => dayOf(t) > -PACE_WINDOW_DAYS).length;
  const measured = span >= 7 && recentNew > 0;
  const perDay = measured ? recentNew / span : newCardsPerDay;

  // Main courses come one at a time, in order; the side lane runs alongside them with its share of
  // each day's new cards (as pickNew deals them). Simulate the days until everything is started.
  const sorted = [...courses].sort((a, b) => a.order - b.order);
  const idsOf = (c: CourseDef) => c.decks.flatMap((d) => d.cards.map((k) => k.id));
  const skipped = skippedCards(courses, records, (id) => firstSeen.has(id));
  const left = new Map(sorted.map((c) => [c.id, idsOf(c).filter((id) => !firstSeen.has(id) && !skipped.has(id)).length]));
  const finishDay = new Map<string, number>();
  const lanes = { main: sorted.filter((c) => (c.lane ?? 'main') === 'main'), side: sorted.filter((c) => c.lane === 'side') };
  const remaining = (cs: CourseDef[]) => cs.reduce((n, c) => n + left.get(c.id)!, 0);
  // Fractional paces carry over from day to day so that, say, 2.5 a day finishes on time.
  const credit = { main: 0, side: 0 };
  for (let day = 0; day < 36_500 && remaining(sorted) > 0; day++) {
    const sideLeft = remaining(lanes.side);
    const mainLeft = remaining(lanes.main);
    const sideShare = sideLeft ? (mainLeft ? perDay * SIDE_SHARE : perDay) : 0;
    const mainShare = mainLeft ? perDay - sideShare : 0;
    for (const lane of ['main', 'side'] as const) {
      credit[lane] += lane === 'main' ? mainShare : sideShare;
      for (const c of lanes[lane]) {
        const n = left.get(c.id)!;
        if (!n) continue;
        const take = Math.min(n, Math.floor(credit[lane] + 1e-9));
        credit[lane] -= take;
        left.set(c.id, n - take);
        if (n - take === 0) finishDay.set(c.id, day);
        else break;
      }
      if (!remaining(lanes[lane])) credit[lane] = 0;
    }
  }
  const out: CourseProgress[] = sorted.map((c) => {
    const ids = idsOf(c);
    const started = ids.filter((id) => firstSeen.has(id)).length;
    const day = finishDay.get(c.id);
    return {
      id: c.id,
      title: c.title,
      cards: ids.length,
      started,
      solid: ids.filter((id) => {
        const s = states.get(id);
        return s ? isSolid(s) : false;
      }).length,
      skipped: ids.filter((id) => skipped.has(id)).length,
      lessons: c.decks.filter((d) => d.lesson?.length).length,
      lessonsStarted: c.decks.filter((d) => d.lesson?.length && d.cards.some((k) => firstSeen.has(k.id))).length,
      finish: day === undefined ? null : new Date(today + day * DAY),
    };
  });

  return {
    retention: counted ? { rate: recalled / counted, reviews: counted } : null,
    cardsStarted: firstSeen.size,
    cardsSolid: [...firstSeen.keys()].filter((id) => {
      const s = states.get(id);
      return s ? isSolid(s) : false;
    }).length,
    proofsSolved: proofsSolved.size,
    proofsWritten,
    language: { words: words.size, written, minutesSpeaking: Math.round(msSpeaking / 60_000), lines: practice.filter((p) => p.kind === 'journal' || p.kind === 'chat').length },
    minutesLast7: Math.round(msLast7 / 60_000),
    daysStudiedLast30: studyDays.size,
    pace: { perDay, measured },
    courses: out,
  };
}
