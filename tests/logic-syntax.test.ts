import { describe, expect, it } from 'vitest';
import { parse, prettifyInput, tryParse } from '../src/logic/parse';
import { print } from '../src/logic/print';
import { equal, freeVars, isSentence, isTFL, name, namesIn, substitute } from '../src/logic/syntax';

const roundTrip = (s: string) => print(parse(s));
const err = (s: string) => {
  const r = tryParse(s);
  if (r.ok) throw new Error(`expected an error for ${s}`);
  return r.error;
};

describe('parser and printer', () => {
  it('reads and prints TFL sentences in book style', () => {
    expect(roundTrip('(P ∧ Q)')).toBe('P ∧ Q');
    expect(roundTrip('¬(P ∨ Q)')).toBe('¬(P ∨ Q)');
    expect(roundTrip('[(H → I) ∨ (I → H)] ∧ (J ∨ K)')).toBe('((H → I) ∨ (I → H)) ∧ (J ∨ K)');
    expect(roundTrip('A1 ↔ ¬B23')).toBe('A1 ↔ ¬B23');
    expect(roundTrip('¬¬P')).toBe('¬¬P');
  });
  it('accepts ASCII shortcuts', () => {
    expect(roundTrip('(~P & (Q -> R)) <-> (S | T)')).toBe('(¬P ∧ (Q → R)) ↔ (S ∨ T)');
    expect(roundTrip('\\A x \\E y R(x, y)')).toBe('∀x∃y R(x, y)');
    expect(roundTrip('P -> #')).toBe('P → ⊥');
    expect(prettifyInput('~(P & Q) <-> (~P | ~Q) -> \\A \\E #')).toBe('¬(P ∧ Q) ↔ (¬P ∨ ¬Q) → ∀ ∃ ⊥');
  });
  it('allows chains of only ∧ or only ∨, read left to right', () => {
    const f = parse('A ∧ B ∧ C');
    expect(equal(f, parse('(A ∧ B) ∧ C'))).toBe(true);
    expect(equal(f, parse('A ∧ (B ∧ C)'))).toBe(false);
    expect(roundTrip('A ∨ B ∨ C ∨ D')).toBe('A ∨ B ∨ C ∨ D');
    expect(roundTrip('A ∧ (B ∧ C)')).toBe('A ∧ (B ∧ C)');
  });
  it('refuses ambiguous mixes with a plain message', () => {
    expect(err('A ∨ B ∧ C')).toMatch(/Add brackets/);
    expect(err('B ∨ C → D')).toMatch(/Add brackets/);
    expect(err('A → B → C')).toMatch(/only chains of ∧ or of ∨/);
  });
  it('reads FOL: predicates, names, variables, identity, quantifiers', () => {
    expect(roundTrip('∀x (F(x) → G(x))')).toBe('∀x (F(x) → G(x))');
    expect(roundTrip('∃x (F(x) ∧ ∀y (F(y) → x = y) ∧ G(x))')).toBe('∃x (F(x) ∧ ∀y (F(y) → x = y) ∧ G(x))');
    expect(roundTrip('¬x = c')).toBe('¬x = c');
    expect(roundTrip('Fab ∧ Gx1')).toBe('F(a, b) ∧ G(x1)');
    expect(roundTrip('∀x¬F(x)')).toBe('∀x¬F(x)');
    expect(roundTrip('S(x1, x2, a, b, y, x1)')).toBe('S(x1, x2, a, b, y, x1)');
  });
  it('reports bad input in plain language', () => {
    expect(err('P ∧')).toMatch(/ends too early/);
    expect(err('(P ∧ Q')).toMatch(/Expected "\)"/);
    expect(err('(P ∧ Q]')).toMatch(/closed by "\]"/);
    expect(err('P ∧ Q)')).toMatch(/extra "\)"/);
    expect(err('∀a F(a)')).toMatch(/must be followed by a variable/);
    expect(err('F(a) ∧ F(a, b)')).toMatch(/1 place elsewhere but 2 here/);
    expect(err('P % Q')).toMatch(/isn't a symbol/);
    expect(tryParse('P ∧ Q ∧')).toMatchObject({ ok: false, at: 7 });
  });
});

describe('formula helpers', () => {
  it('finds free variables and sentences', () => {
    expect([...freeVars(parse('∀x R(x, y) ∧ F(z)'))].sort()).toEqual(['y', 'z']);
    expect(isSentence(parse('∀x∃y R(x, y)'))).toBe(true);
    expect(isSentence(parse('∀x R(x, y)'))).toBe(false);
  });
  it('substitutes only free occurrences', () => {
    const f = parse('F(x) ∧ ∀x G(x)');
    expect(print(substitute(f, 'x', name('a')))).toBe('F(a) ∧ ∀x G(x)');
  });
  it('lists names and tells TFL from FOL', () => {
    expect([...namesIn(parse('R(a, b) ∧ c = d'))].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(isTFL(parse('(P → Q) ∧ ⊥'))).toBe(true);
    expect(isTFL(parse('F(a)'))).toBe(false);
  });
});
