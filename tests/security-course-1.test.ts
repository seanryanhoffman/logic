import { describe } from 'vitest';
import { proveC } from './osCourse';
import { courseOf, provePart } from './pythonCourse';
import { proveCracks } from './securityCourse';

describe('security course, part 1 of 2: lessons, Python and number cards', () => provePart(1, 2, courseOf('security')));
describe('security course: the C programs', () => proveC(1, 1, 'security'));
describe('security course: the breaks', () => proveCracks());
