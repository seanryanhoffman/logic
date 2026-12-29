// Threads in a small C-like language, run one step at a time in every order there is. One step is one look at shared
// memory or one change of it: `n = n + 1` on a shared n is two steps, a read and a write, as on a real processor.
// Names in `shared` are shared; every other name belongs to its thread.

export type Shared = Record<string, number | number[] | 'lock' | 'cond' | { sem: number }>;
export interface Setup {
  shared: Shared;
  /** Each thread's lines. */
  threads: Record<string, string[]>;
}

type Expr =
  | { k: 'num'; v: number } | { k: 'name'; n: string } | { k: 'at'; n: string; i: Expr }
  | { k: 'un'; op: string; a: Expr } | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'xchg'; to: Target; b: Expr } | { k: 'cas'; to: Target; a: Expr; b: Expr } | { k: 'add'; to: Target; b: Expr };
type Target = { n: string; i?: Expr };
type Op =
  | { k: 'set'; to: Target; e: Expr } | { k: 'do'; e: Expr }
  | { k: 'unless'; e: Expr; to: number } | { k: 'go'; to: number }
  | { k: 'lock' | 'unlock' | 'signal' | 'broadcast' | 'down' | 'up'; n: string } | { k: 'wait'; c: string; m: string }
  | { k: 'enter' } | { k: 'leave' };
interface Step { op: Op; line: number }
export interface Program { shared: Shared; names: string[]; code: Step[][]; lines: string[][] }

export class ThreadError extends Error { constructor(message: string, readonly thread?: string, readonly line?: number) { super(message); } }

const TOKEN = /\s*(?:(\d+)|([A-Za-z_]\w*)|(&&|\|\||==|!=|<=|>=|\+\+|--|\+=|-=|[-+*/%<>=!&(){}[\];,]))/y;
function tokens(line: string): string[] {
  const s = line.replace(/\/\/.*$/, '');
  const out: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const from = TOKEN.lastIndex;
    if (!s.slice(from).trim()) break;
    const m = TOKEN.exec(s);
    if (!m) throw new Error(`\`${s.slice(from).trim()[0]}\` can’t be used here.`);
    out.push((m[1] ?? m[2] ?? m[3])!);
  }
  return out;
}

const CALLS = new Set(['lock', 'unlock', 'signal', 'broadcast', 'down', 'up', 'wait']);
const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];

function compile(lines: string[], shared: Shared): Step[] {
  const toks: { t: string; line: number }[] = [];
  lines.forEach((l, i) => {
    try { for (const t of tokens(l)) toks.push({ t, line: i }); } catch (e) { throw new ThreadError((e as Error).message, undefined, i); }
  });
  let p = 0;
  const code: Step[] = [];
  const at = () => toks[Math.min(p, toks.length - 1)]?.line ?? 0;
  const fail = (m: string): never => { throw new ThreadError(m, undefined, at()); };
  const peek = () => toks[p]?.t;
  const next = () => toks[p++]?.t ?? fail('Something is missing at the end. A `}` or a `;`?');
  const need = (t: string) => { if (peek() !== t) fail(peek() === undefined ? `A \`${t}\` is missing at the end.` : t === ';' ? (p && toks[p]!.line > toks[p - 1]!.line ? (p--, 'A `;` is missing at the end of this line.') : `A \`;\` is missing before \`${peek()}\`.`) : `There should be a \`${t}\` where \`${peek()}\` stands.`); p++; };
  const word = (t: string) => /^[A-Za-z_]/.test(t);
  const kindOf = (n: string) => { const v = shared[n]; return v === undefined ? 'own' : typeof v === 'string' ? v : Array.isArray(v) ? 'list' : typeof v === 'object' ? 'sem' : 'number'; };
  const what: Record<string, string> = { lock: 'a lock', cond: 'a condition', sem: 'a semaphore' };
  const target = (n: string): Target => {
    const kind = kindOf(n);
    if (what[kind]) fail(`\`${n}\` is ${what[kind]}, not a number.`);
    if (peek() === '[') { if (kind !== 'list') fail(`\`${n}\` isn’t an array.`); p++; const i = expr(0); need(']'); return { n, i }; }
    if (kind === 'list') fail(`\`${n}\` is an array; say which place, as in \`${n}[0]\`.`);
    return { n };
  };
  const ref = (): Target => { if (peek() === '&') p++; const n = next(); if (!word(n)) fail('A shared name belongs here.'); return target(n); };
  function expr(level: number): Expr {
    if (level === LEVELS.length) return unary();
    let a = expr(level + 1);
    while (LEVELS[level]!.includes(peek() ?? '')) { const op = next(); a = { k: 'bin', op, a, b: expr(level + 1) }; }
    return a;
  }
  function unary(): Expr {
    const t = next();
    if (t === '!' || t === '-') return { k: 'un', op: t, a: unary() };
    if (t === '(') { const e = expr(0); need(')'); return e; }
    if (/^\d/.test(t)) return { k: 'num', v: Number(t) };
    if (!word(t)) { p--; return fail(`A value is expected where \`${t}\` stands.`); }
    if (peek() === '(') {
      if (t !== 'xchg' && t !== 'cas' && t !== 'add') { p--; fail(CALLS.has(t) ? `\`${t}\` gives nothing back, so it stands on a line of its own.` : `There’s no \`${t}\` here.`); }
      p++;
      const to = ref(); need(',');
      const b = expr(0);
      if (t === 'cas') { need(','); const c = expr(0); need(')'); return { k: 'cas', to, a: b, b: c }; }
      need(')');
      return t === 'xchg' ? { k: 'xchg', to, b } : { k: 'add', to, b };
    }
    const to = target(t);
    return to.i ? { k: 'at', n: to.n, i: to.i } : { k: 'name', n: to.n };
  }
  const push = (op: Op, line: number) => { code.push({ op, line }); return code.length - 1; };
  const patch = (i: number, to: number) => { (code[i]!.op as { to: number }).to = to; };
  function block() { if (peek() === '{') { p++; while (peek() !== '}') { if (peek() === undefined) fail('A `}` is missing at the end.'); statement(); } p++; } else statement(); }
  const breaks: number[][] = [];
  function statement(): void {
    const line = at();
    const t = next();
    if (t === ';') return;
    if (t === '{') { p--; return block(); }
    if (t === 'int') { // int t = …;
      const n = peek() ?? '';
      if (!word(n)) fail('A name belongs after `int`.');
      if (shared[n] !== undefined) fail(`\`${n}\` is shared already; give your own variable another name.`);
      if (toks[p + 1]?.t === ';') { p += 2; return; }
      return statement();
    }
    if (t === 'while') {
      need('('); const from = code.length; const e = expr(0); need(')');
      const always = e.k === 'num' && e.v !== 0;
      const out = always ? -1 : push({ k: 'unless', e, to: 0 }, line);
      breaks.push([]);
      if (peek() === ';') p++; else block();
      push({ k: 'go', to: from }, line);
      if (out >= 0) patch(out, code.length);
      for (const b of breaks.pop()!) patch(b, code.length);
      return;
    }
    if (t === 'break') { need(';'); if (!breaks.length) fail('`break` only makes sense inside `while`.'); breaks[breaks.length - 1]!.push(push({ k: 'go', to: 0 }, line)); return; }
    if (t === 'if') {
      need('('); const e = expr(0); need(')');
      const out = push({ k: 'unless', e, to: 0 }, line);
      block();
      if (peek() === 'else') { p++; const over = push({ k: 'go', to: 0 }, line); patch(out, code.length); block(); patch(over, code.length); } else patch(out, code.length);
      return;
    }
    if (t === 'critical') { need(';'); push({ k: 'enter' }, line); push({ k: 'leave' }, line); return; }
    if (t === '++' || t === '--') { const to = target(next()); need(';'); bump(to, t === '++' ? '+' : '-', { k: 'num', v: 1 }, line); return; }
    if (!word(t)) { p--; fail(`A line can’t begin with \`${t}\`.`); }
    if (CALLS.has(t) && peek() === '(') {
      p++;
      const arg = (kinds: string[]) => { if (peek() === '&') p++; const n = next(); const k = kindOf(n); if (!kinds.includes(k)) fail(k === 'own' ? `There’s no shared \`${n}\`.` : `\`${t}\` needs ${kinds.map((x) => what[x]).join(' or ')}, and \`${n}\` is ${what[k] ?? 'a number'}.`); return n; };
      if (t === 'wait') { const c = arg(['cond']); need(','); const m = arg(['lock']); need(')'); need(';'); push({ k: 'wait', c, m }, line); return; }
      const n = arg(t === 'lock' || t === 'unlock' ? ['lock'] : t === 'signal' || t === 'broadcast' ? ['cond'] : ['sem']);
      need(')'); need(';');
      push({ k: t as 'lock', n }, line);
      return;
    }
    if (t === 'xchg' || t === 'cas' || t === 'add') { p--; const e = expr(0); need(';'); push({ k: 'do', e }, line); return; }
    if (peek() === '(') fail(`There’s no \`${t}\` here.`);
    const to = target(t);
    const op = next();
    if (op === '++' || op === '--') { need(';'); return bump(to, op[0]!, { k: 'num', v: 1 }, line); }
    if (op === '+=' || op === '-=') { const e = expr(0); need(';'); return bump(to, op[0]!, e, line); }
    if (op !== '=') { p--; fail(`After \`${t}\` I expect \`=\`.`); }
    const e = expr(0); need(';');
    push({ k: 'set', to, e }, line);
  }
  const bump = (to: Target, op: string, e: Expr, line: number) => { push({ k: 'set', to, e: { k: 'bin', op, a: to.i ? { k: 'at', n: to.n, i: to.i } : { k: 'name', n: to.n }, b: e } }, line); };
  while (p < toks.length) statement();
  return code;
}

export function program(setup: Setup): Program {
  const names = Object.keys(setup.threads);
  return {
    shared: setup.shared, names, lines: names.map((n) => setup.threads[n]!),
    code: names.map((n) => { try { return compile(setup.threads[n]!, setup.shared); } catch (e) { if (e instanceof ThreadError) throw new ThreadError(e.message, n, e.line); throw e; } }),
  };
}

export interface Thread {
  pc: number;
  own: Record<string, number>;
  /** Worked out, and still to be written into shared memory. */
  held?: number;
  /** Waiting for a signal; and once it came, for the lock. */
  asleep?: string;
  needs?: string;
  inside?: true;
}
export interface State {
  mem: Record<string, number | number[]>;
  /** Who has which lock. */
  locks: Record<string, number>;
  /** Who sleeps on what, in order. */
  sleepers: Record<string, number[]>;
  threads: Thread[];
}

export function start(p: Program): State {
  const s: State = { mem: {}, locks: {}, sleepers: {}, threads: p.names.map(() => ({ pc: 0, own: {} })) };
  for (const [n, v] of Object.entries(p.shared)) {
    if (v === 'lock') s.locks[n] = -1;
    else if (v === 'cond') s.sleepers[n] = [];
    else if (typeof v === 'object' && !Array.isArray(v)) s.mem[n] = v.sem;
    else s.mem[n] = Array.isArray(v) ? [...v] : v;
  }
  s.threads.forEach((_, i) => settle(p, s, i));
  return s;
}

const copy = (s: State): State => ({ mem: Object.fromEntries(Object.entries(s.mem).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])), locks: { ...s.locks }, sleepers: Object.fromEntries(Object.entries(s.sleepers).map(([k, v]) => [k, [...v]])), threads: s.threads.map((t) => ({ ...t, own: { ...t.own } })) });

const sharedIn = (p: Program, e: Expr): boolean => {
  switch (e.k) {
    case 'num': return false;
    case 'name': return p.shared[e.n] !== undefined;
    case 'at': case 'xchg': case 'cas': case 'add': return true;
    case 'un': return sharedIn(p, e.a);
    case 'bin': return sharedIn(p, e.a) || sharedIn(p, e.b);
  }
};

const show = (to: Target, i?: number) => (to.i ? `${to.n}[${i}]` : to.n);

function evaluate(p: Program, s: State, me: number, e: Expr, saw: string[]): number {
  const go = (x: Expr) => evaluate(p, s, me, x, saw);
  const put = (to: Target, v: number): number => { // atomic: gives the old value
    const i = to.i ? go(to.i) : undefined;
    const old = readAt(p, s, me, to.n, i);
    writeAt(p, s, me, to.n, i, v);
    return old;
  };
  switch (e.k) {
    case 'num': return e.v;
    case 'name': { const v = readAt(p, s, me, e.n); if (p.shared[e.n] !== undefined) saw.push(`${e.n} is ${v}`); return v; }
    case 'at': { const i = go(e.i); const v = readAt(p, s, me, e.n, i); saw.push(`${e.n}[${i}] is ${v}`); return v; }
    case 'un': return e.op === '!' ? Number(!go(e.a)) : -go(e.a);
    case 'xchg': { const v = go(e.b); const old = put(e.to, v); saw.push(`${e.to.n} was ${old}, is now ${v}`); return old; }
    case 'add': { const by = go(e.b); const i = e.to.i ? go(e.to.i) : undefined; const old = readAt(p, s, me, e.to.n, i); writeAt(p, s, me, e.to.n, i, old + by); saw.push(`${show(e.to, i)} was ${old}, is now ${old + by}`); return old; }
    case 'cas': { const a = go(e.a), b = go(e.b); const i = e.to.i ? go(e.to.i) : undefined; const old = readAt(p, s, me, e.to.n, i); if (old === a) writeAt(p, s, me, e.to.n, i, b); saw.push(old === a ? `${show(e.to, i)} was ${old}, is now ${b}` : `${show(e.to, i)} is ${old}, stays`); return Number(old === a); }
    case 'bin': {
      const a = go(e.a);
      if (e.op === '&&') return a ? Number(!!go(e.b)) : 0;
      if (e.op === '||') return a ? 1 : Number(!!go(e.b));
      const b = go(e.b);
      switch (e.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b;
        case '/': if (!b) throw new ThreadError('Nothing can be divided by 0.'); return Math.trunc(a / b);
        case '%': if (!b) throw new ThreadError('Nothing can be divided by 0.'); return a % b;
        case '==': return Number(a === b); case '!=': return Number(a !== b);
        case '<': return Number(a < b); case '>': return Number(a > b); case '<=': return Number(a <= b); default: return Number(a >= b);
      }
    }
  }
}
function readAt(p: Program, s: State, me: number, n: string, i?: number): number {
  if (p.shared[n] === undefined) return s.threads[me]!.own[n] ?? 0;
  const v = s.mem[n]!;
  if (!Array.isArray(v)) return v;
  if (i === undefined || i < 0 || i >= v.length) throw new ThreadError(`\`${n}\` has no place ${i}: it goes from 0 to ${v.length - 1}.`);
  return v[i]!;
}
function writeAt(p: Program, s: State, me: number, n: string, i: number | undefined, v: number) {
  if (p.shared[n] === undefined) { s.threads[me]!.own[n] = v; return; }
  const a = s.mem[n]!;
  if (!Array.isArray(a)) { s.mem[n] = v; return; }
  readAt(p, s, me, n, i);
  a[i!] = v;
}

export const finished = (p: Program, s: State, i: number) => s.threads[i]!.pc >= p.code[i]!.length;
export const allFinished = (p: Program, s: State) => p.names.every((_, i) => finished(p, s, i));

/** Whether thread i can take a step; if not, why not. */
export function blocked(p: Program, s: State, i: number): string | null {
  const t = s.threads[i]!;
  if (finished(p, s, i)) return 'finished';
  if (t.asleep) return `sleeps on ${t.asleep}`;
  if (t.needs) return s.locks[t.needs]! >= 0 ? `waits for ${t.needs}` : null;
  const op = p.code[i]![t.pc]!.op;
  if (op.k === 'lock' && s.locks[op.n]! >= 0) return `waits for ${op.n}`;
  if (op.k === 'down' && (s.mem[op.n] as number) <= 0) return `waits for ${op.n}`;
  return null;
}

/** Steps that only touch a thread's own things take no time of their own: they go along with the one before. */
function settle(p: Program, s: State, i: number) {
  const t = s.threads[i]!;
  for (let n = 0; n < 500; n++) {
    const st = p.code[i]![t.pc];
    if (!st) return;
    const op = st.op;
    if (op.k === 'go') { if (op.to <= t.pc && op.to === t.pc) return; t.pc = op.to; continue; }
    if (op.k === 'unless' && !sharedIn(p, op.e)) { t.pc = evaluate(p, s, i, op.e, []) ? t.pc + 1 : op.to; continue; }
    if (op.k === 'set' && p.shared[op.to.n] === undefined && !sharedIn(p, op.e)) { t.own[op.to.n] = evaluate(p, s, i, op.e, []); t.pc++; continue; }
    if (op.k === 'do' && !sharedIn(p, op.e)) { t.pc++; continue; }
    return;
  }
  throw new ThreadError('This loop never looks at anything shared, so it never ends.', p.names[i], p.code[i]![t.pc]?.line);
}

export interface Move { who: number; line: number; says: string }

/** How many ways thread i's next step can go: a signal may wake any one of those asleep. */
const ways = (p: Program, s: State, i: number) => {
  const op = p.code[i]![s.threads[i]!.pc]!.op;
  return op.k === 'signal' && !s.threads[i]!.needs ? Math.max(1, s.sleepers[op.n]!.length) : 1;
};

/** One step of thread i. The state it's given stays as it is. */
export function step(p: Program, from: State, i: number, way = 0): { state: State; move: Move } {
  const s = copy(from);
  const t = s.threads[i]!;
  const { op, line } = p.code[i]![t.pc]!;
  const saw: string[] = [];
  let says = '';
  const seen = () => (saw.length ? saw.join(', ') : '');
  try {
    if (t.needs) { s.locks[t.needs] = i; says = `wakes and has ${t.needs} again`; delete t.needs; t.pc++; } else
      switch (op.k) {
        case 'set': {
          const mine = p.shared[op.to.n] === undefined;
          if (t.held === undefined && sharedIn(p, op.e)) {
            const v = evaluate(p, s, i, op.e, saw);
            if (mine) { t.own[op.to.n] = v; t.pc++; says = `${op.to.n} = ${v} (${seen()})`; } else { t.held = v; says = `reads: ${seen()}`; }
          } else {
            const v = t.held ?? evaluate(p, s, i, op.e, []);
            delete t.held;
            const at = op.to.i ? evaluate(p, s, i, op.to.i, []) : undefined;
            writeAt(p, s, i, op.to.n, at, v);
            t.pc++;
            says = `writes ${show(op.to, at)} = ${v}`;
          }
          break;
        }
        case 'do': evaluate(p, s, i, op.e, saw); t.pc++; says = seen(); break;
        case 'unless': { const v = evaluate(p, s, i, op.e, saw); t.pc = v ? t.pc + 1 : op.to; says = `looks: ${seen()}`; break; }
        case 'go': t.pc = op.to; says = 'goes round again'; break;
        case 'lock': s.locks[op.n] = i; t.pc++; says = `takes ${op.n}`; break;
        case 'unlock':
          if (s.locks[op.n] !== i) throw new ThreadError(`It gives back \`${op.n}\` without having it.`);
          s.locks[op.n] = -1; t.pc++; says = `gives back ${op.n}`; break;
        case 'down': (s.mem[op.n] as number)--; t.pc++; says = `takes one from ${op.n}, ${s.mem[op.n]} left`; break;
        case 'up': (s.mem[op.n] as number)++; t.pc++; says = `adds one to ${op.n}, now ${s.mem[op.n]}`; break;
        case 'wait':
          if (s.locks[op.m] !== i) throw new ThreadError(`It waits on \`${op.c}\` without having \`${op.m}\`.`);
          s.locks[op.m] = -1; t.asleep = op.c; s.sleepers[op.c]!.push(i); says = `gives back ${op.m} and sleeps on ${op.c}`; break;
        case 'signal': case 'broadcast': {
          const q = s.sleepers[op.n]!;
          const woken = op.k === 'signal' ? q.splice(way, 1) : q.splice(0);
          for (const w of woken) { const o = s.threads[w]!; delete o.asleep; o.needs = (p.code[w]![o.pc]!.op as { m: string }).m; }
          t.pc++;
          says = woken.length ? `wakes ${woken.map((w) => p.names[w]).join(' and ')}` : `signals ${op.n}; nobody is asleep there`;
          break;
        }
        case 'enter': t.inside = true; t.pc++; says = 'goes in'; break;
        case 'leave': delete t.inside; t.pc++; says = 'comes out'; break;
      }
    settle(p, s, i);
  } catch (e) {
    if (e instanceof ThreadError && !e.thread) throw new ThreadError(e.message, p.names[i], line);
    throw e;
  }
  return { state: s, move: { who: i, line, says } };
}

export const key = (s: State) => JSON.stringify([s.mem, s.locks, s.sleepers, s.threads.map((t) => [t.pc, t.held, t.asleep, t.needs, t.inside, Object.entries(t.own).sort()])]);
export const crowd = (s: State) => s.threads.filter((t) => t.inside).length;

/** A fact about shared memory, such as "n == 2". */
export function fact(p: Program, text: string): (s: State) => boolean {
  const code = compile([`shared_fact = ${text};`], p.shared);
  const op = code[0]!.op as { e: Expr };
  return (s) => evaluate(p, s, 0, op.e, []) !== 0;
}

export type Trouble =
  | { k: 'stuck'; trace: Move[]; state: State }
  | { k: 'crowd'; trace: Move[]; state: State }
  | { k: 'never'; fact: string; trace: Move[]; state: State }
  | { k: 'end'; fact: string; trace: Move[]; state: State }
  | { k: 'endless'; trace: Move[]; state: State }
  | { k: 'error'; message: string; thread?: string; line?: number; trace: Move[]; state: State }
  | { k: 'toomany' };

export interface Wanted {
  /** Hold when everyone has finished. */
  ends?: string[];
  /** Hold all the time. */
  always?: string[];
}

export interface Explored { states: number; ends: State[]; trouble: Trouble | null }

const LIMIT = 60_000;

/** Tries every order there is. Finds the shortest way into trouble, if there's one. */
export function explore(p: Program, want: Wanted = {}, limit = LIMIT): Explored {
  const first = start(p);
  const always = (want.always ?? []).map((t) => [t, fact(p, t)] as const);
  const ends = (want.ends ?? []).map((t) => [t, fact(p, t)] as const);
  const states: State[] = [first];
  const from: { at: number; move: Move }[] = [];
  const known = new Map<string, number>([[key(first), 0]]);
  const back: number[][] = [[]];
  const done: number[] = [];
  const trace = (n: number) => { const t: Move[] = []; for (let i = n; i > 0; i = from[i]!.at) t.unshift(from[i]!.move); return t; };
  const tell = (trouble: Trouble): Explored => ({ states: states.length, ends: done.map((i) => states[i]!), trouble });
  let bad: Trouble | null = null;
  const check = (i: number): Trouble | null => {
    const s = states[i]!;
    if (crowd(s) > 1) return { k: 'crowd', trace: trace(i), state: s };
    for (const [t, f] of always) if (!f(s)) return { k: 'never', fact: t, trace: trace(i), state: s };
    if (allFinished(p, s)) { done.push(i); for (const [t, f] of ends) if (!f(s)) return { k: 'end', fact: t, trace: trace(i), state: s }; return null; }
    if (p.names.every((_, w) => blocked(p, s, w))) return { k: 'stuck', trace: trace(i), state: s };
    return null;
  };
  bad = check(0);
  for (let i = 0; i < states.length && !bad; i++) {
    for (let w = 0; w < p.names.length; w++) {
      if (blocked(p, states[i]!, w)) continue;
      for (let way = ways(p, states[i]!, w) - 1; way >= 0 && !bad; way--) {
      let n;
      try { n = step(p, states[i]!, w, way); } catch (e) {
        if (!(e instanceof ThreadError)) throw e;
        return tell({ k: 'error', message: e.message, thread: e.thread, line: e.line, trace: trace(i), state: states[i]! });
      }
      const k = key(n.state);
      const old = known.get(k);
      if (old !== undefined) { back[old]!.push(i); continue; }
      const id = states.length;
      if (id >= limit) return tell({ k: 'toomany' });
      known.set(k, id); states.push(n.state); from[id] = { at: i, move: n.move }; back.push([i]);
      bad = check(id);
      }
      if (bad) break;
    }
  }
  if (bad) return tell(bad);
  // From everywhere the end has to be within reach; otherwise some threads can go round for ever.
  const reach = new Set(done); const todo = [...done];
  while (todo.length) for (const b of back[todo.pop()!]!) if (!reach.has(b)) { reach.add(b); todo.push(b); }
  const lost = states.findIndex((_, i) => !reach.has(i));
  if (lost >= 0) return tell({ k: 'endless', trace: trace(lost), state: states[lost]! });
  return { states: states.length, ends: done.map((i) => states[i]!), trouble: null };
}

/** The different ways shared memory can look at the end. */
export function outcomes(p: Program): { ends: Record<string, number | number[]>[]; stuck: boolean } {
  const seen = new Map<string, Record<string, number | number[]>>();
  let stuck = false;
  const known = new Set<string>(); const todo = [start(p)];
  while (todo.length) {
    const s = todo.pop()!;
    if (allFinished(p, s)) { seen.set(JSON.stringify(s.mem), s.mem); continue; }
    let any = false;
    p.names.forEach((_, w) => { if (blocked(p, s, w)) return; any = true; for (let way = ways(p, s, w); way--;) { const n = step(p, s, w, way).state; const k = key(n); if (!known.has(k) && known.size < LIMIT) { known.add(k); todo.push(n); } } });
    if (!any) stuck = true;
  }
  return { ends: [...seen.values()], stuck };
}

export const sayMemory = (mem: Record<string, number | number[]>) => Object.entries(mem).map(([n, v]) => `${n} = ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join(', ');
