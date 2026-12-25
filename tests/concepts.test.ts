import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGraph, conceptStatus, currentConcept, validateConcepts, type ConceptDef, type SubjectDef } from '../src/engine/concepts';
import type { CourseDef } from '../src/engine/types';

const read = <T,>(p: string) => JSON.parse(readFileSync(`content/${p}`, 'utf8')) as T;
const ids = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const courses = ids.map((id) => read<CourseDef>(`${id}/course.json`));
const concepts = ids.flatMap((id) => read<ConceptDef[]>(`${id}/concepts.json`));
const subjects = read<SubjectDef[]>('subjects.json');

describe('the bundled concept map', () => {
  it('has no broken links and leaves no lesson out', () => {
    expect(validateConcepts(courses, concepts, subjects)).toEqual([]);
  });
});

const card = (id: string) => ({ id, kind: 'basic' as const, front: 'f', back: 'b' });
const course: CourseDef = { id: 'c', title: 'C', order: 1, decks: [
  { id: 'one', title: 'One', cards: [1, 2, 3, 4, 5].map((n) => card(`c/one/${n}`)) },
  { id: 'two', title: 'Two', cards: [card('c/two/1')] },
] };
const A: ConceptDef = { id: 'c/a', title: 'A', summary: 's', decks: ['one'] };
const B: ConceptDef = { id: 'c/b', title: 'B', summary: 's', decks: ['two'], needs: ['c/a'], same: ['c/a'] };
const S: SubjectDef[] = [{ id: 'c', n: '1', title: 'C' }];

describe('validateConcepts', () => {
  const errors = (cs: ConceptDef[], ss = S) => validateConcepts([course], cs, ss).join('\n');
  it('accepts a good map', () => expect(errors([A, B])).toBe(''));
  it.each([
    ['a link to nothing', [A, { ...B, needs: ['c/zzz'] }], /needs "c\/zzz", which doesn't exist/],
    ['a "same as" link to nothing', [A, { ...B, same: ['x/y'] }], /same "x\/y", which doesn't exist/],
    ['a lesson that is gone', [A, { ...B, decks: ['two', 'three'] }], /lesson "three" doesn't exist/],
    ['a lesson left off the map', [A], /deck "two" isn't on the concept map/],
    ['needing something taught later', [{ ...A, needs: ['c/b'] }, { ...B, needs: [] }], /taught later/],
    ['a concept in no course', [A, B, { ...A, id: 'q/a' }], /no course "q"/],
    ['a repeated id', [A, B, A], /duplicate id/],
  ])('rejects %s', (_, cs, message) => expect(errors(cs as ConceptDef[])).toMatch(message));
  it('checks the subject list too', () => {
    expect(errors([A, B], [])).toMatch(/course c: isn't in the subject list/);
    expect(errors([A, B], [{ ...S[0], needs: ['d'] }, { id: 'd', n: '2', title: 'D', needs: ['c'] }])).toMatch(/lead back to itself/);
    expect(errors([A, B], [{ ...S[0], needs: ['nope'] }])).toMatch(/needs "nope"/);
  });
});

describe('the graph', () => {
  const g = buildGraph([course], [A, B]);
  it('reads links both ways', () => {
    expect(g.nodes.get('c/a')).toMatchObject({ usedBy: ['c/b'], same: ['c/b'], needs: [] });
  });
  it('colours a concept by its cards', () => {
    const a = g.nodes.get('c/a')!;
    const upTo = (k: number) => (id: string) => Number(id.slice(-1)) <= k;
    expect(conceptStatus(a, upTo(0), upTo(0))).toBe('new');
    expect(conceptStatus(a, upTo(5), upTo(3))).toBe('learning');
    expect(conceptStatus(a, upTo(5), upTo(4))).toBe('known');
  });
  it('finds where you are', () => {
    const list = g.byCourse.get('c')!;
    expect(currentConcept(list, () => false)?.id).toBe('c/a');
    expect(currentConcept(list, (id) => id.startsWith('c/one'))?.id).toBe('c/b');
    expect(currentConcept(list, () => true)).toBeUndefined();
  });
});
