import { isNameSymbol, isVariableSymbol, type BinaryKind, type Formula, type Term } from './syntax';

// Parser for forall x: Calgary notation, with its relaxed bracketing conventions: outermost
// brackets may be dropped, square brackets work like round ones, and a chain of only ∧ or only ∨
// may drop inner brackets (read left to right). ASCII shortcuts are accepted for typing.

export class ParseError extends Error {
  constructor(message: string, readonly at: number) {
    super(message);
  }
}

type Tok =
  | { t: 'not' | 'bot' | 'all' | 'ex' | 'eq' | 'lp' | 'rp' | 'comma'; at: number; text: string }
  | { t: 'bin'; op: BinaryKind; at: number; text: string }
  | { t: 'pred'; s: string; at: number; text: string }
  | { t: 'term'; s: string; at: number; text: string }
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

const CLOSE_FOR: Record<string, string> = { '(': ')', '[': ']' };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const sym = SYMBOLS.find(([s]) => src.startsWith(s, i));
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
    throw new ParseError(`"${c}" isn't a symbol of the language.`, i);
  }
  out.push({ t: 'end', at: src.length, text: '' });
  return out;
}

const OP_NAME: Record<BinaryKind, string> = { and: '∧', or: '∨', imp: '→', iff: '↔' };

class Parser {
  i = 0;
  arity = new Map<string, number>();
  constructor(readonly toks: Tok[]) {}

  peek(): Tok { return this.toks[this.i]; }
  next(): Tok { return this.toks[this.i++]; }

  formula(): Formula {
    const first = this.unary();
    const ops: BinaryKind[] = [];
    const parts = [first];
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
    }
    let f = parts[0];
    for (let k = 1; k < parts.length; k++) f = { k: ops[0], a: f, b: parts[k] };
    return f;
  }

  unary(): Formula {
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
        this.next();
        const inner = this.formula();
        const close = this.next();
        if (close.t !== 'rp') throw new ParseError(`Expected "${CLOSE_FOR[tok.text]}" to close the bracket opened here.`, close.at);
        if (close.text !== CLOSE_FOR[tok.text]) throw new ParseError(`"${tok.text}" is closed by "${close.text}"; use "${CLOSE_FOR[tok.text]}".`, close.at);
        return inner;
      }
      case 'pred':
        return this.atom();
      case 'term': {
        const l = this.term();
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

  term(): Term {
    const tok = this.next();
    if (tok.t !== 'term') throw new ParseError('Expected a name (a to r) or a variable (s to z).', tok.at);
    return isNameSymbol(tok.s) ? { k: 'name', s: tok.s } : { k: 'var', s: tok.s };
  }

  atom(): Formula {
    const tok = this.next() as Extract<Tok, { t: 'pred' }>;
    const args: Term[] = [];
    if (this.peek().t === 'lp' && this.toks[this.i + 1]?.t === 'term' && ['comma', 'rp'].includes(this.toks[this.i + 2]?.t)) {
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
      while (this.peek().t === 'term' && this.toks[this.i + 1]?.t !== 'eq') args.push(this.term());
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

/** Parses one formula. Throws ParseError with a plain-language message and the position. */
export function parse(src: string): Formula {
  const p = new Parser(tokenize(src));
  const f = p.formula();
  const rest = p.peek();
  if (rest.t !== 'end') {
    throw new ParseError(rest.t === 'rp' ? `There's an extra "${rest.text}".` : `Didn't expect "${rest.text}" here.`, rest.at);
  }
  return f;
}

export type ParseResult = { ok: true; formula: Formula } | { ok: false; error: string; at: number };

export function tryParse(src: string): ParseResult {
  try {
    return { ok: true, formula: parse(src) };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message, at: e.at };
    throw e;
  }
}

/** Replaces ASCII shortcuts with logic symbols while typing; anything else is left alone. */
export function prettifyInput(src: string): string {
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
