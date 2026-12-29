import type { At } from './read';
import { over, rest, wrap } from './run';
import type { Ins } from './stem';
import { nameOf, place, Writer, type Line } from './totwig';

// A second way down to Twig, for programs that should be fast. The stack goes away: every value gets a name (three
// addresses an instruction: two inputs, one result), what's known is worked out, what nobody needs is dropped, and the
// names share Twig's registers.

/** A name, or a number that's known. */
export type Arg = string | number;
export type Bin = 'add' | 'sub' | 'less' | 'same' | 'mul' | 'div' | 'rem';
export type Three = { at?: At } & (
  | { op: 'copy'; d: string; a: Arg } | { op: Bin; d: string; a: Arg; b: Arg } | { op: 'not'; d: string; a: Arg } | { op: 'len'; d: string; a: Arg } | { op: 'key'; d: string }
  | { op: 'jump'; to: string } | { op: 'jz' | 'jnz'; a: Arg; to: string } | { op: 'label'; name: string }
  | { op: 'call'; d: string; to: string; args: Arg[] } | { op: 'part'; d: string | null; name: string; args: Arg[] } | { op: 'make'; d: string; args: Arg[] }
  | { op: 'ret'; a: Arg } | { op: 'stop' });
export interface Body { name: string; params: string[]; code: Three[] }

/** Follows the stack on paper: the thing at height n is called t followed by n. */
export function toThree(code: readonly Ins[]): Body[] {
  const out: Body[] = [];
  let now: Body = { name: '', params: [], code: [] };
  let high = 0;
  /** Slots go by the name they have in the program, unless that wouldn't be clear. */
  let names: string[] = [];
  const slot = (k: number) => names[k] ?? `s${k}`;
  const heights = new Map<string, number>();
  let dead = false;
  for (const i of code) {
    const at = i.at;
    const add = (t: Three) => { now.code.push({ ...t, at }); };
    const pop = () => `t${--high}`;
    const push = () => `t${high++}`;
    if (i.op === 'fn') { const plain = (i.names ?? []).map((n) => n?.replace(/ end \d+$/, '_end') ?? null); names = Array.from({ length: i.inputs + i.slots }, (_, k) => { const n = plain[k]; return n && plain.indexOf(n) === plain.lastIndexOf(n) && !/^[st]\d+$|^tx$/.test(n) ? n : `s${k}`; }); now = { name: i.name, params: Array.from({ length: i.inputs }, (_, k) => slot(k)), code: [] }; out.push(now); high = 0; dead = false; heights.clear(); continue; }
    if (i.op === 'label') { if (dead) { if (!heights.has(i.name)) continue; dead = false; } high = heights.get(i.name) ?? high; heights.set(i.name, high); add({ op: 'label', name: i.name }); continue; }
    if (dead) continue;
    switch (i.op) {
      case 'push': add({ op: 'copy', d: push(), a: i.n }); break;
      case 'pop': pop(); break;
      case 'dup': add({ op: 'copy', d: push(), a: `t${high - 2}` }); break;
      case 'swap': add({ op: 'copy', d: 'tx', a: `t${high - 1}` }); add({ op: 'copy', d: `t${high - 1}`, a: `t${high - 2}` }); add({ op: 'copy', d: `t${high - 2}`, a: 'tx' }); break;
      case 'get': add({ op: 'copy', d: push(), a: slot(i.n) }); break;
      case 'set': add({ op: 'copy', d: slot(i.n), a: pop() }); break;
      case 'add': case 'sub': case 'less': case 'same': case 'mul': case 'div': case 'rem': { const b = pop(); const a = pop(); add({ op: i.op, d: push(), a, b }); break; }
      case 'not': case 'len': { const a = pop(); add({ op: i.op, d: push(), a }); break; }
      case 'key': add({ op: 'key', d: push() }); break;
      case 'jump': heights.set(i.to, high); add({ op: 'jump', to: i.to }); dead = true; break;
      case 'unless': { const a = pop(); heights.set(i.to, high); add({ op: 'jz', a, to: i.to }); break; }
      case 'call': { const fn = code.find((x) => x.op === 'fn' && x.name === i.to) as { inputs: number }; const args = Array.from({ length: fn.inputs }, pop).reverse(); add({ op: 'call', d: push(), to: i.to, args }); break; }
      case 'ret': add({ op: 'ret', a: pop() }); dead = true; break;
      case 'stop': add({ op: 'stop' }); dead = true; break;
      case 'make': { const args = Array.from({ length: i.n }, pop).reverse(); add({ op: 'make', d: push(), args }); break; }
      case 'list': case 'at': { const b = pop(); const a = pop(); add({ op: 'part', d: push(), name: i.op, args: [a, b] }); break; }
      case 'put': { const c = pop(); const b = pop(); const a = pop(); add({ op: 'part', d: null, name: 'put', args: [a, b, c] }); break; }
      case 'print': case 'truth': case 'write': add({ op: 'part', d: null, name: i.op, args: [pop()] }); break;
      case 'dot': case 'undot': { const b = pop(); const a = pop(); add({ op: 'part', d: null, name: i.op, args: [a, b] }); break; }
    }
  }
  return out;
}

export const uses = (t: Three): string[] => {
  const all: Arg[] = 'args' in t ? t.args : 'b' in t ? [t.a, t.b] : 'a' in t ? [t.a] : [];
  return [...new Set(all.filter((x): x is string => typeof x === 'string'))];
};
export const makes = (t: Three): string | null => ('d' in t ? t.d : null);
export function show(t: Three): string {
  const d = makes(t);
  const sign: Record<Bin, string> = { add: '+', sub: '-', less: '<', same: '==', mul: '*', div: '/', rem: '%' };
  switch (t.op) {
    case 'label': return `${t.name}:`;
    case 'copy': return `  ${d} = ${t.a}`;
    case 'not': case 'len': return `  ${d} = ${t.op} ${t.a}`;
    case 'key': return `  ${d} = key`;
    case 'jump': return `  jump ${t.to}`;
    case 'jz': case 'jnz': return `  ${t.op} ${t.a}, ${t.to}`;
    case 'call': return `  ${d} = ${t.to}(${t.args.join(', ')})`;
    case 'part': return `  ${d ? `${d} = ` : ''}${t.name}(${t.args.join(', ')})`;
    case 'make': return `  ${d} = [${t.args.join(', ')}]`;
    case 'ret': return `  return ${t.a}`;
    case 'stop': return '  stop';
    default: return `  ${d} = ${t.a} ${sign[t.op]} ${t.b}`;
  }
}

const SIGN: Record<string, Bin> = { '+': 'add', '-': 'sub', '<': 'less', '==': 'same', '*': 'mul', '/': 'div', '%': 'rem' };
/** Reads what `show` writes. Lines it can't read are named. */
export function readThree(text: string): { code: Three[]; bad: number[] } {
  const code: Three[] = [];
  const bad: number[] = [];
  const arg = (s: string): Arg => (/^-?\d+$/.test(s) ? Number(s) : s);
  const args = (s: string): Arg[] => (s.trim() ? s.split(',').map((x) => arg(x.trim())) : []);
  text.split('\n').forEach((raw, i) => {
    const s = raw.trim();
    const n = String.raw`([A-Za-z_]\w*|-?\d+)`;
    const m = (re: string) => new RegExp(`^${re}$`).exec(s);
    let x: RegExpExecArray | null;
    if (!s) return;
    if ((x = m('(\\w+):'))) code.push({ op: 'label', name: x[1]! });
    else if (s === 'stop') code.push({ op: 'stop' });
    else if ((x = m('jump (\\w+)'))) code.push({ op: 'jump', to: x[1]! });
    else if ((x = m(`(jz|jnz) ${n}, (\\w+)`))) code.push({ op: x[1] as 'jz', a: arg(x[2]!), to: x[3]! });
    else if ((x = m(`return ${n}`))) code.push({ op: 'ret', a: arg(x[1]!) });
    else if ((x = m('(\\w+) = key'))) code.push({ op: 'key', d: x[1]! });
    else if ((x = m(`(\\w+) = ${n}`))) code.push({ op: 'copy', d: x[1]!, a: arg(x[2]!) });
    else if ((x = m(`(\\w+) = (not|len) ${n}`))) code.push({ op: x[2] as 'not', d: x[1]!, a: arg(x[3]!) });
    else if ((x = m(`(\\w+) = ${n} (==|[-+*/%<]) ${n}`))) code.push({ op: SIGN[x[3]!]!, d: x[1]!, a: arg(x[2]!), b: arg(x[4]!) });
    else if ((x = m('(\\w+) = \\[(.*)\\]'))) code.push({ op: 'make', d: x[1]!, args: args(x[2]!) });
    else if ((x = m('(?:(\\w+) = )?(at|put|list|print|truth|write|dot|undot)\\((.*)\\)'))) code.push({ op: 'part', d: x[1] ?? null, name: x[2]!, args: args(x[3]!) });
    else if ((x = m('(\\w+) = (\\w+)\\((.*)\\)'))) code.push({ op: 'call', d: x[1]!, to: x[2]!, args: args(x[3]!) });
    else bad.push(i + 1);
  });
  return { code, bad };
}

/** Which names are still needed right after each instruction. */
export function needed(code: readonly Three[]): Set<string>[] {
  const after = code.map(() => new Set<string>());
  const where = new Map(code.flatMap((t, i) => (t.op === 'label' ? [[t.name, i] as const] : [])));
  const before = (i: number): Set<string> => {
    const t = code[i];
    if (!t) return new Set();
    const s = new Set(after[i]);
    const d = makes(t);
    if (d) s.delete(d);
    for (const u of uses(t)) s.add(u);
    return s;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (let i = code.length - 1; i >= 0; i--) {
      const t = code[i]!;
      const next = [...(t.op === 'jump' || t.op === 'ret' || t.op === 'stop' ? [] : [i + 1]), ...('to' in t && t.op !== 'call' ? [where.get(t.to)!] : [])];
      const size = after[i]!.size;
      for (const n of next) for (const x of before(n)) after[i]!.add(x);
      if (after[i]!.size !== size) changed = true;
    }
  }
  return after;
}

const known = (op: Bin, a: number, b: number): number | null => {
  switch (op) {
    case 'add': return wrap(a + b);
    case 'sub': return wrap(a - b);
    case 'mul': return wrap(a * b);
    case 'less': return a < b ? 1 : 0;
    case 'same': return a === b ? 1 : 0;
    default: return b === 0 ? null : op === 'div' ? over(a, b) : rest(a, b);
  }
};
/** Works out what's known, passes copies on, and drops what nobody needs, until nothing changes any more. */
export function better(code: readonly Three[]): Three[] {
  let now = [...code];
  for (let round = 0; round < 50; round++) {
    const was = now.map(show).join('\n');
    // What each name is a copy of, along a stretch without labels.
    let copies = new Map<string, Arg>();
    /** Where a name that's true or false came from, so that a jump can ask the other way round. */
    let nots = new Map<string, Arg>();
    const forget = (d: string) => { for (const m of [copies, nots]) { m.delete(d); for (const [k, v] of m) if (v === d) m.delete(k); } };
    now = now.flatMap((t0): Three[] => {
      const f = (a: Arg): Arg => (typeof a === 'string' ? copies.get(a) ?? a : a);
      let t: Three = 'args' in t0 ? { ...t0, args: t0.args.map(f) } : 'b' in t0 ? { ...t0, a: f(t0.a), b: f(t0.b) } : 'a' in t0 ? { ...t0, a: f(t0.a) } : t0;
      if (t.op === 'label') { copies = new Map(); nots = new Map(); return [t]; }
      if ('b' in t) {
        const { a, b, d, at } = t;
        const [m, n] = [typeof a === 'number', typeof b === 'number'];
        const k = m && n ? known(t.op, a as number, b as number) : null;
        if (k !== null) t = { op: 'copy', d, a: k, at };
        else if ((b === 0 && (t.op === 'add' || t.op === 'sub')) || (b === 1 && (t.op === 'mul' || t.op === 'div'))) t = { op: 'copy', d, a, at };
        else if ((a === 0 && t.op === 'add') || (a === 1 && t.op === 'mul')) t = { op: 'copy', d, a: b, at };
        else if (t.op === 'mul' && (a === 0 || b === 0)) t = { op: 'copy', d, a: 0, at };
        else if (t.op === 'mul' && b === 2) t = { op: 'add', d, a, b: a, at };
        else if (t.op === 'mul' && a === 2) t = { op: 'add', d, a: b, b, at };
      }
      if (t.op === 'not' && typeof t.a === 'number') t = { op: 'copy', d: t.d, a: t.a === 0 ? 1 : 0, at: t.at };
      if (t.op === 'jz' || t.op === 'jnz') {
        const from = nots.get(String(t.a));
        if (from !== undefined) t = { ...t, op: t.op === 'jz' ? 'jnz' : 'jz', a: from };
        if (typeof t.a === 'number') return (t.a === 0) === (t.op === 'jz') ? [{ op: 'jump', to: t.to, at: t.at }] : [];
        return [t];
      }
      const d = makes(t);
      if (d) {
        if (t.op === 'copy' && t.a === d) return [];
        forget(d);
        if (t.op === 'copy') copies.set(d, t.a);
        if (t.op === 'not' && t.a !== d) nots.set(d, t.a);
      }
      return [t];
    });
    now = tidy(now);
    const after = needed(now);
    const free = new Set(['copy', 'add', 'sub', 'mul', 'less', 'same', 'not', 'len', 'key']);
    now = now.filter((t, i) => { const d = makes(t); return !(d && free.has(t.op) && !after[i]!.has(d)); });
    now = straight(now);
    if (now.map(show).join('\n') === was) break;
  }
  return now;
}
/** Drops what's never reached, jumps to the next line, and labels that nobody goes to. */
function tidy(code: readonly Three[]): Three[] {
  let dead = false;
  const out = code.filter((t) => { if (t.op === 'label') dead = false; const keep = !dead; if (t.op === 'jump' || t.op === 'ret' || t.op === 'stop') dead = true; return keep; });
  const some = out.filter((t, i) => { if (t.op !== 'jump' && t.op !== 'jz' && t.op !== 'jnz') return true; for (let k = i + 1; out[k]?.op === 'label'; k++) if ((out[k] as { name: string }).name === t.to) return false; return true; });
  const wanted = new Set(some.flatMap((t) => ('to' in t && t.op !== 'call' ? [t.to] : [])));
  return some.filter((t) => t.op !== 'label' || wanted.has(t.name));
}
/** `t = a + b` followed by `x = t`, with t not needed again, becomes `x = a + b`. */
function straight(code: readonly Three[]): Three[] {
  const after = needed(code);
  const out: Three[] = [];
  for (let i = 0; i < code.length; i++) {
    const t = code[i]!;
    const next = code[i + 1];
    const d = makes(t);
    if (d && next?.op === 'copy' && next.a === d && next.d !== d && !after[i + 1]!.has(d)) { out.push({ ...t, d: next.d } as Three); i++; } else out.push(t);
  }
  return out;
}

/** The registers that names may live in. r5 and r7 are for moving things about, r6 is the stack's end. */
export const COLOURS = ['r1', 'r2', 'r3', 'r4'] as const;
/** Which names are needed at the same time, and so can't share a register. */
export function clashes(code: readonly Three[], params: readonly string[] = []): Map<string, Set<string>> {
  const after = needed(code);
  const g = new Map<string, Set<string>>();
  const node = (x: string) => { if (!g.has(x)) g.set(x, new Set()); return g.get(x)!; };
  const join = (x: string, y: string) => { if (x !== y) { node(x).add(y); node(y).add(x); } };
  params.forEach((p) => { node(p); params.forEach((q) => join(p, q)); });
  // At the very start the names needed there are needed together, and with every input.
  code.forEach((t, i) => {
    uses(t).forEach(node);
    const d = makes(t);
    if (!d) return;
    node(d);
    for (const x of after[i]!) if (!(t.op === 'copy' && t.a === x)) join(d, x);
  });
  return g;
}
/** Shares the registers out. Names that get none live in memory (null). Those used most go last, so that they're sure of one. */
export function share(code: readonly Three[], params: readonly string[], colours: readonly string[] = COLOURS): Map<string, string | null> {
  const g = clashes(code, params);
  const weight = new Map<string, number>();
  let deep = 0;
  const loops = new Set(code.flatMap((t, i) => ('to' in t && t.op !== 'call' && code.findIndex((x) => x.op === 'label' && x.name === t.to) < i ? [t.to] : [])));
  const ends = new Map<string, number>();
  code.forEach((t, i) => { if ('to' in t && loops.has(t.to)) ends.set(t.to, i); });
  code.forEach((t, i) => {
    if (t.op === 'label' && loops.has(t.name)) deep++;
    for (const x of [...uses(t), makes(t)]) if (x) weight.set(x, (weight.get(x) ?? 0) + 10 ** Math.min(deep, 4));
    if ('to' in t && ends.get(t.to) === i) deep--;
  });
  const left = new Map([...g].map(([k, v]) => [k, new Set(v)]));
  const order: string[] = [];
  while (left.size) {
    const easy = [...left].filter(([, v]) => v.size < colours.length);
    const pick = (easy.length ? easy.reduce((a, b) => ((weight.get(b[0]) ?? 0) < (weight.get(a[0]) ?? 0) ? b : a)) : [...left].reduce((a, b) => ((weight.get(b[0]) ?? 0) / b[1].size < (weight.get(a[0]) ?? 0) / a[1].size ? b : a)))[0];
    order.push(pick);
    for (const x of left.get(pick)!) left.get(x)?.delete(pick);
    left.delete(pick);
  }
  const out = new Map<string, string | null>();
  for (const x of order.reverse()) {
    const taken = new Set([...g.get(x)!].map((y) => out.get(y)));
    // A name that's copied from another, or into it, had best get the same register.
    const liked = code.flatMap((t) => (t.op === 'copy' && t.d === x && typeof t.a === 'string' ? [out.get(t.a)] : t.op === 'copy' && t.a === x ? [out.get(t.d)] : 'args' in t && t.args.includes(x) ? [colours[t.args.indexOf(x)]] : 'd' in t && t.d === x && (t.op === 'call' || t.op === 'part') ? [colours[0]] : []));
    out.set(x, liked.find((c) => c && !taken.has(c)) ?? colours.find((c) => !taken.has(c)) ?? null);
  }
  return out;
}

type Spot = string | number | { n: number };
/** The whole way: from Stem's instructions to fast ones for Twig. */
export function toFastTwig(code: readonly Ins[]): Line[] {
  const w = new Writer();
  w.begin();
  let near = 0;
  for (const b of toThree(code)) {
    const body = better(b.code);
    const after = needed(body);
    const spot = share(body, b.params);
    const main = b.name === 'main';
    const calls = body.some((t) => t.op === 'call' || t.op === 'part' || t.op === 'make' || t.op === 'mul' || t.op === 'div' || t.op === 'rem');
    // Every name that ever has to go to memory gets a place in the function's frame. The first place is for the way back.
    const homes = new Map<string, number>();
    const home = (x: string) => { if (!homes.has(x)) homes.set(x, homes.size + 1); return homes.get(x)!; };
    for (const [x, r] of spot) if (r === null) home(x);
    body.forEach((t, i) => { if (busy(t)) for (const x of after[i]!) if (x !== makes(t) && spot.get(x)) home(x); });
    const size = homes.size + 1;
    // A function that calls nothing and keeps everything in registers needs no frame, unless r7, its way back, gets used.
    const start = w.lines.length;
    write(calls || homes.size > 0 || main);
    if (w.lines.length - start > 200 || w.lines.slice(start).some((l) => l.args[0] === 'r7' && l.op !== 'store' && l.op !== 'jump')) if (!calls && !homes.size && !main) { w.lines.length = start; write(true); }
    function write(frame: boolean): void {
    const mem = (op: 'load' | 'store', r: string, n: number) => w.mem(op, r, 'r6', n - size, op === 'load' ? r : 'r7');
    const where = (a: Arg): Spot => (typeof a === 'number' ? { n: a } : spot.get(a) ?? homes.get(a)!);
    /** The value in some register: its own, or the spare one after loading. */
    const reg = (a: Arg, spare: string): string => {
      const s = where(a);
      if (typeof s === 'string') return s;
      if (typeof s === 'number') mem('load', spare, s);
      else if (s.n === 0) return 'r0';
      else w.num(spare, s.n);
      return spare;
    };
    /** Writes a result to where its name lives. */
    const into = (d: string, f: (r: string) => void) => { const s = where(d); if (typeof s === 'string') f(s); else { f('r5'); mem('store', 'r5', s as number); } };
    const load = (to: string, s: Spot) => { if (typeof s === 'string') { if (s !== to) w.op('copy', to, s); } else if (typeof s === 'number') mem('load', to, s); else w.num(to, s.n); };
    /** Moves several values to several places at once: none may be overwritten while it's still needed. */
    const move = (moves: { to: string | number; from: Spot }[]) => {
      const m = moves.filter((x) => x.to !== x.from);
      while (m.length) {
        let k = m.findIndex((x) => !m.some((y) => y !== x && y.from === x.to));
        if (k < 0) {
          // They go round in a circle. One steps aside.
          const aside = m[0]!.from as string;
          w.op('copy', 'r5', aside);
          for (const x of m) if (x.from === aside) x.from = 'r5';
          k = m.findIndex((x) => !m.some((y) => y !== x && y.from === x.to));
        }
        const { to, from } = m.splice(k, 1)[0]!;
        if (typeof to === 'string') load(to, from);
        else { const r = typeof from === 'string' ? from : 'r7'; if (r === 'r7') { if (typeof from === 'number') w.mem('load', 'r7', 'r6', from - size, 'r7'); else w.num('r7', (from as { n: number }).n); } if (to - size >= -32) w.op('store', r, place('r6', to - size)); else { w.op('store', r, '[r0 + 12]'); w.op('load', 'r5', '[r0 + 12]'); w.mem('store', 'r5', 'r6', to - size, 'r7'); } }
      }
    };
    /** Around something that may overwrite every register: put aside what's still needed, do it, fetch it again. */
    const around = (t: Three, i: number, args: readonly Arg[], what: () => void, result = 'r1') => {
      const keep = [...after[i]!].filter((x) => x !== makes(t) && spot.get(x));
      for (const x of keep) mem('store', spot.get(x)!, homes.get(x)!);
      move(args.slice(0, 4).map((a, k) => ({ to: COLOURS[k]!, from: where(a) })));
      what();
      const d = makes(t);
      if (d && after[i]!.has(d)) { const s = where(d); if (typeof s === 'string') { if (s !== result) w.op('copy', s, result); } else mem('store', result, s as number); }
      for (const x of keep) mem('load', spot.get(x)!, homes.get(x)!);
    };
    w.at = body[0]?.at;
    w.label(nameOf(b.name));
    if (frame) {
      if (!main) {
        w.need('bad_deep');
        w.op('load', 'r5', '[r0 + 8]'); w.op('less', 'r5', 'r5', 'r6'); w.op('jnz', 'r5', 'bad_deep');
        w.op('store', 'r7', '[r6]');
      }
      w.plus('r6', 'r6', size, 'r5');
    }
    move(b.params.slice(0, 4).flatMap((p, k) => (spot.has(p) ? [{ to: where(p) as string | number, from: COLOURS[k]! }] : [])));
    b.params.slice(4).forEach((p, k) => { if (spot.has(p)) into(p, (r) => w.op('load', r, `[r0 + ${EXTRA + k}]`)); });
    body.forEach((t, i) => {
      w.at = t.at;
      switch (t.op) {
        case 'label': w.label(t.name); break;
        case 'copy': { const d = where(t.d); if (typeof d === 'string') load(d, where(t.a)); else mem('store', reg(t.a, 'r5'), d as number); break; }
        case 'add': case 'sub': {
          const n = typeof t.b === 'number' ? (t.op === 'add' ? t.b : -t.b) : typeof t.a === 'number' && t.op === 'add' ? t.a : null;
          if (n !== null && n >= -32 && n <= 31) { const a = reg(typeof t.b === 'number' ? t.a : t.b, 'r7'); into(t.d, (r) => w.op('addi', r, a, n)); break; }
          const a = reg(t.a, 'r7'); const c = reg(t.b, 'r5'); into(t.d, (r) => w.op(t.op, r, a, c)); break;
        }
        case 'less': { const a = reg(t.a, 'r7'); const c = reg(t.b, 'r5'); into(t.d, (r) => w.op('less', r, a, c)); break; }
        case 'same': case 'not': {
          let a = reg(t.a, 'r7');
          if (t.op === 'same' && t.b !== 0) { const c = reg(t.b, 'r5'); w.op('xor', 'r7', a, c); a = 'r7'; } else if (a !== 'r7') { w.op('copy', 'r7', a); a = 'r7'; }
          into(t.d, (r) => { w.op('set', r, 1); w.op('jz', a, `is${++near}`); w.op('set', r, 0); w.label(`is${near}`); });
          break;
        }
        case 'len': { const a = reg(t.a, 'r7'); into(t.d, (r) => w.op('load', r, `[${a}]`)); break; }
        case 'key': into(t.d, (r) => w.op('load', r, '[r0 - 1]')); break;
        case 'jump': w.op('jz', 'r0', t.to); break;
        case 'jz': case 'jnz': w.op(t.op, reg(t.a, 'r5'), t.to); break;
        case 'mul': around(t, i, [t.a, t.b], () => w.part('mul', 'r7')); break;
        case 'div': around(t, i, [t.a, t.b], () => w.part('div', 'r7')); break;
        case 'rem': around(t, i, [t.a, t.b], () => w.part('div', 'r7'), 'r2'); break;
        case 'part': around(t, i, t.args, () => w.part(t.name, 'r7')); break;
        case 'call':
          around(t, i, [], () => {
            t.args.slice(4).forEach((a, k) => { w.op('store', reg(a, 'r5'), `[r0 + ${EXTRA + k}]`); });
            move(t.args.slice(0, 4).map((a, k) => ({ to: COLOURS[k]!, from: where(a) })));
            w.call(nameOf(t.to), 'r7');
          });
          break;
        case 'make': {
          // The things first go where the running program keeps such things, one after another onto the stack's end.
          around(t, i, [], () => {
            t.args.forEach((a, k) => { const r = reg(a, 'r5'); if (k <= 31) w.op('store', r, place('r6', k)); else { w.op('store', r, '[r0 + 12]'); w.num('r7', k); w.op('add', 'r7', 'r7', 'r6'); w.op('load', 'r5', '[r0 + 12]'); w.op('store', 'r5', '[r7]'); } });
            w.plus('r6', 'r6', t.args.length, 'r7');
            w.num('r1', t.args.length);
            w.part('make', 'r7');
          });
          break;
        }
        case 'ret':
          load('r1', where(t.a));
          if (frame) { w.plus('r6', 'r6', -size, 'r5'); w.op('load', 'r7', '[r6]'); }
          w.op('jump', 'r7');
          break;
        case 'stop': w.op('jz', 'r0', 0);
      }
    });
    }
  }
  return w.finish();
}
const busy = (t: Three): boolean => ['call', 'part', 'make', 'mul', 'div', 'rem'].includes(t.op);
/** Where the fifth input and those after it are handed over. */
const EXTRA = 16;
