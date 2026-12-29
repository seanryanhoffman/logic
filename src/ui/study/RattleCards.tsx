import { useState } from 'react';
import { checkAntt } from '../../antt/client';
import type { PromiseCard, RattleCard, RunsCard, SpotsCard } from '../../engine/types';
import { samePrint } from '../../os/c';
import { judgePromise, topOf, type JudgedPromise } from '../../rattle/promise';
import { judgeSpots, pieces } from '../../rattle/spots';
import { AnttCode, AnttPanel } from '../hol/AnttPanel';
import { CodeEditor } from '../prolog/CodeEditor';
import { CrateParts } from '../rattle/Lesson';
import { paint, RtCode } from '../rattle/RtCode';
import { Runner } from '../rattle/Runner';
import { Options, RIGHT, SELF, Verdict, WRONG } from './CardView';
import { Rich } from './Rich';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';

// The cards of Course 15.

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);

/** Which statements about the answer hold, and the numbers at which the first one that doesn't fails. */
function Judged({ j }: { j: JudgedPromise }) {
  return (
    <div className="hint" role="status" data-testid="test-problem">
      <p><Rich text={j.says!} /></p>
      {j.at && j.at.length > 0 && <p className="small">For example, when {j.at.map((x, i) => <span key={i}>{i > 0 && (i === j.at!.length - 1 ? ' and ' : ', ')}<code>{x.at}</code> is {x.value}</span>)}.</p>}
    </div>
  );
}

export function PromiseView({ card, outcome, onAnswer }: CardProps<PromiseCard>) {
  const [text, setText] = useState(card.start.join('\n'));
  const [j, setJ] = useState<JudgedPromise | null>(null);
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const run = async () => {
    setJ(null);
    const found = await judgePromise(card, text, checkAntt);
    setJ(found);
    if (found.ok) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    // Something that can't be read yet isn't a failed try.
    else if (found.proof && !found.unsure) setMissed(true);
    // What AnTT says about the hidden statements would only confuse.
    return found.proof || !found.run ? null : found.run;
  };
  return (
    <>
      {card.program && <RtCode text={card.program.join('\n')} />}
      <Front text={card.prompt} />
      <ul className="small asks">{card.proofs.map((p, i) => <li key={i}><Rich text={p.claim} /></li>)}</ul>
      {!gaveUp && <AnttPanel given={card.given} skip={topOf(card).length} value={text} onChange={(v) => { setText(v); setJ(null); }} onRun={run} locked={outcome !== null} />}
      {j && !j.ok && !outcome && <Judged j={j} />}
      {!outcome && (
        <div className="actions">
          {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && (
        <Verdict right={!gaveUp}>
          {gaveUp ? <p>One that works:</p> : <p>All of it is proved. The app’s own answer:</p>}
          <AnttCode text={card.solution.join('\n')} />
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function SpotsView({ card, outcome, onAnswer }: CardProps<SpotsCard>) {
  const [picked, setPicked] = useState<number[]>([]);
  const t = useTries(onAnswer);
  const one = card.right.length === 1;
  const tap = (n: number) => { t.clear(); setPicked(one ? [n] : picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n]); };
  return (
    <>
      <Front text={card.prompt} />
      <pre className="commands source py spots">
        {pieces(card.crate.program).map((p, i) => {
          if (p.spot === undefined) return <span key={i}>{paint(p.text)}</span>;
          const n = p.spot;
          const on = picked.includes(n);
          const state = outcome ? (card.right.includes(n) ? ' right' : on ? ' wrong' : ' dim') : on ? ' on' : '';
          return <button key={i} type="button" className={`spot${state}`} data-spot={n} aria-pressed={on} disabled={outcome !== null} onClick={() => tap(n)}>{p.text}</button>;
        })}
      </pre>
      <CrateParts crate={card.crate} />
      {!outcome && <Actions t={t} disabled={!picked.length} onCheck={() => t.check(judgeSpots(card, picked))} />}
      {outcome && <Verdict right={!t.gaveUp}><Explain text={card.explain} /></Verdict>}
    </>
  );
}

const short = (s: string) => /^[^\n]{1,24}$/.test(s) || s.includes('\n');
export function RunsView({ card, outcome, onAnswer }: CardProps<RunsCard>) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === null ? samePrint(typed, card.answer) : card.choices![picked] === card.answer;
  return (
    <>
      <RtCode text={card.crate.program.join('\n')} />
      <CrateParts crate={card.crate} />
      <Front text={card.prompt ?? 'What does this print?'} />
      {card.choices ? (
        <Options options={card.choices.map((c) => (short(c) ? `\`${c.replace(/\n/g, ' ⏎ ')}\`` : c))} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices![i] === card.answer ? RIGHT : WRONG); }} />
      ) : !outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <label className="logic-input">
            <span>Exactly what stands on the screen</span>
            <textarea className="source" data-testid="output-input" value={typed} rows={Math.max(1, Math.min(8, typed.split('\n').length))} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!card.answer.includes('\n') && !e.shiftKey))) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          </label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {picked === null && !right && <><p className="label">You wrote</p><pre className="py-screen quiet">{typed}</pre><p className="label">It prints</p></>}
          {picked === null && <pre className="py-screen">{card.answer}</pre>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

/** A program that only Rattle itself can judge. Without a runner, the learner compares and rates. */
export function RattleView({ card, outcome, onAnswer }: CardProps<RattleCard>) {
  const [text, setText] = useState(card.start.join('\n'));
  const [compare, setCompare] = useState(false);
  const [hint, setHint] = useState(false);
  const [missed, setMissed] = useState(false);
  const [byRunner, setByRunner] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const crate = { ...card.crate, program: [...text.split('\n'), ...(card.after ?? [])] };
  const lost = (card.keep ?? []).find((k) => !text.split('\n').some((l) => l.trim() === k.trim()));
  return (
    <>
      <Front text={card.prompt} />
      {!outcome && <CodeEditor lang="rattle" label="Your Rattle" testId="rattle-input" value={text} onChange={setText} minRows={6} />}
      {outcome && !gaveUp && <><p className="label">Yours</p><RtCode text={text} /></>}
      {card.after && <><p className="muted small">Below it stands:</p><RtCode text={card.after.join('\n')} /></>}
      <CrateParts crate={crate} />
      {!outcome && (
        <>
          {lost && <p className="hint">This line has to stay as it is: <code>{lost.trim()}</code></p>}
          <Runner crate={crate} prints={card.prints} disabled={!!lost} onVerdict={(ok) => { if (ok) { setByRunner(true); onAnswer(missed ? AFTER_A_MISS : RIGHT); } else setMissed(true); }} />
          <div className="actions">
            <button type="button" disabled={!!lost || text === card.start.join('\n')} onClick={() => { setCompare(true); onAnswer(SELF); }}>Compare it myself</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
        </>
      )}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && (() => {
        const body = (
          <>
            <p className="label">{byRunner ? 'The app’s own answer' : 'One that Rattle builds and proves'}</p>
            <RtCode text={card.solution.join('\n')} />
            <p className="label">It prints</p>
            <pre className="py-screen">{card.prints}</pre>
            {compare && <><p>Yours is right if:</p><ul className="small">{card.look.map((l, i) => <li key={i}><Rich text={l} /></li>)}</ul></>}
            <Explain text={card.explain} />
          </>
        );
        return compare ? <div className="answer" data-testid="card-back">{body}</div> : <Verdict right={!gaveUp}>{body}</Verdict>;
      })()}
    </>
  );
}
