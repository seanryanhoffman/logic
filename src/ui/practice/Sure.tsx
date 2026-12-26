import { useEffect, useMemo, useRef, useState } from 'react';
import { loadFacts } from '../../content';
import { bits, brier, doubted, fact, forecasts, judged, makeClaim, makeRange, rangesHeld, refOf, sources, toAvoid, verdict, type Claim, type Fact, type FactFile, type FactTopic, type From, type RangeAsk } from '../../engine/calibration';
import { sameDay, type Practised } from '../../engine/practice';
import { CalibrationChart, ScoreOverTime } from './CalibrationChart';
import type { PracticeProps } from './Practice';

const CLAIMS = 5;
const RANGES = 3;
const STEPS = [0.01, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.99];
const FROM: Record<From, string> = { claim: 'Claims', sure: 'Review cards', forecast: 'Forecasts' };
type Question = { claim: Claim } | { range: RangeAsk };

/** Claims to weigh and ranges to guess, and how sure you turned out to have a right to be. */
export function Sure({ course, data, onDone }: PracticeProps) {
  const [file, setFile] = useState<FactFile | null>(null);
  const [asking, setAsking] = useState<Question[] | null>(null);
  const [from, setFrom] = useState<From | 'all'>('all');
  useEffect(() => { void loadFacts(course.id).then(setFile); }, [course.id]);
  const everything = useMemo(() => judged(data.practice), [data.practice]);
  const ranges = useMemo(() => rangesHeld(data.practice), [data.practice]);
  const done = data.practice.filter((r) => (r.kind === 'claim' || r.kind === 'range') && sameDay(r.at, new Date())).length;

  function start(kind: 'claim' | 'range') {
    const avoid = toAvoid(data.practice);
    const out: Question[] = [];
    while (out.length < (kind === 'claim' ? CLAIMS : RANGES)) {
      const q = kind === 'claim' ? { claim: makeClaim(file!.topics, avoid) } : { range: makeRange(file!.topics, avoid) };
      const [t, facts] = 'claim' in q ? [q.claim!.topic, q.claim!.facts] : [q.range!.topic, [q.range!.fact]];
      for (const f of facts) avoid.add(refOf(t, f));
      out.push(q as Question);
    }
    setAsking(out);
    window.scrollTo(0, 0);
  }
  if (asking) return <Round questions={asking} course={course.id} gone={doubted(data.practice)} onDone={onDone} onEnd={() => { setAsking(null); window.scrollTo(0, 0); }} />;

  const kinds = (['claim', 'sure', 'forecast'] as const).filter((k) => everything.some((j) => j.from === k));
  const all = from === 'all' || !kinds.includes(from) ? everything : everything.filter((j) => j.from === from);
  return (
    <>
      <h1>How sure are you?</h1>
      <p className="lede">Nobody knows all of these. What counts is how well your numbers fit what you know.</p>
      <section className="panel" aria-label="Today">
        <p>Weigh five claims, or guess three ranges. It takes a minute or two.</p>
        <div className="actions wrap">
          <button type="button" className="primary" disabled={!file} onClick={() => start('claim')}>Five claims</button>
          <button type="button" disabled={!file} onClick={() => start('range')}>Three ranges</button>
        </div>
        {done > 0 && <p className="muted small">{done} {done === 1 ? 'question' : 'questions'} answered today.</p>}
      </section>
      <section className="panel" aria-label="How you do">
        <h2>How you do</h2>
        {kinds.length > 1 && (
          <div className="chips" role="group" aria-label="Which answers">
            {(['all', ...kinds] as const).map((k) => <button key={k} type="button" className={`chip${from === k ? ' on' : ''}`} aria-pressed={from === k} onClick={() => setFrom(k)}>{k === 'all' ? 'All' : FROM[k]}</button>)}
          </div>
        )}
        {all.length === 0 ? <p className="muted">Your chart starts with your first answer.</p> : (
          <>
            <p data-testid="verdict">{verdict(all)}</p>
            <CalibrationChart all={all} />
            <dl className="scores">
              <div><dt>Answers</dt><dd data-testid="answers">{all.length}</dd></div>
              <div><dt>Brier score</dt><dd>{brier(all).toFixed(3)}</dd></div>
              <div><dt>Log score</dt><dd>{bits(all).toFixed(2)} bits</dd></div>
            </dl>
            <p className="muted small">Lower is better for both. Always saying 50% gives 0.250 and 1 bit.</p>
            <ScoreOverTime all={all} />
          </>
        )}
        {ranges.asked > 0 && <p data-testid="ranges-held">Your 90% ranges held the true value {ranges.held} of {ranges.asked} times. {ranges.asked < 10 ? 'Nine in ten is the aim.' : ranges.held / ranges.asked < 0.8 ? 'Nine in ten is the aim, so make them wider.' : ranges.held === ranges.asked && ranges.asked >= 30 ? 'Nine in ten is the aim, so you can make them a little narrower.' : 'Nine in ten is the aim, so that’s about right.'}</p>}
      </section>
      <p className="muted small">
        None of this changes when your cards come back. {file && <>The facts come from <a href={file.source.url} target="_blank" rel="noreferrer">{file.source.name}</a>, as they stood on {file.source.retrieved}.</>}
        {forecasts(data.practice).some((f) => f.came === undefined) && ' Your open forecasts count once they’re settled.'}
      </p>
    </>
  );
}

const number = (s: string): number | undefined => { const t = s.replace(/[\s,]/g, ''); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : undefined; };

function Round({ questions, course, gone, onDone, onEnd }: { questions: Question[]; course: string; gone: ReadonlySet<string>; onDone: (p: Practised) => Promise<void>; onEnd: () => void }) {
  const [i, setI] = useState(0);
  const [p, setP] = useState<number | null>(null);
  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');
  const [held, setHeld] = useState<boolean | null>(null);
  const [score, setScore] = useState<{ p: number; right: boolean }[]>([]);
  const [hits, setHits] = useState(0);
  const shown = useRef(Date.now());
  const next = useRef<HTMLButtonElement>(null);
  const q = questions[i];
  const answered = p !== null || held !== null;
  useEffect(() => { if (answered) next.current?.focus({ preventScroll: true }); }, [answered]);

  if (!q) {
    return (
      <>
        <h1>How sure are you?</h1>
        <section className="panel" aria-label="Result" data-testid="round-result">
          {score.length > 0
            ? <><h2>Brier score {brier(score).toFixed(3)}</h2><p className="muted">Lower is better, and always saying 50% gives 0.250. Five claims are mostly luck. Your chart says more.</p></>
            : <><h2>{hits} of {questions.length} held the value</h2><p className="muted">With 90% ranges, nine in ten should.</p></>}
          <div className="actions"><button type="button" className="primary" onClick={onEnd}>See your chart</button></div>
        </section>
      </>
    );
  }
  const took = () => Date.now() - shown.current;
  const weigh = (c: Claim, sure: number) => {
    if (answered) return;
    setP(sure);
    setScore([...score, { p: sure, right: c.truth }]);
    void onDone({ kind: 'claim', course, ref: c.ref, text: c.text, p: sure, right: c.truth ? 1 : 0, asked: 1, durationMs: took() });
  };
  const [a, b] = [number(low), number(high)];
  const guess = (r: RangeAsk) => {
    if (answered || a === undefined || b === undefined || a > b) return;
    const ok = a <= r.fact[2] && r.fact[2] <= b;
    setHeld(ok);
    if (ok) setHits(hits + 1);
    void onDone({ kind: 'range', course, ref: r.ref, text: `${a} to ${b}`, p: 0.9, right: ok ? 1 : 0, asked: 1, durationMs: took() });
  };
  const go = () => { setP(null); setHeld(null); setLow(''); setHigh(''); setI(i + 1); shown.current = Date.now(); };
  const { topic, facts } = 'claim' in q ? q.claim : { topic: q.range.topic, facts: [q.range.fact] };
  return (
    <>
      <p className="session-meta">{topic.title}. {i + 1} of {questions.length}.</p>
      <section className="card" aria-label="Question" data-testid="sure-question">
        <p className="front small-front">{'claim' in q ? q.claim.text : q.range.text}</p>
        {'claim' in q ? (
          <>
            <p className="label">How likely is it that this is true?</p>
            <div className="sure-steps" role="group" aria-label="How likely">
              {STEPS.map((s) => <button key={s} type="button" className={p === s ? 'on' : ''} disabled={answered} onClick={() => weigh(q.claim, s)}>{Math.round(s * 100)}%</button>)}
            </div>
            <p className="ends muted small"><span>surely false</span><span>no idea</span><span>surely true</span></p>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); guess(q.range); }}>
            <p className="label">Give a range you’re 90% sure of{topic.unit && `, in ${topic.unit}`}</p>
            <div className="range-inputs">
              <label>From <input type="text" inputMode="decimal" className="number-input" autoComplete="off" value={low} disabled={answered} onChange={(e) => setLow(e.target.value)} /></label>
              <label>to <input type="text" inputMode="decimal" className="number-input" autoComplete="off" value={high} disabled={answered} onChange={(e) => setHigh(e.target.value)} /></label>
            </div>
            {a !== undefined && b !== undefined && a > b && high.length >= low.length && <p className="hint">The first number should be the smaller one.</p>}
            {!answered && <div className="actions"><button type="submit" className="primary" disabled={a === undefined || b === undefined || a > b}>That’s my range</button></div>}
          </form>
        )}
        {answered && (
          <div className={`feedback ${('claim' in q ? q.claim.truth === p! > 0.5 || p === 0.5 : held) ? 'good' : 'bad'}`} role="status" data-testid="sure-answer">
            <p><strong>{'claim' in q ? (q.claim.truth ? 'It’s true.' : 'It’s false.') : held ? 'Your range holds it.' : 'Your range misses it.'}</strong></p>
            {facts.map((f) => <FactLine key={f[0]} topic={topic} f={f} gone={gone.has(refOf(topic, f))} onDoubt={() => void onDone({ kind: 'doubt', course, ref: refOf(topic, f), text: fact(topic, f), durationMs: 0 })} />)}
            {'claim' in q && <p className="small">You gave the truth {Math.round((q.claim.truth ? p! : 1 - p!) * 100)}%. That’s {brier([{ p: p!, right: q.claim.truth }]).toFixed(2)} on the Brier score, and {bits([{ p: p!, right: q.claim.truth }]).toFixed(1)} bits of surprise.</p>}
          </div>
        )}
      </section>
      <div className="actions">
        {answered && <button type="button" className="primary" ref={next} onClick={go}>{i + 1 < questions.length ? 'Next' : 'Finish'}</button>}
        <button type="button" className="link" onClick={onEnd}>Stop</button>
      </div>
    </>
  );
}

function FactLine({ topic, f, gone, onDoubt }: { topic: FactTopic; f: Fact; gone: boolean; onDoubt: () => void }) {
  return (
    <p>
      {fact(topic, f)}{' '}
      <span className="small">
        {sources(f).map((url, i, all) => <span key={url}><a href={url} target="_blank" rel="noreferrer">Source{all.length > 1 ? ` ${i + 1}` : ''}</a>{' · '}</span>)}
        {gone ? <span className="muted">Taken out. It won’t be asked again, and answers about it don’t count.</span> : <button type="button" className="link small" onClick={onDoubt}>This is wrong</button>}
      </span>
    </p>
  );
}
