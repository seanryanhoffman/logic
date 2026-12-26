import { add, div, evaluate, mul, ONE, sub, ZERO, type Num } from './num';

// Bayesian networks of yes-or-no things. Each has its parents (what it depends on directly) and a
// chance of being true for every way its parents can be. Everything is worked out exactly, by going
// through every combination, which is quick enough for networks that fit on a phone.

export interface NetVar {
  /** A lowercase word, used in questions: `rain`. */
  id: string;
  /** What it says in full, if that's not plain: "It rained last night". */
  label?: string;
  parents?: string[];
  /** The chance it's true, for each way the parents can be: with one parent [true, false]; with two
   *  [both, only the first, only the second, neither]; and so on. Written "0.3", "1/3" or "30%". */
  p: string[];
}
export interface Network { vars: NetVar[] }

export const MAX_VARS = 10;
export const MAX_PARENTS = 3;

/** The ways the parents can be, all true first. */
export function rowsFor(parents: readonly string[]): boolean[][] {
  const n = parents.length;
  return Array.from({ length: 2 ** n }, (_, r) => parents.map((_, i) => ((r >> (n - 1 - i)) & 1) === 0));
}
const rowOf = (parents: readonly string[], v: ReadonlyMap<string, boolean>): number => parents.reduce((r, p) => r * 2 + (v.get(p) ? 0 : 1), 0);

/** The variables with every parent before its children, or null if the arrows go round in a circle. */
export function inOrder(net: Network): NetVar[] | null {
  const out: NetVar[] = [];
  const done = new Set<string>();
  while (out.length < net.vars.length) {
    const next = net.vars.filter((v) => !done.has(v.id) && (v.parents ?? []).every((p) => done.has(p)));
    if (!next.length) return null;
    for (const v of next) { done.add(v.id); out.push(v); }
  }
  return out;
}

/** Everything wrong with a network, in plain words. */
export function networkProblems(net: Network): string[] {
  const e: string[] = [];
  const ids = net.vars.map((v) => v.id);
  if (!ids.length) return ['There’s nothing in it yet.'];
  if (ids.length > MAX_VARS) e.push(`It can have at most ${MAX_VARS} things.`);
  for (const v of net.vars) {
    if (!/^[a-z][a-z0-9_]*$/.test(v.id)) e.push(`“${v.id}” has to be one word in small letters.`);
    if (ids.filter((x) => x === v.id).length > 1) e.push(`Two things are called ${v.id}.`);
    const parents = v.parents ?? [];
    const lost = parents.filter((p) => !ids.includes(p));
    if (lost.length) e.push(`${v.id} depends on ${lost.join(', ')}, which isn’t there.`);
    if (parents.length > MAX_PARENTS) e.push(`${v.id} has more than ${MAX_PARENTS} arrows into it.`);
    if (v.p.length !== 2 ** parents.length) e.push(`${v.id} needs ${2 ** parents.length} ${parents.length ? 'chances, one for each way its parents can be' : 'chance'}.`);
    for (const t of v.p) {
      try {
        const x = evaluate(t).x;
        if (x < 0 || x > 1) e.push(`${v.id}: ${t} isn’t between 0 and 1.`);
      } catch {
        e.push(t.trim() ? `${v.id}: “${t}” isn’t a number.` : `${v.id} still has an empty box.`);
      }
    }
  }
  if (!e.length && !inOrder(net)) e.push('The arrows go round in a circle. A network can’t have that.');
  return [...new Set(e)];
}

export type Evidence = ReadonlyMap<string, boolean>;
/** "wet, !sprinkler" as things known to be true or false. */
export function readEvidence(text: string, net: Network): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const part of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const no = /^(!|¬|~|not\s)/.test(part);
    const id = part.replace(/^(!|¬|~|not\s)\s*/, '').trim();
    if (!net.vars.some((v) => v.id === id)) throw new Error(`The network has nothing called “${id}”.`);
    if (out.has(id) && out.get(id) === no) throw new Error(`${id} can’t be both true and false.`);
    out.set(id, !no);
  }
  return out;
}

/** The chance of a full or partial combination. */
export function chanceOfAll(net: Network, given: Evidence): Num {
  const vars = inOrder(net);
  if (!vars) throw new Error('The arrows go round in a circle.');
  const tables = new Map(vars.map((v) => [v.id, v.p.map((t) => evaluate(t))]));
  const v = new Map<string, boolean>();
  const go = (i: number, p: Num): Num => {
    if (p.x === 0) return ZERO;
    const x = vars[i];
    if (!x) return p;
    const yes = tables.get(x.id)![rowOf(x.parents ?? [], v)]!;
    let sum = ZERO;
    for (const b of [true, false]) {
      if (given.has(x.id) && given.get(x.id) !== b) continue;
      v.set(x.id, b);
      sum = add(sum, go(i + 1, mul(p, b ? yes : sub(ONE, yes))));
    }
    v.delete(x.id);
    return sum;
  };
  return go(0, ONE);
}

/** P(asked | given), exactly; null when what's given can't happen. `ask` and `given` as in "rain, !wet". */
export function query(net: Network, ask: string, given = ''): Num | null {
  const [a, g] = [readEvidence(ask, net), readEvidence(given, net)];
  const whole = chanceOfAll(net, g);
  if (whole.x === 0) return null;
  for (const [k, v] of g) if (a.has(k) && a.get(k) !== v) return ZERO;
  return div(chanceOfAll(net, new Map([...g, ...a])), whole);
}

/** A question written "rain | wet, !sprinkler". */
export function ask(net: Network, question: string): Num | null {
  const [a, g = ''] = question.split('|');
  return query(net, a!, g);
}

// ---------- reading independence off the drawing ----------

export interface Path {
  ids: string[];
  /** For each step, whether the arrow points along the path (→) or against it (←). */
  along: boolean[];
  /** The first thing that blocks it, with why; null when the path is open. */
  blockedBy: { id: string; why: 'known' | 'collider' } | null;
}

/** Every path between two things, and whether knowing `given` leaves it open. */
export function pathsBetween(net: Network, x: string, y: string, given: ReadonlySet<string>): Path[] {
  const parents = new Map(net.vars.map((v) => [v.id, v.parents ?? []]));
  const children = new Map(net.vars.map((v) => [v.id, net.vars.filter((c) => c.parents?.includes(v.id)).map((c) => c.id)]));
  const below = (id: string): string[] => [id, ...children.get(id)!.flatMap(below)];
  const out: Path[] = [];
  const walk = (ids: string[], along: boolean[]) => {
    const last = ids[ids.length - 1]!;
    if (last === y) {
      let blockedBy: Path['blockedBy'] = null;
      for (let i = 1; i < ids.length - 1 && !blockedBy; i++) {
        const collider = along[i - 1]! && !along[i]!;
        if (collider && !below(ids[i]!).some((d) => given.has(d))) blockedBy = { id: ids[i]!, why: 'collider' };
        if (!collider && given.has(ids[i]!)) blockedBy = { id: ids[i]!, why: 'known' };
      }
      out.push({ ids, along, blockedBy });
      return;
    }
    for (const c of children.get(last)!) if (!ids.includes(c)) walk([...ids, c], [...along, true]);
    for (const c of parents.get(last)!) if (!ids.includes(c)) walk([...ids, c], [...along, false]);
  };
  walk([x], []);
  return out.sort((a, b) => a.ids.length - b.ids.length);
}
export const separated = (net: Network, x: string, y: string, given: readonly string[] = []): boolean => pathsBetween(net, x, y, new Set(given)).every((p) => p.blockedBy);
export const showPath = (p: Path): string => p.ids.map((id, i) => (i ? `${p.along[i - 1] ? '→' : '←'} ${id}` : id)).join(' ');

// ---------- the drawing ----------

export interface Placed { id: string; x: number; y: number }
/** Rows from causes down to effects: a thing sits one row below the lowest of its parents. */
export function layers(net: Network): string[][] {
  const depth = new Map<string, number>();
  for (const v of inOrder(net) ?? net.vars) depth.set(v.id, Math.max(-1, ...(v.parents ?? []).map((p) => depth.get(p) ?? -1)) + 1);
  const rows: string[][] = [];
  for (const v of net.vars) (rows[depth.get(v.id)!] ??= []).push(v.id);
  const filled = Array.from(rows, (r) => r ?? []);
  // Each row in the order of its parents' middles, so arrows cross less.
  for (let i = 1; i < filled.length; i++) {
    const at = new Map<string, number>();
    for (let k = 0; k < i; k++) filled[k]!.forEach((id, j) => at.set(id, (j + 1) / (filled[k]!.length + 1)));
    const middle = (id: string) => { const ps = net.vars.find((v) => v.id === id)!.parents ?? []; return ps.reduce((s, p) => s + at.get(p)!, 0) / Math.max(1, ps.length); };
    filled[i] = filled[i]!.map((id, j) => ({ id, j })).sort((a, b) => middle(a.id) - middle(b.id) || a.j - b.j).map((v) => v.id);
  }
  return filled;
}

// ---------- the same network in the other languages ----------

const lines = (net: Network, f: (v: NetVar, row: boolean[], p: string) => string) => (inOrder(net) ?? []).flatMap((v) => rowsFor(v.parents ?? []).map((r, i) => f(v, r, v.p[i]!)));
const plain = (t: string) => { const f = evaluate(t).f!; return `${f.n}/${f.d}`; };

/** As a ProbLog program. */
export const toProblog = (net: Network): string =>
  lines(net, (v, row, p) => `${plain(p)}::${v.id}${row.length ? ` :- ${row.map((b, i) => `${b ? '' : '\\+'}${v.parents![i]}`).join(', ')}` : ''}.`).join('\n');

/** As the body of a WebPPL function: one variable each. */
export const toWebppl = (net: Network): string =>
  (inOrder(net) ?? []).map((v) => {
    const go = (i: number, r: number): string => (i === (v.parents ?? []).length ? plain(v.p[r]!) : `(${v.parents![i]} ? ${go(i + 1, r * 2)} : ${go(i + 1, r * 2 + 1)})`);
    return `var ${v.id} = flip(${go(0, 0)});`;
  }).join('\n');
