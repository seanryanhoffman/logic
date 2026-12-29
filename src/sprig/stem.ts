import type { Checked } from './check';
import { SprigError, type At, type Expr, type Program, type Stmt } from './read';
import { DEEPEST, over, PAPER, rest, ROOM, shown, TROUBLE, wrap, type Value } from './run';

// Stem, a machine that has no registers, only a stack. Its instructions take what they need from the top and put back
// what they make. Sprig is translated into it first, and from there into Twig's instructions (totwig.ts).

/** What each instruction is written with, what it takes from the stack (top last) and what it puts there. */
export const STEM = {
  push: { with: 'number', takes: '', gives: 'number' }, pop: { with: '', takes: 'x', gives: '' }, dup: { with: '', takes: 'x', gives: 'x x' }, swap: { with: '', takes: 'x y', gives: 'y x' },
  get: { with: 'slot', takes: '', gives: 'x' }, set: { with: 'slot', takes: 'x', gives: '' },
  add: { with: '', takes: 'a b', gives: 'a+b' }, sub: { with: '', takes: 'a b', gives: 'a-b' }, mul: { with: '', takes: 'a b', gives: 'a*b' }, div: { with: '', takes: 'a b', gives: 'a/b' }, rem: { with: '', takes: 'a b', gives: 'a%b' },
  less: { with: '', takes: 'a b', gives: 'a<b' }, same: { with: '', takes: 'a b', gives: 'a==b' }, not: { with: '', takes: 'a', gives: 'not a' },
  jump: { with: 'label', takes: '', gives: '' }, unless: { with: 'label', takes: 'c', gives: '' }, call: { with: 'function', takes: 'inputs', gives: 'result' }, ret: { with: '', takes: 'result', gives: '' }, stop: { with: '', takes: '', gives: '' },
  make: { with: 'number', takes: 'things', gives: 'list' }, list: { with: '', takes: 'n v', gives: 'list' }, at: { with: '', takes: 'list i', gives: 'x' }, put: { with: '', takes: 'list i x', gives: '' }, len: { with: '', takes: 'list', gives: 'n' },
  print: { with: '', takes: 'n', gives: '' }, truth: { with: '', takes: 'b', gives: '' }, write: { with: '', takes: 'list', gives: '' }, dot: { with: '', takes: 'x y', gives: '' }, undot: { with: '', takes: 'x y', gives: '' }, key: { with: '', takes: '', gives: 'n' },
} as const;
export type StemOp = keyof typeof STEM;
export type Ins = { at?: At } & (
  | { op: 'fn'; name: string; inputs: number; slots: number; /** What stands in each slot; null if it's not always the same. */ names?: (string | null)[] } | { op: 'label'; name: string }
  | { op: 'push' | 'get' | 'set' | 'make'; n: number } | { op: 'jump' | 'unless' | 'call'; to: string }
  | { op: Exclude<StemOp, 'push' | 'get' | 'set' | 'make' | 'jump' | 'unless' | 'call'> });

/** Translates a checked program. */
export function toStem(p: Program, prints: Checked['prints']): Ins[] {
  const out: Ins[] = [];
  let labels = 0;
  const label = (what: string) => `${what}${++labels}`;
  function fn(name: string, params: readonly string[], body: readonly Stmt[], end: Ins[]): void {
    const called: (string | null)[] = [...params];
    const head: Ins = { op: 'fn', name, inputs: params.length, slots: 0, names: called };
    out.push(head);
    const scopes: Map<string, number>[] = [new Map(params.map((n, i) => [n, i]))];
    let used = params.length;
    const slot = (n: string): number => { for (const s of scopes) if (s.has(n)) return s.get(n)!; throw new Error(`no ${n}`); };
    const emit = (i: Ins, at: At) => out.push({ ...i, at });
    const binary: Record<string, Exclude<StemOp, 'push' | 'get' | 'set' | 'make' | 'jump' | 'unless' | 'call'>[]> = { '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], '%': ['rem'], '==': ['same'], '!=': ['same', 'not'], '<': ['less'], '>=': ['less', 'not'], '>': ['swap', 'less'], '<=': ['swap', 'less', 'not'] };
    const expr = (e: Expr): void => {
      const at = e.at;
      switch (e.k) {
        case 'num': emit({ op: 'push', n: e.n }, at); break;
        case 'bool': emit({ op: 'push', n: e.v ? 1 : 0 }, at); break;
        case 'text': for (const c of e.s.split('')) emit({ op: 'push', n: c.charCodeAt(0) }, at); emit({ op: 'make', n: e.s.length }, at); break;
        case 'name': emit({ op: 'get', n: slot(e.name) }, at); break;
        case 'list': e.items.forEach(expr); emit({ op: 'make', n: e.items.length }, at); break;
        case 'un':
          if (e.op === 'not') { expr(e.a); emit({ op: 'not' }, at); } else { emit({ op: 'push', n: 0 }, at); expr(e.a); emit({ op: 'sub' }, at); }
          break;
        case 'place': expr(e.a); expr(e.i); emit({ op: 'at' }, at); break;
        case 'bin': {
          expr(e.a);
          if (e.op === 'and' || e.op === 'or') {
            const end = label(e.op);
            emit({ op: 'dup' }, at);
            if (e.op === 'or') emit({ op: 'not' }, at);
            emit({ op: 'unless', to: end }, at);
            emit({ op: 'pop' }, at);
            expr(e.b);
            emit({ op: 'label', name: end }, at);
          } else { expr(e.b); for (const op of binary[e.op]!) emit({ op }, at); }
          break;
        }
        case 'call':
          e.args.forEach(expr);
          if (['len', 'list', 'write', 'dot', 'undot', 'key'].includes(e.f)) emit({ op: e.f as 'len' }, at);
          else if (e.f === 'print') emit({ op: prints.get(e) === 'bool' ? 'truth' : 'print' }, at);
          else emit({ op: 'call', to: e.f }, at);
      }
    };
    const block = (stmts: readonly Stmt[]) => { const before = used; scopes.unshift(new Map()); stmts.forEach(stmt); scopes.shift(); used = before; };
    const stmt = (s: Stmt): void => {
      const at = s.at;
      switch (s.k) {
        case 'let': expr(s.e); scopes[0]!.set(s.name, used); called[used] = called[used] === undefined || called[used] === s.name ? s.name : null; emit({ op: 'set', n: used++ }, at); head.slots = Math.max(head.slots, used - params.length); break;
        case 'set': expr(s.e); emit({ op: 'set', n: slot(s.name) }, at); break;
        case 'put': expr(s.a); expr(s.i); expr(s.e); emit({ op: 'put' }, at); break;
        case 'if': {
          const no = label('else');
          expr(s.c);
          emit({ op: 'unless', to: no }, at);
          block(s.yes);
          if (s.no?.length) { const end = label('end'); emit({ op: 'jump', to: end }, at); emit({ op: 'label', name: no }, at); block(s.no); emit({ op: 'label', name: end }, at); } else emit({ op: 'label', name: no }, at);
          break;
        }
        case 'while': {
          const [again, end] = [label('again'), label('end')];
          emit({ op: 'label', name: again }, at);
          expr(s.c);
          emit({ op: 'unless', to: end }, at);
          block(s.body);
          emit({ op: 'jump', to: again }, at);
          emit({ op: 'label', name: end }, at);
          break;
        }
        case 'block': block(s.body); break;
        case 'return': if (s.e) expr(s.e); else emit({ op: 'push', n: 0 }, at); emit({ op: 'ret' }, at); break;
        case 'do': {
          expr(s.e);
          const f = s.e.k === 'call' ? s.e.f : '';
          if (!['print', 'write', 'dot', 'undot'].includes(f)) emit({ op: 'pop' }, at);
        }
      }
    };
    block(body);
    out.push(...end);
  }
  fn('main', [], p.main, [{ op: 'stop' }]);
  for (const f of p.fns) fn(f.name, f.params, f.body, [{ op: 'push', n: 0 }, { op: 'ret' }]);
  return out;
}

export function stemText(code: readonly Ins[]): string {
  return code.map((i) => (i.op === 'fn' ? `fn ${i.name} ${i.inputs} ${i.slots}` : i.op === 'label' ? `${i.name}:` : `  ${i.op}${'n' in i ? ` ${i.n}` : 'to' in i ? ` ${i.to}` : ''}`)).join('\n');
}

/** Reads instructions as a person writes them. Without a line with `fn` it's `main` with as many slots as are used. */
export function readStem(text: string): { code: Ins[]; errors: SprigError[] } {
  const code: Ins[] = [];
  const errors: SprigError[] = [];
  let most = -1;
  text.split('\n').forEach((raw, k) => {
    const s = raw.replace(/(\/\/|#).*$/, '').trim();
    if (!s) return;
    const at: At = { line: k + 1, col: raw.indexOf(s) + 1, len: s.length };
    const bad = (m: string) => { errors.push(new SprigError(m, at)); };
    const [word, ...args] = s.split(/\s+/) as [string, ...string[]];
    if (/^\w+:$/.test(word)) { if (args.length) bad('A label stands alone in its line.'); code.push({ op: 'label', name: word.slice(0, -1), at }); return; }
    if (word === 'fn') {
      const m = /^fn (\w+) (\d+) (\d+)$/.exec(s.replace(/\s+/g, ' '));
      if (!m) bad('A function begins like this: `fn name 2 1`, with the number of inputs and of further slots.');
      else code.push({ op: 'fn', name: m[1]!, inputs: Number(m[2]), slots: Number(m[3]), at });
      return;
    }
    if (!Object.hasOwn(STEM, word)) { bad(`There’s no instruction \`${word}\`.`); return; }
    const needs = STEM[word as StemOp].with;
    if (args.length !== (needs ? 1 : 0)) { bad(needs ? `Behind \`${word}\` stands one ${needs}.` : `Nothing stands behind \`${word}\`.`); return; }
    if (needs === 'number' || needs === 'slot') {
      if (!/^-?\d+$/.test(args[0]!) || Math.abs(Number(args[0])) > 32767 || (word !== 'push' && Number(args[0]) < 0)) { bad(`\`${args[0]}\` can’t stand here. It has to be a number${word === 'push' ? '' : ' from 0 on'}.`); return; }
      if (needs === 'slot') most = Math.max(most, Number(args[0]));
      code.push({ op: word as 'push', n: Number(args[0]), at });
    } else if (needs) code.push({ op: word as 'jump', to: args[0]!, at });
    else code.push({ op: word as 'add', at });
  });
  if (code[0]?.op !== 'fn') code.unshift({ op: 'fn', name: 'main', inputs: 0, slots: most + 1 });
  const has = new Set<string>();
  for (const i of code) if (i.op === 'fn' || i.op === 'label') { { if (has.has(i.name)) errors.push(new SprigError(`\`${i.name}\` is there twice.`, i.at!)); has.add(i.name); } }
  for (const i of code) if ('to' in i && !code.some((x) => (i.op === 'call' ? x.op === 'fn' && x.name === i.to : x.op === 'label' && x.name === i.to))) errors.push(new SprigError(`There’s no ${i.op === 'call' ? 'function' : 'label'} \`${i.to}\`.`, i.at!));
  return { code, errors };
}

interface Frame { back: number; slots: Value[]; base: number }
/** The machine. */
export class Stem {
  readonly stack: Value[] = [];
  readonly frames: Frame[] = [];
  pc = 0;
  steps = 0;
  out = '';
  readonly screen: number[] = Array(16).fill(0) as number[];
  error: SprigError | null = null;
  halted = false;
  private room = ROOM;
  private readonly where = new Map<string, number>();
  constructor(readonly code: readonly Ins[], readonly key = 0) {
    code.forEach((i, n) => { if (i.op === 'fn' || i.op === 'label') this.where.set(`${i.op} ${i.name}`, n); });
    const main = code[0];
    this.frames.push({ back: -1, slots: Array<Value>(main?.op === 'fn' ? main.inputs + main.slots : 0).fill(0), base: 0 });
    this.skip();
  }
  /** Labels and the first lines of functions do nothing. */
  private skip(): void { while (this.code[this.pc]?.op === 'label' || (this.code[this.pc]?.op === 'fn' && this.pc === 0)) this.pc++; if (this.pc >= this.code.length) this.halted = true; }
  private fail(message: string): never { throw new SprigError(message, this.code[this.pc]?.at ?? { line: 1, col: 1, len: 1 }); }
  private pop(): Value { if (this.stack.length <= this.frames.at(-1)!.base) this.fail('There’s nothing on the stack that this could take.'); return this.stack.pop()!; }
  private num(): number { const v = this.pop(); if (typeof v !== 'number') this.fail('Here a number is needed, and a list is on the stack.'); return v as number; }
  private items(): Value[] { const v = this.pop(); if (!Array.isArray(v)) this.fail('Here a list is needed, and a number is on the stack.'); return v as Value[]; }
  private take(n: number): Value[] { const v: Value[] = []; for (let i = 0; i < n; i++) v.unshift(this.pop()); return v; }
  private fresh(items: Value[]): Value[] { this.room -= items.length + 1; if (this.room < 0) this.fail(TROUBLE.room); return items; }

  private say(s: string): void { this.out = (this.out + s).slice(0, PAPER); }

  step(): void {
    if (this.halted) return;
    this.steps++;
    try { this.go(this.code[this.pc]!); this.skip(); } catch (e) { if (!(e instanceof SprigError)) throw e; this.error = e; this.halted = true; }
  }
  private go(i: Ins): void {
    const { stack } = this;
    const push = (v: Value) => { stack.push(v); };
    const f = this.frames.at(-1)!;
    let next = this.pc + 1;
    const two = (g: (a: number, b: number) => number) => { const b = this.num(); const a = this.num(); push(g(a, b)); };
    switch (i.op) {
      case 'push': push(i.n); break;
      case 'pop': this.pop(); break;
      case 'dup': { const v = this.pop(); push(v); push(v); break; }
      case 'swap': { const b = this.pop(); const a = this.pop(); push(b); push(a); break; }
      case 'get': if (i.n >= f.slots.length) this.fail(`This function has no slot ${i.n}.`); push(f.slots[i.n]!); break;
      case 'set': if (i.n >= f.slots.length) this.fail(`This function has no slot ${i.n}.`); f.slots[i.n] = this.pop(); break;
      case 'add': two((a, b) => wrap(a + b)); break;
      case 'sub': two((a, b) => wrap(a - b)); break;
      case 'mul': two((a, b) => wrap(a * b)); break;
      case 'div': case 'rem': two((a, b) => { if (b === 0) this.fail(TROUBLE.zero); return i.op === 'div' ? over(a, b) : rest(a, b); }); break;
      case 'less': two((a, b) => (a < b ? 1 : 0)); break;
      case 'same': two((a, b) => (a === b ? 1 : 0)); break;
      case 'not': push(this.num() === 0 ? 1 : 0); break;
      case 'jump': next = this.where.get(`label ${i.to}`)!; break;
      case 'unless': if (this.num() === 0) next = this.where.get(`label ${i.to}`)!; break;
      case 'call': {
        const to = this.where.get(`fn ${i.to}`)!;
        const fn = this.code[to] as { inputs: number; slots: number };
        if (this.frames.length > DEEPEST) this.fail(TROUBLE.deep);
        const args = this.take(fn.inputs);
        this.frames.push({ back: next, slots: [...args, ...Array<Value>(fn.slots).fill(0)], base: stack.length });
        next = to + 1;
        break;
      }
      case 'ret': {
        const v = this.pop();
        if (this.frames.length === 1) this.fail('`ret` goes back to where the function was called, and nobody called `main`.');
        stack.length = f.base;
        this.frames.pop();
        push(v);
        next = f.back;
        break;
      }
      case 'fn': this.fail('It has run past the end of a function. There’s a `ret` or `stop` missing.'); break;
      case 'stop': this.halted = true; break;
      case 'make': push(this.fresh(this.take(i.n))); break;
      case 'list': { const v = this.pop(); const n = this.num(); if (n < 0) this.fail(TROUBLE.size); push(this.fresh(Array<Value>(n).fill(v))); break; }
      case 'at': case 'put': {
        const v = i.op === 'put' ? this.pop() : 0;
        const n = this.num();
        const l = this.items();
        if (n < 0 || n >= l.length) this.fail(TROUBLE.place(n, l.length));
        if (i.op === 'put') l[n] = v; else push(l[n]!);
        break;
      }
      case 'len': push(this.items().length); break;
      case 'print': this.say(`${shown(this.num())}\n`); break;
      case 'truth': this.say(this.num() ? 'true\n' : 'false\n'); break;
      case 'write': this.say(this.items().map((c) => String.fromCharCode((c as number) & 0xffff)).join('')); break;
      case 'dot': case 'undot': { const y = this.num(); const x = this.num(); if (x >= 0 && x < 16 && y >= 0 && y < 16) this.screen[y] = i.op === 'dot' ? this.screen[y]! | (0x8000 >> x) : this.screen[y]! & ~(0x8000 >> x); break; }
      case 'key': push(this.key); break;
      case 'label':
    }
    this.pc = next;
  }
  run(most: number): this {
    for (let n = 0; n < most && !this.halted; n++) this.step();
    if (!this.halted) { this.error = new SprigError(TROUBLE.long, this.code[this.pc]?.at ?? { line: 1, col: 1, len: 1 }); this.halted = true; }
    return this;
  }
}
