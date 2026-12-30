import { BUILTIN, SprigError, type At, type Expr, type Fn, type Program, type Stmt } from './read';

// What can be found out about a Sprig program without running it: which name is meant where, and that every value is
// used as what it is. Types aren't written down. Each unknown one starts as a gap, and every use tells something about it.

export type Type = { t: 'int' } | { t: 'bool' } | { t: 'list'; of: Type } | { t: 'none' } | { t: 'gap'; n: number; is?: Type };
export interface FnType { inputs: Type[]; gives: Type }
export interface Checked { errors: SprigError[]; fns: Record<string, FnType>; /** The type of each name in `main`, in order. */ main: Record<string, Type>; /** What each `print` prints. */ prints: Map<Expr, 'int' | 'bool'> }

const INT: Type = { t: 'int' };
const BOOL: Type = { t: 'bool' };
const NONE: Type = { t: 'none' };
const real = (a: Type): Type => (a.t === 'gap' && a.is ? real(a.is) : a);

/** A type as a person writes it. Gaps that nothing filled are letters. */
export function showType(a: Type, letters: Map<number, string> = new Map()): string {
  const r = real(a);
  if (r.t === 'list') return `list of ${showType(r.of, letters)}`;
  if (r.t === 'gap') { if (!letters.has(r.n)) letters.set(r.n, 'abcdefgh'[letters.size] ?? '?'); return letters.get(r.n)!; }
  return r.t === 'none' ? 'nothing' : r.t;
}
export function showFn(f: FnType): string {
  const l = new Map<number, string>();
  return `(${f.inputs.map((x) => showType(x, l)).join(', ')}) → ${showType(f.gives, l)}`;
}
const holds = (gap: number, a: Type): boolean => { const r = real(a); return r.t === 'gap' ? r.n === gap : r.t === 'list' && holds(gap, r.of); };
/** Makes two types the same by filling gaps, or says that it can't be done. */
export function same(a: Type, b: Type): boolean {
  const [x, y] = [real(a), real(b)];
  if (x === y) return true;
  if (x.t === 'gap') { if (y.t === 'gap' && y.n === x.n) return true; if (holds(x.n, y)) return false; x.is = y; return true; }
  if (y.t === 'gap') return same(y, x);
  return x.t === y.t && (x.t !== 'list' || same(x.of, (y as { of: Type }).of));
}

/** Does every way through these statements end in a `return`? */
export const always = (body: readonly Stmt[]): boolean => body.some((s) => s.k === 'return' || (s.k === 'block' && always(s.body)) || (s.k === 'if' && s.no !== null && always(s.yes) && always(s.no)));

export function check(p: Program): Checked {
  const errors: SprigError[] = [];
  let gaps = 0;
  const gap = (): Type => ({ t: 'gap', n: ++gaps });
  const bad = (message: string, at: At) => { errors.push(new SprigError(message, at)); };
  const fns = new Map<string, FnType & { def: Fn }>();
  for (const f of p.fns) {
    if (Object.hasOwn(BUILTIN, f.name)) bad(`\`${f.name}\` is there already: ${BUILTIN[f.name]!.says}.`, f.at);
    else if (fns.has(f.name)) bad(`There are two functions called \`${f.name}\`.`, f.at);
    else fns.set(f.name, { inputs: f.params.map(gap), gives: returns(f.body) ? gap() : NONE, def: f });
  }
  /** Values that have to be a number or true/false, looked at when all is known. */
  const simple: { type: Type; at: At; what: string; print?: Expr }[] = [];
  const prints: Checked['prints'] = new Map();
  const near = (n: string, among: Iterable<string>) => { for (const m of among) if (m.toLowerCase() === n.toLowerCase() || slip(m, n)) return ` Do you mean \`${m}\`?`; return ''; };

  const body = (stmts: readonly Stmt[], outer: Map<string, Type>[], gives: Type | null): Map<string, Type> => {
    const here = new Map<string, Type>();
    const scopes = [here, ...outer];
    const find = (n: string) => scopes.find((s) => s.has(n))?.get(n);
    const wants = (e: Expr, t: Type, why: string) => {
      const got = expr(e);
      if (!same(got, t)) bad(`${why} has to be ${an(t)}, and this is ${an(got)}.`, e.at);
    };
    const expr = (e: Expr): Type => {
      switch (e.k) {
        case 'num': return INT;
        case 'bool': return BOOL;
        case 'text': return { t: 'list', of: INT };
        case 'name': {
          const t = find(e.name);
          if (t) return t;
          bad(fns.has(e.name) || Object.hasOwn(BUILTIN, e.name) ? `\`${e.name}\` is a function. To call it, put brackets behind it.` : gives && 'main' in names && names.main.has(e.name) ? `A function sees only its own names. Hand it \`${e.name}\` as an input.` : `There’s no \`${e.name}\` here.${near(e.name, scopes.flatMap((s) => [...s.keys()]))}`, e.at);
          return gap();
        }
        case 'list': {
          const of = gap();
          e.items.forEach((x) => { const t = value(x); if (!same(of, t)) bad(`All things in a list have to be of one type. The ones before are ${an(of)}, this is ${an(t)}.`, x.at); });
          return { t: 'list', of };
        }
        case 'un': wants(e.a, e.op === '-' ? INT : BOOL, `What stands behind \`${e.op}\``); return e.op === '-' ? INT : BOOL;
        case 'bin': {
          if (e.op === 'and' || e.op === 'or') { for (const x of [e.a, e.b]) wants(x, BOOL, `Each side of \`${e.op}\``); return BOOL; }
          if (e.op === '==' || e.op === '!=') {
            const [x, y] = [value(e.a), value(e.b)];
            if (!same(x, y)) bad(`This compares ${an(x)} with ${an(y)}.`, e.at);
            simple.push({ type: x, at: e.at, what: `\`${e.op}\` compares only numbers, or true and false` });
            return BOOL;
          }
          for (const x of [e.a, e.b]) wants(x, INT, `Each side of \`${e.op}\``);
          return e.op === '<' || e.op === '<=' || e.op === '>' || e.op === '>=' ? BOOL : INT;
        }
        case 'place': {
          const of = gap();
          wants(e.a, { t: 'list', of }, 'What stands before the square brackets');
          wants(e.i, INT, 'A place');
          return of;
        }
        case 'call': {
          const known = Object.hasOwn(BUILTIN, e.f) ? builtin(e.f, gap) : fns.get(e.f);
          if (!known) {
            bad(find(e.f) ? `\`${e.f}\` isn’t a function.` : `There’s no function \`${e.f}\`.${near(e.f, [...fns.keys(), ...Object.keys(BUILTIN)])}`, e.at);
            e.args.forEach(expr);
            return gap();
          }
          if (known.inputs.length !== e.args.length) bad(`\`${e.f}\` takes ${count(known.inputs.length)}, and here ${e.args.length === 1 ? 'is' : 'are'} ${e.args.length || 'none'}.`, e.at);
          e.args.forEach((x, i) => {
            const t = value(x);
            const w = known.inputs[i];
            if (w && !same(w, t)) bad(`Input ${i + 1} of \`${e.f}\` has to be ${an(w)}, and this is ${an(t)}.`, x.at);
            if (e.f === 'print') simple.push({ type: t, at: x.at, what: '`print` prints only numbers, and true and false. For a text there’s `write`', print: e });
          });
          return known.gives;
        }
      }
    };
    const value = (e: Expr): Type => {
      const t = expr(e);
      if (real(t).t === 'none') bad(`\`${e.k === 'call' ? e.f : 'this'}\` gives nothing back, so there’s no value here.`, e.at);
      return real(t).t === 'none' ? gap() : t;
    };
    for (const s of stmts) {
      switch (s.k) {
        case 'let': {
          const t = value(s.e);
          if (here.has(s.name)) bad(`There’s already a \`${s.name}\` here. To change it, leave out \`let\`.`, s.at);
          here.set(s.name, t);
          break;
        }
        case 'set': {
          const t = find(s.name);
          const v = value(s.e);
          if (!t) bad(`There’s no \`${s.name}\` here.${near(s.name, scopes.flatMap((x) => [...x.keys()])) || ' A new name begins with `let`.'}`, s.at);
          else if (!same(t, v)) bad(`\`${s.name}\` is ${an(t)}, and this is ${an(v)}.`, s.e.at);
          break;
        }
        case 'put': {
          const of = gap();
          wants(s.a, { t: 'list', of }, 'What stands before the square brackets');
          wants(s.i, INT, 'A place');
          const v = value(s.e);
          if (!same(of, v)) bad(`This is a list of ${many(of)}, and the new value is ${an(v)}.`, s.e.at);
          break;
        }
        case 'if': wants(s.c, BOOL, 'A condition'); body(s.yes, scopes, gives); if (s.no) body(s.no, scopes, gives); break;
        case 'while': wants(s.c, BOOL, 'A condition'); body(s.body, scopes, gives); break;
        case 'block': body(s.body, scopes, gives); break;
        case 'return':
          if (!gives) bad('`return` only makes sense inside a function.', s.at);
          else if (!s.e) { if (real(gives).t !== 'none') bad('Elsewhere this function gives something back, so here it has to as well.', s.at); } else {
            const t = value(s.e);
            if (!same(gives, t)) bad(`Elsewhere this function gives ${an(gives)}, and here ${an(t)}.`, s.e.at);
          }
          break;
        case 'do': expr(s.e);
      }
    }
    return here;
  };
  const names: { main: Set<string> } = { main: new Set(p.main.flatMap((s) => (s.k === 'let' ? [s.name] : []))) };
  for (const f of fns.values()) {
    body(f.def.body, [new Map(f.def.params.map((n, i) => [n, f.inputs[i]!]))], f.gives);
    if (f.gives !== NONE && !always(f.def.body)) bad(`Not every way through \`${f.def.name}\` ends in a \`return\`.`, f.def.at);
  }
  const main = body(p.main, [], null);
  for (const s of simple) { const r = real(s.type); if (r.t === 'gap') r.is = INT; else if (r.t !== 'int' && r.t !== 'bool') bad(`${s.what}, and this is ${an(r)}.`, s.at); if (s.print) prints.set(s.print, real(s.type).t === 'bool' ? 'bool' : 'int'); }
  errors.sort((a, b) => a.at.line - b.at.line || a.at.col - b.at.col);
  return { errors, fns: Object.fromEntries([...fns].map(([n, f]) => [n, { inputs: f.inputs, gives: f.gives }])), main: Object.fromEntries(main), prints };
}

const returns = (body: readonly Stmt[]): boolean => body.some((s) => (s.k === 'return' && s.e !== null) || (s.k === 'if' && (returns(s.yes) || (s.no !== null && returns(s.no)))) || ((s.k === 'while' || s.k === 'block') && returns(s.body)));
const an = (t: Type): string => { const r = real(t); return r.t === 'int' ? 'a number' : r.t === 'bool' ? 'true or false' : r.t === 'none' ? 'nothing' : r.t === 'list' ? `a ${many(r).replace('lists', 'list')}` : 'of a type that isn’t known yet'; };
const many = (t: Type): string => { const r = real(t); return r.t === 'int' ? 'numbers' : r.t === 'bool' ? 'truth values' : r.t === 'list' ? `lists${real(r.of).t === 'gap' ? '' : ` of ${many(r.of)}`}` : 'things'; };
const count = (n: number) => (n === 0 ? 'no inputs' : n === 1 ? 'one input' : `${n} inputs`);
function builtin(f: string, gap: () => Type): FnType {
  const of = gap();
  const list: Type = { t: 'list', of };
  return ({ print: { inputs: [of], gives: NONE }, write: { inputs: [{ t: 'list', of: INT }], gives: NONE }, len: { inputs: [list], gives: INT }, list: { inputs: [INT, of], gives: list }, dot: { inputs: [INT, INT], gives: NONE }, undot: { inputs: [INT, INT], gives: NONE }, key: { inputs: [], gives: INT } } as Record<string, FnType>)[f]!;
}
/** One letter wrong, missing, too many or swapped. */
function slip(a: string, b: string): boolean {
  if (Math.max(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
