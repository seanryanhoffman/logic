import type { ProgramCard } from '../engine/types';
import type { AskResult, LoadResult } from './engine';
import { askFor, changesItself, judge } from './explain';

// The page's side of Prolog: one worker, started when first needed. If it doesn't answer within
// the time limit (a slow phone, or a loop the step limit can't see) it's ended and started again.

const TIME_LIMIT_MS = 20_000;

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

/** Starts Prolog, and fetches it (about 4 MB) the first time. */
export function startProlog(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = (text: string) => { stop(text); bad(new Error(text)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: string; id?: number; result?: unknown; error?: string }>) => {
      const m = e.data;
      if (m.ready) return ok();
      if (m.failed) return failed('Prolog couldn’t be loaded. It needs a connection the first time.');
      const w2 = waiting.get(m.id!);
      waiting.delete(m.id!);
      if (m.error) w2?.fail(new Error(m.error));
      else w2?.done(m.result);
    };
    w.onerror = () => failed('Prolog couldn’t be loaded. It needs a connection the first time.');
  });
  return ready;
}

type Message = { do: 'load'; program: string } | { do: 'ask'; question: string; max?: number; skip?: number };

async function send<T>(job: Message, late: T): Promise<T> {
  await startProlog();
  const id = ++seq;
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      stop('Prolog was restarted.');
      done(late);
    }, TIME_LIMIT_MS);
    const end = <A>(f: (a: A) => void) => (a: A) => { clearTimeout(timer); f(a); };
    waiting.set(id, { done: end(done as (r: unknown) => void), fail: end(fail) });
    worker!.postMessage({ ...job, id });
  });
}

let owner: unknown = null;

/** Puts a program into a fresh Prolog. `by` marks whose program it is, for `stillLoaded`. */
export function loadProgram(program: string, by: unknown = null): Promise<LoadResult> {
  owner = by;
  return send({ do: 'load', program }, { notes: [], stopped: 'time', output: '' });
}

/** Whether the program that `by` loaded is still the one in place, with anything it has remembered since. */
export const stillLoaded = (by: unknown): boolean => owner === by && worker !== null;

/** Asks the loaded program a question. */
export const askProlog = (question: string, max?: number, skip?: number): Promise<AskResult> =>
  send({ do: 'ask', question, max, skip }, { answers: [], more: false, stopped: 'time', error: null, output: '' });

export const join = (...parts: (readonly string[] | string | undefined)[]): string => parts.map((p) => (typeof p === 'string' ? p : (p ?? []).join('\n'))).filter(Boolean).join('\n');

/** Notes about the learner's own part, which is the first `own` lines. An error further down comes from
 *  their last clause running on into the card's part. */
function ownNotes(load: LoadResult, own: number): LoadResult {
  return { ...load, notes: load.notes.filter((n) => n.line <= own || n.kind === 'error').map((n) => ({ ...n, line: Math.min(n.line, own) })) };
}

/** Runs a card's tests on the learner's program: what's wrong with it, or null when they all pass. */
export async function tryProgram(card: ProgramCard, program: string): Promise<{ load: LoadResult; problem: string | null }> {
  let loaded: string | null = null;
  let load: LoadResult = { notes: [], stopped: 'none', output: '' };
  for (const t of card.tests) {
    // The learner's part comes first, so line numbers in messages match the editor.
    const text = join(program, t.with ?? card.given);
    if (text !== loaded || changesItself(text)) {
      load = ownNotes(await loadProgram(text), program.split('\n').length);
      loaded = text;
      if (load.notes.some((n) => n.kind === 'error')) return { load, problem: 'load' };
      if (load.stopped !== 'none') return { load, problem: 'Loading the program never finished.' };
    }
    const problem = judge(t, await askProlog(t.ask, askFor(t)));
    if (problem) return { load, problem };
  }
  return { load, problem: null };
}
