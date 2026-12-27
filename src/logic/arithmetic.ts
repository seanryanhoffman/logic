import { eachSymbol, freeVars, type Formula, type Term } from './syntax';

// Formulas about the natural numbers (Course 11): whether they're true, which numbers they're true of,
// and the number that a formula itself gets.
//
// No program can decide truth in arithmetic (Unit 9 proves it), so an unbounded quantifier is tried up
// to a limit. Where the formula itself says how far to look (∃y (y < x ∧ …), ∃y (y = x × x ∧ …)), the
// answer is exact.

type Env = Record<string, number>;

export function valueOf(t: Term, env: Env = {}): number {
  if (t.k !== 'fn') {
    const v = env[t.s];
    if (v === undefined) throw new Error(t.k === 'var' ? `The variable ${t.s} is free here.` : `Nothing says which number ${t.s} is.`);
    return v;
  }
  switch (t.s) {
    case '0': return 0;
    case '′': return valueOf(t.args[0], env) + 1;
    case '+': return valueOf(t.args[0], env) + valueOf(t.args[1], env);
    case '×': return valueOf(t.args[0], env) * valueOf(t.args[1], env);
  }
}

const has = (t: Term, v: string) => { let yes = false; eachSymbol(t, (x) => { if (x.k === 'var' && x.s === v) yes = true; }); return yes; };
const parts = (f: Formula, k: 'and' | 'or'): Formula[] => (f.k === k ? [...parts(f.a, k), ...parts(f.b, k)] : [f]);

/** What a formula says about how far v has to be looked for: exactly one value, or below a limit. */
function hint(conjuncts: Formula[], v: string, env: Env): { only?: number; below?: number } {
  let below: number | undefined;
  for (const c of conjuncts) {
    if (c.k === 'eq') {
      for (const [a, b] of [[c.l, c.r], [c.r, c.l]]) if (a.k === 'var' && a.s === v && !has(b, v)) return { only: valueOf(b, env) };
    } else if (c.k === 'pred' && c.p === '<') {
      const [a, b] = c.args;
      if (a.k === 'var' && a.s === v && !has(b, v)) below = Math.min(below ?? Infinity, valueOf(b, env));
    }
  }
  return { below };
}

export interface Reach {
  /** How far a quantifier goes that needs one example, and one that needs all of them. */
  one: number;
  every: number;
}

export interface Truth {
  value: boolean;
  /** False when a quantifier stopped at its limit without an answer that settles it. */
  sure: boolean;
}

/** Is it true of the natural numbers, as far as was looked? */
export function holds(f: Formula, env: Env = {}, reach: Reach = { one: 200, every: 40 }): Truth {
  const go = (g: Formula, e: Env, positive: boolean): Truth => {
    switch (g.k) {
      case 'pred': {
        if (g.p !== '<') throw new Error(`${g.p} isn't in the language of arithmetic: only =, <, 0, ′, + and × are.`);
        return { value: valueOf(g.args[0], e) < valueOf(g.args[1], e), sure: true };
      }
      case 'eq': return { value: valueOf(g.l, e) === valueOf(g.r, e), sure: true };
      case 'bot': return { value: false, sure: true };
      case 'mod': case 'two': throw new Error(`${g.op} isn't in the language of arithmetic.`);
      case 'not': { const r = go(g.a, e, !positive); return { value: !r.value, sure: r.sure }; }
      case 'and': return both(go(g.a, e, positive), () => go(g.b, e, positive));
      case 'or': return not(both(not(go(g.a, e, positive)), () => not(go(g.b, e, positive))));
      case 'imp': return not(both(go(g.a, e, !positive), () => not(go(g.b, e, positive))));
      case 'iff': { const [a, b] = [go(g.a, e, positive), go(g.b, e, positive)]; return { value: a.value === b.value, sure: a.sure && b.sure }; }
      case 'all': case 'ex': {
        const ex = g.k === 'ex';
        const narrowed = ex ? hint(parts(g.a, 'and'), g.v, e) : g.a.k === 'imp' ? hint(parts(g.a.a, 'and'), g.v, e) : {};
        const limit = ex === positive ? reach.one : reach.every;
        const [from, to] = narrowed.only !== undefined ? [narrowed.only, narrowed.only] : [0, (narrowed.below ?? limit + 1) - 1];
        // The one value to look at is known, or everything below the limit is looked at.
        const complete = narrowed.only !== undefined || narrowed.below !== undefined;
        let sure = true;
        for (let n = from; n <= to; n++) {
          const r = go(g.a, { ...e, [g.v]: n }, positive);
          if (r.value === ex && r.sure) return r;
          if (r.value === ex) return { value: ex, sure: false };
          sure &&= r.sure;
        }
        return { value: !ex, sure: sure && complete };
      }
    }
  };
  return go(f, env, true);
}

const not = (r: Truth): Truth => ({ value: !r.value, sure: r.sure });
function both(a: Truth, b: () => Truth): Truth {
  if (!a.value && a.sure) return a;
  const r = b();
  if (!r.value) return { value: false, sure: r.sure || (!a.value && a.sure) };
  return { value: a.value, sure: a.sure && r.sure };
}

/** How deep quantifiers with no limit of their own are nested, which decides how far each can go. */
function depth(f: Formula): number {
  switch (f.k) {
    case 'pred': case 'eq': case 'bot': return 0;
    case 'not': case 'mod': return depth(f.a);
    case 'all': case 'ex': return 1 + depth(f.a);
    default: return Math.max(depth(f.a), depth(f.b));
  }
}

/** Limits that keep the work within about a second. */
export function reachOf(f: Formula, tries: number): Reach {
  const d = Math.max(1, depth(f));
  const each = Math.floor((3e6 / Math.max(1, tries)) ** (1 / d));
  const one = Math.max(25, Math.min(400, each));
  return { one, every: Math.min(40, one) };
}

/** The numbers up to a limit, or the pairs of them, that a formula is true of. */
export function trueOf(f: Formula, vars: readonly string[], upto: number): { tuples: number[][]; sure: boolean } {
  for (const v of freeVars(f)) if (!vars.includes(v)) throw new Error(vars.length ? `Only ${vars.join(' and ')} may be free in it, but ${v} is too.` : `Nothing may be free in it, but ${v} is.`);
  let all: number[][] = [[]];
  for (let i = 0; i < vars.length; i++) all = all.flatMap((t) => Array.from({ length: upto + 1 }, (_, n) => [...t, n]));
  const reach = reachOf(f, all.length);
  let sure = true;
  const tuples = all.filter((t) => {
    const r = holds(f, Object.fromEntries(vars.map((v, i) => [v, t[i]])), reach);
    sure &&= r.sure;
    return r.value;
  });
  return { tuples, sure };
}

// ---------- the number of a formula ----------

/** Every symbol's two digits. A formula's number is its symbols' digits in a row. */
export const CODES: Record<string, string> = {
  '0': '11', '′': '12', '+': '13', '×': '14', '=': '15', '<': '16', '(': '17', ')': '18',
  '¬': '21', '∧': '22', '∨': '23', '→': '24', '↔': '25', '∀': '26', '∃': '27', '⊥': '28',
  x: '31', y: '32', z: '33', u: '34', v: '35', w: '36',
};
const SYMBOL_OF = Object.fromEntries(Object.entries(CODES).map(([s, c]) => [c, s]));

/** The number of a formula as it's written (spaces don't count), or null if a symbol has no code. */
export function numberOf(text: string): string | null {
  const codes = [...text.replace(/\s/g, '')].map((c) => CODES[c]);
  return codes.length && codes.every(Boolean) ? codes.join('') : null;
}

/** The symbols that a number stands for, or null if it's nobody's number. */
export function textOf(n: string): string | null {
  if (!/^(\d\d)+$/.test(n)) return null;
  const symbols = n.match(/../g)!.map((c) => SYMBOL_OF[c]);
  return symbols.every(Boolean) ? symbols.join('') : null;
}
