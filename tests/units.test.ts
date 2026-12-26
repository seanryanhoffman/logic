import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newRecords } from '../src/engine/backup';
import { computeProgress } from '../src/engine/progress';
import { placeCards } from '../src/engine/content';
import { newIntroducedToday, pickNew } from '../src/engine/session';
import type { CourseDef, ReviewRecord } from '../src/engine/types';
import { checkQuestions, passes, skippedCards, skippedUnits, unitRecord } from '../src/engine/units';

const courses = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => JSON.parse(readFileSync(`content/${d.name}/course.json`, 'utf8')) as CourseDef);
const NOW = new Date('2026-12-26T15:00:00');
const rec = (n: number, skip: boolean, ago = 0) => unitRecord('skills', n, skip, 'd', 'fsrs-7', NOW.getTime() - ago);

describe('skipping units', () => {
  it('follows the latest entry, whatever order they arrive in', () => {
    expect([...skippedUnits([rec(3, true)])]).toEqual(['skills/unit-3']);
    expect([...skippedUnits([rec(3, false), rec(3, true, 5000)])]).toEqual([]);
    expect([...skippedUnits([rec(3, true), rec(3, false, 5000)])]).toEqual(['skills/unit-3']);
  });
  it('ignores ordinary reviews', () => {
    const r: ReviewRecord = { ...rec(3, true), cardId: 'skills/pipes/pipe' };
    expect(skippedUnits([r]).size).toBe(0);
  });
  it('is a normal log entry, which backups accept', () => {
    expect(newRecords([], [rec(3, true)])).toHaveLength(1);
  });
  it('stops offering the unit, keeps what was started, and is not a new card', () => {
    const records = [rec(3, true)];
    const skip = skippedCards(courses, records, (id) => id === 'skills/pipes/pipe');
    expect(skip.has('skills/pipes/uniq')).toBe(true);
    expect(skip.has('skills/pipes/pipe')).toBe(false);
    expect(skip.has('skills/files-and-folders/file')).toBe(false);
    expect(newIntroducedToday(records, NOW)).toBe(0);
    const cards = placeCards(courses).filter((c) => !skip.has(c.card.id));
    expect(pickNew(cards, new Map(), records, NOW, 20)).toHaveLength(20);
  });
  it('leaves skipped cards out of the finish date', () => {
    const skills = courses.filter((c) => c.id === 'skills');
    const days = (records: ReviewRecord[]) => computeProgress({ courses: skills, records, states: new Map(), now: NOW, newCardsPerDay: 20 }).courses[0]!;
    const all = days([]);
    const less = days([rec(3, true)]);
    expect(less.skipped).toBeGreaterThan(50);
    expect(less.finish!.getTime()).toBeLessThan(all.finish!.getTime());
  });
});

describe('the unit check', () => {
  const units = courses.flatMap((c) => (c.units ?? []).map((u) => [c.id, u.n, c] as const));
  it.each(units)('%s unit %i has a short check that can be graded', (_id, n, course) => {
    for (let i = 0; i < 20; i++) {
      const q = checkQuestions(course, n);
      expect(q.length).toBeGreaterThanOrEqual(5);
      expect(q.length).toBeLessThanOrEqual(8);
      expect(new Set(q.map((c) => c.id)).size).toBe(q.length);
      expect(q.filter((c) => ['proof', 'countermodel', 'truthtable', 'fixproof'].includes(c.kind)).length).toBeLessThanOrEqual(2);
      expect(q.some((c) => c.kind === 'basic' || c.kind === 'say')).toBe(false);
    }
  });
  it('allows one slip', () => expect([passes(5, 5), passes(4, 5), passes(3, 5), passes(0, 0)]).toEqual([true, true, false, false]));
});
