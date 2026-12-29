import { SprigError, type At, type Expr, type Fn, type Program, type Stmt } from './read';

// Does what a tree says. This is what decides what a Sprig program means: everything that translates has to agree with it.

export type Value = number | boolean | Value[];
export interface Ran {
  out: string;
  screen: number[];
  /** How many times something was worked out or done. */
  steps: number;
  /** Why it stopped before its end. */
  error: SprigError | null;
}
/** What every way of running Sprig allows, so that they all agree on when to stop. */
export const DEEPEST = 1000;
export const ROOM = 20000;
/** So many characters are kept of what's printed. */
export const PAPER = 5000;
export const TROUBLE = {
  zero: 'This divides by nought.', deep: 'Too many calls are inside one another. Does it ever stop calling itself?', room: 'There’s no memory left for this list.',
  size: 'A list can’t have fewer than no places.', place: (i: number, n: number) => `There’s no place ${i} in a list of ${n}.`, long: 'It goes on and on. Does it ever end?',
};

export const wrap = (n: number): number => { const w = n & 0xffff; return w & 0x8000 ? w - 0x10000 : w; };
/** Division rounds down, as Python's does. */
export const over = (a: number, b: number): number => wrap(Math.floor(a / b));
export const rest = (a: number, b: number): number => wrap(a - b * Math.floor(a / b));
export const shown = (v: Value): string => (Array.isArray(v) ? `[${v.map(shown).join(', ')}]` : String(v));

class Back { constructor(readonly v: Value | null) {} }
interface Scope { names: Map<string, Value>; up: Scope | null }

export function run(p: Program, most = 2_000_000, key = 0): Ran {
  const r: Ran = { out: '', screen: Array(16).fill(0) as number[], steps: 0, error: null };
  const fns = new Map<string, Fn>(p.fns.map((f) => [f.name, f]));
  let deep = 0;
  let room = ROOM;
  const stop = (message: string, at: At): never => { throw new SprigError(message, at); };
  const tick = (at: At) => { if (++r.steps > most) stop(TROUBLE.long, at); };
  const where = (s: Scope, n: string, at: At): Map<string, Value> => {
    for (let x: Scope | null = s; x; x = x.up) if (x.names.has(n)) return x.names;
    return stop(`There’s no \`${n}\` here.`, at);
  };
  const num = (s: Scope, e: Expr) => value(s, e) as number;
  const make = (items: Value[], at: At) => { room -= items.length + 1; if (room < 0) stop(TROUBLE.room, at); return items; };
  const place = (l: Value, i: Value, at: At): [Value[], number] => { const [a, n] = [l as Value[], i as number]; if (n < 0 || n >= a.length) stop(TROUBLE.place(n, a.length), at); return [a, n]; };
  const value = (s: Scope, e: Expr): Value => {
    tick(e.at);
    switch (e.k) {
      case 'num': return e.n;
      case 'bool': return e.v;
      case 'text': return make(e.s.split('').map((c) => c.charCodeAt(0)), e.at);
      case 'name': return where(s, e.name, e.at).get(e.name)!;
      case 'list': return make(e.items.map((x) => value(s, x)), e.at);
      case 'un': return e.op === 'not' ? !value(s, e.a) : wrap(-num(s, e.a));
      case 'place': { const [a, i] = place(value(s, e.a), value(s, e.i), e.at); return a[i]!; }
      case 'call': return call(e.f, e.args.map((x) => value(s, x)), e.at) ?? 0;
      case 'bin': {
        if (e.op === 'and') return value(s, e.a) ? value(s, e.b) : false;
        if (e.op === 'or') return value(s, e.a) ? true : value(s, e.b);
        const a = num(s, e.a);
        const b = num(s, e.b);
        switch (e.op) {
          case '+': return wrap(a + b);
          case '-': return wrap(a - b);
          case '*': return wrap(a * b);
          case '/': case '%': if (b === 0) stop(TROUBLE.zero, e.at); return e.op === '/' ? over(a, b) : rest(a, b);
          case '==': return a === b;
          case '!=': return a !== b;
          case '<': return a < b;
          case '<=': return a <= b;
          case '>': return a > b;
          default: return a >= b;
        }
      }
    }
  };
  const say = (s: string) => { r.out = (r.out + s).slice(0, PAPER); };
  const light = (x: number, y: number, on: boolean) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) r.screen[y] = on ? r.screen[y]! | (0x8000 >> x) : r.screen[y]! & ~(0x8000 >> x); };
  const call = (f: string, args: Value[], at: At): Value | null => {
    switch (f) {
      case 'print': say(`${shown(args[0]!)}\n`); return null;
      case 'write': say((args[0] as number[]).map((c) => String.fromCharCode(c & 0xffff)).join('')); return null;
      case 'len': return (args[0] as Value[]).length;
      case 'list': if ((args[0] as number) < 0) stop(TROUBLE.size, at); return make(Array<Value>(args[0] as number).fill(args[1]!), at);
      case 'dot': light(args[0] as number, args[1] as number, true); return null;
      case 'undot': light(args[0] as number, args[1] as number, false); return null;
      case 'key': return key;
      default:
    }
    const fn = fns.get(f) ?? stop(`There’s no function \`${f}\`.`, at);
    if (++deep > DEEPEST) stop(TROUBLE.deep, at);
    try { body({ names: new Map(fn.params.map((n, i) => [n, args[i]!])), up: null }, fn.body); } catch (e) { if (!(e instanceof Back)) throw e; return e.v; } finally { deep--; }
    return null;
  };
  const body = (up: Scope | null, stmts: readonly Stmt[]) => { const s: Scope = { names: new Map(), up }; for (const x of stmts) step(s, x); };
  const step = (s: Scope, x: Stmt): void => {
    tick(x.at);
    switch (x.k) {
      case 'let': s.names.set(x.name, value(s, x.e)); break;
      case 'set': { const v = value(s, x.e); where(s, x.name, x.at).set(x.name, v); break; }
      case 'put': { const l = value(s, x.a); const i = value(s, x.i); const v = value(s, x.e); const [a, n] = place(l, i, x.at); a[n] = v; break; }
      case 'if': if (value(s, x.c)) body(s, x.yes); else if (x.no) body(s, x.no); break;
      case 'while': while (value(s, x.c)) body(s, x.body); break;
      case 'block': body(s, x.body); break;
      case 'return': throw new Back(x.e ? value(s, x.e) : null);
      case 'do': value(s, x.e);
    }
  };
  try { body(null, p.main); } catch (e) {
    if (e instanceof SprigError) r.error = e;
    else if (e instanceof RangeError) r.error = new SprigError(TROUBLE.deep, { line: 1, col: 1, len: 1 });
    else throw e;
  }
  return r;
}
