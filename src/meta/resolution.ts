import type { Formula, Term } from '../logic/syntax';

// Resolution (Course 11, Unit 7): formulas into clauses, clauses against each other, and a prover that
// searches for the empty clause. A term is a variable, or a name or function with what it's given.

export type T = { v: string } | { f: string; a: T[] };
export interface Literal { neg: boolean; p: string; a: T[] }
export type Clause = Literal[];

export class ClauseError extends Error {}

// ---------- reading and writing ----------

export const EMPTY_CLAUSE = '□';
export const showTerm = (t: T): string => ('v' in t ? t.v : t.a.length ? `${t.f}(${t.a.map(showTerm).join(', ')})` : t.f);
export const showLiteral = (l: Literal) => `${l.neg ? '¬' : ''}${l.p}${l.a.length ? `(${l.a.map(showTerm).join(', ')})` : ''}`;
export const showClause = (c: Clause) => (c.length ? c.map(showLiteral).join(' ∨ ') : EMPTY_CLAUSE);

/** Reads a clause such as "¬P ∨ Q(x, f(a))". Variables are s to z; other small letters are names and functions. */
export function readClause(text: string): Clause {
  const s = text.replace(/~/g, '¬').replace(/\|/g, '∨').replace(/\s/g, '');
  if (s === EMPTY_CLAUSE || s === '⊥') return [];
  let i = 0;
  const arity = new Map<string, number>();
  const word = (re: RegExp, what: string) => { re.lastIndex = i; const m = re.exec(s); if (!m) throw new ClauseError(`Expected ${what}${i < s.length ? `, not “${s[i]}”` : ' at the end'}.`); i = re.lastIndex; return m[0]; };
  const args = (): T[] => {
    if (s[i] !== '(') return [];
    const out: T[] = [];
    do { i++; out.push(term()); } while (s[i] === ',');
    if (s[i] !== ')') throw new ClauseError('A bracket isn’t closed.');
    i++;
    return out;
  };
  const known = (n: string, a: T[]) => { const k = arity.get(n); if (k !== undefined && k !== a.length) throw new ClauseError(`${n} is used with different numbers of things.`); arity.set(n, a.length); };
  const term = (): T => {
    const n = word(/[a-z][0-9]*/y, 'a name or a variable');
    if (/^[s-z]/.test(n)) return { v: n };
    const a = args();
    known(n, a);
    return { f: n, a };
  };
  const out: Clause = [];
  for (;;) {
    const neg = s[i] === '¬';
    if (neg) i++;
    const p = word(/[A-Z][0-9]*/y, 'a capital letter');
    const a = args();
    known(p, a);
    out.push({ neg, p, a });
    if (i === s.length) return tidy(out);
    if (s[i] !== '∨') throw new ClauseError(`Between the parts of a clause comes ∨, not “${s[i]}”.`);
    i++;
  }
}

// ---------- matching ----------

type Subst = Map<string, T>;
export const eqTerm = (x: T, y: T): boolean => ('v' in x ? 'v' in y && x.v === y.v : !('v' in y) && x.f === y.f && x.a.length === y.a.length && x.a.every((t, i) => eqTerm(t, y.a[i])));
const eqLiteral = (x: Literal, y: Literal) => x.neg === y.neg && x.p === y.p && x.a.length === y.a.length && x.a.every((t, i) => eqTerm(t, y.a[i]));
const walk = (t: T, s: Subst): T => { while ('v' in t && s.has(t.v)) t = s.get(t.v)!; return t; };
const occurs = (v: string, t: T, s: Subst): boolean => { const u = walk(t, s); return 'v' in u ? u.v === v : u.a.some((x) => occurs(v, x, s)); };
export const put = (t: T, s: Subst): T => { const u = walk(t, s); return 'v' in u ? u : { f: u.f, a: u.a.map((x) => put(x, s)) }; };

/** What the variables have to be for the two lists of terms to become the same, or null. */
export function unify(xs: readonly T[], ys: readonly T[], start: Subst = new Map()): Subst | null {
  if (xs.length !== ys.length) return null;
  const s = new Map(start);
  const go = (a: T, b: T): boolean => {
    const [x, y] = [walk(a, s), walk(b, s)];
    if ('v' in x) { if ('v' in y && x.v === y.v) return true; if (occurs(x.v, y, s)) return false; s.set(x.v, y); return true; }
    if ('v' in y) return go(y, x);
    return x.f === y.f && x.a.length === y.a.length && x.a.every((t, i) => go(t, y.a[i]));
  };
  return xs.every((x, i) => go(x, ys[i])) ? s : null;
}

const VARS = ['x', 'y', 'z', 'u', 'v', 'w', 's', 't'];
const varName = (i: number) => (i < VARS.length ? VARS[i] : `x${i - VARS.length + 1}`);
const termsIn = function* (t: T): Generator<T> { yield t; if (!('v' in t)) for (const x of t.a) yield* termsIn(x); };
export const varsIn = (c: Clause): string[] => [...new Set(c.flatMap((l) => l.a.flatMap((t) => [...termsIn(t)].flatMap((x) => ('v' in x ? [x.v] : [])))))];
const rename = (t: T, f: (v: string) => string): T => ('v' in t ? { v: f(t.v) } : { f: t.f, a: t.a.map((x) => rename(x, f)) });
const renameAll = (c: Clause, f: (v: string) => string): Clause => c.map((l) => ({ ...l, a: l.a.map((t) => rename(t, f)) }));

/** Without repeated literals, and with its variables called x, y, z in the order they come. */
export function tidy(c: Clause): Clause {
  const once = c.filter((l, i) => !c.slice(0, i).some((k) => eqLiteral(k, l)));
  const vars = varsIn(once);
  return vars.length ? renameAll(once, (v) => varName(vars.indexOf(v))) : once;
}
export const isTrivial = (c: Clause) => c.some((l) => c.some((k) => !l.neg && k.neg && eqLiteral({ ...k, neg: false }, l)));

export interface Resolvent { clause: Clause; /** Which literal of each clause goes. */ left: number; right: number; /** What the variables became, in words, such as "x is a". */ puts: string[] }

/** Every clause that two clauses give. The second one's variables are kept apart by a stroke. */
export function resolvents(a: Clause, b: Clause): Resolvent[] {
  const shared = varsIn(a).filter((v) => varsIn(b).includes(v));
  const c = shared.length ? renameAll(b, (v) => `${v}′`) : b;
  const out: Resolvent[] = [];
  a.forEach((l, left) => c.forEach((k, right) => {
    if (l.p !== k.p || l.neg === k.neg) return;
    const s = unify(l.a, k.a);
    if (!s) return;
    const rest = [...a.filter((_, i) => i !== left), ...c.filter((_, i) => i !== right)].map((m) => ({ ...m, a: m.a.map((t) => put(t, s)) }));
    out.push({ clause: tidy(rest), left, right, puts: [...s.keys()].map((v) => `${v} is ${showTerm(put({ v }, s))}`) });
  }));
  return out;
}

/** What a clause becomes when two of its parts are made the same. */
export function factors(c: Clause): Clause[] {
  const out: Clause[] = [];
  c.forEach((l, i) => c.slice(i + 1).forEach((k) => {
    if (l.p !== k.p || l.neg !== k.neg) return;
    const s = unify(l.a, k.a);
    if (s) out.push(tidy(c.map((m) => ({ ...m, a: m.a.map((t) => put(t, s)) }))));
  }));
  return out;
}

/** One way: the variables of `c` can be filled in so that all its parts are in `d`. Then `d` says nothing new. */
export function subsumes(c: Clause, d: Clause): boolean {
  if (c.length > d.length) return false;
  const match = (x: T, y: T, s: Subst): boolean => {
    if ('v' in x) { const was = s.get(x.v); if (was) return eqTerm(was, y); s.set(x.v, y); return true; }
    return !('v' in y) && x.f === y.f && x.a.length === y.a.length && x.a.every((t, i) => match(t, y.a[i], s));
  };
  const go = (i: number, s: Subst): boolean => i === c.length || d.some((k) => {
    const l = c[i];
    if (l.p !== k.p || l.neg !== k.neg || l.a.length !== k.a.length) return false;
    const t = new Map(s);
    return l.a.every((x, j) => match(x, k.a[j], t)) && go(i + 1, t);
  });
  return go(0, new Map());
}

// ---------- the prover ----------

export interface Step { clause: Clause; /** The steps it comes from: none for a clause that was given. */ from: number[]; puts?: string[] }
export type Search = { found: true; steps: Step[]; tried: number } | { found: false; /** Nothing new can be made any more, so there is no refutation. */ closed: boolean; tried: number; kept: number };

const size = (c: Clause) => c.reduce((n, l) => n + 1 + l.a.reduce((m, t) => m + [...termsIn(t)].length, 0), 0);

/** Looks for the empty clause: always the smallest clause next, against everything used so far. */
export function refute(given: readonly Clause[], limit = 4000): Search {
  const all: Step[] = [];
  const live = new Set<number>();
  const waiting: number[] = [];
  let tried = 0;
  const add = (step: Step): boolean => {
    if (isTrivial(step.clause)) return false;
    for (const i of live) if (subsumes(all[i].clause, step.clause)) return false;
    for (const i of live) if (subsumes(step.clause, all[i].clause)) live.delete(i);
    all.push(step);
    live.add(all.length - 1);
    waiting.push(all.length - 1);
    return step.clause.length === 0;
  };
  const answer = (): Search => {
    // Only the steps that the empty clause needs.
    const need = new Set<number>([all.length - 1]);
    for (let i = all.length - 1; i >= 0; i--) if (need.has(i)) all[i].from.forEach((j) => need.add(j));
    const kept = all.map((_, i) => i).filter((i) => need.has(i));
    return { found: true, tried, steps: kept.map((i) => ({ ...all[i], from: all[i].from.map((j) => kept.indexOf(j)) })) };
  };
  for (const c of given) if (add({ clause: tidy(c), from: [] })) return answer();
  const used: number[] = [];
  let turn = 0;
  while (waiting.length) {
    // Mostly the smallest, but every fifth time the oldest, so that none waits for ever.
    let best = 0;
    if (++turn % 5) waiting.forEach((w, i) => { if (size(all[w].clause) < size(all[waiting[best]].clause)) best = i; });
    const [now] = waiting.splice(best, 1);
    if (!live.has(now)) continue;
    used.push(now);
    for (const f of factors(all[now].clause)) { tried++; if (add({ clause: f, from: [now] })) return answer(); }
    for (const u of [...used]) {
      if (!live.has(u) || !live.has(now)) continue;
      for (const r of resolvents(all[u].clause, all[now].clause)) {
        if (++tried > limit) return { found: false, closed: false, tried, kept: live.size };
        if (add({ clause: r.clause, from: [u, now], puts: r.puts })) return answer();
      }
    }
  }
  return { found: false, closed: true, tried, kept: live.size };
}

// ---------- from formulas to clauses ----------

/** A formula on its way to clauses: like Formula, but its terms may hold functions. */
export type F = { k: 'lit'; neg: boolean; p: string; a: T[] } | { k: 'and' | 'or'; l: F; r: F } | { k: 'all' | 'ex'; v: string; b: F } | { k: 'bot' | 'top' };

export function showF(f: F, outer = true): string {
  switch (f.k) {
    case 'lit': return showLiteral(f);
    case 'bot': return '⊥';
    case 'top': return '¬⊥';
    case 'all': case 'ex': return `${f.k === 'all' ? '∀' : '∃'}${f.v}${f.b.k === 'all' || f.b.k === 'ex' || (f.b.k === 'lit' && f.b.neg) ? '' : ' '}${showF(f.b, false)}`;
    default: { const s = `${showF(f.l, f.l.k === f.k)} ${f.k === 'and' ? '∧' : '∨'} ${showF(f.r, false)}`; return outer ? s : `(${s})`; }
  }
}

const term = (t: Term): T => { if (t.k === 'fn') throw new ClauseError('The prover here knows nothing of numbers.'); return t.k === 'var' ? { v: t.s } : { f: t.s, a: [] }; };

/** Only ∧, ∨ and quantifiers, with ¬ right in front of a predicate. */
function inward(f: Formula, neg: boolean): F {
  switch (f.k) {
    case 'pred': return { k: 'lit', neg, p: f.p, a: f.args.map(term) };
    case 'eq': throw new ClauseError('The prover here doesn’t know what = means.');
    case 'bot': return { k: neg ? 'top' : 'bot' };
    case 'mod': case 'two': throw new ClauseError(`The prover here knows nothing of ${f.op}.`);
    case 'not': return inward(f.a, !neg);
    case 'and': case 'or': return { k: (f.k === 'and') === neg ? 'or' : 'and', l: inward(f.a, neg), r: inward(f.b, neg) };
    case 'imp': return { k: neg ? 'and' : 'or', l: inward(f.a, !neg), r: inward(f.b, neg) };
    case 'iff': return neg
      ? { k: 'and', l: { k: 'or', l: inward(f.a, false), r: inward(f.b, false) }, r: { k: 'or', l: inward(f.a, true), r: inward(f.b, true) } }
      : { k: 'and', l: { k: 'or', l: inward(f.a, true), r: inward(f.b, false) }, r: { k: 'or', l: inward(f.b, true), r: inward(f.a, false) } };
    case 'all': case 'ex': return { k: (f.k === 'all') === neg ? 'ex' : 'all', v: f.v, b: inward(f.a, neg) };
  }
}

const mapF = (f: F, g: (t: T) => T): F => f.k === 'lit' ? { ...f, a: f.a.map(g) } : f.k === 'and' || f.k === 'or' ? { ...f, l: mapF(f.l, g), r: mapF(f.r, g) } : f.k === 'all' || f.k === 'ex' ? { ...f, b: mapF(f.b, g) } : f;
const swap = (t: T, v: string, by: T): T => ('v' in t ? (t.v === v ? by : t) : { f: t.f, a: t.a.map((x) => swap(x, v, by)) });

export interface Clausing { inward: string; apart: string; skolem: string; clauses: Clause[] }

/** Names that are free for new names and functions, kept across the formulas of one problem. */
export class Fresh {
  private n = 0;
  private readonly taken: Set<string>;
  constructor(taken: Iterable<string>) { this.taken = new Set(taken); }
  next(isFn: boolean): string {
    const pool = isFn ? ['f', 'g', 'h', 'k'] : ['c', 'd', 'e', 'm', 'n', 'p', 'q', 'r'];
    let s = pool.find((x) => !this.taken.has(x));
    while (!s) { const x = `${isFn ? 'f' : 'c'}${++this.n}`; if (!this.taken.has(x)) s = x; }
    this.taken.add(s);
    return s;
  }
}

/** The clauses of a formula, with the forms on the way there. */
export function clausesOf(f: Formula, fresh: Fresh): Clausing {
  const one = inward(f, false);
  // Every quantifier its own variable.
  let n = 0;
  const apart = (g: F): F => {
    if (g.k === 'and' || g.k === 'or') return { ...g, l: apart(g.l), r: apart(g.r) };
    if (g.k !== 'all' && g.k !== 'ex') return g;
    const v = varName(n++);
    return { k: g.k, v, b: apart(replaceBound(g.b, g.v, { v: `#${v}` })) };
  };
  const clean = (g: F): F => mapF(g, (t) => rename(t, (v) => v.replace(/^#/, '')));
  const two = clean(apart(one));
  const three = skolem(two, [], fresh);
  return { inward: showF(one), apart: showF(two), skolem: showF(three), clauses: spread(matrix(three)).map(tidy).filter((c) => !isTrivial(c)) };
}

function skolem(g: F, outer: string[], fresh: Fresh): F {
  if (g.k === 'and' || g.k === 'or') { const l = skolem(g.l, outer, fresh); return { ...g, l, r: skolem(g.r, outer, fresh) }; }
  if (g.k === 'all') return { ...g, b: skolem(g.b, [...outer, g.v], fresh) };
  if (g.k !== 'ex') return g;
  const by: T = { f: fresh.next(outer.length > 0), a: outer.map((v) => ({ v })) };
  return skolem(mapF(g.b, (t) => swap(t, g.v, by)), outer, fresh);
}

/** Puts a term in for a variable, but not where another quantifier binds the same one. */
function replaceBound(g: F, v: string, by: T): F {
  if (g.k === 'lit') return { ...g, a: g.a.map((t) => swap(t, v, by)) };
  if (g.k === 'and' || g.k === 'or') return { ...g, l: replaceBound(g.l, v, by), r: replaceBound(g.r, v, by) };
  if (g.k === 'all' || g.k === 'ex') return g.v === v ? g : { ...g, b: replaceBound(g.b, v, by) };
  return g;
}

const matrix = (g: F): F => (g.k === 'all' ? matrix(g.b) : g.k === 'and' || g.k === 'or' ? { ...g, l: matrix(g.l), r: matrix(g.r) } : g);
function spread(g: F): Clause[] {
  switch (g.k) {
    case 'lit': return [[{ neg: g.neg, p: g.p, a: g.a }]];
    case 'bot': return [[]];
    case 'top': return [];
    case 'and': return [...spread(g.l), ...spread(g.r)];
    case 'or': { const [a, b] = [spread(g.l), spread(g.r)]; return a.flatMap((x) => b.map((y) => [...x, ...y])); }
    default: return spread(g.b);
  }
}
