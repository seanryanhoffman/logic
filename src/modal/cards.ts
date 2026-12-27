import type { KripkeCard, TreeCard, ValuesCard, WorldsCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { parse, type Tongue } from '../logic/parse';
import { print } from '../logic/print';
import { equal, isSentence, type Formula } from '../logic/syntax';
import { adds, allRows, asksForWorld, branches, clash, grow, looksAround, newWorld, TREE_SYSTEMS, type Fresh, type Row, type Tree, type TreeSystem } from './tree';
import { lettersOf, LOGICS, orderOf, rowsOf, valueOf } from './values';
import { breaks, frameOf, trueAt, truthsOf, worldsErrors, type Law, type WorldsDef } from './worlds';

// Judging the cards of Course 12, for the study screens and for the content checks alike.

/** Sentences here may use □ and ◇ unless the card says they're about time or about people. */
export const read = (s: string, tongue: Tongue = 'modal'): Formula => parse(s, tongue);

const tried = (f: () => string[]): string[] => { try { return f(); } catch (e) { return [(e as Error).message]; } };
const sentence = (s: string, tongue?: Tongue): string[] => { const f = read(s, tongue); return isSentence(f) ? [] : [`${s} has a free variable`]; };

// ---------- in which worlds is it true? ----------

export const worldsAnswer = (card: WorldsCard): string[] => trueAt(read(card.formula, card.tongue), card.model);

export function worldsCardErrors(card: WorldsCard): string[] {
  return tried(() => {
    const e = [...worldsErrors(card.model), ...sentence(card.formula, card.tongue)];
    if (!e.length) worldsAnswer(card);
    return e;
  });
}

// ---------- build a model with worlds ----------

export const kripkeParts = (card: KripkeCard) => {
  const all = (l: readonly string[] | undefined) => (l ?? []).map((s) => read(s, card.tongue));
  return { truths: all(card.truths), falses: all(card.falses), everywhere: all(card.everywhere) };
};
export const kripkeLetters = (card: KripkeCard): string[] => {
  const p = kripkeParts(card);
  const out = new Set<string>();
  const walk = (f: Formula): void => { if (f.k === 'pred') out.add(f.p); else if ('b' in f) { walk(f.a); walk(f.b); } else if ('a' in f) walk(f.a); };
  [...p.truths, ...p.falses, ...p.everywhere].forEach(walk);
  return [...out].sort();
};
const LAW_NAMES: Record<Law, string> = { serial: 'every world has to see some world', reflexive: 'every world has to see itself', symmetric: 'every arrow has to go both ways', transitive: 'whatever is seen from a world that’s seen has to be seen directly', euclidean: 'worlds seen from the same world have to see each other, and themselves' };
export const sayLaw = (l: string): string => (l.startsWith('not ') ? `not ${l.slice(4)}` : l);

/** The first world listed is the one in question. */
export function judgeKripke(card: KripkeCard, mine: WorldsDef): Judged {
  const def: WorldsDef = { ...mine, ...(card.closed && { closed: card.closed }), ...(card.grows && { grows: true as const }) };
  const m = frameOf(def);
  if (card.most && m.worlds.length > card.most) return { ok: false, says: `Do it with at most ${card.most} ${card.most === 1 ? 'world' : 'worlds'}.` };
  if (card.linear) {
    const r = m.drawn.get('')!;
    for (const [i, row] of r.entries()) {
      if (row.filter(Boolean).length > 1) return { ok: false, says: `Time doesn’t branch here, but two arrows leave ${m.worlds[i]}.` };
      if (r.filter((x) => x[i]).length > 1) return { ok: false, says: `Two arrows arrive at ${m.worlds[i]}; here time is a single line.` };
    }
    if (r.filter((row) => !row.includes(true)).length !== 1) return { ok: false, says: 'Time is a single line here: each moment has one next, except the last.' };
  }
  for (const l of card.laws ?? []) {
    const no = l.startsWith('not ');
    const law = (no ? l.slice(4) : l) as Law;
    const why = breaks(m.drawn.get('')!, law, m.worlds);
    if (!no && why) return { ok: false, says: `The arrows aren’t ${law}: ${why}` };
    if (no && !why) return { ok: false, says: `Your arrows are ${law}: ${LAW_NAMES[law].replace(' has to see', ' sees').replace(' has to go', ' goes').replace(' has to be', ' is').replace(' have to see', ' see')}. They shouldn’t be.` };
  }
  const p = kripkeParts(card);
  const here = m.worlds[0]!;
  for (const f of p.everywhere) { const v = truthsOf(f, m); const at = v.indexOf(false); if (at >= 0) return { ok: false, says: `${print(f)} is false at ${m.worlds[at]}, but should be true at every world.` }; }
  for (const f of p.truths) if (!truthsOf(f, m)[0]) return { ok: false, says: `${print(f)} is false at ${here}, but should be true.` };
  for (const f of p.falses) if (truthsOf(f, m)[0]) return { ok: false, says: `${print(f)} is true at ${here}, but should be false.` };
  return { ok: true };
}

export function kripkeErrors(card: KripkeCard): string[] {
  return tried(() => {
    const e = worldsErrors(card.solution);
    if (e.length) return e;
    if (!card.truths?.length && !card.falses?.length && !card.everywhere?.length && !card.laws?.length) return ['needs something to be true, false or obeyed'];
    for (const s of [...(card.truths ?? []), ...(card.falses ?? []), ...(card.everywhere ?? [])]) e.push(...sentence(s, card.tongue));
    if (Object.keys(card.solution.worlds).length > 4) e.push('the builder has at most 4 worlds');
    if (typeof card.solution.arrows === 'object' || card.solution.near || card.solution.things) e.push('the builder draws one kind of arrow, and no things');
    if (e.length) return e;
    const j = judgeKripke(card, card.solution);
    if (!j.ok) e.push(`the solution doesn't do it: ${j.says}`);
    const lone = judgeKripke(card, { worlds: { 1: '' }, arrows: '' });
    if (lone.ok) e.push('a single empty world without arrows already does it');
    return e;
  });
}

// ---------- grow a tree ----------

export const treeParts = (card: { argument: readonly string[] }) => { const fs = card.argument.map((s) => read(s)); return { premises: fs.slice(0, -1), conclusion: fs[fs.length - 1]! }; };

/** What may be added for a line, one way of it right, in an order that's always the same for the same line. */
export interface Offer { ways: Fresh[][]; right: boolean }

const text = (ways: readonly Fresh[][]) => ways.map((w) => w.map((r) => `${r.w} ${r.sign} ${print(r.f)}`).join(' + ')).sort().join(' | ');

/** The first open branch below a line on which the line still has something to do. */
export function branchFor(t: Tree, id: number, s: TreeSystem): { row: Row; rows: Row[]; ways: Fresh[][] } | null {
  for (const b of branches(t)) {
    const row = b.rows.find((r) => r.id === id);
    if (!row || clash(b.rows)) continue;
    const ways = adds(row, b.rows, s);
    if (ways.length) return { row, rows: b.rows, ways };
  }
  return null;
}

/** Why a line that was tapped has nothing to add. */
export function whyNothing(t: Tree, id: number): string {
  const on = branches(t).filter((b) => b.rows.some((r) => r.id === id));
  if (on.every((b) => clash(b.rows))) return 'Every branch through this line is closed already.';
  const row = allRows(t).find((r) => r.id === id)!;
  if (row.f.k === 'pred' || row.f.k === 'bot') return 'This line can’t be taken apart any further.';
  if (looksAround(row)) return `This line speaks of every world that ${row.w} sees, and there’s none it hasn’t dealt with. Come back to it when a new one turns up.`;
  if (asksForWorld(row)) return 'The world that this line asks for is there already.';
  return 'This line has been dealt with.';
}

export function offers(t: Tree, id: number, s: TreeSystem): Offer[] | null {
  const b = branchFor(t, id, s);
  if (!b) return null;
  const { row, rows, ways } = b;
  const flip = (w: readonly Fresh[][]) => w.map((x) => x.map((r) => ({ ...r, sign: !r.sign })));
  const other: Fresh[][][] = [];
  if (looksAround(row) || asksForWorld(row)) {
    const f = (row.f as { a: Formula }).a;
    const one = (w: string, sign = row.sign): Fresh[][] => [[{ w, sign, f }]];
    const fresh = newWorld(rows, row.w);
    const there = [...new Set(rows.map((r) => r.w))];
    if (asksForWorld(row)) other.push(flip(ways), ...there.filter((w) => w !== row.w).slice(0, 1).map((w) => one(w)), one(row.w));
    else other.push(one(fresh), flip(ways), ...(ways[0]!.some((r) => r.w === row.w) ? [] : [one(row.w)]));
  } else {
    // Split where it should be stacked, or the other way round; and the signs turned.
    other.push(ways.length > 1 ? [ways.flat().filter((r, i, all) => all.findIndex((o) => o.sign === r.sign && equal(o.f, r.f)) === i)] : ways[0]!.length > 1 ? ways[0]!.map((r) => [r]) : flip(ways), flip(ways));
    if (ways.flat().length > 1) other.push(ways.map((w, i) => (i ? w : w.map((r, k) => (k ? r : { ...r, sign: !r.sign })))));
  }
  const taken = new Set([text(ways)]);
  const list: Offer[] = [{ ways, right: true }];
  for (const w of other) if (list.length < 4 && !taken.has(text(w))) { taken.add(text(w)); list.push({ ways: w, right: false }); }
  const at = [...text(ways)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, id) % list.length;
  const [right] = list.splice(0, 1);
  list.splice(at, 0, right!);
  return list;
}

export function treeErrors(card: TreeCard): string[] {
  return tried(() => {
    if (!Array.isArray(card.argument) || !card.argument.length) return ['needs premises and a conclusion'];
    if (!TREE_SYSTEMS.includes(card.system ?? 'K')) return ['no trees are made for that system'];
    const e = card.argument.flatMap((s) => sentence(s));
    if (e.length) return e;
    const { premises, conclusion } = treeParts(card);
    const g = grow(premises, conclusion, card.system ?? 'K');
    if (g.order.length < 2) return ['there’s too little to do'];
    if (g.order.length > 14) return [`takes ${g.order.length} steps, too many for a card`];
    if (branches(g.tree).length > 6) return ['has too many branches for a phone'];
    return [];
  });
}

// ---------- tables with more than two values ----------

export interface ValueTable { letters: string[]; rows: Record<string, string>[]; formulas: Formula[]; values: string[] }
export function valueTable(card: Pick<ValuesCard, 'logic' | 'formulas' | 'only'>): ValueTable {
  const formulas = card.formulas.map((s) => parse(s));
  const letters = lettersOf(formulas);
  const values = orderOf(card.logic);
  const rows = card.only ? card.only.map((s) => { const v = s.split(/\s+/); if (v.length !== letters.length || v.some((x) => !values.includes(x))) throw new Error(`the row “${s}” doesn’t give each of ${letters.join(', ')} a value`); return Object.fromEntries(letters.map((l, i) => [l, v[i]!])); }) : rowsOf(letters, card.logic);
  return { letters, rows, formulas, values };
}

export function valuesErrors(card: ValuesCard): string[] {
  return tried(() => {
    if (!LOGICS[card.logic]) return ['no such logic'];
    if (!Array.isArray(card.formulas) || !card.formulas.length || card.formulas.length > 3) return ['needs one to three formulas'];
    const t = valueTable(card);
    if (t.rows.length > 9) return [`has ${t.rows.length} rows, too many to fill in; name some with only`];
    if (t.rows.length < 2) return ['needs at least two rows'];
    for (const r of t.rows) for (const f of t.formulas) valueOf(f, r, card.logic);
    return [];
  });
}
