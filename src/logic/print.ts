import { SYMBOL, type Formula, type Term } from './syntax';

// Prints formulas the way forall x writes them: outermost brackets dropped, chains of ∧ or ∨
// without inner brackets, and spaces around binary connectives.

/** A term as it's written: +, × and ′ bind tighter in that order, so brackets come only where they're needed. */
export function termText(t: Term, tight = 0): string {
  if (t.k !== 'fn' || !t.args.length) return t.s;
  const [a, b] = t.args;
  if (t.s === '′') return `${termText(a, 3)}′`;
  const level = t.s === '×' ? 2 : 1;
  const s = `${termText(a, level)} ${t.s} ${termText(b, level + 1)}`;
  return level < tight ? `(${s})` : s;
}

export function print(f: Formula, outer = true): string {
  switch (f.k) {
    case 'pred':
      if (f.p === '<') return `${termText(f.args[0])} < ${termText(f.args[1])}`;
      return f.args.length === 0 ? f.p : `${f.p}(${f.args.map((t) => termText(t)).join(', ')})`;
    case 'eq':
      return `${termText(f.l)} = ${termText(f.r)}`;
    case 'bot':
      return '⊥';
    case 'not':
      return `¬${print(f.a, false)}`;
    case 'mod':
      // □A, but F A and Ka A: a letter needs room after it.
      return /^[□◇]$/.test(f.op) ? `${f.op}${print(f.a, false)}` : `${f.op} ${print(f.a, false)}`;
    case 'two': {
      if (f.op === '[]') return `[${print(f.a)}]${print(f.b, false)}`;
      if (f.op === 'AU' || f.op === 'EU') return `${f.op[0]}(${print(f.a, false)} U ${print(f.b, false)})`;
      const s = `${print(f.a, false)} ${f.op} ${print(f.b, false)}`;
      return outer ? s : `(${s})`;
    }
    case 'all':
    case 'ex': {
      const body = print(f.a, false);
      const tight = f.a.k === 'not' || f.a.k === 'mod' || f.a.k === 'all' || f.a.k === 'ex';
      return `${SYMBOL[f.k]}${f.v}${tight ? '' : ' '}${body}`;
    }
    default: {
      const parts: string[] = [];
      // Flatten left-nested chains of the same ∧ or ∨.
      let cur: Formula = f;
      const op = f.k;
      const right: Formula[] = [];
      while ((op === 'and' || op === 'or') && cur.k === op) {
        right.unshift((cur as { b: Formula }).b);
        cur = (cur as { a: Formula }).a;
      }
      if (right.length > 0) {
        parts.push(print(cur, false), ...right.map((x) => print(x, false)));
      } else {
        const b = f as { a: Formula; b: Formula };
        parts.push(print(b.a, false), print(b.b, false));
      }
      const s = parts.join(` ${SYMBOL[op]} `);
      return outer ? s : `(${s})`;
    }
  }
}
