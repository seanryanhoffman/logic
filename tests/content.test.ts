import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { placeCards, validateCourses } from '../src/engine/content';
import { shownLojban } from '../src/lang/audio';
import type { CourseDef } from '../src/engine/types';
import { loadLanguage } from './packs';

const lojban = await loadLanguage('packs/lojban');
const lojprob = await loadLanguage('packs/lojprob');
/** Lojban as camxes reads it. Only a text with one of Lojprob's four words is read by Lojprob's own parser. */
const LOJPROB = /(^|\s)(la'a'o|cu'o'o|ja'o'o|ku'a'o)(?=\s|$)/;
const langOf = (text: string) => (LOJPROB.test(text) ? lojprob : lojban);
const parseLojban = (text: string) => langOf(text).parse(text);

const root = join(__dirname, '..', 'content');
const courses = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => join(root, d.name, 'course.json'))
  .filter((p) => existsSync(p))
  .map((p) => JSON.parse(readFileSync(p, 'utf8')) as CourseDef);

describe('bundled content', () => {
  it('has at least one course', () => {
    expect(courses.length).toBeGreaterThan(0);
  });
  it('passes the content validator', () => {
    expect(validateCourses(courses)).toEqual([]);
  });
  it('keeps each course in a folder named after its id', () => {
    for (const d of readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
      const c = JSON.parse(readFileSync(join(root, d.name, 'course.json'), 'utf8')) as CourseDef;
      expect(c.id).toBe(d.name);
    }
  });
  it('shows only Lojban that the camxes parser accepts', () => {
    const spans = shownLojban(courses);
    const bad = spans.filter((s) => !parseLojban(s.text).ok);
    // A single word named on its own, like «cu» or «poi», can't always parse alone; it passes when
    // some sentence the content shows (which does parse) uses it.
    const used = new Set(spans.filter((s) => /\s/.test(s.text.trim()) && parseLojban(s.text).ok).flatMap((s) => s.text.trim().split(/\s+/)));
    const unexplained = bad.filter((s) => /\s/.test(s.text.trim()) || !used.has(s.text.trim()));
    expect(unexplained.map((s) => `${s.where}: «${s.text}»`)).toEqual([]);
  });
  it('shows only Lojban words the dictionary has', () => {
    for (const s of shownLojban(courses)) {
      const r = parseLojban(s.text);
      if (r.ok) for (const w of langOf(s.text).words(r.tree)) if (!['cmevla', 'foreign'].includes(w.cls)) expect(langOf(s.text).gloss(w.text), `${w.text} (${s.where})`).toBeTruthy();
    }
  });
  it('finds Lojban spans anywhere in a course, and camxes rejects broken ones', () => {
    const spans = shownLojban([{ id: 'x', title: 'X', order: 9, decks: [{ id: 'd', title: 'D', lesson: ['Say «mi klama».'], cards: [{ id: 'x/d/a', kind: 'basic', front: '«mi klama le»', back: 'b' }] }] }]);
    expect(spans.map((s) => s.text)).toEqual(['mi klama', 'mi klama le']);
    expect(spans.map((s) => parseLojban(s.text).ok)).toEqual([true, false]);
  });
  it('places cards in course order', () => {
    const placed = placeCards(courses);
    expect(placed.map((p) => p.position)).toEqual(placed.map((_, i) => i));
  });
});

describe('content validator', () => {
  const good = { id: 'demo', title: 'Demo', order: 1, decks: [{ id: 'd', title: 'D', cards: [{ id: 'demo/d/one', kind: 'basic', front: 'Q', back: 'A' }] }] };
  it('accepts a minimal course', () => {
    expect(validateCourses([good])).toEqual([]);
  });
  it('rejects duplicate card ids, bad kinds, empty sides and wrong prefixes', () => {
    const bad = structuredClone(good) as any;
    bad.decks[0].cards.push({ id: 'demo/d/one', kind: 'basic', front: 'Q', back: 'A' });
    bad.decks[0].cards.push({ id: 'demo/d/two', kind: 'nope', front: 'Q', back: 'A' });
    bad.decks[0].cards.push({ id: 'demo/d/four', kind: 'basic', front: '', back: 'A' });
    bad.decks[0].cards.push({ id: 'other/d/three', kind: 'basic', front: 'Q', back: 'A' });
    const errors = validateCourses([bad]).join('\n');
    expect(errors).toMatch(/duplicate card id/);
    expect(errors).toMatch(/unknown kind/);
    expect(errors).toMatch(/empty front/);
    expect(errors).toMatch(/id must be "demo\/d\/<name>"/);
  });
  const withCard = (card: object, lesson?: unknown[]) => {
    const c = structuredClone(good) as any;
    c.decks[0].cards = [{ id: 'demo/d/x', ...card }];
    if (lesson) c.decks[0].lesson = lesson;
    return validateCourses([c]).join('\n');
  };

  const NET = { vars: [{ id: 'rain', p: ['0.3'] }, { id: 'sprinkler', p: ['0.4'] }, { id: 'wet', parents: ['rain', 'sprinkler'], p: ['0.99', '0.9', '0.8', '0'] }] };
  const ROW = { kind: 'tap', prompt: 'Which boxes?', board: { row: ['3', '8', '9'] }, state: { marks: { low: '0', high: '3' }, off: ['0'] }, answers: [['1', '2'], ['2', '1']], by: ["answers = [['1', '2'], ['2', '1']]"] };
  const TREE = { tree: { id: '+', kids: [{ id: '2' }, { id: '3', on: 'b' }] } };
  const GRAPH = { graph: { at: { A: [0, 0], B: [1, 0] }, links: [['A', 'B', '7']] } };
  const SQL_ROWS = { kind: 'rows', db: ['CREATE TABLE a (x INTEGER);'], from: 'SELECT x FROM a', sql: ['SELECT x FROM a WHERE x > 1;'], data: { columns: ['x'], rows: [[1], [2]] }, answer: [1] };
  const GROWTH = { kind: 'growth', program: ['def f(xs):', '    for x in xs: pass'], call: 'f(list(range(n)))', size: 'the length of the list', choices: ['log n', 'n', 'n²'], answer: 'n', measured: [[10, 11], [20, 21], [40, 41], [80, 81]] };
  it('accepts one good card of every checked kind', () => {
    const SET = { kind: 'set', prompt: 'Write it out.', given: { A: '{1, 2}' }, answer: 'A ∪ {3}' };
    const BUILD = { kind: 'build', truths: ['∃x F(x)'], falses: ['∀x F(x)'], solution: { domain: ['1', '2'], preds: { F: ['1'] } } };
    const STEPS = { kind: 'steps', prompt: 'B.', steps: [{ say: 'A.' }, { say: 'If A, then B.', needs: [] }, { say: 'So B.', needs: [1, 2] }], decoys: [{ say: 'So C.', why: 'Nothing says so.' }] };
    const LAMBDA = { kind: 'lambda', prompt: 'Swap.', type: 'A × B → B × A', solution: 'λp. (p.1, p.0)' };
    const HOL = { kind: 'hol', prompt: 'Whatever is true of Ann is true of Bo.', key: { a: 'Ann', b: 'Bo' }, answer: '∀X (X(a) → X(b))' };
    const HOLPROOF = { kind: 'holproof', premises: ['∀X X(a)'], conclusion: 'F(a)', solution: ['| ∀X X(a) : PR', '| F(a) : ∀E 1'] };
    const ANTT = { kind: 'antt', prompt: 'Swap.', start: ['swap : {A B : Type 0} → A × B → B × A', 'swap p = ?'], solution: ['swap : {A B : Type 0} → A × B → B × A', 'swap p = (p.1, p.0)'], wants: ['swap : {A B : Type 0} → A × B → B × A'] };
    const cards = [
      { kind: 'choice', prompt: 'Pick', choices: ['a', 'b'], answer: 1 },
      { kind: 'symbolize', prompt: 'It rains and it pours.', key: { R: 'it rains', P: 'it pours' }, answer: 'R ∧ P' },
      { kind: 'truthtable', formula: 'P → Q', columns: 'all' },
      { kind: 'tfl', ask: 'valid', sentences: ['P → Q', 'P', 'Q'] },
      { kind: 'rule', proof: ['| P ∧ Q : PR', '| P : ∧E 1'], line: 2 },
      { kind: 'fixproof', proof: ['| P ∨ Q : PR', '| P : ∨E 1'], explain: 'Or-elimination needs two subproofs.' },
      { kind: 'proof', premises: ['P ∧ Q'], conclusion: 'Q ∧ P', rules: 'tfl-basic', solution: ['| P ∧ Q : PR', '| Q : ∧E 1', '| P : ∧E 1', '| Q ∧ P : ∧I 2, 3'] },
      { kind: 'task', prompt: 'Make a folder called `box`.', check: '[ -d box ]', solution: ['mkdir box'] },
      { kind: 'evaluate', model: { domain: ['Ann', 'Bo'], names: { a: 'Ann' }, preds: { F: ['Ann'], L: [['Ann', 'Bo']] } }, sentence: '∃x L(a, x)' },
      { kind: 'countermodel', premises: ['∃x F(x)'], conclusion: '∀x F(x)' },
      { kind: 'proof', premises: ['∀x (F(x) → G(x))', 'F(a)'], conclusion: 'G(a)', rules: 'fol-basic', solution: ['| ∀x (F(x) → G(x)) : PR', '| F(a) : PR', '| F(a) → G(a) : ∀E 1', '| G(a) : →E 3, 2'] },
      { kind: 'task', prompt: 'Delete `old.txt`.', setup: 'touch old.txt', check: '[ ! -e old.txt ]', solution: ['rm old.txt'], hint: 'rm' },
      { kind: 'word', word: 'prami', meaning: 'x1 loves x2', ask: 'word', example: { jbo: 'mi prami do', en: 'I love you.' } },
      { kind: 'places', word: 'dunda', places: ['the giver', 'the gift', 'the receiver'] },
      { kind: 'listen', text: "mi'o", hear: ["mi'o", "mi'a"], en: 'you and I' },
      { kind: 'listen', text: 'mi klama' },
      { kind: 'say', text: 'mi prami do', en: 'I love you.', tip: 'Keep the *o* still.' },
      { kind: 'write', en: 'I love you.', answer: 'mi prami do', also: ['do se prami mi'], hint: 'x1 loves x2' },
      { kind: 'write', en: 'I give rain +3 dB.', answer: "ci la'a'o ba carvi", lang: 'lojprob' },
      { kind: 'update', prompt: 'Rain is at 0, a grey sky is worth +3.', solution: ["no la'a'o ba carvi", "lo nu lo tsani cu grusi cu ci ja'o'o lo nu ba carvi", "ja'o ci la'a'o ba carvi"] },
      { kind: 'program', prompt: 'Say that Tom is a cat.', tests: [{ ask: 'cat(X)', gives: ['X = tom'] }], solution: ['cat(tom).'] },
      { kind: 'query', prompt: 'Who is a cat? Call it `X`.', program: ['cat(tom).'], answer: 'cat(X)', about: ['X'] },
      { kind: 'predict', program: ['cat(tom).'], ask: 'cat(rex)', choices: ['true', 'false'], answer: 1 },
      { kind: 'code', prompt: 'Write `double(n)`.', tests: [{ ask: 'double(2)', gives: '4' }], solution: ['def double(n):', '    return n * 2'] },
      { kind: 'code', prompt: 'Read `a.txt` and print it.', files: { 'a.txt': 'coi' }, tests: [{ prints: 'coi' }, { prints: 'mi', files: { 'a.txt': 'mi' } }], solution: ["print(open('a.txt').read())"] },
      { kind: 'output', program: ['print(1 + 1)'], answer: '2' },
      { kind: 'output', program: ['print(x)'], answer: 'NameError', choices: ['NameError', 'x'] },
      { kind: 'arrange', prompt: 'Count.', lines: ['print(1)', 'print(2)', 'print(3)'], extra: ['print(0)'], tests: [{ prints: '1\n2\n3' }] },
      { kind: 'number', prompt: 'Two sixes?', answer: '(1/6)^2', check: ['1 / 36'] },
      { kind: 'number', prompt: 'How likely is rain?', net: NET, answer: 'rain | wet' },
      { kind: 'number', prompt: 'How many?', answer: 'C(5, 2)', as: 'number', grid: [['a', 'b'], ['1', '2']] },
      { kind: 'chances', prompt: 'Fill it in.', letters: ['A', 'B'], conditions: ['P(A) = 1/2', 'P(A & B) = 0'], solution: ['0', '1/2', '1/2', '0'] },
      { kind: 'network', prompt: '`rain` and `sprinkler` both make it `wet`.', answer: NET },
      { kind: 'independent', net: NET, about: ['rain', 'sprinkler'], given: ['wet'] },
      { kind: 'model', lang: 'problog', prompt: 'A coin.', tests: [{ then: ['query(heads).'], gives: { heads: '1/2' } }], solution: ['0.5::heads.'] },
      { kind: 'think', show: '🐈 💤', ask: 'lo mlatu cu mo', answer: 'lo mlatu cu sipna', also: ['sipna'], en: 'The cat is asleep.' },
      { kind: 'code', prompt: 'Find the smallest.', without: ['min'], tests: [{ ask: 'low([2, 1])', gives: '1', most: 10 }], solution: ['def low(xs):', '    return sorted(xs)[0]'] },
      ROW,
      { kind: 'tap', prompt: 'Preorder?', board: TREE, answers: [['+', '2', '3']], by: ["answers = [['+', '2', '3']]"] },
      { kind: 'tap', prompt: 'Which box?', board: { cells: [['1', '2'], ['3', '4']] }, answers: [['1,0']], by: ["answers = [['1,0']]"] },
      GROWTH,
      { kind: 'sql', prompt: 'Who?', db: 'library', others: [['DELETE FROM loan;']], solution: ['SELECT name FROM person;'] },
      { kind: 'sql', prompt: 'Make it.', solution: ['CREATE TABLE a (n INTEGER);'], checks: [{ do: 'INSERT INTO a VALUES (1)' }] },
      SQL_ROWS,
      { kind: 'result', sql: ['SELECT 1;'], answer: '1' },
      { kind: 'chip', prompt: 'Build it.', parts: ['Nand'], most: 1, tries: [{ a: 1 }], solution: ['chip Not(a) -> out', '  out = Nand(a, a)'] },
      { kind: 'language', prompt: 'At least one a.', form: 'expression', letters: 'ab', solution: ['(a|b)*a(a|b)*'], starter: ['a'], show: [{ form: 'dfa', text: ['start A', 'accept B', 'A a -> B'] }] },
      { kind: 'language', prompt: 'All ones.', form: 'turing', letters: '01', solution: ['start A', 'accept B', 'A 0 -> 1 R A', 'A 1 -> R A', 'A _ -> S B'], tape: [['01', '11']] },
      { kind: 'walk', form: 'nfa', machine: ['start A', 'accept B', 'A a -> A', 'A a -> B'], word: 'aa' },
      { kind: 'belongs', lang: { form: 'expression', text: ['a*b'] }, words: ['ab', 'ba', 'b'] },
      { kind: 'derive', grammar: ['S -> S S | a'], word: 'aaa', trees: 2 },
      { kind: 'example', prompt: 'One that fits.', letters: 'ab', needs: [{ lang: { form: 'expression', text: ['a*b'] }, in: true }], most: 1, solution: 'b' },
      { kind: 'pump', prompt: 'Win.', lang: { form: 'grammar', text: ['S -> a S b | ε'] }, letters: 'ab', states: 3, solution: 'aaabbb' },
      { kind: 'wires', chip: ['chip A(a) -> out', '  out = Not(a)'], set: { a: 1 } },
      { kind: 'bits', prompt: 'Set 5.', width: 4, value: 5, as: ['plain'], fields: [['a', 1], ['b', 3]] },
      { kind: 'asm', prompt: 'Set r1.', given: [{ regs: { r2: 1 }, mem: { 20: [1] }, key: 32 }], look: ['r1', '20..22', 'text', 'screen'], solution: ['  set r1, 5'] },
      { kind: 'trace', program: ['  set r1, 5'], ask: 'r1', answer: '5', choices: ['5', '6'] },
      { kind: 'code', lang: 'js', prompt: 'Write `half.js`.', file: 'half.js', given: ['import { half } from "./half.js";', 'console.log(half(4));'], tests: [{ prints: '2' }], solution: ['export const half = (n) => n / 2;'] },
      { kind: 'output', lang: 'js', program: ['const x = 1;'], ask: 'x + "1"', answer: '"11"' },
      { kind: 'page', prompt: 'A heading.', edit: ['html'], solution: { html: ['<h1>coi</h1>'] }, tests: [{ that: 'There’s a heading.', js: ['ok($("h1"), "none");'], width: 600, stored: { a: '1' } }] },
      { kind: 'page', prompt: 'Make it red.', html: ['<p>coi</p>'], css: ['p { }'], edit: ['css'], goal: true, solution: { css: ['p { color: red; }'] }, tests: [{ that: 'It’s red.', js: ['is(style("p", "color"), "rgb(255, 0, 0)");'] }] },
      SET,
      { kind: 'set', prompt: 'A part of B.', find: ['A'], given: { B: '{1, 2}' }, facts: ['A ⊆ B', 'A ≠ ∅'], solution: { A: '{1}' } },
      BUILD,
      { kind: 'express', prompt: 'Even.', free: ['x'], numbers: 20, answer: '∃y x = y + y', without: ['×'] },
      { kind: 'resolve', clauses: ['A ∨ B', '¬A', '¬B'] },
      { kind: 'worlds', model: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' }, formula: '□A' },
      { kind: 'worlds', model: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' }, formula: 'F A', tongue: 'time' },
      { kind: 'kripke', truths: ['□A', '◇A'], falses: ['A'], solution: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' } },
      { kind: 'kripke', falses: ['A ∨ ¬A'], grows: true, solution: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' } },
      { kind: 'tree', argument: ['□(A → B)', '□A', '□B'] },
      { kind: 'values', logic: 'K3', formulas: ['A ∨ ¬A'] },
      { kind: 'proof', premises: ['□(A ∧ B)'], conclusion: '□A', rules: 'K', solution: ['| □(A ∧ B) : PR', '|| □ : AS', '|| A ∧ B : □E 1', '|| A : ∧E 3', '| □A : □I 2–4'] },
      { kind: 'reduce', term: '(λx. x) a' },
      LAMBDA,
      { kind: 'lambda', prompt: 'Not.', uses: ['true', 'false'], tests: ['M true = false', 'M false = true'], solution: 'λb. b false true' },
      { kind: 'typeof', term: 'λx. f x', env: { f: 'e → t' } },
      HOL,
      HOLPROOF,
      ANTT,
      STEPS,
      { kind: 'proof', premises: ['∀x x + 0 = x'], conclusion: '1 + 0 = 1', rules: 'all', numbers: true, solution: ['| ∀x x + 0 = x : PR', '| 1 + 0 = 1 : ∀E 1'] },
    ];
    for (const c of cards) expect(withCard(c), JSON.stringify(c)).toBe('');
    expect(withCard({ ...SET, answer: '{1, ' })).not.toBe('');
    expect(withCard({ kind: 'set', prompt: 'x', find: ['A'], facts: ['A = {1}'], solution: { A: '{2}' } })).not.toBe('');
    expect(withCard({ ...BUILD, truths: ['∀x F(x)'], falses: ['∃x F(x)'] })).not.toBe('');
    expect(withCard({ kind: 'express', prompt: 'x', free: ['x'], numbers: 20, answer: '∃y y = y' })).not.toBe('');
    expect(withCard({ kind: 'express', prompt: 'x', free: ['x'], numbers: 20, answer: '∃y x = 2 × y', without: ['×'] })).not.toBe('');
    expect(withCard({ kind: 'resolve', clauses: ['A ∨ B', '¬A'] })).not.toBe('');
    expect(withCard({ kind: 'worlds', model: { worlds: { 1: '' }, arrows: '1>3' }, formula: 'A' })).not.toBe('');
    expect(withCard({ kind: 'worlds', model: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' }, formula: 'Ka A', tongue: 'agents' })).not.toBe('');
    expect(withCard({ kind: 'kripke', truths: ['A'], solution: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' } })).toMatch(/solution doesn't do it/);
    expect(withCard({ kind: 'kripke', truths: ['□A'], solution: { worlds: { 1: '' }, arrows: '' } })).toMatch(/lone|single empty world/);
    expect(withCard({ kind: 'tree', argument: ['A', '◇A'] })).toMatch(/too little/);
    expect(withCard({ kind: 'values', logic: 'K4', formulas: ['A'] })).toMatch(/no such logic/);
    expect(withCard({ kind: 'values', logic: 'FDE', formulas: ['A ∧ B'] })).toMatch(/too many to fill in/);
    expect(withCard({ kind: 'proof', premises: ['□A'], conclusion: 'A', rules: 'K', solution: ['| □A : PR', '| A : RT 1'] })).not.toBe('');
    expect(withCard({ kind: 'reduce', term: 'λx. x' })).not.toBe('');
    expect(withCard({ kind: 'reduce', term: '(λx. x x) (λx. x x)' })).not.toBe('');
    expect(withCard({ ...LAMBDA, solution: 'λp. p' })).not.toBe('');
    expect(withCard({ kind: 'typeof', term: 'λx. (x' })).not.toBe('');
    expect(withCard({ ...HOL, answer: '∀X (X(a) → X(a))' })).not.toBe('');
    expect(withCard({ ...HOL, answer: 'X(a) → ' })).not.toBe('');
    expect(withCard({ ...HOLPROOF, solution: ['| ∀X X(a) : PR', '| F(b) : ∀E 1'] })).not.toBe('');
    expect(withCard({ ...ANTT, wants: ['swap'] })).not.toBe('');
    expect(withCard({ ...ANTT, start: [] })).not.toBe('');
    expect(withCard({ ...STEPS, steps: [{ say: 'a', needs: [2] }, { say: 'b' }] })).not.toBe('');
    const JOBS = [{ name: 'A', at: 0, needs: 2 }, { name: 'B', at: 1, needs: 1 }];
    const C = { kind: 'c', prompt: 'Print hi.', solution: ['int main(void) { puts("hi"); }'], tests: [{ prints: 'hi' }] };
    const SPACE = { bits: 6, offset: 4, table: { 1: { frame: 3 } } };
    const RACE = { kind: 'race', prompt: 'Lose one.', shared: { n: 0 }, threads: { A: ['n = n + 1;'], B: ['n = n + 1;'] }, aim: { end: 'n == 1' } };
    const SYNC = { kind: 'sync', prompt: 'Make it right.', shared: { n: 0, m: 'lock' }, threads: RACE.threads, ends: ['n == 2'], solution: { A: ['lock(m);', 'n = n + 1;', 'unlock(m);'], B: ['lock(m);', 'n = n + 1;', 'unlock(m);'] } };
    const DISK = { kind: 'disk', files: { 'a.txt': ['x'] }, work: { do: 'append', path: '/a.txt', text: 'y' }, ask: 'writes' };
    const COUT = { kind: 'cout', program: ['int main(void) { puts("hi"); }'], answer: 'hi' };
    const EVICT = { kind: 'evict', trace: ['A', 'B', 'C', 'A'], frames: 2, rule: 'lru' };
    for (const good of [C, COUT, { ...COUT, choices: ['hi', 'ho'] }, { kind: 'schedule', plan: { jobs: JOBS, rule: 'rr', slice: 1 } }, { kind: 'translate', space: SPACE, address: 0x12 }, { kind: 'translate', space: SPACE, address: 0x02 }, EVICT, RACE, SYNC, DISK, { ...DISK, ask: 'reads' }, { ...DISK, ask: 'wrong', arrived: ['data map'] }]) expect(withCard(good), JSON.stringify(good)).toBe('');
    for (const [bad, says] of [
      [{ ...C, tests: [{ prints: '' }] }, /does nothing passes/], [{ ...C, tests: [{}] }, /needs prints/], [{ ...COUT, choices: ['ho', 'ha'] }, /include the answer/],
      [{ kind: 'schedule', plan: { jobs: JOBS, rule: 'lottery' } }, /needs draws/], [{ kind: 'schedule', plan: { jobs: [{ name: 'A', at: 0, needs: 30 }, JOBS[1]], rule: 'fifo' } }, /too many to tap/],
      [{ kind: 'translate', space: { bits: 6, offset: 4 }, address: 1 }, /needs a table/], [{ kind: 'translate', space: { ...SPACE, table: { 1: { frame: 1 } } }, address: 0x12 }, /the address itself/],
      [{ ...EVICT, frames: 3 }, /nothing ever has to go/], [{ ...RACE, aim: { end: 'n == 5' } }, /no order/], [{ ...RACE, aim: { end: 'n == 2' } }, /one thread after the other/],
      [{ ...SYNC, solution: {} }, /the solution fails/], [{ ...SYNC, threads: SYNC.solution }, /already right/], [{ ...DISK, ask: 'wrong', arrived: ['data map', 'data 2', 'inode 1'] }, /everything arrives/], [{ ...DISK, work: { do: 'read', path: '/b' }, ask: 'reads' }, /no \/b/],
    ] as const) expect(withCard(bad), JSON.stringify(bad)).toMatch(says);
    const block = (b: unknown) => withCard({ kind: 'basic', front: 'Q', back: 'A' }, [b]);
    for (const good of [{ c: ['int main(void) {}'], out: 'x' }, { plan: { jobs: JOBS, rule: 'fifo' }, rules: ['fifo', 'rr'] }, { space: SPACE, address: 3 }, { visits: ['A', 'B'], frames: 1, rule: 'lru' }, { threads: RACE.threads, shared: { n: 0 } }, { disk: DISK.files, works: [DISK.work] }, { disk: DISK.files, works: [DISK.work], arrived: ['data map'] }, { lambda: '(λx. x) a' }, { lambda: '(λx. x x) (λx. x x)', only: 3 }, { term: 'λx. x x' }, { hol: '∀X (X(a) → X(b))' }, { holproof: ['| F(a) : PR', '| ∃X X(a) : ∃I 1'] }, { antt: ['a : Type 0'], says: ['x'] }, { sets: ['{1, 2} ∩ {2}', '1 ∈ {1}'] }, { about: '∃y x = y + y', upto: 20 }, { about: '0 = 0', coded: true }, { refute: ['A', 'A → B', 'B'] }, { model: { domain: ['1'], preds: { F: ['1'] } }, asks: ['∀x F(x)'] }, { worlds: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' }, ask: '◇A' }, { tree: ['□A', 'A'], system: 'T' }, { values: ['A → B'], logic: 'L3' }]) expect(block(good), JSON.stringify(good)).toBe('');
    for (const bad of [{ c: ['int main(void) {}'] }, { memory: ['int x;'], boxes: [] }, { threads: { A: ['n = ;'] }, shared: { n: 0 } }, { disk: {}, works: [DISK.work] }, { lambda: '(λx. x x) (λx. x x)' }, { lambda: 'λ. x' }, { term: '(x' }, { hol: '∀X (X(a)' }, { hol: 'F(F)' }, { holproof: ['| F(a) : PR', '| F(b) : R 1'] }, { antt: [] }, { sets: ['{1, 2'] }, { sets: [] }, { about: 'x = = y' }, { refute: ['A', 'B'] }, { model: { domain: ['1'], preds: {} }, asks: ['∀x (F(x)'] }, { worlds: { worlds: { 1: '' }, arrows: '1>2' } }, { worlds: { worlds: { 1: '', 2: 'A' }, arrows: '1>2' }, ask: '□' }, { tree: ['A', 'B'], system: 'GL' }, { values: ['A →'], logic: 'L3' }]) expect(block(bad), JSON.stringify(bad)).not.toBe('');
    const CRATE = { program: ['fn main() {', '    let x = ⟦1⟧ + ⟦2⟧;', '}'] };
    const PROMISE = { kind: 'promise', prompt: 'Say it.', start: ['x = ?'], solution: ['x = 1'], proofs: [{ claim: 'It is so', lines: ['a = b'], says: 'No.' }], others: [{ answer: ['x = 2'], fails: 0 }] };
    const SPOTS = { kind: 'spots', prompt: 'Which?', crate: CRATE, right: [1] };
    const RUNS = { kind: 'runs', crate: CRATE, answer: 'hi' };
    const RATTLE = { kind: 'rattle', prompt: 'Write it.', start: ['fn a()', '{}'], solution: ['fn a()', '{ b }'], keep: ['fn a()'], prints: 'hi', look: ['It has b.'] };
    for (const good of [PROMISE, SPOTS, { ...SPOTS, because: 'refused' }, RUNS, { ...RUNS, choices: ['hi', 'ho'] }, RATTLE]) expect(withCard(good), JSON.stringify(good)).toBe('');
    for (const [bad, says] of [
      [{ ...PROMISE, proofs: [] }, /needs proofs/], [{ ...PROMISE, others: [{ answer: ['x = 2'], fails: 1 }] }, /needs others/], [{ ...PROMISE, start: ['x = 1'] }, /start is the solution/],
      [{ ...SPOTS, right: [2] }, /right must be/], [{ ...SPOTS, right: [0, 1] }, /must be wrong/], [{ ...SPOTS, crate: { program: ['⟦a⟧ ⟦b'] } }, /on the same line/], [{ ...SPOTS, crate: { program: ['⟦a⟧ ⟦b⟧ ⟦c⟧'] }, right: [0, 1], because: 'refused' }, /refuses at one place/],
      [{ ...RUNS, choices: ['ho', 'ha'] }, /include the answer/], [{ ...RUNS, crate: {} }, /needs a program/], [{ ...RUNS, crate: { ...CRATE, specs: [] } }, /specs must be/],
      [{ ...RATTLE, keep: ['fn b()'] }, /has to stay/], [{ ...RATTLE, look: [] }, /look must be/], [{ ...RATTLE, prints: '' }, /what it prints/],
    ] as const) expect(withCard(bad), JSON.stringify(bad)).toMatch(says);
    for (const good of [{ crate: CRATE, out: 'x' }, { crate: CRATE, refused: 'x' }, { crate: CRATE, open: ['x'] }]) expect(block(good), JSON.stringify(good)).toBe('');
    for (const bad of [{ crate: { program: [] } }, { crate: CRATE, out: 'x', refused: 'y' }, { crate: CRATE, open: [] }]) expect(block(bad), JSON.stringify(bad)).not.toBe('');
    // Course 16.
    const SPRIG = { kind: 'sprig', prompt: 'Print 6.', start: [''], solution: ['print(6);'], tests: [{}], others: [['print(7);']] };
    const STEM = { kind: 'stem', prompt: 'Double it.', start: [''], solution: ['get 0', 'push 2', 'mul', 'print'], tests: [{ slots: [4] }], others: [['get 0', 'print']] };
    const STACK = { kind: 'stack', code: ['push 1', 'push 2', 'add', 'print'], ask: [2, 3] };
    const THREE = ['a = 1', 'b = 2', 'c = a + b', 'return c'];
    const HEAP = { kind: 'heap', prompt: 'What goes?', heap: { roots: [{ name: 'x', to: 'A' }], things: [{ id: 'A', holds: [] }, { id: 'B', holds: ['A'] }] }, ask: 'swept' };
    for (const good of [SPRIG, { ...SPRIG, tongue: 'spati', solution: ['ko ciska li xa'], others: [['ko ciska li ze']] }, STEM, STACK, { kind: 'brackets', expr: '1 + 2 * 3' }, { kind: 'live', code: THREE, after: [1, 3] }, { kind: 'share', code: THREE, registers: 2 }, { kind: 'share', code: THREE, registers: 1, memory: 1 }, HEAP, { ...HEAP, ask: 'moved' }]) expect(withCard(good), JSON.stringify(good)).toBe('');
    for (const [bad, says] of [
      [{ ...SPRIG, solution: ['print(6)'] }, /the solution fails/], [{ ...SPRIG, start: ['print(3 + 3);'] }, /already right/], [{ ...SPRIG, others: [['print(3 * 2);']] }, /isn’t refused/], [{ ...SPRIG, start: ['print(1);'], solution: ['let x = 1;'], others: [] }, /shows nothing/],
      [{ ...STEM, solution: ['get 0', 'dubble'] }, /the solution fails/], [{ ...STEM, others: [['get 0', 'get 0', 'add', 'print']] }, /isn’t refused/], [{ ...STACK, ask: [9] }, /never run/], [{ ...STACK, code: ['push 1', 'add'], ask: [1] }, /stops with/],
      [{ kind: 'brackets', expr: '(1 + 2)' }, /no brackets are missing/], [{ kind: 'brackets', expr: '1 +' }, /value should stand/], [{ kind: 'live', code: THREE, after: [4] }, /too easy/], [{ kind: 'live', code: ['a ='], after: [1] }, /can’t read line 1/],
      [{ kind: 'share', code: THREE, registers: 3 }, /a register for every name/], [{ kind: 'share', code: THREE, registers: 1 }, /have to go to memory/], [{ ...HEAP, heap: { ...HEAP.heap, things: [HEAP.heap.things[0]] } }, /nothing is to be tapped/], [{ ...HEAP, heap: { ...HEAP.heap, roots: [{ name: 'x', to: 'Z' }] } }, /there’s no Z/], [{ ...HEAP, ask: 'freed' }, /who lets go/],
    ] as const) expect(withCard(bad), JSON.stringify(bad)).toMatch(says);
    for (const good of [{ sprig: ['print(1);'], out: '1' }, { sprig: ['print(x);'], error: 'There’s no `x` here.' }, { sprig: ['ko ciska li pa'], tongue: 'spati', out: '1' }, { stem: ['push 1', 'print'] }, { parsed: '1 + 2' }, { three: THREE }, { heap: HEAP.heap }]) expect(block(good), JSON.stringify(good)).toBe('');
    for (const bad of [{ sprig: ['print(1);'], out: '2' }, { sprig: ['print(1);'] }, { sprig: ['print(x);'], out: '1' }, { stem: ['psh 1'] }, { parsed: '1 +' }, { three: ['a = = 1'] }, { heap: { roots: [{ name: 'x', to: 'Q' }], things: [] } }]) expect(block(bad), JSON.stringify(bad)).not.toBe('');
    // Course 17.
    const PK = { kind: 'packet', prompt: 'Who sent it?', packet: { ip: { src: '10.0.0.1', dst: '10.0.0.2' }, udp: { src: 5, dst: 7 }, data: 'coi' }, start: 'ip', field: 'ip.src', ask: 'tap' };
    const WAY = { kind: 'forward', routes: [{ to: '10.0.0.0/24', dev: 'eth0' }, { to: 'default', via: '10.0.0.1' }], address: '10.0.0.7' };
    const ROUND = { kind: 'rounds', links: 'A-B 1, B-C 2', cells: ['A.C'], round: 2 };
    const TALK = { kind: 'talk', script: ['A 10, B 20', 'A SYN', 'B SYN', 'A'], ask: ['2.ack'] };
    const HOPE = ['sender', 'ready: next -> send d -> ready', 'receiver', 'want: got d -> deliver -> want'];
    const SURE = ['sender', 'r0: next -> send a -> w0', 'w0: got x -> r1', 'w0: late -> send a -> w0', 'r1: next -> send b -> w1', 'w1: got y -> r0', 'w1: late -> send b -> w1', 'receiver', 'n0: got a -> deliver -> send x -> n1', 'n0: got b -> send y -> n0', 'n1: got b -> deliver -> send y -> n0', 'n1: got a -> send x -> n1'];
    const MISHAP = { kind: 'mishap', prompt: 'Skip one.', protocol: HOPE, line: { lose: true }, aim: 'skipped' };
    const PROTO = { kind: 'protocol', prompt: 'Make it hold.', start: HOPE, line: { lose: true }, solution: SURE, others: [HOPE] };
    const WINDOW = { kind: 'window', rounds: 6, limit: 4, trouble: [{ round: 4, what: 'missing' }], ask: [5] };
    for (const good of [PK, { ...PK, ask: 'say', field: 'udp.dst', help: true }, WAY, ROUND, { ...ROUND, round: undefined, map: 'A' }, TALK, MISHAP, PROTO, { ...PROTO, given: 'sender' }, { ...PROTO, clock: 'sender', messages: ['a', 'b', 'x', 'y'], others: undefined }, WINDOW]) expect(withCard(good), JSON.stringify(good)).toBe('');
    for (const [bad, says] of [
      [{ ...PK, prompt: '' }, /needs a prompt/], [{ ...PK, field: 'tcp.src' }, /no field tcp.src/], [{ ...PK, help: true }, /nothing to find/], [{ ...PK, field: 'ip.version' }, /smaller than a byte/], [{ ...PK, ask: 'see' }, /tap or say/], [{ ...PK, packet: '45 00 00' }, /./],
      [{ ...WAY, address: '10.0.0' }, /isn’t an address/], [{ ...WAY, routes: [{ to: '10.0.0.7/24', dev: 'eth0' }] }, /should be written/], [{ ...WAY, routes: [{ to: '10.0.0.0/24' }] }, /leads nowhere/],
      [{ ...ROUND, map: 'A' }, /either a round or map/], [{ ...ROUND, cells: ['A.Z'] }, /no entry A.Z/], [{ ...TALK, ask: ['9.ack'] }, /doesn’t stand/], [{ ...TALK, ask: [] }, /about nothing/],
      [{ ...MISHAP, line: {} }, /can’t happen/], [{ ...MISHAP, protocol: ['sender', 'x'] }, /line 2/], [{ ...PROTO, solution: HOPE }, /the solution fails/], [{ ...PROTO, start: SURE }, /already right/], [{ ...PROTO, others: [SURE] }, /passes/], [{ ...PROTO, clock: 'receiver' }, /only the receiver has a clock/], [{ ...PROTO, messages: ['a', 'x'] }, /the solution fails/],
      [{ ...WINDOW, ask: [7] }, /isn’t there/], [{ ...WINDOW, trouble: [{ round: 9, what: 'missing' }] }, /isn’t in one of the rounds/],
    ] as const) expect(withCard(bad), JSON.stringify(bad)).toMatch(says);
    for (const good of [{ packet: PK.packet, start: 'ip', find: 'ip.src' }, { routes: WAY.routes, address: '10.0.0.7' }, { links: 'A-B 1, B-C 2' }, { talk: TALK.script }, { protocol: SURE, line: { lose: true } }, { windows: 9, limit: 4 }, { sharing: [2, 14], room: 20, turns: 9 }, { zones: [{ server: 'root.', zone: '.', lines: ['a. 300 A 10.0.0.1'] }], name: 'a' }]) expect(block(good), JSON.stringify(good)).toBe('');
    for (const bad of [{ packet: PK.packet, start: 'ip', find: 'tcp.src' }, { routes: [], address: '10.0.0.7' }, { links: 'A B' }, { talk: ['A SYN'] }, { protocol: ['x'], line: {} }]) expect(block(bad), JSON.stringify(bad)).not.toBe('');
    // Course 18.
    const MEM = { stack: [{ name: 'name', size: 8 }, { name: 'ok', size: 4, kind: 'number', holds: 0 }, { name: 'after', size: 4, kind: 'number', holds: 1234 }], copy: { into: 'name', how: 'line' } };
    const FILL = { kind: 'fill', prompt: 'Overwrite `ok`.', memory: MEM, want: [{ slot: 'ok', not: 0 }], solution: 'AAAAAAAAB', keep: ['after'], others: ['AAAAAAAA', 'hi'] };
    const SQLDB = "CREATE TABLE users (name TEXT, pw TEXT, token TEXT);\nINSERT INTO users VALUES ('admin', 's3cr3t', 'FLAG-9'), ('kim', 'kimpw', 'x');";
    const CRACK = { kind: 'crack', prompt: 'Get in.', target: { lang: 'sql', program: ["SELECT name, token FROM users WHERE name = '{{name}}' AND pw = '{{pw}}'"], fields: [{ name: 'name', label: 'Name' }, { name: 'pw', label: 'Password' }], wins: 'FLAG-9', db: SQLDB }, done: 'When the token comes back.', solution: ["admin' --", 'x'], others: [['admin', 'x'], ['kim', 'kimpw']] };
    const PAGECRACK = { kind: 'crack', prompt: 'Pop it.', target: { lang: 'page', program: ['<div>{{c}}</div>'], fields: [{ name: 'c', label: 'Comment' }], test: ['ok(window.pwned === 1, "ran");'] }, done: 'When the script runs.', solution: ['<img src=x onerror="window.pwned = 1">'], others: [['plain'], ['']] };
    const INTR = { kind: 'intruder', prompt: 'Be the enemy.', protocol: ['A -> B: {A, Na}pk(B)', 'B -> A: {Na, Nb}pk(A)', 'A -> B: {Nb}pk(B)', 'B knows A on Na, Nb'], only: ['A a e', 'B b'] };
    const SECURE = { kind: 'secure', prompt: 'Name the recipient.', goals: ['B knows A on M'], start: ['A -> B: {M}sk(A)'], solution: ['A -> B: {B, M}sk(A)'], others: [['A -> B: M'], ['A -> B: {A, M}sk(A)']] };
    const WALL = { kind: 'wall', prompt: 'Finish the wall.', names: { office: '10.0.1.0/24', web: '10.0.3.80', db: '10.0.3.5' }, solution: ['allow tcp from internet to web port 443', 'allow answers', 'otherwise deny'], starter: ['otherwise deny'], others: [['allow all'], ['allow tcp from internet to web port 443', 'otherwise deny']] };
    const DEFEND = { kind: 'defend', prompt: 'Spend well.', tree: ['get in: any', '  guess it: 20', '  phish it: 15', '  break the wire: 60'], measures: [{ name: 'password rules', cost: 1, makes: { 'guess it': 60 } }, { name: 'phishing training', cost: 2, makes: { 'phish it': 40 } }, { name: 'a key', cost: 5, makes: { 'guess it': null, 'phish it': null } }], atLeast: 30 };
    for (const good of [FILL, CRACK, PAGECRACK, INTR, SECURE, WALL, DEFEND]) expect(withCard(good), JSON.stringify(good)).toBe('');
    for (const [bad, says] of [
      [{ ...FILL, solution: 'AAAAAAAA' }, /doesn’t do it/], [{ ...FILL, want: [{ slot: 'nope', not: 0 }] }, /there’s no nope/],
      [{ ...CRACK, done: '' }, /needs done/], [{ ...CRACK, target: { ...CRACK.target, wins: undefined } }, /when it’s broken/],
      [{ ...INTR, only: [] }, /needs only/], [{ ...SECURE, start: ['A -> B: {B, M}sk(A)'] }, /already safe/], [{ ...SECURE, solution: ['A -> B: {M}sk(A)'] }, /the solution fails/],
      [{ ...WALL, starter: WALL.solution }, /already right/], [{ ...WALL, others: [WALL.solution] }, /passes/],
      [{ ...DEFEND, atLeast: 1 }, /nothing has to be done/], [{ ...DEFEND, tree: ['get in: any', '  guess it: 20', '  phish it: 15', '  phish it: 99'] }, /same name/],
    ] as const) expect(withCard(bad), JSON.stringify(bad)).toMatch(says);
    expect(withCard({ kind: 'sql', prompt: 'x', solution: [] })).toMatch(/needs a solution/);
    expect(withCard({ kind: 'sql', prompt: 'x', solution: ['a'], others: ['DELETE FROM a'] })).toMatch(/lists of lines/);
    expect(withCard({ kind: 'sql', prompt: 'x', solution: ['a'], checks: [{}] })).toMatch(/something to do/);
    expect(withCard({ ...SQL_ROWS, answer: [2] })).toMatch(/places of rows/);
    expect(withCard({ ...SQL_ROWS, data: { columns: ['x'], rows: [[1], [1]] } })).toMatch(/tell the rows apart/);
    expect(withCard({ kind: 'result', sql: ['SELECT 1;'], answer: '1', choices: ['2', '3'] })).toMatch(/include the answer/);
    expect(withCard({ kind: 'chip', prompt: 'x', parts: ['Nand'], solution: ['out = a'] })).toMatch(/begins with `chip`/);
    expect(withCard({ kind: 'chip', prompt: 'x', solution: ['chip A(a) -> b'] })).toMatch(/needs parts/);
    const LANG = { kind: 'language', prompt: 'x', form: 'expression', letters: 'ab', solution: ['a*'] };
    for (const bad of [{ letters: '' }, { solution: ['(a'] }, { solution: [] }, { form: 'nonsense' }, { starter: ['(a|a)*'] }, { show: [{ form: 'dfa', text: ['A a -> B'] }] }]) expect(withCard({ ...LANG, ...bad }), JSON.stringify(bad)).not.toBe('');
    expect(withCard({ kind: 'walk', form: 'dfa', machine: ['start A', 'accept A', 'A a -> A'], word: 'ab' })).not.toBe('');
    expect(withCard({ kind: 'walk', form: 'dfa', machine: ['start A', 'accept A', 'A a -> A', 'A a -> B'], word: 'a' })).not.toBe('');
    expect(withCard({ kind: 'belongs', lang: { form: 'expression', text: ['a*'] }, words: ['a', 'aa', 'aaa'] })).toMatch(/some words must belong/);
    expect(withCard({ kind: 'belongs', hidden: true, lang: { form: 'expression', text: ['a*'] }, words: ['a', 'b', 'aa'] })).toMatch(/needs a prompt/);
    expect(withCard({ kind: 'derive', grammar: ['S -> a S b | a b'], word: 'aab' })).not.toBe('');
    expect(withCard({ kind: 'derive', grammar: ['S -> a S b | a b'], word: 'aabb', trees: 2 })).not.toBe('');
    expect(withCard({ kind: 'example', prompt: 'x', letters: 'ab', needs: [{ lang: { form: 'expression', text: ['a*b'] }, in: true }], solution: 'a' })).not.toBe('');
    expect(withCard({ kind: 'pump', prompt: 'x', lang: { form: 'expression', text: ['a*'] }, letters: 'a', states: 3, solution: 'aaa' })).not.toBe('');
    expect(withCard({ kind: 'basic', front: 'Q', back: 'A' }, [{ lang: 'expression', text: ['a*b'], word: 'aab' }])).toBe('');
    expect(withCard({ kind: 'basic', front: 'Q', back: 'A' }, [{ lang: 'expression', text: ['a*(b'] }])).not.toBe('');
    expect(withCard({ kind: 'wires', chip: ['chip A(a) -> out'], set: { a: 2 } })).toMatch(/a 0 or 1/);
    expect(withCard({ kind: 'bits', prompt: 'x', width: 4, value: 16 })).not.toBe('');
    expect(withCard({ kind: 'bits', prompt: 'x', width: 4, value: 1, fields: [['a', 1]] })).not.toBe('');
    expect(withCard({ kind: 'asm', prompt: 'x', look: ['r9'], solution: ['set r1, 5'] })).toMatch(/needs look/);
    expect(withCard({ kind: 'asm', prompt: 'x', look: ['r1'], given: [{ regs: { r0: 5 } }], solution: ['set r1, 5'] })).not.toBe('');
    expect(withCard({ kind: 'trace', program: ['set r1, 5'], ask: 'r1', answer: '5', choices: ['1', '2'] })).toMatch(/include the answer/);
    expect(withCard({ kind: 'code', lang: 'ruby', prompt: 'x', tests: [{ prints: '1' }], solution: ['p 1'] })).toMatch(/lang must be js/);
    expect(withCard({ kind: 'code', lang: 'js', file: 'a.js', prompt: 'x', tests: [{ prints: '1' }], solution: ['export const a = 1;'] })).toMatch(/the program that uses it/);
    expect(withCard({ kind: 'page', prompt: 'x', edit: ['svg'], solution: { svg: ['a'] }, tests: [{ that: 'a', js: ['ok(1)'] }] })).toMatch(/edit must name/);
    expect(withCard({ kind: 'page', prompt: 'x', edit: ['css'], solution: { html: ['a'] }, tests: [{ that: 'a', js: ['ok(1)'] }] })).toMatch(/exactly the parts in edit/);
    expect(withCard({ kind: 'page', prompt: 'x', edit: ['css'], solution: { css: ['a'] }, tests: [{ js: ['ok(1)'] }] })).toMatch(/needs tests/);
  });

  it('catches wrong answers and broken content in checked kinds', () => {
    expect(withCard({ kind: 'choice', prompt: 'Pick', choices: ['a', 'b'], answer: 2 })).toMatch(/index of a choice/);
    expect(withCard({ kind: 'symbolize', prompt: 'x', key: { R: 'r' }, answer: 'R ∧ S' })).toMatch(/key doesn't define/);
    expect(withCard({ kind: 'symbolize', prompt: 'x', key: { R: 'r', S: 's' }, answer: 'R' })).toMatch(/isn't used/);
    expect(withCard({ kind: 'symbolize', prompt: 'x', key: { R: 'r' }, answer: 'R ∧' })).toMatch(/doesn't parse/);
    expect(withCard({ kind: 'truthtable', formula: 'P ∧ Q ∧ R ∧ S' })).toMatch(/at most 3 letters/);
    expect(withCard({ kind: 'truthtable', formula: '∀x F(x)' })).toMatch(/TFL sentence/);
    expect(withCard({ kind: 'tfl', ask: 'equivalent', sentences: ['P'] })).toMatch(/takes 2 sentences/);
    expect(withCard({ kind: 'rule', proof: ['| P ∧ Q : PR', '| P : ∧E 1'], line: 1 })).toMatch(/not a premise/);
    expect(withCard({ kind: 'rule', proof: ['| P ∧ Q : PR', '| R : ∧E 1'], line: 2 })).toMatch(/must be correct/);
    expect(withCard({ kind: 'fixproof', proof: ['| P ∧ Q : PR', '| P : ∧E 1'], explain: 'x' })).toMatch(/exactly one wrong line/);
    expect(withCard({ kind: 'proof', premises: ['P ∧ Q'], conclusion: 'Q ∧ P', rules: 'tfl-basic', solution: ['| P ∧ Q : PR', '| Q ∧ P : R 1'] })).toMatch(/solution doesn't check/);
    expect(withCard({ kind: 'proof', premises: ['P ∨ Q', '¬P'], conclusion: 'Q', rules: 'tfl-basic', solution: ['| P ∨ Q : PR', '| ¬P : PR', '| Q : DS 1, 2'] })).toMatch(/isn't allowed/);
    expect(withCard({ kind: 'task', prompt: 'Make a folder.', check: '[ -d box ]', solution: [] })).toMatch(/needs a solution/);
    expect(withCard({ kind: 'evaluate', model: { domain: ['Ann'], preds: { F: ['Bo'] } }, sentence: '∃x F(x)' })).toMatch(/isn't in the domain/);
    expect(withCard({ kind: 'evaluate', model: { domain: ['Ann'], preds: {} }, sentence: 'F(a)' })).toMatch(/doesn't say what a refers to|doesn't give F/);
    expect(withCard({ kind: 'evaluate', model: { domain: ['Ann'], preds: { F: ['Ann'] } }, sentence: 'F(x)' })).toMatch(/free variable/);
    expect(withCard({ kind: 'countermodel', premises: ['∀x F(x)'], conclusion: '∃x F(x)' })).toMatch(/may be valid/);
    expect(withCard({ kind: 'countermodel', premises: ['∃x∃y∃z R(x, y, z)'], conclusion: 'P' })).toMatch(/at most 2/);
    expect(withCard({ kind: 'proof', premises: ['∀x F(x)'], conclusion: '¬∃x ¬F(x)', rules: 'fol-basic', solution: ['| ∀x F(x) : PR', '| ¬∃x ¬F(x) : CQ 1'] })).toMatch(/isn't allowed/);
    expect(withCard({ kind: 'task', prompt: 'Make a folder.', check: '', solution: ['mkdir box'] })).toMatch(/needs a check script/);
    expect(withCard({ kind: 'task', prompt: 'Make a folder.', check: '[ -d box ]', setup: 3, solution: ['mkdir box'] })).toMatch(/setup must be a script/);
  });

  it('catches broken language cards', () => {
    expect(withCard({ kind: 'word', word: '«prami»', meaning: 'x1 loves x2', ask: 'word' })).toMatch(/without «»/);
    expect(withCard({ kind: 'word', word: 'prami', meaning: 'x1 loves x2', ask: 'both' })).toMatch(/ask must be/);
    expect(withCard({ kind: 'word', word: 'prami', meaning: '', ask: 'word' })).toMatch(/needs a meaning/);
    expect(withCard({ kind: 'word', word: 'prami', meaning: 'love', ask: 'word', example: { jbo: 'mi prami do' } })).toMatch(/example needs/);
    expect(withCard({ kind: 'places', word: 'prami', places: ['lover'] })).toMatch(/two to five/);
    expect(withCard({ kind: 'places', word: 'prami', places: ['lover', 'lover'] })).toMatch(/repeat/);
    expect(withCard({ kind: 'listen', text: 'mi', hear: ['do', 'ti'] })).toMatch(/must include/);
    expect(withCard({ kind: 'listen', text: '.ui', hear: ['.ui', 'ui'] })).toMatch(/sound the same/);
    expect(withCard({ kind: 'say', text: 'mi prami do' })).toMatch(/needs its English/);
    expect(withCard({ kind: 'write', en: 'I love you.', answer: '' })).toMatch(/answer is missing/);
    expect(withCard({ kind: 'write', en: 'I love you.', answer: 'mi prami do', lang: 'loglan' })).toMatch(/lang can only be/);
    expect(withCard({ kind: 'update', solution: ['a', 'b', 'c'] })).toMatch(/needs a prompt/);
    expect(withCard({ kind: 'update', prompt: 'x', solution: ["no la'a'o ba carvi", "ja'o ci la'a'o ba carvi"] })).toMatch(/at least three sentences/);
    expect(withCard({ kind: 'update', prompt: 'x', solution: ["no la'a'o ba carvi", '.i ba carvi', "ja'o ci la'a'o ba carvi"] })).toMatch(/without «.i»/);
    expect(withCard({ kind: 'update', prompt: 'x', solution: ['ba carvi', 'ba carvi', 'ba carvi'], own: 0 })).toMatch(/own is how many clues/);
    expect(withCard({ kind: 'program', prompt: 'x', tests: [], solution: ['a.'] })).toMatch(/needs tests/);
    expect(withCard({ kind: 'program', prompt: 'x', tests: [{ ask: 'a' }], solution: ['a.'] })).toMatch(/test 1 needs ask, and gives/);
    expect(withCard({ kind: 'program', prompt: 'x', tests: [{ ask: 'a', gives: [], first: true }], solution: ['a.'] })).toMatch(/first needs/);
    expect(withCard({ kind: 'program', prompt: 'x', tests: [{ ask: 'a', gives: [] }], solution: [] })).toMatch(/needs a solution/);
    expect(withCard({ kind: 'query', prompt: 'x', program: [], answer: 'a' })).toMatch(/needs a program/);
    expect(withCard({ kind: 'query', prompt: 'x', program: ['a.'], answer: 'a', about: ['N'] })).toMatch(/about must name/);
    expect(withCard({ kind: 'predict', ask: 'a', choices: ['true', 'true'], answer: 0 })).toMatch(/choices repeat/);
    expect(withCard({ kind: 'predict', ask: 'a', choices: ['true', 'false'], answer: 2 })).toMatch(/number of a choice/);
    expect(withCard({ kind: 'code', prompt: 'x', tests: [], solution: ['x = 1'] })).toMatch(/needs tests/);
    expect(withCard({ kind: 'code', prompt: 'x', tests: [{ ask: 'x' }], solution: ['x = 1'] })).toMatch(/needs gives, prints, raises or leaves/);
    expect(withCard({ kind: 'code', prompt: 'x', tests: [{ gives: '1' }], solution: ['x = 1'] })).toMatch(/needs something to ask/);
    expect(withCard({ kind: 'code', prompt: 'x', tests: [{ prints: '1' }], solution: ['x = 1'], files: { '../a': 'x' } })).toMatch(/files must be names/);
    expect(withCard({ kind: 'output', program: ['print(1)'], answer: '1', choices: ['2', '3'] })).toMatch(/include the answer/);
    expect(withCard({ kind: 'arrange', prompt: 'x', lines: ['a = 1', 'b = 2'], tests: [{ prints: '' }] })).toMatch(/at least three lines/);
    expect(withCard({ kind: 'arrange', prompt: 'x', lines: ['a = 1', 'b = 2', 'c = 3'], extra: ['a = 1'], tests: [{ ask: 'c', gives: '3' }] })).toMatch(/extra must be/);
    expect(withCard({ kind: 'number', prompt: 'x', answer: '3 / 2' })).toMatch(/isn’t a chance/);
    expect(withCard({ kind: 'number', prompt: 'x', answer: '1 +' })).toMatch(/stops too soon/);
    expect(withCard({ kind: 'number', prompt: 'x', net: NET, answer: 'snow | wet' })).toMatch(/nothing called “snow”/);
    expect(withCard({ kind: 'chances', prompt: 'x', letters: ['A', 'B'], conditions: ['P(A) = 1/2'], solution: ['1/4', '1/4', '1/4', '1/4'] })).toMatch(/already do/);
    expect(withCard({ kind: 'chances', prompt: 'x', letters: ['A', 'B'], conditions: ['P(A) = 1'], solution: ['1/4', '1/4', '1/4', '1/4'] })).toMatch(/doesn’t work/);
    expect(withCard({ kind: 'network', prompt: '`rain` only', answer: NET })).toMatch(/doesn’t mention `sprinkler`/);
    expect(withCard({ kind: 'network', prompt: 'x', answer: { vars: [{ id: 'a', parents: ['b'], p: ['1', '0'] }, { id: 'b', parents: ['a'], p: ['1', '0'] }] } })).toMatch(/circle/);
    expect(withCard({ kind: 'independent', net: NET, about: ['rain', 'rain'] })).toMatch(/two different things/);
    expect(withCard({ kind: 'independent', net: { vars: [{ id: 'a', p: ['0.5'] }, { id: 'b', parents: ['a'], p: ['0.5', '0.5'] }] }, about: ['a', 'b'] })).toMatch(/numbers don’t move/);
    expect(withCard({ kind: 'model', lang: 'problog', prompt: 'x', tests: [{ gives: { a: '2' } }], solution: ['a.'] })).toMatch(/has chance 2/);
    const ask = { kind: 'basic', front: 'Q', back: 'A' };
    expect(withCard(ask, [{ sql: ['SELECT 1;'], out: [{ columns: ['1'], rows: [[1]] }] }, { database: 'library', show: ['book'] }])).toBe('');
    expect(withCard(ask, [{ sql: ['SELECT 1;'], out: [{ columns: ['1'], rows: [[1, 2]] }] }])).toMatch(/must be tables/);
    expect(withCard(ask, [{ sql: [] }])).toMatch(/needs SQL/);
    expect(withCard(ask, [{ js: ['const x = 1;'], asks: [{ ask: 'x', gives: '1' }] }, { page: { html: ['<p>a</p>'], css: ['p { }'] }, show: ['css'] }, { typed: ['const x: string = 1;'], error: '1: TS2322' }])).toBe('');
    expect(withCard(ask, [{ js: [] }])).toMatch(/needs a program/);
    expect(withCard(ask, [{ page: { html: ['a'] }, show: ['css'] }])).toMatch(/hasn’t got/);
    expect(withCard(ask, [{ page: {} }])).toMatch(/needs lines of html/);
    expect(withCard(ask, [{ typed: ['a'], error: 'wrong' }])).toMatch(/is written like/);
    expect(withCard(ask, [{ net: NET, asks: ['rain | wet'] }, { grid: [['a'], ['1']] }, { sum: '1/2 + 1/4' }, { problog: ['0.5::a.'], gives: { a: '1/2' } }])).toBe('');
    expect(withCard(ask, [{ net: NET, asks: ['rain | snow'] }])).toMatch(/nothing called/);
    expect(withCard(ask, [{ sum: '1/0' }])).toMatch(/divides by zero/);
    expect(withCard(ask, [{ grid: [['a', 'b'], ['1']] }])).toMatch(/rows as long/);
    expect(withCard(ask, [{ python: ['x = 1'], asks: [{ ask: 'x', gives: '1' }] }])).toBe('');
    expect(withCard(ask, [{ python: [] }])).toMatch(/needs a program/);
    expect(withCard(ask, [{ python: ['x = 1'], asks: [{ ask: 'x' }] }])).toMatch(/what it gives/);
    expect(withCard({ kind: 'write', en: 'I love you.', answer: 'mi prami do', also: 'x' })).toMatch(/also must be a list/);
    expect(withCard({ kind: 'think', en: 'The cat is asleep.', answer: 'lo mlatu cu sipna' })).toMatch(/needs a picture or a question/);
    expect(withCard({ kind: 'think', show: 'cat 🐈', en: 'The cat is asleep.', answer: 'lo mlatu cu sipna' })).toMatch(/without words/);
    expect(withCard({ kind: 'basic', front: 'Q', back: 'A' }, [{ jbo: 'mi prami do', en: 'I love you.' }])).toBe('');
    expect(withCard({ kind: 'basic', front: 'Q', back: 'A' }, [{ jbo: '«mi prami do»', en: 'I love you.' }])).toMatch(/plain jbo/);
  });

  it('checks drawings, and measured growth', () => {
    expect(withCard({ ...ROW, answers: [['1', '5']] })).toMatch(/answer 5 isn’t in the drawing/);
    expect(withCard({ ...ROW, answers: [['1'], ['1', '2']] })).toMatch(/same length/);
    expect(withCard({ ...ROW, state: { hot: ['7'] } })).toMatch(/no 7 in the drawing/);
    expect(withCard({ ...ROW, state: { marks: { high: '4' } } })).toMatch(/no 4 in the drawing/);
    expect(withCard({ ...ROW, by: undefined })).toMatch(/works its answers out/);
    expect(withCard({ ...ROW, board: { graph: { at: { A: [0, 0] }, links: [['A', 'B']] } } })).toMatch(/dot that isn’t there/);
    expect(withCard({ ...ROW, board: { graph: { at: { A: [0, 0], B: [0, 0] }, links: [] } } })).toMatch(/same place/);
    expect(withCard({ ...ROW, board: { tree: { id: 'a', kids: [{ id: 'a' }] } } })).toMatch(/share an id/);
    expect(withCard({ ...ROW, board: { cells: [['1', '2'], ['3']] } })).toMatch(/same length/);
    expect(withCard({ ...GROWTH, call: 'f([1, 2])' })).toMatch(/must use n/);
    expect(withCard({ ...GROWTH, choices: ['log n', 'n²', '1'] })).toMatch(/answer among them/);
    expect(withCard({ ...GROWTH, answer: 'n²' })).toMatch(/fit n better than n²/);
    const watching = (watch: unknown, states: unknown[]) => withCard({ kind: 'basic', front: 'Q', back: 'A' }, [{ watch, states, by: ['show("x")'] }]);
    expect(watching(GRAPH, [{ say: 'Start.', hot: ['A'] }, { say: 'Go to B.', lines: ['A-B'], notes: { B: '7' } }])).toBe('');
    expect(watching(TREE, [{ say: 'Start.' }, { say: 'Down.', lines: ['+-3'] }])).toBe('');
    expect(watching(GRAPH, [{ say: 'Start.' }, { say: 'Go.', lines: ['A-C'] }])).toMatch(/step 2: there’s no line A-C/);
    expect(watching(GRAPH, [{ say: 'Start.' }, { hot: ['B'] }])).toMatch(/step 2 doesn’t say/);
  });

  it('checks lesson formulas and worked proofs', () => {
    const card = { kind: 'basic', front: 'Q', back: 'A' };
    expect(withCard(card, ['Text with `P → Q`.', { formula: 'P → Q' }, { proof: ['| P : PR', '| P ∨ Q : ∨I 1'] }, { table: 'P ∨ ¬P' }])).toBe('');
    expect(withCard(card, [{ formula: 'P →' }])).toMatch(/doesn't parse/);
    expect(withCard(card, [{ proof: ['| P : PR', '| Q : R 1'] }])).toMatch(/worked proof doesn't check/);
    expect(withCard(card, [{ nonsense: 1 }])).toMatch(/unknown block/);
    expect(withCard(card, [{ code: ['$ ls', 'notes'] }])).toBe('');
    expect(withCard(card, [{ code: [] }])).toMatch(/code block needs lines/);
  });

  it('rejects two courses with the same id or order', () => {
    expect(validateCourses([good, good]).join('\n')).toMatch(/duplicate course id/);
  });
});
