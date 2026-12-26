import { useMemo, useState } from 'react';
import type { CourseDef } from '../engine/types';
import { checkQuestions, passes } from '../engine/units';
import { CardView, type Outcome } from './study/CardView';

interface Props {
  course: CourseDef;
  unit: number;
  /** Called when the check is passed and the learner chooses to skip. */
  onSkip: () => Promise<void>;
  onExit: () => void;
}

/** A few questions from one unit. Pass, and the unit's lessons and cards are skipped. */
export function UnitCheck({ course, unit, onSkip, onExit }: Props) {
  const questions = useMemo(() => checkQuestions(course, unit), [course, unit]);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const title = course.units?.find((u) => u.n === unit)?.title;
  const card = questions[at];

  const next = (ok: boolean) => {
    if (ok) setRight(right + 1);
    setOutcome(null);
    setAt(at + 1);
  };

  if (!card) {
    const ok = passes(right, questions.length);
    return (
      <main className="page">
        <section className="panel" aria-label="Check result">
          <h2>{right} of {questions.length} right</h2>
          <p>{ok ? `You know this one. Skip unit ${unit}, ${title}? You can bring it back from the course page at any time.` : 'There’s something new for you in this unit, so it’s worth doing. You can take the check again later.'}</p>
          <div className="actions">
            {ok && <button className="primary" onClick={() => void onSkip()}>Skip unit {unit}</button>}
            <button onClick={onExit}>{ok ? 'Study it anyway' : 'Back to the course'}</button>
          </div>
        </section>
      </main>
    );
  }
  // Answers the app can judge allow either "Again" alone or anything but "Again". The rest are the learner's call.
  const judged = outcome && (outcome.allowed.every((r) => r === 1) ? 'wrong' : !outcome.allowed.includes(1) ? 'right' : 'ask');
  return (
    <main className="page session">
      <p className="session-meta">Unit {unit} check: question {at + 1} of {questions.length}. One slip is fine.</p>
      <CardView key={card.id} card={card} isNew={false} outcome={outcome} onAnswer={setOutcome} />
      <div className="answer-bar">
        {!outcome && <div><button className="link" onClick={() => next(false)}>I don’t know this</button> <button className="link" onClick={onExit}>Leave the check</button></div>}
        {judged && judged !== 'ask' && <div><button className="primary wide" onClick={() => next(judged === 'right')}>Next</button></div>}
        {judged === 'ask' && (
          <div className="ratings n2">
            <button className="rate r1" onClick={() => next(false)}><span>I got it wrong</span></button>
            <button className="rate r3" onClick={() => next(true)}><span>I got it right</span></button>
          </div>
        )}
      </div>
    </main>
  );
}
