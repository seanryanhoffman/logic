import type { ChancesCard, ModelCard, ModelTest, NetworkCard, NumberCard } from '../engine/types';
import { ask, type Network } from './network';
import { evaluate, isAnswer, same, show, type Num } from './num';
import type { SolveResult } from '../python/engine';
import { checkCondition, showCondition, tableProblem } from './worlds';
import { writeValue, type WebpplResult } from './webppl';

// Grading for the probability cards, shared by the app, the content checks and the tests.

/** The exact answer of a number card: a sum, or a question to its network. */
export function numberAnswer(card: Pick<NumberCard, 'answer' | 'net'>): Num {
  if (card.net && /[a-z]\w*\s*(\||,|$)/.test(card.answer) && !/\(/.test(card.answer)) {
    const a = ask(card.net, card.answer);
    if (!a) throw new Error('what’s given can’t happen');
    return a;
  }
  return evaluate(card.answer);
}

export type Typed = { ok: true; value: Num; right: boolean } | { ok: false; problem: string };

export function gradeNumber(card: Pick<NumberCard, 'answer' | 'net' | 'within' | 'as'>, typed: string): Typed {
  let value: Num;
  try {
    value = evaluate(typed);
  } catch (e) {
    return { ok: false, problem: (e as Error).message };
  }
  const answer = numberAnswer(card);
  const right = isAnswer(value, answer, card.within);
  // "40" for 40% is a slip in writing it down, not in the sum.
  if (!right && (card.as ?? 'chance') === 'chance' && value.x > 1 && value.x <= 100 && answer.x <= 1) return { ok: false, problem: 'A chance is at most 1. For a percentage, add the % sign.' };
  return { ok: true, value, right };
}

/** Something to put right. A slip (an empty box, a sum that can't be read) isn't a failed try. */
export interface Fault { text: string; slip: boolean }

/** What's wrong with a filled-in table of chances; null when every condition holds. */
export function chancesProblem(card: Pick<ChancesCard, 'letters' | 'conditions'>, cells: readonly string[]): Fault | null {
  const p: Num[] = [];
  for (const [i, c] of cells.entries()) {
    if (!c.trim()) return { text: 'There’s still an empty box. Write 0 for a way that can’t happen.', slip: true };
    try {
      p.push(evaluate(c));
    } catch (e) {
      return { text: `Row ${i + 1}: ${(e as Error).message}`, slip: true };
    }
  }
  const t = tableProblem(p);
  if (t) return { text: t, slip: true };
  for (const c of card.conditions) {
    const r = checkCondition(c, { letters: card.letters, p });
    if (!r.ok) return { text: `Not yet: \`${showCondition(c)}\` should hold.${r.say ? ` ${r.say}${/[.]$/.test(r.say) ? '' : '.'}` : ''}`, slip: false };
  }
  return null;
}

/** The first difference between a network and the one asked for, in plain words; null when they match. */
export function networkProblem(card: Pick<NetworkCard, 'answer'>, net: Network): string | null {
  const name = (id: string) => `\`${id}\``;
  for (const want of card.answer.vars) {
    const got = net.vars.find((v) => v.id === want.id)!;
    const [a, b] = [want.parents ?? [], got.parents ?? []];
    const missing = a.filter((p) => !b.includes(p));
    const extra = b.filter((p) => !a.includes(p));
    if (extra.length) return `The description doesn’t say that ${name(want.id)} depends directly on ${extra.map(name).join(' or ')}.`;
    if (missing.length) return `Something is missing: what does ${name(want.id)} depend on?`;
  }
  for (const want of card.answer.vars) {
    const got = net.vars.find((v) => v.id === want.id)!;
    // The same table, whatever order the parents were picked in.
    const parents = want.parents ?? [];
    const order = (got.parents ?? []).map((p) => parents.indexOf(p));
    for (let r = 0; r < want.p.length; r++) {
      const bits = parents.map((_, i) => (r >> (parents.length - 1 - i)) & 1);
      const at = order.reduce((n, i) => n * 2 + bits[i]!, 0);
      if (!isAnswer(evaluate(got.p[at] ?? ''), evaluate(want.p[r]!))) {
        const when = parents.map((p, i) => `${name(p)} is ${bits[i] ? 'false' : 'true'}`).join(' and ');
        return `Look again at the chance of ${name(want.id)}${when ? ` when ${when}` : ''}.`;
      }
    }
  }
  return null;
}

// ---------- ProbLog and WebPPL programs ----------

/** The program a test runs: what's given, the learner's lines, then the test's own. */
export const modelProgram = (t: ModelTest, given: readonly string[] | undefined, program: string): string => [...(t.with ?? given ?? []), program, ...(t.then ?? [])].join('\n');

/** What a run gave, as names with chances. */
export function problogGave(r: SolveResult): Record<string, Num> | null {
  return r.answers ? Object.fromEntries(r.answers.map(([q, p]) => [q, evaluate(p)])) : null;
}
export function webpplGave(r: WebpplResult): Record<string, Num> | null {
  return r.dist ? Object.fromEntries(r.dist.map((d) => [writeValue(d.value), { f: null, x: d.p }])) : null;
}

/** What's wrong with a test's outcome; null when it's right. */
export function judgeModel(t: ModelTest, gave: Record<string, Num>, within = 1e-6): string | null {
  const want = Object.entries(t.gives).map(([k, v]) => [k, evaluate(v)] as const);
  for (const [k, p] of want) {
    const g = gave[k];
    const wanted = `\`${k}\` should have chance ${show(p)}`;
    if (!g) return `${wanted}, but it doesn’t come out at all.`;
    if (!same(g, p) && Math.abs(g.x - p.x) > within) return `${wanted}, but it has ${show(g)}.`;
  }
  const extra = Object.keys(gave).find((k) => !(k in t.gives) && gave[k]!.x > within);
  return extra ? `\`${extra}\` shouldn’t come out.` : null;
}

const DEFINED: Record<string, string> = {
  viz: 'The app has no `viz`: end the program with the distribution itself, and it’s drawn for you.',
};

/** WebPPL's own message in plain English. */
export function explainWebppl(text: string): string {
  const name = /^(\w+) is not defined/.exec(text)?.[1];
  if (name) return DEFINED[name] ?? `Nothing is called \`${name}\`. Check the spelling, and that it’s made with \`var\` before it’s used.`;
  if (/^Did you mean var/.test(text)) return 'A name can’t be changed once it’s made. Make a new one with `var` instead.';
  if (/^Unexpected end of input/.test(text)) return 'It stops too soon. A bracket or a brace is probably still open.';
  if (/^Unexpected token/.test(text)) return 'It can’t read this line. Look for a missing comma, bracket or semicolon, here or just before.';
  if (/probability zero/.test(text)) return 'No way of running the program meets the condition.';
  if (/finite support/.test(text)) return 'It can’t go through every case, because something in the program has no end of values. Sample instead, for example with `method: "rejection"`.';
  if (/should be of type/.test(text)) return /real \[0, 1\]/.test(text) ? 'A chance has to be between 0 and 1.' : 'A number handed to a distribution is out of range, or of the wrong kind.';
  if (/is not a function|not callable/.test(text)) return 'Something is used like a function but isn’t one.';
  if (/Arrow|=>|For|While/.test(text)) return 'WebPPL leaves out parts of JavaScript: loops, and functions written with `=>`. Use `function(x) { return …; }`, and `map` or `repeat`.';
  return 'WebPPL stopped here.';
}

/** ProbLog's own message in plain English. */
export function explainProblog(r: SolveResult): string {
  switch (r.error) {
    case 'UnknownClause': return `The program says nothing about ${/'(.+)\/\d+'/.exec(r.text ?? '')?.[1] ? `\`${/'(.+)\/\d+'/.exec(r.text!)![1]}\`` : 'something it uses'}. Check the spelling and how many places it has.`;
    case 'NonGroundProbabilisticClause': return 'A chancy fact or rule still has a variable without a value. Give it one in the rule’s conditions, as in `0.3::sick(X) :- person(X).`';
    case 'NonGroundQuery': return 'The query leaves a variable open.';
    case 'NegativeCycle': return 'Something here depends on its own opposite, so it has no meaning.';
    case 'InconsistentEvidenceError': return 'The evidence can’t happen in this program, so nothing can be worked out from it.';
    case 'TooMuch': return 'This program has too many combinations to go through here.';
    case 'Endless': case 'IndirectCallCycleError': return 'It goes on without end.';
    case 'Unusable': return r.text ?? '';
    case 'ParseError': case 'UnexpectedCharacter': case 'UnmatchedCharacter': return 'It can’t be read. Every fact and rule ends in a full stop, and a chance goes in front with `::`.';
    default: return 'ProbLog stopped here.';
  }
}

/** A run of a program in either language, ready to be shown. */
export interface Ran {
  gave: Record<string, Num> | null;
  /** What it ended with, when that isn't a list of chances (WebPPL). */
  value?: string;
  out: string[];
  error?: { text: string; raw: string; line: number };
  stopped?: boolean;
}
export const readProblog = (r: SolveResult): Ran => ({
  gave: problogGave(r), out: [], stopped: r.stopped,
  error: r.error ? { text: explainProblog(r), raw: r.error === 'Unusable' ? '' : (r.text ?? ''), line: r.line ?? 0 } : undefined,
});
export const readWebppl = (r: WebpplResult): Ran => ({
  gave: webpplGave(r), out: r.out, stopped: r.stopped, value: r.dist || r.error || r.stopped ? undefined : writeValue(r.value),
  error: r.error ? { text: explainWebppl(r.error.text), raw: r.error.text, line: r.error.line } : undefined,
});

/** Puts a learner's program through a card's tests, stopping at the first that fails. */
export async function runTests(card: Pick<ModelCard, 'given' | 'tests' | 'within'>, program: string, run: (p: string) => Promise<Ran>): Promise<{ problem: string | null; ran: Ran; test: ModelTest }> {
  let first: Ran | null = null;
  for (const t of card.tests) {
    const ran = await run(modelProgram(t, card.given, program));
    first ??= ran;
    const before = (t.with ?? card.given ?? []).length;
    const own = program.split('\n').length;
    if (ran.error) return { problem: 'error', test: t, ran: { ...ran, error: { ...ran.error, line: ran.error.line > before && ran.error.line <= before + own ? ran.error.line - before : 0 } } };
    if (ran.stopped) return { problem: 'It went on without end, so it was stopped.', ran, test: t };
    const p = ran.gave ? judgeModel(t, ran.gave, card.within) : `It should end with a distribution, but it gives \`${ran.value ?? 'nothing'}\`.`;
    if (p) return { problem: p, ran, test: t };
  }
  return { problem: null, ran: first!, test: card.tests[0]! };
}
