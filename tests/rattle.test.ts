import { describe, expect, it } from 'vitest';
import type { PromiseCard, SpotsCard } from '../src/engine/types';
import { jobOf, judgeAnswer, pasteText, waitFor, type Answer, type JobBackend } from '../src/rattle/jobs';
import { failsAt, judgePromise } from '../src/rattle/promise';
import { judgeSpots, pieces, spotLines } from '../src/rattle/spots';
import { antt } from './antt';

const LARGER: PromiseCard = {
  id: 'x', kind: 'promise', prompt: 'What does `larger` promise?',
  start: ['abbrev Post : ℕ → ℕ → ℕ → Type 0', 'Post x y result = ?'],
  solution: ['abbrev Post : ℕ → ℕ → ℕ → Type 0', 'Post x y result = (x ≤ result) × (y ≤ result) × ((result ≡ x) ⊎ (result ≡ y))'],
  proofs: [
    { claim: 'The right function keeps it', lines: ['holds : (x y : ℕ) → Post x y (cond (ltb x y) y x)', 'holds x y = grind'], says: 'A function that’s right breaks your promise.' },
    { claim: 'One that adds them breaks it', lines: ['sums : Post 3 5 8 → ⊥', 'sums h = grind'], says: 'A function that adds them keeps your promise too.' },
  ],
  others: [],
};
const HEAD = LARGER.solution[0]!;
const KEEP: PromiseCard = {
  id: 'y', kind: 'promise', prompt: 'What stays true?', start: ['abbrev Inv : ℕ → ℕ → ℕ → Type 0', 'Inv n i s = ?'], solution: ['abbrev Inv : ℕ → ℕ → ℕ → Type 0', 'Inv n i s = (s ≡ 3 * i) × (i ≤ n)'],
  proofs: [
    { claim: 'It’s kept', lines: ['keep : (n i s : ℕ) → Inv n i s → i < n → Inv n (i + 1) (s + 3)', 'keep n i s h lt = grind'], says: 'One round breaks it.' },
    { claim: 'It’s enough', lines: ['end : (n i s : ℕ) → Inv n i s → n ≤ i → s ≡ 3 * n', 'end n i s h ge = grind'], says: 'It isn’t enough at the end.' },
  ],
  others: [],
};

describe('promises', () => {
  it('are judged by proofs about them', async () => {
    const a = await antt();
    const check = (f: string) => a.check(f);
    const judge = (c: PromiseCard, mine: string) => judgePromise(c, mine, check);
    expect(await judge(LARGER, LARGER.solution.join('\n'))).toMatchObject({ ok: true });
    // Said another way.
    expect(await judge(LARGER, `${HEAD}\nPost a b r = r ≡ cond (leb b a) a b`)).toMatchObject({ ok: true });
    const weak = await judge(LARGER, `${HEAD}\nPost x y result = (x ≤ result) × (y ≤ result)`);
    expect(weak).toMatchObject({ ok: false, says: LARGER.proofs[1]!.says });
    expect(await judge(LARGER, `${HEAD}\nPost x y result = result ≡ x`)).toMatchObject({ ok: false, says: LARGER.proofs[0]!.says });
    // A hole, a slip and a changed first line aren't failed proofs.
    for (const mine of [LARGER.start.join('\n'), `${HEAD}\nPost x y result = (x ≤ result`, `${HEAD}\nPost x y result = bigger x y`]) {
      const j = await judge(LARGER, mine);
      expect(j.ok).toBe(false);
      expect(j.proof, mine).toBeUndefined();
    }
    expect((await judge(LARGER, 'abbrev Post : ℕ → ℕ → Type 0\nPost x y = x ≤ y')).says).toMatch(/first line/);
    expect((await judge(LARGER, `${HEAD}\naxiom Post2 : ⊥`)).says).toMatch(/axiom/);
  }, 120_000);

  it('can’t be talked round by giving the signs another meaning', async () => {
    const a = await antt();
    const check = (f: string) => a.check(f);
    const weak = `${HEAD}\nPost x y result = result ≡ result`;
    for (const trick of ['data ⊥ : Type 0 where\n  yes : ⊥', 'abbrev ⊥ : Type 0\n⊥ = Unit {0}', 'abbrev ¬◌ : Type 0 → Type 0\n¬ A = A', 'use std.Bool\nmod _ (⊥ : Type 0) (yes : ⊥) where']) expect((await judgePromise(LARGER, `${trick}\n\n${weak}`, check)).ok, trick).toBe(false);
    expect((await judgePromise(LARGER, `data ⊥ : Type 0 where\n  yes : ⊥\n\n${weak}`, check)).says).toMatch(/another meaning/);
    // A helper may be called like one of the proofs, and one without `abbrev` gets told so.
    expect(await judgePromise(LARGER, `abbrev sums : ℕ → ℕ\nsums x = x\n\n${HEAD}\nPost x y result = (sums x ≤ result) × (y ≤ result) × ((result ≡ x) ⊎ (result ≡ y))`, check)).toMatchObject({ ok: true });
    expect((await judgePromise(LARGER, LARGER.solution.join('\n').replace('abbrev ', ''), check)).says).toMatch(/Put `abbrev`/);
  }, 120_000);

  it('show the numbers at which an invariant fails', async () => {
    const a = await antt();
    const check = (f: string) => a.check(f);
    expect(await judgePromise(KEEP, KEEP.solution.join('\n'), check)).toMatchObject({ ok: true });
    const wrong = await judgePromise(KEEP, `${KEEP.start[0]}\nInv n i s = (s ≡ 2 * i) × (i ≤ n)`, check);
    expect(wrong.says).toBe('One round breaks it.');
    expect(wrong.at!.map((x) => x.at)).toEqual(expect.arrayContaining(['i', 'n']));
    const short = await judgePromise(KEEP, `${KEEP.start[0]}\nInv n i s = s ≡ 3 * i`, check);
    expect(short.says).toBe('It isn’t enough at the end.');
    const at = Object.fromEntries(short.at!.map((x) => [x.at, Number(x.value)]));
    expect(at.i).toBeGreaterThan(at.n!);
  }, 120_000);

  it('read both ways in which tactics give numbers', () => {
    expect(failsAt('`omega`: the goal does not follow from what it read. All of that holds, and the goal fails, at `s` = 0, `i` = 0, `n` = 1. It read 2 hypotheses')).toEqual([{ at: 's', value: '0' }, { at: 'i', value: '0' }, { at: 'n', value: '1' }]);
    expect(failsAt('The hypotheses hold, and the goal fails, where it asks for `s ≡ 3 * n`, at `s` = `3`, `n` = `0`, `i` = `1`')).toEqual([{ at: 's', value: '3' }, { at: 'n', value: '0' }, { at: 'i', value: '1' }]);
    expect(failsAt('The hypotheses hold, and the goal fails, where it asks for `⊥`')).toEqual([]);
  });
});

describe('places in a program', () => {
  const card: SpotsCard = { id: 'z', kind: 'spots', prompt: 'x', crate: { program: ['let a = ⟦x + 1⟧;', 'let b = ⟦v[i]⟧ + ⟦1⟧;'] }, right: [0, 1] };
  it('are found, and judged', () => {
    expect(pieces(card.crate.program).filter((p) => p.spot !== undefined).map((p) => p.text)).toEqual(['x + 1', 'v[i]', '1']);
    expect(pieces(card.crate.program).map((p) => p.text).join('')).toBe('let a = x + 1;\nlet b = v[i] + 1;');
    expect(spotLines(card.crate.program)).toEqual([1, 2, 2]);
    expect(judgeSpots(card, [1, 0])).toEqual({ ok: true });
    expect(judgeSpots(card, [0])).toMatchObject({ ok: false, says: expect.stringMatching(/one is missing/) });
    expect(judgeSpots(card, [0, 1, 2])).toMatchObject({ ok: false, says: expect.stringMatching(/doesn’t belong/) });
    expect(judgeSpots({ ...card, right: [2] }, [0])).toMatchObject({ ok: false, says: 'Not there.' });
  });
});

describe('the runner', () => {
  const good: Answer = { proved: true, says: [], open: [], out: 'hi\n', code: 0 };
  it('has its answers judged', () => {
    expect(judgeAnswer(good, 'hi')).toMatchObject({ ok: true });
    for (const [a, says] of [[{ ...good, out: 'ho' }, /doesn’t print/], [{ ...good, proved: false, open: ['x'] }, /something to prove/], [{ ...good, proved: false, says: [{ line: 1, text: 'no' }] }, /refuses/], [{ ...good, proved: false, trouble: 'Too slow.' }, /Too slow/], [{ ...good, proved: false }, /end of its proof/]] as const) expect(judgeAnswer(a as Answer, 'hi')).toMatchObject({ ok: false, says: expect.stringMatching(says) });
  });
  it('gets programs without the marks', () => {
    expect(jobOf({ program: ['⟦a⟧ + b'] }, '1')).toEqual({ id: '1', crate: { program: ['a + b'] } });
    expect(JSON.parse(pasteText({ program: ['⟦a⟧ + "b"'] }).split('\n')[1]!)).toEqual({ program: ['a + "b"'] });
  });
  it('is asked until it answers, or until nobody waits any more', async () => {
    let asked = 0;
    const b: JobBackend = { add: async () => {}, answer: async () => (++asked < 3 ? null : good) };
    const naps: number[] = [];
    expect(await waitFor(b, '1', () => false, async (ms) => { naps.push(ms); })).toBe(good);
    expect(naps).toHaveLength(2);
    asked = -1000;
    expect(await waitFor(b, '1', () => asked > -990, async () => {})).toBeNull();
    expect(await waitFor(b, '1', () => false, async () => {}, 60_000)).toBeNull();
  });
});
