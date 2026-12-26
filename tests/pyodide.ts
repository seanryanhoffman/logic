import { loadPyodide } from 'pyodide';
import { createEngine, type PyodideLike, type PythonEngine } from '../src/python/engine';

let engine: Promise<PythonEngine> | null = null;

/** Python in Node, from the same files the app ships. One is enough: every run starts afresh. */
export const python = (): Promise<PythonEngine> => (engine ??= loadPyodide().then((py) => createEngine(py as unknown as PyodideLike)));
