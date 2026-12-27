import type { Formula } from '../logic/syntax';
import { checkLines, connectiveRule, HOL_ONLY, SHAPES, TFL_BASIC, TFL_DERIVED, type ProofLineInput, type ProofResult, type Speech } from '../logic/proof';
import { readTerm } from './parse';
import { normal } from './reduce';
import { base, free, kids, print, rebuild, same, substitute, T, v, type Term, type Type, printType } from './terms';
import { Infer, Mistyped, type Env } from './types';

// Proofs in higher-order logic: the same Fitch system as Course 1, where a variable may stand for a property, a
// function or anything else, and what is put in for it may be a λ-term, named after a colon: “∀E 1: λx. ¬F(x)”.
// Sentences that differ only by working λ-terms out count as the same, except in R.

export const HOL_RULES: readonly string[] = [...TFL_BASIC, ...TFL_DERIVED, ...HOL_ONLY];
const SHAPE: Record<string, [number, number]> = { ...Object.fromEntries([...TFL_BASIC, ...TFL_DERIVED, ...HOL_ONLY].map((r) => [r, SHAPES[r as keyof typeof SHAPES]])), β: [1, 0], Ext: [1, 0] };

const show = (t: Term) => `“${print(t, true)}”`;
/** s to z and X to Z are for variables; every other free name stands for something. */
export const isVariable = (s: string) => /^[s-zX-Z][0-9′]*$/.test(s);

/** Reads and types all the lines together, so that a name is of one type throughout. */
export class Speaker {
  private inf = new Infer(true);
  env: Env = {};
  constructor(sentences: readonly Term[] = [], given: Env = {}) {
    Object.assign(this.env, given);
    for (const s of sentences) this.sentence(s);
  }
  type(t: Term): Type {
    for (const n of free(t)) this.env[n] ??= this.inf.hole();
    return this.inf.type(t, this.env);
  }
  sentence(t: Term): void {
    const ty = this.type(t);
    if (this.inf.unify(ty, T)) throw new Mistyped(`This is of type ${printType(this.inf.full(ty))}, and a line has to be a sentence, of type t.`, t);
  }
  /** Whether two types can be one and the same, given what's known; from then on they are. */
  agree(a: Type, b: Type): boolean { return this.inf.attempt(() => !this.inf.unify(a, b)); }
  /** The same term, with the same types at its binders. */
  same(a: Term, b: Term): boolean {
    const types = (x: Term, y: Term): boolean => {
      if ((x.k === 'lam' || x.k === 'all' || x.k === 'ex') && x.tv && (y as typeof x).tv && this.inf.unify(x.tv, (y as typeof x).tv!)) return false;
      const ky = kids(y);
      return kids(x).every(([s], i) => types(s, ky[i][0]));
    };
    return same(a, b) && this.inf.attempt(() => types(a, b));
  }
  /** The same once worked out. */
  equal = (a: Term, b: Term): boolean => {
    if (this.same(a, b)) return true;
    const [x, y] = [normal(a, true), normal(b, true)];
    return !!x && !!y && this.same(x, y);
  };
  marked(t: Term): Term { return this.inf.marked(t); }
  settled(t: Term): Term { const s = rebuild(t, kids(t).map(([k]) => this.settled(k))); return (s.k === 'lam' || s.k === 'all' || s.k === 'ex') && s.tv ? { ...s, ty: this.inf.settle(s.tv, base('e')) } : s; }
  hole(): Type { return this.inf.hole(); }
  say(t: Type): string { return printType(this.inf.settle(t, base('e'))); }
  known(): Env { return Object.fromEntries(Object.entries(this.env).map(([k, t]) => [k, this.inf.settle(t, base('e'))])); }
}

/** If `inst` is `body` with one term for the free variable `x`, that term; only what can be read off without guessing. */
function witness(body: Term, x: string, inst: Term, equal: (a: Term, b: Term) => boolean): Term | null {
  let found: Term | null = null;
  let no = false;
  const walk = (a: Term, b: Term, bound: string[]): void => {
    if (no || found) return;
    if (a.k === 'var' && a.s === x && !bound.includes(x)) { if ([...free(b)].some((n) => bound.includes(n))) no = true; else found = b; return; }
    if (a.k !== b.k) return;
    const [ka, kb] = [kids(a), kids(b)];
    ka.forEach(([s, by], i) => { if (by === kb[i][1]) walk(s, kb[i][0], by === null ? bound : [...bound, by]); });
  };
  walk(body, inst, []);
  return found && equal(substitute(body, x, found), inst) ? found : null;
}

/** True if `to` comes from `from` by putting `b` for some of the places where `a` stands. */
function replacesSome(from: Term, to: Term, a: Term, b: Term, same: (a: Term, b: Term) => boolean, equal: (a: Term, b: Term) => boolean): boolean {
  const walk = (x: Term, y: Term, bound: string[]): boolean => {
    if (same(x, y)) return true;
    if (same(x, a) && same(y, b) && !bound.some((n) => free(a).has(n) || free(b).has(n))) return true;
    if (x.k !== y.k || (x.k === 'proj' && x.i !== (y as typeof x).i)) return false;
    const [kx, ky] = [kids(x), kids(y)];
    if ((x.k === 'lam' || x.k === 'all' || x.k === 'ex') && !same({ ...x, a: { k: 'bot' } }, { ...(y as typeof x), a: { k: 'bot' } })) return false;
    return x.k !== 'var' && kx.length > 0 && kx.every(([s, by], i) => by === ky[i][1] && walk(s, ky[i][0], by === null ? bound : [...bound, by]));
  };
  const all = (x: Term): Term => (same(x, a) ? b : rebuild(x, kids(x).map(([s, by]) => (by !== null && (free(a).has(by) || free(b).has(by)) ? s : all(s)))));
  if (walk(from, to, [])) return true;
  const [n, m] = [normal(from, true), normal(to, true)];
  // Some places changed and then worked out: try the places one by one, then all of them.
  const places: Term[] = [];
  const each = (x: Term, back: (y: Term) => Term): void => {
    if (same(x, a)) places.push(back(b));
    kids(x).forEach(([s, by], i) => { if (by === null || !(free(a).has(by) || free(b).has(by))) each(s, (y) => back(rebuild(x, kids(x).map(([k], j) => (j === i ? y : k))))); });
  };
  each(from, (y) => y);
  return !!n && !!m && (walk(n, m, []) || [...places, all(from)].some((t) => equal(t, m)));
}

export function checkHol(input: readonly ProofLineInput[], problem?: { premises: Term[]; conclusion: Term }, allowed: readonly string[] = HOL_RULES, given: Env = {}): ProofResult & { types: Env; /** The lines, with the types that the proof gives their variables. */ read: (Term | null)[] } {
  const split = (rule: string): [string, string] => { const i = rule.indexOf(':'); return i < 0 ? [rule, ''] : [rule.slice(0, i), rule.slice(i + 1)]; };
  const sp = new Speaker(problem ? [...problem.premises, problem.conclusion] : [], given);
  const { equal } = sp;
  const read: (Term | null)[] = input.map(() => null);

  const named = (extra: string): Term | string => {
    const r = readTerm(extra, true);
    if (!r.ok) return `What’s after the colon has a mistake: ${r.error}`;
    try { sp.type(r.it); return sp.marked(r.it); } catch (e) { if (e instanceof Mistyped) return `What’s after the colon doesn’t work: ${e.message}`; throw e; }
  };
  type Q = Term & { k: 'all' | 'ex' };
  /** Whether `t` may stand for the variable of `q`; a message if not. */
  const fits = (q: Q, t: Term): string | null => {
    const want = q.tv!;
    const got = sp.type(t);
    return sp.agree(want, got) ? null : `${q.v} in ${show(q)} is of type ${sp.say(want)}, but ${show(t)} is of type ${sp.say(got)}.`;
  };
  const open = (q: Q, t: Term) => substitute(q.a, q.v, t);
  /** The term that turns `q` into `inst`: named after the colon, or read off, or one of the names in it. */
  const putIn = (q: Q, inst: Term, extra: string, rule: string): Term | string | null => {
    if (extra.trim()) {
      const t = named(extra);
      if (typeof t === 'string') return t;
      const no = fits(q, t);
      if (no) return no;
      return equal(open(q, t), inst) ? t : `With ${show(t)} for ${q.v}, ${show(q)} gives ${show(normal(open(q, t), true) ?? open(q, t))}, not this.`;
    }
    if (!free(q.a).has(q.v)) return equal(q.a, inst) ? v(q.v) : null;
    const direct = witness(q.a, q.v, inst, equal);
    if (direct && !fits(q, direct)) return direct;
    for (const n of free(inst)) if (!isVariable(n) && equal(open(q, v(n)), inst) && !fits(q, v(n))) return v(n);
    return `I can’t tell what stands for ${q.v} here. Name it after a colon, as in “${rule} 1: λx. F(x)”.`;
  };

  const speech: Speech<Term> = {
    read: (text, line) => {
      const r = readTerm(text, true);
      if (!r.ok) return { ok: false, error: r.error };
      try { sp.sentence(r.it); } catch (e) { if (e instanceof Mistyped) return { ok: false, error: e.message }; throw e; }
      return { ok: true, formula: (read[line] = sp.marked(r.it)) };
    },
    loose: (f) => [...free(f)].filter(isVariable),
    names: (f, out) => { free(f, out); },
    equal, print: (f) => print(f, true), shapes: SHAPE, split,
    rule: (rule, f, L, S, openNames, extra) => {
      const [m, k] = L;
      if (rule === 'R') return sp.same(m, f) ? null : equal(m, f) ? 'R repeats a line exactly. To work a λ-term out, use β.' : `R repeats a line exactly, but this isn't the same as ${show(m)}.`;
      const done = connectiveRule(rule, f as unknown as Formula, L as unknown as Formula[], S as unknown as { a: Formula; z: Formula }[], equal as unknown as (a: Formula, b: Formula) => boolean, show as unknown as (f: Formula) => string);
      if (done !== undefined) {
        if (done === null) return null;
        // A line such as (λx. F(x) ∧ G(x))(a) has its connective inside: try the lines worked out.
        const n = (t: Term) => (normal(t, true) ?? t) as unknown as Formula;
        const again = connectiveRule(rule, n(f), L.map(n), S.map((s) => ({ a: n(s.a), z: n(s.z) })), equal as unknown as (a: Formula, b: Formula) => boolean, show as unknown as (f: Formula) => string);
        return again === null ? null : done;
      }
      switch (rule) {
        case 'β': return equal(m, f) ? null : `β only works λ-terms out: from ${show(m)} you get ${show(normal(m, true) ?? m)}.`;
        case '∀E': {
          if (m.k !== 'all') return `∀E needs a universal, but the cited line is ${show(m)}.`;
          const t = putIn(m, f, extra, '∀E');
          if (typeof t === 'string') return t;
          if (!t) return `∀E puts the same thing for every ${m.v} bound by the ∀; this line isn’t an instance of ${show(m)}.`;
          const loose = [...free(t)].filter((n) => isVariable(n) && n !== m.v);
          return loose.length ? `What you put in has the variable ${loose[0]} free in it; use names.` : null;
        }
        case '∃I': {
          if (f.k !== 'ex') return `∃I gives an existential, but this line is ${show(f)}.`;
          const t = putIn(f, m, extra, '∃I');
          if (typeof t === 'string') return t;
          return t ? null : `∃I replaces something with ${f.v}; the cited line should be ${show(f)} with a term in place of ${f.v}.`;
        }
        case '∀I': {
          if (f.k !== 'all') return `∀I gives a universal, but this line is ${show(f)}.`;
          if (!free(f.a).has(f.v)) return equal(f.a, m) ? null : `∀I generalizes on a name: the cited line should be ${show(f)} with a name in place of ${f.v}.`;
          const c = [...free(m)].find((n) => !isVariable(n) && !free(f).has(n) && equal(open(f, v(n)), m) && !fits(f, v(n)));
          if (!c) {
            const left = [...free(m)].find((n) => free(f).has(n) && equal(open(f, v(n)), m));
            return left ? `∀I must replace every ${left} with ${f.v}; ${left} still appears in ${show(f)}.` : `∀I generalizes on a name: the cited line should be ${show(f)} with a name in place of ${f.v}.`;
          }
          return openNames().has(c) ? `${c} appears in a premise or an assumption that is still open, so you can't generalize on it.` : null;
        }
        case '∃E': {
          if (m.k !== 'ex') return `∃E needs an existential, but the cited line is ${show(m)}.`;
          const [s] = S;
          if (!equal(s.z, f)) return `This line must repeat the subproof's last line, ${show(s.z)}.`;
          const names = [...free(s.a)].filter((n) => !isVariable(n) && equal(open(m, v(n)), s.a) && !fits(m, v(n)));
          if (!names.length && !(equal(m.a, s.a) && !free(m.a).has(m.v))) return `The subproof for ∃E must assume ${show(m)} with a new name in place of ${m.v}.`;
          if (!names.length) return null;
          const c = names.find((n) => !free(m).has(n)) ?? names[0];
          if (free(m).has(c)) return `The name ${c} must be new: it already appears in ${show(m)}.`;
          if (free(f).has(c)) return `The name ${c} must not appear in the conclusion ${show(f)}.`;
          return openNames().has(c) ? `The name ${c} must be new: it appears in a premise or an assumption that is still open.` : null;
        }
        case '=I': return f.k === 'eq' && equal(f.a, f.b) ? null : '=I gives a sentence like c = c, with the same thing on both sides (or two that work out to the same).';
        case '=E': {
          const way = (id: Term, src: Term) => id.k === 'eq' && (replacesSome(src, f, id.a, id.b, (x, y) => sp.same(x, y), equal) || replacesSome(src, f, id.b, id.a, (x, y) => sp.same(x, y), equal));
          if (m.k !== 'eq' && k.k !== 'eq') return '=E needs an identity, like a = b, among the cited lines.';
          return way(m, k) || way(k, m) ? null : '=E replaces one side of the identity with the other in some places.';
        }
        case 'Ext': {
          const why = 'Ext needs ∀x (F(x) ↔ G(x)), ∀x f(x) = g(x) or A ↔ B, and gives F = G, f = g or A = B.';
          if (f.k !== 'eq') return why;
          let body: Term = m;
          let [a, b] = [f.a, f.b];
          let ty = sp.type(f.a);
          while (body.k === 'all') {
            const out = sp.hole();
            if (!sp.agree(ty, { k: 'fn', a: body.tv!, b: out })) return why;
            ty = out;
            a = { k: 'app', f: a, x: v(body.v) }; b = { k: 'app', f: b, x: v(body.v) }; if (free(f).has(body.v)) return why; body = body.a; }
          if (body === m && body.k !== 'iff') return why;
          const pair = body.k === 'iff' || body.k === 'eq' ? body : null;
          return pair && ((equal(pair.a, a) && equal(pair.b, b)) || (equal(pair.a, b) && equal(pair.b, a))) ? null : why;
        }
      }
      return `“${rule}” isn't a rule of this proof system.`;
    },
  };
  // The learner's names get their types from the problem first, then from the lines in order.
  const typed = problem && { premises: problem.premises.map((p) => sp.marked(p)), conclusion: sp.marked(problem.conclusion) };
  const res = checkLines(input, speech, typed, allowed);
  return { ...res, types: sp.known(), read: read.map((t) => t && sp.settled(t)) };
}
