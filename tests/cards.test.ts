import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fixProofAnswer, gradeSymbolize, ruleQuestion, tflQuestion } from '../src/engine/cards';
import type { CourseDef, RuleCard, SymbolizeCard } from '../src/engine/types';

const fol = JSON.parse(readFileSync('content/fol/course.json', 'utf8')) as CourseDef;
const all = fol.decks.flatMap((d) => d.cards);

describe('card grading', () => {
  it('classifies, tests validity, equivalence and consistency', () => {
    expect(tflQuestion({ id: 't', kind: 'tfl', ask: 'classify', sentences: ['P ∨ ¬P'] }).answer).toBe(0);
    expect(tflQuestion({ id: 't', kind: 'tfl', ask: 'classify', sentences: ['P ∧ ¬P'] }).answer).toBe(1);
    const contingent = tflQuestion({ id: 't', kind: 'tfl', ask: 'classify', sentences: ['P → Q'] });
    expect(contingent.answer).toBe(2);
    expect(contingent.row).toEqual(new Map([['P', true], ['Q', false]]));
    const ac = tflQuestion({ id: 't', kind: 'tfl', ask: 'valid', sentences: ['P → Q', 'Q', 'P'] });
    expect(ac.options[ac.answer]).toBe('Invalid');
    expect(ac.row).toEqual(new Map([['P', false], ['Q', true]]));
    expect(tflQuestion({ id: 't', kind: 'tfl', ask: 'equivalent', sentences: ['P → Q', '¬Q → ¬P'] }).answer).toBe(0);
    expect(tflQuestion({ id: 't', kind: 'tfl', ask: 'consistent', sentences: ['P ∨ Q', '¬P', '¬Q'] }).answer).toBe(1);
  });

  it('gives every bundled name-the-rule card four different choices, one of them right', () => {
    const rules = all.filter((c): c is RuleCard => c.kind === 'rule');
    expect(rules.length).toBeGreaterThan(10);
    for (const c of rules) {
      const q = ruleQuestion(c);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.rule);
      expect(ruleQuestion(c)).toEqual(q); // the same every time it is shown
    }
  });

  it('finds the one wrong line of a find-the-mistake proof', () => {
    const r = fixProofAnswer({ id: 'f', kind: 'fixproof', proof: ['| P → Q : PR', '| Q : PR', '| P : →E 1, 2'], explain: '' });
    expect(r.wrong).toBe(2);
  });

  it('grades symbolizations by meaning, not by spelling', () => {
    const card: SymbolizeCard = { id: 's', kind: 'symbolize', prompt: 'Neither A nor B.', key: { A: 'a', B: 'b' }, answer: '¬(A ∨ B)' };
    expect(gradeSymbolize(card, '~A & ~B').kind).toBe('right');
    expect(gradeSymbolize(card, '¬(A ∨ B)').kind).toBe('right');
    const wrong = gradeSymbolize(card, '~A | ~B');
    expect(wrong.kind).toBe('wrong');
    expect(wrong.kind === 'wrong' && wrong.row).toBeTruthy();
    expect(gradeSymbolize(card, 'A &').kind).toBe('unreadable');
    expect(gradeSymbolize(card, 'C').kind).toBe('unreadable');
    expect(gradeSymbolize(card, '').kind).toBe('unreadable');
  });

  it('accepts the stored answer of every bundled symbolize card', () => {
    for (const c of all) if (c.kind === 'symbolize') expect(gradeSymbolize(c, c.answer).kind, c.id).toBe('right');
  });
});
