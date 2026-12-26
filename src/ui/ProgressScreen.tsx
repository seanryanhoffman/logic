import { computeProgress } from '../engine/progress';
import type { CourseDef } from '../engine/types';
import type { AppData } from './App';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const day = (d: Date) => d.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });

/** What you know and how fast the courses are moving. No streaks, by design. */
export function ProgressScreen({ data, courses }: { data: AppData; courses: CourseDef[] }) {
  const p = computeProgress({ courses, records: data.records, practice: data.practice, states: data.states, now: new Date(), newCardsPerDay: data.settings.newCardsPerDay });
  const perDay = p.pace.perDay < 10 ? p.pace.perDay.toFixed(1).replace(/\.0$/, '') : String(Math.round(p.pace.perDay));
  return (
    <main className="page">
      <h1>Progress</h1>
      <p className="lede">What you know, worked out from every answer you've given.</p>

      <section className="stats" aria-label="Summary">
        <div className="stat">
          <span className="stat-n" data-testid="retention">{p.retention ? pct(p.retention.rate) : '–'}</span>
          <span className="stat-l">recalled</span>
          <span className="stat-d">{p.retention ? `of ${p.retention.reviews} reviews in the last 30 days` : 'shows after your first reviews'}</span>
        </div>
        <div className="stat">
          <span className="stat-n" data-testid="cards-started">{p.cardsStarted}</span>
          <span className="stat-l">cards studied</span>
          <span className="stat-d">{p.cardsSolid} solid (you'd likely still recall them in three weeks)</span>
        </div>
        <div className="stat">
          <span className="stat-n" data-testid="proofs">{p.proofsSolved}</span>
          <span className="stat-l">proofs solved</span>
          <span className="stat-d">{p.proofsWritten} accepted by the checker in all</span>
        </div>
        <div className="stat">
          <span className="stat-n">{p.minutesLast7}</span>
          <span className="stat-l">minutes this week</span>
          <span className="stat-d">studied on {p.daysStudiedLast30} of the last 30 days</span>
        </div>
      </section>

      {p.language.words > 0 && (
        <section className="stats" aria-label="Lojban">
          <div className="stat"><span className="stat-n" data-testid="words">{p.language.words}</span><span className="stat-l">Lojban words</span><span className="stat-d">studied so far</span></div>
          <div className="stat"><span className="stat-n">{p.language.written}</span><span className="stat-l">sentences written</span><span className="stat-d">that you got right</span></div>
          <div className="stat"><span className="stat-n">{p.language.minutesSpeaking}</span><span className="stat-l">minutes speaking</span><span className="stat-d">on speaking cards</span></div>
          <div className="stat"><span className="stat-n" data-testid="own-lines">{p.language.lines}</span><span className="stat-l">lines of your own</span><span className="stat-d">in the daily line and with Claude</span></div>
        </section>
      )}

      <section className="panel" aria-label="Courses">
        <h2>Courses</h2>
        <p className="muted small">
          {p.pace.measured
            ? `Finish dates assume your pace over the last two weeks: about ${perDay} new cards a day.`
            : `Finish dates assume ${perDay} new cards a day, your daily limit, until there's a week of history to go on.`}
        </p>
        <ul className="progress-courses">
          {p.courses.map((c) => (
            <li key={c.id} data-testid={`progress-${c.id}`}>
              <div className="pc-head">
                <span className="pc-title">{c.title}</span>
                <span className="muted small">{c.finish ? `done about ${day(c.finish)}` : c.skipped ? 'all cards started or skipped' : 'all cards started'}</span>
              </div>
              <div className="bar-track" role="img" aria-label={`${c.started} of ${c.cards} cards started, ${c.solid} solid`}>
                <span className="bar-solid" style={{ width: pct(c.solid / c.cards) }} />
                <span className="bar-started" style={{ width: pct((c.started - c.solid) / c.cards) }} />
              </div>
              <p className="muted small">
                {c.started} of {c.cards} cards started, {c.solid} solid{c.skipped ? `, ${c.skipped} skipped` : ''}{c.lessons ? `; ${c.lessonsStarted} of ${c.lessons} lessons` : ''}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
