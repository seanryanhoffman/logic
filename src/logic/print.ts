import { SYMBOL, type Formula, type Term } from './syntax';

// Prints formulas the way forall x writes them: outermost brackets dropped, chains of ∧ or ∨
// without inner brackets, and spaces around binary connectives.

const termText = (t: Term) => t.s;

export function print(f: Formula, outer = true): string {
  switch (f.k) {
    case 'pred':
      return f.args.length === 0 ? f.p : `${f.p}(${f.args.map(termText).join(', ')})`;
    case 'eq':
      return `${termText(f.l)} = ${termText(f.r)}`;
    case 'bot':
      return '⊥';
    case 'not':
      return `¬${print(f.a, false)}`;
    case 'all':
    case 'ex': {
      const body = print(f.a, false);
      const tight = f.a.k === 'not' || f.a.k === 'all' || f.a.k === 'ex';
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
