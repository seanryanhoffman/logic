import type { SqlCard } from '../engine/types';
import { setupOf } from './databases';
import type { SqlJob, SqlRun, TableInfo } from './engine';
import { jobFor, judge, versions, wording, type Judged } from './explain';

// The page's side of SQLite: one worker, started when first needed. If it doesn't answer within the
// time limit (a slow phone) it's ended and started again.

const TIME_LIMIT_MS = 20_000;
const NOT_LOADED = 'SQLite couldn’t be loaded. It needs a connection the first time.';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
const waiting = new Map<number, { done: (r: unknown) => void; fail: (e: Error) => void }>();

function stop(message: string): void {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const w of waiting.values()) w.fail(new Error(message));
  waiting.clear();
}

/** Starts SQLite, and fetches it (about 1 MB) the first time. */
export function startSql(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = () => { stop(NOT_LOADED); bad(new Error(NOT_LOADED)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: true; id?: number; result?: unknown; error?: string }>) => {
      const m = e.data;
      if (m.ready) return ok();
      if (m.failed) return failed();
      const job = waiting.get(m.id!);
      waiting.delete(m.id!);
      if (m.error) job?.fail(new Error(m.error));
      else job?.done(m.result);
    };
    w.onerror = failed;
  });
  return ready;
}

async function send<T>(job: { do: 'run'; job: SqlJob } | { do: 'describe'; setup: string; rows?: number }, late: T): Promise<T> {
  await startSql();
  const id = ++seq;
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      stop('SQLite was restarted.');
      done(late);
    }, TIME_LIMIT_MS);
    const end = <A>(f: (a: A) => void) => (a: A) => { clearTimeout(timer); f(a); };
    waiting.set(id, { done: end(done as (r: unknown) => void), fail: end(fail) });
    worker!.postMessage({ ...job, id });
  });
}

/** Builds the database afresh and runs some SQL on it. */
export const runSql = (job: SqlJob): Promise<SqlRun> => send({ do: 'run', job }, { tables: [], error: null, stopped: true, steps: 0, changed: 0, then: [] });

/** The tables of a database with their first rows. */
export const describeDb = (setup: string, rows?: number): Promise<TableInfo[]> => send({ do: 'describe', setup, rows }, []);

/** Tries the learner's SQL on a card's data and then on other data: what's wrong with it, or null. */
export async function trySql(card: SqlCard, sql: string): Promise<Judged | null> {
  const words = wording(card, sql);
  if (words) return { problem: words };
  for (const data of versions(card)) {
    const setup = await setupOf(card.db, [...(card.with ?? []), ...(data ?? [])]);
    const [got, want] = [await runSql(jobFor(card, setup, sql)), await runSql(jobFor(card, setup, card.solution.join('\n')))];
    const p = judge(card, got, want, data);
    if (p?.error) p.tables = await describeDb(p.tried ? `${setup}\n${sql}` : setup, 0);
    if (p) return p;
  }
  return null;
}
