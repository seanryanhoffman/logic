import init from '@sqlite.org/sqlite-wasm';
import { createEngine, type SqlEngine } from '../src/sql/engine';

let engine: Promise<SqlEngine> | null = null;

/** SQLite in Node, from the same package the app ships. One is enough: every run has a database of its own. */
export const sqlite = (): Promise<SqlEngine> => (engine ??= (init as unknown as (o: object) => ReturnType<typeof init>)({ print: () => {}, printErr: () => {} }).then(createEngine));
