import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { previewDue, SCHEDULER_ID } from '../engine/scheduler';
import { buildSession, REQUEUE_WINDOW_MS, type SessionItem } from '../engine/session';
import { TopBar } from './TopBar';
import { formatInterval } from '../engine/time';
import type { PlacedCard, Rating, ReviewRecord } from '../engine/types';
import type { AppData } from './App';

export type SessionKind = 'hour' | 'quick';

interface Props {
  kind: SessionKind;
  data: AppData;
  cards: PlacedCard[];
  onReview: (r: ReviewRecord) => Promise<void>;
  onExit: () => void;
}

const QUICK_MINUTES = 10;
const EXTRA_BLOCK_MINUTES = 25;
const MAX_ANSWER_MS = 120_000;
const RATINGS: { rating: Rating; label: string; key: string }[] = [
  { rating: 1, label: 'Again', key: '1' },
  { rating: 2, label: 'Hard', key: '2' },
  { rating: 3, label: 'Good', key: '3' },
  { rating: 4, label: 'Easy', key: '4' },
];

export function Session({ kind, data, cards, onReview, onExit }: Props) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.card.id, c])), [cards]);
  const [budgetMinutes, setBudgetMinutes] = useState(kind === 'quick' ? QUICK_MINUTES : data.settings.sessionMinutes);
  const [queue, setQueue] = useState<SessionItem[]>(() => plan(kind === 'quick', budgetMinutes, new Set()));
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [breakShown, setBreakShown] = useState<'no' | 'showing' | 'dismissed'>('no');
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const [now, setNow] = useState(Date.now());

  function plan(dueOnly: boolean, minutes: number, exclude: ReadonlySet<string>): SessionItem[] {
    return buildSession({
      cards,
      states: data.states,
      records: data.records,
      now: new Date(),
      newCardsPerDay: data.settings.newCardsPerDay,
      budgetMinutes: minutes,
      dueOnly,
      exclude,
    }).items;
  }

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const elapsedMin = (now - startedAt.current) / 60000;
  const outOfTime = elapsedMin >= budgetMinutes;
  const current = !outOfTime ? queue[0] : undefined;
  const placed = current ? byId.get(current.cardId) : undefined;

  useEffect(() => {
    if (kind === 'hour' && breakShown === 'no' && elapsedMin >= data.settings.sessionMinutes / 2) setBreakShown('showing');
  }, [elapsedMin, kind, breakShown, data.settings.sessionMinutes]);

  useEffect(() => {
    shownAt.current = Date.now();
    setRevealed(false);
  }, [current?.cardId, done]);

  const preview = useMemo(
    () => (placed && revealed ? previewDue(data.scheduler, data.states.get(placed.card.id), new Date()) : null),
    [placed, revealed, data.scheduler, data.states],
  );

  const rate = useCallback(
    async (rating: Rating) => {
      if (!placed) return;
      const at = Date.now();
      const r: ReviewRecord = {
        id: crypto.randomUUID(),
        cardId: placed.card.id,
        rating,
        reviewedAt: at,
        durationMs: Math.min(at - shownAt.current, MAX_ANSWER_MS),
        deviceId: data.settings.deviceId,
        scheduler: SCHEDULER_ID,
      };
      await onReview(r);
      const nextDue = preview?.[rating];
      setQueue((q) => {
        const rest = q.slice(1);
        // A card you just struggled with comes back later in this session if it's due again soon.
        if (nextDue && nextDue.getTime() - at <= REQUEUE_WINDOW_MS) rest.push({ cardId: placed.card.id, isNew: false });
        return rest;
      });
      setDone((n) => n + 1);
      setNow(Date.now());
    },
    [placed, preview, data.settings.deviceId, onReview],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!placed) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed) {
        const hit = RATINGS.find((x) => x.key === e.key);
        if (hit) void rate(hit.rating);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placed, revealed, rate]);

  function keepGoing() {
    const minutes = Math.ceil(elapsedMin) + EXTRA_BLOCK_MINUTES;
    setBudgetMinutes(minutes);
    setQueue((q) => [...q, ...plan(false, EXTRA_BLOCK_MINUTES, new Set(q.map((i) => i.cardId)))]);
    setNow(Date.now());
  }

  if (!placed) {
    const more = plan(false, EXTRA_BLOCK_MINUTES, new Set(queue.map((i) => i.cardId))).length + queue.length > 0;
    return (
      <>
      <TopBar right={<button className="link" onClick={onExit}>Back to Today</button>} />
      <main className="page">
        <section className="panel" aria-label="Session finished">
          <h2>{done === 0 ? 'Nothing to study right now' : 'Session done'}</h2>
          <p>
            {done} {done === 1 ? 'card' : 'cards'} reviewed in {Math.max(1, Math.round(elapsedMin))} min.
          </p>
          {kind === 'hour' && more ? (
            <p className="muted">
              Keep going adds a {EXTRA_BLOCK_MINUTES}-minute block. Take a short break first if you've been studying a while.
            </p>
          ) : (
            <p className="muted">Everything due is done. Lessons, reading and projects for extra time arrive with each course.</p>
          )}
          <div className="actions">
            {kind === 'hour' && more && (
              <button className="primary" onClick={keepGoing}>Keep going ({EXTRA_BLOCK_MINUTES} min)</button>
            )}
            <button onClick={onExit}>Back to Today</button>
          </div>
        </section>
      </main>
      </>
    );
  }

  const { card } = placed;
  return (
    <>
    <TopBar right={<button className="link" onClick={onExit}>End session</button>} />
    <main className="page session">
      <p className="session-meta" aria-label="Progress">
        {done} done · {queue.length} left · {Math.floor(elapsedMin)} of {budgetMinutes} min
      </p>
      <div className="timebar" aria-hidden="true">
        <div style={{ width: `${Math.min(100, (elapsedMin / budgetMinutes) * 100)}%` }} />
      </div>

      {breakShown === 'showing' && (
        <p className="notice">
          Halfway there. A short break now helps you focus for the second half.{' '}
          <button className="link" onClick={() => setBreakShown('dismissed')}>OK</button>
        </p>
      )}

      <article className="card" aria-live="polite">
        {current?.isNew && <p className="tag">New</p>}
        <p className="front" data-testid="card-front">{card.front}</p>
        {revealed && (
          <>
            <hr />
            <p className="back" data-testid="card-back">{card.back}</p>
            {card.notes && <p className="notes">{card.notes}</p>}
          </>
        )}
      </article>

      <div className="answer-bar">
        {!revealed ? (
          <button className="primary wide" onClick={() => setRevealed(true)}>Show answer</button>
        ) : (
          <div className="ratings">
            {RATINGS.map(({ rating, label }) => (
              <button key={rating} className={`rate r${rating}`} onClick={() => void rate(rating)}>
                <span>{label}</span>
                {preview && <small>{formatInterval(new Date(), preview[rating])}</small>}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
    </>
  );
}
