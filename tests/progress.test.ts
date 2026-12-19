import { describe, expect, it } from 'vitest';
import { computeProgress, PACE_WINDOW_DAYS } from '../src/engine/progress';
import { getScheduler, replay } from '../src/engine/scheduler';
import type { CourseDef, Rating, ReviewRecord } from '../src/engine/types';

const DAY = 86_400_000;
const now = new Date('2026-12-19T12:00:00');

function course(id: string, order: number, n: number, kind: 'basic' | 'proof' = 'basic'): CourseDef {
  const cards = Array.from({ length: n }, (_, i) =>
    kind === 'basic'
      ? { id: `${id}/d/c${i}`, kind: 'basic' as const, front: 'f', back: 'b' }
      : { id: `${id}/d/c${i}`, kind: 'proof' as const, premises: ['P'], conclusion: 'P', rules: 'tfl-basic' as const, solution: ['| P : PR'] },
  );
  return { id, title: id, order, decks: [{ id: 'd', title: 'D', lesson: ['Text.'], cards }] };
}

let seq = 0;
const rec = (cardId: string, daysAgo: number, rating: Rating, ms = 60_000): ReviewRecord => ({
  id: `r${seq++}`, cardId, rating, reviewedAt: now.getTime() - daysAgo * DAY, durationMs: ms, deviceId: 'd', scheduler: 's',
});

async function run(courses: CourseDef[], records: ReviewRecord[], newCardsPerDay = 10) {
  const states = replay(await getScheduler(), records);
  return computeProgress({ courses, records, states, now, newCardsPerDay });
}

describe('progress', () => {
  it('starts empty, projecting from the daily cap', async () => {
    const p = await run([course('a', 1, 25)], []);
    expect(p.retention).toBeNull();
    expect(p.cardsStarted).toBe(0);
    expect(p.pace).toEqual({ perDay: 10, measured: false });
    // 25 cards at 10 a day: today, tomorrow, and the day after.
    expect(p.courses[0].finish?.getTime()).toBe(new Date('2026-12-21T04:00:00').getTime());
    expect(p.courses[0].lessonsStarted).toBe(0);
  });

  it('measures retention without first sights, and only over 30 days', async () => {
    const records = [rec('a/d/c0', 40, 3), rec('a/d/c0', 35, 1), rec('a/d/c0', 10, 1), rec('a/d/c0', 5, 3), rec('a/d/c1', 3, 1), rec('a/d/c1', 2, 4)];
    const p = await run([course('a', 1, 5)], records);
    expect(p.retention).toEqual({ rate: 2 / 3, reviews: 3 });
    expect(p.cardsStarted).toBe(2);
    expect(p.daysStudiedLast30).toBe(4);
    expect(p.minutesLast7).toBe(3);
  });

  it('counts accepted proofs, not given-up ones', async () => {
    const records = [rec('p/d/c0', 3, 1), rec('p/d/c0', 2, 3), rec('p/d/c0', 1, 3), rec('p/d/c1', 1, 1)];
    const p = await run([course('p', 1, 3, 'proof')], records);
    expect(p.proofsSolved).toBe(1);
    expect(p.proofsWritten).toBe(2);
  });

  it('uses the real pace once there is a week of history, and queues courses in order', async () => {
    // 14 cards over the last 14 days: one a day.
    const records = Array.from({ length: PACE_WINDOW_DAYS }, (_, i) => rec(`a/d/c${i}`, i, 3));
    const p = await run([course('b', 2, 4), course('a', 1, 20)], records);
    expect(p.pace).toEqual({ perDay: 1, measured: true });
    const [a, b] = p.courses;
    expect(a.id).toBe('a');
    expect(a.started).toBe(14);
    // 6 left in a at one a day, then 4 in b.
    expect(a.finish?.getTime()).toBe(new Date('2026-12-24T04:00:00').getTime());
    expect(b.finish?.getTime()).toBe(new Date('2026-12-28T04:00:00').getTime());
  });

  it('marks a finished course and counts solid cards', async () => {
    const records = [rec('a/d/c0', 60, 4), rec('a/d/c1', 1, 1)];
    const p = await run([course('a', 1, 2)], records);
    expect(p.courses[0].finish).toBeNull();
    expect(p.courses[0].solid).toBe(1);
    expect(p.cardsSolid).toBe(1);
  });

  it('ignores reviews of cards that no longer ship', async () => {
    const p = await run([course('a', 1, 2)], [rec('gone/d/x', 1, 3)]);
    expect(p.cardsStarted).toBe(0);
  });
  it('runs the side lane alongside the main courses at its share of the pace', async () => {
    // 3 new a day: 2 for the main course, 1 for the side lane, until a lane runs out.
    const side = { ...course('s', 90, 5), lane: 'side' as const };
    const p = await run([course('a', 1, 20), side, course('b', 2, 6)], [], 3);
    const day = (id: string) => (p.courses.find((c) => c.id === id)!.finish!.getTime() - new Date('2026-12-19T04:00:00').getTime()) / DAY;
    expect(day('s')).toBe(4); // 1 a day for 5 days: days 0 to 4
    // a: 2 a day for 5 days (10 cards), then 3 a day: 13, 16, 19, then day 8 takes the last one.
    expect(day('a')).toBe(8);
    expect(day('b')).toBe(10); // day 8 leftover 2, day 9 three, day 10 the last one
  });
});
