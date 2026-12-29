import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardDef, HeapCard, LiveCard, ShareCard, SprigCard, StackCard, StemCard } from '../src/engine/types';
import { askedStacks, heapAnswer, judgeBrackets, judgeHeap, judgeLive, judgeShare, judgeSprig, judgeStack, judgeStem, neededAfter, shareOf } from '../src/sprig/cards';
import { python } from './pyodide';
import { courseOf } from './pythonCourse';

const base = { id: 'x', prompt: 'x' };
describe('the cards of Course 16', () => {
  it('takes any program that does the same', () => {
    const c: SprigCard = { ...base, kind: 'sprig', given: ['let n = 3;'], start: [''], solution: ['print(n * 2);'], tests: [{}], uses: [], others: [['print(n);']] };
    expect(judgeSprig(c, 'print(n + n);').verdict.ok).toBe(true);
    expect(judgeSprig(c, 'print(6);\n// done').verdict.ok).toBe(true);
    expect(judgeSprig(c, 'print(n);')).toMatchObject({ verdict: { ok: false }, got: { out: '3\n' }, want: { out: '6\n' } });
    // Mistakes are counted from the learner's own first line.
    expect(judgeSprig(c, '\nprint(m);').errors[0]!.at.line).toBe(2);
    expect(judgeSprig({ ...c, uses: ['*'] }, 'print(n + n);').verdict).toEqual({ ok: false, says: 'This card asks for `*`.' });
    expect(judgeSprig({ ...c, without: ['+'] }, 'print(n + n);').verdict.ok).toBe(false);
    expect(judgeSprig({ ...c, tests: [{ with: ['print(twice(1));'] }], solution: ['fn twice(x) { return x + x; }'] }, 'fn double(x) { return x + x; }').verdict).toMatchObject({ ok: false, says: expect.stringMatching(/doesn’t fit what’s below it/) });
    const s: SprigCard = { ...c, tongue: 'spati', given: ['li ci goi ny', '.i'], solution: ["ko ciska li ny su'i ny"], uses: ["su'i"] };
    expect(judgeSprig(s, "ko ciska li ny su'i ci").verdict.ok).toBe(true);
    expect(judgeSprig(s, 'ko ciska li xa').verdict.ok).toBe(false);
  });
  it('compares what the stack machine leaves behind', () => {
    const c: StemCard = { ...base, kind: 'stem', start: [''], solution: ['get 0', 'push 2', 'mul', 'print'], tests: [{ slots: [4] }, { slots: [0] }], most: 4 };
    expect(judgeStem(c, 'push 2\nget 0\nmul\nprint').verdict.ok).toBe(true);
    expect(judgeStem(c, 'get 0\nget 0\nadd\nprint').verdict.ok).toBe(true);
    expect(judgeStem(c, 'push 8\nprint').verdict.ok).toBe(false);
    expect(judgeStem(c, 'get 0\npush 0\nadd\npush 2\nmul\nprint').verdict).toMatchObject({ says: 'It works, with 6 instructions. 4 are enough.' });
    expect(judgeStem(c, 'get 0\npush 2\nmul\ndup\nprint').says).toEqual(['At the end the stack holds `8`, not nothing.']);
    expect(judgeStem(c, 'get 0\nmultiply').verdict.ok).toBeNull();
    expect(judgeStem(c, '').verdict.ok).toBeNull();
  });
  it('knows what’s on the stack', () => {
    const c: StackCard = { id: 'x', kind: 'stack', code: ['push 7', 'push 2', 'sub', 'print'], ask: [2, 3, 4] };
    expect(askedStacks(c)).toEqual([['7', '2'], ['5'], []]);
    expect(judgeStack(c, ['7, 2', ' 5 ', '']).ok).toBe(true);
    expect(judgeStack(c, ['2 7', '5', ''])).toMatchObject({ ok: false, says: expect.stringMatching(/other way round/) });
    expect(judgeStack(c, ['7 2', '-5', '1'])).toMatchObject({ ok: false, says: expect.stringMatching(/2 lines/) });
  });
  it('sees brackets, however many there are', () => {
    const c = { id: 'x', kind: 'brackets', expr: '1 + 2 * 3 - 4' } as const;
    expect(judgeBrackets(c, '(1 + (2 * 3)) - 4').ok).toBe(true);
    expect(judgeBrackets(c, '(((1) + (2 * 3)) - 4)').ok).toBe(true);
    expect(judgeBrackets(c, '1 + (2 * 3) - 4')).toMatchObject({ ok: false, says: expect.stringMatching(/one pair/) });
    expect(judgeBrackets(c, '1 + (2 * (3 - 4))').ok).toBe(false);
    expect(judgeBrackets(c, '(1 + 2 * 3 - 4').ok).toBeNull();
    expect(judgeBrackets(c, '1 + (2 * 4) - 4').ok).toBeNull();
  });
  it('finds what’s still needed, and shares registers', () => {
    const c: LiveCard = { id: 'x', kind: 'live', code: ['a = 1', 'b = a + 1', 'a = b * 2', 'return a'], after: [2, 3] };
    expect([neededAfter(c.code, 2), neededAfter(c.code, 3)]).toEqual([['b'], ['a']]);
    expect(judgeLive(c, [['b'], ['a']]).ok).toBe(true);
    expect(judgeLive(c, [['a', 'b'], ['a']])).toMatchObject({ ok: false, says: expect.stringMatching(/`a` isn’t needed/) });
    expect(judgeLive(c, [[], ['a']])).toMatchObject({ ok: false, says: expect.stringMatching(/missing/) });
    const s: ShareCard = { id: 'x', kind: 'share', code: ['a = 1', 'b = 2', 'c = a + b', 'return c'], registers: 2 };
    expect(judgeShare(s, { a: 0, b: 1, c: 0 }).ok).toBe(true);
    expect(judgeShare(s, { a: 0, b: 1, c: 1 }).ok).toBe(true);
    expect(judgeShare(s, { a: 0, b: 0, c: 1 }).ok).toBe(false);
    expect(judgeShare(s, { a: 0, b: 1 }).ok).toBeNull();
    expect(judgeShare(s, { a: 0, b: 1, c: -1 }).ok).toBe(false);
    expect(judgeShare(s, shareOf(s)).ok).toBe(true);
  });
  it('plays garbage collector', () => {
    const c: HeapCard = { ...base, kind: 'heap', heap: { roots: [{ name: 'x', to: 'A' }, { name: 'y', to: 'C' }], things: [{ id: 'A', holds: ['B'] }, { id: 'B', holds: [] }, { id: 'C', holds: ['D'] }, { id: 'D', holds: ['C'] }, { id: 'E', holds: ['B'] }] }, ask: 'swept' };
    expect(heapAnswer(c)).toEqual(['E']);
    expect(judgeHeap(c, ['E']).ok).toBe(true);
    expect(judgeHeap(c, ['E', 'B'])).toMatchObject({ ok: false, says: expect.stringMatching(/get at `B`/) });
    const f: HeapCard = { ...c, heap: { ...c.heap, things: c.heap.things.slice(0, 4) }, ask: 'freed', dropped: ['x', 'y'] };
    expect(heapAnswer(f).sort()).toEqual(['A', 'B']);
    expect(judgeHeap(f, ['A', 'B', 'C'])).toMatchObject({ ok: false, says: expect.stringMatching(/doesn’t drop/) });
    const m: HeapCard = { ...c, ask: 'moved' };
    expect(heapAnswer(m)).toEqual(['A', 'C', 'B', 'D']);
    expect(judgeHeap(m, ['A', 'B', 'C', 'D'])).toMatchObject({ ok: false, says: expect.stringMatching(/first 1 is right/) });
  });
  it('refuses, on every card, the wrong answers that were thought of', () => {
    const cards = courseOf('compilers').decks.flatMap((d) => d.cards) as CardDef[];
    for (const c of cards) {
      if (c.kind === 'sprig') { expect(judgeSprig(c, c.solution.join('\n')).verdict.ok, c.id).toBe(true); for (const o of c.others ?? []) expect(judgeSprig(c, o.join('\n')).verdict.ok, c.id).toBe(false); }
      if (c.kind === 'stem') { expect(judgeStem(c, c.solution.join('\n')).verdict.ok, c.id).toBe(true); for (const o of c.others ?? []) expect(judgeStem(c, o.join('\n')).verdict.ok, c.id).toBe(false); }
      if (c.kind === 'share') expect(judgeShare(c, shareOf(c)).ok, c.id).toBe(true);
    }
  });
  it('has a compiler in Python that does what the app’s does', async () => {
    const names = ['sprig_words', 'sprig_tree', 'sprig_run', 'sprig_types', 'stem_code', 'stem_run', 'twig_parts', 'twig_code', 'twig_run', 'sprig_better', 'sprig_three'];
    const files = Object.fromEntries([...names.map((n) => `${n}.py`), 'programs.json'].map((n) => [n, readFileSync(`content/python/files/${n}`, 'utf8')]));
    const r = (await python()).run({ files, program: `import json
import sprig_run, stem_run, twig_run
from sprig_better import *
from sprig_three import *
from stem_code import stem
from twig_code import twig
from sprig_types import mistakes
tried = 0
for p in json.load(open("programs.json")):
    text = p["text"]
    if mistakes(text): print("MISTAKE", text)
    for way in (sprig_run.run(text), stem_run.run(stem(text))):
        if way != p["out"]: print("DIFFERS", text, repr(way))
    if tried < 12 and twig_run.run(twig(text)) != p["out"]: print("TWIG DIFFERS", text)
    tried += 1
print(tried)` });
    expect([r.error, r.stopped, r.out]).toEqual([null, false, '40\n']);
  }, 120_000);
});
