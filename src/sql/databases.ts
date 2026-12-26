import type { SqlEngine } from './engine';

// The course's databases, as the SQL that builds them. A card or lesson names one ("library") or
// brings its own lines.

const files = import.meta.glob<string>('../../content/sql/files/*.sql', { query: '?raw', import: 'default' });

export type Db = string | string[] | undefined;

export const databaseNames = Object.keys(files).map((f) => f.replace(/^.*\/|\.sql$/g, ''));

/** The SQL that builds a database. */
export async function setupOf(db: Db, more: readonly string[] = []): Promise<string> {
  const name = typeof db === 'string' ? db : null;
  const base = name === null ? ((db as string[] | undefined) ?? []).join('\n') : await files[`../../content/sql/files/${name}.sql`]?.();
  if (base === undefined) throw new Error(`There’s no database called ${name}.`);
  return more.length ? `${base}\n${more.join('\n')}` : base;
}

export type { SqlEngine };
