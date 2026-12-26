import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openStore } from '../src/db';
import type { ReviewRecord } from '../src/engine/types';

const r = (id: string, at: number): ReviewRecord => ({ id, cardId: 'c/d/x', rating: 3, reviewedAt: at, durationMs: 1000, deviceId: 'd', scheduler: 's' });

describe('local store', () => {
  it('creates settings with a device id once and keeps them', async () => {
    const store = openStore('t-settings');
    const first = await store.getSettings();
    const second = await store.getSettings();
    expect(first.deviceId).toBeTruthy();
    expect(second.deviceId).toBe(first.deviceId);
    expect(first.sessionMinutes).toBe(60);
  });
  it('never overwrites a review with the same id', async () => {
    const store = openStore('t-append');
    await store.addReview(r('one', 1));
    await expect(store.addReview({ ...r('one', 1), rating: 1 })).rejects.toThrow();
    expect((await store.allReviews())[0].rating).toBe(3);
  });
  it('keeps practice the same way: added once, merged, never overwritten', async () => {
    const store = openStore('t-practice');
    const p = { id: 'p', at: 1, kind: 'drill' as const, course: 'lojban', ref: 'meaning', right: 9, asked: 10, durationMs: 60_000, deviceId: 'd' };
    await store.addPractice(p);
    await expect(store.addPractice({ ...p, right: 0 })).rejects.toThrow();
    expect(await store.importPractice([{ ...p, right: 0 }, { ...p, id: 'q', at: 2 }])).toBe(1);
    expect((await store.allPractice()).map((x) => [x.id, x.right])).toEqual([['p', 9], ['q', 9]]);
  });
  it('imports by merging, so importing twice adds nothing the second time', async () => {
    const store = openStore('t-import');
    await store.addReview(r('a', 1));
    expect(await store.importReviews([r('a', 1), r('b', 2)])).toBe(1);
    expect(await store.importReviews([r('a', 1), r('b', 2)])).toBe(0);
    expect((await store.allReviews()).map((x) => x.id)).toEqual(['a', 'b']);
  });
});
