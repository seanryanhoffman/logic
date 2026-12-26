import { lazy, Suspense, useState } from 'react';
import type { SqlTable } from '../../sql/engine';
import { explain } from '../../sql/explain';
import { Rich } from '../study/Rich';
import { DataTable, SqlCode } from './Table';

const SqlPlayground = lazy(() => import('./SqlPlayground').then((m) => ({ default: m.SqlPlayground })));

/** Some SQL in a lesson with what it gives; "Try it" opens it for changing. */
export function LessonSql({ sql, db, with: more, out = [], error }: { sql: string[]; db?: string | string[]; with?: string[]; out?: SqlTable[]; error?: string }) {
  const [open, setOpen] = useState(false);
  const text = sql.join('\n');
  if (open) {
    return (
      <Suspense fallback={<p className="muted small">Loading…</p>}>
        <SqlPlayground sql={text} db={db} more={more} browse />
        <button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button>
      </Suspense>
    );
  }
  return (
    <>
      <SqlCode text={text} />
      {out.map((t, i) => <DataTable key={i} table={t} label="Result" />)}
      {error && <div className="pl-notes"><p className="small"><code className="source">{error}</code></p><p><Rich text={explain({ text: error, line: 0 }, text)} /></p></div>}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
