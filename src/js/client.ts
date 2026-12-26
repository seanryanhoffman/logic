import type { CodeCard, PythonTest } from '../engine/types';
import { withShared } from '../python/files';
import type { AskResult, RunJob, RunResult } from './engine';
import { jobFor, judge } from './explain';
import type { Message } from './worker';

// The page's side of the learner's JavaScript: one worker, started when first needed. If it doesn't
// answer within the time limit it's ended and started again.

const TIME_LIMIT_MS = 20_000;
const NOT_LOADED = 'The JavaScript engine couldn’t be loaded. It needs a connection the first time.';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
let owner: unknown = null;
const waiting = new Map<number, { done: (r: unknown) => void; fail: (e: Error) => void }>();

function stop(message: string): void {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const w of waiting.values()) w.fail(new Error(message));
  waiting.clear();
}

/** Starts the engine, and fetches it (half a megabyte) the first time. */
export function startJs(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = () => { stop(NOT_LOADED); bad(new Error(NOT_LOADED)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: true; id?: number; result?: unknown; crashed?: string }>) => {
      const m = e.data;
      if (m.ready) return ok();
      if (m.failed) return failed();
      const job = waiting.get(m.id!);
      waiting.delete(m.id!);
      if (m.crashed) {
        job?.fail(new Error('That was too much for the engine, probably for its memory. It’s been started again.'));
        stop('The engine was restarted.');
      } else job?.done(m.result);
    };
    w.onerror = failed;
  });
  return ready;
}

async function send<T>(job: Message, late: T): Promise<T> {
  await startJs();
  const id = ++seq;
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      stop('The engine was restarted.');
      done(late);
    }, TIME_LIMIT_MS);
    const end = <A>(f: (a: A) => void) => (a: A) => { clearTimeout(timer); f(a); };
    waiting.set(id, { done: end(done as (r: unknown) => void), fail: end(fail) });
    worker!.postMessage({ ...job, id });
  });
}

/** Runs a program from a fresh start. `by` marks whose it is, for `stillRunning`. */
export async function runJs(job: RunJob, by: unknown = null): Promise<RunResult> {
  owner = by;
  return send({ do: 'run', job: { ...job, files: await withShared(job.files) } }, { said: '', error: null, stopped: true, asks: [] });
}

export const stillRunning = (by: unknown): boolean => owner === by && worker !== null;

/** One line after the program that ran last. */
export const askJs = (ask: string): Promise<AskResult> => send({ do: 'ask', ask }, { value: null, error: null, stopped: true, said: '', same: null });

export interface Tried { problem: string | null; result: RunResult | null }

/** Runs a card's tests on the learner's program, up to the first that fails. */
export async function tryJs(card: Pick<CodeCard, 'given' | 'files' | 'without' | 'file'> & { tests: PythonTest[] }, program: string): Promise<Tried> {
  let result: RunResult | null = null;
  for (const t of card.tests) {
    result = await runJs({ ...jobFor(t, card.given, card.files, program, card.file), without: card.without });
    const problem = judge(t, result, program);
    if (problem) return { problem, result };
  }
  return { problem: null, result };
}
