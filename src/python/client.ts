import type { CodeCard, PythonTest } from '../engine/types';
import type { AskResult, RunJob, RunResult, SolveResult } from './engine';
import { jobFor, judge } from './explain';
import { withShared } from './files';

// The page's side of Python: one worker, started when first needed. If it doesn't answer within the
// time limit (a slow phone, or work the step limit can't see) it's ended and started again.

const TIME_LIMIT_MS = 20_000;
const NOT_LOADED = 'Python couldn’t be loaded. It needs a connection the first time.';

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

/** Starts Python, and fetches it (about 14 MB, 6 MB over the network) the first time. */
export function startPython(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = () => { stop(NOT_LOADED); bad(new Error(NOT_LOADED)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: string; id?: number; result?: unknown; crashed?: string }>) => {
      const m = e.data;
      if (m.ready) return ok();
      if (m.failed && m.id === undefined) return failed();
      const job = waiting.get(m.id!);
      waiting.delete(m.id!);
      if (m.failed) job?.fail(new Error(m.failed));
      else if (m.crashed) {
        job?.fail(new Error('That was too much for Python, probably for its memory. It’s been started again.'));
        stop('Python was restarted.');
      } else job?.done(m.result);
    };
    w.onerror = failed;
  });
  return ready;
}

type Message = { do: 'run'; job: RunJob } | { do: 'ask'; ask: string; input?: string[] } | { do: 'problog'; program: string };

async function send<T>(job: Message, late: T): Promise<T> {
  await startPython();
  const id = ++seq;
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      stop('Python was restarted.');
      done(late);
    }, TIME_LIMIT_MS);
    const end = <A>(f: (a: A) => void) => (a: A) => { clearTimeout(timer); f(a); };
    waiting.set(id, { done: end(done as (r: unknown) => void), fail: end(fail) });
    worker!.postMessage({ ...job, id });
  });
}

let owner: unknown = null;

/** Runs a program from a fresh start. `by` marks whose it is, for `stillRunning`. */
export async function runPython(job: RunJob, by: unknown = null): Promise<RunResult> {
  owner = by;
  return send({ do: 'run', job: { ...job, files: await withShared(job.files) } }, { out: '', said: '', error: null, stopped: true, asks: [] });
}

/** Whether the names from the program that `by` ran are still there to be asked about. */
export const stillRunning = (by: unknown): boolean => owner === by && worker !== null;

/** One line typed after the program that ran last. */
export const askPython = (ask: string, input?: string[]): Promise<AskResult> =>
  send({ do: 'ask', ask, input }, { value: null, error: null, stopped: true, out: '', said: '', same: null, steps: 0 });

/** Answers a ProbLog program's queries. The names of the Python program that ran last stay. */
export const runProblog = (program: string): Promise<SolveResult> => send({ do: 'problog', program }, { stopped: true });

export interface Tried {
  /** What's wrong, in lesson markup; 'error' when the program itself stops with one; null when all is well. */
  problem: string | null;
  result: RunResult | null;
}

/** Runs a card's tests on the learner's program, up to the first that fails. */
export async function tryPython(card: Pick<CodeCard, 'given' | 'files' | 'without'> & { tests: PythonTest[] }, program: string): Promise<Tried> {
  let result: RunResult | null = null;
  for (const t of card.tests) {
    result = await runPython({ ...jobFor(t, card.given, card.files, program), without: card.without });
    const problem = judge(t, result);
    if (problem) return { problem, result };
  }
  return { problem: null, result };
}
