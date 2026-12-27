import { describe, it } from 'vitest';
import { courseOf, provePart } from './pythonCourse';
import { sqlite } from './sqlite';
import { lessonHolds } from './sqlCourse';

const course = courseOf('modal');
describe('modal logic course, part 1 of 3: its Python programs', () => provePart(1, 3, course));
it('its SQL gives what the lessons say', async () => {
  const engine = await sqlite();
  for (const d of course.decks) lessonHolds(engine, d);
});
