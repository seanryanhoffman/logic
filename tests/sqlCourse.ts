import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { CardDef, CourseDef, DeckDef, SqlCard } from '../src/engine/types';
import type { SqlEngine, SqlRun } from '../src/sql/engine';
import { jobFor, judge, keptRows, resultOf, versions, wording } from '../src/sql/explain';
import { ANSWERS, factsOf, rowsOf, sameRows, tablesIn, variablesOf } from '../src/sql/twin';
import { cardHolds as pythonHolds, lessonHolds as pythonLessonHolds } from './pythonCourse';
import { proving } from './proved';
import { sqlite } from './sqlite';
import { freshProlog } from './swipl';

export const sqlCourse = JSON.parse(readFileSync('content/sql/course.json', 'utf8')) as CourseDef;

/** The SQL that builds a card's database, as `setupOf` in the app makes it. */
export const setup = (db: string | string[] | undefined, more: readonly string[] = []): string =>
  [db === undefined ? '' : Array.isArray(db) ? db.join('\n') : readFileSync(`content/sql/files/${db}.sql`, 'utf8'), ...more].join('\n');

const last = (r: SqlRun) => r.tables[r.tables.length - 1]!;

/** The first thing wrong with an answer, tried the way the app tries it. */
export function problem(engine: SqlEngine, card: SqlCard, sql: string): string | null {
  const w = wording(card, sql);
  if (w) return w;
  for (const d of versions(card)) {
    const s = setup(card.db, [...(card.with ?? []), ...(d ?? [])]);
    const p = judge(card, engine.run(jobFor(card, s, sql)), engine.run(jobFor(card, s, card.solution.join('\n'))), d);
    if (p) return `${p.problem} ${p.error?.text ?? ''} ${p.tried ?? ''}`;
  }
  return null;
}

async function twinHolds(engine: SqlEngine, card: SqlCard): Promise<void> {
  const twin = card.twin!;
  const s = setup(card.db, card.with);
  const names = tablesIn(twin, engine.describe(s, 0).map((t) => t.name));
  const r = engine.run({ setup: s, sql: card.solution.join('\n'), then: names.map((n) => `SELECT * FROM "${n}"`) });
  const prolog = await freshProlog();
  const loaded = prolog.load([...(twin.rules ?? []), factsOf(names.map((name, i) => ({ name, rows: r.then[i]!.tables[0]!.rows })))].join('\n'));
  expect(loaded.stopped, card.id).toBe('none');
  const a = prolog.ask(twin.ask, ANSWERS);
  expect(a.error, card.id).toBeNull();
  expect(a.stopped, card.id).toBe('none');
  expect(sameRows(last(r), rowsOf(a.answers, variablesOf(twin))), `${card.id}: Prolog gives the same rows`).toBe(true);
}

async function cardHolds(engine: SqlEngine, c: CardDef): Promise<void> {
  if (c.kind === 'sql') {
    const solution = c.solution.join('\n');
    for (const d of versions(c)) {
      const r = engine.run(jobFor(c, setup(c.db, [...(c.with ?? []), ...(d ?? [])]), solution));
      expect(r.error, `${c.id}: its solution runs`).toBeNull();
    }
    expect(problem(engine, c, solution), `${c.id}: its solution passes`).toBeNull();
    if (c.starter) expect(problem(engine, c, c.starter.join('\n')), `${c.id}: it isn't done before it's begun`).not.toBeNull();
    if (!c.after && !c.checks) {
      // The rows as they are now, written out by hand, mustn't pass: then the other data would prove nothing.
      const rows = last(engine.run({ setup: setup(c.db, c.with), sql: solution }));
      expect(rows.rows.length, `${c.id}: it gives rows`).toBeGreaterThan(0);
      for (const d of c.others ?? []) expect(last(engine.run({ setup: setup(c.db, [...(c.with ?? []), ...d]), sql: solution })).rows, `${c.id}: other data gives other rows`).not.toEqual(rows.rows);
    }
    if (c.twin) await twinHolds(engine, c);
  } else if (c.kind === 'rows') {
    const s = setup(c.db, c.with);
    const from = last(engine.run({ setup: s, sql: c.from }));
    expect(c.data, `${c.id}: the rows to tap`).toEqual(JSON.parse(JSON.stringify(from)));
    const r = engine.run({ setup: s, sql: c.sql.join('\n') });
    expect(r.error, c.id).toBeNull();
    expect(c.answer, `${c.id}: the rows it keeps`).toEqual(keptRows(from, last(r)));
  } else if (c.kind === 'result') {
    expect(c.answer, c.id).toBe(resultOf(engine.run({ setup: setup(c.db, c.with), sql: c.sql.join('\n') })));
  } else await pythonHolds(c);
}

export function lessonHolds(engine: SqlEngine, d: DeckDef): void {
  for (const b of d.lesson ?? []) {
    if (typeof b === 'string') continue;
    if ('database' in b) {
      const tables = engine.describe(setup(b.database), 5).map((t) => t.name);
      expect(tables.length, `${d.id}: the database has tables`).toBeGreaterThan(0);
      for (const n of b.show ?? []) expect(tables, d.id).toContain(n);
    } else if ('sql' in b) {
      const r = engine.run({ setup: setup(b.db, b.with), sql: b.sql.join('\n') });
      const where = `${d.id}: ${b.sql.join(' ')}`;
      expect(r.error?.text, where).toBe(b.error);
      expect(r.stopped, where).toBe(false);
      if (!b.out) { expect(r.tables, where).toEqual([]); continue; }
      const got = JSON.parse(JSON.stringify(r.tables)) as typeof r.tables;
      expect(b.out, where).toEqual(got.map((t, i) => (b.out![i]?.total ? { ...t, rows: t.rows.slice(0, b.out![i]!.rows.length), total: t.rows.length } : t)));
    }
  }
}

const prove = proving('sql', ['tests/sqlCourse.ts'], ['content/sql/files', 'content/python/files', 'public/prolog']);
/** Runs every query of one part of the course in the real SQLite. The parts run side by side. */
export function provePart(part: number, of: number): void {
  for (const [i, d] of sqlCourse.decks.entries()) {
    if (i % of !== part - 1) continue;
    prove(`${d.id}: lesson and cards`, [d.lesson, d.cards], async () => {
      const engine = await sqlite();
      lessonHolds(engine, d);
      if (d.lesson?.some((b) => typeof b !== 'string' && 'python' in b)) await pythonLessonHolds(d);
      for (const c of d.cards) await cardHolds(engine, c);
    }, 90_000);
  }
}
