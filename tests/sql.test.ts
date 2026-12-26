import { describe, expect, it } from 'vitest';
import type { CourseDef, ReviewRecord, SqlCard } from '../src/engine/types';
import { compare, explain, judge, jobFor, resultOf, sameResult, wording } from '../src/sql/explain';
import { reviewsAsSql } from '../src/sql/reviews';
import { factsOf, rowsOf, sameRows, tablesIn, variablesOf } from '../src/sql/twin';
import { problem, setup, sqlCourse } from './sqlCourse';
import { sqlite } from './sqlite';

const T = 'CREATE TABLE a (id INTEGER PRIMARY KEY, name TEXT);\nCREATE TABLE b (a INTEGER REFERENCES a, n INTEGER);\nINSERT INTO a VALUES (1, \'x\'), (2, \'y\');\nINSERT INTO b VALUES (1, 5), (1, 6);';
const run = async (sql: string, s = T) => (await sqlite()).run({ setup: s, sql });

describe('the SQL engine', () => {
  it('gives a table for every question, and starts afresh each time', async () => {
    const r = await run('DELETE FROM b; SELECT count(*) FROM b; SELECT name FROM a ORDER BY id');
    expect(r.tables.map((t) => t.rows)).toEqual([[[0]], [['x'], ['y']]]);
    expect(resultOf(await run('SELECT count(*) FROM b'))).toBe('2');
  });
  it('tells a whole decimal from a whole number', async () => expect(resultOf(await run('SELECT 4 / 2.0, 4 / 2'))).toBe('2.0 | 2'));
  it('stops a question without end, and one with too many rows', async () => {
    expect((await run('WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT max(x) FROM n')).stopped).toBe(true);
    const many = await run('WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 50000) SELECT x FROM n');
    expect(many.tables[0]!.rows.length).toBe(20_000);
    expect(many.tables[0]!.more).toBe(true);
  });
  it('keeps the arrows between tables', async () => {
    expect((await run('INSERT INTO b VALUES (9, 1)')).error?.text).toMatch(/FOREIGN KEY/);
    expect((await run('DELETE FROM a WHERE id = 1')).error?.text).toMatch(/FOREIGN KEY/);
  });
  it('says what a database holds', async () => {
    const [a, b] = (await sqlite()).describe(T, 5);
    expect(a).toMatchObject({ name: 'a', count: 2, columns: [{ name: 'id', key: true }, { name: 'name', key: false }] });
    expect(b!.columns[0]).toMatchObject({ name: 'a', refs: 'a' });
  });
});

describe('errors in plain English', () => {
  const said = async (sql: string) => { const e = await sqlite(); return explain(e.run({ setup: T, sql }).error!, sql, e.describe(T, 0)); };
  it.each([
    ['SELECT nam FROM a', /no column `nam`.*Do you mean `name`/],
    ['SELECT * FROM aa', /no table `aa`/],
    ['SELECT name FROM a WHERE name = "x"', /Text goes in single quotes/],
    ['SELECT name FROM a WHERE name = x', /single quotes: `'x'`/],
    ['SELECT id FROM a JOIN (SELECT 1 AS id)', /More than one table here has a column `id`/],
    ['SELECT name FROM a WHERE count(*) > 1', /Use `HAVING`/],
    ['SELECT name FROM a WHERE (id = 1', /closing bracket|stops too soon/],
    ["INSERT INTO a VALUES (1, 'z')", /same value twice/],
    ['INSERT INTO b VALUES (9, 9)', /point at something that isn’t there/],
    ["SELECT name FROM a WHERE name = 'x", /never ends/],
  ])('%s', async (sql, says) => expect(await said(sql)).toMatch(says));
  it('counts lines from the learner’s own first line', async () => expect((await run('SELECT 1;\n\nSELECT nope FROM a')).error?.line).toBe(3));
});

describe('grading', () => {
  const t = (...rows: (number | string | null)[][]) => ({ columns: rows[0]!.map((_, i) => `c${i}`), rows });
  it('goes by the rows, not their order, unless the order is asked for', () => {
    expect(compare(t([1], [2]), t([2], [1]))).toBeNull();
    expect(compare(t([1], [2]), t([2], [1]), { ordered: true })).toMatch(/another order/);
  });
  it('says what’s wrong with a table', () => {
    expect(compare(t([1], [1]), t([1]))).toMatch(/more than once/);
    expect(compare(t([1, 'a']), t(['a', 1]))).toMatch(/columns are in another order/);
    expect(compare(t([1]), t([1], [2]))).toMatch(/1 row missing/);
    expect(compare(t([1], [3]), t([1]))).toMatch(/1 row too many/);
    expect(compare(t([null]), t([0]))).not.toBeNull();
    expect(compare(undefined, t([1]))).toMatch(/SELECT/);
  });
  const card = (c: Partial<SqlCard>): SqlCard => ({ id: 'x', kind: 'sql', prompt: 'x', db: T.split('\n'), solution: ['SELECT name FROM a'], ...c });
  it('tries an answer on other data too', async () => {
    const e = await sqlite();
    expect(problem(e, card({}), "VALUES ('x'), ('y')")).toBeNull();
    expect(problem(e, card({ others: [["INSERT INTO a VALUES (3, 'z');"]] }), "VALUES ('x'), ('y')")).toMatch(/1 row missing/);
  });
  it('tries facts on tables: the good ones go in, the bad ones don’t', async () => {
    const e = await sqlite();
    const c = card({ solution: ['CREATE TABLE p (n INTEGER CHECK (n > 0))'], checks: [{ do: 'INSERT INTO p (n) VALUES (1)' }, { do: 'INSERT INTO p (n) VALUES (0)', refused: true, why: 'Zero.' }] });
    expect(problem(e, c, c.solution[0]!)).toBeNull();
    expect(problem(e, c, 'CREATE TABLE p (n INTEGER)')).toMatch(/should be refused. Zero/);
    expect(problem(e, c, 'CREATE TABLE p (n INTEGER CHECK (n > 1))')).toMatch(/refused, and it should go in/);
    // A mistake in the table isn't the same as a rule that refuses.
    expect(problem(e, c, 'CREATE TABLE q (n INTEGER)')).toMatch(/error/);
  });
  it('can limit the steps', async () => {
    const e = await sqlite();
    const c = card({ db: 'dictionary', solution: ['CREATE INDEX i ON rafsi (word)'], checks: [{ do: "SELECT rafsi FROM rafsi WHERE word = 'djacu'", most: 100 }] });
    const got = e.run(jobFor(c, setup('dictionary'), 'SELECT 1'));
    expect(judge(c, got, e.run(jobFor(c, setup('dictionary'), c.solution[0]!)))?.problem).toMatch(/still takes .* steps/);
  });
  it('looks for words only outside text and remarks', () => {
    expect(wording({ without: ['JOIN'] }, "SELECT 'join' -- join")).toBeNull();
    expect(wording({ without: ['JOIN'] }, 'select * from a join b')).toMatch(/without/);
    expect(wording({ uses: ['EXISTS'] }, 'SELECT 1')).toMatch(/Do it with/);
  });
  it('takes a typed result however it’s spaced', () => {
    expect(sameResult(' 5|null ', '5 | NULL')).toBe(true);
    expect(sameResult('5', '5.0')).toBe(true);
    expect(sameResult('4', '4.5')).toBe(false);
  });
});

describe('the same question for Prolog', () => {
  it('writes rows as facts and reads the answers back', () => {
    expect(factsOf([{ name: 'word', rows: [["ja'o", 1, null], ['Ann', 2, 'x']] }])).toBe("word('ja\\'o', 1, null).\nword('Ann', 2, x).");
    expect(tablesIn({ ask: 'part(X, _, y)' }, ['part', 'word'])).toEqual(['part']);
    expect(variablesOf({ ask: "p(X, 'Not This', Y), q(X)" })).toEqual(['X', 'Y']);
    expect(rowsOf(["X = a, Y = 'b, c'", 'X = 2, Y = d'], ['Y', 'X'])).toEqual([['b, c', 'a'], ['d', '2']]);
    expect(sameRows({ columns: ['x'], rows: [['a'], ['b']] }, [['b'], ['a'], ['a']])).toBe(true);
    expect(sameRows({ columns: ['x'], rows: [['a'], ['b']] }, [['b']])).toBe(false);
  });
});

describe('your own reviews as tables', () => {
  const course = { id: 'c', title: "O'Neil's", order: 1, units: [], decks: [{ id: 'd', title: 'One', cards: [{ id: 'c/d/1', kind: 'basic', front: '', back: '' }] }] } as unknown as CourseDef;
  const review = (id: string, cardId: string): ReviewRecord => ({ id, cardId, rating: 3, reviewedAt: new Date(2026, 4, 1, 9, 5).getTime(), durationMs: 4600, deviceId: 'x', scheduler: 'fsrs-7' }) as ReviewRecord;
  it('makes a row for every review, on the learner’s own clock, without skipped units', async () => {
    const r = await run('SELECT course, lesson, at, rating, seconds FROM review LEFT JOIN card ON card.id = review.card', reviewsAsSql([review('1', 'c/d/1'), review('2', 'gone/x/1'), review('3', 'c/unit-1')], [course]));
    expect(r.tables[0]!.rows).toEqual([["O'Neil's", 'One', '2026-05-01 09:05', 3, 5], [null, null, '2026-05-01 09:05', 3, 5]]);
  });
  it('works before there’s any review', async () => expect(resultOf(await run('SELECT count(*) FROM review', reviewsAsSql([], [course])))).toBe('0'));
});

describe('numbers the lessons quote', () => {
  const said = (id: string) => JSON.stringify(sqlCourse.decks.find((d) => d.id === id)!.lesson);
  it('counts of the dictionary', async () => {
    const e = await sqlite();
    const count = (sql: string) => e.run({ setup: setup('dictionary'), sql }).tables[0]!.rows[0]![0];
    expect(count('SELECT count(*) FROM word')).toBe(8814);
    expect(said('searching')).toContain('8,814');
    expect(count("SELECT count(*) FROM word WHERE type = 'lujvo'")).toBe(7395);
    expect(said('dictionary')).toContain('7,395');
    expect(count("SELECT count(*) FROM word WHERE type = 'gismu'")).toBe(1338);
    expect(said('indexes')).toContain('1,338');
  });
  it('steps with and without an index', async () => {
    const e = await sqlite();
    const steps = (sql: string, more: string[] = []) => e.run({ setup: setup('dictionary', more), sql }).steps;
    const water = "SELECT word FROM word WHERE gloss = 'water'";
    const none = "SELECT count(*) FROM word WHERE type = 'gismu' AND NOT EXISTS (SELECT 1 FROM rafsi WHERE rafsi.word = word.word)";
    expect(Math.round(steps(water) / 1000)).toBe(26);
    expect(steps("SELECT gloss FROM word WHERE word = 'djacu'")).toBe(11);
    expect(steps(water, ['CREATE INDEX i ON word (gloss);'])).toBe(13);
    expect(steps(none)).toBeGreaterThan(4_500_000);
    expect(Math.round(steps(none, ['CREATE INDEX i ON rafsi (word);']) / 1000)).toBe(41);
  });
});
