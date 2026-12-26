import { readFileSync } from 'node:fs';
import { loadPyodide } from 'pyodide';
import { createEngine, type PyodideLike, type PythonEngine } from '../src/python/engine';

let engine: Promise<PythonEngine> | null = null;

/** Python in Node, from the same files the app ships. One is enough: every run starts afresh. */
export const python = (): Promise<PythonEngine> => (engine ??= loadPyodide().then((py) => createEngine(py as unknown as PyodideLike)));

/** The same, with ProbLog in it. */
export async function problog(): Promise<PythonEngine> {
  const py = await python();
  py.addProblog(new Uint8Array(readFileSync('public/problog/problog-2.3.0.zip')));
  return py;
}
