import { EMPTY, Slip, difference, readMachine, runStack, runTape, takes, walk, type Machine, type MachineForm } from './machine';
import { leftRound, inGrammar, readGrammar, showWord, splitWord, trees, wordsUpTo, groups, type Grammar } from './grammar';
import { machineOf, readExpression } from './regex';
import { readPeg, runPeg } from './peg';

export type { MachineForm };

/** Ways to say which words belong to a language. `named` is a rule in words that no simple machine can hold. */
export type LangForm = 'dfa' | 'nfa' | 'expression' | 'grammar' | 'sentences' | 'stack' | 'turing' | 'peg' | 'named';
export interface Lang { form: LangForm; text: string[] }

const count = (w: string[], l: string) => w.filter((x) => x === l).length;
/** Languages that the course talks about and that need more than states or a stack, or are easier to say than to write. */
export const NAMED: Record<string, (w: string[]) => boolean> = {
  'a^n b^n': (w) => /^a*b*$/.test(w.join('')) && count(w, 'a') === count(w, 'b'),
  'a^n b^n c^n': (w) => /^a*b*c*$/.test(w.join('')) && count(w, 'a') === count(w, 'b') && count(w, 'b') === count(w, 'c'),
  'as many a as b': (w) => count(w, 'a') === count(w, 'b'),
  'more a than b': (w) => count(w, 'a') > count(w, 'b'),
  palindrome: (w) => w.join('') === [...w].reverse().join(''),
  'the same twice': (w) => w.length % 2 === 0 && w.slice(0, w.length / 2).join('') === w.slice(w.length / 2).join(''),
  'empty word': (w) => !w.length,
  'square length': (w) => Number.isInteger(Math.sqrt(w.length)),
  'length a power of 2': (w) => w.length > 0 && Number.isInteger(Math.log2(w.length)),
  'prime length': (w) => { const n = w.length; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return n > 1; },
};

/** What a language is made into, once: reading it can fail with a Slip. */
export interface Ready { form: LangForm; has: (w: string[]) => boolean; machine?: Machine; grammar?: Grammar; spaced: boolean }

export function ready({ form, text }: Lang): Ready {
  const t = text.join('\n');
  switch (form) {
    case 'dfa': case 'nfa': { const machine = readMachine(t, form); return { form, machine, has: (w) => takes(machine, w), spaced: false }; }
    case 'expression': { const machine = machineOf(readExpression(t)); return { form, machine, has: (w) => takes(machine, w), spaced: false }; }
    case 'grammar': case 'sentences': { const grammar = readGrammar(t, form === 'sentences'); return { form, grammar, has: (w) => inGrammar(grammar, w), spaced: grammar.words }; }
    case 'stack': { const machine = readMachine(t, 'stack'); return { form, machine, has: (w) => runStack(machine, w) !== null, spaced: false }; }
    case 'turing': { const machine = readMachine(t, 'turing'); return { form, machine, has: (w) => runTape(machine, w, 20_000, 0).end === 'yes', spaced: false }; }
    case 'peg': { const g = readPeg(t); return { form, has: (w) => runPeg(g, w.join('')).tree !== null, spaced: false }; }
    case 'named': { const has = NAMED[t]; if (!has) throw new Slip(`no language called ${t}`); return { form, has, spaced: false }; }
  }
}

/** "ab" is two letters; "la gerku" (with a space) is two words. */
export const alphabet = (letters: string): string[] => (letters.includes(' ') ? letters.split(/\s+/).filter(Boolean) : [...letters]);
export const cut = (word: string, letters: string): string[] => splitWord({ words: letters.includes(' ') }, word === EMPTY ? '' : word);
export const show = (word: string[], letters: string): string => showWord({ words: letters.includes(' ') }, word);

/** Every word over the letters with at most so many of them, short ones first. */
export function* allWords(letters: string[], most: number): Generator<string[]> {
  let now: string[][] = [[]];
  for (let n = 0; ; n++) {
    yield* now;
    if (n === most) return;
    now = now.flatMap((w) => letters.map((l) => [...w, l]));
  }
}

export interface Asked {
  form: LangForm;
  letters: string;
  solution: string[];
  /** The most states or, for an expression, signs. */
  most?: number;
  /** Grammars and stronger machines are compared on every word with at most so many letters. */
  upto?: number;
  /** These words too, for PEGs and tapes, where they'd be too long or too rare among all. */
  words?: string[];
  /** A grammar has to give at most one tree to every word. */
  single?: boolean;
  /** No kind of the grammar may begin with itself. */
  noLeft?: boolean;
  /** How its tree has to group a word, such as `((1-1)-1)`. */
  grouped?: { word: string; as: string }[];
  /** What a Turing machine has to leave on its tape, instead of a yes or no. */
  tape?: [from: string, to: string][];
}

export type Finding =
  | { ok: true; size?: number }
  /** `word` is judged differently: `takes` says what the learner's own does with it. */
  | { ok: false; word: string; takes: boolean; endless?: boolean }
  | { ok: false; says: string };

const DEFAULT_UPTO = 8;
const STEPS = 20_000;

/** Whether what the learner wrote means the same as the solution. Throws a Slip if it can't be read. */
export function judge(asked: Asked, written: string): Finding {
  const letters = alphabet(asked.letters);
  const mine = ready({ form: asked.form, text: [written] });
  const wanted = ready({ form: asked.form, text: asked.solution });
  const foreign = strange(mine, letters);
  if (foreign) throw new Slip(`\`${foreign}\` isn’t one of the letters here: ${letters.map((l) => `\`${l}\``).join(', ')}.`);
  const wrong = (word: string[], own: boolean, endless = false): Finding => ({ ok: false, word: show(word, asked.letters), takes: own, ...(endless && { endless }) });

  if (asked.tape) {
    for (const [from, to] of asked.tape) {
      const r = runTape(mine.machine!, [...from], STEPS, 0);
      if (r.end === 'endless') return { ok: false, says: `With \`${from || EMPTY}\` on the tape it hadn’t stopped after ${STEPS.toLocaleString('en')} steps.` };
      if (r.tape !== to) return { ok: false, says: `With \`${from || EMPTY}\` on the tape it should leave \`${to || EMPTY}\`, but it leaves \`${r.tape || EMPTY}\`.` };
      if (r.end === 'no') return { ok: false, says: `With \`${from || EMPTY}\` on the tape it leaves the right thing, but it stops in a state that isn’t on the \`accept\` line.` };
    }
  } else if (asked.form === 'dfa' || asked.form === 'nfa' || asked.form === 'expression') {
    const d = difference(mine.machine!, wanted.machine!, letters);
    if (d) return wrong(d.word, d.first);
  } else if (mine.grammar && wanted.grammar) {
    const n = asked.upto ?? DEFAULT_UPTO;
    const [a, b] = [wordsUpTo(mine.grammar, n), wordsUpTo(wanted.grammar, n)];
    for (let len = 0; len <= n; len++) {
      const by = (x: string, y: string) => (x < y ? -1 : 1);
      const missing = [...b[len]!].filter((w) => !a[len]!.has(w)).sort(by)[0];
      const extra = [...a[len]!].filter((w) => !b[len]!.has(w)).sort(by)[0];
      if (extra !== undefined) return { ok: false, word: extra || EMPTY, takes: true };
      if (missing !== undefined) return { ok: false, word: missing || EMPTY, takes: false };
    }
    const round = asked.noLeft && leftRound(mine.grammar);
    if (round) return { ok: false, says: `It gives the right words, but \`${round}\` can still begin with itself.` };
    if (asked.single) for (const ws of a) for (const w of ws) {
      const t = trees(mine.grammar, splitWord(mine.grammar, w), 2);
      if (t.trees.length > 1 || t.round) return { ok: false, says: `It gives the right words, but there’s more than one tree for \`${w || EMPTY}\`.` };
    }
    for (const { word, as } of asked.grouped ?? []) {
      const all = trees(mine.grammar, splitWord(mine.grammar, word), 2).trees;
      const got = all[0] && groups(all[0], mine.spaced ? ' ' : '');
      if (all.length !== 1 || got !== as) return { ok: false, says: `It gives the right words, but \`${word}\` should be grouped as \`${as}\`${all.length > 1 ? ', and yours has more than one way.' : `, and yours groups it as \`${got}\`.`}` };
    }
  } else {
    const all = [...(asked.words ?? []).map((w) => cut(w, asked.letters)), ...allWords(letters, asked.upto ?? DEFAULT_UPTO)].sort((a, b) => a.length - b.length);
    for (const w of all) {
      const own = mine.has(w);
      if (own !== wanted.has(w)) return wrong(w, own, mine.form === 'turing' && runTape(mine.machine!, w, STEPS, 0).end === 'endless');
    }
  }

  const size = asked.form === 'expression' ? written.replace(/\s/g, '').length : mine.machine?.states.length;
  if (asked.most !== undefined && size !== undefined && size > asked.most) return { ok: false, says: `It takes the right words, but it has ${size} ${asked.form === 'expression' ? 'signs' : 'states'}. It can be done with ${asked.most}.` };
  return { ok: true, size };
}

/** A letter that isn't part of the language, or undefined. */
function strange(r: Ready, letters: string[]): string | undefined {
  const known = new Set([...letters, EMPTY]);
  if (r.grammar) return r.grammar.rules.flatMap((x) => x.to).find((s) => !r.grammar!.kinds.includes(s) && !known.has(s));
  if (r.machine && r.form !== 'turing') return r.machine.arrows.find((a) => !known.has(a.read))?.read;
  return undefined;
}

/** The pumping game. The app may split the word as it likes: x, y, z with |xy| at most `p` and y not empty. */
export interface Split { x: string; y: string; z: string; /** Counts with which the word falls out of the language. */ out: number[] }
export const COUNTS = [0, 1, 2, 3];
export function splits(has: (w: string[]) => boolean, word: string, p: number): Split[] {
  const w = [...word];
  const all: Split[] = [];
  for (let to = 1; to <= Math.min(p, w.length); to++) for (let from = 0; from < to; from++) {
    const [x, y, z] = [w.slice(0, from), w.slice(from, to), w.slice(to)];
    all.push({ x: x.join(''), y: y.join(''), z: z.join(''), out: COUNTS.filter((n) => !has([...x, ...Array.from({ length: n }, () => y).flat(), ...z])) });
  }
  return all;
}
/** The split that's worst for the player: one that never leaves the language, or else one with the fewest ways out. */
export const worst = (all: Split[]): Split => all.reduce((a, b) => (b.out.length < a.out.length || (b.out.length === a.out.length && b.y.length > a.y.length) ? b : a));

/** An example the learner has to find: it must be in, or out of, each language, perhaps with something before or after it. */
export interface Need { lang: Lang; in: boolean; before?: string; after?: string }
/** The first need that a word doesn't meet, or null. */
export function unmet(needs: Need[], word: string[], letters: string): Need | null {
  return needs.find((n) => ready(n.lang).has([...cut(n.before ?? '', letters), ...word, ...cut(n.after ?? '', letters)]) !== n.in) ?? null;
}

// What the cards ask, checked before anything ships (src/engine/content.ts).

const lines = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((l) => typeof l === 'string');
export function langErrors(l: Lang | undefined): string[] {
  if (!l || !lines(l.text)) return ['needs a language: its form and its lines'];
  try { ready(l); return []; } catch (e) { return [`${l.text.join(' / ')}: ${(e as Error).message}`]; }
}

export function askedErrors(a: Asked & { starter?: string[] }): string[] {
  if (typeof a.letters !== 'string' || !a.letters) return ['needs letters'];
  if (a.form === 'named') return ['a named language can’t be written'];
  const e = langErrors({ form: a.form, text: a.solution });
  if (e.length) return e;
  if (a.words !== undefined && !lines(a.words)) return ['words must be a list'];
  try {
    const f = judge(a, a.solution.join('\n'));
    if (!f.ok) return [`its own solution fails: ${'says' in f ? f.says : f.word}`];
    if (a.starter) { const s = tried(() => judge(a, a.starter!.join('\n'))); if (s && s.ok) return ['the starter is already right']; }
  } catch (x) { return [(x as Error).message]; }
  return [];
}
const tried = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };

export function walkErrors(c: { form: 'dfa' | 'nfa'; machine: string[]; word: string }): string[] {
  const e = langErrors({ form: c.form, text: c.machine });
  if (e.length) return e;
  if (!c.word) return ['needs a word'];
  const m = readMachine(c.machine.join('\n'), c.form);
  return c.form === 'dfa' && walk(m, [...c.word]).some((s) => !s.length) ? ['the machine gets stuck on the way; a walk needs an arrow for every letter'] : [];
}
export function belongsErrors(c: { lang: Lang; words: string[] }): string[] {
  const e = langErrors(c.lang);
  if (e.length) return e;
  if (!lines(c.words) || c.words.length < 3 || new Set(c.words).size !== c.words.length) return ['needs at least three different words'];
  const r = ready(c.lang);
  const n = c.words.filter((w) => r.has(splitWord({ words: r.spaced }, w === EMPTY ? '' : w))).length;
  return n === 0 || n === c.words.length ? ['some words must belong and some not'] : [];
}
export function deriveErrors(c: { grammar: string[]; sentences?: boolean; word: string; trees?: 2 }): string[] {
  const e = langErrors({ form: c.sentences ? 'sentences' : 'grammar', text: c.grammar });
  if (e.length) return e;
  const g = readGrammar(c.grammar.join('\n'), c.sentences);
  const t = trees(g, splitWord(g, c.word === EMPTY ? '' : c.word), 2);
  return t.trees.length < (c.trees ?? 1) ? [`${c.word} has only ${t.trees.length} trees`] : [];
}
export function exampleErrors(c: { letters: string; needs: Need[]; show?: Lang[]; most?: number; solution: string }): string[] {
  if (!c.letters || !Array.isArray(c.needs) || !c.needs.length) return ['needs letters and needs'];
  const e = [...c.needs.map((n) => n.lang), ...(c.show ?? [])].flatMap(langErrors);
  if (e.length) return e;
  const w = cut(c.solution, c.letters);
  if (unmet(c.needs, w, c.letters)) return ['its own solution doesn’t meet every need'];
  if (!unmet(c.needs, [], c.letters) && w.length) return ['the empty word would do; is that meant?'];
  return c.most !== undefined && w.length > c.most ? ['its own solution is too long'] : [];
}
export function pumpErrors(c: { lang: Lang; letters: string; states: number; solution: string }): string[] {
  const e = langErrors(c.lang);
  if (e.length) return e;
  const r = ready(c.lang);
  if (!Number.isInteger(c.states) || c.states < 2 || c.solution.length < c.states) return ['the solution needs at least as many letters as there are states'];
  if (!r.has([...c.solution])) return ['the solution isn’t in the language'];
  return worst(splits(r.has, c.solution, c.states)).out.length ? [] : ['with this solution the app can split the word so that it never falls out'];
}
