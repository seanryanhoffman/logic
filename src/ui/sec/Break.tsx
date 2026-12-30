import { lazy, Suspense, useState } from 'react';
import type { Target } from '../../engine/types';
import type { RunResult } from '../../python/engine';
import type { SqlRun } from '../../sql/engine';
import { hitPython, hitSql, pageOf, pythonOf, sqlOf } from '../../sec/crack';
import { put } from '../../sec/cards';
import { Rich } from '../study/Rich';

const PageFrame = lazy(() => import('../js/PageFrame').then((m) => ({ default: m.PageFrame })));
const PyCode = lazy(() => import('../python/PyCode').then((m) => ({ default: m.PyCode })));
const Files = lazy(() => import('../python/PyCode').then((m) => ({ default: m.Files })));
const Screen = lazy(() => import('../python/PyPlayground').then((m) => ({ default: m.Screen })));
const SqlCode = lazy(() => import('../sql/Table').then((m) => ({ default: m.SqlCode })));
const Database = lazy(() => import('../sql/Table').then((m) => ({ default: m.Database })));
const DataTable = lazy(() => import('../sql/Table').then((m) => ({ default: m.DataTable })));
const WebCode = lazy(() => import('../js/Code').then((m) => ({ default: m.WebCode })));

export interface Tried { hit: boolean; typed: string[]; python?: RunResult; sql?: SqlRun; /** A page that couldn't be opened, or whose script went wrong. */ trouble?: string }
/** Runs the thing with what was typed. */
export async function attempt(t: Target, typed: string[]): Promise<Tried> {
  if (t.lang === 'python') { const { runPython } = await import('../../python/client'); const python = await runPython(pythonOf(t, typed)); return { hit: hitPython(t, python), typed, python }; }
  if (t.lang === 'sql') {
    const [{ runSql }, { setupOf }] = await Promise.all([import('../../sql/client'), import('../../sql/databases')]);
    const sql = await runSql(sqlOf(t, typed, await setupOf(t.db, t.with ?? [])));
    return { hit: hitSql(t, sql), typed, sql };
  }
  const { tryPage } = await import('../../js/pageClient');
  const v = await tryPage({ tests: [{ that: '', js: t.test! }] }, pageOf(t, typed));
  return { hit: !v, typed, trouble: v?.error ? v.error.text : undefined };
}

/** What it is, and the places to type in. */
export function TargetView({ target: t }: { target: Target }) {
  const text = t.program.join('\n');
  return (
    <Suspense fallback={null}>
      {t.lang === 'python' ? <><Files files={t.files} /><PyCode text={text} /></> : t.lang === 'sql' ? <><Database db={t.db} more={t.with} /><p className="label">What the program sends to the database</p><SqlCode text={text} /></> : (
        <>
          <p className="label">The page</p><WebCode lang="html" text={text} />
          {t.js && <><p className="label">Its script</p><WebCode lang="js" text={t.js.join('\n')} /></>}
        </>
      )}
      {t.lang !== 'python' && <p className="muted small">What’s typed is put where <code className="source">{'{{…}}'}</code> stands, just as it is.</p>}
    </Suspense>
  );
}
export function Fields({ target, typed, onChange }: { target: Target; typed: string[]; onChange: (v: string[]) => void }) {
  return <>{target.fields.map((f, i) => {
    const set = (v: string) => onChange(typed.map((x, k) => (k === i ? v : x)));
    const p = { className: 'source wide', 'data-testid': `field-${f.name}`, value: typed[i], autoCapitalize: 'none', autoCorrect: 'off', autoComplete: 'off', spellCheck: false } as const;
    return <label key={f.name} className="field">{f.label}{f.lines ? <textarea {...p} rows={3} onChange={(e) => set(e.target.value)} /> : <input {...p} onChange={(e) => set(e.target.value)} />}</label>;
  })}</>;
}
/** What came of it. */
export function Result({ target: t, tried }: { target: Target; tried: Tried }) {
  return (
    <Suspense fallback={null}>
      {tried.python && <Screen result={tried.python} />}
      {tried.sql && (
        <>
          <p className="label">This is what the database got</p><SqlCode text={put(t.program, t.fields, tried.typed)} />
          {tried.sql.error ? <p className="error small">SQLite says: {tried.sql.error.text}</p> : tried.sql.tables.map((x, i) => <DataTable key={i} table={x} />)}
          {tried.sql.then[0]?.tables[0] && <><p className="label">And then <SqlCode inline text={t.after!} /></p><DataTable table={tried.sql.then[0].tables[0]} /></>}
        </>
      )}
      {t.lang === 'page' && <><PageFrame page={pageOf(t, tried.typed)} label="What somebody who opens it gets" />{tried.trouble && <p className="error small">{tried.trouble}</p>}</>}
    </Suspense>
  );
}

/** Something to break into, in a lesson. */
export function LessonCrack({ target, tried: first }: { target: Target; tried?: string[] }) {
  const [typed, setTyped] = useState(() => first ?? target.fields.map((f) => f.start ?? ''));
  const [tried, setTried] = useState<Tried | null>(null);
  const [state, setState] = useState<'busy' | string | null>(null);
  const go = async () => { setState('busy'); try { setTried(await attempt(target, typed)); setState(null); } catch (e) { setState((e as Error).message); } };
  return (
    <>
      <TargetView target={target} />
      <Fields target={target} typed={typed} onChange={(v) => { setTyped(v); setTried(null); }} />
      <div className="actions"><button type="button" className="primary" disabled={state === 'busy'} onClick={() => void go()}>{state === 'busy' ? 'Trying…' : 'Try it'}</button></div>
      {state && state !== 'busy' && <p className="error small" role="alert"><Rich text={state} /></p>}
      {tried && <Result target={target} tried={tried} />}
      {tried && <p role="status" data-testid="tried"><b className={tried.hit ? 'error' : 'good'}>{tried.hit ? 'That breaks it.' : 'It holds.'}</b></p>}
    </>
  );
}
