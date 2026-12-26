import { useState } from 'react';
import type { GrowthCard, TapCard } from '../../engine/types';
import { BoardView } from '../algo/Board';
import { PyCode } from '../python/PyCode';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> { card: C; outcome: Outcome | null; onAnswer: (o: Outcome) => void }

/** What's written on a part of the drawing, for naming it in words. */
function nameIn(card: TapCard, id: string): string {
  const b = card.board;
  if ('row' in b) return (card.state?.row ?? b.row)[Number(id)]!;
  if ('cells' in b) return (card.state?.cells ?? b.cells)[Number(id.split(',')[0])]![Number(id.split(',')[1])] || id;
  if ('tree' in b) {
    const find = (n: typeof b.tree): string | undefined => (n.id === id ? n.t ?? n.id : (n.kids ?? []).map((k) => k && find(k)).find(Boolean) || undefined);
    return find(card.state?.tree ?? b.tree) ?? id;
  }
  return id;
}

/** Do the algorithm by hand: tap things in the order it would touch them. */
export function TapView({ card, outcome, onAnswer }: Props<TapCard>) {
  const [picked, setPicked] = useState<string[]>([]);
  const want = card.answers[0]!.length;
  const right = card.answers.some((a) => a.every((x, i) => x === picked[i]));
  // The answer that agrees with the learner's the longest.
  const shared = (a: string[]) => { const i = a.findIndex((x, k) => x !== picked[k]); return i < 0 ? a.length : i; };
  const best = [...card.answers].sort((a, b) => shared(b) - shared(a))[0]!;
  // Each thing can be tapped once, unless the answer comes back to something.
  const again = card.answers.some((a) => new Set(a).size < a.length);
  const tap = (id: string) => {
    if (!again && picked.includes(id)) setPicked(picked.filter((x) => x !== id));
    else if (want === 1) setPicked([id]);
    else if (picked.length < want) setPicked([...picked, id]);
  };
  const names = (ids: string[]) => ids.map((x) => nameIn(card, x)).join(', ');
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      {card.program && <PyCode text={card.program.join('\n')} />}
      <BoardView board={card.board} state={card.state} picked={outcome ? best : picked} onTap={outcome ? undefined : tap} />
      {!outcome && (
        <>
          <p className="muted small" role="status">{picked.length} of {want} tapped{picked.length > 0 && `: ${names(picked)}`}</p>
          <div className="actions">
            <button type="button" className="primary" disabled={picked.length !== want} onClick={() => onAnswer(right ? RIGHT : WRONG)}>Check</button>
            {picked.length > 0 && <button type="button" className="link" onClick={() => setPicked(picked.slice(0, -1))}>Undo</button>}
          </div>
        </>
      )}
      {outcome && (
        <Verdict right={right}>
          {!right && picked.length > 0 && <p className="small">You tapped {names(picked)}.</p>}
          {!right && <p>{want === 1 ? 'It’s' : 'The order is'} {names(best)}.</p>}
          {right && card.answers.length > 1 && <p className="small">There are {card.answers.length} right orders; this is one.</p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

const SAID: Record<string, string> = {
  '1': 'Not at all: the same work for any n', 'log n': 'One more step each time n doubles', n: 'Twice the n, twice the work', 'n log n': 'A little more than n', 'n²': 'Twice the n, four times the work', 'n³': 'Twice the n, eight times the work', '2ⁿ': 'One more n, twice the work',
};

/** How does the work grow? The steps the program really takes come after the answer. */
export function GrowthView({ card, outcome, onAnswer }: Props<GrowthCard>) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      <p className="front small-front" data-testid="card-front">{card.prompt ? <Rich text={card.prompt} /> : 'How does the work grow?'}</p>
      <PyCode text={card.program.join('\n')} />
      <p className="muted small"><PyCode inline text={card.call} />, where n is <Rich text={card.size} />.</p>
      <Options options={card.choices.map((g) => `*${g}*  ${SAID[g]}`)} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices[i] === card.answer ? RIGHT : WRONG); }} />
      {outcome && (
        <Verdict right={picked !== null && card.choices[picked] === card.answer}>
          <Measured rows={card.measured} />
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function Measured({ rows }: { rows: [number, number][] }) {
  const most = Math.max(...rows.map(([, s]) => s), 1);
  return (
    <table className="measured" data-testid="measured">
      <thead><tr><th>n</th><th>Steps the app counted</th></tr></thead>
      <tbody>{rows.map(([n, s]) => <tr key={n}><td>{n.toLocaleString('en')}</td><td><span className="measure" aria-hidden="true"><span style={{ width: `${(s / most) * 100}%` }} /></span>{s.toLocaleString('en')}</td></tr>)}</tbody>
    </table>
  );
}

