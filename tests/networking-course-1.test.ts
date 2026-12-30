import { describe } from 'vitest';
import { proveC } from './osCourse';
import { courseOf, provePart } from './pythonCourse';

describe('networking course, part 1 of 3: the Python programs and sums', () => provePart(1, 3, courseOf('networking')));
describe('networking course, part 1 of 3: the C programs', () => proveC(1, 3, 'networking'));
