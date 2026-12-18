import { buildSession } from '../engine/session';
import type { CourseDef, PlacedCard } from '../engine/types';
import type { AppData } from './App';
import type { SessionKind } from './Session';

interface Props {
  data: AppData;
  cards: PlacedCard[];
  courses: CourseDef[];
  onStart: (kind: SessionKind) => void;
  onSettings: () => void;
  onLab: () => void;
}

export function Home({ data, cards, courses, onStart, onSettings, onLab }: Props) {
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

  return (
    <main className="page">
      <header className="top">
        <h1>logic</h1>
        <button className="link" onClick={onSettings}>Settings &amp; backup</button>
      </header>

      <section className="panel" aria-label="Today">
        <h2>Today</h2>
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

      <section className="panel" aria-label="Courses">
        <h2>Courses</h2>
        <ul className="courses">
          {courses.map((c) => {
            const ids = cards.filter((p) => p.courseId === c.id);
            const seen = ids.filter((p) => data.states.has(p.card.id)).length;
            return (
              <li key={c.id}>
                <span>{c.title}</span>
                <span className="muted">{seen} of {ids.length} cards started</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel" aria-label="Tools">
        <h2>Tools</h2>
        <p className="muted">Check a sentence and its truth table, test an argument, or write a proof.</p>
        <button onClick={onLab}>Open the logic lab</button>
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
