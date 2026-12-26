// Python, compiled to WebAssembly (Pyodide), behind a small interface: run a program, then look at
// what it made. The same code runs in the app's worker (worker.ts) and in the tests, so a program
// that passes its tests there passes in the app. A runaway program is stopped after a fixed number
// of steps, not after a time, so the result is the same on every device.

import driver from './driver.py?raw';

export interface PyError {
  /** Python's own name for it: NameError, SyntaxError, … */
  type: string;
  /** Python's own wording. */
  text: string;
  /** The line of the learner's program; 0 when it isn't in there. */
  line: number;
  col: number;
  /** Python's "Did you mean …?", if it has one. */
  suggest: string;
}

export interface AskResult {
  /** As Python writes it; null for None, or when there was none. */
  value: string | null;
  error: PyError | null;
  stopped: boolean;
  /** The screen: what was printed, and what was typed at input(). */
  out: string;
  /** Only what was printed, without prompts and typing. */
  said: string;
  /** Whether it's the value the test wants. */
  same: boolean | null;
}

export interface RunResult {
  out: string;
  said: string;
  error: PyError | null;
  stopped: boolean;
  asks: AskResult[];
  /** The program's folder afterwards, when the job had files. */
  files?: Record<string, string>;
}

export interface RunJob {
  program: string;
  /** Code that runs first, in the same names. */
  given?: string;
  /** Lines typed at input(). */
  input?: string[];
  files?: Record<string, string>;
  /** Looked at afterwards, each with the value it should have. */
  asks?: { ask: string; gives?: string }[];
  /** Report the folder afterwards. */
  leaves?: boolean;
}

export interface PythonEngine {
  run(job: RunJob): RunResult;
  ask(text: string, input?: string[]): AskResult;
}

/** Jumps and calls a program may make: about a second on a laptop, a few on a phone. */
export const STEP_LIMIT = 3_000_000;

export interface PyodideLike {
  runPython(code: string): unknown;
  globals: { get(name: string): (job: string) => string };
}

export function createEngine(py: PyodideLike): PythonEngine {
  py.runPython(driver);
  const run = py.globals.get('run');
  const ask = py.globals.get('ask');
  return {
    run: (job) => JSON.parse(run(JSON.stringify({ ...job, steps: STEP_LIMIT }))) as RunResult,
    ask: (text, input) => JSON.parse(ask(JSON.stringify({ ask: text, input, steps: STEP_LIMIT }))) as AskResult,
  };
}
