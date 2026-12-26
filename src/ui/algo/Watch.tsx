import { useState } from 'react';
import type { Board, BoardState } from '../../algo/board';
import { Rich } from '../study/Rich';
import { BoardView } from './Board';

/** An algorithm at work, one step at a time. */
export function Watch({ board, states }: { board: Board; states: BoardState[] }) {
  const [at, setAt] = useState(0);
  const last = states.length - 1;
  const s = states[at]!;
  const go = (n: number) => setAt(Math.max(0, Math.min(last, n)));
  return (
    <div
      className="watch" data-testid="watch" role="group" aria-label="Step through it"
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1); }}
    >
      <BoardView board={board} state={s} />
      {/* Every sentence takes its room, so the buttons stay put under the thumb. */}
      <div className="watch-says">{states.map((x, i) => <p key={i} className={i === at ? '' : 'away'} aria-hidden={i !== at} data-testid={i === at ? 'watch-says' : undefined}><Rich text={x.say ?? ''} /></p>)}</div>
      <div className="watch-steps">
        <button type="button" disabled={at === 0} onClick={() => go(at - 1)}>Back</button>
        <span className="muted small" aria-live="polite">{at + 1} of {states.length}</span>
        <button type="button" className="primary" onClick={() => (at === last ? go(0) : go(at + 1))}>{at === last ? 'Start again' : 'Next'}</button>
      </div>
    </div>
  );
}
