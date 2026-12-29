import type { SupabaseClient } from '@supabase/supabase-js';
import type { PracticeRecord } from '../engine/practice';
import type { ReviewRecord } from '../engine/types';
import type { Answer, JobBackend } from '../rattle/jobs';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { ServerRecord, SyncBackend } from './sync';

// The real server: two append-only tables, `logic_reviews` and `logic_practice`, readable and
// writable only by their owner.

const TABLE = 'logic_reviews';

interface Row {
  id: string;
  card_id: string;
  rating: 1 | 2 | 3 | 4;
  reviewed_at: number;
  duration_ms: number;
  device_id: string;
  scheduler: string;
  seq: number;
  created_at: string;
}

let client: Promise<SupabaseClient> | undefined;

/** The client, loaded only when sync is used, so the app's first load stays small. */
export function getClient(): Promise<SupabaseClient> {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }),
  );
  return client;
}

export function reviewBackend(sb: SupabaseClient): SyncBackend<ReviewRecord> {
  return {
    async push(records: readonly ReviewRecord[]) {
      const rows = records.map((r) => ({
        id: r.id,
        card_id: r.cardId,
        rating: r.rating,
        reviewed_at: r.reviewedAt,
        duration_ms: r.durationMs,
        device_id: r.deviceId,
        scheduler: r.scheduler,
      }));
      const { error } = await sb.from(TABLE).upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async pull(after: number, limit: number): Promise<ServerRecord<ReviewRecord>[]> {
      const { data, error } = await sb
        .from(TABLE)
        .select('id, card_id, rating, reviewed_at, duration_ms, device_id, scheduler, seq, created_at')
        .gt('seq', after)
        .order('seq')
        .limit(limit);
      if (error) throw new Error(error.message);
      return (data as Row[]).map((x) => ({
        seq: Number(x.seq),
        receivedAt: Date.parse(x.created_at),
        record: {
          id: x.id,
          cardId: x.card_id,
          rating: x.rating,
          reviewedAt: Number(x.reviewed_at),
          durationMs: x.duration_ms,
          deviceId: x.device_id,
          scheduler: x.scheduler,
        },
      }));
    },
  };
}

/** The practice log. The server keeps each record whole, so a new field needs no change there. */
export function practiceBackend(sb: SupabaseClient): SyncBackend<PracticeRecord> {
  return {
    async push(records) {
      const { error } = await sb.from('logic_practice').upsert(records.map((r) => ({ id: r.id, data: r })), { onConflict: 'user_id,id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async pull(after, limit) {
      const { data, error } = await sb.from('logic_practice').select('data, seq, created_at').gt('seq', after).order('seq').limit(limit);
      if (error) throw new Error(error.message);
      return (data as { data: PracticeRecord; seq: number; created_at: string }[]).map((x) => ({ seq: Number(x.seq), receivedAt: Date.parse(x.created_at), record: x.data }));
    },
  };
}

/** Rattle programs for the learner's own runner. */
export function jobBackend(sb: SupabaseClient): JobBackend {
  return {
    async add(job) {
      const { error } = await sb.from('rattle_jobs').insert({ id: job.id, crate: job.crate });
      if (error) throw new Error(error.message);
    },
    async answer(id) {
      const { data, error } = await sb.from('rattle_answers').select('answer').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return (data as { answer: Answer } | null)?.answer ?? null;
    },
  };
}

/** The page the sign-in link returns to: wherever the app is served. */
export const returnUrl = () => `${location.origin}${import.meta.env.BASE_URL}`;
