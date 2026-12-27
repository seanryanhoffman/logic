// The language of Course 13: lambda terms, types and the sentences of higher-order logic, in one syntax.
//
// Terms are written as AnTT writes them, so that nothing has to be relearned in Unit 8: λ x. M, f x, (a, b), p.0,
// inl a, elim s [ inl a ↦ M | inr b ↦ N ]. The signs of logic are terms too (of type t), as Church has it.

export type Type =
  | { k: 'base'; s: string }
  | { k: 'hole'; n: number }
  | { k: 'fn' | 'prod' | 'sum'; a: Type; b: Type };

export type BinOp = 'and' | 'or' | 'imp' | 'iff';
export type Term =
  | { k: 'var'; s: string }
  // `ty` is a type that was written; `tv` is the type worked out for a proof, holes and all.
  | { k: 'lam'; v: string; ty?: Type; tv?: Type; a: Term }
  | { k: 'app'; f: Term; x: Term }
  | { k: 'pair'; a: Term; b: Term }
  | { k: 'proj'; i: 0 | 1; a: Term }
  | { k: 'elim'; s: Term; v: string; a: Term; w: string; b: Term }
  | { k: 'bot' }
  | { k: 'not'; a: Term }
  | { k: BinOp; a: Term; b: Term }
  | { k: 'eq'; a: Term; b: Term }
  | { k: 'all' | 'ex'; v: string; ty?: Type; tv?: Type; a: Term };

export const v = (s: string): Term => ({ k: 'var', s });
export const app = (f: Term, ...xs: Term[]): Term => xs.reduce((g, x) => ({ k: 'app', f: g, x }), f);
export const lam = (names: string | string[], a: Term): Term => [names].flat().reduceRight((b, n) => ({ k: 'lam', v: n, a: b }), a);
export const base = (s: string): Type => ({ k: 'base', s });
export const fn = (...ts: Type[]): Type => ts.reduceRight((b, a) => ({ k: 'fn', a, b }));
export const E = base('e');
export const T = base('t');
export const EMPTY = base('⊥');
export const UNIT = base('Unit');

/** Words with a meaning of their own: inl, inr, absurd and tt are constants. */
export const CONSTANTS = ['inl', 'inr', 'absurd', 'tt'] as const;
export const isConstant = (s: string) => (CONSTANTS as readonly string[]).includes(s);

type Kid = [sub: Term, by: string | null];
/** The parts of a term, each with the variable it's under, if any. */
export function kids(t: Term): Kid[] {
  switch (t.k) {
    case 'var': case 'bot': return [];
    case 'lam': case 'all': case 'ex': return [[t.a, t.v]];
    case 'app': return [[t.f, null], [t.x, null]];
    case 'pair': case 'eq': case 'and': case 'or': case 'imp': case 'iff': return [[t.a, null], [t.b, null]];
    case 'proj': case 'not': return [[t.a, null]];
    case 'elim': return [[t.s, null], [t.a, t.v], [t.b, t.w]];
  }
}

/** The same term with other parts, and other names for what binds them. */
export function rebuild(t: Term, parts: Term[], names?: (string | null)[]): Term {
  switch (t.k) {
    case 'var': case 'bot': return t;
    case 'lam': case 'all': case 'ex': return { ...t, v: names?.[0] ?? t.v, a: parts[0] };
    case 'app': return { k: 'app', f: parts[0], x: parts[1] };
    case 'pair': case 'eq': case 'and': case 'or': case 'imp': case 'iff': return { ...t, a: parts[0], b: parts[1] };
    case 'proj': case 'not': return { ...t, a: parts[0] };
    case 'elim': return { k: 'elim', s: parts[0], v: names?.[1] ?? t.v, a: parts[1], w: names?.[2] ?? t.w, b: parts[2] };
  }
}

export function free(t: Term, out = new Set<string>(), bound: readonly string[] = []): Set<string> {
  if (t.k === 'var') { if (!bound.includes(t.s) && !isConstant(t.s)) out.add(t.s); }
  else for (const [sub, by] of kids(t)) free(sub, out, by === null ? bound : [...bound, by]);
  return out;
}

export const sizeOf = (t: Term): number => 1 + kids(t).reduce((n, [s]) => n + sizeOf(s), 0);

/** A name like `like` that isn't in `taken`: x, x′, x′′, … */
export function fresh(like: string, taken: ReadonlySet<string>): string {
  let s = like;
  while (taken.has(s)) s += '′';
  return s;
}

/** `t` with `by` for every free `name`. Bound variables that would catch a free one of `by` are renamed. */
export function substitute(t: Term, name: string, by: Term, freeIn = free(by)): Term {
  if (t.k === 'var') return t.s === name ? by : t;
  if (!free(t).has(name)) return t;
  const parts: Term[] = [];
  const names: (string | null)[] = [];
  for (const [sub, bound] of kids(t)) {
    if (bound === null) { parts.push(substitute(sub, name, by, freeIn)); names.push(null); }
    else if (bound === name) { parts.push(sub); names.push(bound); }
    else if (freeIn.has(bound) && free(sub).has(name)) {
      const other = fresh(bound, new Set([...freeIn, ...free(sub), name]));
      parts.push(substitute(substitute(sub, bound, v(other)), name, by, freeIn));
      names.push(other);
    } else { parts.push(substitute(sub, name, by, freeIn)); names.push(bound); }
  }
  return rebuild(t, parts, names);
}

/** The same term but for the names of bound variables. */
export function same(a: Term, b: Term, xs: readonly string[] = [], ys: readonly string[] = []): boolean {
  if (a.k !== b.k) return false;
  if (a.k === 'var') {
    const s = (b as typeof a).s;
    const [i, j] = [xs.lastIndexOf(a.s), ys.lastIndexOf(s)];
    return i === j && (i >= 0 || a.s === s);
  }
  if (a.k === 'proj' && a.i !== (b as typeof a).i) return false;
  const [ka, kb] = [kids(a), kids(b)];
  return ka.every(([s, x], i) => (x === null ? same(s, kb[i][0], xs, ys) : same(s, kb[i][0], [...xs, x], [...ys, kb[i][1]!])));
}

export function sameType(a: Type, b: Type): boolean {
  if (a.k !== b.k) return false;
  if (a.k === 'base') return a.s === (b as typeof a).s;
  if (a.k === 'hole') return a.n === (b as typeof a).n;
  const o = b as typeof a;
  return sameType(a.a, o.a) && sameType(a.b, o.b);
}

// ---------- writing ----------

const LEVEL = { fn: 0, sum: 1, prod: 2 } as const;
export function printType(t: Type, level = 0): string {
  if (t.k === 'base') return t.s;
  if (t.k === 'hole') return ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ'][t.n] ?? `α${t.n}`;
  const mine = LEVEL[t.k];
  const s = `${printType(t.a, mine + 1)} ${t.k === 'fn' ? '→' : t.k === 'sum' ? '⊎' : '×'} ${printType(t.b, t.k === 'fn' ? 0 : mine + 1)}`;
  return mine < level ? `(${s})` : s;
}

export const SIGN: Record<BinOp, string> = { and: '∧', or: '∨', imp: '→', iff: '↔' };

export const isBin = (t: Term): t is Term & { k: BinOp } => t.k in SIGN;

// How tightly a term holds together: 0 λ and dotted quantifiers, 1 connectives, 2 ¬, ∀x, =, 3 applications, 4 the rest.
const hold = (t: Term): number =>
  t.k === 'lam' || ((t.k === 'all' || t.k === 'ex') && t.ty) ? 0 : isBin(t) ? 1 : t.k === 'not' || t.k === 'eq' || t.k === 'all' || t.k === 'ex' ? 2 : t.k === 'app' || t.k === 'elim' ? 3 : 4;

/** A term as it's written, with the part of the term that each stretch of it stands for (its path of child numbers). */
export interface Piece { path: number[]; parts: (string | Piece)[] }

/** `hol` writes F(a, b) for F a b, when the function is a name. */
export function pieces(t: Term, hol = false, path: number[] = []): Piece {
  const sub = (x: Term, i: number, least = 0, from = path): (string | Piece)[] => {
    const p = pieces(x, hol, [...from, i]);
    return hold(x) < least ? ['(', p, ')'] : [p];
  };
  const parts = ((): (string | Piece)[] => {
    switch (t.k) {
      case 'var': return [t.s];
      case 'bot': return ['⊥'];
      case 'lam': {
        const names: string[] = [];
        let b: Term = t;
        let at = path;
        while (b.k === 'lam') { names.push(b.ty ? `(${b.v} : ${printType(b.ty)})` : b.v); b = b.a; at = [...at, 0]; }
        return [`λ${names.length === 1 && t.ty ? `${t.v} : ${printType(t.ty)}` : names.join(' ')}. `, pieces(b, hol, at)];
      }
      case 'app': {
        if (hol) {
          const args: (string | Piece)[][] = [];
          let f: Term = t;
          let at = path;
          while (f.k === 'app') { args.unshift(sub(f.x, 1, 0, at)); f = f.f; at = [...at, 0]; }
          const head = pieces(f, hol, at);
          return [...(f.k === 'var' ? [head] : ['(', head, ')']), '(', ...args.flatMap((a, i) => (i ? [', ', ...a] : a)), ')'];
        }
        return [...sub(t.f, 0, 3), ' ', ...sub(t.x, 1, 4)];
      }
      case 'pair': return ['(', ...sub(t.a, 0), ', ', ...sub(t.b, 1), ')'];
      case 'proj': return [...sub(t.a, 0, 4), `.${t.i}`];
      case 'elim': return ['elim ', ...sub(t.s, 0, 4), ` [ inl ${t.v} ↦ `, ...sub(t.a, 1), ` | inr ${t.w} ↦ `, ...sub(t.b, 2), ' ]'];
      case 'not': return ['¬', ...sub(t.a, 0, 2)];
      case 'eq': return [...sub(t.a, 0, 3), ' = ', ...sub(t.b, 1, 3)];
      case 'all': case 'ex': return [t.k === 'all' ? '∀' : '∃', ...(t.ty ? [`${t.v} : ${printType(t.ty)}. `, ...sub(t.a, 0)] : [`${t.v} `, ...sub(t.a, 0, 2)])];
      default: {
        const chain = (t.k === 'and' || t.k === 'or') && t.a.k === t.k;
        return [...sub(t.a, 0, chain ? 1 : 2), ` ${SIGN[t.k]} `, ...sub(t.b, 1, 2)];
      }
    }
  })();
  return { path, parts };
}
const flat = (p: Piece): string => p.parts.map((x) => (typeof x === 'string' ? x : flat(x))).join('');
export const print = (t: Term, hol = false): string => flat(pieces(t, hol));

export function at(t: Term, path: readonly number[]): Term {
  return path.reduce((x, i) => kids(x)[i][0], t);
}
export function put(t: Term, path: readonly number[], by: Term): Term {
  if (!path.length) return by;
  return rebuild(t, kids(t).map(([s], i) => (i === path[0] ? put(s, path.slice(1), by) : s)));
}
