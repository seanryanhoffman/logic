import type { Formula } from '../logic/syntax';
import { print } from '../logic/print';

// Truth tables with more than two values (Course 12, Unit 10; the names and tables are those of the Open Logic
// Project's part on many-valued logic).

/** K3 and LP are Kleene's strong tables, L3 is Łukasiewicz's, G3 Gödel's, FDE has true, false, both and neither. */
export type Values = 'K3' | 'L3' | 'LP' | 'G3' | 'FDE' | 'two';
export interface ValueLogic {
  name: string;
  values: string[];
  /** The values that count as true, for what follows from what. */
  good: string[];
  not: (a: number) => number;
  and: (a: number, b: number) => number;
  or: (a: number, b: number) => number;
  imp: (a: number, b: number) => number;
}

// Values are numbers inside: 0, 1, 2 for 0, ½, 1. For FDE two bits: 1 = told true, 2 = told false.
const three = { not: (a: number) => 2 - a, and: Math.min, or: Math.max };
const kleene = { ...three, imp: (a: number, b: number) => Math.max(2 - a, b) };
const flip = (a: number) => ((a & 1) << 1) | (a >> 1);
const both = (a: number, b: number) => (a & b & 1) | ((a | b) & 2);
const either = (a: number, b: number) => ((a | b) & 1) | (a & b & 2);
export const LOGICS: Record<Values, ValueLogic> = {
  two: { name: 'two values', values: ['0', '1'], good: ['1'], not: (a) => 1 - a, and: Math.min, or: Math.max, imp: (a, b) => Math.max(1 - a, b) },
  K3: { name: 'K3, Kleene’s logic', values: ['0', '½', '1'], good: ['1'], ...kleene },
  L3: { name: 'Ł3, Łukasiewicz’s logic', values: ['0', '½', '1'], good: ['1'], ...three, imp: (a, b) => Math.min(2, 2 - a + b) },
  LP: { name: 'LP, the logic of paradox', values: ['0', '½', '1'], good: ['1', '½'], ...kleene },
  G3: { name: 'G3, Gödel’s logic', values: ['0', '½', '1'], good: ['1'], not: (a) => (a ? 0 : 2), and: Math.min, or: Math.max, imp: (a, b) => (a <= b ? 2 : b) },
  FDE: { name: 'FDE, with four values', values: ['N', 'T', 'F', 'B'], good: ['T', 'B'], not: flip, and: both, or: either, imp: (a, b) => either(flip(a), b) },
};
/** The order in which values are shown and tapped through. */
export const orderOf = (l: Values): string[] => (l === 'FDE' ? ['T', 'B', 'N', 'F'] : [...LOGICS[l].values].reverse());

export class ValuesError extends Error {}

export function lettersOf(fs: readonly Formula[]): string[] {
  const out = new Set<string>();
  const walk = (f: Formula): void => {
    if (f.k === 'pred' && !f.args.length) out.add(f.p);
    else if (f.k === 'not') walk(f.a);
    else if (f.k === 'and' || f.k === 'or' || f.k === 'imp' || f.k === 'iff') { walk(f.a); walk(f.b); }
    else if (f.k !== 'bot') throw new ValuesError('Only letters, ⊥, ¬, ∧, ∨, → and ↔ have tables here.');
  };
  fs.forEach(walk);
  return [...out].sort();
}

export function valueOf(f: Formula, at: Readonly<Record<string, string>>, l: Values): string {
  const L = LOGICS[l];
  const go = (g: Formula): number => {
    switch (g.k) {
      case 'pred': { const v = L.values.indexOf(at[g.p] ?? ''); if (v < 0) throw new ValuesError(`${g.p} has no value.`); return v; }
      case 'bot': return l === 'FDE' ? 2 : 0;
      case 'not': return L.not(go(g.a));
      case 'and': return L.and(go(g.a), go(g.b));
      case 'or': return L.or(go(g.a), go(g.b));
      case 'imp': return L.imp(go(g.a), go(g.b));
      case 'iff': return L.and(L.imp(go(g.a), go(g.b)), L.imp(go(g.b), go(g.a)));
      default: throw new ValuesError(`${print(g)} has no table here.`);
    }
  };
  return L.values[go(f)]!;
}

/** Every row: each way to give the letters values. */
export function rowsOf(letters: readonly string[], l: Values): Record<string, string>[] {
  let out: Record<string, string>[] = [{}];
  for (const p of letters) out = out.flatMap((r) => orderOf(l).map((v) => ({ ...r, [p]: v })));
  return out;
}

/** A row on which every premise counts as true and the conclusion doesn't; null if there's none, so that it follows. */
export function counterRow(premises: readonly Formula[], conclusion: Formula, l: Values): Record<string, string> | null {
  const good = (f: Formula, r: Record<string, string>) => LOGICS[l].good.includes(valueOf(f, r, l));
  return rowsOf(lettersOf([...premises, conclusion]), l).find((r) => premises.every((p) => good(p, r)) && !good(conclusion, r)) ?? null;
}
