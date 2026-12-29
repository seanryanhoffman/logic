import { useMemo, useState } from 'react';
import { sayTrouble } from '../../os/cards';
import { allFinished, blocked, explore, outcomes, program, sayMemory, start, step, ThreadError, type Move, type Program, type Shared, type State } from '../../os/threads';
import { Rich } from '../study/Rich';
import { CCode } from './CCode';

export const sayShared = (shared: Shared) => Object.entries(shared).map(([n, v]) => (v === 'lock' ? `a lock ${n}` : v === 'cond' ? `a condition ${n}` : typeof v === 'object' && !Array.isArray(v) ? `a semaphore ${n} at ${v.sem}` : `${n} = ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`)).join(', ');

export interface Past { state: State; move: Move | null }
export function useRun(p: Program) {
  const [past, setPast] = useState<Past[]>(() => [{ state: start(p), move: null }]);
  const [slip, setSlip] = useState('');
  const now = past[past.length - 1]!.state;
  return {
    past, now, slip,
    go(i: number): State | null {
      try {
        const n = step(p, now, i);
        setPast([...past, n]);
        setSlip('');
        return n.state;
      } catch (e) {
        if (!(e instanceof ThreadError)) throw e;
        setSlip(`Thread ${e.thread}: ${e.message}`);
        return null;
      }
    },
    back: () => { setPast(past.slice(0, -1)); setSlip(''); },
    again: () => { setPast([{ state: start(p), move: null }]); setSlip(''); },
  };
}

/** The threads side by side, each with the line it stands at. */
export function ThreadsView({ p, state, onStep, disabled }: { p: Program; state: State; onStep?: (i: number) => void; disabled?: boolean }) {
  return (
    <>
      <p className="shared" data-testid="shared-memory"><span className="muted">Shared: </span>{sayMemory(state.mem)}{Object.entries(state.locks).map(([n, who]) => <span key={n}>{Object.keys(state.mem).length || n !== Object.keys(state.locks)[0] ? ', ' : ''}{n} {who < 0 ? 'is free' : `belongs to ${p.names[who]}`}</span>)}</p>
      <div className="threads">
        {p.names.map((n, i) => {
          const t = state.threads[i]!;
          const why = blocked(p, state, i);
          const line = why === 'finished' ? -1 : p.code[i]![t.pc]!.line;
          const own = Object.entries(t.own);
          return (
            <section key={n} aria-label={`Thread ${n}`}>
              <p className="label">Thread {n}</p>
              <ol className="thread">{p.lines[i]!.map((l, k) => <li key={k} className={k === line ? 'now' : undefined} aria-current={k === line ? 'step' : undefined}><CCode inline text={l || ' '} /></li>)}</ol>
              <p className="small muted">{own.length > 0 && <>Its own: {sayMemory(t.own)}. </>}{t.held !== undefined && <>It has worked out {t.held} and still has to write it. </>}{t.inside && 'It’s inside. '}{why === 'finished' ? 'Finished.' : why ? `It ${why}.` : ''}</p>
              {onStep && <button type="button" disabled={disabled || why !== null} onClick={() => onStep(i)}>Step {n}</button>}
            </section>
          );
        })}
      </div>
    </>
  );
}

export const Moves = ({ p, moves }: { p: Program; moves: Move[] }) => <ol className="moves">{moves.map((m, i) => <li key={i}><b>{p.names[m.who]}</b> line {m.line + 1}: {m.says}</li>)}</ol>;

/** Threads to step through by hand, or in every order at once. */
export function LessonThreads({ threads, shared, ends, always }: { threads: Record<string, string[]>; shared: Shared; ends?: string[]; always?: string[] }) {
  const p = useMemo(() => program({ shared, threads }), [shared, threads]);
  const run = useRun(p);
  const [all, setAll] = useState(false);
  const moves = run.past.flatMap((x) => x.move ?? []);
  const over = allFinished(p, run.now), stuck = !over && p.names.every((_, i) => blocked(p, run.now, i));
  return (
    <div data-testid="threads">
      <ThreadsView p={p} state={run.now} onStep={(i) => void run.go(i)} />
      {over && <p className="found" role="status">Everyone has finished: {sayMemory(run.now.mem)}.</p>}
      {stuck && <p className="hint" role="status">Nobody can go on.</p>}
      {run.slip && <p className="hint" role="status">{run.slip}</p>}
      <div className="actions">
        <button type="button" disabled={!moves.length} onClick={run.back}>Back one step</button>
        <button type="button" disabled={!moves.length} onClick={run.again}>Start over</button>
        <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>Try every order</button>
      </div>
      {all && <EveryOrder p={p} ends={ends} always={always} />}
      {moves.length > 0 && <Moves p={p} moves={moves} />}
    </div>
  );
}

/** What every order there is comes to. */
export function EveryOrder({ p, ends, always }: { p: Program; ends?: string[]; always?: string[] }) {
  const found = useMemo(() => {
    const e = explore(p, { ends, always });
    return { e, ways: e.trouble?.k === 'error' || e.trouble?.k === 'toomany' ? null : outcomes(p) };
  }, [p, ends, always]);
  const t = found.e.trouble;
  const w = found.ways;
  return (
    <div className="every-order" data-testid="every-order">
      {t ? <p className="hint"><Rich text={sayTrouble(t)} /></p> : <p className="found">{ends?.length || always?.length ? `Every order was tried, and it goes right in all of them (${found.e.states} different situations).` : `Every order was tried (${found.e.states} different situations), and nobody ever gets stuck.`}</p>}
      {w && w.ends.length > 0 && w.ends.length <= 12 && Object.keys(w.ends[0]!).length > 0 && <p>{w.ends.length === 1 ? 'There’s one way it can end: ' : `There are ${w.ends.length} ways it can end: `}{w.ends.map((m) => sayMemory(m)).join('; ')}.</p>}
      {t && 'trace' in t && t.trace.length > 0 && <details><summary>The shortest way there</summary><Moves p={p} moves={t.trace} /></details>}
    </div>
  );
}
