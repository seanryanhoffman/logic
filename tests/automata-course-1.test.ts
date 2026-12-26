import { describe, expect, it } from 'vitest';
import { judge } from '../src/automata/langs';
import { courseOf, provePart } from './pythonCourse';

const course = courseOf('automata');
const cards = course.decks.flatMap((d) => d.cards);

describe('automata course, part 1 of 3: its programs', () => provePart(1, 3, course));

describe('automata course: languages', () => {
  it('a card isn’t done before it’s begun', () => {
    const all = cards.filter((c) => c.kind === 'language');
    expect(all.length).toBeGreaterThan(60);
    for (const c of all) {
      expect(judge(c, c.solution.join('\n')), c.id).toMatchObject({ ok: true });
      let begun = false;
      try { begun = !!c.starter?.length && judge(c, c.starter.join('\n')).ok; } catch { /* It can't be read yet, so it isn't done. */ }
      expect(begun, `${c.id}: its starter`).toBe(false);
    }
  });
});
