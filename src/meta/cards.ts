import { modelToInterpretation, parseOrThrow } from '../engine/cards';
import type { BuildCard, ExpressCard, ModelDef, ResolveCard, SetCard, StepsCard } from '../engine/types';
import { trueOf } from '../logic/arithmetic';
import { checkInterpretation, isTrue, type Interpretation } from '../logic/models';
import { parse, tryParse } from '../logic/parse';
import { print } from '../logic/print';
import { freeVars, isSentence, signatureOf, substitute, type Formula } from '../logic/syntax';
import { evaluate, SetError, show, wrong, type Names, type Value } from './sets';
import { clausesOf, Fresh, readClause, refute, showClause, type Search } from './resolution';

// Judging the cards of the metalogic course, for the study screens and for the content checks alike.

/** `ok: null` means that it can't be read yet, which isn't a failed try. */
export type Judged = { ok: true } | { ok: false; says: string } | { ok: null; says: string };

// ---------- sets ----------

export const namedSets = (given: Record<string, string> = {}): Record<string, Value> => { const out: Record<string, Value> = {}; for (const [n, s] of Object.entries(given)) out[n] = evaluate(s, out); return out; };
/** Whether a line says something about sets, rather than being one. */
export const isSetFact = (s: string) => { const bare = s.replace(/\{[^{}]*\}/g, ''); return /[∈∉⊆⊊⊈=≠]/.test(bare) || /^\s*(not\s+)?[a-z]{4,}\(/.test(s); };
export const givenSets = (card: SetCard): Names => namedSets(card.given);
export const setAnswer = (card: SetCard): Value => evaluate(card.answer!, givenSets(card));

export function judgeSet(card: SetCard, mine: Record<string, string>): Judged {
  const given = givenSets(card);
  const all: Record<string, Value> = { ...given };
  for (const n of card.find ?? ['']) {
    try {
      const v = evaluate(mine[n] ?? '', {}, true);
      all[n] = v;
    } catch (e) {
      if (!(e instanceof SetError)) throw e;
      return { ok: null, says: n ? `${n}: ${e.message}` : e.message };
    }
  }
  if (!card.find) {
    const [is, should] = [all[''], setAnswer(card)];
    if (is.k !== 'set' || should.k !== 'set') return show(is) === show(should) ? { ok: true } : { ok: false, says: 'That isn’t it.' };
    const [a, b] = [is.of.map(show), should.of.map(show)];
    const extra = a.find((x) => !b.includes(x));
    if (extra !== undefined) return { ok: false, says: `${extra} doesn’t belong in it.` };
    return a.length < b.length ? { ok: false, says: `Something is missing: ${b.length - a.length === 1 ? 'one member' : `${b.length - a.length} members`}.` } : { ok: true };
  }
  for (const f of card.facts ?? []) {
    let why: string | null;
    try { why = wrong(f, all); } catch (e) { if (!(e instanceof SetError)) throw e; why = e.message; }
    if (why) return { ok: false, says: why };
  }
  return { ok: true };
}

export function setErrors(card: SetCard): string[] {
  try {
    if ((card.answer === undefined) === (card.find === undefined)) return ['needs either answer, or find with facts and a solution'];
    if (card.answer !== undefined) { const v = setAnswer(card); const j = judgeSet(card, { '': show(v) }); return j.ok ? [] : [`its own answer isn't accepted: ${j.says}`]; }
    if (!card.facts?.length || !card.solution) return ['find needs facts and a solution'];
    const j = judgeSet(card, card.solution);
    return [...(j.ok ? [] : [`the solution doesn't do it: ${j.says}`]), ...Object.keys(card.solution).filter((n) => !card.find!.includes(n)).map((n) => `the solution gives ${n}, which isn't asked for`)];
  } catch (e) { return [(e as Error).message]; }
}

// ---------- build a model ----------

export const buildSentences = (card: BuildCard): { truths: Formula[]; falses: Formula[] } => ({ truths: card.truths.map((s) => parseOrThrow(s)), falses: (card.falses ?? []).map((s) => parseOrThrow(s)) });

export function judgeBuild(card: BuildCard, I: Interpretation): Judged {
  const { truths, falses } = buildSentences(card);
  const problems = checkInterpretation(I, [...truths, ...falses]);
  if (problems.length) return { ok: null, says: problems.join(' ') };
  const off = [...truths.filter((f) => !isTrue(f, I)).map((f) => `${print(f)} is false`), ...falses.filter((f) => isTrue(f, I)).map((f) => `${print(f)} is true`)];
  return off.length ? { ok: false, says: `In your model ${off.join(', and ')}.` } : { ok: true };
}

export function buildErrors(card: BuildCard): string[] {
  try {
    const { truths, falses } = buildSentences(card);
    if (!truths.length && !falses.length) return ['needs sentences'];
    const fs = [...truths, ...falses];
    for (const f of fs) if (!isSentence(f)) return [`${print(f)} has a free variable`];
    for (const [p, a] of signatureOf(fs).preds) if (a > 2) return [`${p} has ${a} places; the model builder handles at most 2`];
    if (card.solution.domain.length > 4) return ['the model builder has at most 4 objects'];
    const j = judgeBuild(card, modelToInterpretation(card.solution, fs));
    return j.ok ? [] : [`the solution doesn't do it: ${j.says}`];
  } catch (e) { return [(e as Error).message]; }
}

// ---------- say it with a formula ----------

/** Which tuples of a model a formula is true of, as names of its things. */
export function trueIn(f: Formula, m: ModelDef, free: readonly string[]): string[] {
  let tuples: number[][] = [[]];
  for (let i = 0; i < free.length; i++) tuples = tuples.flatMap((t) => m.domain.map((_, d) => [...t, d]));
  // Each free variable becomes a name that nobody else uses.
  const put = free.reduce((g, v, i) => substitute(g, v, { k: 'name', s: `r99${i}` }), f);
  const base = modelToInterpretation(m, [f]);
  return tuples.filter((t) => isTrue(put, { ...base, names: { ...base.names, ...Object.fromEntries(t.map((d, i) => [`r99${i}`, d])) } })).map((t) => t.map((d) => m.domain[d]).join(', '));
}

function sayTuple(t: string, free: readonly string[]): string {
  return free.length === 1 ? t : `⟨${t}⟩`;
}

export function judgeExpress(card: ExpressCard, text: string): Judged {
  if (!text.trim()) return { ok: null, says: 'Write a formula first.' };
  const numbers = card.numbers !== undefined;
  const r = tryParse(text, numbers);
  if (!r.ok) return { ok: null, says: r.error };
  const f = r.formula;
  const stray = [...freeVars(f)].filter((v) => !card.free.includes(v));
  if (stray.length) return { ok: null, says: `${stray.join(' and ')} ${stray.length === 1 ? 'is' : 'are'} free in it. ${card.free.length ? `Only ${card.free.join(' and ')} should be.` : 'Nothing should be.'}` };
  const idle = card.free.filter((v) => !freeVars(f).has(v));
  if (idle.length) return { ok: null, says: `${idle.join(' and ')} ${idle.length === 1 ? 'has' : 'have'} to be free in it, but ${idle.length === 1 ? 'isn’t' : 'aren’t'}.` };
  const banned = card.without?.find((s) => print(f).includes(s));
  if (banned) return { ok: null, says: `Do it without ${banned}.` };
  const answer = parse(card.answer, numbers);
  if (numbers) {
    const sig = signatureOf([f]);
    const other = [...sig.preds.keys()].find((p) => p !== '<') ?? [...sig.names][0];
    if (other) return { ok: null, says: `${other} isn’t in the language of arithmetic: there are only 0, ′, +, ×, < and =.` };
    const [mine, theirs] = [trueOf(f, card.free, card.numbers!), trueOf(answer, card.free, card.numbers!)];
    return compared(mine.tuples.map((t) => t.join(', ')), theirs.tuples.map((t) => t.join(', ')), card.free, '');
  }
  const known = signatureOf([f]);
  for (const [i, m] of card.models!.entries()) {
    const where = card.models!.length > 1 ? `In model ${i + 1} ` : '';
    const bad = [...known.preds.keys()].find((p) => !(p in m.preds)) ?? [...known.names].find((n) => !(n in (m.names ?? {})));
    if (bad) return { ok: null, says: `Nothing here is called ${bad}.` };
    const [mine, theirs] = [trueIn(f, m, card.free), trueIn(answer, m, card.free)];
    if (!card.free.length) {
      if (mine.length !== theirs.length) return { ok: false, says: `${where || 'In the model '}it’s ${mine.length ? 'true, but should be false' : 'false, but should be true'}.` };
      continue;
    }
    const j = compared(mine, theirs, card.free, where);
    if (!j.ok) return j;
  }
  return { ok: true };
}

function compared(mine: string[], theirs: string[], free: readonly string[], where: string): Judged {
  const start = where ? `${where}it’s` : 'It’s';
  if (!free.length) return mine.length === theirs.length ? { ok: true } : { ok: false, says: mine.length ? 'It’s true, but should be false.' : 'It’s false, but should be true.' };
  const extra = mine.find((t) => !theirs.includes(t));
  if (extra !== undefined) return { ok: false, says: `${start} true of ${sayTuple(extra, free)}, but shouldn’t be.` };
  const missing = theirs.find((t) => !mine.includes(t));
  return missing === undefined ? { ok: true } : { ok: false, says: `${start} not true of ${sayTuple(missing, free)}, but should be.` };
}

export function expressErrors(card: ExpressCard): string[] {
  try {
    if ((card.models === undefined) === (card.numbers === undefined)) return ['needs either models or numbers'];
    if (!Array.isArray(card.free)) return ['needs free: the variables that stay free'];
    const j = judgeExpress(card, card.answer);
    if (!j.ok) return [`its own answer isn't accepted: ${j.says}`];
    if (card.models) {
      const hits = card.models.map((m) => trueIn(parse(card.answer), m, card.free).length);
      const all = card.models.map((m) => m.domain.length ** card.free.length);
      if (hits.every((n) => n === 0) || hits.every((n, i) => n === all[i])) return ['the answer is true of nothing or of everything, so ⊥ or a tautology would do'];
      return [];
    }
    const { tuples } = trueOf(parse(card.answer, true), card.free, card.numbers!);
    if (card.free.length && (!tuples.length || tuples.length === (card.numbers! + 1) ** card.free.length)) return ['the answer is true of nothing or of everything'];
    return [];
  } catch (e) { return [(e as Error).message]; }
}

// ---------- resolution ----------

/** The clauses of an argument's premises and of the denial of its conclusion. */
export function argumentClauses(argument: readonly string[]): string[] {
  const fs = argument.map((s, i): Formula => (i < argument.length - 1 ? parse(s) : { k: 'not', a: parse(s) }));
  const fresh = new Fresh(signatureOf(fs).names);
  return fs.flatMap((f) => clausesOf(f, fresh).clauses.map(showClause));
}

export const refutation = (clauses: readonly string[]): Search => refute(clauses.map(readClause));

export function resolveErrors(card: ResolveCard): string[] {
  try {
    if (!Array.isArray(card.clauses) || card.clauses.length < 2) return ['needs clauses'];
    const r = refutation(card.clauses);
    if (!r.found) return ['the prover finds no refutation of these clauses'];
    const unused = card.clauses.length - r.steps.filter((s) => !s.from.length).length;
    return r.steps.length - card.clauses.length + unused > 9 ? ['takes too many steps to do by hand'] : [];
  } catch (e) { return [(e as Error).message]; }
}

// ---------- the steps of a proof ----------

const needsOf = (card: StepsCard, i: number) => card.steps[i].needs ?? (i ? [i] : []);

/** `order` holds places in steps, then in decoys. */
export function judgeSteps(card: StepsCard, order: readonly number[]): Judged {
  const n = card.steps.length;
  const stray = order.find((i) => i >= n);
  if (stray !== undefined) { const d = card.decoys![stray - n]; return { ok: false, says: `“${d.say}” doesn’t belong. ${d.why}` }; }
  for (const [at, i] of order.entries()) {
    const missing = needsOf(card, i).find((k) => !order.slice(0, at).includes(k - 1));
    if (missing !== undefined) return { ok: false, says: `“${card.steps[i].say}” comes too early: it rests on something that hasn’t been said yet.` };
  }
  return order.length < n ? { ok: false, says: `So far every step is in place, but ${n - order.length === 1 ? 'one is' : `${n - order.length} are`} still missing.` } : { ok: true };
}

export function stepsErrors(card: StepsCard): string[] {
  if (!Array.isArray(card.steps) || card.steps.length < 3) return ['needs at least three steps'];
  const all = [...card.steps, ...(card.decoys ?? [])].map((s) => s.say);
  const e = all.some((s) => typeof s !== 'string' || !s.trim()) ? ['a step is empty'] : new Set(all).size !== all.length ? ['two steps are the same'] : [];
  if (card.decoys?.some((d) => !d.why?.trim())) e.push('every decoy needs a why');
  card.steps.forEach((_, i) => { if (needsOf(card, i).some((k) => !Number.isInteger(k) || k < 1 || k > i)) e.push(`step ${i + 1} may only need earlier steps`); });
  return e;
}
