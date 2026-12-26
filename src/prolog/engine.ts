// SWI-Prolog, compiled to WebAssembly (swipl-wasm), behind a small interface: load a program, then
// ask it questions. The same code runs in the app's worker (worker.ts) and in the tests, so a
// program that passes its tests there passes in the app. A runaway question is stopped after a
// fixed number of steps, not after a time, so the result is the same on every device.

import type { Prolog } from 'swipl-wasm/dist/common';
import driver from './driver.pl?raw';

export interface Note {
  kind: 'error' | 'warning';
  type: string;
  /** What it's about: a predicate like foo/2, variable names, a syntax error's name. */
  about: string;
  line: number;
  /** Prolog's own wording. */
  text: string;
}

export interface LoadResult {
  notes: Note[];
  stopped: 'none' | 'steps' | 'time';
  /** What the program printed while loading. */
  output: string;
}

export interface AskResult {
  /** Each like "X = a, Y = b", or "true". None means the answer is false. */
  answers: string[];
  /** Whether there are more answers after these. */
  more: boolean;
  /** 'steps' or 'time' when it was cut off; the answers found before that are kept. */
  stopped: 'none' | 'steps' | 'time';
  error: Omit<Note, 'kind'> | null;
  output: string;
}

export interface PrologEngine {
  load(program: string): LoadResult;
  ask(question: string, max?: number, skip?: number): AskResult;
}

export type SwiplFactory = (options: Record<string, unknown>) => Promise<{ prolog: Prolog; FS: { writeFile(path: string, text: string): void } }>;

/** Steps ("inferences") a question may take: a few seconds on a phone. */
export const STEP_LIMIT = 10_000_000;
const OUTPUT_LIMIT = 8_000;

const HALTED: AskResult = { answers: [], more: false, stopped: 'none', error: { type: 'halt', about: '', line: 0, text: 'Prolog was halted.' }, output: '' };

/** Starts a fresh Prolog. `options` say where its files come from. */
export async function createEngine(factory: SwiplFactory, options: Record<string, unknown>): Promise<PrologEngine> {
  let lines: string[] = [];
  let size = 0;
  const print = (s: string) => {
    size += s.length + 1;
    if (size <= OUTPUT_LIMIT) lines.push(s);
    else if (lines[lines.length - 1] !== '…') lines.push('…');
  };
  const swipl = await factory({ ...options, arguments: ['-q', '--no-tty'], print, printErr: print, stdin: () => null });
  swipl.FS.writeFile('/driver.pl', driver);
  swipl.prolog.query("use_module('/driver.pl')").once();
  let dead = false;
  const take = () => {
    const out = lines.join('\n');
    lines = [];
    size = 0;
    return out;
  };
  take();
  const call = (goal: string, input: Record<string, unknown>): unknown => {
    if (dead) return null;
    try {
      const r = swipl.prolog.query(goal, input).once() as { J?: unknown };
      return JSON.parse(String(r.J));
    } catch {
      dead = true; // halt, or a crash: this Prolog can't be used again
      return null;
    }
  };
  return {
    load(program) {
      const r = call('app:app_load(P, J)', { P: program }) as Omit<LoadResult, 'output'> | null;
      return r ? { ...r, output: take() } : { notes: [{ kind: 'error', type: 'halt', about: '', line: 0, text: HALTED.error!.text }], stopped: 'none', output: take() };
    },
    ask(question, max = 20, skip = 0) {
      const text = tidyQuestion(question);
      if (!text) return { ...HALTED, error: { type: 'empty', about: '', line: 0, text: 'No question.' } };
      const r = call(`app:app_ask(Q, ${max}, ${STEP_LIMIT}, ${skip}, J)`, { Q: text }) as Omit<AskResult, 'output'> | null;
      return r ? { ...r, output: take() } : { ...HALTED, output: take() };
    },
  };
}

/** A question as typed, without the prompt or the final full stop. */
export function tidyQuestion(q: string): string {
  return q.trim().replace(/^\?-\s*/, '').replace(/(?<![.\w'"\]}]\s*\.)\.\s*$/, '').trim();
}
