import { useMemo } from 'react';
import type { CourseDef, ReviewRecord } from '../../engine/types';
import { reviewsAsSql } from '../../sql/reviews';
import type { Db } from '../../sql/databases';
import { SqlPlayground } from './SqlPlayground';

const CHOICES = [
  ['library', 'The library', 'SELECT title, year\nFROM book\nWHERE year < 1900\nORDER BY year;'],
  ['dictionary', 'The Lojban dictionary', "SELECT word, gloss\nFROM word\nWHERE gloss LIKE '%water%';"],
  ['reviews', 'Your own reviews', 'SELECT course, count(*) AS reviews, round(avg(rating), 2) AS average\nFROM review JOIN card ON card.id = review.card\nGROUP BY course;'],
  ['empty', 'An empty one', 'CREATE TABLE plant (name TEXT, height INTEGER);\nINSERT INTO plant VALUES (\'fern\', 40), (\'cactus\', 12);\nSELECT * FROM plant;'],
] as const;
type Which = (typeof CHOICES)[number][0];

export interface SqlDraft { which: Which; sql: Partial<Record<Which, string>> }
const NO_DRAFT: SqlDraft = { which: 'library', sql: {} };

/** Free SQL, on the course's databases or on a copy of your own reviews. */
export function SqlLab({ value: draft, onChange, records, courses }: { value: SqlDraft | null; onChange: (v: SqlDraft) => void; records: readonly ReviewRecord[]; courses: readonly CourseDef[] }) {
  const value = draft ?? NO_DRAFT;
  const { which } = value;
  const db: Db = useMemo(() => (which === 'empty' ? [] : which === 'reviews' ? [reviewsAsSql(records, courses)] : which), [which, records, courses]);
  return (
    <section className="panel" aria-label="SQL">
      <p className="muted small">SQLite, running inside the app. Every run starts from a fresh copy of the database, so nothing you do here can harm anything, your reviews included.</p>
      <label className="logic-input">
        <span>Database</span>
        <select data-testid="database-pick" value={which} onChange={(e) => onChange({ ...value, which: e.target.value as Which })}>
          {CHOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <SqlPlayground key={which} browse db={db} sql={value.sql[which] ?? CHOICES.find((c) => c[0] === which)![2]} onSql={(s) => onChange({ ...value, sql: { ...value.sql, [which]: s } })} />
    </section>
  );
}
