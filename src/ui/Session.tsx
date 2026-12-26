import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { asksSure, COURSE, sureOf } from '../engine/calibration';
import { unitReached, type Practised } from '../engine/practice';
import { previewDue, SCHEDULER_ID } from '../engine/scheduler';
import { buildSession, REQUEUE_WINDOW_MS, type SessionItem } from '../engine/session';
import { TopBar } from './TopBar';
import { formatInterval } from '../engine/time';
import type { CardKind, CourseDef, PlacedCard, Rating, ReviewRecord } from '../engine/types';
import { CardView, isRecall, SELF, type Outcome } from './study/CardView';
import { LessonView } from './study/LessonView';
import type { AppData } from './App';

export type SessionKind = 'hour' | 'quick';

interface Props {
  kind: SessionKind;
  data: AppData;
  cards: PlacedCard[];
  courses: CourseDef[];
  onReview: (r: ReviewRecord) => Promise<void>;
  onPractised: (p: Practised) => Promise<void>;
  onExit: () => void;
  /** Leaves the session for a unit's skip-ahead check. */
  onCheck: (courseId: string, unit: number) => void;
}

const QUICK_MINUTES = 10;
const EXTRA_BLOCK_MINUTES = 25;
const MAX_ANSWER_MS = 120_000;
const SURE_STEPS = [0.1, 0.3, 0.5, 0.7, 0.9, 0.99];
const RATINGS: { rating: Rating; label: string; key: string }[] = [
  { rating: 1, label: 'Again', key: '1' },
  { rating: 2, label: 'Hard', key: '2' },
  { rating: 3, label: 'Good', key: '3' },
  { rating: 4, label: 'Easy', key: '4' },
];

export function Session({ kind, data, cards, courses, onReview, onPractised, onExit, onCheck }: Props) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.card.id, c])), [cards]);
  const [budgetMinutes, setBudgetMinutes] = useState(kind === 'quick' ? QUICK_MINUTES : data.settings.sessionMinutes);
  const [queue, setQueue] = useState<SessionItem[]>(() => plan(kind === 'quick', budgetMinutes, new Set()));
  const [sure, setSure] = useState<number | null>(null);
  const [lessonsShown, setLessonsShown] = useState<Set<string>>(() => new Set());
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
  // An answer belongs to one showing of one card, so that the next card never sees it, not even for a moment.
  const turn = `${current?.cardId}#${done}`;
  const [answered, setAnswered] = useState<{ turn: string; outcome: Outcome } | null>(null);
  const outcome = answered?.turn === turn ? answered.outcome : null;
  const setOutcome = useCallback((o: Outcome) => setAnswered({ turn, outcome: o }), [turn]);
  const revealed = outcome !== null;

  useEffect(() => {
    if (kind === 'hour' && breakShown === 'no' && elapsedMin >= data.settings.sessionMinutes / 2) setBreakShown('showing');
  }, [elapsedMin, kind, breakShown, data.settings.sessionMinutes]);

  useEffect(() => {
    shownAt.current = Date.now();
    setSure(null);
  }, [current?.cardId, done]);

  // Teach, then mix: a deck's lesson comes before its first new card.
  const deck = placed ? courses.find((c) => c.id === placed.courseId)?.decks.find((d) => d.id === placed.deckId) : undefined;
  const deckKey = placed ? `${placed.courseId}/${placed.deckId}` : '';
  const course = placed ? courses.find((c) => c.id === placed.courseId) : undefined;
  const needsLesson = Boolean(
    current?.isNew && deck?.lesson && !lessonsShown.has(deckKey) && !deck.cards.some((c) => data.states.has(c.id)),
  );

  // The first lesson of a unit nobody has started offers the check that skips it.
  const unit = course?.units?.find((u) => u.n === deck?.unit);
  const offerCheck = needsLesson && unit && !course!.decks.some((d) => d.unit === unit.n && d.cards.some((c) => data.states.has(c.id)));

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
      if (sure !== null) await onPractised(sureOf(placed.card.id, sure, rating > 1));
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
    [placed, preview, sure, data.settings.deviceId, onReview, onPractised],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!placed || needsLesson) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      if (!outcome && isRecall(placed.card) && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setOutcome(SELF);
      } else if (outcome) {
        const hit = RATINGS.find((x) => x.key === e.key && outcome.allowed.includes(x.rating));
        if (hit) void rate(hit.rating);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placed, outcome, rate, needsLesson]);

  // On a few reviews a day, how sure you are comes before the answer. It goes in the practice log only.
  const chances = courses.find((c) => c.id === COURSE);
  const askSure = Boolean(placed && chances && isRecall(placed.card) && asksSure({ practice: data.practice, unit: unitReached(chances, data.states), cardId: placed.card.id, reviewed: data.states.has(placed.card.id), now: new Date() }));

  /** Somewhere quiet or noisy: takes this session's listening or speaking cards out. They stay due for next time. */
  function leaveOut(kinds: CardKind[]) {
    setQueue((q) => q.filter((i) => !kinds.includes(byId.get(i.cardId)!.card.kind)));
  }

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

      {needsLesson && deck ? (
        <>
          <LessonView deck={deck} unitTitle={course?.units?.find((u) => u.n === deck.unit)?.title} />
          <div className="answer-bar">
            <div>
              <button className="primary wide" onClick={() => { setLessonsShown((s) => new Set(s).add(deckKey)); shownAt.current = Date.now(); }}>
                Start practice
              </button>
            </div>
            {offerCheck && (
              <div><button className="link" onClick={() => onCheck(course!.id, unit.n)}>Know “{unit.title}” already? Take a short check to skip it</button></div>
            )}
          </div>
        </>
      ) : (
        <>
          <CardView key={turn} card={card} isNew={Boolean(current?.isNew)} outcome={outcome} onAnswer={setOutcome} />
          <div className="answer-bar">
            {!outcome && isRecall(card) && (
              askSure ? (
                <div className="ask-sure" role="group" aria-label="How sure are you that you know it?">
                  <p className="small">How sure are you that you know it?</p>
                  <div className="sure-steps few">{SURE_STEPS.map((p) => <button key={p} type="button" onClick={() => { setSure(p); setOutcome(SELF); }}>{Math.round(p * 100)}%</button>)}</div>
                  <button type="button" className="link small" onClick={() => setOutcome(SELF)}>Just show the answer</button>
                </div>
              ) : <div><button className="primary wide" onClick={() => setOutcome(SELF)}>Show answer</button></div>
            )}
            {!outcome && (card.kind === 'listen' || card.kind === 'say') && (
              <div><button className="link" onClick={() => leaveOut(card.kind === 'listen' ? ['listen', 'say'] : ['say'])}>
                {card.kind === 'listen' ? 'Can’t listen now' : 'Can’t speak now'}
              </button></div>
            )}
            {outcome && (
              <div className={`ratings n${outcome.allowed.length}`}>
                {RATINGS.filter((r) => outcome.allowed.includes(r.rating)).map(({ rating, label }) => (
                  <button key={rating} className={`rate r${rating}`} onClick={() => void rate(rating)}>
                    <span>{label}</span>
                    {preview && <small>{formatInterval(new Date(), preview[rating])}</small>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </main>
    </>
  );
}
