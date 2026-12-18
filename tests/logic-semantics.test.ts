import { describe, expect, it } from 'vitest';
import { checkCounterModel, compare, findCounterModel, isTrue, type Interpretation } from '../src/logic/models';
import { parse } from '../src/logic/parse';
import { classify, connectiveColumns, entailsTFL, equivalentTFL, evalTFL, gradeTable, jointlyConsistentTFL, lettersOf, mainColumn, valuations } from '../src/logic/truth';

const P = parse;

describe('truth tables', () => {
  it("orders rows the book's way", () => {
    const rows = valuations(['P', 'Q']).map((v) => [v.get('P'), v.get('Q')]);
    expect(rows).toEqual([[true, true], [true, false], [false, true], [false, false]]);
  });
  it('sorts letters alphabetically with subscripts in number order', () => {
    expect(lettersOf([P('B ∧ A2 ∧ A ∧ A10')])).toEqual(['A', 'A2', 'A10', 'B']);
  });
  it('matches the characteristic truth tables', () => {
    const table = (s: string) => valuations(['A', 'B']).map((v) => evalTFL(P(s), v));
    expect(table('A ∧ B')).toEqual([true, false, false, false]);
    expect(table('A ∨ B')).toEqual([true, true, true, false]);
    expect(table('A → B')).toEqual([true, false, true, true]);
    expect(table('A ↔ B')).toEqual([true, false, false, true]);
  });
  it('lays out one column per connective in written order', () => {
    const f = P('(H ∧ I) → H');
    expect(connectiveColumns(f).map((c) => c.label)).toEqual(['H ∧ I', '(H ∧ I) → H']);
    expect(mainColumn(f)).toBe(1);
    expect(connectiveColumns(P('¬(P ∨ ¬Q)')).map((c) => c.label)).toEqual(['¬(P ∨ ¬Q)', 'P ∨ ¬Q', '¬Q']);
  });
  it('grades a filled-in table cell by cell', () => {
    const f = P('P → Q');
    const right = [[true], [false], [true], [true]];
    expect(gradeTable(f, ['P', 'Q'], right)).toEqual([]);
    const wrong = [[true], [true], [true], [null]];
    expect(gradeTable(f, ['P', 'Q'], wrong)).toEqual([{ row: 1, column: 0 }, { row: 3, column: 0 }]);
    expect(gradeTable(f, ['P', 'Q'], wrong, true)).toEqual([{ row: 1, column: 0 }]);
  });
  it('classifies sentences and finds the deciding rows', () => {
    expect(classify(P('P ∨ ¬P')).kind).toBe('tautology');
    expect(classify(P('P ∧ ¬P')).kind).toBe('contradiction');
    expect(classify(P('P → Q')).kind).toBe('contingent');
  });
  it('decides validity, equivalence and consistency with witnesses', () => {
    expect(entailsTFL([P('P → Q'), P('P')], P('Q'))).toEqual({ valid: true });
    const bad = entailsTFL([P('P → Q'), P('Q')], P('P'));
    expect(bad.valid).toBe(false);
    if (!bad.valid) expect([bad.row.get('P'), bad.row.get('Q')]).toEqual([false, true]);
    expect(equivalentTFL(P('¬(P ∧ Q)'), P('¬P ∨ ¬Q')).equivalent).toBe(true);
    expect(equivalentTFL(P('P → Q'), P('Q → P')).equivalent).toBe(false);
    expect(jointlyConsistentTFL([P('P ∨ Q'), P('¬P'), P('¬Q')]).consistent).toBe(false);
  });
});

describe('models', () => {
  const I: Interpretation = { size: 3, names: { a: 0, b: 1 }, preds: { F: [[0], [1]], G: [[0]], R: [[0, 1], [1, 2]], P: [[]] } };
  it('evaluates quantifiers, identity and sentence letters', () => {
    expect(isTrue(P('∃x F(x)'), I)).toBe(true);
    expect(isTrue(P('∀x F(x)'), I)).toBe(false);
    expect(isTrue(P('∀x (G(x) → F(x))'), I)).toBe(true);
    expect(isTrue(P('∀x∃y R(x, y)'), I)).toBe(false);
    expect(isTrue(P('∃x∃y (R(a, x) ∧ R(x, y))'), I)).toBe(true);
    expect(isTrue(P('¬a = b ∧ P'), I)).toBe(true);
  });
  it('accepts a correct counter-model and explains a wrong one', () => {
    const prem = [P('∃x F(x)'), P('∃x G(x)')];
    const concl = P('∃x (F(x) ∧ G(x))');
    expect(checkCounterModel(prem, concl, { size: 2, names: {}, preds: { F: [[0]], G: [[1]] } })).toEqual({ ok: true });
    expect(checkCounterModel(prem, concl, { size: 2, names: {}, preds: { F: [[0]], G: [[0]] } })).toEqual({ ok: false, falsePremises: [], conclusionTrue: true });
    expect(checkCounterModel([P('F(a)')], P('G(a)'), { size: 1, names: {}, preds: {} })).toMatchObject({ ok: false, problems: ['Say which object the name a refers to.'] });
  });
  it('finds counter-models to invalid arguments and none for valid ones', () => {
    expect(findCounterModel([P('∃x F(x)'), P('∃x G(x)')], P('∃x (F(x) ∧ G(x))'))).not.toBeNull();
    expect(findCounterModel([P('∀x (F(x) → G(x))'), P('F(a)')], P('G(a)'))).toBeNull();
    expect(findCounterModel([P('∀x∃y R(x, y)')], P('∃y∀x R(x, y)'))).not.toBeNull();
  });
});

describe('comparing symbolizations', () => {
  it('proves TFL equivalence exactly', () => {
    expect(compare(P('P → Q'), P('¬P ∨ Q'))).toEqual({ verdict: 'same', proved: true });
    expect(compare(P('P → Q'), P('Q → P')).verdict).toBe('different');
  });
  it("agrees on the book's equivalent forms", () => {
    const same = (a: string, b: string) => expect(compare(P(a), P(b)).verdict).toBe('same');
    same('∀x (F(x) → ¬G(x))', '¬∃x (F(x) ∧ G(x))');
    same('¬∀x (F(x) → G(x))', '∃x (F(x) ∧ ¬G(x))');
    same('∀x (G(x) ↔ x = c)', 'G(c) ∧ ∀x (G(x) → x = c)');
    same('∃x (F(x) ∧ ∀y (F(y) → x = y) ∧ G(x))', '∃x∀y ((F(y) ↔ x = y) ∧ G(x))');
    same(
      '∃x1∃x2 (F(x1) ∧ F(x2) ∧ ¬x1 = x2 ∧ ∀y (F(y) → (y = x1 ∨ y = x2)))',
      '∃x1∃x2 (F(x1) ∧ F(x2) ∧ ¬x1 = x2) ∧ ∀x1∀x2∀x3 ((F(x1) ∧ F(x2) ∧ F(x3)) → (x1 = x2 ∨ x1 = x3 ∨ x2 = x3))',
    );
  });
  it('catches classic mistakes with a model that shows the difference', () => {
    const r = compare(P('∀x (F(x) ∧ G(x))'), P('∀x (F(x) → G(x))'));
    expect(r.verdict).toBe('different');
    expect(compare(P('∃x (F(x) → G(x))'), P('∃x (F(x) ∧ G(x))')).verdict).toBe('different');
    expect(compare(P('∀x∃y L(x, y)'), P('∃y∀x L(x, y)')).verdict).toBe('different');
    // "Exactly two" written as "at least two" differs only on models with three or more Fs.
    expect(compare(P('∃x∃y (F(x) ∧ F(y) ∧ ¬x = y)'), P('∃x∃y (F(x) ∧ F(y) ∧ ¬x = y ∧ ∀z (F(z) → (z = x ∨ z = y)))')).verdict).toBe('different');
  });
  it('says when agreement is evidence rather than proof', () => {
    const r = compare(P('∀x R(x, x)'), P('¬∃x ¬R(x, x)'));
    expect(r).toMatchObject({ verdict: 'same', proved: false });
  });
});
