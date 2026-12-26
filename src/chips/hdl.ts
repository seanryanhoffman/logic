// A small language for chips, and what it takes to run one: every chip is taken apart until only
// NAND gates, flip-flops and memory are left. A chip is a list of wires, each given by a part:
//
//   chip Xor(a, b) -> out
//     x = Nand(a, b)
//     out = Nand(Nand(a, x), Nand(b, x))
//
// `a[16]` is a bundle of 16 wires, `a[3]` one of them (0 is the rightmost), `a[0..7]` eight of them.
// A chip whose inputs are all single wires can be given bundles: then there's one copy for each wire.
// The order of the lines doesn't matter, as it doesn't for real wires.

export interface Port { name: string; width: number }
interface Index { name?: string; n: number }
interface Ref { name: string; from?: Index; to?: Index }
type Expr = { ref: Ref } | { num: number } | { call: string; args: Expr[]; id: number };
interface Line { targets: Ref[]; expr: Expr; line: number }
interface Loop { loop: string; from: number; to: number; body: (Line | Loop)[]; line: number }
export interface Chip { name: string; ins: Port[]; outs: Port[]; body: (Line | Loop)[]; line: number }

export class ChipError extends Error {
  constructor(message: string, readonly line: number) { super(message); }
}

const NAME = /^[A-Za-z][A-Za-z0-9]*$/;

/** The words and signs of one line. */
function tokens(s: string, line: number): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const m = /^(\s+|#.*|->|\.\.|0b[01]+|0x[0-9A-Fa-f]+|\d+|[A-Za-z][A-Za-z0-9]*|[()[\],=:+\-_])/.exec(s.slice(i));
    if (!m) throw new ChipError(`I can’t read the sign \`${s[i]}\` here.`, line);
    if (!/^(\s|#)/.test(m[0])) out.push(m[0]);
    i += m[0].length;
  }
  return out;
}

class Reader {
  private at = 0;
  private parts = { n: 0 };
  constructor(private readonly t: string[], readonly line: number) {}
  get next(): string | undefined { return this.t[this.at]; }
  get done(): boolean { return this.at >= this.t.length; }
  take(): string | undefined { return this.t[this.at++]; }
  is(s: string): boolean { if (this.next !== s) return false; this.at++; return true; }
  need(s: string, after: string): void {
    if (!this.is(s)) this.fail(this.done ? `There should be a \`${s}\` ${after}.` : `There should be a \`${s}\` ${after}, not \`${this.next}\`.`);
  }
  fail(m: string): never { throw new ChipError(m, this.line); }
  name(what: string): string {
    const n = this.take();
    if (!n || !NAME.test(n)) this.fail(`Here I expect ${what}${n ? `, not \`${n}\`` : ''}.`);
    return n!;
  }
  int(): number {
    const minus = this.is('-');
    const n = this.take();
    if (!n || !/^\d/.test(n)) this.fail(`Here I expect a number${n ? `, not \`${n}\`` : ''}.`);
    return (minus ? -1 : 1) * Number(n);
  }
  ports(): Port[] {
    const out: Port[] = [];
    do {
      const name = this.name('the name of a wire');
      let width = 1;
      if (this.is('[')) { width = this.int(); this.need(']', 'after the number of wires'); }
      if (width < 1 || width > 16) this.fail(`\`${name}\` can have 1 to 16 wires.`);
      out.push({ name, width });
    } while (this.is(','));
    return out;
  }
  index(): Index {
    if (/^\d/.test(this.next ?? '')) return { n: this.int() };
    const name = this.name('a number');
    if (this.is('+')) return { name, n: this.int() };
    if (this.is('-')) return { name, n: -this.int() };
    return { name, n: 0 };
  }
  ref(what: string): Ref {
    if (this.is('_')) return { name: '_' };
    const name = this.name(what);
    if (!this.is('[')) return { name };
    const from = this.index();
    const to = this.is('..') ? this.index() : undefined;
    this.need(']', 'after the number of the wire');
    return { name, from, ...(to && { to }) };
  }
  expr(): Expr {
    if (this.next === '-' || /^\d/.test(this.next ?? '')) return { num: this.int() };
    const r = this.ref('a wire, a number or a chip');
    if (r.from || !this.is('(')) return { ref: r };
    const id = this.parts.n++;
    const args: Expr[] = [];
    if (!this.is(')')) {
      do args.push(this.expr()); while (this.is(','));
      this.need(')', `at the end of what \`${r.name}\` is given`);
    }
    return { call: r.name, args, id };
  }
}

function statement(r: Reader): Line {
  const targets: Ref[] = [];
  do targets.push(r.ref('the name of a wire')); while (r.is(','));
  r.need('=', `after \`${targets[targets.length - 1]!.name}\``);
  const expr = r.expr();
  if (!r.done) r.fail(`I expected the line to end here, but there’s \`${r.next}\`.`);
  return { targets, expr, line: r.line };
}

/** Reads one or more chips. */
export function parseChips(source: string): Chip[] {
  const lines = source.split('\n').map((text, i) => ({ indent: /^\s*/.exec(text)![0].length, t: tokens(text, i + 1), line: i + 1 })).filter((l) => l.t.length);
  const chips: Chip[] = [];
  let i = 0;
  const block = (min: number): (Line | Loop)[] => {
    const out: (Line | Loop)[] = [];
    while (i < lines.length && lines[i]!.t[0] !== 'chip' && lines[i]!.indent >= min) {
      const { t, line, indent } = lines[i++]!;
      if (t[0] !== 'for') { out.push(statement(new Reader(t, line))); continue; }
      const r = new Reader(t.slice(1), line);
      const loop = r.name('a name that counts');
      r.need('in', `after \`for ${loop}\``);
      const from = r.int();
      r.need('..', 'between the first number and the last');
      const to = r.int();
      r.need(':', 'after the last number');
      if (!r.done) out.push({ loop, from, to, line, body: [statement(new Reader(t.slice(t.indexOf(':') + 1), line))] });
      else {
        const body = block(indent + 1);
        if (!body.length) throw new ChipError('After `for …:` come the lines to repeat, further in.', line);
        out.push({ loop, from, to, line, body });
      }
    }
    return out;
  };
  while (i < lines.length) {
    const { t, line } = lines[i++]!;
    if (t[0] !== 'chip') throw new ChipError('A chip begins with a line such as `chip And(a, b) -> out`.', line);
    const r = new Reader(t.slice(1), line);
    const name = r.name('the name of the chip');
    r.need('(', 'after the name of the chip');
    const ins = r.ports();
    r.need(')', 'after the inputs');
    r.need('->', 'before the outputs');
    const outs = r.ports();
    if (!r.done) r.fail(`I expected the line to end here, but there’s \`${r.next}\`.`);
    const names = [...ins, ...outs].map((p) => p.name);
    const twice = names.find((n, k) => names.indexOf(n) !== k);
    if (twice) r.fail(`\`${twice}\` stands twice among the inputs and outputs.`);
    chips.push({ name, ins, outs, line, body: block(0) });
  }
  return chips;
}

// ---- taking a chip apart

/** Parts that aren't made of other parts. */
const BASIC: Record<string, { ins: Port[]; outs: Port[] }> = {
  Nand: { ins: [{ name: 'a', width: 1 }, { name: 'b', width: 1 }], outs: [{ name: 'out', width: 1 }] },
  Dff: { ins: [{ name: 'in', width: 1 }], outs: [{ name: 'out', width: 1 }] },
  Ram: { ins: [{ name: 'in', width: 16 }, { name: 'load', width: 1 }, { name: 'address', width: 16 }], outs: [{ name: 'out', width: 16 }] },
  Rom: { ins: [{ name: 'address', width: 16 }], outs: [{ name: 'out', width: 16 }] },
};
export const BASIC_CHIPS = Object.keys(BASIC);

/** A wire, or some wires, of a chip: which signal, and which of its wires. */
type Bits = { signal: string; from: number; width: number } | { num: number; width: number } | { part: number; out: number; width: number };

/** One part inside a chip, as it's drawn. */
export interface Part { chip: string; args: Bits[]; /** How many copies stand side by side. */ copies: number; outs: number[]; line: number }

interface Opened {
  chip: Chip;
  widths: Map<string, number>;
  parts: Part[];
  /** What drives each signal: wires `from`.. of it come from `by`. */
  drives: { signal: string; from: number; width: number; by: Bits; line: number }[];
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const wires = (n: number) => (n === 1 ? '1 wire' : `${n} wires`);

export type Library = ReadonlyMap<string, Chip>;

/** Is one a slip of the other: a letter too many, missing or wrong, two swapped, or capitals? */
export function slip(a: string, b: string): boolean {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  if (x === y) return true;
  if (Math.min(x.length, y.length) < 2 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  const [p, q] = [x.slice(i), y.slice(i)];
  return p.slice(1) === q.slice(1) || p.slice(1) === q || p === q.slice(1) || (p[0] === q[1] && p[1] === q[0] && p.slice(2) === q.slice(2));
}
const closest = (name: string, names: Iterable<string>): string => {
  const hit = [...names].find((n) => slip(name, n));
  return hit ? ` Do you mean \`${hit}\`?` : '';
};

/** Works out how wide every wire is and what drives it, and says plainly what's wrong. */
export function open(chip: Chip, library: Library): Opened {
  const widths = new Map<string, number>([...chip.ins, ...chip.outs].map((p) => [p.name, p.width]));
  const flat: (Line & { at: Record<string, number> })[] = [];
  const unroll = (body: (Line | Loop)[], at: Record<string, number>): void => {
    for (const s of body) {
      if (!('loop' in s)) { flat.push({ ...s, at }); continue; }
      if (s.to - s.from > 63) throw new ChipError('That repeats too often: at most 64 times.', s.line);
      for (let i = s.from; i <= s.to; i++) unroll(s.body, { ...at, [s.loop]: i });
    }
  };
  unroll(chip.body, {});
  if (!flat.length) throw new ChipError(`\`${chip.name}\` has no parts yet. Give ${list(chip.outs.map((o) => `\`${o.name}\``))} a value.`, chip.line);

  const value = (x: Index, at: Record<string, number>, line: number): number => {
    if (x.name === undefined) return x.n;
    if (!(x.name in at)) throw new ChipError(`I don’t know the number \`${x.name}\`.`, line);
    return at[x.name]! + x.n;
  };
  const range = (r: Ref, at: Record<string, number>, line: number): [number, number] | null => {
    if (!r.from) return null;
    const from = value(r.from, at, line);
    const to = r.to ? value(r.to, at, line) : from;
    if (from < 0) throw new ChipError(`\`${r.name}[${from}]\`: the wires are counted from 0.`, line);
    if (to < from) throw new ChipError(`\`${r.name}[${from}..${to}]\` goes backwards. Write the smaller number first.`, line);
    return [from, to];
  };

  // Which names are given a value, and how far their wires go when they're given one by one.
  const given = new Set(chip.ins.map((p) => p.name));
  const reach = new Map<string, number>();
  for (const s of flat) for (const t of s.targets) {
    if (t.name === '_') continue;
    if (chip.ins.some((p) => p.name === t.name)) throw new ChipError(`\`${t.name}\` is an input: its value comes from outside.`, s.line);
    given.add(t.name);
    const r = range(t, s.at, s.line);
    if (r) reach.set(t.name, Math.max(reach.get(t.name) ?? 0, r[1] + 1));
  }
  for (const [n, w] of reach) {
    if (w > 17) throw new ChipError(`\`${n}\` would have ${w} wires. 17 are the most.`, chip.line);
    if (!widths.has(n)) widths.set(n, w);
  }

  const header = (name: string, line: number): { ins: Port[]; outs: Port[] } => {
    const h = BASIC[name] ?? library.get(name);
    if (name === chip.name) throw new ChipError(`\`${name}\` can’t be made of itself.`, line);
    if (!h) throw new ChipError(`There’s no chip \`${name}\` here.${closest(name, [...BASIC_CHIPS, ...library.keys()])}`, line);
    return h;
  };
  const single = (name: string, h: { ins: Port[] }) => name !== 'Rom' && h.ins.every((p) => p.width === 1);

  /** How wide an expression is; null when it isn't known yet, 0 for a number. */
  const guess = (e: Expr, at: Record<string, number>, line: number, bold: boolean): number | null => {
    if ('num' in e) return 0;
    if ('ref' in e) {
      const { name } = e.ref;
      if (name === '_') throw new ChipError('`_` stands for something you don’t need. It can’t be used.', line);
      if (!given.has(name)) throw new ChipError(library.has(name) || BASIC[name] ? `\`${name}\` is a chip. Give it its inputs, in brackets.` : `Nothing gives \`${name}\` a value.${closest(name, given)}`, line);
      const r = range(e.ref, at, line);
      const w = widths.get(name);
      if (r) {
        if (w !== undefined && r[1] >= w) throw new ChipError(w === 1 ? `\`${name}\` is a single wire, so there’s no \`${name}[${r[1]}]\`.` : `\`${name}\` has the wires 0 to ${w - 1}, so there’s no \`${name}[${r[1]}]\`.`, line);
        return r[1] - r[0] + 1;
      }
      return w ?? null;
    }
    const h = header(e.call, line);
    if (e.args.length !== h.ins.length) throw new ChipError(`\`${e.call}\` needs ${h.ins.length === 1 ? 'one input' : `${h.ins.length} inputs`}, ${list(h.ins.map((p) => `\`${p.name}\``))}, but gets ${e.args.length}.`, line);
    if (h.outs.length !== 1) throw new ChipError(`\`${e.call}\` gives ${h.outs.length} results. Put it on a line of its own: \`${h.outs.map((o) => o.name).join(', ')} = ${e.call}(…)\`.`, line);
    const args = e.args.map((x) => guess(x, at, line, bold));
    if (!single(e.call, h)) return h.outs[0]!.width;
    if (args.some((w) => w === null) && !bold) return null;
    return Math.max(1, ...args.map((w) => w ?? 1));
  };
  const outWidth = (s: Line & { at: Record<string, number> }, k: number, bold: boolean): number | null => {
    if (!('call' in s.expr)) return guess(s.expr, s.at, s.line, bold);
    const h = header(s.expr.call, s.line);
    if (h.outs.length === 1) return guess(s.expr, s.at, s.line, bold);
    const args = s.expr.args.map((x) => guess(x, s.at, s.line, bold));
    if (!single(s.expr.call, h)) return h.outs[k]?.width ?? null;
    return args.some((w) => w === null) && !bold ? null : Math.max(1, ...args.map((w) => w ?? 1));
  };
  for (let bold = false, moved = true; ;) {
    moved = false;
    for (const s of flat) for (const [k, t] of s.targets.entries()) {
      if (t.name === '_' || t.from || widths.has(t.name)) continue;
      const w = outWidth(s, k, bold);
      if (w === null) continue;
      if (w === 0) throw new ChipError(`I can’t tell how many wires \`${t.name}\` has. Use the number where it’s needed instead.`, s.line);
      widths.set(t.name, w);
      moved = true;
      if (bold) break;
    }
    if ([...given].every((n) => widths.has(n))) break;
    if (moved) { bold = false; continue; }
    if (bold) { const n = [...given].find((x) => !widths.has(x)); throw new ChipError(`I can’t tell how many wires \`${n}\` has.`, chip.line); }
    bold = true;
  }

  const parts: Part[] = [];
  const build = (e: Expr, at: Record<string, number>, line: number, want: number): Bits => {
    if ('num' in e) {
      const max = 2 ** want;
      if (e.num >= max || e.num < -max / 2) throw new ChipError(`${e.num} doesn’t fit in ${wires(want)}.`, line);
      return { num: ((e.num % max) + max) % max, width: want };
    }
    const w = guess(e, at, line, true)!;
    if ('ref' in e) {
      const r = range(e.ref, at, line);
      return { signal: e.ref.name, from: r ? r[0] : 0, width: w };
    }
    return { part: call(e, at, line), out: 0, width: w };
  };
  const call = (e: Extract<Expr, { call: string }>, at: Record<string, number>, line: number): number => {
    const h = header(e.call, line);
    if (e.args.length !== h.ins.length) guess({ ...e }, at, line, true);
    const ws = e.args.map((x) => guess(x, at, line, true)!);
    let copies = 1;
    if (single(e.call, h)) {
      copies = Math.max(1, ...ws);
      const odd = ws.findIndex((w) => w > 1 && w !== copies);
      if (odd >= 0) throw new ChipError(`\`${e.call}\` gets bundles of different sizes: ${wires(ws[odd]!)} and ${wires(copies)}.`, line);
    } else ws.forEach((w, i) => {
      const p = h.ins[i]!;
      if (w && w !== p.width) throw new ChipError(`The input \`${p.name}\` of \`${e.call}\` has ${wires(p.width)}, but gets ${w}.`, line);
    });
    const args = e.args.map((x, i) => build(x, at, line, single(e.call, h) ? copies : h.ins[i]!.width));
    parts.push({ chip: e.call, args, copies, outs: h.outs.map((o) => (single(e.call, h) ? copies : o.width)), line });
    return parts.length - 1;
  };

  const drives: Opened['drives'] = [];
  const driven = new Map<string, number[]>();
  for (const s of flat) {
    let bys: Bits[] | null = null;
    if ('call' in s.expr && header(s.expr.call, s.line).outs.length > 1) {
      const outs = header(s.expr.call, s.line).outs;
      if (s.targets.length !== outs.length) throw new ChipError(`\`${s.expr.call}\` gives ${outs.length} results: ${list(outs.map((o) => `\`${o.name}\``))}. Give each a name, or write \`_\` for one you don’t need.`, s.line);
      const p = call(s.expr, s.at, s.line);
      bys = outs.map((_, out) => ({ part: p, out, width: parts[p]!.outs[out]! }));
    } else if (s.targets.length > 1) throw new ChipError(`There are ${s.targets.length} names on the left, but only one value on the right.`, s.line);
    for (const [k, t] of s.targets.entries()) {
      if (t.name === '_') continue;
      const r = range(t, s.at, s.line);
      const w = widths.get(t.name)!;
      if (r && r[1] >= w) throw new ChipError(w === 1 ? `\`${t.name}\` is a single wire, so there’s no \`${t.name}[${r[1]}]\`.` : `\`${t.name}\` has the wires 0 to ${w - 1}, so there’s no \`${t.name}[${r[1]}]\`.`, s.line);
      const [from, width] = r ? [r[0], r[1] - r[0] + 1] : [0, w];
      const by = bys ? bys[k]! : build(s.expr, s.at, s.line, width);
      // One wire may go to many places.
      if (by.width !== width && by.width !== 1) throw new ChipError(`\`${t.name}${r ? `[${from}..${r[1]}]` : ''}\` has ${wires(width)}, but gets ${by.width}.`, s.line);
      const seen = driven.get(t.name) ?? [];
      for (let i = from; i < from + width; i++) {
        if (seen[i]) throw new ChipError(`\`${t.name}${w > 1 ? `[${i}]` : ''}\` gets a value twice, here and in line ${seen[i]}.`, s.line);
        seen[i] = s.line;
      }
      driven.set(t.name, seen);
      drives.push({ signal: t.name, from, width, by, line: s.line });
    }
  }
  for (const [n, w] of widths) {
    if (chip.ins.some((p) => p.name === n)) continue;
    const seen = driven.get(n) ?? [];
    const gap = Array.from({ length: w }, (_, i) => i).find((i) => !seen[i]);
    if (gap !== undefined) throw new ChipError(`Nothing gives \`${n}${w > 1 ? `[${gap}]` : ''}\` a value.`, seen.find(Boolean) ?? chip.line);
  }
  return { chip, widths, parts, drives };
}

const enum Op { Nand, Ram, Rom }

/** A chip that can be run. Wires hold 0 or 1; bundles are read and set as numbers. */
export class Circuit {
  readonly nands: number;
  readonly dffs: number;
  /** The most NAND gates one after another between the inputs (or the flip-flops) and the outputs. */
  readonly depth: number;
  readonly memories: { kind: 'Ram' | 'Rom'; words: Uint16Array }[];
  private readonly v: Uint8Array;
  constructor(
    readonly name: string,
    readonly ins: (Port & { nets: number[] })[],
    readonly outs: (Port & { nets: number[] })[],
    readonly parts: (Part & { nets: number[][] })[],
    readonly signals: Map<string, number[]>,
    readonly opened: Opened,
    private readonly code: Int32Array,
    private readonly flops: Int32Array,
    private readonly rams: { kind: 'Ram' | 'Rom'; in: number[]; load: number; address: number[]; out: number[] }[],
    size: number, nands: number, depth: number,
  ) {
    this.v = new Uint8Array(size);
    this.v[1] = 1;
    this.nands = nands;
    this.dffs = flops.length / 2;
    this.depth = depth;
    this.memories = rams.map((r) => ({ kind: r.kind, words: new Uint16Array(65536) }));
    this.settle();
  }
  /** A second one in the same state, to try things on. */
  copy(): Circuit {
    const c = Object.create(Circuit.prototype) as Circuit;
    return Object.assign(c, this, { v: Uint8Array.from(this.v), memories: this.memories.map((m) => ({ ...m, words: Uint16Array.from(m.words) })) });
  }
  get remembers(): boolean { return this.flops.length > 0 || this.rams.some((r) => r.kind === 'Ram'); }
  read(nets: readonly number[]): number {
    let n = 0;
    for (let i = nets.length - 1; i >= 0; i--) n = n * 2 + this.v[nets[i]!]!;
    return n;
  }
  set(name: string, value: number): void {
    const p = this.ins.find((x) => x.name === name)!;
    p.nets.forEach((net, i) => { this.v[net] = (value >> i) & 1; });
  }
  out(name: string): number { return this.read(this.outs.find((x) => x.name === name)!.nets); }
  /** Lets the values run through until every wire has settled. */
  settle(): void {
    const { v, code } = this;
    for (let i = 0; i < code.length; i += 4) {
      if (code[i] === Op.Nand) v[code[i + 3]!] = v[code[i + 1]!]! & v[code[i + 2]!]! ? 0 : 1;
      else {
        const r = this.rams[code[i + 1]!]!;
        const w = this.memories[code[i + 1]!]!.words[this.read(r.address)]!;
        r.out.forEach((net, k) => { v[net] = (w >> k) & 1; });
      }
    }
  }
  /** One tick of the clock: every flip-flop and memory takes what stands at its input, all at once. */
  tick(): void {
    const { v, flops } = this;
    const now = new Uint8Array(flops.length / 2);
    for (let i = 0; i < flops.length; i += 2) now[i / 2] = v[flops[i]!]!;
    this.rams.forEach((r, k) => { if (r.kind === 'Ram' && v[r.load]) this.memories[k]!.words[this.read(r.address)] = this.read(r.in); });
    for (let i = 0; i < flops.length; i += 2) v[flops[i + 1]!] = now[i / 2]!;
    this.settle();
  }
  reset(): void {
    for (let i = 1; i < this.flops.length; i += 2) this.v[this.flops[i]!] = 0;
    this.memories.forEach((m) => m.kind === 'Ram' && m.words.fill(0));
    this.settle();
  }
}

/** Builds a chip out of NAND gates, flip-flops and memory. */
export function build(chip: Chip, library: Library): Circuit {
  const opened = new Map<string, Opened>();
  const openOnce = (c: Chip) => { let o = opened.get(c.name); if (!o) opened.set(c.name, (o = open(c, library))); return o; };
  const alias: number[] = [0, 1]; // 0 and 1 are the wires that are always off and always on
  const fresh = () => alias.push(alias.length) - 1;
  const many = (n: number) => Array.from({ length: n }, fresh);
  const nand: number[][] = [];
  const flops: number[][] = [];
  const rams: { kind: 'Ram' | 'Rom'; in: number[]; load: number; address: number[]; out: number[] }[] = [];
  const stack: string[] = [];
  let top: { parts: (Part & { nets: number[][] })[]; signals: Map<string, number[]> } | null = null;

  const inside = (c: Chip, ins: number[][]): number[][] => {
    if (stack.includes(c.name)) throw new ChipError(`\`${c.name}\` is made of itself.`, c.line);
    stack.push(c.name);
    const o = openOnce(c);
    const nets = new Map<string, number[]>([...o.widths].map(([n, w]) => [n, many(w)]));
    c.ins.forEach((p, i) => nets.set(p.name, ins[i]!));
    const outs: number[][][] = [];
    const bits = (b: Bits): number[] => ('num' in b ? Array.from({ length: b.width }, (_, i) => (b.num >> i) & 1) : 'signal' in b ? nets.get(b.signal)!.slice(b.from, b.from + b.width) : outs[b.part]![b.out]!);
    for (const p of o.parts) {
      const args = p.args.map(bits);
      const h = BASIC[p.chip] ?? library.get(p.chip)!;
      const one = (a: number[][]): number[][] => {
        if (p.chip === 'Nand') { const out = fresh(); nand.push([a[0]![0]!, a[1]![0]!, out]); return [[out]]; }
        if (p.chip === 'Dff') { const out = fresh(); flops.push([a[0]![0]!, out]); return [[out]]; }
        if (p.chip === 'Ram' || p.chip === 'Rom') { const out = many(16); rams.push(p.chip === 'Ram' ? { kind: 'Ram', in: a[0]!, load: a[1]![0]!, address: a[2]!, out } : { kind: 'Rom', in: [], load: 0, address: a[0]!, out }); return [out]; }
        return inside(library.get(p.chip)!, a);
      };
      if (p.copies === 1) outs.push(one(args));
      else {
        const all = Array.from({ length: p.copies }, (_, i) => one(args.map((a) => [a.length === 1 ? a[0]! : a[i]!])));
        outs.push(h.outs.map((_, k) => all.map((x) => x[k]![0]!)));
      }
    }
    for (const d of o.drives) {
      const by = bits(d.by);
      for (let i = 0; i < d.width; i++) alias[nets.get(d.signal)![d.from + i]!] = by.length === 1 ? by[0]! : by[i]!;
    }
    stack.pop();
    if (!stack.length) top = { parts: o.parts.map((p, i) => ({ ...p, nets: outs[i]! })), signals: nets };
    return c.outs.map((p) => nets.get(p.name)!);
  };
  const ins = chip.ins.map((p) => ({ ...p, nets: many(p.width) }));
  const outNets = inside(chip, ins.map((p) => p.nets));

  const wireName = (net: number): string => {
    for (const [n, ns] of top!.signals) { const i = ns.indexOf(net); if (i >= 0) return ns.length > 1 ? `${n}[${i}]` : n; }
    return '';
  };
  const circle = (names: string[]) => new ChipError(`${names.length ? `The value of ${list([...new Set(names)].slice(0, 3).map((n) => `\`${n}\``))} goes` : 'Some wires go'} round in a circle: it would have to be known before it’s worked out. Only a flip-flop, \`Dff\`, may close a circle.`, chip.line);
  const root = (n: number): number => {
    let r = n;
    for (let hops = 0; alias[r] !== r; r = alias[r]!) if (++hops > alias.length) throw circle([wireName(n)].filter(Boolean));
    for (let k = n; alias[k] !== r && k !== r;) { const next = alias[k]!; alias[k] = r; k = next; }
    return r;
  };

  // Put the gates in an order in which each comes after what it needs.
  const driver = new Map<number, number>();
  const ops: { code: number[]; needs: number[]; gives: number[] }[] = [
    ...nand.map(([a, b, o]) => ({ code: [Op.Nand, root(a!), root(b!), o!], needs: [root(a!), root(b!)], gives: [o!] })),
    ...rams.map((r, k) => ({ code: [r.kind === 'Ram' ? Op.Ram : Op.Rom, k, 0, 0], needs: r.address.map(root), gives: r.out })),
  ];
  ops.forEach((op, i) => op.gives.forEach((n) => driver.set(n, i)));
  const order: number[] = [];
  const level = new Int32Array(alias.length);
  const left = ops.map((op) => new Set(op.needs.filter((n) => driver.has(n)).map((n) => driver.get(n)!)).size);
  const users: number[][] = ops.map(() => []);
  ops.forEach((op, i) => new Set(op.needs.filter((n) => driver.has(n)).map((n) => driver.get(n)!)).forEach((d) => users[d]!.push(i)));
  const ready = left.flatMap((n, i) => (n ? [] : [i]));
  while (ready.length) {
    const i = ready.pop()!;
    order.push(i);
    const deep = 1 + Math.max(0, ...ops[i]!.needs.map((n) => level[n]!));
    ops[i]!.gives.forEach((n) => { level[n] = deep; });
    for (const u of users[i]!) if (!--left[u]!) ready.push(u);
  }
  if (order.length < ops.length) {
    const stuck = new Set(ops.flatMap((op, i) => (left[i]! > 0 ? op.gives : [])));
    const names = [...top!.signals].filter(([n, ns]) => !chip.ins.some((p) => p.name === n) && ns.some((x) => stuck.has(root(x)))).map(([n]) => n);
    throw circle(names);
  }
  const ends = [...outNets.flat(), ...flops.map((f) => f[0]!), ...rams.flatMap((r) => [...r.in, r.load])].map(root);
  const roots = (ns: number[]) => ns.map(root);
  return new Circuit(
    chip.name, ins, chip.outs.map((p, i) => ({ ...p, nets: roots(outNets[i]!) })),
    top!.parts.map((p) => ({ ...p, nets: p.nets.map(roots) })), new Map([...top!.signals].map(([n, ns]) => [n, roots(ns)])), openOnce(chip),
    Int32Array.from(order.flatMap((i) => ops[i]!.code)), Int32Array.from(flops.flatMap(([d, q]) => [root(d!), q!])),
    rams.map((r) => ({ ...r, in: roots(r.in), load: root(r.load), address: roots(r.address) })),
    alias.length, nand.length, Math.max(0, ...ends.map((n) => level[n]!)),
  );
}

/** Reads chips written by the learner on top of a library, and builds one of them (the last, unless it's named). */
export function make(source: string, library: Library, name?: string): Circuit {
  const chips = parseChips(source);
  if (!chips.length) throw new ChipError('There’s no chip here yet. Begin with a line such as `chip And(a, b) -> out`.', 1);
  const all = new Map(library);
  for (const c of chips) {
    if (BASIC[c.name]) throw new ChipError(`\`${c.name}\` is one of the parts that everything is made of. Give your chip another name.`, c.line);
    if (chips.some((d) => d !== c && d.name === c.name)) throw new ChipError(`There are two chips called \`${c.name}\`.`, c.line);
    all.set(c.name, c);
  }
  const chip = name ? chips.find((c) => c.name === name) : chips[chips.length - 1];
  if (!chip) throw new ChipError(`There should be a chip called \`${name}\`.`, 1);
  return build(chip, all);
}
