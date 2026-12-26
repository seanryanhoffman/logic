import type { CourseDef } from './types';

// Practice outside the reviews: a line written each day, timed drills, readings, sentences for
// Claude, and saying how sure you are. Each go is one record in its own log. Like the review log it only ever grows, and it
// never changes when a card comes back.

// The last six are about how sure you are (see calibration.ts): a claim weighed, a range given, how
// sure you were of a review card, a forecast, how a forecast turned out, and a fact that looks wrong.
export const PRACTICE_KINDS = ['journal', 'drill', 'reading', 'chat', 'claim', 'range', 'sure', 'forecast', 'outcome', 'doubt'] as const;
export type PracticeKind = (typeof PRACTICE_KINDS)[number];

export interface PracticeRecord {
  id: string;
  /** When it was finished, in ms. */
  at: number;
  kind: PracticeKind;
  /** The course it belongs to. */
  course: string;
  /** What was practised: the prompt, the kind of drill, the reading, the topic. */
  ref: string;
  /** What was written. */
  text?: string;
  /** For writing: 1 of 1 if the parser accepted it. For a claim, a range or an outcome: 1 or 0. */
  right?: number;
  asked?: number;
  /** Median time per answer in a drill, in ms. */
  medianMs?: number;
  /** How sure, from 0 to 1. */
  p?: number;
  /** The day a forecast is settled, in ms. */
  due?: number;
  durationMs: number;
  deviceId: string;
}

const count = (x: unknown) => x === undefined || (typeof x === 'number' && Number.isFinite(x) && x >= 0);

export function isPracticeRecord(x: unknown): x is PracticeRecord {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === 'string' && r.id.length > 0 &&
    typeof r.at === 'number' && Number.isFinite(r.at) &&
    (PRACTICE_KINDS as readonly unknown[]).includes(r.kind) &&
    typeof r.course === 'string' && typeof r.ref === 'string' &&
    (r.text === undefined || typeof r.text === 'string') &&
    count(r.right) && count(r.asked) && count(r.medianMs) && count(r.due) &&
    (r.p === undefined || (count(r.p) && (r.p as number) <= 1)) &&
    count(r.durationMs) && r.durationMs !== undefined &&
    typeof r.deviceId === 'string'
  );
}

/** What a finished go adds; the app fills in the id, the time and the device. */
export type Practised = Omit<PracticeRecord, 'id' | 'at' | 'deviceId'>;

// ---------- the daily line ----------

export interface JournalPrompt {
  jbo: string;
  en: string;
  /** The unit whose lessons it needs. */
  after: number;
}

/** The unit the learner has got to: the last one with a card studied, or 0. */
export function unitReached(course: CourseDef, studied: ReadonlySet<string> | ReadonlyMap<string, unknown>): number {
  let n = 0;
  for (const d of course.decks) if ((d.unit ?? 0) > n && d.cards.some((c) => studied.has(c.id))) n = d.unit!;
  return n;
}

const dayNumber = (d: Date): number => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

/** One prompt a day, the same all day, going round those the learner has the grammar for. */
export function promptFor(prompts: readonly JournalPrompt[], unit: number, now: Date, skip = 0): JournalPrompt | undefined {
  const fit = prompts.filter((p) => p.after <= unit);
  const from = fit.length ? fit : prompts.slice(0, 1);
  return from[(dayNumber(now) + skip) % Math.max(1, from.length)];
}

export const sameDay = (a: number, b: Date): boolean => new Date(a).toDateString() === b.toDateString();

// ---------- readings ----------

export interface Reading {
  id: string;
  title: string;
  /** Comfortable after this unit. */
  after: number;
  /** Who made it: real sentences quoted, a published text adapted, or written for this app. */
  made: 'quoted' | 'adapted' | 'written';
  intro: string;
  credit: string;
  lines: { jbo: string; en: string }[];
  questions: { q: string; choices: string[]; answer: number; explain?: string }[];
}

/** The Lojban words met so far: on word cards studied, and in lessons of decks started. */
export function wordsMet(course: CourseDef, studied: ReadonlySet<string> | ReadonlyMap<string, unknown>): Set<string> {
  const out = new Set<string>();
  const add = (t: string) => wordsOf(t).forEach((w) => out.add(w));
  for (const d of course.decks) {
    if (!d.cards.some((c) => studied.has(c.id))) continue;
    for (const b of d.lesson ?? []) {
      for (const m of JSON.stringify(b).matchAll(/«([^»]+)»/g)) add(m[1]!);
      if (typeof b === 'object' && 'jbo' in b) add(b.jbo);
    }
    for (const c of d.cards) if (c.kind === 'word' && studied.has(c.id)) add(c.word);
  }
  return out;
}

export const wordsOf = (jbo: string): string[] => jbo.toLowerCase().replace(/[’‘ʼ`]/g, "'").replace(/[.,?!]/g, ' ').split(/\s+/).filter(Boolean);

/** The share of a reading's words already met. Names count: they need no learning. */
export function shareKnown(lines: readonly { jbo: string }[], met: ReadonlySet<string>): number {
  const all = lines.flatMap((l) => wordsOf(l.jbo));
  return all.length ? all.filter((w) => met.has(w) || !/[aeiouy]$/.test(w)).length / all.length : 0;
}
