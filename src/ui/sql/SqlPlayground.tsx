import { useEffect, useState } from 'react';
import { describeDb, runSql, startSql } from '../../sql/client';
import { setupOf, type Db } from '../../sql/databases';
import type { SqlError, SqlResult, SqlRun, TableInfo } from '../../sql/engine';
import { explain, STOPPED } from '../../sql/explain';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';
import { DataTable, TableList } from './Table';

/** SQLite's own message, and what it means. */
export function ErrorNote({ error, sql, tables = [] }: { error: SqlError; sql?: string; tables?: TableInfo[] }) {
  return (
    <div className="pl-notes" data-testid="program-notes">
      <p className="small">{sql !== undefined && sql.includes('\n') && <strong>Line {error.line}. </strong>}<code className="source">{error.text}</code></p>
      <p><Rich text={explain(error, sql, tables)} /></p>
    </div>
  );
}

/** What some SQL gave: its tables, and what it changed. */
export function Results({ result, sql, tables }: { result: SqlResult; sql: string; tables?: TableInfo[] }) {
  return (
    <div data-testid="reply">
      {result.tables.map((t, i) => <DataTable key={i} table={t} label="Result" />)}
      {result.changed > 0 && <p className="muted small">{result.changed.toLocaleString('en')} {result.changed === 1 ? 'row' : 'rows'} changed.{!result.tables.length && !result.error && ' To see the table afterwards, add a SELECT below it.'}</p>}
      {result.error && <ErrorNote error={result.error} sql={sql} tables={tables} />}
      {result.stopped && <p className="error small">{STOPPED}</p>}
      {!result.tables.length && !result.changed && !result.error && !result.stopped && <p className="muted small">Done. It gives no table.</p>}
    </div>
  );
}

interface Ran { sql: string; result: SqlRun; tables: TableInfo[] }

/** SQL to change and run, on a database that's built afresh each time. */
export function SqlPlayground({ sql: first, onSql, db, more, browse = false }: { sql: string; onSql?: (s: string) => void; db: Db; more?: string[]; browse?: boolean }) {
  const [sql, setSql] = useState(first);
  const [ran, setRan] = useState<Ran | null>(null);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [plan, setPlan] = useState<SqlResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const key = JSON.stringify([db, more]);
  useEffect(() => {
    let on = true;
    setRan(null);
    startSql().then(() => setupOf(db, more)).then((s) => describeDb(s, 12)).then((t) => on && setTables(t)).catch((e: Error) => on && setProblem(e.message));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function doing(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const run = () => doing(async () => {
    const result = await runSql({ setup: await setupOf(db, more), sql });
    setPlan(null);
    setRan({ sql, result, tables });
  });
  const how = () => doing(async () => setPlan(await runSql({ setup: await setupOf(db, more), sql: `EXPLAIN QUERY PLAN ${ran!.sql}` })));
  const single = ran && /^\s*(--.*\n\s*)*(SELECT|WITH)\b/i.test(ran.sql) && ran.result.tables.length === 1 && !ran.result.error;
  return (
    <div className="playground">
      {browse && <TableList tables={tables} />}
      <CodeEditor lang="sql" label="SQL" testId="sql-input" value={sql} onChange={(s) => { setSql(s); onSql?.(s); }} />
      <div className="actions"><button type="button" className="primary" disabled={busy || !sql.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Run'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {ran && <Results result={ran.result} sql={ran.sql} tables={ran.tables} />}
      {single && (
        <p className="muted small">
          {ran.result.steps.toLocaleString('en')} steps.{' '}
          {!plan && <button type="button" className="link small" onClick={() => void how()}>How SQLite did it</button>}
        </p>
      )}
      {plan?.tables[0] && <pre className="py-screen quiet" data-testid="plan">{plan.tables[0].rows.map((r) => String(r[3])).join('\n')}</pre>}
    </div>
  );
}
