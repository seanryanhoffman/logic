import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('Algorithms course, part 1: every program, step count and drawing is made again', () => provePart(1, 2, courseOf('algorithms')));
