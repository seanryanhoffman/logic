import type { Tongue } from '../logic/parse';
import { signatureOf, type Formula, type Term } from '../logic/syntax';

// Models with several worlds (Course 12, after "Boxes and Diamonds"): which worlds there are, which
// arrows lead from one to another, and what's true at each. The same drawing serves necessity,
// time, knowledge, states of a machine, "if it were so" and proofs that grow.

/** K has any arrows at all. The others ask for some: see `LAWS_OF`. */
export type System = 'K' | 'D' | 'T' | 'B' | 'K4' | 'S4' | 'S5' | 'KD45' | 'GL';
export type Law = 'serial' | 'reflexive' | 'symmetric' | 'transitive' | 'euclidean';
export const LAWS_OF: Record<System, Law[]> = {
  K: [], D: ['serial'], T: ['reflexive'], B: ['reflexive', 'symmetric'], K4: ['transitive'], S4: ['reflexive', 'transitive'],
  S5: ['reflexive', 'symmetric', 'transitive'], KD45: ['serial', 'transitive', 'euclidean'], GL: ['transitive'],
};

/** A model as it's written in the content. */
export interface WorldsDef {
  /** What's true at each world, with spaces between: `A B`, or facts about things, `F(Ann) L(Ann,Bo)`. */
  worlds: Record<string, string>;
  /** `1>2 2>2`, and `1-2` for both ways. With several people, or several kinds of arrow, one entry for each. */
  arrows?: string | Record<string, string>;
  /** The arrows that this system asks for are there too, without being drawn. */
  closed?: System;
  /** What's true stays true, and → looks ahead: the models of intuitionistic logic. */
  grows?: true;
  /** For □→: the other worlds in groups, the nearest group first. A world not listed is out of reach. */
  near?: Record<string, string[]>;
  /** The things that quantifiers speak of: the same at every world, or world by world. */
  things?: string | Record<string, string>;
  /** Who each name stands for: always the same one, or world by world. */
  names?: Record<string, string | Record<string, string>>;
  /** What the letters mean. */
  key?: Record<string, string>;
}

export class WorldsError extends Error {}

/** A model ready for work: worlds and things by number. */
export interface Frame {
  worlds: string[];
  /** Arrows as drawn, for each kind ('' where there's only one). */
  drawn: Map<string, boolean[][]>;
  /** Arrows with those that the system asks for. */
  see: Map<string, boolean[][]>;
  facts: Set<string>[];
  grows: boolean;
  near: number[][][] | null;
  /** The things at each world. */
  things: string[][];
  names: Map<string, string[]>;
}

const words = (s: string | undefined) => (s ?? '').split(/\s+/).filter(Boolean);
const grid = (n: number) => Array.from({ length: n }, () => Array<boolean>(n).fill(false));

export function readArrows(text: string, worlds: readonly string[]): boolean[][] {
  const out = grid(worlds.length);
  for (const w of words(text)) {
    const m = /^([^>-]+)([>-])([^>-]+)$/.exec(w);
    const [a, b] = m ? [worlds.indexOf(m[1]!), worlds.indexOf(m[3]!)] : [-1, -1];
    if (a < 0 || b < 0) throw new WorldsError(`“${w}” isn't an arrow between two of the worlds`);
    out[a]![b] = true;
    if (m![2] === '-') out[b]![a] = true;
  }
  return out;
}

export function writeArrows(r: readonly boolean[][], worlds: readonly string[]): string {
  return r.flatMap((row, i) => row.flatMap((on, j) => (on ? [`${worlds[i]}>${worlds[j]}`] : []))).join(' ');
}

/** The arrows, with every one added that the system asks for. */
export function close(r: readonly boolean[][], system: System): boolean[][] {
  const out = r.map((row) => [...row]);
  const n = out.length;
  const laws = LAWS_OF[system];
  if (laws.includes('reflexive')) out.forEach((row, i) => { row[i] = true; });
  if (laws.includes('symmetric')) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (out[i]![j]) out[j]![i] = true;
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (out[i]![j]) for (let k = 0; k < n; k++) {
      if (laws.includes('transitive') && out[j]![k] && !out[i]![k]) { out[i]![k] = true; again = true; }
      if (laws.includes('euclidean') && out[i]![k] && !out[j]![k]) { out[j]![k] = true; again = true; }
    }
    // A world that sees nothing sees itself, where every world has to see something.
    if (!again && laws.includes('serial')) out.forEach((row, i) => { if (!row.includes(true)) { row[i] = true; again = true; } });
  }
  return out;
}

/** Whether the arrows obey a law, and if not, why. */
export function breaks(r: readonly boolean[][], law: Law, worlds: readonly string[]): string | null {
  const n = r.length;
  const w = (i: number) => worlds[i]!;
  for (let i = 0; i < n; i++) {
    if (law === 'serial' && !r[i]!.includes(true)) return `${w(i)} sees no world at all.`;
    if (law === 'reflexive' && !r[i]![i]) return `${w(i)} doesn't see itself.`;
    for (let j = 0; j < n; j++) if (r[i]![j]) {
      if (law === 'symmetric' && !r[j]![i]) return `${w(i)} sees ${w(j)}, but ${w(j)} doesn't see ${w(i)}.`;
      for (let k = 0; k < n; k++) {
        if (law === 'transitive' && r[j]![k] && !r[i]![k]) return `${w(i)} sees ${w(j)} and ${w(j)} sees ${w(k)}, but ${w(i)} doesn't see ${w(k)}.`;
        if (law === 'euclidean' && r[i]![k] && !r[j]![k]) return `${w(i)} sees ${w(j)} and ${w(k)}, but ${w(j)} doesn't see ${w(k)}.`;
      }
    }
  }
  return null;
}

export function frameOf(def: WorldsDef): Frame {
  const worlds = Object.keys(def.worlds);
  if (!worlds.length) throw new WorldsError('there is no world');
  const kinds = typeof def.arrows === 'object' ? def.arrows : { '': def.arrows ?? '' };
  const drawn = new Map(Object.entries(kinds).map(([k, s]) => [k, readArrows(s, worlds)]));
  const system: System = def.grows ? 'S4' : def.closed ?? 'K';
  const see = new Map([...drawn].map(([k, r]) => [k, close(r, system)]));
  const facts = worlds.map((w) => new Set(words(def.worlds[w])));
  // What's true at a stage stays true at every later one.
  if (def.grows) see.get('')!.forEach((row, i) => row.forEach((on, j) => { if (on) facts[i]!.forEach((f) => facts[j]!.add(f)); }));
  const things = worlds.map((w) => words(typeof def.things === 'object' ? def.things[w] : def.things));
  const everything = new Set(things.flat());
  const names = new Map<string, string[]>();
  for (const [n, who] of Object.entries(def.names ?? {})) names.set(n, worlds.map((w) => { const t = typeof who === 'string' ? who : who[w]; if (!t || !everything.has(t)) throw new WorldsError(`the name ${n} stands for nothing at ${w}`); return t; }));
  const near = def.near ? worlds.map((w) => (def.near![w] ?? []).map((g) => words(g).map((v) => { const i = worlds.indexOf(v); if (i < 0 || v === w) throw new WorldsError(`“${v}” can't be near ${w}`); return i; }))) : null;
  return { worlds, drawn, see, facts, grows: !!def.grows, near, things, names };
}

const reach = (r: readonly boolean[][]) => close(r, 'K4');
const unite = (rs: readonly boolean[][][], n: number) => { const out = grid(n); for (const r of rs) r.forEach((row, i) => row.forEach((on, j) => { if (on) out[i]![j] = true; })); return out; };

/** At which worlds a sentence is true. `alive` leaves out the worlds that an announcement has ruled out. */
export function truthsOf(f: Formula, m: Frame, env: Record<string, string> = {}, alive: readonly boolean[] = m.worlds.map(() => true)): boolean[] {
  const n = m.worlds.length;
  const all = Array.from({ length: n }, (_, i) => i);
  const arrows = (kind: string): boolean[][] => m.see.get(kind) ?? m.see.get('') ?? grid(n);
  const steps = (): boolean[][] => m.drawn.get('') ?? grid(n);
  const kinds = [...m.see.keys()];
  const go = (g: Formula, e: Record<string, string>): boolean[] => {
    const at = (h: Formula) => go(h, e);
    const every = (r: readonly boolean[][], v: readonly boolean[]) => all.map((i) => all.every((j) => !r[i]![j] || !alive[j] || v[j]!));
    const some = (r: readonly boolean[][], v: readonly boolean[]) => all.map((i) => all.some((j) => r[i]![j]! && alive[j]! && v[j]!));
    const ahead = (v: readonly boolean[]) => (m.grows ? every(arrows(''), v) : [...v]);
    const who = (t: Term, w: number): string => {
      if (t.k === 'fn') throw new WorldsError(`${t.s} means nothing here`);
      const x = t.k === 'var' ? e[t.s] : m.names.get(t.s)?.[w];
      if (x === undefined) throw new WorldsError(t.k === 'var' ? `${t.s} is free` : `nothing here is called ${t.s}`);
      return x;
    };
    switch (g.k) {
      case 'pred': return all.map((w) => m.facts[w]!.has(g.args.length ? `${g.p}(${g.args.map((t) => who(t, w)).join(',')})` : g.p));
      case 'eq': return all.map((w) => who(g.l, w) === who(g.r, w));
      case 'bot': return all.map(() => false);
      case 'not': return ahead(at(g.a).map((v) => !v));
      case 'and': { const [a, b] = [at(g.a), at(g.b)]; return all.map((i) => a[i]! && b[i]!); }
      case 'or': { const [a, b] = [at(g.a), at(g.b)]; return all.map((i) => a[i]! || b[i]!); }
      case 'imp': { const [a, b] = [at(g.a), at(g.b)]; return ahead(all.map((i) => !a[i]! || b[i]!)); }
      case 'iff': { const [a, b] = [at(g.a), at(g.b)]; return ahead(all.map((i) => a[i] === b[i])); }
      case 'all': case 'ex': {
        const everything = [...new Set(m.things.flat())];
        const each = everything.map((x) => go(g.a, { ...e, [g.v]: x }));
        const here = all.map((w) => everything.map((x) => m.things[w]!.includes(x)));
        return g.k === 'ex' ? all.map((w) => everything.some((_, i) => here[w]![i]! && each[i]![w]!)) : ahead(all.map((w) => everything.every((_, i) => !here[w]![i] || each[i]![w]!)));
      }
      case 'two': {
        const [a, b] = [at(g.a), g.op === '[]' ? [] : at(g.b)];
        if (g.op === '[]') { const left = alive.map((on, i) => on && a[i]!); const after = truthsOf(g.b, m, e, left); return all.map((i) => !a[i]! || after[i]!); }
        if (g.op === '□→' || g.op === '◇→') {
          if (!m.near) throw new WorldsError('this model doesn’t say which worlds are near');
          const near = m.near;
          return all.map((w) => {
            // The world itself is nearest of all, and alone in that.
            const group = [[w], ...near[w]!].map((g2) => g2.filter((v) => a[v]!)).find((g2) => g2.length);
            return g.op === '□→' ? !group || group.every((v) => b[v]!) : !!group && group.some((v) => b[v]!);
          });
        }
        if (g.op === 'U' || g.op === 'S') {
          const later = reach(steps());
          const r = g.op === 'U' ? later : later.map((_, i) => later.map((row) => row[i]!));
          return all.map((i) => all.some((j) => r[i]![j]! && b[j]! && all.every((k) => !(r[i]![k]! && r[k]![j]!) || a[k]!)));
        }
        // A(a U b) and E(a U b): b at last, on the way there a; now counts.
        const r = steps();
        let v = [...b];
        for (let again = true; again;) {
          const next = all.map((i) => v[i]! || (a[i]! && (g.op === 'EU' ? r[i]!.some((on, j) => on && v[j]!) : r[i]!.includes(true) && r[i]!.every((on, j) => !on || v[j]!))));
          again = next.some((x, i) => x !== v[i]);
          v = next;
        }
        return v;
      }
      case 'mod': {
        const v = at(g.a);
        const op = g.op;
        if (op === '□') return every(arrows(''), v);
        if (op === '◇') return some(arrows(''), v);
        if (/^[KB]./.test(op)) { if (!m.see.has(op.slice(1))) throw new WorldsError(`nobody here is called ${op.slice(1)}`); return every(arrows(op.slice(1)), v); }
        if (op === 'E') return every(unite(kinds.map(arrows), n), v);
        if (op === 'C') { const both = unite(kinds.map(arrows), n); return every(reach(both.map((row, i) => row.map((on, j) => on && alive[i]! && alive[j]!))), v); }
        const next = steps();
        const later = reach(next);
        const earlier = later.map((_, i) => later.map((row) => row[i]!));
        if (op === 'F') return some(later, v);
        if (op === 'G') return every(later, v);
        if (op === 'P') return some(earlier, v);
        if (op === 'H') return every(earlier, v);
        if (op === 'X' || op === 'AX') return every(next, v);
        if (op === 'EX') return some(next, v);
        const top: Formula = { k: 'not', a: { k: 'bot' } };
        if (op === 'EF') return go({ k: 'two', op: 'EU', a: top, b: g.a }, e);
        if (op === 'AF') return go({ k: 'two', op: 'AU', a: top, b: g.a }, e);
        if (op === 'AG') return go({ k: 'two', op: 'EU', a: top, b: { k: 'not', a: g.a } }, e).map((x) => !x);
        if (op === 'EG') return go({ k: 'two', op: 'AU', a: top, b: { k: 'not', a: g.a } }, e).map((x) => !x);
        throw new WorldsError(`${op} isn't an operator here`);
      }
    }
  };
  return go(f, env);
}

/** The names of the worlds at which a sentence is true. */
export function trueAt(f: Formula, def: WorldsDef): string[] {
  const m = frameOf(def);
  return truthsOf(f, m).flatMap((v, i) => (v ? [m.worlds[i]!] : []));
}

/** Everything about a model that has to be in order before it's shown. */
export function worldsErrors(def: WorldsDef): string[] {
  try {
    const m = frameOf(def);
    const things = new Set(m.things.flat());
    for (const [i, facts] of m.facts.entries()) for (const f of facts) {
      const g = /^[A-Z][0-9]*(\((.*)\))?$/.exec(f);
      if (!g) return [`“${f}” at ${m.worlds[i]} isn't a letter or a fact`];
      for (const t of g[2]?.split(',') ?? []) if (!things.has(t)) return [`“${f}” at ${m.worlds[i]} is about ${t}, which isn't among the things`];
    }
    if (def.near) for (const w of Object.keys(def.near)) if (!m.worlds.includes(w)) return [`near names ${w}, which isn't a world`];
    return [];
  } catch (e) { if (e instanceof WorldsError) return [e.message]; throw e; }
}

// ---------- looking for a model ----------

export interface Found { def: WorldsDef; at: string }

/** Which language a sentence is in, to choose the models it's tried on. */
function needs(fs: readonly Formula[]) {
  const seen = { ops: new Set<string>(), quantified: false };
  const walk = (f: Formula): void => {
    switch (f.k) {
      case 'pred': if (f.args.length) seen.quantified = true; break;
      case 'eq': seen.quantified = true; break;
      case 'bot': break;
      case 'all': case 'ex': seen.quantified = true; walk(f.a); break;
      case 'not': walk(f.a); break;
      case 'mod': seen.ops.add(f.op); walk(f.a); break;
      case 'two': seen.ops.add(f.op); walk(f.a); walk(f.b); break;
      default: walk(f.a); walk(f.b);
    }
  };
  fs.forEach(walk);
  return seen;
}

/** The same "random" models every time, so that an answer is judged alike on every device. */
function dice(seed: number) {
  let s = seed >>> 0;
  return (n: number) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 2 ** 32) * n); };
}

/** Sentences with □ and ◇ alone are worked out on all worlds at once, as bits: `see[i]` holds the worlds that i sees. */
type Fast = (see: readonly number[], letters: readonly number[], full: number) => number;
function fast(f: Formula, letters: readonly string[], grows: boolean): Fast {
  const box = (see: readonly number[], v: number) => { let out = 0; for (let i = 0; i < see.length; i++) if (!(see[i]! & ~v)) out |= 1 << i; return out; };
  switch (f.k) {
    case 'pred': { const i = letters.indexOf(f.p); return (_, l) => l[i]!; }
    case 'bot': return () => 0;
    case 'not': { const a = fast(f.a, letters, grows); return grows ? (s, l, u) => box(s, u & ~a(s, l, u)) : (s, l, u) => u & ~a(s, l, u); }
    case 'mod': { const a = fast(f.a, letters, grows); return f.op === '□' ? (s, l, u) => box(s, a(s, l, u)) : (s, l, u) => u & ~box(s, u & ~a(s, l, u)); }
    case 'and': case 'or': case 'imp': case 'iff': {
      const [a, b] = [fast(f.a, letters, grows), fast(f.b, letters, grows)];
      if (f.k === 'and') return (s, l, u) => a(s, l, u) & b(s, l, u);
      if (f.k === 'or') return (s, l, u) => a(s, l, u) | b(s, l, u);
      const plain: Fast = f.k === 'imp' ? (s, l, u) => u & (~a(s, l, u) | b(s, l, u)) : (s, l, u) => u & ~(a(s, l, u) ^ b(s, l, u));
      return grows ? (s, l, u) => box(s, plain(s, l, u)) : plain;
    }
    default: throw new WorldsError('only □ and ◇ can be worked out this way');
  }
}

export interface Search { system?: System; grows?: boolean; most?: number }

/**
 * A model with a world at which `test` holds: every small model is tried where there aren't too many, else a few
 * thousand. For sentences with □ and ◇ alone, up to three worlds are looked at one by one, the plainest first.
 */
export function findModel(fs: readonly Formula[], test: (v: readonly boolean[]) => boolean, { system = 'K', grows = false, most = 3 }: Search = {}): Found | null {
  const { ops, quantified } = needs(fs);
  const letters = [...signatureOf(fs).preds].sort();
  if (!quantified && [...ops].every((o) => o === '□' || o === '◇')) {
    const names = letters.map(([p]) => p);
    const run = fs.map((f) => fast(f, names, grows));
    const roll = dice(7);
    for (let n = 1; n <= most; n++) {
      const full = (1 << n) - 1;
      const bits = n * names.length;
      const masks = Array.from({ length: 1 << (n * n) }, (_, i) => i).sort((a, b) => ones(a) - ones(b) || a - b);
      const done = new Set<string>();
      const tries = Math.min(1 << bits, Math.ceil(1.5e6 / masks.length));
      for (const mask of masks) {
        const raw = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => !!(mask >> (i * n + j) & 1)));
        if (system === 'GL' && raw.some((row, i) => row.some((on, j) => on && j <= i))) continue;
        const see = close(raw, grows ? 'S4' : system).map((row) => row.reduce((m, on, j) => (on ? m | (1 << j) : m), 0));
        const id = see.join();
        if (done.has(id)) continue;
        done.add(id);
        for (let t = 0; t < tries; t++) {
          const code = tries === 1 << bits ? t : roll(1 << bits);
          const l = names.map((_, k) => (code >> (k * n)) & full);
          if (grows && l.some((v) => see.some((s, i) => v >> i & 1 && s & ~v))) continue;
          const out = run.map((r) => r(see, l, full));
          for (let w = 0; w < n; w++) if (test(out.map((v) => !!(v >> w & 1)))) {
            // The world in question is always called 1.
            const order = [w, ...Array.from({ length: n }, (_, i) => i).filter((i) => i !== w)];
            const name = (i: number) => String(order.indexOf(i) + 1);
            const def: WorldsDef = { worlds: Object.fromEntries(order.map((i) => [name(i), names.filter((_, k) => l[k]! >> i & 1).join(' ')])), arrows: raw.flatMap((row, i) => row.flatMap((on, j) => (on ? [`${name(i)}>${name(j)}`] : []))).sort().join(' ') };
            if (grows) def.grows = true; else if (system !== 'K') def.closed = system;
            return { def, at: '1' };
          }
        }
      }
    }
    return null;
  }
  const people = [...new Set([...ops].filter((o) => /^[KB]./.test(o)).map((o) => o.slice(1)))].sort();
  if (!people.length && (ops.has('E') || ops.has('C'))) people.push('a', 'b');
  const believes = [...ops].some((o) => /^B./.test(o));
  const timed = [...ops].some((o) => /^([FGPHXUS]|[AE][GFXU])$/.test(o));
  const runs = [...ops].some((o) => /^[AE][GFXU]$/.test(o));
  const named = [...signatureOf(fs).names].sort();
  for (let t = 0; t < 6000; t++) {
    const roll = dice(t * 7919 + 13);
    const n = 1 + (t % (quantified ? 3 : 4));
    const worlds = Array.from({ length: n }, (_, i) => String(i + 1));
    const thick = 1 + roll(3);
    const some = () => grid(n).map((row, i) => row.map((_, j) => (system === 'GL' || (timed && !runs) ? j > i && roll(4) < thick : roll(4) < thick)));
    const def: WorldsDef = { worlds: {} };
    if (people.length) def.arrows = Object.fromEntries(people.map((p) => [p, writeArrows(some(), worlds)]));
    else {
      const r = some();
      // A machine never stops, and time without branches is a line.
      if (runs) r.forEach((row) => { if (!row.includes(true)) row[roll(n)] = true; });
      else if (timed && t % 2) r.forEach((row, i) => row.forEach((_, j) => { row[j] = j === i + 1; }));
      def.arrows = writeArrows(r, worlds);
    }
    const base: System = people.length ? (believes ? 'KD45' : 'S5') : system;
    if (!timed && base !== 'K') def.closed = base;
    if (ops.has('□→') || ops.has('◇→')) def.near = Object.fromEntries(worlds.map((w) => { const groups = Array.from({ length: n }, () => [] as string[]); for (const v of worlds) if (v !== w && roll(8)) groups[roll(n)]!.push(v); return [w, groups.filter((g) => g.length).map((g) => g.join(' '))]; }));
    const things = ['Ann', 'Bo', 'Cy'].slice(0, 1 + roll(3));
    if (quantified) { def.things = things.join(' '); def.names = Object.fromEntries(named.map((c) => [c, things[roll(things.length)]!])); }
    for (const w of worlds) def.worlds[w] = letters.flatMap(([p, k]) => { let tuples: string[][] = [[]]; for (let i = 0; i < k; i++) tuples = tuples.flatMap((x) => things.map((y) => [...x, y])); return tuples.filter(() => roll(2)).map((x) => (k ? `${p}(${x.join(',')})` : p)); }).join(' ');
    const m = frameOf(def);
    const vs = fs.map((f) => truthsOf(f, m));
    for (let w = 0; w < n; w++) if (test(vs.map((v) => v[w]!))) return { def, at: worlds[w]! };
  }
  return null;
}
const ones = (n: number) => { let c = 0; for (; n; n &= n - 1) c++; return c; };

/** A world at which the premises are true and the conclusion false. */
export const counterWorld = (premises: readonly Formula[], conclusion: Formula, search?: Search): Found | null =>
  findModel([...premises, conclusion], (v) => v.slice(0, -1).every(Boolean) && !v[v.length - 1], search);
/** A world at which two sentences differ. */
export const tellApart = (a: Formula, b: Formula, search?: Search): Found | null => findModel([a, b], (v) => v[0] !== v[1], search);

/** Whether the sentences use □ or ◇, so that they have to be read in the language of Unit 1. */
export const tongueOf = (lines: readonly string[]): Tongue => (lines.some((s) => /[□◇]/.test(s)) ? 'modal' : false);
