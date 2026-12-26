import Dexie, { type Table } from 'dexie';
import { newRecords } from './engine/backup';
import type { LocalLog } from './sync/sync';
import type { PracticeRecord } from './engine/practice';
import { DEFAULT_SETTINGS, type ReviewRecord, type Settings } from './engine/types';

// Local storage in the browser's database. The reviews and practice tables are append-only: this module
// has no way to change or delete a record in them.

interface SettingRow {
  key: 'settings';
  value: Settings;
}

/** Sync bookkeeping, never review data: which records the server has, and the pull cursor. */
interface PushedRow {
  id: string;
}
interface MetaRow {
  key: 'syncCursor' | 'practiceCursor';
  value: number;
}

class LogicDB extends Dexie {
  reviews!: Table<ReviewRecord, string>;
  practice!: Table<PracticeRecord, string>;
  settings!: Table<SettingRow, string>;
  pushed!: Table<PushedRow, string>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'logic') {
    super(name);
    this.version(1).stores({
      reviews: '&id, cardId, reviewedAt',
      settings: '&key',
    });
    // Version 2 adds sync bookkeeping; reviews and settings carry over unchanged.
    this.version(2).stores({
      reviews: '&id, cardId, reviewedAt',
      settings: '&key',
      pushed: '&id',
      meta: '&key',
    });
    // Version 3 adds the practice log; everything else carries over unchanged.
    this.version(3).stores({
      reviews: '&id, cardId, reviewedAt',
      settings: '&key',
      pushed: '&id',
      meta: '&key',
      practice: '&id, at',
    });
  }
}

export type Store = ReturnType<typeof openStore>;

export function openStore(name = 'logic') {
  const db = new LogicDB(name);

  async function getSettings(): Promise<Settings> {
    const row = await db.settings.get('settings');
    if (row) return { ...DEFAULT_SETTINGS, ...row.value };
    const fresh: Settings = { ...DEFAULT_SETTINGS, deviceId: crypto.randomUUID() };
    await db.settings.put({ key: 'settings', value: fresh });
    return fresh;
  }

  const pushedIds = async (): Promise<Set<string>> => new Set((await db.pushed.toCollection().primaryKeys()) as string[]);
  const markPushed = async (ids: readonly string[]): Promise<void> => {
    await db.pushed.bulkPut(ids.map((id) => ({ id })));
  };
  /** What sync needs to know about one of the two logs. */
  const syncLog = <T extends { id: string }>(table: Table<T, string>, key: MetaRow['key']): LocalLog<T> => ({
    all: () => table.toArray(),
    add: (records) => merge(table, records),
    pushedIds,
    markPushed,
    getCursor: async () => (await db.meta.get(key))?.value ?? 0,
    setCursor: async (seq) => void (await db.meta.put({ key, value: seq })),
  });
  /** Adds the records that aren't here yet. Returns how many were new. */
  const merge = <T extends { id: string }>(table: Table<T, string>, incoming: readonly T[]): Promise<number> =>
    db.transaction('rw', table, async () => {
      const fresh = newRecords(await table.toArray(), incoming);
      await table.bulkAdd(fresh);
      return fresh.length;
    });

  return {
    db,
    reviewLog: syncLog(db.reviews, 'syncCursor'),
    practiceLog: syncLog(db.practice, 'practiceCursor'),
    getSettings,
    async saveSettings(s: Settings): Promise<void> {
      await db.settings.put({ key: 'settings', value: s });
    },
    async allReviews(): Promise<ReviewRecord[]> {
      return db.reviews.orderBy('reviewedAt').toArray();
    },
    /** Adds one review. Refuses to overwrite an existing id. */
    async addReview(r: ReviewRecord): Promise<void> {
      await db.reviews.add(r);
    },
    /** Merges reviews from a backup. Returns how many were new. */
    importReviews: (incoming: readonly ReviewRecord[]): Promise<number> => merge(db.reviews, incoming),
    async allPractice(): Promise<PracticeRecord[]> {
      return db.practice.orderBy('at').toArray();
    },
    /** Adds one practice record. Refuses to overwrite an existing id. */
    async addPractice(r: PracticeRecord): Promise<void> {
      await db.practice.add(r);
    },
    importPractice: (incoming: readonly PracticeRecord[]): Promise<number> => merge(db.practice, incoming),
    /** Forgets what the server has (on sign-out), so another account starts clean. Reviews stay. */
    async resetSync(): Promise<void> {
      await db.transaction('rw', db.pushed, db.meta, async () => {
        await db.pushed.clear();
        await db.meta.clear();
      });
    },
  };
}
