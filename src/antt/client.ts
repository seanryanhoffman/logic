import type { AnttRun } from './engine';

// The page's side of AnTT: one worker, started when first needed. If it doesn't answer in time it's ended.

const TIME_LIMIT_MS = 60_000;
const NOT_LOADED = 'AnTT couldn’t be loaded. It needs a connection the first time.';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
const waiting = new Map<number, { done: (r: AnttRun) => void; fail: (e: Error) => void }>();

function stop(message: string): void {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const w of waiting.values()) w.fail(new Error(message));
  waiting.clear();
}

/** Starts AnTT, and fetches it the first time. */
export function startAntt(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = () => { stop(NOT_LOADED); bad(new Error(NOT_LOADED)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: true; id?: number; result?: AnttRun }>) => {
      if (e.data.ready) return ok();
      if (e.data.failed) return failed();
      waiting.get(e.data.id!)?.done(e.data.result!);
      waiting.delete(e.data.id!);
    };
    w.onerror = failed;
  });
  return ready;
}

/** Checks one file. */
export async function checkAntt(text: string): Promise<AnttRun> {
  await startAntt();
  const id = ++seq;
  return new Promise<AnttRun>((done, fail) => {
    const late = setTimeout(() => {
      waiting.delete(id);
      stop('AnTT was restarted.');
      done({ ok: false, errors: [], holes: [], waiting: [], warnings: [], axioms: [], stopped: 'AnTT took longer than a minute, so it was stopped.' });
    }, TIME_LIMIT_MS);
    waiting.set(id, { done: (r) => { clearTimeout(late); done(r); }, fail: (e) => { clearTimeout(late); fail(e); } });
    worker!.postMessage({ id, text });
  });
}
