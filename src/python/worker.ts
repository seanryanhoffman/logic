import { loadPyodide } from 'pyodide';
import { createEngine, type PyodideLike, type RunJob } from './engine';

// Python runs here, away from the page, so a program that never ends can't freeze the app.

export type Job = { id: number; do: 'run'; job: RunJob } | { id: number; do: 'ask'; ask: string; input?: string[] } | { id: number; do: 'problog'; program: string };

// Pyodide fetches its own files, so they keep their names and sit in a folder named after its version.
const engine = loadPyodide({ indexURL: `${import.meta.env.BASE_URL}pyodide/${__PYODIDE_VERSION__}/` }).then((py) => createEngine(py as unknown as PyodideLike));
engine.then(() => postMessage({ ready: true }), (e: unknown) => postMessage({ failed: e instanceof Error ? e.message : String(e) }));

onmessage = async (e: MessageEvent<Job>) => {
  const m = e.data;
  try {
    const py = await engine;
    if (m.do === 'problog' && !py.hasProblog) {
      const r = await fetch(`${import.meta.env.BASE_URL}problog/problog-2.3.0.zip`).catch(() => null);
      if (!r?.ok) return postMessage({ id: m.id, failed: 'ProbLog couldn’t be loaded. It needs a connection the first time.' });
      py.addProblog(new Uint8Array(await r.arrayBuffer()));
    }
    postMessage({ id: m.id, result: m.do === 'run' ? py.run(m.job) : m.do === 'ask' ? py.ask(m.ask, m.input) : py.problog(m.program) });
  } catch (err) {
    // A crash of the whole of Python (it can happen when memory runs out): start again.
    postMessage({ id: m.id, crashed: err instanceof Error ? err.message : String(err) });
  }
};
