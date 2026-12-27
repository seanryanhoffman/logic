import type { HolCard, HolProofCard, LambdaCard, ReduceCard, TypeofCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { parseBarProof } from '../logic/barproof';
import { definitions, LIBRARY } from './library';
import { sayModel, search, TooBig, prepare } from './models';
import { parseTerm, parseType, readTerm, readType } from './parse';
import { checkHol } from './proof';
import { alike, nextRedex, normal, readNumeral, reduce, redexes, unfold } from './reduce';
import { free, isConstant, kids, print, printType, same, type Term, type Type } from './terms';
import { hasType, Mistyped, tidy, typeOf, type Env } from './types';

// Judging the cards of Course 13 that need no AnTT, for the study screens and for the content checks alike.

export const envOf = (env: Record<string, string> = {}): Env => Object.fromEntries(Object.entries(env).map(([k, t]) => [k, parseType(t)]));
const numeric = (s: string) => /^\d+$/.test(s);

/** A worked-out term as people would name it: a number, true or false, or the term itself. */
export function sayResult(t: Term, like?: Term): string {
  const n = readNumeral(t);
  const truth = same(t, LIBRARY.true) ? 'true' : same(t, LIBRARY.false) ? 'false' : null;
  const wantsTruth = like && (same(like, LIBRARY.true) || same(like, LIBRARY.false));
  if (truth && (n === null || wantsTruth)) return truth;
  if (truth === 'false' && !like) return '0, which is also false';
  return n !== null ? String(n) : print(t);
}

// ---------- reduce ----------

export const startOf = (card: { term: string; uses?: string[] }): Term => unfold(parseTerm(card.term), definitions(card.uses));
/** Whether this may be the next step; if not, why. */
export function mayStep(t: Term, path: readonly number[], order?: ReduceCard['order']): string | null {
  const all = redexes(t);
  if (!all.some((p) => p.join() === path.join())) return 'Nothing can be worked out there.';
  const next = order && nextRedex(t, order === 'inner' ? 'value' : 'normal')!;
  if (!next || next.join() === path.join()) return null;
  return order === 'outer' ? 'That can be done, but not yet: take the leftmost, outermost part first.' : 'That can be done, but not yet: work out what is put in before you put it in, from the left.';
}
export function reduceErrors(card: ReduceCard): string[] {
  const t = startOf(card);
  const r = reduce(t, card.order === 'inner' ? 'value' : 'normal', 30);
  return [...(r.done ? [] : ['it isn’t done after 30 steps']), ...(r.steps.length < 2 ? ['there’s nothing to work out'] : []), ...(card.order && r.steps.every((s) => redexes(s).length < 2) ? ['the order never matters here'] : [])];
}

// ---------- write a term ----------

export function judgeLambda(card: LambdaCard, text: string): Judged {
  const r = readTerm(text);
  if (!r.ok) return { ok: null, says: r.error };
  const uses = definitions(card.uses);
  for (const w of card.without ?? []) if (w === 'λ' ? /λ/.test(print(r.it)) : free(r.it).has(w)) return { ok: null, says: `Do it without ${w}.` };
  const there = free(parseTerm(card.solution));
  for (const n of free(r.it)) if (!there.has(n) && !Object.hasOwn(uses, n) && !Object.hasOwn(card.env ?? {}, n) && !(numeric(n) && card.tests)) return { ok: null, says: `Nothing says what “${n}” is.` };
  const mine = unfold(r.it, uses);
  if (card.type) {
    const no = hasType(mine, parseType(card.type), envOf(card.env));
    if (no) return { ok: false, says: no };
  }
  for (const test of card.tests ?? []) {
    const eq = parseTerm(test) as Term & { k: 'eq' };
    const put = (t: Term) => unfold(t, { ...LIBRARY, M: mine });
    const [got, want] = [normal(put(eq.a), true), normal(put(eq.b), true)!];
    if (!got) return { ok: false, says: `With M your term, ${print(eq.a)} doesn’t come to an end.` };
    if (!same(got, want)) return { ok: false, says: `With M your term, ${print(eq.a)} gives ${sayResult(got, want)}, not ${print(eq.b)}.` };
  }
  if (!card.type && !card.tests) {
    const ok = alike(mine, unfold(parseTerm(card.solution), uses));
    if (!ok) return { ok: false, says: ok === null ? 'Your term doesn’t come to an end.' : `Your term works out to ${print(normal(mine, true)!)}, which isn’t what’s asked.` };
  }
  return { ok: true };
}
export function lambdaErrors(card: LambdaCard): string[] {
  const j = judgeLambda(card, card.solution);
  const e = j.ok ? [] : [`the solution doesn't do it: ${j.says}`];
  for (const t of card.tests ?? []) { const p = parseTerm(t); if (p.k !== 'eq' || !free(p.a).has('M')) e.push(`the test “${t}” needs M on the left of =`); for (const n of free(p)) if (n !== 'M' && !numeric(n) && !LIBRARY[n] && !card.env?.[n]) e.push(`the test “${t}” has ${n}, which nothing defines`); }
  // A test that a bare name or a constant function passes shows nothing.
  if (card.tests && !card.type) for (const lazy of ['λx. x', 'λx y. x', 'λx y. y']) if (!alike(parseTerm(lazy), unfold(parseTerm(card.solution), definitions(card.uses))) && judgeLambda({ ...card, uses: [], without: [] }, lazy).ok) e.push(`${lazy} passes every test`);
  return e;
}

// ---------- say the type ----------

/** A type for the learner: parts left open get letters of the kind they'd write themselves, A, B, C …, none of them the card's own. */
export function sayOpen(t: Type, env?: Record<string, string>): string {
  const own = new Set(Object.values(envOf(env)).flatMap((x) => [...basesOf(x)]));
  const letters = [...'ABCDEFGH'].filter((l) => !own.has(l));
  const names = new Map<string, string>();
  return printType(t).replace(/[α-ω]\d*/g, (g) => { if (!names.has(g)) names.set(g, letters[names.size] ?? g); return names.get(g)!; });
}
export const typeofAnswer = (card: { term: string; env?: Record<string, string> }) => typeOf(parseTerm(card.term), envOf(card.env));
const basesOf = (t: Type, out = new Set<string>()): Set<string> => { if (t.k === 'base') out.add(t.s); else if (t.k !== 'hole') { basesOf(t.a, out); basesOf(t.b, out); } return out; };
const KNOWN_BASES = ['Unit', '⊥', 'e', 't'];
/** `null` for "it has no type". Letters that the card doesn't give are taken as standing for any type. */
export function judgeTypeof(card: TypeofCard, text: string | null): Judged {
  const right = typeofAnswer(card);
  if (text === null) return right.ok ? { ok: false, says: 'It does have a type.' } : { ok: true };
  const r = readType(text);
  if (!r.ok) return { ok: null, says: r.error };
  if (!right.ok) return { ok: false, says: right.error };
  const given = new Set([...KNOWN_BASES, ...Object.values(envOf(card.env)).flatMap((t) => [...basesOf(t)]), ...basesOf(right.type)]);
  const open: string[] = [];
  const opened = (t: Type): Type => (t.k === 'base' ? (given.has(t.s) ? t : { k: 'hole', n: (open.includes(t.s) ? 0 : open.push(t.s), open.indexOf(t.s)) }) : t.k === 'hole' ? t : { k: t.k, a: opened(t.a), b: opened(t.b) });
  const [mine, want] = [printType(tidy(opened(r.it))), printType(right.type)];
  if (mine === want) return { ok: true };
  const no = hasType(parseTerm(card.term), r.it, envOf(card.env));
  return { ok: false, says: no ? `It hasn’t got the type ${printType(r.it)}.` : `It has that type, but it fits more than that: some parts may be of any type. Give them different letters.` };
}

// ---------- higher-order sentences ----------

export const holKey = (key: Record<string, string>): string[] => Object.keys(key).map((k) => k.replace(/\(.*$/, '').trim());
const has = (t: Term, is: (t: Term) => boolean): boolean => is(t) || kids(t).some(([s]) => has(s, is));
export function judgeHol(card: HolCard, text: string): Judged & { model?: string[] } {
  const r = readTerm(text, true);
  if (!r.ok) return { ok: null, says: r.error };
  const names = holKey(card.key);
  const loose = [...free(r.it)].filter((n) => !names.includes(n) && !isConstant(n));
  if (loose.length) return { ok: null, says: `“${loose[0]}” isn’t in the key, and nothing binds it.` };
  if (card.noEquals && has(r.it, (t) => t.k === 'eq')) return { ok: null, says: 'Say it without =.' };
  if (card.property && !has(r.it, (t) => (t.k === 'all' || t.k === 'ex') && (t.ty ? t.ty.k === 'fn' : /^[A-Z]/.test(t.v)))) return { ok: null, says: 'Say it with a variable for a property, such as ∀X or ∃X.' };
  const want = parseTerm(card.answer, true);
  try {
    const s = search([r.it, want], ([a, b]) => a !== b, { given: envOf(card.types), maxSize: 3 });
    if (!s.found) return { ok: true };
    const mine = prepare([r.it, want], envOf(card.types)).at(s.found.size);
    const yes = mine.run[0](mine.slots.map((n) => s.found!.names[n]));
    return { ok: false, says: `That doesn’t say the same. Here is a case in which yours is ${yes ? 'true' : 'false'}, but the sentence is ${yes ? 'false' : 'true'}:`, model: sayModel(s.found, s.types) };
  } catch (e) {
    if (e instanceof Mistyped) return { ok: false, says: e.message };
    if (e instanceof TooBig) return { ok: null, says: `The app can’t compare this: ${e.message}` };
    throw e;
  }
}
export function holErrors(card: HolCard): string[] {
  const names = holKey(card.key);
  const f = parseTerm(card.answer, true);
  const e = [...free(f)].filter((n) => !names.includes(n)).map((n) => `the answer uses ${n}, which the key doesn’t define`);
  names.filter((n) => !free(f).has(n)).forEach((n) => e.push(`key letter ${n} isn’t used in the answer`));
  if (e.length) return e;
  if (card.property || card.noEquals) { const j = judgeHol(card, card.answer); if (!j.ok) return [`the answer is refused: ${j.says}`]; }
  const given = envOf(card.types);
  // Something has to be able to tell a wrong answer from a right one: the sentence must be true here and false there.
  for (const v of [true, false]) if (!search([f], ([x]) => x === v, { given }).found) e.push(`the sentence is ${v ? 'false' : 'true'} in every small model, so nothing could show an answer wrong`);
  return e;
}

export const holProblem = (card: HolProofCard) => ({ premises: card.premises.map((p) => parseTerm(p, true)), conclusion: parseTerm(card.conclusion, true) });
export function holProofErrors(lines: readonly string[], card?: HolProofCard, types?: Record<string, string>): string[] {
  const input = parseBarProof(lines);
  const res = checkHol(input, card && holProblem(card), undefined, envOf(card?.types ?? types));
  const bad = res.lines.flatMap((r, i) => r.messages.map((m) => `line ${i + 1}: ${m}`));
  if (card && input.filter((l) => /^\s*pr\b/i.test(l.rule)).length !== card.premises.length) bad.push('the solution must list every premise, in order, as PR lines');
  return bad.length ? bad : res.complete ? [] : [res.status];
}
