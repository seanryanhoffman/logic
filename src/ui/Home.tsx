import { buildSession } from '../engine/session';
import { COURSE, forecasts, FROM_UNIT } from '../engine/calibration';
import { sameDay, unitReached } from '../engine/practice';
import type { CourseDef, PlacedCard } from '../engine/types';
import type { AppData } from './App';
import { practiceFor, type PracticeName } from './practice/Practice';
import type { SessionKind } from './Session';

interface Props {
  data: AppData;
  cards: PlacedCard[];
  courses: CourseDef[];
  onStart: (kind: SessionKind) => void;
  onCourse: (id: string) => void;
  onPractice: (id: string, practice: PracticeName) => void;
}

export function Home({ data, cards, courses, onStart, onCourse, onPractice }: Props) {
  const now = new Date();
  const plan = buildSession({
    cards,
    states: data.states,
    records: data.records,
    now,
    newCardsPerDay: data.settings.newCardsPerDay,
    budgetMinutes: data.settings.sessionMinutes,
  });
  const nothing = plan.dueCount === 0 && plan.newAvailableToday === 0;
  const next = nothing ? nextDue(data, now) : null;
  // Two short things to do outside the session, once a course that has them is under way.
  const speaking = courses.find((c) => c.decks.some((d) => d.cards.some((k) => data.states.has(k.id))) && practiceFor(c, data).includes('line'));
  const wroteToday = data.practice.some((p) => p.kind === 'journal' && sameDay(p.at, now));
  // Once the lessons on certainty have begun, a few claims a day, and forecasts whose day has come.
  const chances = courses.find((c) => c.id === COURSE);
  const judging = chances && unitReached(chances, data.states) >= FROM_UNIT;
  const weighed = data.practice.some((p) => (p.kind === 'claim' || p.kind === 'range') && sameDay(p.at, now));
  const toSettle = forecasts(data.practice).filter((f) => f.came === undefined && f.due <= now.getTime()).length;

  return (
    <main className="page">
      <h1>Today</h1>
      <p className="lede">{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>

      <section className="panel" aria-label="Today's session">
        <h2>Your session</h2>
        <p className="today-counts">
          <span><strong data-testid="due-count">{plan.dueCount}</strong> due</span>
          <span><strong data-testid="new-count">{plan.newAvailableToday}</strong> new</span>
        </p>
        {nothing ? (
          <p className="muted">
            Nothing to review right now.{next ? ` The next card is due ${next}.` : ''} New material arrives with each course.
          </p>
        ) : (
          <div className="actions">
            <button className="primary" onClick={() => onStart('hour')}>
              Start today's session ({data.settings.sessionMinutes} min)
            </button>
            {plan.dueCount > 0 && (
              <button onClick={() => onStart('quick')}>Quick review (due cards only)</button>
            )}
          </div>
        )}
      </section>

      {speaking && (
        <section className="panel" aria-label="Short practice">
          <h2>Short practice</h2>
          <p className="muted">{wroteToday ? 'You’ve written your line for today.' : `A line of ${speaking.title}, or a minute of speed. Neither changes your reviews.`}</p>
          <div className="actions">
            <button onClick={() => onPractice(speaking.id, 'line')}>{wroteToday ? 'Write another line' : 'Write today’s line'}</button>
            <button onClick={() => onPractice(speaking.id, 'drill')}>One-minute drill</button>
          </div>
        </section>
      )}

      {(judging || toSettle > 0) && (
        <section className="panel" aria-label="How sure are you?">
          <h2>How sure are you?</h2>
          <p className="muted">{toSettle > 0 ? `${toSettle === 1 ? 'A forecast of yours has' : `${toSettle} of your forecasts have`} come due. How did it go?` : weighed ? 'You’ve weighed some claims today.' : 'Weigh five claims, or guess three ranges. It doesn’t change your reviews.'}</p>
          <div className="actions">
            {toSettle > 0 && <button onClick={() => onPractice(COURSE, 'forecasts')}>Settle {toSettle === 1 ? 'it' : 'them'}</button>}
            {judging && <button onClick={() => onPractice(COURSE, 'sure')}>{weighed ? 'Weigh some more' : 'Weigh some claims'}</button>}
          </div>
        </section>
      )}

      <section className="panel" aria-label="Courses">
        <h2>Courses</h2>
        <ul className="courses">
          {courses.map((c) => {
            const ids = cards.filter((p) => p.courseId === c.id);
            const seen = ids.filter((p) => data.states.has(p.card.id)).length;
            return (
              <li key={c.id}>
                <button className="course-link" onClick={() => onCourse(c.id)}>
                  <span>{c.title}</span>
                  <span className="muted">{seen} of {ids.length} cards started</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="muted small">{data.records.length} reviews recorded on this device.</p>
    </main>
  );
}

function nextDue(data: AppData, now: Date): string | null {
  let soonest: Date | null = null;
  for (const s of data.states.values()) if (!soonest || s.dueAt < soonest) soonest = s.dueAt;
  if (!soonest) return null;
  const sameDay = soonest.toDateString() === now.toDateString();
  return sameDay
    ? `at ${soonest.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : `on ${soonest.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`;
}
