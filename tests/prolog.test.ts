import { beforeEach, describe, expect, it } from 'vitest';
import type { AskResult, PrologEngine } from '../src/prolog/engine';
import { explain, judge, notesOf, sameReply, summary } from '../src/prolog/explain';
import { loadLanguage } from './packs';
import { prologCourse } from './prologCourse';
import { freshProlog } from './swipl';

const FAMILY = 'parent(ann, bob).\nparent(ann, eve).\nparent(bob, cat).\n';

describe('the Prolog engine', () => {
  let p: PrologEngine;
  beforeEach(async () => { p = await freshProlog(); });
  const says = (q: string, max = 8) => summary(p.ask(q, max));

  it('answers questions the way the Prolog prompt does', () => {
    expect(p.load(FAMILY)).toMatchObject({ notes: [], stopped: 'none' });
    expect(says('parent(ann, X)')).toBe('X = bob ; X = eve');
    expect(says('?- parent(ann, bob).')).toBe('true');
    expect(says('parent(cat, X)')).toBe('false');
    expect(says('X = Y')).toBe('X = Y');
    expect(says("X = 'A b', Y = [1, z|_]")).toBe("X = 'A b', Y = [1, z|_]");
    expect(says('between(1, inf, X)', 2)).toBe('X = 1 ; X = 2 ; …');
  });

  it('pages through answers', () => {
    p.load(FAMILY);
    expect(p.ask('parent(X, Y)', 2)).toMatchObject({ answers: ['X = ann, Y = bob', 'X = ann, Y = eve'], more: true });
    expect(p.ask('parent(X, Y)', 2, 2)).toMatchObject({ answers: ['X = bob, Y = cat'], more: false });
  });

  it('ends what would never end, and stays usable', () => {
    p.load('r(X) :- r(X).\nl(X) :- l(X), a.\na.');
    expect(says('r(1)')).toBe('never stops');
    expect(says('l(1)')).toBe('never stops');
    expect(says('X = 1')).toBe('X = 1');
    expect(p.ask('X = f(X)').answers[0]!.length).toBeLessThan(200);
    expect(p.ask('read(X)').answers).toEqual(['X = end_of_file']);
  });

  it('shows what is printed, apart from the answers', () => {
    p.load("hi :- format('Hello, ~w!~n', [ann]).");
    expect(p.ask('hi')).toMatchObject({ answers: ['true'], output: 'Hello, ann!' });
  });

  it('explains mistakes in plain English, with the line', () => {
    const first = (program: string) => { const n = notesOf(p.load(program))[0]!; return { line: n.line, kind: n.kind, text: explain(n) }; };
    expect(first('p(1)\np(2).\n')).toMatchObject({ kind: 'error', text: expect.stringContaining('full stop') });
    expect(first('p(1).\np(2)')).toMatchObject({ kind: 'error', text: expect.stringContaining('no full stop') });
    expect(first('p(1).\nq(X, Y) :- p(X).')).toMatchObject({ line: 2, kind: 'warning', text: expect.stringContaining('`Y` appears only once') });
    expect(first('p(1).\nq(1).\np(2).')).toMatchObject({ kind: 'warning', text: expect.stringContaining('Put them together') });
    expect(first('length(a, b).')).toMatchObject({ kind: 'error', text: expect.stringContaining('already built into Prolog') });
    const wrong = (q: string) => explain(p.ask(q).error!);
    expect(wrong('nosuch(1)')).toContain('There’s no predicate `nosuch` with 1 argument');
    expect(wrong('X is Y + 1')).toContain('has none yet');
    expect(wrong('X is 1 / 0')).toContain('divides by zero');
    expect(wrong('X is a + 1')).toContain('calculate');
    expect(p.ask('parent(X').error!.type).toBe('syntax');
  });

  it('judges a program by its answers', () => {
    p.load(FAMILY);
    const j = (ask: string, gives: string[], more = {}) => judge({ ask, gives, ...more }, p.ask(ask, 10));
    expect(j('parent(ann, X)', ['X = eve', 'X = bob'])).toBeNull();
    expect(j('parent(ann, X)', ['X = eve', 'X = bob'], { ordered: true })).toContain('wrong order');
    expect(j('parent(ann, X)', ['X = eve'])).toContain('should give');
    expect(j('parent(zoe, X)', [])).toBeNull();
    expect(j('parent(zoe, X)', ['X = tom'])).toContain('it gave `false`');
    expect(j('nosuch(X)', [])).toContain('ended in an error');
  });

  it('accepts a question with other variable names, and rejects one that asks something else', () => {
    p.load(FAMILY);
    const same = (a: string, b: string, about?: string[]) => sameReply(p.ask(a, 50), p.ask(b, 50), about);
    expect(same('parent(ann, Who)', 'parent(ann, X)')).toBe(true);
    expect(same('parent(Q, P)', 'parent(P, Q)')).toBe(true);
    expect(same('parent(X, ann)', 'parent(ann, X)')).toBe(false);
    expect(same('parent(ann, bob)', 'parent(bob, cat)')).toBe(true);
    expect(same('findall(C, parent(ann, C), L), length(L, N)', 'findall(X, parent(ann, X), _L), length(_L, N)', ['N'])).toBe(true);
    const failed: AskResult = { answers: [], more: false, stopped: 'steps', error: null, output: '' };
    expect(sameReply(failed, p.ask('parent(zoe, X)'))).toBe(false);
  });
});

describe('Lojban in the Prolog course', () => {
  // The grammars of the last unit work on lists of words. Whatever they accept or make has to be
  // Lojban for the full parser too.
  const decks = ['agreement', 'lojban-grammar', 'sentence-meaning', 'lojban-quantifiers', 'lojban-to-logic'];
  const WORDS = new Set(['mi', 'do', 'la', 'alis', 'djan', 'meris', 'cu', 'na', 'se', 'ro', 'no', "su'o", 'da', 'de', 'poi', 'ganai', 'gi', '.i', 'je', 'jo', 'sipna', 'prami', 'viska', 'gerku', 'mlatu', 'citka', 'cadzu', 'nelci']);
  const lists = (s: string) => [...s.matchAll(/\[([^[\]|]*)\]/g)].map((m) => m[1]!.split(', ').map((w) => w.replace(/^'(.*)'$/, '$1').replace(/\\'/g, "'")));
  const SELBRI = /\b(sipna|prami|viska|cadzu|nelci)\b/;

  it('is accepted by camxes wherever a grammar accepts or makes it', async () => {
    const lang = await loadLanguage('packs/lojban');
    const said = new Set<string>();
    const take = (ask: string, gives: string[]) => {
      if (!gives.length || gives[0] === 'false' || !ask.includes('sentence') && !ask.includes('text')) return;
      for (const ws of [ask, ...gives].flatMap(lists)) if (ws.every((w) => WORDS.has(w)) && SELBRI.test(ws.join(' '))) said.add(ws.join(' '));
    };
    for (const d of prologCourse.decks.filter((x) => decks.includes(x.id))) {
      for (const b of d.lesson ?? []) if (typeof b !== 'string' && 'prolog' in b) for (const a of b.asks ?? []) take(a.ask, a.gives.split(' ; '));
      for (const c of d.cards) {
        if (c.kind === 'program') for (const t of c.tests) take(t.ask, t.gives);
        if (c.kind === 'predict') take(c.ask, c.choices[c.answer]!.split(' ; '));
      }
    }
    expect(said.size).toBeGreaterThan(30);
    for (const s of said) expect(lang.parse(s).ok, s).toBe(true);
  });
});
