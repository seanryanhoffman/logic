import { isTFL, signatureOf, type Formula, type Term } from './syntax';
import { equivalentTFL, type Valuation } from './truth';

// Interpretations of FOL (forall x part V) over a finite domain {0, 1, ..., size-1}, truth in a
// model, counter-model checking, and comparing two symbolizations on many small models.

export interface Interpretation {
  size: number;
  /** Which element each name refers to. */
  names: Record<string, number>;
  /** Each predicate's extension, as tuples of elements. A sentence letter is true when it holds []. */
  preds: Record<string, number[][]>;
}

type Env = Map<string, number>;

function lookup(I: { names: Record<string, number> }, env: Env, t: Term): number {
  if (t.k === 'var') {
    const v = env.get(t.s);
    if (v === undefined) throw new Error(`The variable ${t.s} is free here, so the formula has no truth value.`);
    return v;
  }
  if (t.k === 'fn') throw new Error('Numbers are looked up in logic/arithmetic.ts, not in a model.');
  const v = I.names[t.s];
  if (v === undefined) throw new Error(`The name ${t.s} isn't given a referent.`);
  return v;
}

interface Compiled {
  size: number;
  names: Record<string, number>;
  /** Extensions as sets of tuple codes: a tuple read as a number in base `size`. */
  ext: Map<string, Set<number>>;
}

function compile(I: Interpretation): Compiled {
  const ext = new Map<string, Set<number>>();
  for (const [p, tuples] of Object.entries(I.preds)) ext.set(p, new Set(tuples.map((t) => t.reduce((n, d) => n * I.size + d, 0))));
  return { size: I.size, names: I.names, ext };
}

function ev(f: Formula, I: Compiled, env: Env): boolean {
  switch (f.k) {
    case 'pred': {
      let code = 0;
      for (const t of f.args) code = code * I.size + lookup(I, env, t);
      return I.ext.get(f.p)?.has(code) ?? false;
    }
    case 'eq':
      return lookup(I, env, f.l) === lookup(I, env, f.r);
    case 'bot': return false;
    case 'mod': case 'two': throw new Error(`${f.op} looks at other worlds, and a model like this has only one.`);
    case 'not': return !ev(f.a, I, env);
    case 'and': return ev(f.a, I, env) && ev(f.b, I, env);
    case 'or': return ev(f.a, I, env) || ev(f.b, I, env);
    case 'imp': return !ev(f.a, I, env) || ev(f.b, I, env);
    case 'iff': return ev(f.a, I, env) === ev(f.b, I, env);
    case 'all':
    case 'ex': {
      // The variable's outer value, if any, comes back once this quantifier is done.
      const outer = env.get(f.v);
      const stopAt = f.k === 'ex';
      let result = !stopAt;
      for (let d = 0; d < I.size; d++) {
        env.set(f.v, d);
        if (ev(f.a, I, env) === stopAt) {
          result = stopAt;
          break;
        }
      }
      if (outer === undefined) env.delete(f.v);
      else env.set(f.v, outer);
      return result;
    }
  }
}

/** Truth of a sentence in an interpretation. */
export function isTrue(f: Formula, I: Interpretation): boolean {
  return ev(f, compile(I), new Map());
}

/** Problems with an interpretation for the given sentences, in plain language (empty = fine). */
export function checkInterpretation(I: Interpretation, fs: readonly Formula[]): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(I.size) || I.size < 1) problems.push('The domain must have at least one object.');
  const { preds, names } = signatureOf(fs);
  for (const n of names) {
    const v = I.names[n];
    if (v === undefined) problems.push(`Say which object the name ${n} refers to.`);
    else if (v < 0 || v >= I.size) problems.push(`The name ${n} refers to an object outside the domain.`);
  }
  for (const [p, arity] of preds) {
    for (const t of I.preds[p] ?? []) {
      if (t.length !== arity) problems.push(`${p} takes ${arity} ${arity === 1 ? 'object' : 'objects'} at a time.`);
      else if (t.some((x) => x < 0 || x >= I.size)) problems.push(`${p}'s extension mentions an object outside the domain.`);
    }
  }
  return [...new Set(problems)];
}

export type CounterModelVerdict =
  | { ok: true }
  | { ok: false; problems: string[] }
  | { ok: false; falsePremises: number[]; conclusionTrue: boolean };

/** Checks that an interpretation makes every premise true and the conclusion false. */
export function checkCounterModel(premises: readonly Formula[], conclusion: Formula, I: Interpretation): CounterModelVerdict {
  const problems = checkInterpretation(I, [...premises, conclusion]);
  if (problems.length) return { ok: false, problems };
  const falsePremises = premises.map((p, i) => (isTrue(p, I) ? -1 : i)).filter((i) => i >= 0);
  const conclusionTrue = isTrue(conclusion, I);
  if (falsePremises.length === 0 && !conclusionTrue) return { ok: true };
  return { ok: false, falsePremises, conclusionTrue };
}

// A small seeded random generator, so sampled checks give the same verdict every time.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function allTuples(size: number, arity: number): number[][] {
  let out: number[][] = [[]];
  for (let i = 0; i < arity; i++) out = out.flatMap((t) => Array.from({ length: size }, (_, d) => [...t, d]));
  return out;
}

const tupleCache = new Map<string, readonly number[][]>();
function tuplesOf(size: number, arity: number): readonly number[][] {
  const key = `${size},${arity}`;
  if (!tupleCache.has(key)) tupleCache.set(key, allTuples(size, arity));
  return tupleCache.get(key)!;
}

/** How many interpretations of this signature a domain of `size` has (may be Infinity). */
function countModels(size: number, preds: Map<string, number>, names: number): number {
  let n = size ** names;
  for (const arity of preds.values()) n *= 2 ** (size ** arity);
  return n;
}

function* exhaustive(size: number, preds: [string, number][], names: string[]): Generator<Interpretation> {
  const slots = preds.map(([p, a]) => ({ p, tuples: allTuples(size, a) }));
  const bits = slots.reduce((s, x) => s + x.tuples.length, 0);
  for (let nm = 0; nm < size ** names.length; nm++) {
    const nameMap: Record<string, number> = {};
    names.forEach((n, i) => (nameMap[n] = Math.floor(nm / size ** i) % size));
    for (let m = 0; m < 2 ** bits; m++) {
      const ext: Record<string, number[][]> = {};
      let bit = 0;
      for (const s of slots) {
        ext[s.p] = s.tuples.filter(() => ((m / 2 ** bit++) | 0) % 2 === 1);
      }
      yield { size, names: nameMap, preds: ext };
    }
  }
}

function sample(size: number, preds: [string, number][], names: string[], next: () => number): Interpretation {
  const nameMap: Record<string, number> = {};
  for (const n of names) nameMap[n] = Math.floor(next() * size);
  const ext: Record<string, number[][]> = {};
  for (const [p, a] of preds) ext[p] = tuplesOf(size, a).filter(() => next() < 0.5);
  return { size, names: nameMap, preds: ext };
}

export type Comparison =
  | { verdict: 'same'; proved: true }
  | { verdict: 'same'; proved: false; modelsChecked: number; exhaustiveUpTo: number; maxSize: number }
  | { verdict: 'different'; model: Interpretation; firstTrue: boolean }
  | { verdict: 'different'; row: Valuation; firstTrue: boolean };

/**
 * Compares two sentences (for example a learner's symbolization and the answer key). TFL sentences
 * are compared exactly by truth table. FOL sentences are tested on every small model up to a budget
 * and then on random larger ones: a difference proves them different; agreement is strong evidence,
 * not proof, and the result says which.
 */
export function compare(a: Formula, b: Formula, opts: { maxSize?: number; budget?: number; samples?: number; seed?: number } = {}): Comparison {
  if (isTFL(a) && isTFL(b)) {
    const r = equivalentTFL(a, b);
    if (r.equivalent) return { verdict: 'same', proved: true };
    return { verdict: 'different', row: r.row, firstTrue: !r.equivalent && evalRow(a, r.row) };
  }
  const { maxSize = 5, budget = 40_000, samples = 3000, seed = 1 } = opts;
  const { preds, names } = signatureOf([a, b]);
  const predList = [...preds.entries()];
  const nameList = [...names].sort();
  const next = rng(seed);
  let checked = 0;
  let exhaustiveUpTo = 0;
  const test = (I: Interpretation): Comparison | null => {
    checked++;
    const c = compile(I);
    const x = ev(a, c, new Map());
    return x !== ev(b, c, new Map()) ? { verdict: 'different', model: I, firstTrue: x } : null;
  };
  for (let size = 1; size <= maxSize; size++) {
    if (countModels(size, preds, nameList.length) <= budget) {
      for (const I of exhaustive(size, predList, nameList)) {
        const r = test(I);
        if (r) return r;
      }
      exhaustiveUpTo = size;
    } else {
      const perSize = Math.ceil(samples / (maxSize - size + 1));
      for (let k = 0; k < perSize; k++) {
        const r = test(sample(size, predList, nameList, next));
        if (r) return r;
      }
    }
  }
  return { verdict: 'same', proved: false, modelsChecked: checked, exhaustiveUpTo, maxSize };
}

function evalRow(f: Formula, row: Valuation): boolean {
  const I: Interpretation = { size: 1, names: {}, preds: {} };
  for (const [l, v] of row) I.preds[l] = v ? [[]] : [];
  return isTrue(f, I);
}

/** Searches small models for one where all premises are true and the conclusion false. */
export function findCounterModel(premises: readonly Formula[], conclusion: Formula, maxSize = 3, budget = 200_000): Interpretation | null {
  const { preds, names } = signatureOf([...premises, conclusion]);
  const predList = [...preds.entries()];
  const nameList = [...names].sort();
  for (let size = 1; size <= maxSize; size++) {
    if (countModels(size, preds, nameList.length) > budget) break;
    for (const I of exhaustive(size, predList, nameList)) {
      if (premises.every((p) => isTrue(p, I)) && !isTrue(conclusion, I)) return I;
    }
  }
  return null;
}
