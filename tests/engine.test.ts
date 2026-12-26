import { describe, expect, it } from 'vitest';
import type { PracticeRecord } from '../src/engine/practice';
import { makeBackup, mergeLogs, newRecords, parseBackup } from '../src/engine/backup';
import { applyReview, getScheduler, previewDue, replay, SCHEDULER_ID } from '../src/engine/scheduler';
import { pickNew, buildSession, newIntroducedToday } from '../src/engine/session';
import { formatInterval, studyDayStart } from '../src/engine/time';
import type { PlacedCard, Rating, ReviewRecord } from '../src/engine/types';

const DAY = 86_400_000;
const T0 = new Date('2026-12-18T09:00:00').getTime();
let n = 0;
function rec(cardId: string, rating: Rating, at: number, device = 'dev-a'): ReviewRecord {
  return { id: `r${++n}-${device}`, cardId, rating, reviewedAt: at, durationMs: 5000, deviceId: device, scheduler: SCHEDULER_ID };
}
function placed(ids: string[], courseId = 'c', lane: 'main' | 'side' = 'main', from = 0): PlacedCard[] {
  return ids.map((id, i) => ({ card: { id, kind: 'basic', front: 'f', back: 'b' }, courseId, deckId: 'd', lane, position: from + i }));
}

describe('scheduler', () => {
  it('replays a log to the same states every time, in any input order', async () => {
    const s = await getScheduler();
    const log = [rec('a', 3, T0), rec('b', 1, T0 + 1000), rec('a', 3, T0 + 5 * DAY), rec('b', 3, T0 + 600_000)];
    const one = replay(s, log);
    const two = replay(s, [...log].reverse());
    expect([...one.entries()].map(([k, v]) => [k, v.dueAt.getTime()])).toEqual(
      [...two.entries()].map(([k, v]) => [k, v.dueAt.getTime()]),
    );
  });
  it('pushes a well-known card further out and brings a forgotten one back soon', async () => {
    const s = await getScheduler();
    const good = replay(s, [rec('a', 3, T0), rec('a', 3, T0 + 4 * DAY)]).get('a')!;
    const lapsed = replay(s, [rec('a', 3, T0), rec('a', 1, T0 + 4 * DAY)]).get('a')!;
    expect(good.dueAt.getTime() - (T0 + 4 * DAY)).toBeGreaterThan(5 * DAY);
    expect(lapsed.dueAt.getTime() - (T0 + 4 * DAY)).toBeLessThan(DAY);
  });
  it('applyReview takes the same step as replay', async () => {
    const s = await getScheduler();
    const first = rec('a', 3, T0);
    const second = rec('a', 2, T0 + 3 * DAY);
    const stepped = applyReview(s, applyReview(s, undefined, first), second);
    expect(stepped.dueAt.getTime()).toBe(replay(s, [first, second]).get('a')!.dueAt.getTime());
  });
  it('previews a later date for each better rating', async () => {
    const s = await getScheduler();
    const p = previewDue(s, replay(s, [rec('a', 3, T0)]).get('a'), new Date(T0 + 5 * DAY));
    expect(p[1].getTime()).toBeLessThan(p[3].getTime());
    expect(p[3].getTime()).toBeLessThan(p[4].getTime());
  });
  it('brings a card back later the better the rating that was given', async () => {
    const s = await getScheduler();
    const due = ([1, 2, 3, 4] as const).map((r) => replay(s, [rec('a', 3, T0), rec('a', r, T0 + 5 * DAY)]).get('a')!.dueAt.getTime());
    expect(due).toEqual([...new Set(due)].sort((a, b) => a - b));
  });
});

describe('backup and merging', () => {
  const a = [rec('x', 3, T0, 'a'), rec('y', 1, T0 + 1000, 'a')];
  const b = [rec('x', 2, T0 + DAY, 'b'), a[0]];
  it('merging is a union: nothing lost, nothing doubled', () => {
    const m = mergeLogs(a, b);
    expect(m.map((r) => r.id).sort()).toEqual([...new Set([...a, ...b].map((r) => r.id))].sort());
  });
  it('merging is order-independent and idempotent', () => {
    expect(mergeLogs(a, b)).toEqual(mergeLogs(b, a));
    expect(mergeLogs(mergeLogs(a, b), b)).toEqual(mergeLogs(a, b));
  });
  it('newRecords returns only what is missing', () => {
    expect(newRecords(a, b).map((r) => r.id)).toEqual([b[0].id]);
  });
  const practice: PracticeRecord[] = [{ id: 'p1', at: T0, kind: 'journal', course: 'lojban', ref: 'do mo', text: 'mi gleki', right: 1, asked: 1, durationMs: 4000, deviceId: 'a' }];
  it('a version-1 file, from before the practice log, still imports whole', () => {
    const v1 = { format: 'logic-backup', version: 1, exportedAt: 'x', deviceId: 'a', settings: { newCardsPerDay: 20, sessionMinutes: 60 }, reviews: a };
    const back = parseBackup(JSON.stringify(v1));
    expect(back.reviews).toEqual(a);
    expect(back.practice).toEqual([]);
  });
  it('rejects a damaged or missing practice list', () => {
    const v2 = { format: 'logic-backup', version: 2, reviews: a };
    expect(() => parseBackup(JSON.stringify(v2))).toThrow(/no practice list/);
    expect(() => parseBackup(JSON.stringify({ ...v2, practice: [{ ...practice[0], kind: 'other' }] }))).toThrow(/Practice entry number 1/);
  });
  it('a version-2 file, from before “How sure are you?”, still imports whole', () => {
    const v2 = { format: 'logic-backup', version: 2, exportedAt: 'x', deviceId: 'a', settings: { newCardsPerDay: 20, sessionMinutes: 60 }, reviews: a, practice };
    const back = parseBackup(JSON.stringify(v2));
    expect(back.reviews).toEqual(a);
    expect(back.practice).toEqual(practice);
  });
  it('keeps claims, forecasts and how they turned out', () => {
    const base = { at: T0, course: 'probability', durationMs: 0, deviceId: 'a' };
    const sure: PracticeRecord[] = [
      { ...base, id: 'c', kind: 'claim', ref: 'river:Q1/Q2', text: 'x', p: 0.8, right: 1, asked: 1 },
      { ...base, id: 'f', kind: 'forecast', ref: '', text: 'rain', p: 0.3, due: T0 + 1 },
      { ...base, id: 'o', kind: 'outcome', ref: 'f', right: 0, asked: 1 },
    ];
    const text = JSON.stringify(makeBackup(a, sure, { deviceId: 'a', newCardsPerDay: 20, sessionMinutes: 60 }));
    expect(parseBackup(text).version).toBe(3);
    expect(newRecords([], parseBackup(text).practice).map((r) => r.id).sort()).toEqual(['c', 'f', 'o']);
    expect(parseBackup(text).practice.find((r) => r.id === 'f')).toEqual(sure[1]);
    expect(() => parseBackup(text.replace('"p":0.8', '"p":8'))).toThrow(/damaged/);
  });
  it('a backup survives a round trip through text', () => {
    const backup = makeBackup(a, practice, { deviceId: 'a', newCardsPerDay: 20, sessionMinutes: 60 }, new Date(T0));
    const back = parseBackup(JSON.stringify(backup));
    expect(back.reviews).toEqual(a);
    expect(back.practice).toEqual(practice);
    expect(back.settings).toEqual({ newCardsPerDay: 20, sessionMinutes: 60 });
  });
  it('rejects files that are not backups, are too new, or are damaged', () => {
    expect(() => parseBackup('not json')).toThrow(/valid JSON/);
    expect(() => parseBackup('{"format":"other"}')).toThrow(/isn't a logic backup/);
    expect(() => parseBackup(JSON.stringify({ format: 'logic-backup', version: 99, reviews: [] }))).toThrow(/newer version/);
    const damaged = { format: 'logic-backup', version: 1, reviews: [{ ...a[0], rating: 7 }] };
    expect(() => parseBackup(JSON.stringify(damaged))).toThrow(/damaged/);
  });
});

describe('session builder', () => {
  it('puts due reviews before new cards and respects the daily new-card cap', async () => {
    const s = await getScheduler();
    const cards = placed(['a', 'b', 'c', 'd', 'e']);
    const log = [rec('a', 3, T0 - 10 * DAY)];
    const plan = buildSession({ cards, states: replay(s, log), records: log, now: new Date(T0), newCardsPerDay: 2, budgetMinutes: 60 });
    expect(plan.items[0]).toEqual({ cardId: 'a', isNew: false });
    expect(plan.items.filter((i) => i.isNew).map((i) => i.cardId)).toEqual(['b', 'c']);
  });
  it('counts cards first seen today against the cap', () => {
    const log = [rec('a', 3, T0 - 1000), rec('b', 3, T0 - 2 * DAY)];
    expect(newIntroducedToday(log, new Date(T0))).toBe(1);
  });
  it('quick review shows due cards only', async () => {
    const s = await getScheduler();
    const log = [rec('a', 3, T0 - 10 * DAY)];
    const plan = buildSession({ cards: placed(['a', 'b']), states: replay(s, log), records: log, now: new Date(T0), newCardsPerDay: 20, budgetMinutes: 5, dueOnly: true });
    expect(plan.items.map((i) => i.cardId)).toEqual(['a']);
  });
  it('mixes due reviews across courses', async () => {
    const s = await getScheduler();
    const cards = [...placed(['a1', 'a2'], 'logic'), ...placed(['b1', 'b2'], 'lojban')].map((c, i) => ({ ...c, position: i }));
    const log = cards.map((c, i) => rec(c.card.id, 3, T0 - 30 * DAY + i));
    const plan = buildSession({ cards, states: replay(s, log), records: log, now: new Date(T0), newCardsPerDay: 0, budgetMinutes: 60 });
    expect(plan.items.map((i) => i.cardId)).toEqual(['a1', 'b1', 'a2', 'b2']);
  });
  it('stops adding new cards when the time budget is full, and skips excluded cards', async () => {
    const cards = placed(Array.from({ length: 100 }, (_, i) => `n${i}`));
    const plan = buildSession({ cards, states: new Map(), records: [], now: new Date(T0), newCardsPerDay: 100, budgetMinutes: 5, exclude: new Set(['n0']) });
    expect(plan.items.length).toBe(10);
    expect(plan.items[0].cardId).toBe('n1');
  });
});

describe('time helpers', () => {
  it('starts the study day at 4 a.m.', () => {
    expect(studyDayStart(new Date('2026-12-18T02:30:00')).getDate()).toBe(17);
    expect(studyDayStart(new Date('2026-12-18T05:00:00')).getHours()).toBe(4);
  });
  it('formats intervals in plain words', () => {
    const t = new Date(T0);
    expect(formatInterval(t, new Date(T0 + 10 * 60_000))).toBe('10 min');
    expect(formatInterval(t, new Date(T0 + DAY))).toBe('1 day');
    expect(formatInterval(t, new Date(T0 + 4 * DAY))).toBe('4 days');
    expect(formatInterval(t, new Date(T0 + 400 * DAY))).toBe('1.1 yr');
  });
});

describe('side lane', () => {
  const now = new Date('2026-12-19T12:00:00');
  const main = placed(Array.from({ length: 30 }, (_, i) => `m${i}`), 'fol', 'main', 0);
  const side = placed(Array.from({ length: 30 }, (_, i) => `s${i}`), 'skills', 'side', 100);
  it('gets a third of the new cards, spread through the main course', () => {
    const picked = pickNew([...main, ...side], new Map(), [], now, 20);
    expect(picked).toHaveLength(20);
    expect(picked.filter((c) => c.lane === 'side')).toHaveLength(7);
    expect(picked[0].lane).toBe('main');
    expect(picked.slice(0, 6).some((c) => c.lane === 'side')).toBe(true);
    // Each lane keeps its own order.
    expect(picked.filter((c) => c.lane === 'main').map((c) => c.card.id)).toEqual(main.slice(0, 13).map((c) => c.card.id));
  });
  it('counts what each lane already introduced today', () => {
    const seen = Array.from({ length: 7 }, (_, i) => rec(`s${i}`, 3, now.getTime() - 1000));
    const states = new Map(seen.map((r) => [r.cardId, {}]));
    const picked = pickNew([...main, ...side], states, seen, now, 20);
    expect(picked).toHaveLength(13);
    expect(picked.every((c) => c.lane === 'main')).toBe(true);
  });
  it('lets one lane use the whole allowance when the other has nothing left', () => {
    expect(pickNew(side, new Map(), [], now, 20)).toHaveLength(20);
    expect(pickNew(main, new Map(), [], now, 20)).toHaveLength(20);
  });
});
