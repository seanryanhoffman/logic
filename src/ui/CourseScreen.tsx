import { useLayoutEffect, useRef, useState } from 'react';
import type { CourseDef } from '../engine/types';
import type { Practised } from '../engine/practice';
import { skippedUnits, unitId } from '../engine/units';
import type { AppData } from './App';
import { PracticeList, PracticeScreen, type PracticeName } from './practice/Practice';
import { LessonView } from './study/LessonView';

interface Props {
  course: CourseDef;
  data: AppData;
  onBack: () => void;
  onCheck: (unit: number) => void;
  onReopen: (unit: number) => void;
  onPractised: (p: Practised) => Promise<void>;
}

/** A course's units and lessons. Lessons can be reread here at any time, and a unit you know can be skipped. */
export function CourseScreen({ course, data, onBack, onCheck, onReopen, onPractised }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const leftAt = useRef(0);
  // Coming back from a lesson, the list is where it was left.
  useLayoutEffect(() => { if (!open && leftAt.current) window.scrollTo(0, leftAt.current); }, [open]);
  const [practice, setPractice] = useState<PracticeName | null>(null);
  const skipped = skippedUnits(data.records);
  if (practice) return <PracticeScreen name={practice} course={course} data={data} onDone={onPractised} backTo={course.title} onBack={() => setPractice(null)} />;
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
    ? course.units.map((u) => ({ n: u.n, title: `Unit ${u.n}: ${u.title}`, decks: course.decks.filter((d) => d.unit === u.n) }))
    : [{ n: 0, title: '', decks: course.decks }];
  return (
    <main className="page">
      <button className="link" onClick={onBack}>← Today</button>
      <h1>{course.title}</h1>
      {course.source && <p className="lede small-lede">{course.source}</p>}
      <PracticeList course={course} data={data} onOpen={(n) => { setPractice(n); window.scrollTo(0, 0); }} />
      {groups.map((g, gi) => {
        const isSkipped = skipped.has(unitId(course.id, g.n));
        const fresh = !g.decks.some((d) => d.cards.some((c) => data.states.has(c.id)));
        return (
        <section key={gi} aria-label={g.title || course.title}>
          {g.title && <p className="label">{g.title}{isSkipped && ' (skipped)'}</p>}
          {isSkipped && <button className="link small" onClick={() => onReopen(g.n)}>Study this unit after all</button>}
          {g.n > 0 && !isSkipped && fresh && <button className="link small" onClick={() => onCheck(g.n)}>Know this already? Take a short check to skip it</button>}
          <ul className="lessons">
            {g.decks.map((d) => {
              const seen = d.cards.filter((c) => data.states.has(c.id)).length;
              return (
                <li key={d.id}>
                  <div>
                    <span className="lesson-name">{d.title}</span>
                    <span className="muted small">{seen} of {d.cards.length} cards started</span>
                  </div>
                  {d.lesson && <button onClick={() => { leftAt.current = window.scrollY; setOpen(d.id); }} aria-label={`Read the lesson: ${d.title}`}>Read</button>}
                </li>
              );
            })}
          </ul>
        </section>
        );
      })}
    </main>
  );
}
