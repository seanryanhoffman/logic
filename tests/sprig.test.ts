import { describe, expect, it } from 'vitest';
import { build, runBy, understand, type Way } from '../src/sprig';
import { check, showFn } from '../src/sprig/check';
import { counts, freed, lost, moved, swept, type Heap } from '../src/sprig/heap';
import { bracketed, parse, parseExpr } from '../src/sprig/read';
import { readStem, Stem, stemText, toStem } from '../src/sprig/stem';
import { better, clashes, needed, readThree, share, show, toThree } from '../src/sprig/three';
import { randomProgram } from './sprigPrograms';

const says = (text: string) => understand(text).errors.map((e) => `${e.at.line}:${e.at.col} ${e.message}`);
const WAYS: Way[] = ['tree', 'stem', 'twig', 'window', 'fast'];
/** What a program does, which has to be the same whichever way it runs. */
function does(text: string, key = 0): { out: string; error: string | null; line: number | undefined; screen: number[] } {
  const u = understand(text);
  expect(u.errors.map((e) => e.message), text).toEqual([]);
  const all = WAYS.map((w) => { const r = runBy(w, u.program!, u.checked!, 12_000_000, key); return { out: r.out, error: r.error?.message ?? null, line: r.error?.at.line, screen: r.screen }; });
  all.forEach((r, i) => expect(r, `${WAYS[i]}\n${text}`).toEqual(all[0]));
  return all[0]!;
}
const out = (text: string) => does(text).out.trim().split('\n').join(' ');

describe('reading Sprig', () => {
  it('knows which sign binds more tightly', () => {
    for (const [a, b] of [['1 + 2 * 3', '1 + (2 * 3)'], ['8 - 3 - 2', '(8 - 3) - 2'], ['not a == b and c or d', '((not (a == b)) and c) or d'], ['-a * b', '(-a) * b'], ['-x[1] + f(2, 3)[0]', '(-x[1]) + f(2, 3)[0]'], ['a < b and b < c', '(a < b) and (b < c)'], ['1 - (2 - 3)', '1 - (2 - 3)']]) expect(bracketed(parseExpr(a!))).toBe(b);
  });
  it('says what’s wrong and where, and goes on', () => {
    expect(says('let x = 3\nprint(x);')).toEqual(['1:10 Here a semicolon is missing at the end. Instead there’s `print`.']);
    expect(says('let = 3;\nlet y = (1 + ;\nprint(2);\nlet z 4;')).toEqual(['1:5 Here a name should stand, not `=`.', '2:14 Here a value should stand, not `;`.', '4:6 Here `=` is missing with the value of `z`. Instead there’s `4`.']);
    expect(says('if 1 < 2 {\n  print(1);')).toEqual(['1:10 This curly bracket is never closed.']);
    expect(says('print(1 < 2 < 3);')[0]).toMatch(/Comparisons can’t stand in a row/);
    expect(says('let a = 1 ! 2;')[0]).toMatch(/writes `not`/);
    expect(says('1 + 2;')[0]).toMatch(/nothing is done with it/);
    expect(says('}\nprint(40000);')).toHaveLength(2);
  });
});

describe('checking Sprig', () => {
  it('works out types that nobody wrote down', () => {
    const f = (text: string, n: string) => { const c = check(parse(text)); expect(c.errors).toEqual([]); return showFn(c.fns[n]!); };
    expect(f('fn f(x, y) { return x < y; }', 'f')).toBe('(int, int) → bool');
    expect(f('fn f(l, i) { return l[i]; }', 'f')).toBe('(list of a, int) → a');
    expect(f('fn f(x) { print(x); }', 'f')).toBe('(int) → nothing');
    expect(f('fn f(x) { if x == [1][0] { return [x]; } return g(x); } fn g(y) { return [y]; }', 'g')).toBe('(int) → list of int');
  });
  it('finds mistakes before anything runs', () => {
    expect(says('let x = 1 + true;')).toEqual(['1:13 Each side of `+` has to be a number, and this is true or false.']);
    expect(says('let count = 1;\nprint(cuont);')).toEqual(['2:7 There’s no `cuont` here. Do you mean `count`?']);
    expect(says('fn f(x) { if x < 1 { return 2; } }')).toEqual(['1:4 Not every way through `f` ends in a `return`.']);
    expect(says('let n = 3;\nfn f() { return n; }')[0]).toMatch(/A function sees only its own names/);
    expect(says('let l = [1, 2];\nl[0] = true;')[0]).toMatch(/list of numbers, and the new value is true or false/);
    expect(says('fn f(x) { return 1; }\nprint(f(1, 2));')[0]).toBe('2:7 `f` takes one input, and here are 2.');
    expect(says('let l = [];\nl = [l];')[0]).toMatch(/is a list/);
    expect(says('fn f(a) { print(a); }\nlet x = f(1);')[0]).toMatch(/gives nothing back/);
    expect(says('print([1]);')[0]).toMatch(/For a text there’s `write`/);
    expect(says('let x = 1; let x = 2;')[0]).toMatch(/leave out `let`/);
    expect(says('while 1 { }')[0]).toMatch(/A condition has to be true or false/);
  });
});

describe('running Sprig', () => {
  it('means the same whichever way it runs', () => {
    expect(out('print(-7 / 2); print(-7 % 2); print(7 / -2); print(7 % -2); print(32767 + 1); print(-32767 - 1); print(300 * 300);')).toBe('-4 1 -4 -1 -32768 -32768 24464');
    expect(out('fn fib(n) { if n < 2 { return n; } return fib(n - 1) + fib(n - 2); } print(fib(12));')).toBe('144');
    expect(out('let x = 1; { let x = 2; print(x); } print(x); for i in 0..3 { let x = i; print(x); } print(x);')).toBe('2 1 0 1 2 1');
    expect(out('let a = [1, 2]; let b = a; b[0] = 9; print(a[0]); print(len(a)); let c = list(3, a); c[1][1] = 7; print(a[1]);')).toBe('9 2 7');
    expect(out('fn no(x) { print(x); return false; } print(no(1) and no(2)); print(not no(3) or no(4)); print(true == (1 < 2));')).toBe('1 false 3 true true');
    expect(does('write("Sprig’s\n".x");'.replace('\n".x', '')).out).toBe('Sprig’s');
    expect(out('fn many(a, b, c, d, e, f, g) { return a - b + c - d * e - f * g; } print(many(1, 2, 3, 4, 5, 6, 7));')).toBe('-60');
    const s = does('for i in -2..18 { dot(i, i); } undot(3, 3); if key() == 65 { dot(15, 0); }', 65).screen;
    expect(s.slice(0, 4)).toEqual([0x8001, 0x4000, 0x2000, 0]);
  });
  it('stops with the same trouble in the same line', () => {
    for (const [text, message, line] of [['let x = 0;\nprint(5 / x);', 'divides by nought', 2], ['let l = [1, 2];\nlet i = 2;\nprint(l[i]);', 'no place 2 in a list of 2', 3], ['let l = [1];\nl[-1] = 3;', 'no place -1', 2], ['let n = -1;\nlet l = list(n, 0);', 'fewer than no places', 2], ['let l = [1];\nwhile true {\n  l = list(3000, 1);\n}', 'no memory left', 3]] as const) {
      const r = does(text);
      expect(r.error, text).toContain(message);
      expect(r.line, text).toBe(line);
    }
    const u = understand('fn f(n) { return f(n + 1); }\nprint(f(0));');
    for (const w of WAYS) expect(runBy(w, u.program!, u.checked!, 4_000_000).error?.message, w).toMatch(/inside one another/);
  });
  it('agrees with itself on programs made at random', () => {
    for (let i = 5000; i < 5150; i++) does(randomProgram(i));
  }, 120_000);
  it('gets faster on the way', () => {
    const u = understand('let s = 0;\nfor i in 0..1000 { s = s + i; }\nprint(s);');
    const steps = WAYS.map((w) => runBy(w, u.program!, u.checked!).steps);
    expect(steps[3]!).toBeLessThan(steps[2]! / 3);
    expect(steps[4]!).toBeLessThan(steps[3]! / 2);
  });
  it('divides rightly at the edges on Twig', () => {
    const edge = [-32768, -32767, -16385, -7, -1, 1, 2, 7, 16384, 16385, 32766, 32767];
    const e = (n: number) => (n === -32768 ? '(-32767 - 1)' : String(n));
    does(`fn d(a, b) { print(a / b); print(a % b); print(a * b); print(a < b); }\n${edge.flatMap((a) => edge.map((b) => `d(${e(a)}, ${e(b)});`)).join('\n')}`);
  });
  it('copes with long programs and many names', () => {
    const many = Array.from({ length: 60 }, (_, i) => `  let v${i} = x + ${i};`).join('\n');
    expect(out(`fn f(x) {\n${many}\n  while x > 0 {\n    x = x - 1;\n${Array.from({ length: 60 }, (_, i) => `    v${i} = v${i} + v${(i + 1) % 60} % 7;`).join('\n')}\n  }\n  return v0 + v59 + v30;\n}\nprint(f(3));`)).toMatch(/^\d+$/);
  });
});

describe('the stack machine', () => {
  it('reads what it writes', () => {
    const u = understand('fn f(a, b) { let c = a * b; return c > 3 and a != b; }\nprint(f(2, 3));');
    const code = toStem(u.program!, u.checked!.prints);
    const back = readStem(stemText(code));
    expect(back.errors).toEqual([]);
    expect(stemText(back.code)).toBe(stemText(code));
    expect(new Stem(back.code).run(1000).out).toBe('true\n');
  });
  it('names mistakes', () => {
    const e = (t: string) => readStem(t).errors.map((x) => x.message);
    expect(e('push')).toEqual(['Behind `push` stands one number.']);
    expect(e('ad')).toEqual(['There’s no instruction `ad`.']);
    expect(e('jump there')).toEqual(['There’s no label `there`.']);
    expect(new Stem(readStem('push 1\nadd').code).run(10).error?.message).toMatch(/nothing on the stack/);
  });
});

describe('names and registers', () => {
  const code = readThree('a = 1\nb = 2\nagain:\nc = a + b\na = b\nb = c\njz c, end\njump again\nend:\nreturn b').code;
  it('finds out what’s still needed', () => {
    const n = needed(code).map((s) => [...s].sort().join(''));
    expect(n).toEqual(['a', 'ab', 'ab', 'bc', 'ac', 'abc', 'ab', 'ab', 'b', '']);
    expect([...clashes(code).get('c')!].sort()).toEqual(['a', 'b']);
  });
  it('shares registers so that nothing is overwritten', () => {
    for (let i = 0; i < 80; i++) {
      const u = understand(randomProgram(i));
      for (const b of toThree(toStem(u.program!, u.checked!.prints))) {
        const c = better(b.code);
        const g = clashes(c, b.params);
        const s = share(c, b.params);
        for (const [x, ys] of g) for (const y of ys) if (s.get(x)) expect(s.get(x), `${x} and ${y}`).not.toBe(s.get(y));
        const back = readThree(c.map(show).join('\n'));
        expect(back.bad).toEqual([]);
        expect(back.code.map(show)).toEqual(c.map(show));
      }
    }
  });
  it('drops what’s known beforehand', () => {
    expect(better(readThree('t0 = 2\nt1 = 3\nt2 = t0 * t1\nx = t2\nt3 = x + 0\nprint(t3)\nstop').code).map(show)).toEqual(['  print(6)', '  stop']);
  });
  it('builds something that Twig can hold', () => {
    const u = understand('print(1);');
    for (const w of ['twig', 'window', 'fast'] as const) expect(build(u.program!, u.checked!, w).words.length).toBeLessThan(120);
  });
});

describe('memory', () => {
  const h: Heap = { roots: [{ name: 'x', to: 'a' }, { name: 'y', to: 'd' }], things: [{ id: 'a', holds: ['b'] }, { id: 'b', holds: ['a', 'c'] }, { id: 'c', holds: [] }, { id: 'd', holds: ['c'] }, { id: 'e', holds: ['f'] }, { id: 'f', holds: ['e'] }, { id: 'g', holds: ['f'] }] };
  it('knows what may go', () => {
    expect(swept(h)).toEqual(['e', 'f', 'g']);
    expect(lost(h)).toEqual(['e', 'f']);
    expect(freed(h, ['x'])).toEqual([]);
    expect(freed(h, ['y'])).toEqual(['d']);
    expect(counts(h).get('c')).toBe(2);
    expect(moved(h)).toEqual(['a', 'd', 'b', 'c']);
  });
});

describe('what the checker and the reader say', () => {
  const says = (t: string) => understand(t).errors.map((e) => `${e.at.line}: ${e.message}`);
  it('lets nothing stand where a value has to be', () => {
    for (const t of ['let x = [print(1)];', 'let y = list(2, print(1));', 'fn f(a) { return a; } f(print(1));', 'print(print(1));', 'let x = [1]; x[0] = print(1);']) expect(says(t), t).toEqual(['1: `print` gives nothing back, so there’s no value here.']);
  });
  it('says it once if a bracket is missing above some functions', () => {
    expect(says('fn a() {\n  if true {\n    print(1);\n}\nfn b() { print(2); }\nfn c() { print(3); }\nb();')).toEqual(['1: This curly bracket isn’t closed before the next function begins.']);
  });
  it('knows the usual slip in a condition', () => expect(says('let n = 3; if n = 3 { print(1); }')).toEqual(['1: `=` gives a name a new value. To compare, write `==`.']));
});
