import { describe } from 'vitest';
import { courseOf, provePart } from './pythonCourse';

describe('type theory course: its Python programs', () => provePart(1, 1, courseOf('hol')));
