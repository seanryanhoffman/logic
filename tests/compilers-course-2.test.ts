import { describe } from 'vitest';
import { proveAntt } from './anttCourse';
import { provePart, courseOf } from './pythonCourse';

describe('compilers course, part 2 of 3: what the Python programs do', () => provePart(2, 3, courseOf('compilers')));
describe('compilers course, part 2 of 2: what AnTT says', () => proveAntt(2, 2, 'compilers'));
