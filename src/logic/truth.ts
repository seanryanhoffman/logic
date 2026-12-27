import { print } from './print';
import { isTFL, type Formula } from './syntax';

// Truth tables for TFL (forall x part III). Rows follow the book's order: the first letter is
// T for the top half of the rows, F for the bottom half, and so on.

export type Valuation = Map<string, boolean>;

function compareLetters(a: string, b: string): number {
  const [, la, na] = /^([A-Z])([0-9]*)$/.exec(a)!;
  const [, lb, nb] = /^([A-Z])([0-9]*)$/.exec(b)!;
  return la === lb ? Number(na || -1) - Number(nb || -1) : la < lb ? -1 : 1;
}

/** Sentence letters used, in alphabetical order. */
export function lettersOf(fs: readonly Formula[]): string[] {
  const out = new Set<string>();
  const walk = (f: Formula) => {
    switch (f.k) {
      case 'pred': if (f.args.length === 0) out.add(f.p); break;
      case 'eq': case 'bot': break;
      case 'not': case 'mod': case 'all': case 'ex': walk(f.a); break;
      default: walk(f.a); walk(f.b);
    }
  };
  fs.forEach(walk);
  return [...out].sort(compareLetters);
}

export function valuations(letters: readonly string[]): Valuation[] {
  const n = letters.length;
  const rows: Valuation[] = [];
  for (let r = 0; r < 2 ** n; r++) {
    // Row 0 is all T; the first letter changes slowest.
    rows.push(new Map(letters.map((l, i) => [l, ((r >> (n - 1 - i)) & 1) === 0])));
  }
  return rows;
}

export function evalTFL(f: Formula, v: Valuation): boolean {
  switch (f.k) {
    case 'pred': {
      const x = v.get(f.p);
      if (x === undefined) throw new Error(`No truth value for ${f.p}`);
      return x;
    }
    case 'bot': return false;
    case 'not': return !evalTFL(f.a, v);
    case 'and': return evalTFL(f.a, v) && evalTFL(f.b, v);
    case 'or': return evalTFL(f.a, v) || evalTFL(f.b, v);
    case 'imp': return !evalTFL(f.a, v) || evalTFL(f.b, v);
    case 'iff': return evalTFL(f.a, v) === evalTFL(f.b, v);
    default: throw new Error('Not a TFL sentence');
  }
}

/** One column per connective, in the order the connectives appear when the formula is written out. */
export interface Column {
  /** The subformula whose main connective this column sits under. */
  sub: Formula;
  label: string;
}

export function connectiveColumns(f: Formula): Column[] {
  const out: Column[] = [];
  const walk = (g: Formula) => {
    switch (g.k) {
      case 'not': out.push({ sub: g, label: print(g) }); walk(g.a); break;
      case 'and': case 'or': case 'imp': case 'iff':
        walk(g.a); out.push({ sub: g, label: print(g) }); walk(g.b); break;
      default: break;
    }
  };
  walk(f);
  return out;
}

/** Index of the main connective's column, or -1 for a sentence letter. */
export function mainColumn(f: Formula): number {
  return connectiveColumns(f).findIndex((c) => c.sub === f);
}

export interface TableCellError {
  row: number;
  column: number;
}

/**
 * Grades a filled-in table. `answers[row][column]` is the learner's value (null = left blank,
 * which counts as wrong unless `allowBlank`). Columns are those of connectiveColumns.
 */
export function gradeTable(f: Formula, letters: readonly string[], answers: (boolean | null)[][], allowBlank = false): TableCellError[] {
  const cols = connectiveColumns(f);
  const rows = valuations(letters);
  const wrong: TableCellError[] = [];
  rows.forEach((v, r) => {
    cols.forEach((c, k) => {
      const given = answers[r]?.[k] ?? null;
      if (given === null ? !allowBlank : given !== evalTFL(c.sub, v)) wrong.push({ row: r, column: k });
    });
  });
  return wrong;
}

export type Classification = { kind: 'tautology' } | { kind: 'contradiction' } | { kind: 'contingent'; trueRow: Valuation; falseRow: Valuation };

export function classify(f: Formula): Classification {
  assertTFL([f]);
  let t: Valuation | undefined;
  let fl: Valuation | undefined;
  for (const v of valuations(lettersOf([f]))) {
    if (evalTFL(f, v)) t ??= v; else fl ??= v;
  }
  if (!fl) return { kind: 'tautology' };
  if (!t) return { kind: 'contradiction' };
  return { kind: 'contingent', trueRow: t, falseRow: fl };
}

/** Valid, or a row making every premise true and the conclusion false. */
export function entailsTFL(premises: readonly Formula[], conclusion: Formula): { valid: true } | { valid: false; row: Valuation } {
  assertTFL([...premises, conclusion]);
  for (const v of valuations(lettersOf([...premises, conclusion]))) {
    if (premises.every((p) => evalTFL(p, v)) && !evalTFL(conclusion, v)) return { valid: false, row: v };
  }
  return { valid: true };
}

export function equivalentTFL(a: Formula, b: Formula): { equivalent: true } | { equivalent: false; row: Valuation } {
  assertTFL([a, b]);
  for (const v of valuations(lettersOf([a, b]))) if (evalTFL(a, v) !== evalTFL(b, v)) return { equivalent: false, row: v };
  return { equivalent: true };
}

export function jointlyConsistentTFL(fs: readonly Formula[]): { consistent: true; row: Valuation } | { consistent: false } {
  assertTFL(fs);
  for (const v of valuations(lettersOf(fs))) if (fs.every((f) => evalTFL(f, v))) return { consistent: true, row: v };
  return { consistent: false };
}

function assertTFL(fs: readonly Formula[]) {
  if (!fs.every(isTFL)) throw new Error('Truth tables only apply to TFL sentences.');
}
