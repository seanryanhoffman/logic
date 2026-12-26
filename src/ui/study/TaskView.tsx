import { useEffect, useRef, useState } from 'react';
import type { TaskCard } from '../../engine/types';
import { SandboxTerminal } from '../../sandbox/SandboxTerminal';
import { resetMachine, useGeneration, useMachine } from '../../sandbox/useMachine';
import { RIGHT, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

/** A sandbox task: do it in the terminal, then Check runs the task's script inside the sandbox. */
export default function TaskView({ card, outcome, onAnswer }: { card: TaskCard; outcome: Outcome | null; onAnswer: (o: Outcome) => void }) {
  const { machine, status } = useMachine();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const setUp = useRef(false);
  const generation = useGeneration();

  // A reset makes any earlier message out of date, from the moment it starts.
  const resetting = status.phase === 'resetting';
  useEffect(() => setMessage(null), [generation, resetting]);

  // Every task starts on a freshly reset machine with its own files in place. Asked for at once, so
  // "ready" can't show before it's done.
  useEffect(() => {
    if (setUp.current) return;
    setUp.current = true;
    void resetMachine(card.setup);
  }, [card.setup]);

  async function check() {
    if (!machine) return;
    setChecking(true);
    setMessage(null);
    try {
      const r = await machine.check(card.check);
      if (r.passed) onAnswer(RIGHT);
      else setMessage(r.output || "Not done yet.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      <SandboxTerminal height={14} onReset={() => card.setup} />
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" disabled={!machine || status.phase !== 'ready' || checking} onClick={() => void check()}>
            {checking ? 'Checking…' : 'Check'}
          </button>
          {card.hint && !showHint && <button type="button" className="link" onClick={() => setShowHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {!outcome && message && <p className="hint" role="status" data-testid="task-message">{message}</p>}
      {showHint && card.hint && !outcome && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Right.'}</p>
          {gaveUp && <pre className="commands">{card.solution.join('\n')}</pre>}
        </div>
      )}
    </>
  );
}
