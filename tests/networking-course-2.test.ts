import { describe } from 'vitest';
import { proveC } from './osCourse';
import { courseOf, provePart } from './pythonCourse';

describe('networking course, part 2 of 3: the Python programs and sums', () => provePart(2, 3, courseOf('networking')));
describe('networking course, part 2 of 3: the C programs', () => proveC(2, 3, 'networking'));
