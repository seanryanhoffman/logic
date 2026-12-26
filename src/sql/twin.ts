import type { SqlCard } from '../engine/types';
import type { Cell, SqlTable } from './engine';

// The same question put to Prolog, over the same facts: each table is a predicate, each row a fact.

const atom = (c: Cell): string => (c === null ? 'null' : typeof c === 'number' ? String(c) : /^[a-z][a-zA-Z0-9_]*$/.test(c) ? c : `'${c.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`);

/** Tables as Prolog facts. */
export const factsOf = (tables: { name: string; rows: Cell[][] }[]): string => tables.flatMap((t) => t.rows.map((r) => `${t.name}(${r.map(atom).join(', ')}).`)).join('\n');

/** The tables a question to Prolog looks at, out of those there are. */
export const tablesIn = (twin: NonNullable<SqlCard['twin']>, names: readonly string[]): string[] => names.filter((n) => new RegExp(`\\b${n}\\(`).test([...(twin.rules ?? []), twin.ask].join('\n')));

/** The variables of a question that stand for the SQL's columns: as listed, or in the order of their first use. */
export const variablesOf = ({ ask, show }: NonNullable<SqlCard['twin']>): string[] => show ?? [...new Set(ask.replace(/'(?:[^'\\]|\\.)*'/g, '').match(/(?<![\w])[A-Z]\w*/g) ?? [])];

/** Prolog's answers ("X = a, Y = 'b c'") as rows, a column for each of `vars`. */
export function rowsOf(answers: readonly string[], vars: readonly string[]): string[][] {
  const starts = new RegExp(`(?:^|, )(${vars.join('|')}) = `, 'g');
  return answers.map((a) => {
    const at = [...a.matchAll(starts)];
    const found = new Map(at.map((m, i) => [m[1]!, a.slice(m.index + m[0].length, at[i + 1]?.index ?? a.length)]));
    return vars.map((v) => {
      const text = found.get(v) ?? '';
      return /^'[\s\S]*'$/.test(text) ? text.slice(1, -1).replace(/\\(.)/g, '$1').replace(/''/g, "'") : text;
    });
  });
}

/** Whether both gave the same rows. Prolog may give one more than once, so only which rows there are counts. */
export function sameRows(table: SqlTable, prolog: readonly string[][]): boolean {
  const keys = (rows: readonly (readonly unknown[])[]) => new Set(rows.map((r) => JSON.stringify(r.map((c) => (c === null ? 'null' : String(c))))));
  const [a, b] = [keys(table.rows), keys(prolog)];
  return a.size === b.size && [...a].every((k) => b.has(k));
}

/** At most this many answers are asked of Prolog. */
export const ANSWERS = 20_000;
