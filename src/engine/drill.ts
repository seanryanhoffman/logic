import type { ProofLineInput } from '../logic/proof';
import { ruleQuestion } from './cards';
import type { CourseDef, PlacesCard, RuleCard, WordCard } from './types';

// One-minute drills. They only use cards already studied, and they train speed: nothing here
// touches when a card comes back.

export type DrillKind = 'meaning' | 'ear' | 'places' | 'rules';

export const DRILL_NAMES: Record<DrillKind, { title: string; about: string }> = {
  meaning: { title: 'Words', about: 'See a word, pick its meaning, and back again.' },
  ear: { title: 'By ear', about: 'Hear a word, pick its meaning.' },
  places: { title: 'Places', about: 'Which place of the predicate is it?' },
  rules: { title: 'Name the rule', about: 'See a proof, say which rule gives the marked line.' },
};

export interface DrillQuestion {
  /** The card it comes from, so the same one isn't asked twice in a row. */
  from: string;
  /** What to ask, in lesson markup. Empty when the question is only heard. */
  ask: string;
  /** Lojban to play. */
  say?: string;
  /** A proof to show, with the line in question. */
  proof?: { lines: ProofLineInput[]; line: number };
  /** In lesson markup. */
  options: string[];
  answer: number;
}

type Studied = ReadonlySet<string> | ReadonlyMap<string, unknown>;
interface Pool {
  words: WordCard[];
  places: PlacesCard[];
  rules: RuleCard[];
}
const MIN_WORDS = 8;
const MIN_PLACES = 2;
const MIN_RULES = 5;

function poolOf(course: CourseDef, studied: Studied): Pool {
  const cards = course.decks.flatMap((d) => d.cards).filter((c) => studied.has(c.id));
  const words = new Map<string, WordCard>();
  for (const c of cards) if (c.kind === 'word') words.set(c.word, c);
  return { words: [...words.values()], places: cards.filter((c) => c.kind === 'places'), rules: cards.filter((c) => c.kind === 'rule') };
}

/** Which drills there's enough studied material for. */
export function drillsFor(course: CourseDef, studied: Studied): DrillKind[] {
  const p = poolOf(course, studied);
  return [
    ...(p.words.length >= MIN_WORDS ? (['meaning', 'ear'] as const) : []),
    ...(p.places.length >= MIN_PLACES ? (['places'] as const) : []),
    ...(p.rules.length >= MIN_RULES ? (['rules'] as const) : []),
  ];
}

const pick = <T,>(xs: readonly T[], random: () => number): T => xs[Math.min(xs.length - 1, Math.floor(random() * xs.length))]!;

function shuffled<T>(xs: readonly T[], random: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Four choices, one right, in random order. */
function choices(right: string, others: readonly string[], random: () => number): { options: string[]; answer: number } {
  const wrong = [...new Set(others)].filter((o) => o !== right).slice(0, 3);
  const options = shuffled([right, ...wrong], random);
  return { options, answer: options.indexOf(right) };
}

/** Endless questions of one kind. */
export function makeDrill(
  kind: DrillKind,
  course: CourseDef,
  studied: Studied,
  random: () => number = Math.random,
): () => DrillQuestion {
  const pool = poolOf(course, studied);
  const make = (): DrillQuestion => {
    if (kind === 'rules') {
      const c = pick(pool.rules, random);
      const q = ruleQuestion(c);
      return { from: c.id, ask: '', proof: { lines: q.lines, line: c.line }, options: q.choices, answer: q.choices.indexOf(q.rule) };
    }
    if (kind === 'places') {
      const c = pick(pool.places, random);
      const n = Math.floor(random() * c.places.length);
      return { from: `${c.id}#${n}`, ask: `Place ${n + 1} of «${c.word}» is…`, ...choices(c.places[n]!, shuffled(c.places, random), random) };
    }
    const c = pick(pool.words, random);
    // Two words can mean the same thing here ("one more time"), so those are never offered together.
    let others = pool.words.filter((w) => w.word !== c.word && w.meaning !== c.meaning);
    // Predicates beside predicates and little words beside little words, or the shape gives it away.
    const claims = (w: WordCard) => /\bx1\b/.test(w.meaning);
    const mixed = shuffled(others, random);
    others = [...mixed.filter((w) => claims(w) === claims(c)), ...mixed.filter((w) => claims(w) !== claims(c))];
    if (kind === 'ear') return { from: c.word, ask: '', say: c.word, ...choices(c.meaning, others.map((w) => w.meaning), random) };
    if (random() < 0.5) return { from: c.word, ask: `«${c.word}»`, ...choices(c.meaning, others.map((w) => w.meaning), random) };
    return { from: c.word, ask: c.meaning, ...choices(`«${c.word}»`, others.map((w) => `«${w.word}»`), random) };
  };
  let last = '';
  return () => {
    let q = make();
    for (let i = 0; i < 10 && q.from === last; i++) q = make();
    last = q.from;
    return q;
  };
}

export function median(ms: readonly number[]): number | undefined {
  if (!ms.length) return undefined;
  const s = [...ms].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}
