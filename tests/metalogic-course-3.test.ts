import { describe } from 'vitest';
import * as prolog from './prologCourse';
import { courseOf, provePart } from './pythonCourse';

const course = courseOf('metalogic');
describe('metalogic course, part 3 of 3: its Python programs', () => provePart(3, 3, course));
describe('metalogic course, part 3 of 3: its Prolog programs', () => prolog.provePart(3, 3, course));
