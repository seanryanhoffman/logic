import { isNameSymbol, isVariableSymbol, type BinaryKind, type FnSymbol, type Formula, type Term } from './syntax';

// Parser for forall x: Calgary notation, with its relaxed bracketing conventions: outermost
// brackets may be dropped, square brackets work like round ones, and a chain of only ∧ or only ∨
// may drop inner brackets (read left to right). ASCII shortcuts are accepted for typing.

/**
 * Which signs and operators may be used besides those of first-order logic. `true` is the language of
 * arithmetic (0, ′, +, ×, <). `modal` has □, ◇ and the "if it were so" arrows □→ and ◇→. `time` has the
 * tenses F G P H, U (until) and S (since), X (next), and for branching AG AF AX EG EF EX, A(B U C) and E(B U C);
 * those letters can't be sentence letters then. `agents` has Ka (a knows), Ba (a believes), E (everybody knows),
 * C (it's common knowledge) and [A]B (once A has been announced, B).
 */
export type Tongue = boolean | 'modal' | 'time' | 'agents';

export class ParseError extends Error {
  constructor(message: string, readonly at: number) {
    super(message);
  }
}

type Tok =
  | { t: 'not' | 'bot' | 'all' | 'ex' | 'eq' | 'lp' | 'rp' | 'comma'; at: number; text: string }
  | { t: 'bin'; op: BinaryKind; at: number; text: string }
  | { t: 'mod' | 'two'; s: string; at: number; text: string }
  | { t: 'pred'; s: string; at: number; text: string }
  | { t: 'term'; s: string; at: number; text: string }
  | { t: 'num'; s: string; at: number; text: string }
  | { t: 'next' | 'plus' | 'times' | 'less'; at: number; text: string }
  | { t: 'end'; at: number; text: string };

// Longest first, so "<->" wins over "->".
const SYMBOLS: [string, { t: Tok['t']; op?: BinaryKind }][] = [
  ['<->', { t: 'bin', op: 'iff' }],
  ['\\all', { t: 'all' }],
  ['\\ex', { t: 'ex' }],
  ['->', { t: 'bin', op: 'imp' }],
  ['<>', { t: 'bin', op: 'iff' }],
  ['\\A', { t: 'all' }],
  ['\\E', { t: 'ex' }],
  ['_|_', { t: 'bot' }],
  ['¬', { t: 'not' }], ['~', { t: 'not' }], ['!', { t: 'not' }],
  ['∧', { t: 'bin', op: 'and' }], ['&', { t: 'bin', op: 'and' }], ['^', { t: 'bin', op: 'and' }],
  ['∨', { t: 'bin', op: 'or' }], ['|', { t: 'bin', op: 'or' }],
  ['→', { t: 'bin', op: 'imp' }], ['⊃', { t: 'bin', op: 'imp' }], ['>', { t: 'bin', op: 'imp' }],
  ['↔', { t: 'bin', op: 'iff' }], ['≡', { t: 'bin', op: 'iff' }],
  ['⊥', { t: 'bot' }], ['#', { t: 'bot' }],
  ['∀', { t: 'all' }], ['∃', { t: 'ex' }],
  ['=', { t: 'eq' }],
  ['(', { t: 'lp' }], ['[', { t: 'lp' }],
  [')', { t: 'rp' }], [']', { t: 'rp' }],
  [',', { t: 'comma' }],
];

// The language of arithmetic, read only when it's asked for.
const NUMBER_SYMBOLS: [string, { t: Tok['t'] }][] = [
  ['′', { t: 'next' }], ["'", { t: 'next' }], ['’', { t: 'next' }],
  ['+', { t: 'plus' }], ['×', { t: 'times' }], ['*', { t: 'times' }], ['·', { t: 'times' }], ['<', { t: 'less' }],
];
const MODAL_SYMBOLS: [string, { t: Tok['t']; s: string }][] = [
  ['□→', { t: 'two', s: '□→' }], ['◇→', { t: 'two', s: '◇→' }], ['□', { t: 'mod', s: '□' }], ['◇', { t: 'mod', s: '◇' }],
];
/** The biggest numeral that may be typed as digits: 12 is short for 0 with twelve strokes. */
const MAX_NUMERAL = 200;

const CLOSE_FOR: Record<string, string> = { '(': ')', '[': ']' };

function tokenize(src: string, tongue: Tongue): Tok[] {
  const numbers = tongue === true;
  const symbols: [string, { t: Tok['t'] }][] = numbers ? [...SYMBOLS, ...NUMBER_SYMBOLS] : tongue === 'modal' ? [...MODAL_SYMBOLS, ...SYMBOLS] : SYMBOLS;
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const sym = symbols.find(([s]) => src.startsWith(s, i));
    if (sym) {
      out.push({ ...sym[1], at: i, text: sym[0] } as Tok);
      i += sym[0].length;
      continue;
    }
    const m = /^([A-Za-z])([0-9₀-₉]*)/.exec(src.slice(i));
    if (m) {
      const sub = m[2].replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080));
      const s = m[1] + sub;
      out.push(/[A-Z]/.test(m[1]) ? { t: 'pred', s, at: i, text: m[0] } : { t: 'term', s, at: i, text: m[0] });
      i += m[0].length;
      continue;
    }
    const digits = numbers && /^[0-9]+/.exec(src.slice(i));
    if (digits) {
      if (Number(digits[0]) > MAX_NUMERAL) throw new ParseError(`${digits[0]} is too long to write out as strokes; use a number up to ${MAX_NUMERAL}.`, i);
      out.push({ t: 'num', s: digits[0], at: i, text: digits[0] });
      i += digits[0].length;
      continue;
    }
    throw new ParseError(`"${c}" isn't a symbol of the language.`, i);
  }
  out.push({ t: 'end', at: src.length, text: '' });
  return out;
}

const OP_NAME: Record<BinaryKind, string> = { and: '∧', or: '∨', imp: '→', iff: '↔' };

class Parser {
  i = 0;
  arity = new Map<string, number>();
  readonly numbers: boolean;
  constructor(readonly toks: Tok[], readonly tongue: Tongue = false) { this.numbers = tongue === true; }

  peek(): Tok { return this.toks[this.i]; }
  next(): Tok { return this.toks[this.i++]; }

  formula(): Formula {
    const first = this.unary();
    const ops: BinaryKind[] = [];
    const parts = [first];
    const two = this.between();
    if (two) {
      this.next();
      const f: Formula = { k: 'two', op: two, a: first, b: this.unary() };
      const after = this.peek();
      if (after.t === 'bin' || this.between()) throw new ParseError(`Add brackets: "${two}" and "${after.text}" can't be mixed without them.`, after.at);
      return f;
    }
    while (this.peek().t === 'bin') {
      const tok = this.next() as Extract<Tok, { t: 'bin' }>;
      if (ops.length > 0 && tok.op !== ops[0]) {
        throw new ParseError(`Add brackets: "${OP_NAME[ops[0]]}" and "${OP_NAME[tok.op]}" can't be mixed without them.`, tok.at);
      }
      if (ops.length > 0 && tok.op !== 'and' && tok.op !== 'or') {
        throw new ParseError(`Add brackets: only chains of ∧ or of ∨ may leave them out, not chains of "${OP_NAME[tok.op]}".`, tok.at);
      }
      ops.push(tok.op);
      parts.push(this.unary());
      if (this.between()) throw new ParseError(`Add brackets: "${OP_NAME[tok.op]}" and "${this.peek().text}" can't be mixed without them.`, this.peek().at);
    }
    let f = parts[0];
    for (let k = 1; k < parts.length; k++) f = { k: ops[0], a: f, b: parts[k] };
    return f;
  }

  /** An operator of Course 12 that stands between two sentences, if one comes next. */
  between(): string | null {
    const tok = this.peek();
    if (tok.t === 'two') return tok.s;
    return this.tongue === 'time' && tok.t === 'pred' && /^[US]$/.test(tok.s) ? tok.s : null;
  }

  /** An operator of Course 12 in front of a sentence, if one comes next. */
  operator(): Formula | null {
    const tok = this.peek();
    if (tok.t === 'mod') { this.next(); return { k: 'mod', op: tok.s, a: this.unary() }; }
    if (this.tongue === 'agents') {
      if (tok.t === 'lp' && tok.text === '[') {
        this.next();
        const a = this.formula();
        const close = this.next();
        if (close.t !== 'rp' || close.text !== ']') throw new ParseError('Expected "]" after what is announced.', close.at);
        return { k: 'two', op: '[]', a, b: this.unary() };
      }
      if (tok.t !== 'pred' || !/^[KBEC]$/.test(tok.s)) return null;
      // Ba is what a believes; B without a name after it is a letter like any other.
      if (tok.s === 'B' && this.toks[this.i + 1]?.t !== 'term') return null;
      this.next();
      if (tok.s === 'E' || tok.s === 'C') return { k: 'mod', op: tok.s, a: this.unary() };
      const who = this.next();
      if (who.t !== 'term' || !isNameSymbol(who.s)) throw new ParseError(`After "${tok.s}" comes who knows it: a name, as in Ka.`, who.at);
      return { k: 'mod', op: tok.s + who.s, a: this.unary() };
    }
    if (this.tongue !== 'time' || tok.t !== 'pred') return null;
    if (/^[FGPHX]$/.test(tok.s)) { this.next(); return { k: 'mod', op: tok.s, a: this.unary() }; }
    if (/^[US]$/.test(tok.s)) throw new ParseError(`"${tok.s}" stands between two sentences.`, tok.at);
    if (!/^[AE]$/.test(tok.s)) return null;
    // On its own, or with a connective after it, A or E is a letter like any other.
    const after = this.toks[this.i + 1]!;
    if (after.t === 'end' || after.t === 'rp' || after.t === 'bin' || (after.t === 'pred' && /^[US]$/.test(after.s))) return null;
    this.next();
    const then = this.peek();
    if (then.t === 'pred' && /^[FGX]$/.test(then.s)) { this.next(); return { k: 'mod', op: tok.s + then.s, a: this.unary() }; }
    if (then.t === 'lp') {
      const f = this.unary();
      if (f.k === 'two' && f.op === 'U') return { ...f, op: `${tok.s}U` };
    }
    throw new ParseError(`After "${tok.s}" (on ${tok.s === 'A' ? 'every' : 'some'} path) comes G, F, X, or something like (B U C).`, then.at);
  }

  unary(): Formula {
    const op = this.operator();
    if (op) return op;
    const tok = this.peek();
    switch (tok.t) {
      case 'not':
        this.next();
        return { k: 'not', a: this.unary() };
      case 'all':
      case 'ex': {
        this.next();
        const v = this.next();
        if (v.t !== 'term' || !isVariableSymbol(v.s)) {
          throw new ParseError(`"${tok.text}" must be followed by a variable (s to z), like ${tok.t === 'all' ? '∀x' : '∃x'}.`, v.at);
        }
        return { k: tok.t, v: v.s, a: this.unary() };
      }
      case 'bot':
        this.next();
        return { k: 'bot' };
      case 'lp': {
        // (x + y) = z begins with a bracket that belongs to a term.
        if (this.numbers) {
          const back = this.i;
          try {
            const l = this.term();
            if (this.peek().t === 'eq' || this.peek().t === 'less') return this.compared(l);
          } catch (e) {
            if (!(e instanceof ParseError)) throw e;
          }
          this.i = back;
        }
        this.next();
        const inner = this.formula();
        const close = this.next();
        if (close.t !== 'rp') throw new ParseError(`Expected "${CLOSE_FOR[tok.text]}" to close the bracket opened here.`, close.at);
        if (close.text !== CLOSE_FOR[tok.text]) throw new ParseError(`"${tok.text}" is closed by "${close.text}"; use "${CLOSE_FOR[tok.text]}".`, close.at);
        return inner;
      }
      case 'pred':
        return this.atom();
      case 'num':
        return this.compared(this.term());
      case 'term': {
        const l = this.term();
        if (this.numbers) return this.compared(l);
        const eq = this.next();
        if (eq.t !== 'eq') throw new ParseError(`A term like "${tok.text}" can only start an identity, like ${tok.text} = b.`, eq.at);
        return { k: 'eq', l, r: this.term() };
      }
      case 'end':
        throw new ParseError('The formula ends too early.', tok.at);
      default:
        throw new ParseError(`Didn't expect "${tok.text}" here.`, tok.at);
    }
  }

  /** The rest of an identity, or of a < b, once its left side has been read. */
  compared(l: Term): Formula {
    const sign = this.next();
    if (sign.t === 'less') return { k: 'pred', p: '<', args: [l, this.term()] };
    if (sign.t !== 'eq') throw new ParseError(sign.t === 'end' ? 'A term says nothing on its own: go on with = or <.' : `After a term comes = or <, not "${sign.text}".`, sign.at);
    return { k: 'eq', l, r: this.term() };
  }

  term(): Term {
    return this.numbers ? this.sum() : this.simple();
  }

  sum(): Term {
    let t = this.product();
    while (this.peek().t === 'plus') { this.next(); t = { k: 'fn', s: '+', args: [t, this.product()] }; }
    return t;
  }

  product(): Term {
    let t = this.stroked();
    while (this.peek().t === 'times') { this.next(); t = { k: 'fn', s: '×', args: [t, this.stroked()] }; }
    return t;
  }

  stroked(): Term {
    const tok = this.peek();
    let t: Term;
    if (tok.t === 'num') {
      this.next();
      t = numeral(Number(tok.s));
    } else if (tok.t === 'lp') {
      this.next();
      t = this.sum();
      const close = this.next();
      if (close.t !== 'rp' || close.text !== CLOSE_FOR[tok.text]) throw new ParseError(`Expected "${CLOSE_FOR[tok.text]}" to close the bracket opened here.`, close.at);
    } else if (tok.t === 'term') t = this.simple();
    else throw new ParseError(tok.t === 'end' ? 'The formula ends too early.' : `Expected a number, a variable or a name, not "${tok.text}".`, tok.at);
    while (this.peek().t === 'next') { this.next(); t = { k: 'fn', s: '′', args: [t] }; }
    return t;
  }

  simple(): Term {
    const tok = this.next();
    if (tok.t !== 'term') throw new ParseError('Expected a name (a to r) or a variable (s to z).', tok.at);
    return isNameSymbol(tok.s) ? { k: 'name', s: tok.s } : { k: 'var', s: tok.s };
  }

  atom(): Formula {
    const tok = this.next() as Extract<Tok, { t: 'pred' }>;
    const args: Term[] = [];
    if (this.peek().t === 'lp' && (this.numbers || (this.toks[this.i + 1]?.t === 'term' && ['comma', 'rp'].includes(this.toks[this.i + 2]?.t)))) {
      // F(a, b)
      const open = this.next();
      for (;;) {
        args.push(this.term());
        const sep = this.next();
        if (sep.t === 'rp') {
          if (sep.text !== CLOSE_FOR[open.text]) throw new ParseError(`"${open.text}" is closed by "${sep.text}".`, sep.at);
          break;
        }
        if (sep.t !== 'comma') throw new ParseError('Separate the terms with commas and close with ")".', sep.at);
      }
    } else {
      // Fab, the older style without brackets.
      while (this.peek().t === 'term' && this.toks[this.i + 1]?.t !== 'eq') args.push(this.simple());
    }
    const known = this.arity.get(tok.s);
    if (known !== undefined && known !== args.length) {
      throw new ParseError(
        `"${tok.s}" is used with ${known} ${known === 1 ? 'place' : 'places'} elsewhere but ${args.length} here.`,
        tok.at,
      );
    }
    this.arity.set(tok.s, args.length);
    return { k: 'pred', p: tok.s, args };
  }
}

const fn = (s: FnSymbol, ...args: Term[]): Term => ({ k: 'fn', s, args });

/** 0 with n strokes. */
export function numeral(n: number): Term {
  let t = fn('0');
  for (let i = 0; i < n; i++) t = fn('′', t);
  return t;
}

/** Parses one formula. Throws ParseError with a plain-language message and the position. `tongue` says which
 *  signs it may use besides those of first-order logic; in arithmetic, digits are short for strokes. */
export function parse(src: string, tongue: Tongue = false): Formula {
  const p = new Parser(tokenize(src, tongue), tongue);
  const f = p.formula();
  const rest = p.peek();
  if (rest.t !== 'end') {
    throw new ParseError(rest.t === 'rp' ? `There's an extra "${rest.text}".` : `Didn't expect "${rest.text}" here.`, rest.at);
  }
  return f;
}

export type ParseResult = { ok: true; formula: Formula } | { ok: false; error: string; at: number };

export function tryParse(src: string, tongue: Tongue = false): ParseResult {
  try {
    return { ok: true, formula: parse(src, tongue) };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message, at: e.at };
    throw e;
  }
}

/** Replaces ASCII shortcuts with logic symbols while typing; anything else is left alone. */
export function prettifyInput(src: string, tongue: Tongue = false): string {
  if (tongue === true) src = src.replace(/['’]/g, '′').replace(/[*·]/g, '×');
  if (tongue === 'modal') src = src.replace(/\[\]/g, '□').replace(/<>/g, '◇');
  return src
    .replace(/<->|<>/g, '↔')
    .replace(/->/g, '→')
    .replace(/~/g, '¬')
    .replace(/&/g, '∧')
    .replace(/\|/g, '∨')
    .replace(/\\all|\\A/g, '∀')
    .replace(/\\ex|\\E/g, '∃')
    .replace(/#/g, '⊥');
}
