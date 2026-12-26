import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import base from '@jitl/quickjs-wasmfile-release-sync';
import wasmLocation from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { createEngine, type RunJob } from './engine';

// The learner's JavaScript runs here, in QuickJS, away from the page and from the app's own JavaScript.

export type Message = { do: 'run'; job: RunJob } | { do: 'ask'; ask: string };

const engine = createEngine(() => newQuickJSWASMModuleFromVariant(newVariant(base, { wasmLocation })));
engine.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));

onmessage = async (e: MessageEvent<Message & { id: number }>) => {
  const m = e.data;
  try {
    const js = await engine;
    postMessage({ id: m.id, result: m.do === 'run' ? await js.run(m.job) : await js.ask(m.ask) });
  } catch (err) {
    postMessage({ id: m.id, crashed: err instanceof Error ? err.message : String(err) });
  }
};
