import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMPTY, both, closure, determinize, difference, readMachine, runStack, runTape, smallest, subsets, takes, walk, writeMachine, type Machine } from '../src/automata/machine';
import { expressionOf, machineOf, readExpression, writeExpression, type Expr } from '../src/automata/regex';
import { derive, groups, inGrammar, readGrammar, rulesOf, trees, wordsUpTo } from '../src/automata/grammar';
import { readPeg, runPeg } from '../src/automata/peg';
import { allWords, judge, splits, unmet, worst, type Asked } from '../src/automata/langs';
import camxes from '../packs/lojban/parser.js';

const AB = ['a', 'b'];
const words = (n: number) => [...allWords(AB, n)];
/** The same random numbers every time. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
function randomExpression(r: () => number, depth: number): Expr {
  const x = r();
  if (depth === 0 || x < 0.2) return x < 0.02 ? { kind: 'empty' } : { kind: 'letter', letter: r() < 0.5 ? 'a' : 'b' };
  if (x < 0.55) return { kind: 'join', of: [randomExpression(r, depth - 1), randomExpression(r, depth - 1)] };
  if (x < 0.75) return { kind: 'either', of: [randomExpression(r, depth - 1), randomExpression(r, depth - 1)] };
  return { kind: (['star', 'plus', 'maybe'] as const)[Math.floor(r() * 3)]!, of: randomExpression(r, depth - 1) };
}
const js = (e: Expr) => new RegExp(`^(?:${writeExpression(e).replaceAll(EMPTY, '(?:)')})$`);

describe('machines and expressions', () => {
  const r = dice(7);
  const some = Array.from({ length: 150 }, () => randomExpression(r, 4));

  it('agree with JavaScript’s own expressions on every short word', () => {
    for (const e of some) {
      const [m, re] = [machineOf(e), js(e)];
      for (const w of words(6)) expect(takes(m, w), `${writeExpression(e)} on ${w.join('')}`).toBe(re.test(w.join('')));
    }
  });

  it('keep their language when turned into another form', () => {
    for (const e of some) {
      const m = machineOf(e);
      const forms: Machine[] = [determinize(m, AB), smallest(m, AB), machineOf(expressionOf(m)), machineOf(readExpression(writeExpression(e))), readMachine(writeMachine(m), 'nfa')];
      for (const f of forms) expect(difference(m, f, AB), writeExpression(e)).toBeNull();
      expect(() => readMachine(writeMachine(smallest(m, AB)), 'dfa')).not.toThrow();
    }
  });

  it('are the smallest possible: no two states of a smallest machine take the same words', () => {
    for (const e of some) {
      const t = subsets(smallest(machineOf(e), AB), AB);
      const s = smallest(machineOf(e), AB, true);
      expect(t.sets.length).toBe(s.states.length);
      for (const a of s.states) for (const b of s.states) if (a < b) expect(difference({ ...s, start: a }, { ...s, start: b }, AB), writeExpression(e)).not.toBeNull();
    }
  });

  it('differ exactly when a word tells them apart, and the word shown is the shortest', () => {
    let same = 0;
    for (let i = 0; i + 1 < some.length; i++) {
      const [a, b] = [machineOf(some[i]!), machineOf(some[i + 1]!)];
      const d = difference(a, b, AB);
      const first = words(7).find((w) => takes(a, w) !== takes(b, w));
      if (!d) { same++; expect(first).toBeUndefined(); continue; }
      expect(takes(a, d.word)).toBe(d.first);
      expect(takes(b, d.word)).toBe(!d.first);
      if (first) expect(d.word.length).toBe(first.length);
    }
    expect(same).toBeLessThan(some.length / 2);
  });

  it('can be run two at a time', () => {
    const [even, end] = [readMachine('start e\naccept e\ne a -> o\no a -> e\ne b -> e\no b -> o', 'dfa'), machineOf(readExpression('(a|b)*b'))];
    const m = both(even, end, AB, (x, y) => x && y);
    for (const w of words(7)) expect(takes(m, w)).toBe(w.filter((l) => l === 'a').length % 2 === 0 && w.at(-1) === 'b');
  });

  it('follow every way at once', () => {
    const m = readMachine('start A\naccept C\nA a,b -> A\nA a -> B\nB ε -> C\nC b -> C', 'nfa');
    expect(walk(m, ['a', 'b'])).toEqual([['A'], ['A', 'C', 'B'], ['A', 'C']]);
    expect(closure(m, ['B'])).toEqual(['C', 'B']);
  });

  it('say what’s wrong with a machine or an expression', () => {
    const slip = (t: string, form: 'dfa' | 'nfa' | 'stack' | 'turing' = 'dfa') => { try { readMachine(t, form); return ''; } catch (e) { return (e as Error).message; } };
    expect(slip('A a -> B')).toMatch(/`start`/);
    expect(slip('start A\nA a -> B\nA a -> A')).toMatch(/Two arrows leave `A` with `a`/);
    expect(slip('start A\nA ε -> B')).toMatch(/no `ε`/);
    expect(slip('start A\nA ab -> B')).toMatch(/more than one letter/);
    expect(slip('start A\nA a ->')).toMatch(/Where does/);
    expect(slip('start A\nA a -> B push', 'stack')).toMatch(/push X/);
    expect(slip('start A\nA a -> B', 'turing')).toMatch(/`L`, `R` or `S`/);
    expect(() => readExpression('(ab')).toThrow(/isn’t closed/);
    expect(() => readExpression('*a')).toThrow(/something before/);
    expect(() => readExpression('[ab]')).toThrow(/shortcut/);
    expect(() => readExpression('a|')).toThrow(/missing/);
  });
});

describe('stacks and tapes', () => {
  it('a stack can match brackets and find the middle by guessing', () => {
    const same = readMachine('start A\naccept A B\nA a -> A push X\nA b -> B pop X\nB b -> B pop X', 'stack');
    const mirror = readMachine('start A\naccept B\nA a -> A push a\nA b -> A push b\nA a,b,ε -> B\nB a -> B pop a\nB b -> B pop b', 'stack');
    for (const w of words(8)) {
      const s = w.join('');
      expect(runStack(same, w) !== null, s).toBe(/^a*b*$/.test(s) && s.split('a').length === s.split('b').length);
      expect(runStack(mirror, w) !== null, s).toBe(s === [...s].reverse().join(''));
    }
    expect(runStack(same, ['a', 'b'])!.map((x) => x.stack.join(''))).toEqual(['', 'X', '']);
  });
  it('a stack that grows without reading comes to an end', () => {
    expect(runStack(readMachine('start A\naccept B\nA ε -> A push X', 'stack'), ['a'])).toBeNull();
  });
  it('a tape can be written, in both directions, and an endless run is stopped', () => {
    const inc = readMachine('start R\naccept H\nR 0,1 -> R R\nR _ -> L C\nC 1 -> 0 L C\nC 0,_ -> 1 S H', 'turing');
    for (let n = 0; n < 20; n++) expect(runTape(inc, [...n.toString(2)]).tape).toBe((n + 1).toString(2));
    expect(runTape(readMachine('start A\nA _ -> R A', 'turing'), []).end).toBe('endless');
    expect(runTape(readMachine('start A\nA a -> R A', 'turing'), ['a', 'a'])).toMatchObject({ end: 'no', count: 2 });
  });
});

describe('grammars', () => {
  it('give the words that have a tree, no more and no fewer', () => {
    for (const text of ['S -> a S b | ε', 'S -> S S | a S b | ε', 'S -> A B\nA -> a A | ε\nB -> b B | b\nB -> A', 'S -> S a | b', 'S -> a S a | b S b | a | b | ε', 'S -> A\nA -> S | a']) {
      const g = readGrammar(text);
      const made = new Set(wordsUpTo(g, 7).flatMap((s) => [...s]));
      for (const w of words(7)) expect(inGrammar(g, w), `${text}: ${w.join('')}`).toBe(made.has(w.join('')));
    }
  });
  it('count trees', () => {
    const g = readGrammar('E -> E - E | 1');
    expect(trees(g, [...'1-1']).trees.length).toBe(1);
    expect(trees(g, [...'1-1-1']).trees.map((t) => groups(t))).toEqual(['(1-(1-1))', '((1-1)-1)']);
    expect(trees(g, [...'1-1-1-1'], 9).trees.length).toBe(5);
    expect(trees(readGrammar('S -> S | a'), ['a']).round).toBe(true);
  });
  it('derive a word by the rules of its tree', () => {
    const g = readGrammar('S -> A B | a\nA -> a A | ε\nB -> b');
    for (const w of ['a', 'b', 'ab', 'aab']) {
      const t = trees(g, [...w]).trees[0]!;
      expect(rulesOf(g, t).reduce<string[]>((now, r) => derive(g, now, r)!, ['S']).join('')).toBe(w);
    }
  });
  it('can be about whole words', () => {
    const g = readGrammar('S -> N V\nN -> la gerku | mi\nV -> citka', true);
    expect(wordsUpTo(g, 3).flatMap((s) => [...s])).toEqual(['mi citka', 'la gerku citka']);
  });
  it('say what’s wrong', () => {
    expect(() => readGrammar('S a')).toThrow(/arrow/);
    expect(() => readGrammar('S -> a |')).toThrow(/empty/);
    expect(() => readGrammar('S -> aSb | ε')).not.toThrow();
    expect(() => readGrammar('S -> a T')).toThrow(/no rule for `T`/);
  });
});

describe('ordered choice', () => {
  it('takes the first that fits and never comes back', () => {
    const g = readPeg('s <- ("a" / "ab") "c"');
    expect(runPeg(g, 'ac').tree).not.toBeNull();
    expect(runPeg(g, 'abc').tree).toBeNull();
    expect(runPeg(readPeg('s <- "a"* "a"'), 'aaa').read).toBeNull();
    expect(() => runPeg(readPeg('e <- e "-" "1" / "1"'), '1-1')).toThrow(/begins with itself/);
    expect(runPeg(readPeg('s <- &(a "c") "a"+ b !.\na <- "a" a? "b"\nb <- "b" b? "c"'), 'aabbcc').tree).not.toBeNull();
  });
  it('says what’s wrong', () => {
    expect(() => readPeg('a <- "x')).toThrow(/isn’t closed/);
    expect(() => readPeg('a <- b')).toThrow(/no rule called `b`/);
    expect(() => readPeg('a <- "x" | "y"')).toThrow(/separated by `\/`/);
  });
  it('reads camxes’s own grammar and judges as camxes does', () => {
    const g = readPeg(readFileSync('packs/lojban/grammar.peg', 'utf8'));
    const official = (s: string) => { try { camxes.parse(s); return true; } catch { return false; } };
    const sentences = ['mi citka', 'lo gerku cu citka lo plise', 'mi klama lo zarci lo zdani', 'lo cu citka', 'mi lo', 'coi la .alis.', 'mi na nelci', 'gerku lo', 'lo gerku poi melbi cu bajra', 'ko klama gi', 'mi .e do prami', 'mi e prami', 'xu do nelci lo mlatu', 'nu citka', 'lo nu citka cu nandu', 'ta mo', 'li ci sumji li pa li re', 'zo', 'zo gerku cu valsi', 'be ti'];
    const ours = sentences.map((s) => runPeg(g, s).tree !== null);
    expect(ours).toEqual(sentences.map(official));
    expect(new Set(ours).size).toBe(2);
  });
});

describe('judging', () => {
  const ask = (a: Partial<Asked> & Pick<Asked, 'form' | 'solution'>, written: string) => judge({ letters: 'ab', ...a }, written);
  it('proves machines and expressions equal, or shows the shortest word', () => {
    const a = { form: 'expression' as const, solution: ['(a|b)*b'] };
    expect(ask(a, '(a*b)+')).toMatchObject({ ok: true });
    expect(ask(a, '(a|b)*')).toEqual({ ok: false, word: EMPTY, takes: true });
    expect(ask(a, 'a*b')).toEqual({ ok: false, word: 'bb', takes: false });
    expect(ask({ ...a, most: 5 }, '(a|b)*b')).toMatchObject({ ok: false });
    expect(() => ask(a, 'c')).toThrow(/isn’t one of the letters/);
  });
  it('compares grammars, their trees and how they group', () => {
    const a = { form: 'grammar' as const, letters: '1-', solution: ['E -> E - 1 | 1'], upto: 7 };
    expect(ask(a, 'E -> E - E | 1')).toMatchObject({ ok: true });
    expect(ask({ ...a, single: true }, 'E -> E - E | 1')).toMatchObject({ says: expect.stringMatching(/more than one tree/) });
    expect(ask({ ...a, single: true, grouped: [{ word: '1-1-1', as: '((1-1)-1)' }] }, 'E -> 1 - E | 1')).toMatchObject({ says: expect.stringMatching(/grouped/) });
    expect(ask({ ...a, single: true, grouped: [{ word: '1-1-1', as: '((1-1)-1)' }] }, 'E -> E - T | T\nT -> 1')).toMatchObject({ ok: true });
    for (const left of ['E -> E - 1 | 1', 'E -> F\nF -> F - 1 | 1', 'E -> X E - 1 | 1\nX -> ε']) expect(ask({ ...a, noLeft: true }, left)).toMatchObject({ says: expect.stringMatching(/begin with itself/) });
    expect(ask({ ...a, noLeft: true }, 'E -> 1 R\nR -> - 1 R | ε')).toMatchObject({ ok: true });
  });
  it('looks at what’s left on a tape', () => {
    const a = { form: 'turing' as const, letters: '01', solution: ['start A', 'accept B', 'A 0 -> 1 R A', 'A 1 -> 0 R A', 'A _ -> L B'], tape: [['01', '10'], ['', '']] as [string, string][] };
    expect(ask(a, a.solution.join('\n'))).toMatchObject({ ok: true });
    expect(ask(a, 'start A\naccept A')).toMatchObject({ says: expect.stringMatching(/should leave `10`/) });
  });
  it('plays the pumping game fairly', () => {
    const same = (w: string[]) => /^a*b*$/.test(w.join('')) && w.filter((x) => x === 'a').length * 2 === w.length;
    expect(worst(splits(same, 'aaaabbbb', 4)).out).toEqual([0, 2, 3]);
    expect(worst(splits(same, 'aabb', 4)).out).toEqual([2, 3]);
    const even = (w: string[]) => w.length % 2 === 0;
    expect(worst(splits(even, 'aaaa', 2)).out).toEqual([]);
  });
  it('checks an example against every need', () => {
    const needs = [{ lang: { form: 'expression' as const, text: ['a*b*'] }, in: true }, { lang: { form: 'named' as const, text: ['a^n b^n'] }, in: false }];
    expect(unmet(needs, ['a'], 'ab')).toBeNull();
    expect(unmet(needs, ['a', 'b'], 'ab')).toBe(needs[1]);
  });
});
