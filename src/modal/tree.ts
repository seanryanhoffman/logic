import { print } from '../logic/print';
import { equal, type Formula } from '../logic/syntax';
import { LAWS_OF, type WorldsDef } from './worlds';

// Trees with worlds and signs ("prefixed signed tableaux" in Boxes and Diamonds). A tree looks for a world at
// which the premises are true and the conclusion false. Each line says that a sentence is true (T) or false (F)
// at a world. A branch on which something is both true and false at one world is closed: no such model. A branch
// on which nothing is left to do describes one.

/** The systems that trees are made for. */
export const TREE_SYSTEMS = ['K', 'D', 'T', 'B', 'K4', 'S4', 'S5'] as const;
export type TreeSystem = (typeof TREE_SYSTEMS)[number];

export interface Row {
  id: number;
  /** The world's name: `1`, and `1.2` for the second one made from it. */
  w: string;
  sign: boolean;
  f: Formula;
  /** The row it comes from. */
  from?: number;
}
/** What stands on this piece of a branch, and below it either nothing yet or two or more ways on. */
export interface Tree { rows: Row[]; kids: Tree[] }
export type Fresh = Omit<Row, 'id'>;

export const showRow = (r: Fresh) => `${r.w} ${r.sign ? 'T' : 'F'} ${print(r.f)}`;

export function startTree(premises: readonly Formula[], conclusion: Formula): Tree {
  const rows: Fresh[] = [...premises.map((f) => ({ w: '1', sign: true, f })), { w: '1', sign: false, f: conclusion }];
  return { rows: rows.map((r, id) => ({ ...r, id })), kids: [] };
}

/** Every branch, as its rows from the top down, with the leaf that it ends in. */
export function branches(t: Tree, above: readonly Row[] = []): { rows: Row[]; leaf: Tree }[] {
  const rows = [...above, ...t.rows];
  return t.kids.length ? t.kids.flatMap((k) => branches(k, rows)) : [{ rows, leaf: t }];
}
export const allRows = (t: Tree): Row[] => [...t.rows, ...t.kids.flatMap(allRows)];
const same = (a: Fresh, b: Fresh) => a.w === b.w && a.sign === b.sign && equal(a.f, b.f);

/** Two rows that contradict each other, or one that says that ⊥ is true. */
export function clash(rows: readonly Row[]): [Row, Row] | null {
  for (const [i, r] of rows.entries()) {
    if (r.f.k === 'bot' && r.sign) return [r, r];
    const other = rows.slice(0, i).find((o) => o.w === r.w && o.sign !== r.sign && equal(o.f, r.f));
    if (other) return [other, r];
  }
  return null;
}

const worldsOf = (rows: readonly Row[]) => [...new Set(rows.map((r) => r.w))];
const parent = (w: string) => (w.includes('.') ? w.slice(0, w.lastIndexOf('.')) : null);
const below = (w: string, v: string) => v.startsWith(`${w}.`);

/** Whether v is seen from w, once the arrows that the system asks for are there. */
export function sees(w: string, v: string, s: TreeSystem): boolean {
  if (s === 'S5') return true;
  const laws = LAWS_OF[s];
  if (w === v) return laws.includes('reflexive');
  if (parent(v) === w) return true;
  if (laws.includes('symmetric') && parent(w) === v) return true;
  return laws.includes('transitive') && below(w, v);
}

const isBox = (r: Fresh) => r.f.k === 'mod' && r.f.op === '□';
const isDia = (r: Fresh) => r.f.k === 'mod' && r.f.op === '◇';
/** T□ and F◇: something about every world that is seen. */
export const looksAround = (r: Fresh) => (isBox(r) && r.sign) || (isDia(r) && !r.sign);
/** F□ and T◇: there has to be a world. */
export const asksForWorld = (r: Fresh) => (isBox(r) && !r.sign) || (isDia(r) && r.sign);

/** What a row without □ or ◇ at the front comes to: one or more ways, each with one or more rows. Null if nothing. */
export function takeApart(r: Fresh): Fresh[][] | null {
  const { w, sign: s, f } = r;
  const row = (sign: boolean, g: Formula): Fresh => ({ w, sign, f: g });
  switch (f.k) {
    case 'not': return [[row(!s, f.a)]];
    case 'and': return s ? [[row(true, f.a), row(true, f.b)]] : [[row(false, f.a)], [row(false, f.b)]];
    case 'or': return s ? [[row(true, f.a)], [row(true, f.b)]] : [[row(false, f.a), row(false, f.b)]];
    case 'imp': return s ? [[row(false, f.a)], [row(true, f.b)]] : [[row(true, f.a), row(false, f.b)]];
    case 'iff': return s ? [[row(true, f.a), row(true, f.b)], [row(false, f.a), row(false, f.b)]] : [[row(true, f.a), row(false, f.b)], [row(false, f.a), row(true, f.b)]];
    default: return null;
  }
}

/** The world that a branch would make next from w. */
export function newWorld(rows: readonly Row[], w: string): string {
  let i = 1;
  while (rows.some((r) => r.w === `${w}.${i}` || below(`${w}.${i}`, r.w))) i++;
  return `${w}.${i}`;
}

/** What applying a row adds to one branch: ways on, or nothing if there's nothing (left) to do with it there. */
export function adds(r: Row, rows: readonly Row[], s: TreeSystem): Fresh[][] {
  const has = (x: Fresh) => rows.some((y) => same(x, y));
  if (looksAround(r)) {
    const f = (r.f as { a: Formula }).a;
    const out = worldsOf(rows).filter((v) => sees(r.w, v, s)).map((w): Fresh => ({ w, sign: r.sign, f })).filter((x) => !has(x));
    // Where every world has to see one, a world that sees none yet gets one.
    if (!out.length && s === 'D' && !worldsOf(rows).some((v) => sees(r.w, v, s))) return [[{ w: newWorld(rows, r.w), sign: r.sign, f }]];
    return out.length ? [out] : [];
  }
  if (asksForWorld(r)) {
    const f = (r.f as { a: Formula }).a;
    const there = worldsOf(rows).some((w) => sees(r.w, w, s) && has({ w, sign: r.sign, f }));
    return there || copyOf(r.w, rows, s) ? [] : [[{ w: newWorld(rows, r.w), sign: r.sign, f }]];
  }
  const ways = takeApart(r);
  // Once one of the ways is on the branch, the row has been dealt with.
  return !ways || ways.some((way) => way.every(has)) ? [] : ways.map((way) => way.filter((x) => !has(x)));
}

/** With transitive arrows a tree could go on for ever: a world that says no more than one above it isn't taken further. */
export function copyOf(w: string, rows: readonly Row[], s: TreeSystem): string | null {
  if (s !== 'S4' && s !== 'K4') return null;
  const at = (v: string) => rows.filter((r) => r.w === v);
  for (let v = parent(w); v; v = parent(v)) {
    const mine = at(w);
    const theirs = at(v);
    if (mine.every((r) => theirs.some((o) => o.sign === r.sign && equal(o.f, r.f)))) return v;
  }
  return null;
}

let last = 0;
/** Applies a row on every open branch below it. Returns a new tree, or null when there's nothing for it to do. */
export function apply(t: Tree, id: number, s: TreeSystem): Tree | null {
  last = Math.max(-1, ...allRows(t).map((r) => r.id));
  let did = false;
  const go = (n: Tree, above: readonly Row[], seen: boolean): Tree => {
    const rows = [...above, ...n.rows];
    const inIt = seen || n.rows.some((r) => r.id === id);
    if (n.kids.length) return { ...n, kids: n.kids.map((k) => go(k, rows, inIt)) };
    if (!inIt || clash(rows)) return n;
    const ways = adds(rows.find((r) => r.id === id)!, rows, s);
    if (!ways.length) return n;
    did = true;
    const made = ways.map((way) => way.map((x): Row => ({ ...x, id: ++last, from: id })));
    return made.length === 1 ? { ...n, rows: [...n.rows, ...made[0]!] } : { ...n, kids: made.map((m) => ({ rows: m, kids: [] })) };
  };
  const out = go(t, [], false);
  return did ? out : null;
}

/** The open branches on which nothing is left to do. */
export function finished(t: Tree, s: TreeSystem): { rows: Row[]; leaf: Tree } | null {
  return branches(t).find((b) => !clash(b.rows) && b.rows.every((r) => !adds(r, b.rows, s).length)) ?? null;
}
export const allClosed = (t: Tree) => branches(t).every((b) => clash(b.rows));

/** The row to do next: first what adds no branches or worlds, then what's seen, then branches, then new worlds. */
export function nextRow(t: Tree, s: TreeSystem): Row | null {
  for (const b of branches(t)) {
    if (clash(b.rows)) continue;
    let best: { row: Row; cost: number } | null = null;
    for (const r of b.rows) {
      const ways = adds(r, b.rows, s);
      if (!ways.length) continue;
      const news = ways.some((way) => way.some((x) => !b.rows.some((o) => o.w === x.w)));
      const cost = news ? 3 : ways.length > 1 ? 2 : looksAround(r) ? 1 : 0;
      if (!best || cost < best.cost) best = { row: r, cost };
    }
    if (best) return best.row;
  }
  return null;
}

export interface Grown { tree: Tree; /** The trees on the way, the start included. */ steps: Tree[]; order: number[]; closed: boolean; open: Row[] | null }

export class TreeError extends Error {}

/** Grows the whole tree. */
export function grow(premises: readonly Formula[], conclusion: Formula, s: TreeSystem, most = 400): Grown {
  let tree = startTree(premises, conclusion);
  const steps = [tree];
  const order: number[] = [];
  for (;;) {
    const open = finished(tree, s);
    if (open) return { tree, steps, order, closed: false, open: open.rows };
    const next = nextRow(tree, s);
    if (!next) return { tree, steps, order, closed: true, open: null };
    if (order.length >= most) throw new TreeError('The tree gets too big for this.');
    tree = apply(tree, next.id, s)!;
    steps.push(tree);
    order.push(next.id);
  }
}

/** The model that a finished open branch describes. */
export function readOff(rows: readonly Row[], s: TreeSystem): WorldsDef {
  const worlds = worldsOf(rows);
  const copies = new Map(worlds.map((w) => [w, copyOf(w, rows, s)]));
  const arrows = worlds.flatMap((w) => { const p = parent(w); return p ? [`${p}>${w}`] : []; });
  // A world that repeats one above it sees what that one sees.
  for (const [w, v] of copies) if (v) arrows.push(...worlds.filter((x) => parent(x) === v).map((x) => `${w}>${x}`));
  const def: WorldsDef = {
    worlds: Object.fromEntries(worlds.map((w) => [w, [...new Set(rows.flatMap((r) => (r.w === w && r.sign && r.f.k === 'pred' ? [r.f.p] : [])))].sort().join(' ')])),
    arrows: arrows.join(' '),
  };
  if (s !== 'K') def.closed = s;
  return def;
}
