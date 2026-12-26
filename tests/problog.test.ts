import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/prob/num';
import native from './problog-answers.json';
import { problog } from './pyodide';

const py = await problog();
const solve = (p: string) => { const r = py.problog(p); return r.answers ? Object.fromEntries(r.answers) : r; };

describe('ProbLog', () => {
  it('answers exactly', () => {
    expect(solve('0.3::rain. 0.5::sprinkler.\n0.9::wet :- rain.\n0.8::wet :- sprinkler.\nevidence(wet).\nquery(rain).')).toEqual({ rain: '141/281' });
    expect(solve('1/6::die(1); 1/6::die(2); 1/6::die(3); 1/6::die(4); 1/6::die(5); 1/6::die(6).\neven :- die(X), 0 is X mod 2.\nquery(even). query(die(6)). evidence(even).')).toEqual({ even: '1/1', 'die(6)': '1/3' });
  });
  it('gets right what ProbLog’s own uncompiled solver gets wrong', () => {
    expect(solve('0.5::heads(C) :- coin(C).\ncoin(1). coin(2).\ntwo :- heads(1), heads(2).\nquery(two).')).toEqual({ two: '1/4' });
    expect(solve('0.4::a; 0.6::b.\n0.2::c :- a.\n0.7::c :- b.\nquery(c). query(\\+c).')).toEqual({ c: '1/2', '\\+c': '1/2' });
  });
  // Two hand-made programs and forty random ones, answered by ProbLog 2.3.0 with its compiled solver (SDD).
  it('agrees with ProbLog’s own compiled solver', () => {
    for (const { program, answers } of native as unknown as { program: string; answers: Record<string, number> }[]) {
      const mine = solve(program) as Record<string, string>;
      expect(Object.keys(mine).sort(), program).toEqual(Object.keys(answers).sort());
      for (const [q, p] of Object.entries(answers)) expect(evaluate(mine[q]!).x, `${q} in ${program}`).toBeCloseTo(p, 9);
    }
  });
  it('stops what never ends, and says what’s wrong', () => {
    expect(solve('n(0).\nn(X) :- n(Y), X is Y + 1.\nquery(n(3)).')).toEqual({ stopped: true });
    expect(solve('0.3::a')).toMatchObject({ error: 'ParseError', line: 1 });
    expect(solve('0.3::a.\nquery(b).')).toMatchObject({ error: 'UnknownClause', line: 2 });
    expect(solve('1.3::a. query(a).')).toMatchObject({ error: 'Unusable', text: expect.stringMatching(/^1\.3 can’t/) });
    expect(solve('0.7::a; 0.6::b. query(a). query(b).')).toMatchObject({ error: 'Unusable' });
    expect(solve('0.5::a. evidence(a). evidence(\\+a). query(a).')).toMatchObject({ error: 'InconsistentEvidenceError' });
  });
  it('leaves Python as it was', () => {
    py.run({ program: 'x = 5' });
    solve('0.5::a. query(a).');
    expect(py.ask('x').value).toBe('5');
    expect(solve('query(1).')).toMatchObject({ error: expect.any(String) });
  });
});
