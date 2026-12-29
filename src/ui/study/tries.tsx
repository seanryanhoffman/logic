import { useState } from 'react';
import type { Judged } from '../../meta/cards';
import { RIGHT, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

export interface CardProps<C> { card: C; outcome: Outcome | null; onAnswer: (o: Outcome) => void }
/** Solved only after a failed try: it counts, but it wasn't easy. */
export const AFTER_A_MISS: Outcome = { allowed: [1, 2] };
export const Front = ({ text }: { text: string }) => <div className="front task-prompt" data-testid="card-front"><Rich text={text} /></div>;

/** What every one of these cards shares: trying, being told what's wrong, a hint, and giving up. */
export function useTries(onAnswer: (o: Outcome) => void) {
  const [found, setFound] = useState<Judged | null>(null);
  const [missed, setMissed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  return {
    gaveUp,
    clear: () => setFound(null),
    miss: () => setMissed(true),
    check: (j: Judged) => {
      setFound(j);
      if (j.ok) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      // What can't be read yet isn't a failed try.
      else if (j.ok === false) setMissed(true);
    },
    giveUp: () => { setGaveUp(true); onAnswer(WRONG); },
    says: found && !found.ok ? found.says : null,
  };
}

export function Actions({ t, onCheck, label = 'Check', hint, disabled }: { t: ReturnType<typeof useTries>; onCheck?: () => void; label?: string; hint?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="actions">
        {onCheck && <button type="button" className="primary" disabled={disabled} onClick={onCheck}>{label}</button>}
        {hint && !open && <button type="button" className="link" onClick={() => setOpen(true)}>Hint</button>}
        <button type="button" className="link" onClick={t.giveUp}>Show the answer</button>
      </div>
      {t.says && <p className="hint" role="status" data-testid="test-problem">{t.says.includes('`') ? <Rich text={t.says} /> : t.says}</p>}
      {open && hint && <p className="hint"><Rich text={hint} /></p>}
    </>
  );
}
