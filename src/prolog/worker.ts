import type { SwiplFactory, PrologEngine } from './engine';
import { createEngine } from './engine';
import swipl from 'swipl-wasm/dist/swipl/swipl-web.js';
import dataUrl from 'swipl-wasm/dist/swipl/swipl-web.data?url';
import wasmUrl from 'swipl-wasm/dist/swipl/swipl-web.wasm?url';

// Prolog runs here, away from the page, so a program that never ends can't freeze the app. Every
// program is loaded into a fresh Prolog, so nothing is left over from the one before.

export type Job = { id: number; do: 'load'; program: string } | { id: number; do: 'ask'; question: string; max?: number; skip?: number };

async function get(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't load Prolog (${res.status}).`);
  return res.arrayBuffer();
}

const files = Promise.all([get(wasmUrl).then((b) => WebAssembly.compile(b)), get(dataUrl)]);
const fresh = async (): Promise<PrologEngine> => {
  const [wasm, data] = await files;
  return createEngine(swipl as unknown as SwiplFactory, {
    getPreloadedPackage: () => data.slice(0),
    instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
      void WebAssembly.instantiate(wasm, imports).then((i) => done(i, wasm));
      return {};
    },
  });
};

// One is always started ahead, so loading a program doesn't have to wait for it.
let spare: Promise<PrologEngine> | null = fresh();
let current: Promise<PrologEngine> | null = null;
spare.then(() => postMessage({ ready: true }), (e: unknown) => postMessage({ failed: e instanceof Error ? e.message : String(e) }));

let queue: Promise<void> = Promise.resolve();
onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  queue = queue.then(async () => {
    try {
      if (job.do === 'load') {
        current = spare ?? fresh();
        spare = null;
        const r = (await current).load(job.program);
        postMessage({ id: job.id, result: r });
        spare = fresh();
        spare.catch(() => { spare = null; });
      } else {
        current ??= fresh();
        postMessage({ id: job.id, result: (await current).ask(job.question, job.max, job.skip) });
      }
    } catch (err) {
      postMessage({ id: job.id, error: err instanceof Error ? err.message : String(err) });
    }
  });
};
