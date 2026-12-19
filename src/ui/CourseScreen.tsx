import { useState } from 'react';
import type { CourseDef } from '../engine/types';
import type { AppData } from './App';
import { LessonView } from './study/LessonView';

/** A course's units and lessons. Lessons can be reread here at any time. */
export function CourseScreen({ course, data, onBack }: { course: CourseDef; data: AppData; onBack: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const deck = course.decks.find((d) => d.id === open);
  if (deck) {
    return (
      <main className="page">
        <button className="link" onClick={() => setOpen(null)}>← {course.title}</button>
        <LessonView deck={deck} unitTitle={course.units?.find((u) => u.n === deck.unit)?.title} />
      </main>
    );
  }
  const groups = course.units?.length
    ? course.units.map((u) => ({ title: `Unit ${u.n}: ${u.title}`, decks: course.decks.filter((d) => d.unit === u.n) }))
    : [{ title: '', decks: course.decks }];
  return (
    <main className="page">
      <button className="link" onClick={onBack}>← Today</button>
      <h1>{course.title}</h1>
      {course.source && <p className="lede small-lede">{course.source}</p>}
      {groups.map((g, gi) => (
        <section key={gi} aria-label={g.title || course.title}>
          {g.title && <p className="label">{g.title}</p>}
          <ul className="lessons">
            {g.decks.map((d) => {
              const seen = d.cards.filter((c) => data.states.has(c.id)).length;
              return (
                <li key={d.id}>
                  <div>
                    <span className="lesson-name">{d.title}</span>
                    <span className="muted small">{seen} of {d.cards.length} cards started</span>
                  </div>
                  {d.lesson && <button onClick={() => setOpen(d.id)} aria-label={`Read the lesson: ${d.title}`}>Read</button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
