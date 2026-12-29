import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LessonBlock, SprigCard } from '../src/engine/types';
import { runBy, understand } from '../src/sprig';
import { parseSpati, toSpati } from '../src/sprig/spati';
import { EXAMPLES, SPATI_EXAMPLES } from '../src/ui/sprig/examples';
import { loadLanguage } from './packs';
import { python } from './pyodide';
import { courseOf } from './pythonCourse';
import { bare, randomSpati, terser } from './sprigPrograms';

// Spati's promise: whatever its reader takes is a Lojban text.

const lojban = await loadLanguage('packs/lojban');
const isLojban = (text: string) => { const p = lojban.parse(text); expect(p.ok, text).toBe(true); };
const says = (text: string) => understand(text, 'spati').errors.map((e) => `${e.at.line}:${e.at.col} ${e.message}`);
const out = (text: string) => { const u = understand(text, 'spati'); expect(u.errors.map((e) => e.message), text).toEqual([]); isLojban(text); return runBy('fast', u.program!, u.checked!, 3_000_000).out.trim().split('\n').join(' '); };

describe('Spati', () => {
  it('reads signs from left to right, all alike', () => {
    expect(out("ko ciska li re su'i ci pi'i vo .i ko ciska li re su'i ci bi'e pi'i vo .i ko ciska li re su'i vei ci pi'i vo")).toBe('20 14 14');
    expect(out("ko ciska li paze na'u dilcu te'u mu .i ko ciska li paze na'u ve dilcu te'u mu .i ko ciska li ni'u mu su'i pa .i ko ciska li va'a mu su'i pa")).toBe('3 2 -4 -4');
  });
  it('chooses, repeats and calls', () => {
    expect(out("li ma'o fy boi ny zo'u tu'e va'o lo nu li ny mleca li re zo'u tu'e li ny danfu tu'u .i li ma'o fy boi vei ny vu'u pa ve'o ku'e su'i ma'o fy boi vei ny vu'u re danfu tu'u .i ko ciska li ma'o fy boi pano")).toBe('55');
    expect(out("li ci goi ny .i ca'o lo nu li ny na du li no zo'u tu'e ko ciska li ny .i ny binxo li ny vu'u pa tu'u .i ko ciska lu mi klama .i do stali li'u")).toBe('3 2 1 mi klama .i do stali');
    expect(out("li ze goi xy .i va'o lo nu ge li xy zmadu li ci gi ga li xy du li pa gi li xy du li ze zo'u tu'e ko ciska li pa tu'u .i va'o nai ku zo'u tu'e ko ciska li re tu'u")).toBe('1');
    expect(out('ko ciska lipa\n.i ko ciska li REno')).toBe('1 20');
  });
  it('says what’s wrong and where, and goes on', () => {
    expect(says('li mu goi xy ko ciska li xy')).toEqual(['1:14 Before the next sentence `.i` is missing. Here’s `ko`.']);
    expect(says("li mu goi xy .i zy binxo li pa .i ko cisku li xy")).toEqual(['1:38 Spati doesn’t know the word `cisku`.']);
    expect(says("li mu fe'i re goi xy")[0]).toMatch(/`na'u dilcu`/);
    expect(says("va'o lo nu li pa du li pa zo'u tu'e ko ciska li pa")).toEqual(["1:32 This `tu'e` is never closed with `tu'u`."]);
    expect(says("ko ciska li ma'o fy ni'u ci")).toEqual(["1:18 Close the function’s name with `boi`: `ma'o fy boi …`"]);
    expect(says("ko ciska li ma'o fy boi va'a ci")).toEqual(["1:21 Before `va'a` the function’s name has to be closed with `te'u` instead of `boi`."]);
    expect(says("tu'u .i ko ciska li pa re .i ko ciska li xy pa")).toEqual(["1:1 This `tu'u` closes nothing."]);
    expect(says('ko ciska li xy')).toEqual(['1:13 There’s no `xy` here.']);
    expect(says('li mu')[0]).toMatch(/nothing is done/);
    expect(says('coi munje')[0]).toMatch(/doesn’t know the word `coi`/);
  });
  it('says every tree in Lojban, and reads it back, also in Python', async () => {
    const texts: string[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const tree = randomSpati(seed * 7919);
      const text = terser(toSpati(tree), seed);
      expect(bare(parseSpati(text)), text).toBe(bare(tree));
      isLojban(text);
      texts.push(text);
    }
    const file = (n: string) => readFileSync(`content/python/files/${n}`, 'utf8');
    const files = { ...Object.fromEntries(['sprig_words.py', 'spati_words.py', 'spati_tree.py'].map((n) => [n, file(n)])), 'texts.json': JSON.stringify(texts), 'trees.json': JSON.stringify(texts.map((t) => plainly(parseSpati(t)))) };
    const r = (await python()).run({ files, program: `import json
from spati_tree import spati
def cut(x):
    if isinstance(x, dict): return {k: cut(v) for k, v in x.items()}
    if not isinstance(x, (list, tuple)): return x
    x = list(x)
    if x and x[0] in ("let", "set", "do", "return", "if", "while", "block") and isinstance(x[-1], int): x.pop()
    return [cut(y) for y in x]
for t, want in zip(json.load(open("texts.json")), json.load(open("trees.json"))):
    if cut(list(spati(t))) != want: print("DIFFERS", t)
print("done")` });
    expect([r.error, r.out]).toEqual([null, 'done\n']);
  }, 60_000);
  it('has examples in the Lab that work', () => {
    for (const [name, text] of SPATI_EXAMPLES) { const u = understand(text, 'spati'); expect(u.errors, name).toEqual([]); isLojban(text); }
    const does = (list: [string, string][], name: string, tongue?: 'spati') => { const u = understand(list.find((x) => x[0] === name)![1], tongue); return runBy('tree', u.program!, u.checked!, 1e6).out; };
    for (const both of ['Prime numbers', 'Fibonacci']) expect(does(SPATI_EXAMPLES, both, 'spati')).toBe(does(EXAMPLES, both));
  });
  it('is Lojban wherever the course shows it', () => {
    let seen = 0;
    for (const d of courseOf('compilers').decks) {
      for (const b of (d.lesson ?? []) as LessonBlock[]) if (typeof b === 'object' && 'sprig' in b && b.tongue) { isLojban(b.sprig.join('\n')); seen++; }
      for (const c of d.cards as SprigCard[]) if (c.kind === 'sprig' && c.tongue) for (const t of c.tests) { isLojban([...(c.given ?? []), ...c.solution, ...(t.with ?? [])].join('\n')); seen++; }
    }
    expect(seen).toBeGreaterThan(15);
  });
});

/** A tree as the Python reader writes it, without lines. */
function plainly(p: ReturnType<typeof parseSpati>): unknown {
  type E = Parameters<typeof toSpati>[0]['main'][number];
  const e = (x: unknown): unknown => { const t = x as Extract<E, { k: 'let' }>['e']; return t.k === 'num' ? ['num', t.n] : t.k === 'name' ? ['name', t.name] : t.k === 'un' ? ['neg', e(t.a)] : t.k === 'bin' ? [t.op, e(t.a), e(t.b)] : t.k === 'call' ? ['call', t.f, t.args.map(e)] : null; };
  const s = (x: E): unknown => (x.k === 'let' || x.k === 'set' ? [x.k, x.name, e(x.e)] : x.k === 'do' || x.k === 'return' ? [x.k, e(x.e)] : x.k === 'if' ? ['if', e(x.c), x.yes.map(s), (x.no ?? []).map(s)] : x.k === 'while' ? ['while', e(x.c), x.body.map(s)] : x.k === 'block' ? ['block', x.body.map(s)] : null);
  return [Object.fromEntries(p.fns.map((f) => [f.name, [f.params, f.body.map(s)]])), p.main.map(s)];
}
