import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { openStore } from '../src/db';
import type { PracticeRecord } from '../src/engine/practice';
import type { ReviewRecord } from '../src/engine/types';
import { PULL_PAGE, SETTLE_MS, syncOnce, type ServerRecord, type SyncBackend } from '../src/sync/sync';

const r = (id: string, at = 1): ReviewRecord => ({ id, cardId: 'c/d/x', rating: 3, reviewedAt: at, durationMs: 1000, deviceId: 'd', scheduler: 's' });

/** An in-memory server like the real table: append-only, duplicates ignored, rows visible on commit. */
class FakeServer implements SyncBackend<ReviewRecord> {
  rows: ServerRecord<ReviewRecord>[] = [];
  private seq = 0;
  clock = 1_000_000;
  pushes = 0;
  async push(records: readonly ReviewRecord[]) {
    this.pushes++;
    for (const record of records) if (!this.rows.some((x) => x.record.id === record.id)) this.rows.push({ record, seq: ++this.seq, receivedAt: this.clock });
  }
  /** Starts an insert that takes its sequence number now but only becomes visible on commit(). */
  slowInsert(record: ReviewRecord) {
    const row = { record, seq: ++this.seq, receivedAt: this.clock };
    return { commit: () => this.rows.push(row) };
  }
  async pull(after: number, limit: number) {
    return this.rows.filter((x) => x.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit);
  }
}

const ids = async (s: ReturnType<typeof openStore>) => (await s.allReviews()).map((x) => x.id).sort();

describe('sync', () => {
  it('brings two devices to the same log, and a second sync moves nothing', async () => {
    const server = new FakeServer();
    const laptop = openStore('sync-laptop');
    const phone = openStore('sync-phone');
    await laptop.addReview(r('l1', 1));
    await laptop.addReview(r('l2', 2));
    await phone.addReview(r('p1', 3));
    expect(await syncOnce(server, laptop.reviewLog)).toEqual({ sent: 2, received: 0 });
    expect(await syncOnce(server, phone.reviewLog)).toEqual({ sent: 1, received: 2 });
    expect(await syncOnce(server, laptop.reviewLog)).toEqual({ sent: 0, received: 1 });
    expect(await ids(laptop)).toEqual(['l1', 'l2', 'p1']);
    expect(await ids(phone)).toEqual(['l1', 'l2', 'p1']);
    expect(await syncOnce(server, phone.reviewLog)).toEqual({ sent: 0, received: 0 });
    expect(server.rows).toHaveLength(3);
  });

  it('pushes in chunks and pulls in pages', async () => {
    const server = new FakeServer();
    const a = openStore('sync-big-a');
    await a.importReviews(Array.from({ length: PULL_PAGE + 250 }, (_, i) => r(`x${i}`, i)));
    expect((await syncOnce(server, a.reviewLog)).sent).toBe(PULL_PAGE + 250);
    expect(server.pushes).toBe(3);
    const b = openStore('sync-big-b');
    expect((await syncOnce(server, b.reviewLog)).received).toBe(PULL_PAGE + 250);
  });

  it('does not miss an insert that commits after a later one', async () => {
    const server = new FakeServer();
    const phone = openStore('sync-slow');
    const slow = server.slowInsert(r('slow'));
    await server.push([r('fast')]);
    await syncOnce(server, phone.reviewLog);
    expect(await ids(phone)).toEqual(['fast']);
    slow.commit();
    await syncOnce(server, phone.reviewLog);
    expect(await ids(phone)).toEqual(['fast', 'slow']);
  });

  it('moves the cursor only past settled records', async () => {
    const server = new FakeServer();
    const s = openStore('sync-cursor');
    await server.push([r('old')]);
    server.clock += SETTLE_MS + 1;
    await server.push([r('new')]);
    await syncOnce(server, s.reviewLog);
    expect(await s.reviewLog.getCursor()).toBe(1);
  });

  it('after sign-out, starts again and re-sends everything to the next account', async () => {
    const s = openStore('sync-reset');
    await s.addReview(r('a'));
    await syncOnce(new FakeServer(), s.reviewLog);
    await s.resetSync();
    const other = new FakeServer();
    expect((await syncOnce(other, s.reviewLog)).sent).toBe(1);
    expect(await ids(s)).toEqual(['a']);
  });

  it('carries the practice log with its own cursor', async () => {
    const p = (id: string): PracticeRecord => ({ id, at: 1, kind: 'journal', course: 'c', ref: 'x', text: 'mi gleki', durationMs: 5, deviceId: 'd' });
    const rows: ServerRecord<PracticeRecord>[] = [];
    const server: SyncBackend<PracticeRecord> = {
      push: async (rs) => { for (const x of rs) if (!rows.some((y) => y.record.id === x.id)) rows.push({ record: x, seq: rows.length + 1, receivedAt: 1 }); },
      pull: async (after, limit) => rows.filter((x) => x.seq > after).slice(0, limit),
    };
    const a = openStore('sync-practice-a');
    const b = openStore('sync-practice-b');
    await a.addPractice(p('one'));
    await b.addReview(r('review'));
    await syncOnce(server, a.practiceLog);
    expect(await syncOnce(server, b.practiceLog)).toEqual({ sent: 0, received: 1 });
    expect(await b.allPractice()).toEqual([p('one')]);
    expect(await ids(b)).toEqual(['review']);
  });

  it('keeps reviews when a version-1 database is upgraded', async () => {
    const old = new Dexie('sync-upgrade');
    old.version(1).stores({ reviews: '&id, cardId, reviewedAt', settings: '&key' });
    await old.table('reviews').add(r('kept'));
    old.close();
    const s = openStore('sync-upgrade');
    expect(await ids(s)).toEqual(['kept']);
    expect((await s.reviewLog.pushedIds()).size).toBe(0);
    expect(await s.reviewLog.getCursor()).toBe(0);
  });
});
