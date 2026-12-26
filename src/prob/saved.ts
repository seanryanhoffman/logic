import { ask, networkProblems, rowsFor, type Network } from './network';
import { evaluate, frac, type Num } from './num';

// The network tool's work: what a saved copy looks like, and how much each number in it matters.

export interface SavedNetwork { net: Network; question: string; notes: string }

export const writeNetwork = (s: SavedNetwork): string => JSON.stringify({ type: 'logic-network', version: 1, ...s }, null, 2);

export function readNetwork(text: string): SavedNetwork {
  let o: Partial<SavedNetwork> & { type?: string; version?: number };
  try {
    o = JSON.parse(text) as typeof o;
  } catch {
    throw new Error('That isn’t a file from the network tool.');
  }
  const vars = o?.net?.vars;
  if (o?.type !== 'logic-network' || !Array.isArray(vars)) throw new Error('That isn’t a file from the network tool.');
  if (o.version !== 1) throw new Error('That file was made by a newer version of the app.');
  const words = (x: unknown) => Array.isArray(x) && x.every((y) => typeof y === 'string');
  if (!vars.every((v) => v && typeof v.id === 'string' && words(v.p) && (v.parents === undefined || words(v.parents)))) throw new Error('That file is damaged.');
  return { net: { vars: vars.map((v) => ({ id: v.id, p: v.p, ...(v.parents ? { parents: v.parents } : {}) })) }, question: String(o.question ?? ''), notes: String(o.notes ?? '') };
}

export interface Entry {
  /** Which variable, and which row of its table. */
  v: number; r: number;
  /** "wet, if rain is true". */
  name: string;
  p: Num;
}
export const entries = (net: Network): Entry[] => net.vars.flatMap((x, v) => rowsFor(x.parents ?? []).map((row, r) => ({
  v, r, p: evaluate(x.p[r]!),
  name: `${x.id}${row.length ? `, if ${row.map((b, i) => `${x.parents![i]} is ${b ? 'true' : 'false'}`).join(' and ')}` : ''}`,
})));

export const withChance = (net: Network, e: Pick<Entry, 'v' | 'r'>, p: string): Network => ({ vars: net.vars.map((x, i) => (i === e.v ? { ...x, p: x.p.map((q, k) => (k === e.r ? p : q)) } : x)) });

export interface Swing extends Entry { low: Num; high: Num }

/** How far the answer moves when each number is ten points lower and higher (kept between 0 and 1), the most telling first. */
export function swings(net: Network, question: string): Swing[] {
  if (networkProblems(net).length) return [];
  const at = (e: Entry, x: number) => ask(withChance(net, e, String(Math.min(1, Math.max(0, Math.round(x * 1e6) / 1e6)))), question);
  return entries(net).flatMap((e) => {
    const [a, b] = [at(e, e.p.x - 0.1), at(e, e.p.x + 0.1)];
    return a && b ? [{ ...e, low: a.x <= b.x ? a : b, high: a.x <= b.x ? b : a }] : [];
  }).sort((x, y) => (y.high.x - y.low.x) - (x.high.x - x.low.x));
}

/** The answer as one number goes from 0 to 1, in `steps` steps; null where the question has no answer. */
export const curve = (net: Network, e: Pick<Entry, 'v' | 'r'>, question: string, steps = 20): (Num | null)[] =>
  Array.from({ length: steps + 1 }, (_, i) => { const p = frac(i, steps); return ask(withChance(net, e, `${p.f!.n}/${p.f!.d}`), question); });
