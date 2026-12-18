import Dexie, { type Table } from 'dexie';
import { newRecords } from './engine/backup';
import { DEFAULT_SETTINGS, type ReviewRecord, type Settings } from './engine/types';

// Local storage in the browser's database. The reviews table is append-only: this module has no
// way to change or delete a review.

interface SettingRow {
  key: 'settings';
  value: Settings;
}

class LogicDB extends Dexie {
  reviews!: Table<ReviewRecord, string>;
  settings!: Table<SettingRow, string>;

  constructor(name = 'logic') {
    super(name);
    this.version(1).stores({
      reviews: '&id, cardId, reviewedAt',
      settings: '&key',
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

  return {
    db,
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
    async importReviews(incoming: readonly ReviewRecord[]): Promise<number> {
      return db.transaction('rw', db.reviews, async () => {
        const existing = await db.reviews.toArray();
        const fresh = newRecords(existing, incoming);
        await db.reviews.bulkAdd(fresh);
        return fresh.length;
      });
    },
  };
}
