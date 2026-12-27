import { free, isBin, kids, printType, type Term, type Type } from './terms';
import { Infer, Mistyped, type Env } from './types';

// Truth in small standard models: things are 0 … n−1, and a type A → B holds every function from A to B. A value of
// a finite type is kept as one number, its place in the list of all values of that type; a function's number has the
// value it gives argument i as its digit i, in base |B|.

const MOST = 2 ** 40;
export function sizeOfType(t: Type, n: number): number {
  switch (t.k) {
    case 'base': return t.s === 't' ? 2 : t.s === 'e' ? n : NaN;
    case 'fn': { const [a, b] = [sizeOfType(t.a, n), sizeOfType(t.b, n)]; return a * Math.log2(b) > 40 ? Infinity : b ** a; }
    case 'prod': return sizeOfType(t.a, n) * sizeOfType(t.b, n);
    case 'sum': return sizeOfType(t.a, n) + sizeOfType(t.b, n);
    case 'hole': return n;
  }
}

export class TooBig extends Error {}
export interface Model { size: number; names: Record<string, number> }

type Run = (env: number[]) => number;
/** Turns an annotated term into something that works its value out. `scope` is the binders around it. */
function compile(t: Term, n: number, types: Env, slots: Map<string, number>, scope: { v: string; ty: Type }[]): { run: Run; ty: Type } {
  const go = (x: Term, more: { v: string; ty: Type }[] = []) => compile(x, n, types, slots, [...scope, ...more]);
  const slot = (d: number) => slots.size + d;
  switch (t.k) {
    case 'var': {
      let d = scope.length - 1;
      while (d >= 0 && scope[d].v !== t.s) d--;
      const i = d >= 0 ? slot(d) : slots.get(t.s)!;
      return { run: (e) => e[i], ty: d >= 0 ? scope[d].ty : types[t.s] };
    }
    case 'bot': return { run: () => 0, ty: { k: 'base', s: 't' } };
    case 'not': { const a = go(t.a).run; return { run: (e) => 1 - a(e), ty: { k: 'base', s: 't' } }; }
    case 'eq': { const [a, b] = [go(t.a).run, go(t.b).run]; return { run: (e) => (a(e) === b(e) ? 1 : 0), ty: { k: 'base', s: 't' } }; }
    case 'all': case 'ex': {
      const count = sizeOfType(t.ty!, n);
      if (!(count <= 70_000)) throw new TooBig(`There are too many values of type ${printType(t.ty!)} to go through.`);
      const body = go(t.a, [{ v: t.v, ty: t.ty! }]).run;
      const i = slot(scope.length);
      const stop = t.k === 'ex' ? 1 : 0;
      return { run: (e) => { for (let d = 0; d < count; d++) { e[i] = d; if (body(e) === stop) return stop; } return 1 - stop; }, ty: { k: 'base', s: 't' } };
    }
    case 'lam': {
      const body = go(t.a, [{ v: t.v, ty: t.ty! }]);
      const [count, base] = [sizeOfType(t.ty!, n), sizeOfType(body.ty, n)];
      if (!(base ** count <= MOST)) throw new TooBig(`There are too many values of type ${printType({ k: 'fn', a: t.ty!, b: body.ty })} to go through.`);
      const i = slot(scope.length);
      return { run: (e) => { let out = 0; for (let d = count - 1; d >= 0; d--) { e[i] = d; out = out * base + body.run(e); } return out; }, ty: { k: 'fn', a: t.ty!, b: body.ty } };
    }
    case 'app': {
      const [f, x] = [go(t.f), go(t.x)];
      const b = (f.ty as Type & { k: 'fn' }).b;
      const base = sizeOfType(b, n);
      return { run: (e) => { const g = f.run(e); return Math.floor(g / base ** x.run(e)) % base; }, ty: b };
    }
    default: {
      if (isBin(t)) {
        const [a, b] = [go(t.a).run, go(t.b).run];
        const run: Run = t.k === 'and' ? (e) => (a(e) ? b(e) : 0) : t.k === 'or' ? (e) => (a(e) ? 1 : b(e)) : t.k === 'imp' ? (e) => (a(e) ? b(e) : 1) : (e) => (a(e) === b(e) ? 1 : 0);
        return { run, ty: { k: 'base', s: 't' } };
      }
      throw new TooBig('Pairs and choices aren’t looked up in models here.');
    }
  }
}

export interface Ready { types: Env; at: (n: number) => { slots: string[]; sizes: number[]; run: ((names: number[]) => boolean)[] } }
/** Types several sentences together, so that a name means one thing in all of them. */
export function prepare(sentences: readonly Term[], given: Env = {}): Ready {
  const inf = new Infer(true);
  const env: Env = { ...given };
  for (const s of sentences) for (const n of free(s)) env[n] ??= inf.hole();
  for (const s of sentences) {
    const ty = inf.type(s, env);
    if (inf.unify(ty, { k: 'base', s: 't' })) throw new Mistyped('This isn’t a sentence: it’s of type ' + printType(inf.full(ty)) + ', and a sentence is of type t.', s);
  }
  const e: Type = { k: 'base', s: 'e' };
  const types: Env = Object.fromEntries(Object.entries(env).map(([k, t]) => [k, inf.settle(t, e)]));
  const known = sentences.map((s) => inf.annotate(s));
  const names = [...new Set(sentences.flatMap((s) => [...free(s)]))].sort();
  return {
    types,
    at: (n) => {
      const slots = new Map(names.map((x, i) => [x, i]));
      return {
        slots: names, sizes: names.map((x) => sizeOfType(types[x], n)),
        run: known.map((s) => { const { run } = compile(s, n, types, slots, []); return (vals: number[]) => run([...vals]) === 1; }),
      };
    },
  };
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface Search { found: Model | null; types: Env; /** Every model up to this size was tried. */ allUpTo: number; tried: number }
/** Looks for a small standard model in which `hit` holds of the sentences' truth values. */
export function search(sentences: readonly Term[], hit: (truth: boolean[]) => boolean, { given = {}, maxSize = 3, budget = 30_000, samples = 1500 }: { given?: Env; maxSize?: number; budget?: number; samples?: number } = {}): Search {
  const r = prepare(sentences, given);
  const next = rng(1);
  let [allUpTo, tried] = [0, 0];
  for (let n = 1; n <= maxSize; n++) {
    let m: ReturnType<Ready['at']>;
    try { m = r.at(n); } catch (e) { if (e instanceof TooBig && n > 1) break; throw e; }
    if (m.sizes.some((s) => !(s <= MOST))) break;
    const all = m.sizes.reduce((a, b) => a * b, 1);
    const every = all <= budget;
    for (let k = 0; k < (every ? all : samples); k++) {
      let left = k;
      const vals = m.sizes.map((s) => { if (!every) return Math.floor(next() * s); const d = left % s; left = Math.floor(left / s); return d; });
      tried++;
      if (hit(m.run.map((f) => f(vals)))) return { found: { size: n, names: Object.fromEntries(m.slots.map((s, i) => [s, vals[i]])) }, types: r.types, allUpTo, tried };
    }
    if (every && allUpTo === n - 1) allUpTo = n;
  }
  return { found: null, types: r.types, allUpTo, tried };
}

/** A value in words: 0, true, {0, 2}, {(0, 1)}, 0 ↦ 1, 1 ↦ 1. */
export function sayValue(ty: Type, value: number, n: number): string {
  if (ty.k === 'base') return ty.s === 't' ? (value ? 'true' : 'false') : String(value);
  if (ty.k !== 'fn') return String(value);
  const args: Type[] = [];
  let out: Type = ty;
  while (out.k === 'fn') { args.push(out.a); out = out.b; }
  const get = (f: number, t: Type, i: number) => { const base = sizeOfType((t as Type & { k: 'fn' }).b, n); return Math.floor(f / base ** i) % base; };
  const rows: [string[], number][] = [];
  const walk = (f: number, t: Type, xs: string[]) => {
    if (t.k !== 'fn' || xs.length === args.length) { rows.push([xs, f]); return; }
    for (let i = 0; i < sizeOfType(t.a, n); i++) walk(get(f, t, i), t.b, [...xs, sayValue(t.a, i, n)]);
  };
  walk(value, ty, []);
  const tuple = (xs: string[]) => (xs.length === 1 ? xs[0] : `(${xs.join(', ')})`);
  if (out.k === 'base' && out.s === 't') return `{${rows.filter(([, v]) => v).map(([xs]) => tuple(xs)).join(', ')}}`;
  return rows.map(([xs, v]) => `${tuple(xs)} ↦ ${sayValue(out, v, n)}`).join(', ');
}
const isSet = (t: Type): boolean => t.k === 'fn' && (t.b.k === 'fn' ? isSet(t.b) : t.b.k === 'base' && t.b.s === 't');
export const sayModel = (m: Model, types: Env): string[] => [
  m.size === 1 ? 'There’s one thing: 0' : `There are ${m.size} things: ${Array.from({ length: m.size }, (_, i) => i).join(', ')}`,
  ...Object.entries(m.names).map(([k, v]) => {
    const said = sayValue(types[k], v, m.size);
    return isSet(types[k]) ? (said === '{}' ? `${k} is true of nothing` : `${k} is true of ${said.slice(1, -1)}`) : types[k].k === 'fn' ? `${k}: ${said}` : `${k} is ${said}`;
  }),
];
export const binderCount = (t: Term): number => (t.k === 'all' || t.k === 'ex' ? 1 : 0) + kids(t).reduce((n, [s]) => n + binderCount(s), 0);
