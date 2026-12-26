import { createWebppl, WEBPPL_FILE } from './webppl';

// WebPPL runs here, away from the page. It puts many names in the global scope, which is one more
// reason to keep it in a worker of its own.

const engine = fetch(`${import.meta.env.BASE_URL}webppl/${WEBPPL_FILE}`).then((r) => {
  if (!r.ok) throw new Error('not found');
  return r.text();
}).then(createWebppl);
engine.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));

onmessage = async (e: MessageEvent<{ id: number; code: string; seed?: number }>) => {
  const run = await engine;
  postMessage({ id: e.data.id, result: run(e.data.code, e.data.seed) });
};
