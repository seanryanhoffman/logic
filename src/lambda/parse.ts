import { ParseError } from '../logic/parse';
import { app, base, fn, type BinOp, type Term, type Type } from './terms';

// Reads terms, types and higher-order sentences. In `hol`, F(a, b) means F a b, as in Course 1; otherwise (a, b) is a pair.

type Tok = { t: string; s: string; at: number; tight: boolean };
const SIGNS: [RegExp, string][] = [
  [/^(λ|\\(?![\w/]))/, 'λ'], [/^\\(?=[a-zA-Z])/, 'λ'],
  [/^(↔|<->)/, '↔'], [/^(→|->)/, '→'], [/^(↦|\|->|=>)/, '↦'], [/^(∧|&|\/\\)/, '∧'], [/^(∨|\\\/)/, '∨'],
  [/^(¬|~|!(?!=))/, '¬'], [/^(≠|!=)/, '≠'], [/^=/, '='], [/^(∀|\\A)/, '∀'], [/^(∃|\\E)/, '∃'],
  [/^(⊥|_\|_)/, '⊥'], [/^×/, '×'], [/^⊎/, '⊎'], [/^[.](?=[01](?![0-9]))/, 'proj'], [/^[.]/, '.'], [/^[,:()[\]|]/, ''],
];
// A name: letters, digits and primes. Numerals are names too, for the definitions of Unit 1.
const NAME = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_]|['’′])*/u;

function lex(text: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let gap = true;
  while (i < text.length) {
    const rest = text.slice(i);
    const space = /^\s+/.exec(rest);
    if (space) { i += space[0].length; gap = true; continue; }
    let hit: [string, string] | null = null;
    for (const [re, t] of SIGNS) { const m = re.exec(rest); if (m) { hit = [m[0], t || m[0]]; break; } }
    if (hit && hit[1] === 'proj') { out.push({ t: 'proj', s: rest[1], at: i, tight: !gap }); i += 2; gap = false; continue; }
    if (!hit) {
      const m = NAME.exec(rest);
      if (!m) throw new ParseError(`I can’t read “${[...rest][0]}”.`, i);
      hit = [m[0], 'name'];
    }
    out.push({ t: hit[1], s: hit[1] === 'name' ? hit[0].replace(/['’]/g, '′') : hit[0], at: i, tight: !gap });
    i += hit[0].length;
    gap = false;
  }
  out.push({ t: 'end', s: '', at: text.length, tight: false });
  return out;
}

const OPS: Record<string, BinOp> = { '∧': 'and', '∨': 'or', '→': 'imp', '↔': 'iff' };
const said = (t: Tok) => (t.t === 'end' ? 'the end' : `“${t.s}”`);

class Parser {
  i = 0;
  constructor(readonly toks: Tok[], readonly hol: boolean) {}
  peek(k = 0) { return this.toks[Math.min(this.i + k, this.toks.length - 1)]; }
  next() { return this.toks[this.i < this.toks.length - 1 ? this.i++ : this.i]; }
  want(t: string, why: string): Tok {
    const tok = this.next();
    if (tok.t !== t) throw new ParseError(`${why}, but here’s ${said(tok)}.`, tok.at);
    return tok;
  }

  // ----- types -----
  type(): Type {
    const a = this.sum();
    if (this.peek().t !== '→') return a;
    this.next();
    return { k: 'fn', a, b: this.type() };
  }
  sum(): Type {
    let a = this.prod();
    while (this.peek().t === '⊎' || this.peek().t === '∨') { this.next(); a = { k: 'sum', a, b: this.prod() }; }
    return a;
  }
  prod(): Type {
    let a = this.one();
    while (this.peek().t === '×' || this.peek().t === '∧') { this.next(); a = { k: 'prod', a, b: this.one() }; }
    return a;
  }
  one(): Type {
    const tok = this.next();
    if (tok.t === '¬') return fn(this.one(), base('⊥'));
    if (tok.t === '⊥') return base('⊥');
    if (tok.t === 'name') return base(tok.s);
    if (tok.t === '(') { const t = this.type(); this.want(')', 'A bracket opened in this type has to close'); return t; }
    throw new ParseError(`A type can’t begin with ${said(tok)}.`, tok.at);
  }

  // ----- terms -----
  /** Names before a dot: x y, x : A, (x : A) y. Null (and nothing read) if no dot follows them. */
  binders(must: boolean): { v: string; ty?: Type }[] | null {
    const from = this.i;
    const out: { v: string; ty?: Type }[] = [];
    try {
      for (;;) {
        const tok = this.peek();
        if (tok.t === 'name') {
          this.next();
          if (this.peek().t === ':') { this.next(); const ty = this.type(); out.push({ v: tok.s, ty }); break; }
          out.push({ v: tok.s });
        } else if (tok.t === '(' && this.peek(1).t === 'name' && (this.peek(2).t === ':' || this.peek(2).t === 'name')) {
          this.next();
          const names: string[] = [];
          while (this.peek().t === 'name') names.push(this.next().s);
          this.want(':', 'After the names comes a colon and a type');
          const ty = this.type();
          this.want(')', 'A bracket opened here has to close');
          names.forEach((v) => out.push({ v, ty }));
        } else break;
      }
      if (out.length && this.peek().t === '.') { this.next(); return out; }
    } catch (e) {
      if (must || !(e instanceof ParseError)) throw e;
    }
    if (must) {
      const tok = this.peek();
      throw new ParseError(out.length ? `After λ and its names comes a dot, but here’s ${said(tok)}.` : `After λ comes a name, as in λx. x, but here’s ${said(tok)}.`, tok.at);
    }
    this.i = from;
    return null;
  }

  term(): Term {
    let left = this.unary();
    const first = this.peek();
    const op = OPS[first.t];
    if (!op) return left;
    if (op === 'imp') { this.next(); return { k: op, a: left, b: this.term() }; }
    while (OPS[this.peek().t]) {
      const tok = this.peek();
      if (OPS[tok.t] !== op || op === 'iff' && left.k === 'iff' && tok !== first) throw new ParseError(`Add brackets: “${first.s}” and “${tok.s}” can’t be mixed without them.`, tok.at);
      this.next();
      left = { k: op, a: left, b: this.unary() };
    }
    return left;
  }

  unary(): Term {
    const tok = this.peek();
    if (tok.t === '¬') { this.next(); return { k: 'not', a: this.unary() }; }
    if (tok.t === '∀' || tok.t === '∃') {
      this.next();
      const k = tok.t === '∀' ? 'all' : 'ex';
      const names = this.binders(false);
      if (names) { const body = this.term(); return names.reduceRight<Term>((a, n) => ({ k, v: n.v, ...(n.ty ? { ty: n.ty } : {}), a }), body); }
      const v = this.want('name', `After ${tok.t} comes a variable`);
      if (this.peek().t === ':') throw new ParseError('After the type comes a dot, as in ∀P : e → t. …', this.peek().at);
      return { k, v: v.s, a: this.unary() };
    }
    const a = this.chain();
    const eq = this.peek();
    if (eq.t !== '=' && eq.t !== '≠') return a;
    this.next();
    const b = this.chain();
    if (this.peek().t === '=' || this.peek().t === '≠') throw new ParseError('Two equations in a row need an ∧ between them.', this.peek().at);
    const f: Term = { k: 'eq', a, b };
    return eq.t === '=' ? f : { k: 'not', a: f };
  }

  /** An application: f x y. A λ may stand last without brackets. */
  chain(): Term {
    let f = this.lambda() ?? this.elim() ?? this.atom();
    for (;;) {
      const tok = this.peek();
      if (tok.t === 'λ') return app(f, this.lambda()!);
      if (tok.t === 'name' && tok.s === 'elim') return app(f, this.elim()!);
      if (tok.t === '(' && this.hol) { f = app(f, ...this.group()); continue; }
      if (tok.t !== 'name' && tok.t !== '(' && tok.t !== '⊥') return f;
      f = app(f, this.atom());
    }
  }
  lambda(): Term | null {
    if (this.peek().t !== 'λ') return null;
    this.next();
    const names = this.binders(true)!;
    const body = this.term();
    return names.reduceRight<Term>((a, n) => ({ k: 'lam', v: n.v, ...(n.ty ? { ty: n.ty } : {}), a }), body);
  }
  elim(): Term | null {
    if (this.peek().t !== 'name' || this.peek().s !== 'elim') return null;
    this.next();
    const s = this.atom();
    this.want('[', 'After what is taken apart comes [');
    const way = (which: string) => {
      const tok = this.next();
      if (tok.s !== which) throw new ParseError(`The cases are inl first and then inr: “${which}” should stand here, not ${said(tok)}.`, tok.at);
      const name = this.want('name', `After ${which} comes a name`).s;
      this.want('↦', 'After the pattern comes ↦');
      return [name, this.term()] as const;
    };
    const [v, a] = way('inl');
    this.want('|', 'Between the two cases stands |');
    const [w, b] = way('inr');
    this.want(']', 'After the last case comes ]');
    return { k: 'elim', s, v, a, w, b };
  }
  /** What stands in brackets, by its commas. */
  group(): Term[] {
    this.next();
    const out = [this.term()];
    while (this.peek().t === ',') { this.next(); out.push(this.term()); }
    const close = this.next();
    if (close.t !== ')') throw new ParseError(`A bracket is still open here, where ${said(close)} stands.`, close.at);
    return out;
  }
  atom(): Term {
    const tok = this.peek();
    let a: Term;
    if (tok.t === 'name') {
      if (tok.s === 'elim') throw new ParseError('Put brackets around “elim … [ … ]” here.', tok.at);
      this.next();
      a = { k: 'var', s: tok.s };
    } else if (tok.t === '⊥') { this.next(); a = { k: 'bot' }; } else if (tok.t === '(') {
      const parts = this.group();
      if (this.hol && parts.length > 1) throw new ParseError('A comma can only stand between the arguments of something, as in R(a, b).', tok.at);
      a = parts.reduceRight((b, x) => ({ k: 'pair', a: x, b }));
    } else if (tok.t === 'end') throw new ParseError('Something is missing at the end.', tok.at);
    else throw new ParseError(`Something is missing before ${said(tok)}.`, tok.at);
    while (this.peek().t === 'proj' && this.peek().tight) a = { k: 'proj', i: Number(this.next().s) as 0 | 1, a };
    return a;
  }
  done<X>(x: X): X {
    const tok = this.peek();
    if (tok.t !== 'end') throw new ParseError(tok.t === ')' ? 'This bracket closes nothing.' : `I didn’t expect ${said(tok)} here.`, tok.at);
    return x;
  }
}

export const parseTerm = (text: string, hol = false): Term => { const p = new Parser(lex(text), hol); return p.done(p.term()); };
export const parseType = (text: string): Type => { const p = new Parser(lex(text), false); return p.done(p.type()); };

export type Read<X> = { ok: true; it: X } | { ok: false; error: string; at: number };
const reading = <X>(f: () => X): Read<X> => {
  try { return { ok: true, it: f() }; } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message, at: e.at };
    throw e;
  }
};
export const readTerm = (text: string, hol = false): Read<Term> => reading(() => parseTerm(text, hol));
export const readType = (text: string): Read<Type> => reading(() => parseType(text));
