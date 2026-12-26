import { isPracticeRecord, type PracticeRecord } from './practice';
import type { Rating, ReviewRecord, Settings } from './types';

// The backup file is the whole review log and practice log, plus settings. Version 1 had no practice
// log, and version 2 no records about how sure you were; those files still import. Importing merges
// by record id, so it can never remove or change a review that's already there.

export const BACKUP_FORMAT = 'logic-backup';
export const BACKUP_VERSION = 3;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  deviceId: string;
  settings: Omit<Settings, 'deviceId'>;
  reviews: ReviewRecord[];
  practice: PracticeRecord[];
}

export function makeBackup(reviews: readonly ReviewRecord[], practice: readonly PracticeRecord[], settings: Settings, now = new Date()): Backup {
  const { deviceId, ...rest } = settings;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    deviceId,
    settings: rest,
    reviews: [...reviews].sort((a, b) => a.reviewedAt - b.reviewedAt || (a.id < b.id ? -1 : 1)),
    practice: [...practice].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)),
  };
}

function isRating(x: unknown): x is Rating {
  return x === 1 || x === 2 || x === 3 || x === 4;
}

function isRecord(x: unknown): x is ReviewRecord {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === 'string' && r.id.length > 0 &&
    typeof r.cardId === 'string' && r.cardId.length > 0 &&
    isRating(r.rating) &&
    typeof r.reviewedAt === 'number' && Number.isFinite(r.reviewedAt) &&
    typeof r.durationMs === 'number' && Number.isFinite(r.durationMs) &&
    typeof r.deviceId === 'string' &&
    typeof r.scheduler === 'string'
  );
}

/** Reads a backup file's text. Throws a plain-language error if it isn't a valid backup. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file isn't a backup: it isn't valid JSON.");
  }
  const d = data as Partial<Backup>;
  if (d?.format !== BACKUP_FORMAT) throw new Error("This file isn't a logic backup.");
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) {
    throw new Error('This backup comes from a newer version of the app. Update the app, then import it again.');
  }
  if (!Array.isArray(d.reviews)) throw new Error('This backup has no review list.');
  const bad = d.reviews.findIndex((r) => !isRecord(r));
  if (bad >= 0) throw new Error(`Review number ${bad + 1} in this backup is damaged, so nothing was imported.`);
  const practice = d.practice ?? []; // version 1 had none
  if (!Array.isArray(practice) || (d.version >= 2 && d.practice === undefined)) throw new Error('This backup has no practice list.');
  const badPractice = practice.findIndex((r) => !isPracticeRecord(r));
  if (badPractice >= 0) throw new Error(`Practice entry number ${badPractice + 1} in this backup is damaged, so nothing was imported.`);
  return { ...(d as Backup), practice };
}

/** The records from `incoming` that `existing` doesn't already have. */
export function newRecords<T extends { id: string }>(existing: readonly T[], incoming: readonly T[]): T[] {
  const have = new Set(existing.map((r) => r.id));
  const out: T[] = [];
  for (const r of incoming) {
    if (!have.has(r.id)) {
      have.add(r.id);
      out.push(r);
    }
  }
  return out;
}

/** Union of two logs by id. Order-independent and idempotent. */
export function mergeLogs(a: readonly ReviewRecord[], b: readonly ReviewRecord[]): ReviewRecord[] {
  return [...a, ...newRecords(a, b)].sort((x, y) => x.reviewedAt - y.reviewedAt || (x.id < y.id ? -1 : 1));
}
