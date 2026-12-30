import type { CardDef, CardKind, CourseDef, ReviewRecord } from './types';

// Skipping a unit you already know. Passing a unit's check adds one entry to the review log, under
// the unit's own id ("course/unit-3") instead of a card's, so it syncs and backs up like every
// review and nothing is ever edited. Changing your mind adds a second entry; the latest one counts.

export const unitId = (courseId: string, n: number): string => `${courseId}/unit-${n}`;
export const isUnitId = (id: string): boolean => /^[^/]+\/unit-\d+$/.test(id);
const PASSED = 4;
const REOPENED = 1;

/** The entry that skips a unit, or brings it back. */
export function unitRecord(courseId: string, n: number, skip: boolean, deviceId: string, scheduler: string, at = Date.now()): ReviewRecord {
  return { id: crypto.randomUUID(), cardId: unitId(courseId, n), rating: skip ? PASSED : REOPENED, reviewedAt: at, durationMs: 0, deviceId, scheduler };
}

export function skippedUnits(records: readonly ReviewRecord[]): Set<string> {
  const latest = new Map<string, ReviewRecord>();
  for (const r of records) {
    if (!isUnitId(r.cardId)) continue;
    const old = latest.get(r.cardId);
    if (!old || r.reviewedAt >= old.reviewedAt) latest.set(r.cardId, r);
  }
  return new Set([...latest.values()].filter((r) => r.rating === PASSED).map((r) => r.cardId));
}

/** The cards in skipped units that were never started: these aren't offered as new. */
export function skippedCards(courses: readonly CourseDef[], records: readonly ReviewRecord[], started: (cardId: string) => boolean): Set<string> {
  const units = skippedUnits(records);
  const out = new Set<string>();
  if (units.size) for (const c of courses) for (const d of c.decks) if (d.unit !== undefined && units.has(unitId(c.id, d.unit))) for (const k of d.cards) if (!started(k.id)) out.add(k.id);
  return out;
}

// What a check asks. Doing beats recognising, but a whole proof or table takes minutes, so at most
// two of the long kinds; kinds you rate yourself can't show that you know the unit.
const LONG: CardKind[] = ['proof', 'countermodel', 'truthtable', 'fixproof', 'program', 'code', 'page', 'model', 'network', 'chances', 'build', 'kripke', 'tree', 'values', 'holproof', 'antt', 'c', 'sync', 'promise', 'rattle', 'sprig', 'stem', 'protocol', 'secure', 'wall'];
const DOING: CardKind[] = ['task', 'query', 'predict', 'output', 'arrange', 'tap', 'write', 'think', 'symbolize', 'evaluate', 'places', 'listen', 'tfl', 'rule', 'number', 'independent', 'sql', 'rows', 'result', 'chip', 'wires', 'bits', 'asm', 'trace', 'language', 'walk', 'belongs', 'derive', 'example', 'pump', 'set', 'express', 'resolve', 'steps', 'worlds', 'reduce', 'lambda', 'typeof', 'hol', 'cout', 'schedule', 'translate', 'evict', 'race', 'disk', 'spots', 'runs', 'stack', 'brackets', 'live', 'share', 'heap', 'packet', 'forward', 'rounds', 'talk', 'mishap', 'window', 'crack', 'fill', 'intruder', 'defend'];
const selfRated = (c: CardDef) => c.kind === 'basic' || c.kind === 'say' || c.kind === 'rattle' || (c.kind === 'word' && c.ask === 'meaning');
const MIN_QUESTIONS = 5;
const MAX_QUESTIONS = 8;
const MAX_LONG = 2;

/** A mix of questions from across the unit, one lesson at a time, in lesson order. */
export function checkQuestions(course: CourseDef, unit: number, random: () => number = Math.random): CardDef[] {
  const decks = course.decks.filter((d) => d.unit === unit);
  const pools = decks.map((d) => {
    const cards = d.cards.filter((c) => !selfRated(c)).map((c) => ({ c, r: random() }));
    const rank = (c: CardDef) => (LONG.includes(c.kind) ? 0 : DOING.includes(c.kind) ? 1 : 2);
    return cards.sort((a, b) => rank(a.c) - rank(b.c) || a.r - b.r).map((x) => x.c);
  });
  // With more lessons than questions, take lessons spread evenly over the unit.
  const order = pools.map((_, i) => i).filter((i) => pools[i]!.length);
  const chosen = order.length > MAX_QUESTIONS ? Array.from({ length: MAX_QUESTIONS }, (_, i) => order[Math.floor(((i + 0.5) * order.length) / MAX_QUESTIONS)]!) : order;
  const picked: { deck: number; card: CardDef }[] = [];
  let long = 0;
  for (let round = 0; picked.length < (round === 0 ? MAX_QUESTIONS : MIN_QUESTIONS) && round < 10; round++) {
    for (const i of chosen) {
      if (round > 0 && picked.length >= MIN_QUESTIONS) break;
      const at = pools[i]!.findIndex((c) => !LONG.includes(c.kind) || long < MAX_LONG);
      if (at < 0) continue;
      const [card] = pools[i]!.splice(at, 1);
      if (LONG.includes(card!.kind)) long++;
      picked.push({ deck: i, card: card! });
    }
  }
  return picked.sort((a, b) => a.deck - b.deck).map((p) => p.card);
}

/** One slip is allowed. */
export const passes = (right: number, asked: number): boolean => asked > 0 && right >= asked - 1;
