import { describe, expect, it } from 'vitest';
import { readOutput } from '../src/antt/engine';
import { fileOf, firstProblem, judgeAntt, uses } from '../src/antt/explain';
import { antt } from './antt';

const check = async (text: string) => (await antt()).check(text);

describe('AnTT in the app', () => {
  it('accepts a right proof and refuses a wrong one', async () => {
    expect((await check('id : {A : Type 0} → A → A\nid a = a')).ok).toBe(true);
    const r = await check('swap : {A B : Type 0} → A × B → B × A\nswap p = (p.0, p.1)');
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => [e.at?.line, e.kind])).toEqual([[2, 'TypeMismatch'], [2, 'TypeMismatch']]);
  });
  it('shows every hole, also a bare one, and never takes a file with a hole for finished', async () => {
    for (const body of ['f = ?', 'f a = ?', 'f =\n  ?', 'f = λ a. ?']) {
      const r = await check(`f : {A : Type 0} → A → A\n${body}`);
      expect(r.ok, body).toBe(false);
      expect(r.holes, body).toHaveLength(1);
      expect(r.holes[0].text, body).toContain('⊢');
    }
    // The second time it comes from what is kept, and must say the same.
    expect((await check('f : {A : Type 0} → A → A\nf = ?')).holes).toHaveLength(1);
  });
  it('doesn’t call a test of something unfinished a mistake', async () => {
    const file = (body: string) => `from std.Path use ◌≡◌, refl\nfrom std.Nat use ℕ, suc\nf : ℕ → ℕ\nf n = ${body}\ntest : f 3 ≡ 4\nunfolding f\ntest = refl`;
    expect(await check(file('?'))).toMatchObject({ ok: false, stopped: null, errors: [], holes: [{ at: { line: 4 } }], waiting: [{ at: { line: 7 } }] });
    expect(await check(file('n'))).toMatchObject({ ok: false, errors: [{ at: { line: 7 } }], waiting: [] });
    expect(await check(file('suc n'))).toMatchObject({ ok: true, waiting: [] });
  });
  it('names the axioms that a proof rests on', async () => {
    const r = await check('axiom help : ⊥\nall : {A : Type 0} → A\nall = absurd help');
    expect(r).toMatchObject({ ok: true, axioms: ['help'] });
    expect(firstProblem(r)).toMatch(/`help`, which nothing proves/);
  });
  it('refuses what would prove anything', async () => {
    const kinds = async (t: string) => (await check(t)).errors.map((e) => e.kind);
    expect(await kinds('f : ⊥\nf = f')).not.toEqual([]);
    expect(await kinds('data Bad : Type 0 where\n  mk : (Bad → ⊥) → Bad')).toEqual(['NotStrictlyPositive']);
    expect(await kinds('T : Type 0\nT = Type 0')).not.toEqual([]);
  });
  it('is not taken in by a changed signature, an axiom or a word that is not allowed', async () => {
    const card = { id: 'x', kind: 'antt' as const, prompt: '', start: ['f : ⊥ → ⊥', 'f = ?'], solution: ['f : ⊥ → ⊥', 'f x = x'], wants: ['f : ⊥ → ⊥'], without: ['search'] };
    const says = async (t: string) => (await judgeAntt(card, t, check)).says;
    expect(await says('f : ⊥ → ⊥\nf x = x')).toBeNull();
    expect(await says('f : Unit {0} → Unit {0}\nf x = x')).toMatch(/with the type that was asked for/);
    expect(await says('g : ⊥ → ⊥\ng x = x')).toMatch(/there with the type/);
    expect(await says('f : ⊥ → ⊥\nf x = search')).toMatch(/without `search`/);
    expect(await says('axiom f : ⊥ → ⊥')).toMatch(/without `axiom`/);
    expect(await says('f : ⊥ → ⊥\nf x = y')).toMatch(/^Line 2: /);
  });
  it('reads the output', () => {
    const r = readOutput('/work/Lib.antt:3:1: goal ? in `f`\n  a : A\n⊢ B\n/work/Lib.antt:4:2: warning: nothing in this file uses `ap`: take it off\n/work/Lib.antt:5:2: warning: this pattern binds a variable\n/work/Lib.antt:9:9: Scope: `x` is not in scope');
    expect(r.errors).toEqual([{ at: { line: 9, col: 9 }, kind: 'Scope', text: '`x` is not in scope' }]);
    expect(r.warnings).toHaveLength(1);
    expect(r.holes[0].at?.line).toBe(3);
    expect(uses('f x = search -- axiom', ['axiom', 'search'])).toBe('search');
    expect(fileOf({ given: ['a', 'b'] }, 'c')).toBe('a\nb\nc');
  });
});
