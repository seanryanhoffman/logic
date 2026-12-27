import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('modal logic course, part 2 of 3: its Python programs', () => provePart(2, 3, courseOf('modal')));
