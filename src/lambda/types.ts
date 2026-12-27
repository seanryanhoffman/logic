import { base, fn, isBin, printType, rebuild, kids, type Term, type Type, print, UNIT, EMPTY, T } from './terms';

// Which type a term has: the simply typed lambda calculus with products, sums, Unit and the empty type, and Church's
// type t for sentences. Types left open are holes (α, β, …), filled in by what the term does with them.

export class Mistyped extends Error {
  constructor(message: string, readonly term: Term) { super(message); }
}
export type Env = Record<string, Type>;

export class Infer {
  private fills: (Type | null)[] = [];
  constructor(readonly hol = false) {}
  hole(): Type { this.fills.push(null); return { k: 'hole', n: this.fills.length - 1 }; }
  /** A type with everything known about its holes filled in. */
  full(t: Type): Type {
    if (t.k === 'base') return t;
    if (t.k === 'hole') { const f = this.fills[t.n]; return f ? this.full(f) : t; }
    return { k: t.k, a: this.full(t.a), b: this.full(t.b) };
  }
  private near(t: Type): Type { while (t.k === 'hole' && this.fills[t.n]) t = this.fills[t.n]!; return t; }
  private inside(n: number, t: Type): boolean { t = this.near(t); return t.k === 'hole' ? t.n === n : t.k !== 'base' && (this.inside(n, t.a) || this.inside(n, t.b)); }
  /** Makes two types one: null, or 'loop' when a type would have to be a part of itself, or 'clash'. */
  unify(a: Type, b: Type): null | 'loop' | 'clash' {
    a = this.near(a); b = this.near(b);
    if (a.k === 'hole' && b.k === 'hole' && a.n === b.n) return null;
    if (a.k === 'hole') { if (this.inside(a.n, b)) return 'loop'; this.fills[a.n] = b; return null; }
    if (b.k === 'hole') return this.unify(b, a);
    if (a.k === 'base' || b.k === 'base') return a.k === 'base' && b.k === 'base' && a.s === b.s ? null : 'clash';
    return a.k !== b.k ? 'clash' : this.unify(a.a, b.a) ?? this.unify(a.b, b.b);
  }
  /** Every hole that's left, filled with `by`. */
  settle(t: Type, by: Type): Type { t = this.full(t); return t.k === 'hole' ? by : t.k === 'base' ? t : { k: t.k, a: this.settle(t.a, by), b: this.settle(t.b, by) }; }

  private say(t: Type) { return printType(tidy(this.full(t))); }
  private want(t: Term, got: Type, wanted: Type, why: string) {
    const [g, w] = [this.say(got), this.say(wanted)];
    const no = this.unify(got, wanted);
    if (no === 'loop') throw new Mistyped(`${this.show(t)} would need a type that contains itself, and there is none.`, t);
    if (no) throw new Mistyped(`${this.show(t)} is of type ${g}, but ${why} ${w}.`, t);
  }
  private show(t: Term) { return `“${print(t, this.hol)}”`; }

  /** The type of `t`, given the types of the names around it. Binders without a type get one, kept in `binders`. */
  binders = new Map<Term, Type>();
  private seen = new Map<Term, Type>();
  /** The type that `type` gave this part. */
  typeAt(t: Term): Type { return this.seen.get(t)!; }
  type(t: Term, env: Env): Type { const ty = this.work(t, env); this.seen.set(t, ty); return ty; }
  private work(t: Term, env: Env): Type {
    switch (t.k) {
      case 'var': {
        if (Object.hasOwn(env, t.s)) return env[t.s];
        if (t.s === 'tt') return UNIT;
        const [a, b] = [this.hole(), this.hole()];
        if (t.s === 'inl') return fn(a, { k: 'sum', a, b });
        if (t.s === 'inr') return fn(b, { k: 'sum', a, b });
        if (t.s === 'absurd') return fn(EMPTY, a);
        throw new Mistyped(`Nothing says what “${t.s}” is.`, t);
      }
      case 'lam': { const a = t.ty ?? t.tv ?? this.hole(); this.binders.set(t, a); return fn(a, this.type(t.a, { ...env, [t.v]: a })); }
      case 'app': {
        const f = this.near(this.type(t.f, env));
        const x = this.type(t.x, env);
        if (f.k === 'fn') { this.want(t.x, x, f.a, `${this.show(t.f)} takes something of type`); return f.b; }
        const out = this.hole();
        if (f.k !== 'hole') throw new Mistyped(`${this.show(t.f)} is of type ${this.say(f)}, which isn’t a function, so it can’t be applied to ${this.show(t.x)}.`, t);
        this.want(t.f, f, fn(x, out), 'here it is used as a function:');
        return out;
      }
      case 'pair': return { k: 'prod', a: this.type(t.a, env), b: this.type(t.b, env) };
      case 'proj': {
        const p = this.near(this.type(t.a, env));
        const [a, b] = [this.hole(), this.hole()];
        if (p.k !== 'prod' && p.k !== 'hole') throw new Mistyped(`${this.show(t.a)} is of type ${this.say(p)}, not a pair, so it has no .${t.i}.`, t);
        this.unify(p, { k: 'prod', a, b });
        return t.i === 0 ? a : b;
      }
      case 'elim': {
        const s = this.near(this.type(t.s, env));
        const [a, b] = [this.hole(), this.hole()];
        if (s.k !== 'sum' && s.k !== 'hole') throw new Mistyped(`${this.show(t.s)} is of type ${this.say(s)}, not a choice of two, so it has no cases inl and inr.`, t);
        this.unify(s, { k: 'sum', a, b });
        const x = this.type(t.a, { ...env, [t.v]: a });
        this.want(t.b, this.type(t.b, { ...env, [t.w]: b }), x, 'the first case gives');
        return x;
      }
      case 'bot': return T;
      case 'not': this.want(t.a, this.type(t.a, env), T, '¬ needs a sentence, of type'); return T;
      case 'eq': { const a = this.type(t.a, env); this.want(t.b, this.type(t.b, env), a, `it’s set equal to ${this.show(t.a)}, of type`); return T; }
      case 'all': case 'ex': {
        const a = t.ty ?? t.tv ?? this.hole();
        this.binders.set(t, a);
        this.want(t.a, this.type(t.a, { ...env, [t.v]: a }), T, `after ${t.k === 'all' ? '∀' : '∃'}${t.v} comes a sentence, of type`);
        return T;
      }
      default:
        if (isBin(t)) for (const x of [t.a, t.b]) this.want(x, this.type(x, env), T, 'a connective joins sentences, of type');
        return T;
    }
  }
  /** `t` with the type of each binder kept beside it, holes and all. */
  marked(t: Term): Term {
    const me = rebuild(t, kids(t).map(([s]) => this.marked(s)));
    return me.k === 'lam' || me.k === 'all' || me.k === 'ex' ? { ...me, tv: this.binders.get(t) } : me;
  }
  /** Runs `f`; if it says false, forgets what it found out about the holes. */
  attempt(f: () => boolean): boolean {
    const was = [...this.fills];
    const ok = f();
    if (!ok) this.fills = [...was, ...Array<null>(this.fills.length - was.length).fill(null)];
    return ok;
  }
  /** `t` with a type on every binder; what is left open becomes `by`. */
  annotate(t: Term, by: Type = base('e')): Term {
    const me = rebuild(t, kids(t).map(([s]) => this.annotate(s, by)));
    const ty = this.binders.get(t);
    return ty && (me.k === 'lam' || me.k === 'all' || me.k === 'ex') ? { ...me, ty: this.settle(ty, by) } : me;
  }
}

/** The same type with its holes called α, β, … in the order they come. */
export function tidy(t: Type, seen = new Map<number, number>()): Type {
  if (t.k === 'base') return t;
  if (t.k === 'hole') { if (!seen.has(t.n)) seen.set(t.n, seen.size); return { k: 'hole', n: seen.get(t.n)! }; }
  return { k: t.k, a: tidy(t.a, seen), b: tidy(t.b, seen) };
}

export type Typed = { ok: true; type: Type } | { ok: false; error: string; term: Term | null };
/** The most general type of a term. Greek letters stand for types that can be anything. */
export function typeOf(t: Term, env: Env = {}): Typed {
  const inf = new Infer();
  try { return { ok: true, type: tidy(inf.full(inf.type(t, env))) }; } catch (e) {
    if (e instanceof Mistyped) return { ok: false, error: e.message, term: e.term };
    throw e;
  }
}
/** Null if `t` has the type `want`, or what's wrong. */
export function hasType(t: Term, want: Type, env: Env = {}): string | null {
  const inf = new Infer();
  try {
    const got = inf.type(t, env);
    const said = printType(tidy(inf.full(got)));
    return inf.unify(got, want) ? `This term is of type ${said}, not ${printType(want)}.` : null;
  } catch (e) {
    if (e instanceof Mistyped) return e.message;
    throw e;
  }
}
