import { at, free, kids, put, rebuild, same, sizeOf, substitute, v, type Term } from './terms';

// Working lambda terms out: β, taking pairs and tagged values apart, η, and definitions.

/** What a redex becomes, or null if nothing happens at the top of this term. */
export function contract(t: Term): Term | null {
  if (t.k === 'app' && t.f.k === 'lam') return substitute(t.f.a, t.f.v, t.x);
  if (t.k === 'proj' && t.a.k === 'pair') return t.i === 0 ? t.a.a : t.a.b;
  if (t.k === 'elim' && t.s.k === 'app' && t.s.f.k === 'var') {
    if (t.s.f.s === 'inl') return substitute(t.a, t.v, t.s.x);
    if (t.s.f.s === 'inr') return substitute(t.b, t.w, t.s.x);
  }
  return null;
}

/** Where something can be worked out, the leftmost outermost first. */
export function redexes(t: Term, path: number[] = []): number[][] {
  return [...(contract(t) ? [path] : []), ...kids(t).flatMap(([s], i) => redexes(s, [...path, i]))];
}

export type Order = 'normal' | 'value';
/** The next redex: the outermost first, or (by value) a function's argument before the function is used. */
export function nextRedex(t: Term, order: Order = 'normal'): number[] | null {
  const all = redexes(t);
  if (!all.length) return null;
  if (order === 'normal') return all[0];
  return all.find((p) => !all.some((q) => q.length > p.length && p.every((x, i) => q[i] === x))) ?? all[0];
}
export const step = (t: Term, path: readonly number[]): Term => put(t, path, contract(at(t, path))!);

/** All steps to the end, or as many as `most`; `done` says whether nothing is left to do. */
export function reduce(t: Term, order: Order = 'normal', most = 200, biggest = 4000): { steps: Term[]; done: boolean } {
  const steps = [t];
  for (let n = 0; n < most; n++) {
    const p = nextRedex(steps[n], order);
    if (!p) return { steps, done: true };
    const next = step(steps[n], p);
    steps.push(next);
    if (sizeOf(next) > biggest) return { steps, done: false };
  }
  return { steps, done: !nextRedex(steps[steps.length - 1]) };
}

class TooLong extends Error {}
/** The normal form (with `eta`, λx. f x is f too), or null if it isn't reached in `most` steps. */
export function normal(t: Term, eta = false, most = 100_000): Term | null {
  let left = most;
  const go = (x: Term): Term => {
    x = head(x);
    const y = rebuild(x, kids(x).map(([s]) => go(s)));
    if (eta && y.k === 'lam' && y.a.k === 'app' && y.a.x.k === 'var' && y.a.x.s === y.v && !free(y.a.f).has(y.v)) return y.a.f;
    if (eta && y.k === 'pair' && y.a.k === 'proj' && y.b.k === 'proj' && y.a.i === 0 && y.b.i === 1 && same(y.a.a, y.b.a)) return y.a.a;
    return y;
  };
  const head = (x: Term): Term => {
    for (;;) {
      if (--left < 0) throw new TooLong();
      if (x.k === 'app') x = { ...x, f: head(x.f) };
      else if (x.k === 'proj') x = { ...x, a: head(x.a) };
      else if (x.k === 'elim') x = { ...x, s: head(x.s) };
      const y = contract(x);
      if (!y) return x;
      x = y;
    }
  };
  try { return go(t); } catch (e) {
    if (e instanceof TooLong || e instanceof RangeError) return null;
    throw e;
  }
}

/** The same by calculation: β, η and the rest. Null if that isn't settled in time. */
export function alike(a: Term, b: Term): boolean | null {
  if (same(a, b)) return true;
  const [x, y] = [normal(a, true), normal(b, true)];
  return x && y ? same(x, y) : null;
}

// ---------- names for terms ----------

export type Defs = Record<string, Term>;
const cache = new Map<string, Term>();
/** Church's number n: λf x. f (f (… x)). */
export function numeral(n: number): Term {
  let body: Term = v('x');
  for (let i = 0; i < n; i++) body = { k: 'app', f: v('f'), x: body };
  return { k: 'lam', v: 'f', a: { k: 'lam', v: 'x', a: body } };
}
/** `t` with the names that `defs` defines (and numerals, if `numbers`) written out. */
export function unfold(t: Term, defs: Defs, numbers = true): Term {
  for (const name of free(t)) {
    if (Object.hasOwn(defs, name)) t = substitute(t, name, defs[name]);
    else if (numbers && /^\d+$/.test(name) && Number(name) <= 60) {
      if (!cache.has(name)) cache.set(name, numeral(Number(name)));
      t = substitute(t, name, cache.get(name)!);
    }
  }
  return t;
}
/** Which number a term is, if it's one of Church's. */
export function readNumeral(t: Term): number | null {
  if (t.k !== 'lam') return null;
  if (t.a.k === 'var' && t.a.s === t.v) return 1; // η: λf. f
  if (t.a.k !== 'lam' || t.a.v === t.v) return null;
  const [f, x] = [t.v, t.a.v];
  let b = t.a.a;
  let n = 0;
  while (b.k === 'app' && b.f.k === 'var' && b.f.s === f) { b = b.x; n++; }
  return b.k === 'var' && b.s === x ? n : null;
}
