import { describe } from 'vitest';
import { proveC } from './osCourse';
import { courseOf, provePart } from './pythonCourse';

describe('networking course, part 3 of 3: the Python programs and sums', () => provePart(3, 3, courseOf('networking')));
describe('networking course, part 3 of 3: the C programs', () => proveC(3, 3, 'networking'));
