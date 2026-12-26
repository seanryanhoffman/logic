import type { WebpplResult } from './webppl';

// The page's side of WebPPL: one worker, started when first needed and restarted if it takes too long.

const TIME_LIMIT_MS = 30_000;
const NOT_LOADED = 'WebPPL couldn’t be loaded. It needs a connection the first time.';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
const waiting = new Map<number, (r: WebpplResult) => void>();

function stop(): void {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const done of waiting.values()) done({ out: [], stopped: true });
  waiting.clear();
}

export function startWebppl(): Promise<void> {
  ready ??= new Promise<void>((ok, bad) => {
    const w = new Worker(new URL('./webppl.worker.ts', import.meta.url), { type: 'module' });
    worker = w;
    const failed = () => { stop(); bad(new Error(NOT_LOADED)); };
    w.onmessage = (e: MessageEvent<{ ready?: true; failed?: true; id?: number; result?: WebpplResult }>) => {
      if (e.data.ready) return ok();
      if (e.data.failed) return failed();
      waiting.get(e.data.id!)?.(e.data.result!);
      waiting.delete(e.data.id!);
    };
    w.onerror = failed;
  });
  return ready;
}

export async function runWebppl(code: string, seed?: number): Promise<WebpplResult> {
  await startWebppl();
  const id = ++seq;
  return new Promise((done) => {
    const timer = setTimeout(stop, TIME_LIMIT_MS);
    waiting.set(id, (r) => { clearTimeout(timer); done(r); });
    worker!.postMessage({ id, code, seed });
  });
}
