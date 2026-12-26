// JavaScript for the lessons, run by QuickJS: a separate JavaScript engine compiled to WebAssembly.
// A learner's program can't reach the app, its storage or the internet from there. The same code
// runs in the app's worker (worker.ts) and in the tests. A runaway program is stopped after a
// fixed amount of work, not after a time, so the result is the same on every device.

import type { QuickJSContext, QuickJSHandle, QuickJSRuntime, QuickJSWASMModule } from 'quickjs-emscripten-core';
import prelude from './prelude.js?raw';
import { asMain, isExpression, uses } from './source';

export interface JsError {
  /** TypeError, SyntaxError, …; 'thrown' for a thrown value that isn't an Error. */
  type: string;
  text: string;
  /** The line of the learner's program; 0 when it isn't in there. */
  line: number;
  col: number;
  /** The file it happened in, when that isn't the learner's program. */
  file?: string;
}

export interface AskResult {
  /** As a program would write it; null for undefined. */
  value: string | null;
  error: JsError | null;
  stopped: boolean;
  said: string;
  /** Whether it's the value the test wants. */
  same: boolean | null;
}

export interface RunResult {
  said: string;
  error: JsError | null;
  stopped: boolean;
  asks: AskResult[];
  /** The first name the program uses that the job doesn't allow. */
  banned?: { name: string; line: number } | null;
}

export interface RunJob {
  program: string;
  /** Code that runs first, in the same names; with `file`, the code that uses the learner's file. */
  given?: string;
  /** Other files: modules to import, or data to fetch. */
  files?: Record<string, string>;
  /** The learner's program is this file, and `given` is what runs. */
  file?: string;
  asks?: { ask: string; gives?: string }[];
  /** Names, properties, operators and kinds of statement the program may not use. */
  without?: string[];
}

export interface JsEngine {
  run(job: RunJob): Promise<RunResult>;
  /** One line after the program that ran last. */
  ask(text: string, gives?: string): Promise<AskResult>;
}

/** How often the engine may look up from its work; it does so about every ten thousand steps. */
const LOOKS = 4_000;
const MOST_TURNS = 200_000;
const MOST_TIMERS = 10_000;
const MOST_TEXT = 200_000;
/** Strict, as in a module, and with `await` allowed anywhere. */
const FLAGS = 8 | 128;
const MAIN = 'program';

/** `load` brings a fresh copy of QuickJS: one that was stopped halfway isn't used again. */
export async function createEngine(load: () => Promise<QuickJSWASMModule>): Promise<JsEngine> {
  let quickjs = await load();
  let spoiled = false;
  let rt: QuickJSRuntime | null = null;
  let cx: QuickJSContext;
  let tools: Record<'show' | 'canon' | 'next' | 'describe', QuickJSHandle>;
  let looks = 0;
  let over = false;
  let said = '';
  let mine = MAIN;

  async function clear() {
    if (rt && !spoiled) {
      try {
        for (const h of Object.values(tools)) h.dispose();
        cx.dispose();
        rt.dispose();
      } catch {
        spoiled = true;
      }
    }
    rt = null;
    if (spoiled) quickjs = await load();
    spoiled = false;
  }

  async function start(files: Record<string, string>) {
    await clear();
    looks = 0;
    over = false;
    const r = quickjs.newRuntime();
    rt = r;
    r.setMemoryLimit(128 * 1024 * 1024);
    // Enough for calls about 1,300 deep. The browser's own stack has to hold them too, and phones have less of it.
    r.setMaxStackSize(256 * 1024);
    r.setInterruptHandler(() => (over ||= ++looks > LOOKS));
    r.setModuleLoader(
      (name) => files[name] ?? { error: new Error(`there is no file ${name}`) },
      (_from, name) => name.replace(/^\.\//, ''),
    );
    cx = r.newContext();
    const say = cx.newFunction('say', (h) => {
      said += `${cx.getString(h)}\n`;
      if (said.length > MOST_TEXT) { over = true; throw new Error('too much'); }
    });
    const names = cx.newObject();
    for (const [k, v] of Object.entries(files)) { const t = cx.newString(v); cx.setProp(names, k, t); t.dispose(); }
    const make = cx.unwrapResult(cx.evalCode(prelude, 'prelude'));
    const made = cx.unwrapResult(cx.callFunction(make, cx.undefined, say, names));
    tools = { show: cx.getProp(made, 'show'), canon: cx.getProp(made, 'canon'), next: cx.getProp(made, 'next'), describe: cx.getProp(made, 'describe') };
    for (const h of [say, names, make, made]) h.dispose();
  }

  const call = (tool: QuickJSHandle, v: QuickJSHandle): string | null => {
    const r = cx.callFunction(tool, cx.undefined, v);
    if (r.error) { r.error.dispose(); return null; }
    const out = cx.typeof(r.value) === 'string' ? cx.getString(r.value) : null;
    r.value.dispose();
    return out;
  };

  function errorOf(h: QuickJSHandle): JsError {
    const d = JSON.parse(call(tools.describe, h) ?? '{"type":"Error","text":"","stack":""}') as { type: string; text: string; stack: string };
    h.dispose();
    let { type, text } = d;
    if (type === 'InternalError' && /stack overflow/.test(text)) [type, text] = ['RangeError', 'too much recursion'];
    // The first place in the learner's own program, or else in another file.
    const places = [...d.stack.matchAll(/([\w./-]+):(\d+):(\d+)\)?$/gm)].map((m) => ({ file: m[1]!, line: Number(m[2]), col: Number(m[3]) }))
      .filter((p) => p.file !== 'prelude' && !p.file.startsWith('<'));
    const at = places.find((p) => p.file === mine) ?? places[0];
    return { type, text, line: at?.line ?? 0, col: at?.col ?? 0, ...(at && at.file !== mine ? { file: at.file } : {}) };
  }

  /** Lets everything that waits have its turn: promises first, then the next timer. */
  function settle(): JsError | null {
    let turns = 0;
    for (let n = 0; ; n++) {
      while (rt!.hasPendingJob()) {
        const jobs = rt!.executePendingJobs(1000);
        if (jobs.error) return over ? (jobs.error.dispose(), null) : errorOf(jobs.error);
        if ((turns += jobs.value) > MOST_TURNS) over = true;
        if (over) return null;
      }
      if (n > MOST_TIMERS) { over = true; return null; }
      const r = cx.callFunction(tools.next, cx.undefined);
      if (r.error) return errorOf(r.error);
      const more = cx.dump(r.value) as boolean;
      r.value.dispose();
      if (!more) return null;
    }
  }

  /** Runs some code to its end. `use` gets the value it came to. */
  function evaluate<T>(code: string, name: string, use?: (v: QuickJSHandle) => T): { error: JsError | null; value?: T } {
    try {
      return evaluated(code, name, use);
    } catch (e) {
      // The browser ran out of stack before QuickJS did.
      spoiled = true;
      if (!(e instanceof RangeError)) throw e;
      return { error: { type: 'RangeError', text: 'too much recursion', line: 0, col: 0 } };
    }
  }

  function evaluated<T>(code: string, name: string, use?: (v: QuickJSHandle) => T): { error: JsError | null; value?: T } {
    looks = 0;
    over = false;
    const r = cx.evalCode(code, name, FLAGS);
    spoiled ||= over;
    if (r.error) return { error: errorOf(r.error) };
    const promise = r.value;
    const late = settle();
    try {
      spoiled ||= over;
      if (late) return { error: late };
      const s = cx.getPromiseState(promise);
      if (s.type === 'rejected') return { error: errorOf(s.error) };
      if (s.type === 'pending') return { error: over ? null : { type: 'waiting', text: '', line: 0, col: 0 } };
      // With `await` allowed, the engine hands back { value: … }.
      const box = s.value;
      const v = cx.getProp(box, 'value');
      if (box !== promise) box.dispose();
      const value = use?.(v);
      v.dispose();
      return { error: null, value };
    } finally {
      promise.dispose();
    }
  }

  const took = () => { const s = said; said = ''; return s; };

  function ask(text: string, gives?: string): AskResult {
    took();
    const code = isExpression(text) ? `(${text}\n)` : text;
    let canon: string | null = null;
    const r = evaluate(code, 'question', (v) => { canon = call(tools.canon, v); return call(tools.show, v); });
    const out: AskResult = { value: r.error || over ? null : r.value ?? null, error: over ? null : r.error, stopped: over, said: took(), same: null };
    if (gives !== undefined && !out.error && !out.stopped) {
      const want = isExpression(gives) ? evaluate(`(${gives}\n)`, 'answer', (v) => call(tools.canon, v)) : null;
      out.same = (out.value ?? 'undefined') === gives || (!!want && !want.error && want.value === canon);
      took();
    }
    return out;
  }

  return {
    async ask(text, gives) {
      if (!rt || spoiled) await start({});
      return ask(text, gives);
    },
    async run(job) {
      const files = { ...job.files };
      mine = job.file ?? MAIN;
      if (job.file) files[job.file] = job.program;
      await start(files);
      took();
      const result: RunResult = { said: '', error: null, stopped: false, asks: [] };
      if (job.without?.length) result.banned = uses(job.program, job.without);
      const parts: [string, string][] = job.file ? [[job.given ?? `await import(${JSON.stringify(`./${job.file}`)})`, 'given']] : [...(job.given ? [[job.given, 'given'] as [string, string]] : []), [job.program, MAIN]];
      for (const [code, name] of parts) {
        const r = evaluate(asMain(code), name);
        result.said += took();
        result.stopped = over;
        result.error = over ? null : r.error;
        if (result.error || result.stopped) return result;
      }
      result.asks = (job.asks ?? []).map((a) => ask(a.ask, a.gives));
      return result;
    },
  };
}
