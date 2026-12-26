// Python, compiled to WebAssembly (Pyodide), behind a small interface: run a program, then look at
// what it made. The same code runs in the app's worker (worker.ts) and in the tests, so a program
// that passes its tests there passes in the app. A runaway program is stopped after a fixed number
// of steps, not after a time, so the result is the same on every device.

import driver from './driver.py?raw';
import solver from '../prob/driver.py?raw';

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
  /** Jumps and calls it took: about one for each time round a loop and each call. The same on every device. */
  steps: number;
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
  /** The first name the program uses that the job doesn't allow. */
  banned?: { name: string; line: number } | null;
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
  /** Names the program may not use; `in` stands for asking whether something is in a list. */
  without?: string[];
  /** Report the folder afterwards. */
  leaves?: boolean;
}

export interface PythonEngine {
  run(job: RunJob): RunResult;
  ask(text: string, input?: string[]): AskResult;
  /** Answers a ProbLog program's queries. ProbLog has to be put in place first, with `addProblog`. */
  problog(program: string): SolveResult;
  readonly hasProblog: boolean;
  addProblog(zip: Uint8Array): void;
}

/** What came of a ProbLog program: each query with its chance as a fraction, or what went wrong. */
export interface SolveResult {
  answers?: [string, string][];
  /** The chance of the evidence. */
  evidence?: string;
  error?: string;
  text?: string;
  line?: number;
  stopped?: boolean;
}

/** Jumps and calls a program may make: about a second on a laptop, a few on a phone. */
export const STEP_LIMIT = 3_000_000;

export interface PyodideLike {
  runPython(code: string): unknown;
  globals: { get(name: string): (job: string) => string };
  unpackArchive(buffer: Uint8Array, format: string, options: { extractDir: string }): void;
}

export function createEngine(py: PyodideLike): PythonEngine {
  py.runPython(driver);
  const run = py.globals.get('run');
  const ask = py.globals.get('ask');
  let solve: ((job: string) => string) | null = null;
  return {
    get hasProblog() { return solve !== null; },
    addProblog(zip) {
      if (solve) return;
      py.unpackArchive(zip, 'zip', { extractDir: '/lib/problog' });
      py.runPython(`import sys, types, warnings; sys.path.append('/lib/problog'); warnings.filterwarnings('ignore', category=SyntaxWarning)
problog_driver = types.ModuleType('problog_driver'); exec(compile(${JSON.stringify(solver)}, 'problog_driver', 'exec'), problog_driver.__dict__)
def problog(job):
    job = json.loads(job)
    value, error, stopped = _do(lambda: problog_driver.solve(job['program']), 'program', job['steps'])
    _out.take()
    return value if value else json.dumps({'stopped': True} if stopped else {'error': error['type'] if error else 'Unknown', 'text': error['text'] if error else ''})`);
      solve = py.globals.get('problog');
    },
    problog: (program) => {
      if (!solve) throw new Error('ProbLog isn’t in place yet.');
      return JSON.parse(solve(JSON.stringify({ program, steps: STEP_LIMIT }))) as SolveResult;
    },
    run: (job) => JSON.parse(run(JSON.stringify({ ...job, steps: STEP_LIMIT }))) as RunResult,
    ask: (text, input) => JSON.parse(ask(JSON.stringify({ ask: text, input, steps: STEP_LIMIT }))) as AskResult,
  };
}
