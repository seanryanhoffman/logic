import type { CourseDef, ReviewRecord } from '../engine/types';
import { isUnitId } from '../engine/units';

// The review log as a database to ask questions of. It's a copy: the log itself is never touched.

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;
const two = (n: number) => String(n).padStart(2, '0');
/** The learner's own clock, written so that it sorts and SQLite's date functions read it. */
const local = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

/** Rows go in a few hundred at a time, because one statement can't hold them all. */
function insert(table: string, rows: string[]): string {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += 400) out.push(`INSERT INTO ${table} VALUES\n${rows.slice(i, i + 400).join(',\n')};`);
  return out.join('\n');
}

export function reviewsAsSql(records: readonly ReviewRecord[], courses: readonly CourseDef[]): string {
  const cards = courses.flatMap((c) => c.decks.flatMap((d) => d.cards.map((k) => `(${[k.id, c.title, d.title, k.kind].map(quote).join(', ')})`)));
  const known = new Set(courses.flatMap((c) => c.decks.flatMap((d) => d.cards.map((k) => k.id))));
  const reviews = records.filter((r) => !isUnitId(r.cardId)).map((r, i) => `(${i + 1}, ${known.has(r.cardId) ? quote(r.cardId) : 'NULL'}, ${quote(local(r.reviewedAt))}, ${Number(r.rating)}, ${Math.round(r.durationMs / 1000)})`);
  return `CREATE TABLE card (id TEXT PRIMARY KEY, course TEXT, lesson TEXT, kind TEXT);
CREATE TABLE review (id INTEGER PRIMARY KEY, card TEXT REFERENCES card, at TEXT, rating INTEGER, seconds INTEGER);
${insert('card', cards)}
${insert('review', reviews)}`;
}
