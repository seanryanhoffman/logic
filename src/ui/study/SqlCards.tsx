import { useEffect, useState } from 'react';
import { askProlog, loadProgram } from '../../prolog/client';
import type { ResultCard, RowsCard, SqlCard } from '../../engine/types';
import { runSql, startSql, trySql } from '../../sql/client';
import { setupOf } from '../../sql/databases';
import { sameResult, STOPPED, type Judged } from '../../sql/explain';
import { ANSWERS, factsOf, rowsOf, sameRows, tablesIn, variablesOf } from '../../sql/twin';
import { Code } from '../prolog/Code';
import { CodeEditor } from '../prolog/CodeEditor';
import { LessonSql } from '../sql/LessonSql';
import { ErrorNote } from '../sql/SqlPlayground';
import { Database, DataTable, SqlCode } from '../sql/Table';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };

/** SQLite is fetched while the card is being read. */
function useSql(): string {
  const [problem, setProblem] = useState('');
  useEffect(() => { startSql().catch((e: Error) => setProblem(e.message)); }, []);
  return problem;
}

/** What's wrong with an answer, with the table it gave beside the one that was wanted. */
function Problem({ judged: j, sql }: { judged: Judged; sql: string }) {
  return (
    <div data-testid="test-problem">
      {j.data && <><p className="hint">Right for the rows you see, but it has to work for other data too. I changed some:</p><SqlCode text={j.data.join('\n')} /></>}
      {j.tried && <><p className="label">Tried on your tables</p><SqlCode text={j.tried} /></>}
      {j.problem === 'error' ? <ErrorNote error={j.error!} sql={j.tried ?? sql} tables={j.tables} /> : <p className="hint" role="status"><Rich text={j.problem} /></p>}
      {j.got && (
        <div className="two-tables">
          <div><p className="label">Yours gives</p><DataTable table={j.got} most={8} /></div>
          {j.want && <div><p className="label">It should give</p><DataTable table={j.want} most={8} /></div>}
        </div>
      )}
    </div>
  );
}

const flat = (s: string) => s.replace(/\s+/g, ' ').replace(/\s*;\s*$/, '').trim().toLowerCase();

export function SqlView({ card, outcome, onAnswer }: Props<SqlCard>) {
  const [sql, setSql] = useState((card.starter ?? []).join('\n'));
  const [judged, setJudged] = useState<Judged | null>(null);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [problem, setProblem] = useState('');
  const starting = useSql();
  const answer = card.solution.join('\n');

  async function run() {
    setBusy(true);
    setProblem('');
    try {
      const j = await trySql(card, sql);
      setJudged(j);
      if (!j) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      // A slip that SQLite itself points out isn't a failed try, nor is a way that's only too slow.
      else if (j.problem !== 'error' && j.problem !== STOPPED) setMissed(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      {card.db && <Database db={card.db} more={card.with} open={card.show} />}
      {!outcome && (
        <>
          <CodeEditor lang="sql" label="Your SQL" testId="sql-input" minRows={2} value={sql} onChange={(v) => { setSql(v); setJudged(null); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !sql.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Run and check'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {(problem || starting) && <p className="error small" role="alert">{problem || starting}</p>}
          {judged && <Problem judged={judged} sql={sql} />}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Right.'}</p>
          {gaveUp ? <LessonSql sql={card.solution} db={card.db} with={card.with} /> : <Given card={card} sql={sql} />}
          {!gaveUp && flat(sql) !== flat(answer) && <details><summary className="small">Another way</summary><SqlCode text={answer} /></details>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          {card.twin && <Twin card={card} twin={card.twin} sql={gaveUp ? answer : sql} />}
        </div>
      )}
    </>
  );
}

/** The learner's own query with what it gave. */
function Given({ card, sql }: { card: SqlCard; sql: string }) {
  const [out, setOut] = useState<Awaited<ReturnType<typeof runSql>> | null>(null);
  useEffect(() => {
    let on = true;
    setupOf(card.db, card.with).then((setup) => runSql({ setup, sql })).then((r) => on && setOut(r), () => {});
    return () => { on = false; };
  }, [card, sql]);
  return <><SqlCode text={sql.trimEnd()} />{out?.tables.map((t, i) => <DataTable key={i} table={t} most={12} label="Result" />)}</>;
}

/** The same question in Prolog, and a button that puts it to Prolog over the same facts. */
function Twin({ card, twin, sql }: { card: SqlCard; twin: NonNullable<SqlCard['twin']>; sql: string }) {
  const [says, setSays] = useState('');
  async function ask() {
    setSays('Asking Prolog…');
    try {
      const setup = await setupOf(card.db, card.with);
      const names = (await runSql({ setup, sql: "SELECT name FROM sqlite_schema WHERE type = 'table'" })).tables[0]!.rows.map((r) => String(r[0]));
      const used = tablesIn(twin, names);
      const r = await runSql({ setup, sql, then: used.map((n) => `SELECT * FROM "${n}"`) });
      const loaded = await loadProgram([...(twin.rules ?? []), factsOf(used.map((name, i) => ({ name, rows: r.then[i]!.tables[0]!.rows })))].join('\n'));
      const a = await askProlog(twin.ask, ANSWERS);
      if (loaded.stopped !== 'none' || a.stopped !== 'none' || a.error) return setSays('Prolog didn’t finish. Try it on a faster device.');
      const table = r.tables[r.tables.length - 1]!;
      const rows = rowsOf(a.answers, variablesOf(twin));
      setSays(sameRows(table, rows) ? `Prolog finds the same ${table.rows.length === 1 ? 'row' : `${new Set(rows.map((x) => JSON.stringify(x))).size.toLocaleString('en')} rows`}.` : 'Prolog finds something else.');
    } catch (e) {
      setSays(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      <p className="label">The same question in Prolog</p>
      <Code text={[...(twin.rules ?? []), `?- ${twin.ask}.`].join('\n')} />
      {says ? <p className="muted small" data-testid="twin">{says}</p> : <button type="button" className="link small" onClick={() => void ask()}>Ask Prolog too</button>}
    </>
  );
}

export function RowsView({ card, outcome, onAnswer }: Props<RowsCard>) {
  const [on, setOn] = useState<ReadonlySet<number>>(new Set());
  const right = on.size === card.answer.length && card.answer.every((i) => on.has(i));
  const toggle = (i: number) => setOn((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; });
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt ?? 'Tap every row this query keeps.'} /></div>
      <SqlCode text={card.sql.join('\n')} />
      {card.show && <Database db={card.db} more={card.with} open={card.show} />}
      {!outcome && <DataTable table={card.data} most={99} mark={(i) => (on.has(i) ? 'on' : '')} onRow={toggle} label="Rows to tap" />}
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" onClick={() => onAnswer(right ? RIGHT : WRONG)}>{on.size ? `Check ${on.size} ${on.size === 1 ? 'row' : 'rows'}` : 'It keeps none'}</button>
        </div>
      )}
      {outcome && (
        <Verdict right={right}>
          <DataTable table={card.data} most={99} label="The rows" mark={(i) => (card.answer.includes(i) ? (on.has(i) ? 'kept' : 'kept missed') : on.has(i) ? 'wrongly' : 'left')} />
          {!right && <p className="muted small">Green rows are kept. A dashed line marks one you left out, and orange one that doesn’t belong.</p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          <LessonSql sql={card.sql} db={card.db} with={card.with} />
        </Verdict>
      )}
    </>
  );
}

export function ResultView({ card, outcome, onAnswer }: Props<ResultCard>) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === null ? sameResult(typed, card.answer) : card.choices![picked] === card.answer;
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt ?? 'What does this give?'} /></div>
      <SqlCode text={card.sql.join('\n')} />
      {card.db && <Database db={card.db} more={card.with} open={card.show} />}
      {card.choices ? (
        <Options options={card.choices} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices![i] === card.answer ? RIGHT : WRONG); }} />
      ) : !outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <label className="logic-input">
            <span>The value it gives{card.answer.includes(',') ? 's, with commas between them' : ''}</span>
            <input className="source" data-testid="result-input" value={typed} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {picked === null && !right && <p>You wrote <code className="source">{typed}</code>. It gives <code className="source">{card.answer}</code>.</p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          <LessonSql sql={card.sql} db={card.db} with={card.with} />
        </Verdict>
      )}
    </>
  );
}
