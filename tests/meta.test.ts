import { describe, expect, test } from 'vitest';
import { parse, tryParse } from '../src/logic/parse';
import { print } from '../src/logic/print';
import { checkProof } from '../src/logic/proof';
import { parseBarProof } from '../src/logic/barproof';
import { findCounterModel } from '../src/logic/models';
import { entailsTFL } from '../src/logic/truth';
import { holds, numberOf, textOf, trueOf } from '../src/logic/arithmetic';
import { signatureOf } from '../src/logic/syntax';
import type { Formula } from '../src/logic/syntax';
import { evaluate, sayFact, show, wrong } from '../src/meta/sets';
import { clausesOf, Fresh, readClause, refute, resolvents, showClause, subsumes } from '../src/meta/resolution';

describe('sets', () => {
  const calc = (s: string, names = {}) => show(evaluate(s, names));
  test('operations', () => {
    expect(calc('{2, 1, 1}')).toBe('{1, 2}');
    expect(calc('{1,2} ∪ {2,3}')).toBe('{1, 2, 3}');
    expect(calc('{1,2,3} \\ {2}')).toBe('{1, 3}');
    expect(calc('({1,2} ∩ {2,3}) ∪ ∅')).toBe('{2}');
    expect(calc('P({a, b})')).toBe('{∅, {a}, {b}, {a, b}}');
    expect(calc('𝒫(∅)')).toBe('{∅}');
    expect(calc('{1,2} × {a}')).toBe('{⟨1, a⟩, ⟨2, a⟩}');
    expect(calc('{{}, {{}}}')).toBe('{∅, {∅}}');
    expect(calc('A ∪ {3}', { A: evaluate('{1}') })).toBe('{1, 3}');
  });
  test('order and repeats don’t matter, in pairs order does', () => {
    expect(wrong('{1,2} = {2,1,2}')).toBeNull();
    expect(wrong('<1,2> = <2,1>')).toMatch('One side');
    expect(wrong('{1} ∈ {1, 2}')).toMatch('isn’t in');
    expect(wrong('{1} ⊆ {1, 2}')).toBeNull();
    expect(wrong('{1} ⊊ {1}')).toMatch('same set');
  });
  test('facts about functions and relations', () => {
    const names = { f: evaluate('{<1,a>,<2,a>}'), A: evaluate('{1,2}'), B: evaluate('{a,b}') };
    expect(wrong('function(f, A, B)', names)).toBeNull();
    expect(wrong('injective(f)', names)).toMatch('both go to a');
    expect(wrong('not injective(f)', names)).toBeNull();
    expect(wrong('surjective(f, B)', names)).toMatch('b');
    expect(sayFact('not transitive(R)')).toBe('R isn’t transitive');
    expect(wrong('transitive(R)', { R: evaluate('{<1,2>,<2,1>}') })).toMatch('⟨1, 1⟩');
  });
  test('what’s wrong is said', () => {
    for (const s of ['{1, 2', '{1 2}', '1 ∪ {2}', 'A', '<1>', '{1} ∪ {2} ∩ {3}', '{1} \\ {2} \\ {3}', '']) expect(() => evaluate(s), s).toThrow();
    expect(() => evaluate('{1} ∪ {2}', {}, true)).toThrow(/Write it out/);
    expect(show(evaluate('{<1, {2}>}', {}, true))).toBe('{⟨1, {2}⟩}');
  });
});

describe('the language of arithmetic', () => {
  const p = (s: string) => parse(s, true);
  test('is read only when asked, and written with few brackets', () => {
    expect(tryParse('0 = 0').ok).toBe(false);
    expect(tryParse('x < y').ok).toBe(false);
    for (const [s, t] of [["(x+y)' = z*2", '(x + y)′ = z × 0′′'], ['∀x ∃y (x + y) × z = 0', '∀x∃y (x + y) × z = 0'], ['x + (y + z) < w', 'x + (y + z) < w'], ['¬(0 = 0′)', '¬0 = 0′'], ['(x < y ∧ y < z) → x < z', '(x < y ∧ y < z) → x < z'], ['P(0′, x + y)', 'P(0′, x + y)'], ['((0)) = (0)', '0 = 0']] as const) {
      expect(print(p(s))).toBe(t);
      expect(print(p(t))).toBe(t);
    }
    for (const bad of ['0', '0 +', '0 = ', 'x + = 0', '0 = 0 = 0', '999 = 0', '(0 = 0', '∀0 0 = 0']) expect(tryParse(bad, true).ok, bad).toBe(false);
  });
  test('truth, exact where the formula says how far to look', () => {
    expect(holds(p('2 + 2 = 4'))).toEqual({ value: true, sure: true });
    expect(holds(p('∃y y × y = 49'))).toEqual({ value: true, sure: true });
    expect(holds(p('∀x x < x′'))).toEqual({ value: true, sure: false });
    expect(holds(p('∀x x < 5'))).toEqual({ value: false, sure: true });
    expect(holds(p('∀x ∃y (y = x × x ∧ x < y′)')).value).toBe(true);
    expect(trueOf(p('∃y y + y = x'), ['x'], 9).tuples.flat()).toEqual([0, 2, 4, 6, 8]);
    const prime = p('1 < x ∧ ∀y∀z(x = y × z → (y = 1 ∨ z = 1))');
    expect(trueOf(prime, ['x'], 30).tuples.flat()).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
    const bounded = trueOf(p('∃y (y < x ∧ y × y = x)'), ['x'], 30);
    expect(bounded).toEqual({ tuples: [[4], [9], [16], [25]], sure: true });
    expect(() => trueOf(p('x = y'), ['x'], 3)).toThrow(/y/);
  });
  test('numbers of formulas', () => {
    expect(numberOf('0 = 0')).toBe('111511');
    expect(numberOf(print(p('∀x ¬x′ = 0')))).toBe('2631213112' + '1511');
    expect(textOf('2631213112' + '1511')).toBe('∀x¬x′=0');
    expect(textOf('99')).toBeNull();
    expect(numberOf('P(x)')).toBeNull();
  });
  test('proofs about numbers', () => {
    const Q = ['∀x∀y (x′ = y′ → x = y)', '∀x ¬0 = x′', '∀x x + 0 = x', '∀x∀y x + y′ = (x + y)′'];
    const ok = (lines: string[], goal: string, premises: string[]) => checkProof(parseBarProof(lines), { premises: premises.map((s) => p(s)), conclusion: p(goal) }, undefined, true);
    const one = ['| ∀x x + 0 = x : PR', '| ∀x∀y x + y′ = (x + y)′ : PR', '| ∀y 0′ + y′ = (0′ + y)′ : ∀E 2', '| 0′ + 0′ = (0′ + 0)′ : ∀E 3', '| 0′ + 0 = 0′ : ∀E 1', '| 0′ + 0′ = 0′′ : =E 5, 4'];
    expect(ok(one, '1 + 1 = 2', [Q[2], Q[3]])).toMatchObject({ complete: true });
    // A step that isn't an instance, and =E the wrong way round for the sum.
    expect(ok([...one.slice(0, 5), '| 0′ + 0′ = 0′ : =E 5, 4'], '1 + 1 = 2', [Q[2], Q[3]]).lines[5].ok).toBe(false);
    expect(ok(['| ∀x ¬0 = x′ : PR', '| ¬0 = 0 : ∀E 1'], '¬0 = 0', [Q[1]]).complete).toBe(false);
    expect(ok(['| ∀x ¬0 = x′ : PR', '| ¬0 = y′ : ∀E 1'], '¬0 = 0′', [Q[1]]).complete).toBe(false);
    // ∀I still needs a name: what holds of 0 needn't hold of all.
    expect(ok(['| 0 + 0 = 0 : PR', '| ∀x x + x = x : ∀I 1'], '∀x x + x = x', ['0 + 0 = 0']).complete).toBe(false);
    expect(ok(['| 0′ = 0′ : =I', '| ∃x x = 0′ : ∃I 1'], '∃x x = 0′', [])).toMatchObject({ complete: true });
  });
});

describe('resolution', () => {
  const c = readClause;
  test('one step', () => {
    expect(resolvents(c('P ∨ Q'), c('¬P ∨ R')).map((r) => showClause(r.clause))).toEqual(['Q ∨ R']);
    expect(resolvents(c('P'), c('¬P')).map((r) => showClause(r.clause))).toEqual(['□']);
    expect(resolvents(c('P ∨ Q'), c('¬P ∨ ¬Q'))).toHaveLength(2);
    expect(resolvents(c('¬H(x) ∨ M(x)'), c('H(a)')).map((r) => showClause(r.clause))).toEqual(['M(a)']);
    expect(resolvents(c('P(x, f(x))'), c('¬P(y, y)'))).toEqual([]);
    expect(resolvents(c('P(x)'), c('¬P(f(x))'))).toHaveLength(1);
    expect(subsumes(c('P(x)'), c('P(a) ∨ Q'))).toBe(true);
    expect(subsumes(c('P(a)'), c('P(x)'))).toBe(false);
  });
  const all = (premises: string[], conclusion: string) => {
    const fs: Formula[] = [...premises.map((s) => parse(s)), { k: 'not', a: parse(conclusion) }];
    const fresh = new Fresh(signatureOf(fs).names);
    return refute(fs.flatMap((f) => clausesOf(f, fresh).clauses));
  };
  test('agrees with truth tables', () => {
    const forms = ['P', '¬P', 'P → Q', 'Q → P', 'P ∨ Q', '¬(P ∧ Q)', 'P ↔ Q', '¬(P ↔ Q)', 'Q ∧ ¬R', 'R → (P ∧ Q)', '⊥', '¬⊥'];
    let valid = 0;
    for (const a of forms) for (const b of forms) for (const d of forms) {
      const v = entailsTFL([parse(a), parse(b)], parse(d)).valid;
      const r = all([a, b], d);
      expect(r.found, `${a}, ${b} ⊨ ${d}`).toBe(v);
      if (!r.found) expect(r.closed).toBe(true);
      valid += Number(v);
    }
    expect(valid).toBeGreaterThan(200);
  });
  test('agrees with small models on arguments with quantifiers', () => {
    const good = [['∀x (H(x) → M(x))', 'H(a)', 'M(a)'], ['∃x∀y L(x, y)', '∀y∃x L(x, y)'], ['¬∃x P(x)', '∀x ¬P(x)'], ['∀x∀y (R(x, y) → R(y, x))', '∀x∀y∀z ((R(x, y) ∧ R(y, z)) → R(x, z))', '∀x∃y R(x, y)', '∀x R(x, x)'], ['∃x (P(x) → ∀y P(y))'], ['∀x (P(x) ∨ Q(x))', '∃x ¬P(x)', '∃x Q(x)']];
    const bad = [['∀y∃x L(x, y)', '∃x∀y L(x, y)'], ['∃x P(x)', '∃x Q(x)', '∃x (P(x) ∧ Q(x))'], ['∀x (P(x) ∨ Q(x))', '∀x P(x) ∨ ∀x Q(x)'], ['∀x (P(x) → Q(x))', '∃x Q(x)']];
    for (const g of good) { expect(all(g.slice(0, -1), g.at(-1)!).found, g.join(' ; ')).toBe(true); expect(findCounterModel(g.slice(0, -1).map((s) => parse(s)), parse(g.at(-1)!), 2)).toBeNull(); }
    for (const b of bad) { expect(all(b.slice(0, -1), b.at(-1)!).found, b.join(' ; ')).toBe(false); expect(findCounterModel(b.slice(0, -1).map((s) => parse(s)), parse(b.at(-1)!), 2)).not.toBeNull(); }
  });
  test('the way to clauses', () => {
    const f = clausesOf(parse('∀x (P(x) → ∃y (R(x, y) ∧ ∃x Q(x)))'), new Fresh([]));
    expect(f.inward).toBe('∀x (¬P(x) ∨ ∃y (R(x, y) ∧ ∃x Q(x)))');
    expect(f.apart).toBe('∀x (¬P(x) ∨ ∃y (R(x, y) ∧ ∃z Q(z)))');
    expect(f.skolem).toBe('∀x (¬P(x) ∨ (R(x, f(x)) ∧ Q(g(x))))');
    expect(f.clauses.map(showClause)).toEqual(['¬P(x) ∨ R(x, f(x))', '¬P(x) ∨ Q(g(x))']);
  });
});
