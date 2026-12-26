import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PythonEngine, RunJob } from '../src/python/engine';
import { asked, explain, judge, jobFor, outcome, sameOutput, screenOf } from '../src/python/explain';
import { loadLanguage } from './packs';
import { pythonCourse } from './pythonCourse';
import { python } from './pyodide';

let py: PythonEngine;
beforeAll(async () => { py = await python(); });
const run = (program: string, more: Partial<RunJob> = {}) => py.run({ program, ...more });

describe('the Python runner', () => {
  it('runs a program and looks at what it made', () => {
    const r = run('def f(n):\n    return n + 1\nprint(f(1))', { asks: [{ ask: 'f(2)' }, { ask: 'print(5)' }, { ask: 'x = 3' }, { ask: 'x' }] });
    expect(r).toMatchObject({ out: '2\n', error: null, stopped: false });
    expect(r.asks.map(asked)).toEqual(['3', '5', 'None', '3']);
    expect(asked(py.ask('f(10)'))).toBe('11');
  });

  it('starts every run afresh', () => {
    run('import math\nmath.pi = 3\nsecret = 1\nopen("a.txt", "w").write("x")', { files: {} });
    expect(outcome(run('print(secret)'))).toBe('NameError');
    expect(outcome(run('open("a.txt")'))).toBe('FileNotFoundError');
  });

  it('takes typed input, apart from what is printed', () => {
    const r = run('a = input("Name? ")\nprint("coi", a)', { input: ['alis'] });
    expect(r.out).toBe('Name? alis\ncoi alis\n');
    expect(r.said).toBe('coi alis\n');
    expect(run('input()').error).toMatchObject({ type: 'EOFError' });
  });

  it('stops what would never end, the same way every time, and stays usable', () => {
    const endless = 'n = 0\nwhile True:\n    n += 1\n    if n % 1000000 == 0:\n        print(n)';
    const one = run(endless);
    expect(one.stopped).toBe(true);
    expect(run(endless).out).toBe(one.out);
    expect(run('def f(): return f()\nf()').error!.type).toBe('RecursionError');
    expect(run('while True:\n    try:\n        x = 1\n    except Exception:\n        pass').stopped).toBe(true);
    expect(run('x = 1', { asks: [{ ask: '[0 for _ in iter(int, 1)]' }] }).asks[0]!.stopped).toBe(true);
    expect(screenOf(run('while True:\n    print(3)'))).toBe('3\n3\n3\n…');
    expect(run('print("fine")').out).toBe('fine\n');
  });

  it('keeps a flood of printing small', () => {
    expect(run('for i in range(100000):\n    print("x" * 50)').out.length).toBeLessThan(10_000);
  });

  it('explains mistakes in plain English, with the line', () => {
    const first = (program: string) => { const e = run(program).error!; return `${e.line} ${explain(e)}`; };
    expect(first('def f(n)\n    return n')).toMatch(/^1 .*end with a colon/);
    expect(first('x = 1\nprint((x)')).toMatch(/^2 .*no partner/);
    expect(first('x = "abc\nprint(x)')).toMatch(/^1 .*never ends/);
    expect(first('if 1 = 2:\n    pass')).toMatch(/^1 .*write `==`/);
    expect(first('def f():\nreturn 1')).toMatch(/^2 .*has to be indented/);
    expect(first('x = 1\n  y = 2')).toMatch(/^2 .*further in than it should/);
    expect(first('word = 1\nprint(wrd)')).toMatch(/^2 .*Did you mean `word`/);
    expect(first('print("a" + 1)')).toMatch(/join text and a whole number/);
    expect(first('def f(): print(1)\nf() + 1')).toMatch(/^2 .*doesn’t `return` it/);
    expect(first('def f(a, b): pass\nf(1)')).toMatch(/needs one more value: `b`/);
    expect(first('int("dog")')).toMatch(/`int` can’t make a whole number out of `dog`/);
    expect(first('[1][5]')).toMatch(/nothing at that position/);
    expect(first('{"a": 1}["b"]')).toMatch(/has no key `'b'`/);
    expect(first('"abc"[0] = "x"\n')).toMatch(/can’t be changed|stand on the left/);
    expect(first('math.sqrt(4)')).toMatch(/import math/);
    expect(first('x = []\nx.push(1)')).toMatch(/nothing called `push`/);
    expect(first('def f(x):\n    return 1 / x\n\nf(0)')).toMatch(/^2 .*divides by zero/);
  });

  it('judges a program by its tests', () => {
    const says = (program: string, t: Parameters<typeof judge>[0]) => judge(t, py.run(jobFor(t, undefined, undefined, program)));
    const good = 'def f(n):\n    return n / 2';
    expect(says(good, { ask: 'f(1)', gives: '0.5' })).toBeNull();
    expect(says(good, { ask: 'f(4)', gives: '2' })).toMatch(/should give `2`, but it gave `2.0`/);
    expect(says('def f(n):\n    print(n / 2)', { ask: 'f(1)', gives: '0.5' })).toMatch(/it has to `return`/);
    expect(says('def f(n):\n    return "4"', { ask: 'f(1)', gives: '4' })).toMatch(/One is text/);
    expect(says('def f(n):\n    return 0.1 + 0.2', { ask: 'f(1)', gives: '0.3' })).toBeNull();
    expect(says('def f(n):\n    return True', { ask: 'f(1)', gives: '1' })).not.toBeNull();
    expect(says('def f(n):\n    raise ValueError("x")', { ask: 'f(1)', raises: 'ValueError' })).toBeNull();
    expect(says(good, { ask: 'f(1)', raises: 'ValueError' })).toMatch(/should raise/);
    expect(says('print("a ")\nprint()', { prints: 'a' })).toBeNull();
    expect(says('open("b.txt", "w").write("hi")', { leaves: { 'b.txt': 'hi' } })).toBeNull();
    expect(says('x = 1', { leaves: { 'b.txt': 'hi' } })).toMatch(/should be a file `b.txt`/);
    expect(says('while True: pass', { prints: 'a' })).toMatch(/without end/);
  });

  it('counts steps: one for each call and each round of a loop, the same every time', () => {
    const steps = (program: string, ask: string) => py.run({ program, asks: [{ ask }] }).asks[0]!.steps;
    expect(steps('def f(xs):\n    for x in xs: pass', 'f(range(100))')).toBe(101);
    expect(steps('def f(xs):\n    for x in xs: pass', 'f(range(100))')).toBe(101);
    expect(steps('def f(n):\n    return n and f(n - 1)', 'f(50)')).toBe(51);
    expect(steps('def f(xs): return max(xs)', 'f(range(100))')).toBe(1);
    expect(py.run({ program: 'from counting import steps\ndef f(xs):\n    for x in xs: pass\nprint(steps(lambda: f(range(10))))' }).out.trim()).toBe('11');
  });

  it('asks for a faster program, and for one without a given name', () => {
    const slow = 'def has(xs, x):\n    for y in xs:\n        if y == x: return True\n    return False';
    const t = { ask: 'has(range(1000), -1)', gives: 'False', most: 100 };
    const says = (program: string, without?: string[]) => judge(t, py.run({ ...jobFor(t, undefined, undefined, program), without }));
    expect(says(slow)).toMatch(/is right, but .* takes 1,00\d steps, and 100 should be enough/);
    expect(says('def has(xs, x): return x in xs')).toBeNull();
    expect(says('def has(xs, x): return x in xs', ['in'])).toMatch(/without `in` this time \(line 1\)/);
    expect(says('def has(xs, x):\n    return bool(list(xs).count(x))', ['count'])).toMatch(/without `count` this time \(line 2\)/);
    // The `in` of a loop is no membership test, and text doesn't count.
    expect(says('def has(xs, x):\n    for y in range(0): pass\n    return "in" == "count"', ['in', 'count'])).toBeNull();
  });

  it('compares a typed answer with the output', () => {
    expect(sameOutput("['a', 'b']", "['a', 'b']")).toBe(true);
    expect(sameOutput('[“a”, “b”]', "['a', 'b']")).toBe(true);
    expect(sameOutput('1\n2\n', '1\n2')).toBe(true);
    expect(sameOutput('1 2', '1\n2')).toBe(false);
    expect(sameOutput('true', 'True')).toBe(false);
  });
});

describe('the Python course', () => {
  it('names only shared files that exist', () => {
    const names = [...JSON.stringify(pythonCourse).matchAll(/"@(\w+\.\w+)"/g)].map((m) => m[1]!);
    expect(names).toContain('words.tsv');
    for (const n of new Set(names)) expect(existsSync(`content/python/files/${n}`), n).toBe(true);
  });

  it('works with a word list cut from the real dictionary', () => {
    const rows = readFileSync('content/python/files/words.tsv', 'utf8').trimEnd().split('\n').map((l) => l.split('\t'));
    expect(new Set(rows.map((r) => r.length))).toEqual(new Set([4]));
    const { words } = JSON.parse(readFileSync('packs/lojban/dictionary.json', 'utf8')) as { words: { word: string; definition: string }[] };
    const real = new Map(words.map((w) => [w.word, w.definition.replace(/\s+/g, ' ').trim()]));
    for (const [w, , , d] of rows) expect(real.get(w!), w).toBe(d);
  });

  it('has only grammatical Lojban sentences in its programs', async () => {
    const jbo = await loadLanguage('packs/lojban');
    const known = new Set(readFileSync('content/python/files/words.tsv', 'utf8').split('\n').map((l) => l.split('\t')[0]!));
    const texts = [...JSON.stringify(pythonCourse).matchAll(/\\"([a-z', ]+)\\"/g)].map((m) => m[1]!.trim());
    // Three or more dictionary words in a row (names aside) is a sentence, not a list for a program to chew on.
    const lists = ['pa re ci', 'pa re', 'mi klama le zarci le zdani'];
    const said = [...new Set(texts)].filter((t) => t.split(/\s+/).length >= 3 && t.split(/\s+/).every((w) => known.has(w) || /^(alis|djan)$/.test(w)) && !lists.includes(t));
    expect(said.length).toBeGreaterThan(3);
    expect(said.filter((t) => !jbo.parse(t).ok)).toEqual([]);
  });
});
