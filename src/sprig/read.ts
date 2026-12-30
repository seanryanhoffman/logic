// Sprig, the small language of Course 16: from text to words, and from words to a tree.
// It has whole numbers of 16 bits, true and false, lists, functions, choices and loops. No types are written down;
// check.ts works them out. run.ts does what a tree says, stem.ts translates it for a machine with a stack,
// and totwig.ts goes on to Twig, the computer of Course 8.

export interface At { line: number; col: number; /** How many characters it's long. */ len: number }
export class SprigError extends Error {
  constructor(message: string, readonly at: At) { super(message); }
}
export type WordKind = 'num' | 'char' | 'text' | 'name' | 'key' | 'sign' | 'end';
export interface Word { kind: WordKind; text: string; at: At }

export const KEYS = ['let', 'fn', 'if', 'else', 'while', 'for', 'in', 'return', 'true', 'false', 'and', 'or', 'not'] as const;
const SIGNS = ['==', '!=', '<=', '>=', '..', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ';'];

/** The words of a text. With `errors`, mistakes are added there and it goes on; without, the first one stops it. */
export function wordsOf(text: string, errors?: SprigError[]): Word[] {
  const out: Word[] = [];
  const fail = (message: string, at: At) => { const e = new SprigError(message, at); if (!errors) throw e; errors.push(e); };
  text.split('\n').forEach((s, i) => {
    for (let c = 0; c < s.length;) {
      const rest = s.slice(c);
      const at = (len: number): At => ({ line: i + 1, col: c + 1, len });
      const blank = /^(\s+|\/\/.*)/.exec(rest);
      if (blank) { c += blank[0].length; continue; }
      const num = /^\d+/.exec(rest);
      const name = /^[A-Za-z_]\w*/.exec(rest);
      const quoted = /^"([^"]*)("?)/.exec(rest);
      const char = /^'(.)'/u.exec(rest);
      const sign = SIGNS.find((x) => rest.startsWith(x));
      let len = 1;
      if (num) {
        len = num[0].length;
        if (Number(num[0]) > 32767) fail(`${num[0]} is too big: numbers go up to 32767.`, at(len));
        if (/^\d+[A-Za-z_]/.test(rest)) fail(`A name can’t begin with a digit.`, at(len + 1));
        out.push({ kind: 'num', text: num[0], at: at(len) });
      } else if (name) {
        len = name[0].length;
        out.push({ kind: (KEYS as readonly string[]).includes(name[0]) ? 'key' : 'name', text: name[0], at: at(len) });
      } else if (quoted) {
        len = quoted[0].length;
        if (!quoted[2]) fail('The quotation mark isn’t closed in this line.', at(len));
        out.push({ kind: 'text', text: quoted[1]!, at: at(len) });
      } else if (char) {
        len = char[0].length;
        out.push({ kind: 'char', text: char[1]!, at: at(len) });
      } else if (sign) {
        len = sign.length;
        out.push({ kind: 'sign', text: sign, at: at(len) });
      } else fail(rest[0] === '!' ? 'Sprig writes `not`, not `!`.' : `\`${[...rest][0]}\` means nothing in Sprig.`, at([...rest][0]!.length));
      c += len;
    }
  });
  const lines = text.split('\n');
  out.push({ kind: 'end', text: '', at: { line: lines.length, col: lines.at(-1)!.length + 1, len: 1 } });
  return out;
}

export type BinOp = 'or' | 'and' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '+' | '-' | '*' | '/' | '%';
export type Expr = { at: At } & (
  | { k: 'num'; n: number } | { k: 'bool'; v: boolean } | { k: 'text'; s: string } | { k: 'name'; name: string }
  | { k: 'list'; items: Expr[] } | { k: 'un'; op: '-' | 'not'; a: Expr } | { k: 'bin'; op: BinOp; a: Expr; b: Expr }
  | { k: 'call'; f: string; args: Expr[] } | { k: 'place'; a: Expr; i: Expr });
export type Stmt = { at: At } & (
  | { k: 'let'; name: string; e: Expr } | { k: 'set'; name: string; e: Expr } | { k: 'put'; a: Expr; i: Expr; e: Expr }
  | { k: 'if'; c: Expr; yes: Stmt[]; no: Stmt[] | null } | { k: 'while'; c: Expr; body: Stmt[] }
  | { k: 'return'; e: Expr | null } | { k: 'do'; e: Expr } | { k: 'block'; body: Stmt[] });
export interface Fn { name: string; params: string[]; body: Stmt[]; at: At }
/** How many inputs a function may have. */
export const MOST = 8;
/** The functions, and what stands outside them, which is where it starts. */
export interface Program { fns: Fn[]; main: Stmt[] }

/** What the library offers: how many inputs, and in words. */
export const BUILTIN: Record<string, { inputs: number; says: string }> = {
  print: { inputs: 1, says: 'prints a number, or true or false, and ends the line' },
  write: { inputs: 1, says: 'writes a text' },
  len: { inputs: 1, says: 'how many things are in a list' },
  list: { inputs: 2, says: 'list(n, v) is a list of n times v' },
  dot: { inputs: 2, says: 'dot(x, y) lights a dot of the screen' },
  undot: { inputs: 2, says: 'undot(x, y) puts one out' },
  key: { inputs: 0, says: 'the key that’s held down, or 0' },
};

/** How tightly each sign binds, loosest first. Comparisons don't chain. */
export const STRENGTH: Record<BinOp, number> = { or: 1, and: 2, '==': 4, '!=': 4, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
export const NOT = 3;
export const MINUS = 7;

const show = (w: Word) => (w.kind === 'end' ? 'the end of the program' : `\`${w.kind === 'text' ? `"${w.text}"` : w.kind === 'char' ? `'${w.text}'` : w.text}\``);
const span = (a: At, b: At): At => (a.line === b.line ? { ...a, len: b.col + b.len - a.col } : a);

/** The tree of a program. With `errors`, it goes on after a mistake at the next statement, so that it can report several. */
export function parse(text: string, errors?: SprigError[]): Program {
  const words = wordsOf(text, errors);
  /** Lines in which a sign couldn't be read. What the grammar says about them is only an echo of that. */
  const unread = new Set(errors?.map((e) => e.at.line));
  let i = 0;
  let hidden = 0;
  let adrift = false;
  const now = () => words[i]!;
  const is = (t: string) => now().text === t && (now().kind === 'sign' || now().kind === 'key');
  const next = () => (now().kind === 'end' ? now() : words[i++]!);
  const fail = (message: string, at = now().at): never => { throw new SprigError(message, at); };
  const want = (t: string, why: string): Word => {
    if (is(t)) return next();
    // Something missing is best shown behind what came before it.
    const last = words[i - 1];
    return fail(`Here ${t === ';' ? 'a semicolon' : `\`${t}\``} is missing${why}.${now().kind === 'end' ? '' : ` Instead there’s ${show(now())}.`}`, last && t !== '{' ? { line: last.at.line, col: last.at.col + last.at.len, len: 1 } : undefined);
  };
  const name = (what: string): Word => {
    if (now().kind === 'name') return next();
    return fail(now().kind === 'key' ? `\`${now().text}\` already means something, so it can’t be ${what}.` : `Here ${what} should stand, not ${show(now())}.`);
  };

  function first(): Expr {
    const w = next();
    const at = w.at;
    switch (w.kind) {
      case 'num': return { k: 'num', n: Number(w.text), at };
      case 'char': return { k: 'num', n: w.text.charCodeAt(0), at };
      case 'text': return { k: 'text', s: w.text, at };
      case 'name': {
        if (!is('(')) return { k: 'name', name: w.text, at };
        next();
        const args = row(')', 'after the inputs');
        return { k: 'call', f: w.text, args, at: span(at, words[i - 1]!.at) };
      }
      default:
    }
    if (w.kind === 'key' && (w.text === 'true' || w.text === 'false')) return { k: 'bool', v: w.text === 'true', at };
    if (w.kind === 'sign' && w.text === '(') { const e = expr(0); want(')', ' to close the bracket'); return e; }
    if (w.kind === 'sign' && w.text === '[') { const items = row(']', 'after the list'); return { k: 'list', items, at: span(at, words[i - 1]!.at) }; }
    if (w.kind === 'sign' && w.text === '-') { const a = expr(MINUS); return { k: 'un', op: '-', a, at: span(at, a.at) }; }
    if (w.kind === 'key' && w.text === 'not') { const a = expr(NOT); return { k: 'un', op: 'not', a, at: span(at, a.at) }; }
    if (w.kind !== 'end') i--;
    return fail(`Here a value should stand, not ${show(w)}.`, at);
  }
  function row(end: string, why: string): Expr[] {
    const out: Expr[] = [];
    if (is(end)) { next(); return out; }
    for (;;) {
      out.push(expr(0));
      if (is(',')) { next(); continue; }
      want(end, ` ${why}`);
      return out;
    }
  }
  /** Reads on as long as the signs bind at least as tightly as `least`. */
  function expr(least: number): Expr {
    let a = first();
    for (;;) {
      if (is('[')) {
        next();
        const at = expr(0);
        want(']', ' after the place');
        a = { k: 'place', a, i: at, at: span(a.at, words[i - 1]!.at) };
        continue;
      }
      const op = now().text as BinOp;
      const s = now().kind === 'sign' || now().kind === 'key' ? STRENGTH[op] : undefined;
      if (s === undefined || s < least) return a;
      if (s === 4 && least === 5) return a;
      next();
      const b = expr(s + 1);
      a = { k: 'bin', op, a, b, at: span(a.at, b.at) };
      if (s === 4 && STRENGTH[now().text as BinOp] === 4 && now().kind === 'sign') fail('Comparisons can’t stand in a row. Join two of them with `and`.');
    }
  }
  function block(why: string): Stmt[] {
    const open = want('{', why);
    const out: Stmt[] = [];
    while (!is('}')) {
      if (now().kind === 'end') fail('This curly bracket is never closed.', open.at);
      // A function at the edge of the text begins outside, so a bracket is missing above. That's one mistake, however many blocks are open.
      if (is('fn') && now().at.col === 1) {
        if (!adrift) { adrift = true; const e = new SprigError('This curly bracket isn’t closed before the next function begins.', open.at); if (!errors) throw e; errors.push(e); }
        return out;
      }
      careful(() => out.push(...statement()));
    }
    next();
    return out;
  }
  function statement(): Stmt[] {
    const w = now();
    const at = w.at;
    if (is('let')) {
      next();
      const n = name('a name');
      if (!is('=')) want('=', ` with the value of \`${n.text}\``);
      next();
      const e = expr(0);
      want(';', ' at the end');
      return [{ k: 'let', name: n.text, e, at }];
    }
    if (is('if')) return [choice()];
    if (is('while')) { next(); const c = condition(); return [{ k: 'while', c, body: block(' to begin the loop'), at }]; }
    if (is('for')) return loop();
    if (is('return')) {
      next();
      const e = is(';') ? null : expr(0);
      want(';', ' at the end');
      return [{ k: 'return', e, at }];
    }
    if (is('{')) return [{ k: 'block', body: block(''), at }];
    if (is('fn')) fail('A function can’t stand inside something else.');
    if (is('else')) fail('There’s no `if` right before this `else`.');
    const e = expr(0);
    if (is('=')) {
      next();
      const v = expr(0);
      want(';', ' at the end');
      if (e.k === 'name') return [{ k: 'set', name: e.name, e: v, at: e.at }];
      if (e.k === 'place') return [{ k: 'put', a: e.a, i: e.i, e: v, at: e.at }];
      fail('Only a name or a place in a list can get a new value.', e.at);
    }
    want(';', ' at the end');
    if (e.k !== 'call') fail('This value is worked out, but nothing is done with it.', e.at);
    return [{ k: 'do', e, at: e.at }];
  }
  function condition(): Expr {
    const c = expr(0);
    if (is('=')) fail('`=` gives a name a new value. To compare, write `==`.');
    return c;
  }
  function choice(): Stmt {
    const at = next().at;
    const c = condition();
    const yes = block(' after the condition');
    if (!is('else')) return { k: 'if', c, yes, no: null, at };
    next();
    return { k: 'if', c, yes, no: is('if') ? [choice()] : block(' after `else`'), at };
  }
  /** `for i in a..b` is only another way of writing a while loop, and here it becomes one. */
  function loop(): Stmt[] {
    const at = next().at;
    const n = name('a name');
    want('in', ` after \`${n.text}\``);
    const from = expr(5);
    want('..', ' between the first number and the end');
    const to = expr(5);
    const end = `${n.text} end ${++hidden}`;
    const body = block(' to begin the loop');
    const v = (name: string): Expr => ({ k: 'name', name, at });
    return [{ k: 'block', at, body: [
      { k: 'let', name: n.text, e: from, at }, { k: 'let', name: end, e: to, at },
      { k: 'while', c: { k: 'bin', op: '<', a: v(n.text), b: v(end), at }, body: [{ k: 'block', body, at }, { k: 'set', name: n.text, e: { k: 'bin', op: '+', a: v(n.text), b: { k: 'num', n: 1, at }, at }, at }], at }] }];
  }
  function fn(): Fn {
    next();
    const n = name('the function’s name');
    want('(', ` after \`${n.text}\``);
    const params: string[] = [];
    while (!is(')')) {
      const p = name('an input’s name');
      if (params.includes(p.text)) fail(`Two inputs are called \`${p.text}\`.`, p.at);
      params.push(p.text);
      if (!is(')')) want(',', ' or `)`');
    }
    next();
    if (params.length > MOST) fail(`A function takes at most ${MOST} inputs. Several values also fit into one list.`, n.at);
    return { name: n.text, params, body: block(' to begin the function'), at: n.at };
  }
  /** After a mistake: on to the next place where something new can begin. */
  function careful(what: () => void): void {
    if (!errors) { what(); return; }
    const from = i;
    try { what(); } catch (e) {
      if (!(e instanceof SprigError)) throw e;
      if (!unread.has(e.at.line)) errors.push(e);
      if (i === from) next();
      for (let deep = 0; now().kind !== 'end'; next()) {
        if (is('{')) deep++;
        else if (is('}')) { if (!deep) return; deep--; if (!deep) { next(); return; } } else if (!deep && is(';')) { next(); return; } else if (!deep && ['let', 'fn', 'if', 'while', 'for', 'return'].some(is)) return;
      }
    }
  }
  const out: Program = { fns: [], main: [] };
  while (now().kind !== 'end') {
    careful(() => {
      if (is('fn')) { adrift = false; out.fns.push(fn()); }
      else if (is('}')) fail('This curly bracket closes nothing.');
      else out.main.push(...statement());
    });
  }
  return out;
}

const plain = (e: Expr): string => {
  switch (e.k) {
    case 'num': return String(e.n);
    case 'bool': return String(e.v);
    case 'text': return `"${e.s}"`;
    case 'name': return e.name;
    case 'list': return `[${e.items.map(plain).join(', ')}]`;
    case 'un': return `(${e.op === '-' ? '-' : 'not '}${plain(e.a)})`;
    case 'bin': return `(${plain(e.a)} ${e.op} ${plain(e.b)})`;
    case 'call': return `${e.f}(${e.args.map(plain).join(', ')})`;
    case 'place': return `${plain(e.a)}[${plain(e.i)}]`;
  }
};
/** An expression with all its brackets, so that its shape can be seen. */
export const bracketed = (e: Expr): string => { const s = plain(e); return (e.k === 'bin' || e.k === 'un') ? s.slice(1, -1) : s; };
/** The tree of a single expression. */
export function parseExpr(text: string): Expr {
  const p = parse(`print(${text}\n);`);
  const s = p.main[0];
  if (p.main.length !== 1 || p.fns.length || s?.k !== 'do' || s.e.k !== 'call' || s.e.args.length !== 1) throw new SprigError('Here one expression should stand.', { line: 1, col: 1, len: 1 });
  return s.e.args[0]!;
}
