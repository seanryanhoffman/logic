import type { ReviewRecord } from '../engine/types';

// Two-way sync of the append-only review log. Every device pushes the records the server doesn't
// have yet and pulls the ones it doesn't have; both sides only ever add, so nothing can be lost.
// This file holds the algorithm; `supabase.ts` is the real server and the tests use a fake.

/** A record as the server stores it: plus a sequence number and when the server received it. */
export interface ServerRecord {
  record: ReviewRecord;
  seq: number;
  /** Server time it was inserted, in ms. */
  receivedAt: number;
}

export interface SyncBackend {
  /** Adds records, silently skipping any the server already has. */
  push(records: readonly ReviewRecord[]): Promise<void>;
  /** Records with seq above `after`, in seq order, at most `limit`. */
  pull(after: number, limit: number): Promise<ServerRecord[]>;
}

export interface LocalLog {
  allReviews(): Promise<ReviewRecord[]>;
  /** Merges records by id; returns how many were new. */
  importReviews(records: readonly ReviewRecord[]): Promise<number>;
  pushedIds(): Promise<Set<string>>;
  markPushed(ids: readonly string[]): Promise<void>;
  getCursor(): Promise<number>;
  setCursor(seq: number): Promise<void>;
}

export const PUSH_CHUNK = 500;
export const PULL_PAGE = 1000;
/** A server insert that takes longer than this to commit could be missed by the next pull. */
export const SETTLE_MS = 5 * 60 * 1000;

export interface SyncResult {
  sent: number;
  received: number;
}

export async function syncOnce(backend: SyncBackend, local: LocalLog): Promise<SyncResult> {
  // Push what the server hasn't seen.
  const pushed = await local.pushedIds();
  const pending = (await local.allReviews()).filter((r) => !pushed.has(r.id));
  for (let i = 0; i < pending.length; i += PUSH_CHUNK) {
    const chunk = pending.slice(i, i + PUSH_CHUNK);
    await backend.push(chunk);
    await local.markPushed(chunk.map((r) => r.id));
  }

  // Pull everything after the cursor. Sequence numbers are handed out when an insert starts, so a
  // slow insert can commit after a later one. The cursor therefore only moves past records that are
  // SETTLE_MS older than the newest one seen, and newer ones are read again next time (the merge
  // by id makes re-reading harmless).
  const start = await local.getCursor();
  let after = start;
  let received = 0;
  const seen: ServerRecord[] = [];
  for (;;) {
    const page = await backend.pull(after, PULL_PAGE);
    if (!page.length) break;
    received += await local.importReviews(page.map((p) => p.record));
    await local.markPushed(page.map((p) => p.record.id));
    seen.push(...page);
    after = page[page.length - 1].seq;
    if (page.length < PULL_PAGE) break;
  }
  if (seen.length) {
    const newest = Math.max(...seen.map((s) => s.receivedAt));
    const settled = seen.filter((s) => s.receivedAt <= newest - SETTLE_MS).map((s) => s.seq);
    if (settled.length) await local.setCursor(Math.max(start, ...settled));
  }
  return { sent: pending.length, received };
}
