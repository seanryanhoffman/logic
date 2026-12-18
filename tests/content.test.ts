import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { placeCards, validateCourses } from '../src/engine/content';
import type { CourseDef } from '../src/engine/types';

const root = join(__dirname, '..', 'content');
const courses = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => join(root, d.name, 'course.json'))
  .filter((p) => existsSync(p))
  .map((p) => JSON.parse(readFileSync(p, 'utf8')) as CourseDef);

describe('bundled content', () => {
  it('has at least one course', () => {
    expect(courses.length).toBeGreaterThan(0);
  });
  it('passes the content validator', () => {
    expect(validateCourses(courses)).toEqual([]);
  });
  it('keeps each course in a folder named after its id', () => {
    for (const d of readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
      const c = JSON.parse(readFileSync(join(root, d.name, 'course.json'), 'utf8')) as CourseDef;
      expect(c.id).toBe(d.name);
    }
  });
  it('places cards in course order', () => {
    const placed = placeCards(courses);
    expect(placed.map((p) => p.position)).toEqual(placed.map((_, i) => i));
  });
});

describe('content validator', () => {
  const good = { id: 'demo', title: 'Demo', order: 1, decks: [{ id: 'd', title: 'D', cards: [{ id: 'demo/d/one', kind: 'basic', front: 'Q', back: 'A' }] }] };
  it('accepts a minimal course', () => {
    expect(validateCourses([good])).toEqual([]);
  });
  it('rejects duplicate card ids, bad kinds, empty sides and wrong prefixes', () => {
    const bad = structuredClone(good) as any;
    bad.decks[0].cards.push({ id: 'demo/d/one', kind: 'basic', front: 'Q', back: 'A' });
    bad.decks[0].cards.push({ id: 'demo/d/two', kind: 'nope', front: '', back: 'A' });
    bad.decks[0].cards.push({ id: 'other/d/three', kind: 'basic', front: 'Q', back: 'A' });
    const errors = validateCourses([bad]).join('\n');
    expect(errors).toMatch(/duplicate card id/);
    expect(errors).toMatch(/unknown kind/);
    expect(errors).toMatch(/empty front/);
    expect(errors).toMatch(/id must be "demo\/d\/<name>"/);
  });
  it('rejects two courses with the same id or order', () => {
    expect(validateCourses([good, good]).join('\n')).toMatch(/duplicate course id/);
  });
});
