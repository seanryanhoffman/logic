import { useMemo, useState } from 'react';
import type { PageCard, PageFiles } from '../../engine/types';
import type { JsError } from '../../js/engine';
import { tryPage } from '../../js/pageClient';
import { scriptProblem } from '../../js/page';
import { JsNote } from '../js/JsPlayground';
import { pageOf } from '../js/LessonPage';
import { PageEditor, PART_NAMES } from '../js/PageEditor';
import { PageFrame } from '../js/PageFrame';
import { WebCode } from '../js/Code';
import { Files } from '../python/PyCode';
import { RIGHT, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props {
  card: PageCard;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };

export function PageView({ card, outcome, onAnswer }: Props) {
  const first = useMemo(() => pageOf(card, card.files), [card]);
  const solved = useMemo(() => ({ ...first, ...pageOf(card.solution, card.files) }), [card, first]);
  const [page, setPage] = useState<PageFiles>(first);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ that?: string; text?: string; error?: JsError } | null>(null);
  async function run() {
    const slip = scriptProblem(page.js);
    if (slip) return setProblem({ error: slip });
    setBusy(true);
    const p = await tryPage(card, page);
    setBusy(false);
    setProblem(p);
    if (!p) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    else setMissed(true);
  }
  const answer = gaveUp ? solved : page;
  const differs = card.edit.some((k) => (page[k] ?? '').replace(/\s/g, '') !== (solved[k] ?? '').replace(/\s/g, ''));
  const parts = (p: PageFiles) => card.edit.map((k) => <div key={k}>{card.edit.length > 1 && <p className="label">{PART_NAMES[k]}</p>}<WebCode lang={k} text={(p[k] ?? '').trimEnd()} /></div>);
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      <Files files={card.files} />
      {!outcome && (
        <>
          {card.goal && <PageFrame page={solved} label="It should look like this" silent />}
          <PageEditor page={page} edit={card.edit} onChange={(p) => { setPage(p); setProblem(null); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={() => void run()}>{busy ? 'Trying it…' : 'Check the page'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {problem && (
            <div className="py-problem hint" role="status" data-testid="test-problem">
              {problem.that && <p>Not yet: <Rich text={problem.that} /></p>}
              {problem.text && <p><Rich text={problem.text} /></p>}
              {problem.error && <JsNote error={problem.error} program={page.js} />}
            </div>
          )}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'The page does all of it.'}</p>
          {parts(answer)}
          <PageFrame page={answer} />
          {!gaveUp && differs && <details><summary className="small">Another way</summary>{parts(solved)}</details>}
        </div>
      )}
    </>
  );
}
