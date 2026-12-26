import { lazy, Suspense } from 'react';
import { hasFacts, hasPrompts, hasReadings } from '../../content';
import { drillsFor } from '../../engine/drill';
import type { Practised } from '../../engine/practice';
import type { CourseDef } from '../../engine/types';
import type { AppData } from '../App';

// Practice that isn't a review: speaking, a line a day, drills, readings, talking with Claude, and
// learning how sure to be.

export interface PracticeProps {
  course: CourseDef;
  data: AppData;
  onDone: (p: Practised) => Promise<void>;
}

export type PracticeName = 'speak' | 'line' | 'drill' | 'read' | 'claude' | 'sure' | 'forecasts';

const TITLES: Record<PracticeName, { title: string; about: string }> = {
  line: { title: 'A line a day', about: 'Answer one question about your own life in Lojban.' },
  drill: { title: 'One-minute drills', about: 'What you’ve studied, but fast.' },
  read: { title: 'Readings', about: 'Short texts with a voice. Tap a word for its meaning.' },
  speak: { title: 'Speaking practice', about: 'Hear a sentence, say it along, record yourself and compare.' },
  claude: { title: 'Talk with Claude', about: 'A chat at your level, by copy and paste, with every line checked.' },
  sure: { title: 'How sure are you?', about: 'Weigh claims, guess ranges, and see how well your certainty fits.' },
  forecasts: { title: 'Forecast journal', about: 'Say what will happen, by when and how sure. The app asks on the day.' },
};

/** What a course offers. */
export function practiceFor(course: CourseDef, data: AppData): PracticeName[] {
  const talks = course.decks.some((d) => d.cards.some((c) => c.kind === 'say'));
  return [
    ...(hasPrompts(course.id) ? (['line'] as const) : []),
    ...(talks || drillsFor(course, data.states).length ? (['drill'] as const) : []),
    ...(hasReadings(course.id) ? (['read'] as const) : []),
    ...(talks ? (['speak', 'claude'] as const) : []),
    ...(hasFacts(course.id) ? (['sure', 'forecasts'] as const) : []),
  ];
}

export function PracticeList({ course, data, onOpen }: { course: CourseDef; data: AppData; onOpen: (n: PracticeName) => void }) {
  const names = practiceFor(course, data);
  if (!names.length) return null;
  return (
    <section aria-label="Practice">
      <p className="label">Practice</p>
      <ul className="lessons">
        {names.map((n) => (
          <li key={n}>
            <div><span className="lesson-name">{TITLES[n].title}</span><span className="muted small">{TITLES[n].about}</span></div>
            <button type="button" onClick={() => onOpen(n)} aria-label={`Open: ${TITLES[n].title}`}>Open</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SpeakingPractice = lazy(() => import('../SpeakingPractice').then((m) => ({ default: m.SpeakingPractice })));
const DailyLine = lazy(() => import('./DailyLine').then((m) => ({ default: m.DailyLine })));
const Drill = lazy(() => import('./Drill').then((m) => ({ default: m.Drill })));
const Readings = lazy(() => import('./Readings').then((m) => ({ default: m.Readings })));
const Bridge = lazy(() => import('./Bridge').then((m) => ({ default: m.Bridge })));
const Sure = lazy(() => import('./Sure').then((m) => ({ default: m.Sure })));
const Forecasts = lazy(() => import('./Forecasts').then((m) => ({ default: m.Forecasts })));

export function PracticeScreen({ name, onBack, backTo, ...props }: PracticeProps & { name: PracticeName; onBack: () => void; backTo: string }) {
  const View = { line: DailyLine, drill: Drill, read: Readings, speak: SpeakingPractice, claude: Bridge, sure: Sure, forecasts: Forecasts }[name];
  return (
    <main className="page">
      <button className="link" onClick={onBack}>← {backTo}</button>
      <Suspense fallback={<p className="muted">Loading…</p>}><View {...props} /></Suspense>
    </main>
  );
}
