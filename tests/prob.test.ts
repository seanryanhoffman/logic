import { chancesProblem, gradeNumber, networkProblem } from '../src/prob/cards';
import { readNetwork, swings, writeNetwork } from '../src/prob/saved';
import { describe, expect, it } from 'vitest';
import { decimal, evaluate, fraction, isAnswer, show } from '../src/prob/num';
import { ask, inOrder, networkProblems, pathsBetween, query, separated, showPath, type Network } from '../src/prob/network';
import { chanceFor, checkCondition, tableProblem } from '../src/prob/worlds';

const val = (t: string) => fraction(evaluate(t));

describe('exact sums', () => {
  it('works in fractions', () => {
    expect(val('1/3 + 1/6')).toBe('1/2');
    expect(val('37.5%')).toBe('3/8');
    expect(val('0.1 + 0.2')).toBe('3/10');
    expect(val('1 - (5/6)^4')).toBe('671/1296');
    expect(val('C(5, 2) / 2^5')).toBe('5/16');
    expect(val('4!')).toBe('24');
    expect(val('2^-3')).toBe('1/8');
    expect(val('-2^2')).toBe('-4');
    expect(val('2^3^2')).toBe('512');
    expect(val('1,000 / 4')).toBe('250');
    expect(val('sqrt(9/4)')).toBe('3/2');
    expect(val('log2(1/8)')).toBe('-3');
    expect(val('½ × ¼')).toBe('1/8');
  });
  it('turns to decimals only when it must', () => {
    expect(evaluate('sqrt(2)').f).toBeNull();
    expect(evaluate('sqrt(2)').x).toBeCloseTo(Math.SQRT2, 12);
    expect(evaluate('(1/2)^200 * 2^200').x).toBe(1);
    expect(evaluate('(1/2)^1500 * 2^1498').x).toBe(0.25);
  });
  it('says what it can’t read', () => {
    for (const bad of ['', '1/', '(1/2', '3 apples', '1/0', 'foo(2)', 'C(3)', '1 2', 'P(A)']) expect(() => evaluate(bad), bad).toThrow();
  });
  it('shows an answer in every useful form', () => {
    expect(show(evaluate('3/8'))).toBe('3/8 = 0.375, or 37.5%');
    expect(show(evaluate('1/3'))).toBe('1/3 = about 0.3333, or 33.3%');
    expect(show(evaluate('7/2'), 'number')).toBe('7/2 = 3.5');
    expect(show(evaluate('1'))).toBe('1');
    expect(show(evaluate('sqrt(2)'), 'number')).toBe('about 1.4142');
    expect(decimal(0.5)).toBe('0.5');
    expect(decimal(100, 0)).toBe('100');
  });
  it('takes a properly rounded answer and no worse', () => {
    const right = (typed: string, a: string) => isAnswer(evaluate(typed), evaluate(a));
    expect(right('0.33', '1/3')).toBe(true);
    expect(right('33%', '1/3')).toBe(true);
    expect(right('0.3', '1/3')).toBe(false);
    expect(right('0.0196', '0.01963')).toBe(true);
    expect(right('0.02', '0.01963')).toBe(true);
    expect(right('0.01', '0.01963')).toBe(false);
    expect(right('1', '0.998')).toBe(false);
    expect(right('0', '0.002')).toBe(false);
    expect(right('6.01', '6')).toBe(false);
    expect(right('3.5', '7/2')).toBe(true);
    expect(right('5.83', '35/6')).toBe(true);
    expect(right('5.8', '35/6')).toBe(false);
  });
});

describe('chances for sentences', () => {
  const w = { letters: ['A', 'B'], p: ['0.2', '0.3', '0.1', '0.4'].map((t) => evaluate(t)) };
  it('adds up the worlds', () => {
    const p = (t: string) => fraction(chanceFor(t, w)!);
    expect(p('A')).toBe('1/2');
    expect(p('A & B')).toBe('1/5');
    expect(p('A ∨ B')).toBe('3/5');
    expect(p('A -> B')).toBe('7/10');
    expect(p('B | A')).toBe('2/5');
    expect(chanceFor('B | A & ~A', w)).toBeNull();
  });
  it('checks conditions, whatever signs the sentences have in them', () => {
    expect(checkCondition('P(A) = 1/2', w).ok).toBe(true);
    expect(checkCondition('P(A & B) != P(A) * P(B)', w).ok).toBe(true);
    expect(checkCondition('P(A > B) >= P(B | A)', w).ok).toBe(true);
    expect(checkCondition('P(A <-> B) < 0.6', w)).toEqual({ ok: false, say: '`P(A ↔ B)` is 3/5 = 0.6, or 60%' });
    expect(checkCondition('P(A | B & ~B) = 1', w).ok).toBe(false);
  });
  it('wants chances that come to 1', () => {
    expect(tableProblem(w.p)).toBeNull();
    expect(tableProblem(['0.5', '0.6'].map((t) => evaluate(t)))).toMatch(/too much/);
    expect(tableProblem(['0.5', '0.2'].map((t) => evaluate(t)))).toMatch(/missing/);
    expect(tableProblem(['1.5', '-0.5'].map((t) => evaluate(t)))).toMatch(/between 0 and 1/);
  });
});

export const LAWN: Network = { vars: [
  { id: 'cloudy', p: ['0.5'] },
  { id: 'sprinkler', parents: ['cloudy'], p: ['0.1', '0.5'] },
  { id: 'rain', parents: ['cloudy'], p: ['0.8', '0.2'] },
  { id: 'wet', parents: ['sprinkler', 'rain'], p: ['0.99', '0.9', '0.9', '0'] },
] };

describe('networks', () => {
  it('answers questions exactly', () => {
    // Russell and Norvig's lawn: P(wet) = 0.6471, P(rain | wet) = 0.7079, P(sprinkler | wet) = 0.4298.
    expect(query(LAWN, 'wet')!.x).toBeCloseTo(0.6471, 10);
    expect(ask(LAWN, 'rain | wet')!.x).toBeCloseTo(0.4581 / 0.6471, 10);
    expect(ask(LAWN, 'sprinkler | wet')!.x).toBeCloseTo(0.2781 / 0.6471, 10);
    expect(ask(LAWN, 'rain | wet, sprinkler')!.x).toBeLessThan(ask(LAWN, 'rain | wet')!.x);
    expect(ask(LAWN, 'wet | !rain, !sprinkler')!.x).toBe(0);
    expect(ask(LAWN, 'rain | wet, !rain, !sprinkler')).toBeNull();
    expect(ask(LAWN, '!rain | rain')!.x).toBe(0);
  });
  it('finds what’s wrong with one', () => {
    expect(networkProblems(LAWN)).toEqual([]);
    expect(networkProblems({ vars: [{ id: 'a', parents: ['b'], p: ['1', '0'] }, { id: 'b', parents: ['a'], p: ['1', '0'] }] })).toEqual([expect.stringMatching(/circle/)]);
    expect(networkProblems({ vars: [{ id: 'A b', p: ['1.2'] }, { id: 'c', parents: ['d'], p: [''] }] }).length).toBe(5);
    expect(inOrder({ vars: [...LAWN.vars].reverse() })!.map((v) => v.id)[0]).toBe('cloudy');
  });
  it('reads independence off the drawing, and it agrees with the numbers', () => {
    expect(separated(LAWN, 'sprinkler', 'rain')).toBe(false);
    expect(separated(LAWN, 'sprinkler', 'rain', ['cloudy'])).toBe(true);
    expect(separated(LAWN, 'sprinkler', 'rain', ['cloudy', 'wet'])).toBe(false);
    expect(separated(LAWN, 'cloudy', 'wet', ['sprinkler', 'rain'])).toBe(true);
    expect(pathsBetween(LAWN, 'sprinkler', 'rain', new Set()).map(showPath)).toEqual(['sprinkler → wet ← rain', 'sprinkler ← cloudy → rain']);
    // Random networks: things the drawing calls independent are so in the numbers, whatever the numbers are.
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    let seen = 0;
    for (let k = 0; k < 60; k++) {
      const ids = ['a', 'b', 'c', 'd', 'e'];
      const net: Network = { vars: ids.map((id, i) => { const parents = ids.slice(0, i).filter(() => rnd(5) < 2).slice(0, 3); return { id, parents, p: Array.from({ length: 2 ** parents.length }, () => `${1 + rnd(98)}/100`) }; }) };
      const [x, y, z] = [ids[rnd(5)]!, ids[rnd(5)]!, ids[rnd(5)]!];
      if (new Set([x, y, z]).size < 3) continue;
      const alike = [z, `!${z}`].every((g) => fraction(ask(net, `${x} | ${g}`)!) === fraction(ask(net, `${x} | ${y}, ${g}`)!));
      expect(alike, `${x} ${y} | ${z} in ${JSON.stringify(net)}`).toBe(separated(net, x, y, [z]));
      if (alike) seen++;
    }
    expect(seen).toBeGreaterThan(5);
  });
});

describe('grading', () => {
  it('reads a number the way it’s typed', () => {
    const third = { answer: '1/3' };
    for (const t of ['1/3', '0.333', '33.3%', '0.33', '2/6', '1 - 2/3']) expect(gradeNumber(third, t), t).toMatchObject({ right: true });
    for (const t of ['0.3', '1/4', '0.35']) expect(gradeNumber(third, t), t).toMatchObject({ right: false });
    expect(gradeNumber({ answer: '0.4' }, '40')).toMatchObject({ ok: false, problem: expect.stringMatching(/add the % sign/) });
    expect(gradeNumber(third, 'a third')).toMatchObject({ ok: false });
    expect(gradeNumber({ net: LAWN, answer: 'rain | wet, !sprinkler' }, String(ask(LAWN, 'rain | wet, !sprinkler')!.x))).toMatchObject({ right: true });
  });
  it('says what a table of chances still lacks', () => {
    const card = { letters: ['A', 'B'], conditions: ['P(A) = 1/2', 'P(A | B) > P(A)'] };
    expect(chancesProblem(card, ['1/2', '', '', ''])).toMatchObject({ slip: true });
    expect(chancesProblem(card, ['1/2', '1/2', '1/2', '0'])).toMatchObject({ slip: true, text: expect.stringMatching(/too much/) });
    expect(chancesProblem(card, ['1/4', '1/4', '1/4', '1/4'])).toMatchObject({ slip: false, text: expect.stringMatching(/P\(A \| B\) > P\(A\)/) });
    expect(chancesProblem(card, ['40%', '10%', '10%', '40%'])).toBeNull();
  });
  it('compares networks whatever order the parents were picked in', () => {
    const lawn = { vars: LAWN.vars.map((v) => (v.id === 'wet' ? { ...v, p: ['0.99', '0.5', '0.8', '0'] } : v)) };
    const wet = lawn.vars.find((v) => v.id === 'wet')!;
    const swapped = { vars: lawn.vars.map((v) => (v === wet ? { ...v, parents: [...v.parents!].reverse(), p: [v.p[0]!, v.p[2]!, v.p[1]!, v.p[3]!] } : v)) };
    expect(networkProblem({ answer: lawn }, swapped)).toBeNull();
    expect(networkProblem({ answer: lawn }, { vars: swapped.vars.map((v) => (v.id === 'wet' ? { ...v, p: wet.p } : v)) })).toMatch(/Look again at the chance of `wet`/);
    expect(networkProblem({ answer: lawn }, { vars: lawn.vars.map((v) => (v.id === 'wet' ? { ...v, parents: ['rain'], p: ['1', '0'] } : v)) })).toMatch(/Something is missing/);
  });
  it('shows which numbers matter, and keeps a network', () => {
    const s = swings(LAWN, 'rain');
    expect(s[0]!.name).not.toMatch(/^wet|^sprinkler/);
    expect(s.find((x) => x.name.startsWith('wet'))!.high.x).toBeCloseTo(s.find((x) => x.name.startsWith('wet'))!.low.x);
    const saved = { net: LAWN, question: 'rain | wet', notes: 'mine' };
    expect(readNetwork(writeNetwork(saved)).net.vars.map((v) => v.id)).toEqual(LAWN.vars.map((v) => v.id));
    expect(() => readNetwork('{}')).toThrow(/network tool/);
    expect(() => readNetwork(writeNetwork(saved).replace('"version": 1', '"version": 2'))).toThrow(/newer/);
  });
});
