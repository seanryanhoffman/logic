import { loadPyodide } from 'pyodide';
import { createEngine, type PyodideLike, type RunJob } from './engine';

// Python runs here, away from the page, so a program that never ends can't freeze the app.

export type Job = { id: number; do: 'run'; job: RunJob } | { id: number; do: 'ask'; ask: string; input?: string[] };

// Pyodide fetches its own files, so they keep their names and sit in a folder named after its version.
const engine = loadPyodide({ indexURL: `${import.meta.env.BASE_URL}pyodide/${__PYODIDE_VERSION__}/` }).then((py) => createEngine(py as unknown as PyodideLike));
engine.then(() => postMessage({ ready: true }), (e: unknown) => postMessage({ failed: e instanceof Error ? e.message : String(e) }));

onmessage = async (e: MessageEvent<Job>) => {
  const m = e.data;
  try {
    const py = await engine;
    postMessage({ id: m.id, result: m.do === 'run' ? py.run(m.job) : py.ask(m.ask, m.input) });
  } catch (err) {
    // A crash of the whole of Python (it can happen when memory runs out): start again.
    postMessage({ id: m.id, crashed: err instanceof Error ? err.message : String(err) });
  }
};
