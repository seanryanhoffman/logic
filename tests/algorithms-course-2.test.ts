import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('Algorithms course, part 2: every program, step count and drawing is made again', () => provePart(2, 2, courseOf('algorithms')));
