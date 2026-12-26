import { useEffect, useState } from 'react';
import type { PredictCard, ProgramCard, QueryCard } from '../../engine/types';
import { askProlog, join, loadProgram, startProlog, tryProgram } from '../../prolog/client';
import type { AskResult, LoadResult } from '../../prolog/engine';
import { explain, sameReply } from '../../prolog/explain';
import { Code } from '../prolog/Code';
import { CodeEditor } from '../prolog/CodeEditor';
import { LessonProgram } from '../prolog/LessonProgram';
import { Notes, Reply } from '../prolog/Playground';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };

/** Prolog is fetched while the card is being read. */
function useProlog(): string {
  const [problem, setProblem] = useState('');
  useEffect(() => { startProlog().catch((e: Error) => setProblem(e.message)); }, []);
  return problem;
}

export function ProgramView({ card, outcome, onAnswer }: Props<ProgramCard>) {
  const [program, setProgram] = useState((card.starter ?? []).join('\n'));
  const [result, setResult] = useState<{ load: LoadResult; problem: string | null } | null>(null);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const starting = useProlog();
  const [problem, setProblem] = useState('');

  async function run() {
    setBusy(true);
    setProblem('');
    try {
      const r = await tryProgram(card, program);
      setResult(r);
      if (r.problem === null) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      // A slip that Prolog itself points out (a missing full stop) isn't a failed try.
      else if (r.problem !== 'load') setMissed(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      {card.given && <><p className="label">Already there</p><Code text={card.given.join('\n')} /></>}
      {!outcome && (
        <>
          <CodeEditor label="Your program" testId="program-input" value={program} onChange={(v) => { setProgram(v); setResult(null); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !program.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Run the tests'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {(problem || starting) && <p className="error small" role="alert">{problem || starting}</p>}
          {result && <Notes load={result.load} />}
          {result?.problem && result.problem !== 'load' && <p className="hint" role="status" data-testid="test-problem"><Rich text={result.problem} /></p>}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Every test passes.'}</p>
          {!gaveUp && <Code text={program.trim()} />}
          {gaveUp ? <Code text={card.solution.join('\n')} /> : program.replace(/\s/g, '') !== card.solution.join('').replace(/\s/g, '') && (
            <details><summary className="small">Another way</summary><Code text={card.solution.join('\n')} /></details>
          )}
        </div>
      )}
    </>
  );
}

export function QueryView({ card, outcome, onAnswer }: Props<QueryCard>) {
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<AskResult | null>(null);
  const [asked, setAsked] = useState('');
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const starting = useProlog();
  const [problem, setProblem] = useState('');

  async function run() {
    if (busy || !question.trim()) return;
    setBusy(true);
    setProblem('');
    try {
      await loadProgram(join(card.program));
      const want = await askProlog(card.answer, 50);
      const got = await askProlog(question, 50);
      setReply(got);
      setAsked(question.trim());
      if (sameReply(got, want, card.about)) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      else if (got.error?.type !== 'syntax') setMissed(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      <Code text={card.program.join('\n')} />
      {!outcome && (
        <>
          <CodeEditor label="Your question" testId="question-input" value={question} onChange={setQuestion} onEnter={() => void run()} />
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !question.trim()} onClick={() => void run()}>{busy ? 'Asking…' : 'Ask'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {(problem || starting) && <p className="error small" role="alert">{problem || starting}</p>}
          {reply && (
            <div className="hint" data-testid="test-problem">
              <p>{reply.error ? 'That question has a problem.' : 'That asks something else. Prolog says:'}</p>
              {reply.error ? <p><Rich text={explain(reply.error)} /></p> : <Reply reply={{ ...reply, answers: reply.answers.slice(0, 8), more: false }} />}
            </div>
          )}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Ask this:' : 'Right.'}</p>
          <p><Code inline text={`?- ${gaveUp ? card.answer : asked.replace(/^\?-\s*|\.$/g, '')}.`} /></p>
          {reply && !gaveUp && <Reply reply={reply} />}
        </div>
      )}
    </>
  );
}

export function PredictView({ card, outcome, onAnswer }: Props<PredictCard>) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      {card.program && <Code text={card.program.join('\n')} />}
      <p className="front small-front" data-testid="card-front"><Code inline text={`?- ${card.ask}.`} /></p>
      <p className="muted small">What does Prolog say?</p>
      <Options
        options={card.choices.map((c) => `\`${c}\``)}
        answer={card.answer}
        picked={picked}
        onPick={(i) => { setPicked(i); onAnswer(i === card.answer ? RIGHT : WRONG); }}
      />
      {outcome && picked !== null && (
        <Verdict right={picked === card.answer}>
          {card.explain && <p><Rich text={card.explain} /></p>}
          <LessonProgram prolog={[]} asks={[{ ask: card.ask, gives: card.choices[card.answer]! }]} program={card.program} />
        </Verdict>
      )}
    </>
  );
}
