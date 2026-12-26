import { useEffect, useMemo, useState } from 'react';
import type { ArrangeCard, CodeCard, OutputCard } from '../../engine/types';
import { startJs, tryJs, type Tried as JsTried } from '../../js/client';
import { sameOutput as sameJsOutput } from '../../js/explain';
import { startPython, tryPython, type Tried as PyTried } from '../../python/client';
import { sameOutput } from '../../python/explain';
import { Code } from '../js/Code';
import { JsScreen } from '../js/JsPlayground';
import { LessonJs } from '../js/LessonJs';
import { CodeEditor } from '../prolog/CodeEditor';
import { LessonPython } from '../python/LessonPython';
import { Files, Given } from '../python/PyCode';
import { Screen } from '../python/PyPlayground';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

// Programs in Python, or in JavaScript where a card says so.

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };
const SLIPS = ['SyntaxError', 'IndentationError', 'TabError'];

type Tried = { js: JsTried } | { py: PyTried };
const problemOf = (t: Tried) => ('js' in t ? t.js : t.py).problem;

/** Runs a card's tests on a program, and keeps what came of it. The language is fetched while the card is being read. */
function useTests(card: CodeCard | ArrangeCard, onAnswer: (o: Outcome) => void) {
  const [tried, setTried] = useState<Tried | null>(null);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const js = card.lang === 'js';
  useEffect(() => { (js ? startJs : startPython)().catch((e: Error) => setProblem(e.message)); }, [js]);
  async function run(program: string) {
    setBusy(true);
    setProblem('');
    try {
      const r: Tried = js ? { js: await tryJs(card, program) } : { py: await tryPython(card, program) };
      const slip = SLIPS.includes(('js' in r ? r.js : r.py).result?.error?.type ?? '');
      setTried(r);
      if (problemOf(r) === null) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      // A slip that the language itself points out (a missing bracket) isn't a failed try, except where only the order is asked.
      else if (card.kind === 'arrange' || !slip) setMissed(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return { tried, clear: () => setTried(null), busy, problem, run };
}

function Problem({ tried, program }: { tried: Tried | null; program: string }) {
  const problem = tried && problemOf(tried);
  if (!problem) return null;
  if (problem === 'error') return 'js' in tried ? <JsScreen result={tried.js.result!} program={program} /> : <Screen result={tried.py.result!} />;
  return <p className="hint py-problem" role="status" data-testid="test-problem"><Rich text={problem} /></p>;
}

const same = (a: string, b: string[]) => a.replace(/\s/g, '') === b.join('').replace(/\s/g, '');

export function CodeView({ card, outcome, onAnswer }: Props<CodeCard>) {
  const signs = useMemo(() => [...new Set(`${card.prompt} ${card.solution.join(' ')}`.match(/[¬∧∨→↔⊥–]/g))], [card]);
  const [program, setProgram] = useState((card.starter ?? []).join('\n'));
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const { tried, clear, busy, problem, run } = useTests(card, onAnswer);
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      <Files files={card.files} />
      <Given lines={card.given} lang={card.lang} file={'file' in card ? card.file : undefined} />
      {!outcome && (
        <>
          <CodeEditor lang={card.lang ?? 'python'} label={'file' in card && card.file ? `Your file ${card.file}` : 'Your program'} testId="program-input" signs={signs} value={program} onChange={(v) => { setProgram(v); clear(); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !program.trim()} onClick={() => void run(program)}>{busy ? 'Running…' : 'Run the tests'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {problem && <p className="error small" role="alert">{problem}</p>}
          <Problem tried={tried} program={program} />
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Every test passes.'}</p>
          <Code lang={card.lang} text={gaveUp ? card.solution.join('\n') : program.trimEnd()} />
          {!gaveUp && !same(program, card.solution) && <details><summary className="small">Another way</summary><Code lang={card.lang} text={card.solution.join('\n')} /></details>}
        </div>
      )}
    </>
  );
}

export function OutputView({ card, outcome, onAnswer }: Props<OutputCard>) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === null ? (card.lang ? sameJsOutput : sameOutput)(typed, card.answer) : card.choices![picked] === card.answer;
  const lines = card.answer.split('\n').length;
  return (
    <>
      <Files files={card.files} />
      <Code lang={card.lang} text={card.program.join('\n')} />
      <p className="front small-front" data-testid="card-front">
        {card.ask === undefined ? 'What does this print?' : <>What does <Code lang={card.lang} inline text={card.ask} /> give?</>}
      </p>
      {card.input && <p className="muted small">Typed when it asks: <code className="source">{card.input.join(' ⏎ ')}</code></p>}
      {card.choices ? (
        <Options options={card.choices.map((c) => `\`${c}\``)} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices![i] === card.answer ? RIGHT : WRONG); }} />
      ) : !outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <label className="logic-input">
            <span>{card.lang ? 'As it’s shown' : 'Exactly as Python shows it'}</span>
            <textarea
              className="source" data-testid="output-input" value={typed} rows={Math.max(1, Math.min(8, typed.split('\n').length))}
              autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (lines === 1 && !e.shiftKey))) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            />
          </label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {picked === null && !right && <><p className="label">You wrote</p><pre className="py-screen quiet">{typed}</pre><p className="label">It gives</p></>}
          {picked === null && <pre className="py-screen">{card.answer}</pre>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          {card.lang
            ? <LessonJs js={[]} asks={card.ask === undefined ? [] : [{ ask: card.ask, gives: card.answer }]} program={card.program} files={card.files} />
            : <LessonPython python={[]} asks={card.ask === undefined ? [] : [{ ask: card.ask, gives: card.answer }]} program={card.program} input={card.input} files={card.files} />}
        </Verdict>
      )}
    </>
  );
}

/** The same shuffle each time a card is shown would give its order away, so it's by chance. */
function shuffled(card: ArrangeCard): string[] {
  const xs = [...card.lines, ...(card.extra ?? [])];
  for (let tries = 0; tries < 20; tries++) {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    }
    if (xs.some((x, i) => x !== card.lines[i])) break;
  }
  return xs;
}

export function ArrangeView({ card, outcome, onAnswer }: Props<ArrangeCard>) {
  const pool = useMemo(() => shuffled(card), [card]);
  /** Places in `pool`, in the order chosen. */
  const [chosen, setChosen] = useState<number[]>([]);
  const [gaveUp, setGaveUp] = useState(false);
  const { tried, clear, busy, problem, run } = useTests(card, onAnswer);
  const program = chosen.map((i) => pool[i]!).join('\n');
  const move = (next: number[]) => { setChosen(next); clear(); };
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      <Files files={card.files} />
      <Given lines={card.given} lang={card.lang} />
      {!outcome && (
        <>
          <p className="muted small">Tap lines in the order they should run; tap one in the program to take it out.{card.extra && ' Some lines don’t belong.'}</p>
          <p className="label">Your program</p>
          <ol className="lines" data-testid="arranged">{chosen.map((i) => <li key={i}><button type="button" onClick={() => move(chosen.filter((x) => x !== i))}>{pool[i]}</button></li>)}</ol>
          <p className="label">Lines left</p>
          <ul className="lines pool" data-testid="pool">{pool.map((l, i) => !chosen.includes(i) && <li key={i}><button type="button" onClick={() => move([...chosen, i])}>{l}</button></li>)}</ul>
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !chosen.length} onClick={() => void run(program)}>{busy ? 'Running…' : 'Run the tests'}</button>
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {problem && <p className="error small" role="alert">{problem}</p>}
          <Problem tried={tried} program={program} />
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one order that works:' : 'Every test passes.'}</p>
          <Code lang={card.lang} text={gaveUp ? card.lines.join('\n') : program} />
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}
