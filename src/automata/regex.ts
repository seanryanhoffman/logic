import { EMPTY, Slip, type Arrow, type Machine } from './machine';

/** Expressions in the strict sense: letters, one after another, `|`, `*`, and `+` and `?` as shorthand. */
export type Expr =
  | { kind: 'letter'; letter: string }
  | { kind: 'empty' }
  | { kind: 'none' }
  | { kind: 'join' | 'either'; of: Expr[] }
  | { kind: 'star' | 'plus' | 'maybe'; of: Expr };

export function readExpression(text: string): Expr {
  const signs = [...text].filter((c) => !/\s/.test(c));
  let i = 0;
  const either = (): Expr => {
    const of = [join()];
    while (signs[i] === '|') { i++; of.push(join()); }
    return of.length === 1 ? of[0]! : { kind: 'either', of };
  };
  const join = (): Expr => {
    const of: Expr[] = [];
    while (i < signs.length && signs[i] !== '|' && signs[i] !== ')') of.push(repeat());
    if (!of.length) throw new Slip(i ? `Something is missing after \`${signs.slice(0, i).join('')}\`. For the empty word, write \`ε\`.` : 'There’s nothing here yet. For the empty word, write `ε`.');
    return of.length === 1 ? of[0]! : { kind: 'join', of };
  };
  const repeat = (): Expr => {
    let e = unit();
    for (; '*+?'.includes(signs[i] ?? ' '); i++) e = { kind: signs[i] === '*' ? 'star' : signs[i] === '+' ? 'plus' : 'maybe', of: e };
    return e;
  };
  const unit = (): Expr => {
    const c = signs[i++]!;
    if ('*+?'.includes(c)) throw new Slip(`\`${c}\` needs something before it to repeat.`);
    if (c === '(') {
      const e = either();
      if (signs[i++] !== ')') throw new Slip('A bracket isn’t closed.');
      return e;
    }
    if (c === EMPTY) return { kind: 'empty' };
    if (c === '∅') return { kind: 'none' };
    if (/[[\]{}^$.\\]/.test(c)) throw new Slip(`\`${c}\` is a shortcut from Python. Here there are only letters, \`|\`, \`*\`, \`+\`, \`?\` and brackets \`( )\`.`);
    return { kind: 'letter', letter: c };
  };
  const e = either();
  if (i < signs.length) throw new Slip('There’s a `)` too many.');
  return e;
}

/** Built up part by part: every part has one way in and one way out. */
export function machineOf(e: Expr): Machine {
  const arrows: Arrow[] = [];
  let n = 0;
  const state = () => { if (n > 400) throw new Slip('That’s too long.'); return String(++n); };
  const arrow = (from: string, read: string, to: string) => arrows.push({ from, read, to, line: 0 });
  const build = (x: Expr): [string, string] => {
    if (x.kind === 'join') return x.of.map(build).reduce(([a, b], [c, d]) => { arrow(b, EMPTY, c); return [a, d]; });
    const a = state();
    if (x.kind === 'either') {
      const parts = x.of.map(build);
      const b = state();
      for (const [p, q] of parts) { arrow(a, EMPTY, p); arrow(q, EMPTY, b); }
      return [a, b];
    }
    if (x.kind === 'star' || x.kind === 'plus' || x.kind === 'maybe') {
      const [p, q] = build(x.of);
      const b = state();
      arrow(a, EMPTY, p);
      arrow(q, EMPTY, b);
      if (x.kind !== 'maybe') arrow(q, EMPTY, p);
      if (x.kind !== 'plus') arrow(a, EMPTY, b);
      return [a, b];
    }
    const b = state();
    if (x.kind === 'letter') arrow(a, x.letter, b);
    if (x.kind === 'empty') arrow(a, EMPTY, b);
    return [a, b];
  };
  const [start, end] = build(e);
  return { states: Array.from({ length: n }, (_, i) => String(i + 1)), start, accept: new Set([end]), arrows };
}

const RANK: Record<Expr['kind'], number> = { either: 0, join: 1, star: 2, plus: 2, maybe: 2, letter: 3, empty: 3, none: 3 };
export function writeExpression(e: Expr): string {
  const inside = (x: Expr, rank: number) => (RANK[x.kind] < rank ? `(${writeExpression(x)})` : writeExpression(x));
  switch (e.kind) {
    case 'letter': return e.letter;
    case 'empty': return EMPTY;
    case 'none': return '∅';
    case 'either': return e.of.map((x) => inside(x, 1)).join('|');
    case 'join': return e.of.map((x) => inside(x, 2)).join('');
    default: return `${inside(e.of, 3)}${e.kind === 'star' ? '*' : e.kind === 'plus' ? '+' : '?'}`;
  }
}

const same = (a: Expr, b: Expr) => writeExpression(a) === writeExpression(b);
function join(...of: Expr[]): Expr {
  if (of.some((x) => x.kind === 'none')) return { kind: 'none' };
  const flat = of.flatMap((x) => (x.kind === 'join' ? x.of : x.kind === 'empty' ? [] : [x]));
  return !flat.length ? { kind: 'empty' } : flat.length === 1 ? flat[0]! : { kind: 'join', of: flat };
}
function either(a: Expr, b: Expr): Expr {
  const all = [a, b].flatMap((x) => (x.kind === 'either' ? x.of : x.kind === 'none' ? [] : [x]));
  const of = all.filter((x, i) => all.findIndex((y) => same(x, y)) === i);
  if (!of.length) return { kind: 'none' };
  const rest = of.filter((x) => x.kind !== 'empty');
  if (rest.length < of.length) {
    if (!rest.length) return { kind: 'empty' };
    const one: Expr = rest.length === 1 ? rest[0]! : { kind: 'either', of: rest };
    return one.kind === 'star' || one.kind === 'maybe' ? one : one.kind === 'plus' ? { kind: 'star', of: one.of } : { kind: 'maybe', of: one };
  }
  return of.length === 1 ? of[0]! : { kind: 'either', of };
}
function star(e: Expr): Expr {
  if (e.kind === 'none' || e.kind === 'empty') return { kind: 'empty' };
  return { kind: 'star', of: e.kind === 'star' || e.kind === 'maybe' || e.kind === 'plus' ? e.of : e };
}

/** The states are taken out one after another, and the arrows around each are replaced by longer expressions. */
export function expressionOf(m: Machine): Expr {
  const arrows = new Map<string, Expr>();
  const get = (a: string, b: string): Expr => arrows.get(`${a} ${b}`) ?? { kind: 'none' };
  const add = (a: string, b: string, e: Expr) => { const now = either(get(a, b), e); if (now.kind !== 'none') arrows.set(`${a} ${b}`, now); };
  const [first, last] = ['(', ')'];
  add(first, m.start, { kind: 'empty' });
  for (const s of m.accept) add(s, last, { kind: 'empty' });
  for (const a of m.arrows) add(a.from, a.to, a.read === EMPTY ? { kind: 'empty' } : { kind: 'letter', letter: a.read });
  let left = [...m.states];
  while (left.length) {
    // The one with the least around it first: that keeps the result short.
    const size = (s: string) => [...arrows].filter(([k]) => k.split(' ').includes(s)).reduce((n, [, e]) => n + writeExpression(e).length, 0);
    const out = left.reduce((a, b) => (size(b) < size(a) ? b : a));
    left = left.filter((s) => s !== out);
    const loop = star(get(out, out));
    for (const a of [first, ...left]) for (const b of [...left, last]) {
      const [x, y] = [get(a, out), get(out, b)];
      if (x.kind !== 'none' && y.kind !== 'none') add(a, b, join(x, loop, y));
    }
    for (const k of [...arrows.keys()]) if (k.split(' ').includes(out)) arrows.delete(k);
    if ([...arrows.values()].some((e) => writeExpression(e).length > 4000)) throw new Slip('The expression gets thousands of signs long.');
  }
  return get(first, last);
}
