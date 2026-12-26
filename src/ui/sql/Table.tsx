import { Fragment, useEffect, useState } from 'react';
import { describeDb } from '../../sql/client';
import { setupOf, type Db } from '../../sql/databases';
import type { Cell, SqlTable, TableInfo } from '../../sql/engine';
import { show } from '../../sql/explain';

const WORDS = 'SELECT|DISTINCT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|LIKE|GLOB|BETWEEN|EXISTS|CASE|WHEN|THEN|ELSE|END|AS|JOIN|LEFT|RIGHT|FULL|OUTER|INNER|CROSS|ON|USING|GROUP|BY|HAVING|ORDER|ASC|DESC|NULLS|FIRST|LAST|LIMIT|OFFSET|UNION|ALL|INTERSECT|EXCEPT|WITH|RECURSIVE|OVER|PARTITION|ROWS|PRECEDING|FOLLOWING|CURRENT|ROW|UNBOUNDED|CREATE|TABLE|VIEW|INDEX|UNIQUE|PRIMARY|KEY|REFERENCES|FOREIGN|CHECK|DEFAULT|STRICT|INSERT|INTO|VALUES|UPDATE|SET|DELETE|DROP|ALTER|ADD|COLUMN|RENAME|TO|BEGIN|COMMIT|ROLLBACK|TRANSACTION|EXPLAIN|QUERY|PLAN|CASCADE|RESTRICT|CONFLICT|DO|NOTHING|TRIGGER|IF|INTEGER|TEXT|REAL';
const PIECES = new RegExp(`(--.*$|'(?:[^']|'')*'|\\b(?:${WORDS})\\b)`, 'gm');

/** SQL with its own words, text and remarks told apart by colour. The words count only in capitals, as the course writes them. */
export function SqlCode({ text, inline = false }: { text: string; inline?: boolean }) {
  const inner = text.split(PIECES).map((p, i) => (i % 2 === 0 ? <Fragment key={i}>{p}</Fragment> : <span key={i} className={p.startsWith('--') ? 'c-note' : p.startsWith("'") ? 'c-text' : p === 'NULL' ? 'c-var' : 'c-def'}>{p}</span>));
  return inline ? <code className="source">{inner}</code> : <pre className="commands source py sql">{inner}</pre>;
}

function Value({ v, real }: { v: Cell; real: boolean }) {
  return v === null ? <span className="null">NULL</span> : <>{show(v, real)}</>;
}

interface TableProps {
  table: SqlTable;
  /** At most this many rows; how many there are in all is said below. */
  most?: number;
  /** A class for each row, such as 'on'. */
  mark?: (row: number) => string;
  onRow?: (row: number) => void;
  label?: string;
}

/** A table of data. Numbers stand on the right, text on the left, as is usual. */
export function DataTable({ table, most = 50, mark, onRow, label }: TableProps) {
  const rows = table.rows.slice(0, most);
  const all = table.total ?? table.rows.length;
  const number = table.columns.map((_, i) => table.rows.some((r) => typeof r[i] === 'number') && table.rows.every((r) => r[i] === null || typeof r[i] === 'number'));
  return (
    <>
      <div className="table-wrap">
        <table className={`data${onRow ? ' tapped' : ''}`} aria-label={label}>
          <thead><tr>{table.columns.map((c, i) => <th key={i} className={number[i] ? 'n' : undefined}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, k) => (
              <tr key={k} className={mark?.(k)} onClick={onRow && (() => onRow(k))}>
                {r.map((v, i) => (
                  <td key={i} className={number[i] ? 'n' : undefined}>
                    {onRow && i === 0
                      ? <button type="button" className="row-pick" aria-pressed={mark?.(k) === 'on'} onClick={(e) => { e.stopPropagation(); onRow(k); }}><Value v={v} real={!!table.real?.includes(i)} /></button>
                      : <Value v={v} real={!!table.real?.includes(i)} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(all > rows.length || table.more || !all) && (
        <p className="muted small">{!all ? 'No rows.' : `The first ${rows.length} of ${table.more ? 'more than ' : ''}${all.toLocaleString('en')} rows.`}</p>
      )}
    </>
  );
}

/** Rows shown at once when a table is opened. A table up to this long is shown whole. */
const FIRST = 12;

/** The tables of a database: what each one's columns are, and its rows behind a tap. */
export function Database({ db, more, open = [] }: { db: Db; more?: string[]; open?: string[] }) {
  const [tables, setTables] = useState<TableInfo[] | null>(null);
  const [problem, setProblem] = useState('');
  const key = JSON.stringify([db, more]);
  useEffect(() => {
    let on = true;
    setupOf(db, more).then((s) => describeDb(s, FIRST)).then((t) => on && setTables(t), (e: Error) => on && setProblem(e.message));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (problem) return <p className="error small" role="alert">{problem}</p>;
  if (!tables) return <p className="muted small">Opening the database…</p>;
  return <TableList tables={tables} open={open} />;
}

export function TableList({ tables, open = [] }: { tables: TableInfo[]; open?: string[] }) {
  if (!tables.length) return null;
  return (
    <div className="db" data-testid="database">
      {tables.map((t) => (
        <details key={t.name} className="db-table" open={open.includes(t.name)}>
          <summary>
            <strong>{t.name}</strong> <span className="cols">({t.columns.map((c, i) => <Fragment key={c.name}>{i > 0 && ', '}<span className={c.key ? 'key-col' : undefined}>{c.name}</span>{c.refs && <span className="muted"> → {c.refs}</span>}</Fragment>)})</span>
          </summary>
          <DataTable table={{ ...t.first, total: t.count }} label={t.name} />
        </details>
      ))}
    </div>
  );
}
