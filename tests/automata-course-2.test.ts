import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('automata course, part 2 of 3: its programs', () => provePart(2, 3, courseOf('automata')));
