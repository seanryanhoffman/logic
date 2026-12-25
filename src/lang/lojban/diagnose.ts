import type { Language } from '../pack';
import { findAll, labelOf, parts, textOf, type Tree } from '../tree';

// Plain-language help for text the parser rejects. The parser only says how far it got, so the help
// is that place, a few spelling checks, and small repairs that have been tried and do parse. A
// repair is offered as a guess: parsing says nothing about whether it's what was meant.

export interface Repair {
  text: string;
  why: string;
}

export interface Diagnosis {
  /** The text up to where it stopped making sense, the word it stopped at, and the rest. */
  before: string;
  stuck: string;
  after: string;
  /** What went wrong, in a sentence. */
  message: string;
  /** Spelling problems, each true on its own. */
  spelling: string[];
}

const LETTERS = /[^a-pr-vxzA-PR-VXZ'.,?!\s\d]/g;
const CONSONANT_END = /[bcdfgjklmnprstvxz]$/i;

/** What each class of little word needs after it, for text that stops right there. */
const NEEDS: Record<string, string> = {
  LE: 'needs a description after it, as in «lo gerku»',
  LA: 'needs a name or a description after it, as in «la .alis.»',
  SE: 'needs a predicate after it, as in «se prami»',
  CU: 'needs the main predicate after it',
  NU: 'needs a whole claim after it, as in «nu mi klama»',
  BE: 'needs something to put in the place after it',
  BEI: 'needs something to put in the place after it',
  NOI: 'needs a claim about the thing after it',
  GOI: 'needs a thing after it, as in «pe mi»',
  LI: 'needs a number after it',
  ZO: 'needs the word it quotes after it',
  NAhE: 'needs a predicate after it',
  ZOhU: 'needs the claim after it',
  A: 'needs a second thing after it, to join',
  JA: 'needs a second predicate after it, to join',
  GIhA: 'needs a second predicate after it, to join',
};

/** Where the parser stopped, in words a learner can use. */
export function diagnose(text: string, at: number, lang: Language): Diagnosis {
  const spelling: string[] = [];
  const advice: Record<string, string> = { q: 'There’s no q in Lojban: use «k».', w: 'There’s no w in Lojban: use «u», as in «ua».' };
  for (const c of new Set((text.match(LETTERS) ?? []).map((x) => x.toLowerCase()))) spelling.push(advice[c] ?? `“${c}” isn’t used in Lojban writing.`);

  // Back up to the start of the word the parser stopped in, or the one just before the gap it stopped at.
  let from = Math.min(at, text.length);
  while (from > 0 && /[\s.]/.test(text[from] ?? ' ')) from--;
  while (from > 0 && !/[\s.]/.test(text[from - 1]!)) from--;
  const rest = text.slice(from);
  const stuck = rest.match(/^[^\s.]+/)?.[0] ?? rest.slice(0, 1);
  const d = { before: text.slice(0, from), stuck, after: rest.slice(stuck.length), spelling };
  const last = !d.after.replace(/[\s.?!]/g, '');
  const entry = lang.lookup(stuck);
  if (last && entry?.selmaho && NEEDS[entry.selmaho]) return { ...d, message: `It stops too soon: «${stuck}» ${NEEDS[entry.selmaho]}.` };
  if (new RegExp(LETTERS.source).test(stuck)) return { ...d, message: `«${stuck}» can’t be a Lojban word as it’s written.` };
  if (CONSONANT_END.test(stuck)) {
    return { ...d, message: `«${stuck}» ends in a consonant, so it can only be a name. Names need a pause on each side, and usually «la» in front: «la .${stuck.toLowerCase()}.»` };
  }
  if (!lang.parse(`zo ${stuck}`).ok) return { ...d, message: `«${stuck}» isn’t shaped like any Lojban word. Check the spelling.` };
  return { ...d, message: from === 0 ? `«${stuck}» can’t start a sentence with what follows it.` : `The grammar works up to here, but «${stuck}» doesn’t fit${last ? ' at the end' : ''}.` };
}

/** Joining words that beginners mix up: «je» joins predicates, «.e» joins things, «gi'e» joins claims. */
const JOINERS = [['.e', 'je', "gi'e"], ['.a', 'ja', "gi'a"], ['.o', 'jo', "gi'o"], ['.u', 'ju', "gi'u"]];
const JOINS = ['joins two things', 'joins two predicate words', 'joins two claims about the same thing'];

/** Small changes that make the text parse: at most `limit`, found by trying them with the language's own parser. */
export function repairs(text: string, at: number, lang: Language, limit = 3): Repair[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: Repair[] = [];
  const seen = new Set([text, '']);
  const attempt = (w: string[], why: string) => {
    const t = w.join(' ');
    if (out.length >= limit || seen.has(t)) return;
    seen.add(t);
    if (lang.parse(t).ok) out.push({ text: t, why });
  };

  // Nearest first to where the parser stopped.
  let count = 0;
  let near = 0;
  for (const [i, w] of words.entries()) {
    if (count <= at) near = i;
    count += w.length + 1;
  }
  const order = words.map((_, i) => i).sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || b - a).slice(0, 8);
  const bare = (i: number) => (words[i] ?? '').replace(/^\.|\.$/g, '');
  const cls = (i: number) => lang.lookup(bare(i))?.selmaho ?? '';

  for (const i of order) {
    if (/^PA/.test(cls(i)) && /^KOhA/.test(cls(i + 1))) attempt(words.toSpliced(i, 2, words[i + 1]!, words[i]!), `whose it is («${bare(i + 1)}») comes before how many («${bare(i)}»)`);
  }
  for (const i of order) {
    if (CONSONANT_END.test(bare(i))) {
      attempt(words.toSpliced(i, 1, 'la', `.${bare(i)}.`), 'a name is introduced with «la», with a pause on each side');
      attempt(words.with(i, `.${bare(i)}.`), 'a name needs a pause on each side');
    }
    if (bare(i) === 'cu') {
      const without = words.toSpliced(i, 1);
      if (near > i + 1) attempt(without.toSpliced(near - 1, 0, 'cu'), `«cu» goes right before the main predicate, here «${bare(near)}»`);
      attempt(without, i === 0 ? '«cu» only comes after something else' : 'one «cu» is enough, right before the main predicate');
    }
    const row = JOINERS.find((g) => g.some((j) => j.replace('.', '') === bare(i)));
    if (row) row.forEach((j, n) => attempt(words.with(i, j), `«${j}» ${JOINS[n]}`));
  }
  // Leaving a word out says the least about what was meant, so it's the last resort, and never for a sentence that just stops short.
  const stopsShort = near === words.length - 1 && NEEDS[cls(near)];
  if (!out.length && !stopsShort) for (const i of order.slice(0, 4)) attempt(words.toSpliced(i, 1), `it parses without «${bare(i)}»`);
  return out;
}

/**
 * «lo zarci klama» parses, but as one thing ("a market kind of goer"), not as a sentence. If the text
 * only names things and its last description has two predicates in a row, putting «cu» between them
 * gives a full sentence.
 */
export function missingCu(tree: Tree, text: string, lang: Language): Repair | undefined {
  if (findAll(tree, (l) => l === 'sentence').length) return undefined;
  const fragment = findAll(tree, (l) => l === 'fragment').at(-1);
  if (!fragment) return undefined;
  const tanru = findAll(fragment, (l) => l === 'selbri_3').at(-1);
  if (!tanru || parts(tanru).filter((c) => labelOf(c) === 'tanru_unit' || /^selbri/.test(labelOf(c))).length < 2) return undefined;
  const last = textOf(parts(tanru).at(-1)!).trim();
  const at = text.lastIndexOf(last);
  if (at <= 0) return undefined;
  const fixed = `${text.slice(0, at)}cu ${text.slice(at)}`;
  const r = lang.parse(fixed);
  return r.ok && findAll(r.tree, (l) => l === 'sentence').length ? { text: fixed, why: `if «${last}» is what you're claiming, «cu» has to come before it; without «cu» it's part of the description` } : undefined;
}
