// Formulas of TFL and FOL, following forall x: Calgary (chapters 6 and 27).
// Sentence letters are predicates with no arguments. Names are a–r, variables s–z, each with
// optional digit subscripts. The language of arithmetic (Course 11, following Open Logic) adds terms
// made with 0, ′ (the next number), + and ×, and the predicate <; the parser reads them only when asked.
// The same goes for the operators of Course 12: □ ◇, tenses, knowledge, runs of a machine, and □→.

export type FnSymbol = '0' | '′' | '+' | '×';
export type Term = { k: 'name'; s: string } | { k: 'var'; s: string } | { k: 'fn'; s: FnSymbol; args: Term[] };

export type Formula =
  | { k: 'pred'; p: string; args: Term[] }
  | { k: 'eq'; l: Term; r: Term }
  | { k: 'bot' }
  | { k: 'not'; a: Formula }
  | { k: 'and' | 'or' | 'imp' | 'iff'; a: Formula; b: Formula }
  /** An operator on one sentence: `□`, `◇`, `P`, `H`, `F`, `G`, `X`, `Ka` (a knows), `Ba` (a believes), `E`, `C`, `AG` … */
  | { k: 'mod'; op: string; a: Formula }
  /** An operator on two: `U` (until), `S` (since), `AU`, `EU`, `□→`, `◇→`, and `[]` (once a has been announced, b). */
  | { k: 'two'; op: string; a: Formula; b: Formula }
  | { k: 'all' | 'ex'; v: string; a: Formula };

export type BinaryKind = 'and' | 'or' | 'imp' | 'iff';

export const SYMBOL: Record<BinaryKind | 'not' | 'all' | 'ex' | 'bot', string> = {
  not: '¬',
  and: '∧',
  or: '∨',
  imp: '→',
  iff: '↔',
  all: '∀',
  ex: '∃',
  bot: '⊥',
};

export const name = (s: string): Term => ({ k: 'name', s });
export const variable = (s: string): Term => ({ k: 'var', s });

export function isNameSymbol(s: string): boolean {
  return /^[a-r][0-9]*$/.test(s);
}
export function isVariableSymbol(s: string): boolean {
  return /^[s-z][0-9]*$/.test(s);
}

export function termEq(x: Term, y: Term): boolean {
  if (x.k !== y.k || x.s !== y.s) return false;
  return x.k !== 'fn' || x.args.every((t, i) => termEq(t, (y as typeof x).args[i]));
}

/** Calls `see` on every name and variable of a term. */
export function eachSymbol(t: Term, see: (x: Exclude<Term, { k: 'fn' }>) => void): void {
  if (t.k === 'fn') t.args.forEach((a) => eachSymbol(a, see));
  else see(t);
}

/** A term that names one thing: no variables in it. */
export function isClosed(t: Term): boolean {
  return t.k === 'name' || (t.k === 'fn' && t.args.every(isClosed));
}

export function mapTerm(t: Term, f: (x: Exclude<Term, { k: 'fn' }>) => Term): Term {
  return t.k === 'fn' ? { ...t, args: t.args.map((a) => mapTerm(a, f)) } : f(t);
}

/** Structural equality. Bracket style never matters: formulas are compared as trees. */
export function equal(x: Formula, y: Formula): boolean {
  if (x.k !== y.k) return false;
  switch (x.k) {
    case 'pred': {
      const o = y as typeof x;
      return x.p === o.p && x.args.length === o.args.length && x.args.every((t, i) => termEq(t, o.args[i]));
    }
    case 'eq': {
      const o = y as typeof x;
      return termEq(x.l, o.l) && termEq(x.r, o.r);
    }
    case 'bot':
      return true;
    case 'not':
      return equal(x.a, (y as typeof x).a);
    case 'mod':
      return x.op === (y as typeof x).op && equal(x.a, (y as typeof x).a);
    case 'all':
    case 'ex': {
      const o = y as typeof x;
      return x.v === o.v && equal(x.a, o.a);
    }
    default: {
      const o = y as typeof x;
      if (x.k === 'two' && x.op !== (o as typeof x).op) return false;
      return equal(x.a, o.a) && equal(x.b, o.b);
    }
  }
}

/** Every name occurring in the formula. */
export function namesIn(f: Formula, out = new Set<string>()): Set<string> {
  const t = (x: Term) => eachSymbol(x, (y) => y.k === 'name' && out.add(y.s));
  switch (f.k) {
    case 'pred': f.args.forEach(t); break;
    case 'eq': t(f.l); t(f.r); break;
    case 'bot': break;
    case 'not': case 'mod': case 'all': case 'ex': namesIn(f.a, out); break;
    default: namesIn(f.a, out); namesIn(f.b, out);
  }
  return out;
}

/** Variables occurring free. */
export function freeVars(f: Formula, bound: ReadonlySet<string> = new Set(), out = new Set<string>()): Set<string> {
  const t = (x: Term) => eachSymbol(x, (y) => y.k === 'var' && !bound.has(y.s) && out.add(y.s));
  switch (f.k) {
    case 'pred': f.args.forEach(t); break;
    case 'eq': t(f.l); t(f.r); break;
    case 'bot': break;
    case 'not': case 'mod': freeVars(f.a, bound, out); break;
    case 'all': case 'ex': freeVars(f.a, new Set([...bound, f.v]), out); break;
    default: freeVars(f.a, bound, out); freeVars(f.b, bound, out);
  }
  return out;
}

export function isSentence(f: Formula): boolean {
  return freeVars(f).size === 0;
}

/** Replaces every free occurrence of variable v with term t. */
export function substitute(f: Formula, v: string, t: Term): Formula {
  const s = (x: Term): Term => mapTerm(x, (y) => (y.k === 'var' && y.s === v ? t : y));
  switch (f.k) {
    case 'pred': return { ...f, args: f.args.map(s) };
    case 'eq': return { k: 'eq', l: s(f.l), r: s(f.r) };
    case 'bot': return f;
    case 'not': case 'mod': return { ...f, a: substitute(f.a, v, t) };
    case 'all': case 'ex': return f.v === v ? f : { ...f, a: substitute(f.a, v, t) };
    default: return { ...f, a: substitute(f.a, v, t), b: substitute(f.b, v, t) };
  }
}

/** Predicates (with their number of places) and sentence letters used. */
export function signatureOf(fs: readonly Formula[]): { preds: Map<string, number>; names: Set<string> } {
  const preds = new Map<string, number>();
  const names = new Set<string>();
  const named = (t: Term) => eachSymbol(t, (x) => x.k === 'name' && names.add(x.s));
  const walk = (f: Formula) => {
    switch (f.k) {
      case 'pred': preds.set(f.p, f.args.length); f.args.forEach(named); break;
      case 'eq': named(f.l); named(f.r); break;
      case 'bot': break;
      case 'not': case 'mod': case 'all': case 'ex': walk(f.a); break;
      default: walk(f.a); walk(f.b);
    }
  };
  fs.forEach(walk);
  return { preds, names };
}

/** True when the formula uses no quantifiers, identity or predicates with places: a TFL sentence. */
export function isTFL(f: Formula): boolean {
  switch (f.k) {
    case 'pred': return f.args.length === 0;
    case 'eq': case 'all': case 'ex': case 'mod': case 'two': return false;
    case 'bot': return true;
    case 'not': return isTFL(f.a);
    default: return isTFL(f.a) && isTFL(f.b);
  }
}
