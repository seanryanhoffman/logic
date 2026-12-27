import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('modal logic course, part 3 of 3: its Python programs', () => provePart(3, 3, courseOf('modal')));
