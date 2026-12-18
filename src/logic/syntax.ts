// Formulas of TFL and FOL, following forall x: Calgary (chapters 6 and 27).
// Sentence letters are predicates with no arguments. Names are a–r, variables s–z, each with
// optional digit subscripts. There are no function symbols.

export type Term = { k: 'name'; s: string } | { k: 'var'; s: string };

export type Formula =
  | { k: 'pred'; p: string; args: Term[] }
  | { k: 'eq'; l: Term; r: Term }
  | { k: 'bot' }
  | { k: 'not'; a: Formula }
  | { k: 'and' | 'or' | 'imp' | 'iff'; a: Formula; b: Formula }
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
  return x.k === y.k && x.s === y.s;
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
    case 'all':
    case 'ex': {
      const o = y as typeof x;
      return x.v === o.v && equal(x.a, o.a);
    }
    default: {
      const o = y as typeof x;
      return equal(x.a, o.a) && equal(x.b, o.b);
    }
  }
}

/** Every name occurring in the formula. */
export function namesIn(f: Formula, out = new Set<string>()): Set<string> {
  const t = (x: Term) => x.k === 'name' && out.add(x.s);
  switch (f.k) {
    case 'pred': f.args.forEach(t); break;
    case 'eq': t(f.l); t(f.r); break;
    case 'bot': break;
    case 'not': case 'all': case 'ex': namesIn(f.a, out); break;
    default: namesIn(f.a, out); namesIn(f.b, out);
  }
  return out;
}

/** Variables occurring free. */
export function freeVars(f: Formula, bound: ReadonlySet<string> = new Set(), out = new Set<string>()): Set<string> {
  const t = (x: Term) => x.k === 'var' && !bound.has(x.s) && out.add(x.s);
  switch (f.k) {
    case 'pred': f.args.forEach(t); break;
    case 'eq': t(f.l); t(f.r); break;
    case 'bot': break;
    case 'not': freeVars(f.a, bound, out); break;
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
  const s = (x: Term): Term => (x.k === 'var' && x.s === v ? t : x);
  switch (f.k) {
    case 'pred': return { ...f, args: f.args.map(s) };
    case 'eq': return { k: 'eq', l: s(f.l), r: s(f.r) };
    case 'bot': return f;
    case 'not': return { k: 'not', a: substitute(f.a, v, t) };
    case 'all': case 'ex': return f.v === v ? f : { ...f, a: substitute(f.a, v, t) };
    default: return { ...f, a: substitute(f.a, v, t), b: substitute(f.b, v, t) };
  }
}

/** Predicates (with their number of places) and sentence letters used. */
export function signatureOf(fs: readonly Formula[]): { preds: Map<string, number>; names: Set<string> } {
  const preds = new Map<string, number>();
  const names = new Set<string>();
  const walk = (f: Formula) => {
    switch (f.k) {
      case 'pred': preds.set(f.p, f.args.length); f.args.forEach((t) => t.k === 'name' && names.add(t.s)); break;
      case 'eq': for (const t of [f.l, f.r]) if (t.k === 'name') names.add(t.s); break;
      case 'bot': break;
      case 'not': case 'all': case 'ex': walk(f.a); break;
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
    case 'eq': case 'all': case 'ex': return false;
    case 'bot': return true;
    case 'not': return isTFL(f.a);
    default: return isTFL(f.a) && isTFL(f.b);
  }
}
