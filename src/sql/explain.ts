import type { ResultCard, RowsCard, SqlCard } from '../engine/types';
import type { Cell, SqlError, SqlJob, SqlResult, SqlRun, SqlTable, TableInfo } from './engine';

// SQLite's complaints in plain English, and the grading of the SQL cards. A query is graded by the
// table it gives: the learner's and the card's own are run on the same data, and on other data too.

// ---------- showing ----------

/** A value as SQLite shows it; NULL is written out. */
export const show = (c: Cell, real = false): string => (c === null ? 'NULL' : typeof c === 'number' && real && Number.isInteger(c) ? `${c}.0` : String(c));

/** A result in one line, for cards that ask what a query gives. */
export function resultOf(r: SqlResult): string {
  if (r.error) return 'an error';
  if (r.stopped) return 'it never ends';
  const t = r.tables[r.tables.length - 1];
  if (!t) return 'no table';
  if (!t.rows.length) return 'no rows';
  return t.rows.map((row) => row.map((c, i) => show(c, t.real?.includes(i))).join(' | ')).join(t.columns.length > 1 ? '; ' : ', ');
}

const loose = (s: string) => s.trim().replace(/^(['"`])(.*)\1$/, '$2').replace(/\s*([|,;])\s*/g, '$1').replace(/\s+/g, ' ').replace(/^(-?\d+)\.0+$/, '$1').toLowerCase();
/** Whether a typed answer is the card's: spaces, capitals, quotes around it and a final .0 don't matter. */
export const sameResult = (typed: string, answer: string): boolean => loose(typed) === loose(answer);

// ---------- the words of a query ----------

/** SQL without its comments and quoted text, in capitals. */
const bare = (sql: string) => sql.replace(/--.*$|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/gm, ' ').toUpperCase();
const has = (sql: string, words: string) => new RegExp(`(?<![A-Z0-9_])${words.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![A-Z0-9_])`).test(bare(sql));

function distance(a: string, b: string): number {
  let above = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row.push(Math.min(above[j]! + 1, row[j - 1]! + 1, above[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    above = row;
  }
  return above[b.length]!;
}
function near(word: string, among: readonly string[]): string | null {
  const w = word.toLowerCase();
  const best = [...new Set(among)].map((x) => [distance(w, x.toLowerCase()), x] as const).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] > 0 && best[0] <= Math.max(1, Math.floor(w.length / 3)) && best[0] < w.length ? best[1] : null;
}

// ---------- errors ----------

const ORDER = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'];
const STARTS = ['SELECT', 'WITH', 'CREATE', 'INSERT', 'UPDATE', 'DELETE', 'DROP', 'ALTER', 'BEGIN', 'COMMIT', 'ROLLBACK', 'EXPLAIN', 'VALUES'];

function syntax(word: string, sql: string): string {
  const up = word.toUpperCase();
  const text = bare(sql).trim();
  const first = /^\w+/.exec(text)?.[0] ?? '';
  if (first === up && !STARTS.includes(up)) {
    const mean = near(up, STARTS);
    return `Nothing in SQL starts with \`${word}\`.${mean ? ` Do you mean \`${mean}\`?` : ' A question starts with `SELECT`.'}`;
  }
  if (new RegExp(`,\\s*${up.replace(/[^\w]/g, '\\$&')}(?!\\w)`).test(text) && [...ORDER, 'GROUP', 'ORDER', ')'].includes(up)) return `There’s a comma too many just before \`${word}\`.`;
  // Clauses out of order, or twice.
  const at = ORDER.map((c) => text.search(new RegExp(`\\b${c.replace(' ', '\\s+')}\\b`)));
  const clause = ORDER.findIndex((c) => c.split(' ')[0] === up);
  if (clause > 0 && !/\bSELECT\b[\s\S]*\bSELECT\b/.test(text)) {
    const late = ORDER.find((_, i) => i > clause && at[i]! >= 0 && at[i]! < at[clause]!);
    if (late) return `\`${ORDER[clause]}\` has to come before \`${late}\`. The order is always \`SELECT\`, \`FROM\`, \`WHERE\`, \`GROUP BY\`, \`HAVING\`, \`ORDER BY\`, \`LIMIT\`.`;
  }
  if (up === '=' && /=\s*=\s*=|[<>]\s+=/.test(text)) return 'Write `<=` and `>=` without a space inside.';
  if (up === ')') return 'Something is missing before this closing bracket, or there’s one bracket too many.';
  if (up === ',') return 'Something is missing before this comma.';
  if (/^\d/.test(word)) return `SQLite didn’t expect the number \`${word}\` here. Look just before it: perhaps a sign or a comma is missing.`;
  if (/^['"]/.test(word)) return `SQLite didn’t expect the text \`${word}\` here. Look just before it: perhaps a \`=\`, \`LIKE\` or comma is missing.`;
  return `SQLite got stuck at \`${word}\`. The mistake is there or just before it: a missing comma, a misspelt word, or a part in the wrong place.`;
}

/** What went wrong, in a sentence or two of lesson markup. */
export function explain(e: SqlError, sql = '', tables: readonly Pick<TableInfo, 'name' | 'columns'>[] = []): string {
  const t = e.text;
  const columns = tables.flatMap((x) => x.columns.map((c) => c.name));
  let m: RegExpExecArray | null;
  if ((m = /^near "([\s\S]*)": syntax error/.exec(t))) return syntax(m[1]!, sql);
  if ((m = /^no such column: "(.*)" - should this/.exec(t))) return `Double quotes are for names of columns and tables. Text goes in single quotes: \`'${m[1]}'\`.`;
  if ((m = /^no such column: (?:(\w+)\.)?(.*)$/.exec(t))) {
    const [, table, name] = m;
    const there = table && tables.find((x) => x.name.toLowerCase() === table.toLowerCase());
    const mean = near(name!, there ? there.columns.map((c) => c.name) : columns);
    const where = tables.filter((x) => x.columns.some((c) => c.name.toLowerCase() === name!.toLowerCase())).map((x) => `\`${x.name}\``);
    if (mean) return `There’s no column \`${name}\`${there ? ` in \`${table}\`` : ''}. Do you mean \`${mean}\`?`;
    if (table && !there) return `Nothing here is called \`${table}\`. If you gave a table a short name, use that name everywhere.`;
    if (where.length) return `The column \`${name}\` is in ${where.join(' and ')}, which this query doesn’t reach at that point. Is the table in \`FROM\` or \`JOIN\`?`;
    return `There’s no column \`${name}\`. If it’s meant as text, put it in single quotes: \`'${name}'\`.`;
  }
  if ((m = /^no such table: (.*)$/.exec(t))) {
    const mean = near(m[1]!, tables.map((x) => x.name));
    return `There’s no table \`${m[1]}\`.${mean ? ` Do you mean \`${mean}\`?` : tables.length ? ` The tables are ${tables.map((x) => `\`${x.name}\``).join(', ')}.` : ''}`;
  }
  if ((m = /^ambiguous column name: (.*)$/.exec(t))) return `More than one table here has a column \`${m[1]}\`. Say which one, with the table’s name in front: \`${tables.find((x) => x.columns.some((c) => c.name === m![1]))?.name ?? 'table'}.${m[1]}\`.`;
  if (/^misuse of aggregate/.test(t)) return '`count`, `sum` and the like work on a whole group of rows, so they can’t stand in `WHERE`, which looks at one row at a time. Use `HAVING`, after `GROUP BY`.';
  if (/^a GROUP BY clause is required before HAVING|HAVING clause on a non-aggregate/.test(t)) return '`HAVING` picks groups, so it needs a `GROUP BY` before it. To pick rows, use `WHERE`.';
  if (/^misuse of window function/.test(t)) return 'A window function (one with `OVER`) can only stand in `SELECT` or `ORDER BY`. To pick rows by what it gives, put the query in a `WITH` and pick from that.';
  if ((m = /^no such function: (.*)$/.exec(t))) return `SQLite has no function called \`${m[1]}\`.${near(m[1]!, FUNCTIONS) ? ` Do you mean \`${near(m[1]!, FUNCTIONS)}\`?` : ''}`;
  if ((m = /^wrong number of arguments to function (.*?)\(\)/.exec(t))) return `\`${m[1]}\` got the wrong number of values in its brackets.`;
  if (/do not have the same number of result columns/.test(t)) return 'The two queries give tables of different widths, so they can’t be put together. Both need the same number of columns.';
  if ((m = /^sub-select returns (\d+) columns - expected (\d+)/.exec(t))) return `The query in brackets gives ${m[1]} columns, and here it has to give ${m[2]}.`;
  if ((m = /^UNIQUE constraint failed: (.*)$/.exec(t))) return `Refused: that would put the same value twice in ${m[1]!.split(', ').map((c) => `\`${c}\``).join(' and ')}, which has to be different in every row.`;
  if ((m = /^NOT NULL constraint failed: (.*)$/.exec(t))) return `Refused: \`${m[1]}\` can’t be left empty.`;
  if ((m = /^CHECK constraint failed: (.*)$/.exec(t))) return `Refused: the table has a rule this row breaks, \`${m[1]}\`.`;
  if (/^FOREIGN KEY constraint failed/.test(t)) return 'Refused: a row would point at something that isn’t there. Either the row it points at doesn’t exist, or you’re removing one that others still point at.';
  if (/^foreign key mismatch/.test(t)) return 'A `REFERENCES` has to point at a column that is a `PRIMARY KEY` or `UNIQUE` in its table.';
  if (/^datatype mismatch/.test(t)) return 'Refused: an `INTEGER PRIMARY KEY` only takes whole numbers.';
  if ((m = /^cannot store (\w+) value in (\w+) column (.*)$/.exec(t))) return `Refused: \`${m[3]}\` takes ${m[2] === 'INTEGER' || m[2] === 'INT' ? 'whole numbers' : m[2] === 'REAL' ? 'numbers' : 'text'}, not ${m[1] === 'TEXT' ? 'text' : m[1] === 'REAL' ? 'numbers with a decimal part' : m[1]!.toLowerCase()}.`;
  if ((m = /^table (.*?) already exists/.exec(t))) return `There’s already a table \`${m[1]}\`.`;
  if ((m = /^table (.*?) has (\d+) columns? but (\d+) values? were supplied/.exec(t))) return `\`${m[1]}\` has ${m[2]} columns, but you gave ${m[3]} values. Name the columns you’re filling: \`INSERT INTO ${m[1]} (…) VALUES (…)\`.`;
  if ((m = /^table (.*?) has no column named (.*)$/.exec(t))) { const mean = near(m[2]!, columns); return `\`${m[1]}\` has no column \`${m[2]}\`.${mean ? ` Do you mean \`${mean}\`?` : ''}`; }
  if ((m = /^(\d+) values for (\d+) columns/.exec(t))) return `You named ${m[2]} columns, but gave ${m[1]} values.`;
  if (/^incomplete input/.test(t)) return 'It stops too soon. Something is still missing at the end, often a closing bracket.';
  if ((m = /^unrecognized token: "([\s\S]*)"/.exec(t))) return /^'/.test(m[1]!) ? 'A piece of text starts here and never ends. Close it with a single quote.' : /^\d/.test(m[1]!) ? `\`${m[1]}\` starts like a number but isn’t one. A name can’t begin with a digit.` : `SQL doesn’t use \`${m[1]}\`.`;
  if (/^circular reference/.test(t)) return 'This `WITH` uses itself, but not in the form SQL allows: first a query without itself, then `UNION`, then one with itself.';
  if (/^recursive reference in a subquery|^multiple references to recursive table/.test(t)) return 'In a recursive `WITH`, the name itself may stand only once, in the `FROM` of the part after `UNION`.';
  if (/^cannot start a transaction within a transaction/.test(t)) return 'A transaction is already open. End it with `COMMIT` or `ROLLBACK` first.';
  if (/^cannot (commit|rollback) - no transaction is active/.test(t)) return 'There’s no transaction open. It starts with `BEGIN`.';
  if ((m = /^cannot modify (.*?) because it is a view/.exec(t))) return `\`${m[1]}\` is a view, a saved question, so you can’t put rows into it. Change the tables it’s made from.`;
  return `SQLite says: ${t}.`;
}
const FUNCTIONS = ['count', 'sum', 'avg', 'min', 'max', 'total', 'upper', 'lower', 'length', 'substr', 'replace', 'round', 'abs', 'coalesce', 'ifnull', 'nullif', 'instr', 'trim', 'group_concat', 'string_agg', 'row_number', 'rank', 'dense_rank', 'lag', 'lead', 'typeof', 'iif', 'date', 'strftime'];

// ---------- comparing tables ----------

/** A row as text to compare by: numbers that differ only by rounding are the same. */
const keyOf = (row: readonly Cell[]) => JSON.stringify(row.map((c) => (typeof c === 'number' ? Number(c.toPrecision(12)) : c)));
const count = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
/** The rows of `a` that aren't in `b`, each as often as it's too many. */
function beyond(a: SqlTable, b: SqlTable): Cell[][] {
  const left = count(b.rows.map(keyOf));
  return a.rows.filter((r) => {
    const n = left.get(keyOf(r)) ?? 0;
    left.set(keyOf(r), n - 1);
    return n <= 0;
  });
}
const rowsOf = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`;

/** What's wrong with a table, in lesson markup, or null when it's what was wanted. */
export function compare(got: SqlTable | undefined, want: SqlTable, how: { ordered?: boolean; headings?: boolean } = {}): string | null {
  if (!got) return 'That doesn’t give a table. A question starts with `SELECT`.';
  if (got.columns.length !== want.columns.length) return `Your table has ${got.columns.length} ${got.columns.length === 1 ? 'column' : 'columns'}, and ${want.columns.length} ${want.columns.length === 1 ? 'is' : 'are'} asked for.`;
  const [extra, missing] = [beyond(got, want), beyond(want, got)];
  if (extra.length || missing.length) {
    const sorted = (t: SqlTable) => count(t.rows.map((r) => keyOf([...r].sort((a, b) => String(a).localeCompare(String(b))))));
    const [a, b] = [sorted(got), sorted(want)];
    if (got.columns.length > 1 && a.size === b.size && [...a].every(([k, n]) => b.get(k) === n)) return 'The right values, but the columns are in another order than asked.';
    const [g, w] = [new Set(got.rows.map(keyOf)), new Set(want.rows.map(keyOf))];
    if (g.size === w.size && [...g].every((k) => w.has(k))) return extra.length ? 'The right rows, but some come more than once.' : 'The right rows, but some should come more than once.';
    if (!extra.length) return `${rowsOf(missing.length)} missing.`;
    if (!missing.length) return `${rowsOf(extra.length)} too many.`;
    return `${rowsOf(missing.length)} missing, and ${rowsOf(extra.length)} that ${extra.length === 1 ? 'doesn’t' : 'don’t'} belong.`;
  }
  if (how.ordered && got.rows.some((r, i) => keyOf(r) !== keyOf(want.rows[i]!))) return 'The right rows, but in another order than asked.';
  if (how.headings) for (const [i, c] of want.columns.entries()) if (got.columns[i]!.toLowerCase() !== c.toLowerCase()) return `The column \`${got.columns[i]}\` should be called \`${c}\`.`;
  return null;
}

// ---------- cards ----------

/** Said of a query that was cut off: which of the two it is can't be known. */
export const STOPPED = 'It was stopped after 30 million steps. Either it never ends, or it reads a large table again for every row. Is there a way that reads it once?';

export interface Judged {
  /** What's wrong, in lesson markup. */
  problem: string;
  error?: SqlError;
  /** The tables there were when an error came, for a better explanation of it. */
  tables?: TableInfo[];
  got?: SqlTable;
  want?: SqlTable;
  /** The lines that changed the data, when it only goes wrong on other data. */
  data?: string[];
  /** The statement it goes wrong at, when the card tries some on the learner's tables. */
  tried?: string;
}

/** The runs a card's answer is tried in: on the data it shows, then on other data. */
export const versions = (card: Pick<SqlCard, 'others'>): (string[] | undefined)[] => [undefined, ...(card.others ?? [])];

export const jobFor = (card: Pick<SqlCard, 'after' | 'checks'>, setup: string, sql: string): SqlJob => ({ setup, sql, then: [...(card.after ? [card.after] : []), ...(card.checks ?? []).map((c) => c.do)] });

/** Something about the wording that the card doesn't allow, or null. */
export function wording(card: Pick<SqlCard, 'without' | 'uses'>, sql: string): string | null {
  if (!bare(sql).trim()) return 'There’s nothing to run yet.';
  for (const w of card.without ?? []) if (has(sql, w)) return `Do it without \`${w}\`.`;
  for (const w of card.uses ?? []) if (!has(sql, w)) return `Do it with \`${w}\`.`;
  return null;
}

/** What's wrong with the learner's run beside the card's own, or null. */
export function judge(card: SqlCard, got: SqlRun, want: SqlRun, data?: string[]): Judged | null {
  if (got.error) return { problem: 'error', error: got.error, data };
  if (got.stopped) return { problem: STOPPED, data };
  const how = { ordered: card.ordered, headings: card.headings };
  if (!card.after && !card.checks) {
    const [g, w] = [got.tables[got.tables.length - 1], want.tables[want.tables.length - 1]!];
    const problem = compare(g, w, how);
    return problem ? { problem, got: g, want: w, data } : null;
  }
  if (card.after) {
    const [g, w] = [got.then[0]!, want.then[0]!];
    if (g.error) return { problem: 'error', error: g.error, tried: card.after, data };
    const problem = compare(g.tables[0], w.tables[0]!, how);
    if (problem) return { problem: `Afterwards the table isn’t right. ${problem}`, got: g.tables[0], want: w.tables[0], tried: card.after, data };
  }
  for (const [i, c] of (card.checks ?? []).entries()) {
    const at = i + (card.after ? 1 : 0);
    const [g, w] = [got.then[at]!, want.then[at]!];
    const why = c.why ? ` ${c.why}` : '';
    if (c.refused) {
      if (!g.error) return { problem: `This went in, and it should be refused.${why}`, tried: c.do, data };
      if (!/constraint failed|cannot store|datatype mismatch/.test(g.error.text)) return { problem: 'error', error: g.error, tried: c.do, data };
      continue;
    }
    if (g.error) return { problem: /constraint failed/.test(g.error.text) ? `This was refused, and it should go in.${why}` : 'error', error: g.error, tried: c.do, data };
    if (g.stopped) return { problem: STOPPED, tried: c.do, data };
    if (w.tables[0]) {
      const problem = compare(g.tables[0], w.tables[0], {});
      if (problem) return { problem: `${problem}${why}`, got: g.tables[0], want: w.tables[0], tried: c.do, data };
    }
    if (c.most !== undefined && g.steps > c.most) return { problem: `Right, but it still takes ${g.steps.toLocaleString('en')} steps. It can be done in under ${c.most.toLocaleString('en')}.${why}`, tried: c.do, data };
  }
  return null;
}

/** Which rows of `from` the query keeps, told by their first column. */
export function keptRows(from: SqlTable, result: SqlTable): number[] {
  const kept = new Set(result.rows.map((r) => keyOf([r[0]!])));
  return from.rows.flatMap((r, i) => (kept.has(keyOf([r[0]!])) ? [i] : []));
}

export type AnySqlCard = SqlCard | RowsCard | ResultCard;
