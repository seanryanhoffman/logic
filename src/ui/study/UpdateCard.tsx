import { useState } from 'react';
import type { UpdateCard } from '../../engine/types';
import { passage, type UpdateGrade } from '../../lang/lojprob/reader';
import { PlayButtons } from '../audio/Speak';
import { ReadingView, Sum, useLojprob } from '../lojprob/Reading';
import { RIGHT, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

/** Write a change of mind in Lojprob: the app reads it, looks for traps and follows the sum. */
export function UpdateView({ card, outcome, onAnswer }: { card: UpdateCard; outcome: Outcome | null; onAnswer: (o: Outcome) => void }) {
  const { lp, failed } = useLojprob();
  const [value, setValue] = useState('');
  const [grade, setGrade] = useState<UpdateGrade | null>(null);
  const [slips, setSlips] = useState(0);
  const [hint, setHint] = useState(false);
  const check = () => {
    if (!lp || outcome || !value.trim()) return;
    // Each line may be a sentence of its own, with or without «.i».
    const text = value.split('\n').map((l) => l.trim().replace(/^\.?i\s+/i, '').replace(/\s*\.i$/i, '')).filter(Boolean).join(' .i ');
    const g = lp.gradeUpdate(text, card.solution, card.own);
    setGrade(g);
    if (g.verdict === 'right') onAnswer(slips ? { allowed: [1, 2, 3] } : RIGHT);
    else if (g.verdict === 'different') onAnswer({ allowed: [1, 2, 3] });
    else setSlips(slips + 1);
  };
  return (
    <>
      <p className="muted small">Write it in Lojprob, one sentence to a line.</p>
      <p className="front small-front" data-testid="card-front"><Rich text={card.prompt} /></p>
      <label className="logic-input">
        <span>Your passage</span>
        <textarea
          data-testid="update-input" lang="jbo" rows={6} value={value} disabled={outcome !== null} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
          onChange={(e) => { setValue(e.target.value); if (!outcome) setGrade(null); }}
        />
      </label>
      {failed && <p className="error">Lojprob’s parser couldn’t be loaded. It needs a connection the first time.</p>}
      {!lp && !failed && <p className="muted small">Loading Lojprob’s parser…</p>}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {!outcome && grade?.verdict === 'wrong' && (
        <div className="notice small" role="status" data-testid="update-problem">
          {grade.problems.map((p) => <p key={p}><Rich text={p} /></p>)}
          {grade.reading.update && <Sum update={grade.reading.update} />}
        </div>
      )}
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" disabled={!lp || !value.trim()} onClick={check}>Check</button>
          {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGrade(null); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {outcome && (
        <div className={`feedback ${grade?.verdict === 'right' ? 'right' : grade?.verdict === 'different' ? 'close' : 'wrong'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{grade?.verdict === 'right' ? (card.own ? 'It parses, it has no traps, and it adds up.' : 'Right.') : grade?.verdict === 'different' ? 'It adds up, but it isn’t quite this story.' : 'One way to say it:'}</p>
          {grade?.verdict === 'different' && <p className="small">Compare the claims. If a number or a clue differs, rate it Again or Hard.</p>}
          {grade?.reading.update && <Sum update={grade.reading.update} />}
          {!(card.own && grade?.verdict === 'right') && (
            <>
              {grade && <p className="muted small">One way to say it:</p>}
              {card.solution.map((s, i) => <p key={i} className="solution-line"><span className="jbo" lang="jbo">{i > 0 && '.i '}{s}</span> <PlayButtons text={s} slow={false} /></p>)}
              {!grade?.reading.update && lp && <ReadingView reading={lp.read(passage(card.solution))} traps={false} />}
            </>
          )}
        </div>
      )}
    </>
  );
}
