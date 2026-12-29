import { describe } from 'vitest';
import { proveAntt } from './anttCourse';
import { provePart, courseOf } from './pythonCourse';

describe('compilers course, part 1 of 3: what the Python programs do', () => provePart(1, 3, courseOf('compilers')));
describe('compilers course, part 1 of 2: what AnTT says', () => proveAntt(1, 2, 'compilers'));
