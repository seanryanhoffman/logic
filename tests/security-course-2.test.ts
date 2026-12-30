import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('security course, part 2 of 2: lessons, Python and number cards', () => provePart(2, 2, courseOf('security')));
