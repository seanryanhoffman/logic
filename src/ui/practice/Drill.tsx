import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DRILL_NAMES, drillsFor, makeDrill, median, type DrillKind, type DrillQuestion } from '../../engine/drill';
import { play } from '../audio/player';
import { ProofView } from '../study/ProofView';
import { Rich } from '../study/Rich';
import type { PracticeProps } from './Practice';

const SECONDS = 60;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Sixty seconds of quick questions from cards already studied. It trains speed and leaves the review schedule alone. */
export function Drill({ course, data, onDone }: PracticeProps) {
  const [kind, setKind] = useState<DrillKind | null>(null);
  const [round, setRound] = useState(0);
  const kinds = useMemo(() => drillsFor(course, data.states), [course, data.states]);
  if (kind) return <Run key={round} kind={kind} course={course} data={data} onDone={onDone} onBack={() => setKind(null)} onAgain={() => setRound(round + 1)} />;
  return (
    <>
      <h1>One-minute drills</h1>
      <p className="lede">Knowing a word and knowing it fast are different things. Answer as many as you can in a minute.</p>
      {!kinds.length && <p>Drills open once you’ve studied a few lessons, because they only ask what you’ve seen.</p>}
      <ul className="lessons">
        {kinds.map((k) => {
          const runs = data.practice.filter((p) => p.kind === 'drill' && p.course === course.id && p.ref === k && p.medianMs).slice(-5);
          return (
            <li key={k}>
              <div>
                <span className="lesson-name">{DRILL_NAMES[k].title}</span>
                <span className="muted small">{DRILL_NAMES[k].about}</span>
                {runs.length > 0 && <span className="muted small">Time per answer, latest last: {runs.map((r) => secs(r.medianMs!)).join(', ')}</span>}
              </div>
              <button type="button" onClick={() => setKind(k)} aria-label={`Start: ${DRILL_NAMES[k].title}`}>Start</button>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Drills don’t change when your cards come back.</p>
    </>
  );
}

function Run({ kind, course, data, onDone, onBack, onAgain }: PracticeProps & { kind: DrillKind; onBack: () => void; onAgain: () => void }) {
  // The questions stay the same set for the whole run, whatever else changes meanwhile.
  const [next] = useState(() => makeDrill(kind, course, data.states));
  const [q, setQ] = useState<DrillQuestion>(next);
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const [over, setOver] = useState(false);
  const began = useRef(Date.now());
  const shown = useRef(Date.now());
  const log = useRef<{ right: boolean; ms: number }[]>([]);
  const missed = useRef<{ q: DrillQuestion }[]>([]);

  const finish = useCallback(() => setOver(true), []);
  useEffect(() => {
    if (over) return;
    const t = setInterval(() => {
      const s = Math.max(0, SECONDS - Math.floor((Date.now() - began.current) / 1000));
      setLeft(s);
      if (s === 0) finish();
    }, 200);
    return () => clearInterval(t);
  }, [over, finish]);
  useEffect(() => {
    if (!over || !log.current.length) return;
    const right = log.current.filter((a) => a.right);
    void onDone({ kind: 'drill', course: course.id, ref: kind, right: right.length, asked: log.current.length, ...(right.length ? { medianMs: Math.round(median(right.map((a) => a.ms))!) } : {}), durationMs: Date.now() - began.current });
    // Once, when the run ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);
  useEffect(() => { if (q.say && !over) void play(q.say); }, [q, over]);

  const answer = useCallback((i: number) => {
    if (picked !== null || over || i >= q.options.length) return;
    const right = i === q.answer;
    log.current.push({ right, ms: Date.now() - shown.current });
    if (!right) missed.current.push({ q });
    setPicked(i);
    setTimeout(() => {
      setPicked(null);
      setQ(next());
      shown.current = Date.now();
    }, right ? 250 : 1600);
  }, [picked, over, q, next]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (/^[1-4]$/.test(e.key)) answer(Number(e.key) - 1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer]);

  if (over) {
    const rights = log.current.filter((a) => a.right);
    const m = median(rights.map((a) => a.ms));
    const slipped = [...new Map(missed.current.map((x) => [x.q.from, x.q])).values()];
    return (
      <>
        <h1>{DRILL_NAMES[kind].title}</h1>
        <section className="panel" aria-label="Result" data-testid="drill-result">
          <h2>{rights.length} of {log.current.length} right</h2>
          {m !== undefined && <p className="muted">Usual time for a right answer: {secs(m)}.</p>}
          {slipped.length > 0 && (
            <>
              <p className="label">The ones you missed</p>
              <ul className="missed">{slipped.map((x) => <li key={x.from}>{x.ask || x.say ? <Rich text={x.ask || `«${x.say}»`} /> : `Line ${x.proof!.line}`}{' '}<Rich text={x.options[x.answer]!} /></li>)}</ul>
            </>
          )}
          <div className="actions">
            <button type="button" className="primary" onClick={onAgain}>Again</button>
            <button type="button" onClick={onBack}>Other drills</button>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <div className="timebar" role="timer" aria-label={`${left} seconds left`}><div style={{ width: `${(left / SECONDS) * 100}%` }} /></div>
      <p className="session-meta">{left} s left. {log.current.filter((a) => a.right).length} right so far.</p>
      <section className="card" aria-label="Question" data-testid="drill-question">
        {q.ask && <p className="front"><Rich text={q.ask} /></p>}
        {q.say && <div className="actions"><button type="button" onClick={() => void play(q.say!)}>Hear it again</button></div>}
        {q.proof && (
          <>
            <p className="front small-front">Which rule gives line {q.proof.line}?</p>
            <ProofView lines={q.proof.lines} mark={{ line: q.proof.line - 1, tone: 'focus' }} hideRule={picked === null ? q.proof.line - 1 : undefined} />
          </>
        )}
        <div className="options" role="group" aria-label="Choices">
          {q.options.map((o, i) => (
            <button key={`${q.from}${i}`} type="button" disabled={picked !== null} onClick={() => answer(i)} className={`option${picked === null ? '' : i === q.answer ? ' right' : i === picked ? ' wrong' : ' dim'}`}>
              <Rich text={o} />
            </button>
          ))}
        </div>
      </section>
      <div className="actions"><button type="button" className="link" onClick={() => (log.current.length ? finish() : onBack())}>Stop</button></div>
    </>
  );
}
