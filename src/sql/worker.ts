import init from '@sqlite.org/sqlite-wasm';
import { createEngine, type SqlJob } from './engine';

// SQLite runs here, away from the page, so a query that never ends can't freeze the app.

export type Job = { id: number; do: 'run'; job: SqlJob } | { id: number; do: 'describe'; setup: string; rows?: number };

// It's asked to keep quiet: its remarks about storage it can't use here aren't anyone's concern.
const engine = (init as unknown as (o: object) => ReturnType<typeof init>)({ print: () => {}, printErr: () => {} }).then(createEngine);
engine.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));

onmessage = async (e: MessageEvent<Job>) => {
  const m = e.data;
  try {
    const sql = await engine;
    postMessage({ id: m.id, result: m.do === 'run' ? sql.run(m.job) : sql.describe(m.setup, m.rows) });
  } catch (err) {
    postMessage({ id: m.id, error: err instanceof Error ? err.message : String(err) });
  }
};
