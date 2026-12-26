// WebPPL behind a small interface: run a program, get back the distribution (or value) it ends with.
// The same code runs in the app's worker (webppl.worker.ts) and in the tests. A program that never
// ends is stopped after a fixed number of steps, and chance is seeded, so a run can be repeated.

export const WEBPPL_FILE = 'webppl-0.9.15.js';
/** Steps of WebPPL's own runner: a few seconds on a laptop. */
export const WEBPPL_STEPS = 4_000_000;

export interface Outcome1 { value: unknown; p: number }
export interface WebpplResult {
  /** Every value with its chance, the likeliest first; when the program ends with a distribution. */
  dist?: Outcome1[];
  /** Anything else it ends with. */
  value?: unknown;
  /** What display(…) printed. */
  out: string[];
  error?: { text: string; line: number };
  stopped?: boolean;
}

interface Dist { support?: () => unknown[]; score: (v: unknown) => number; isContinuous?: boolean; meta?: { name?: string } }
interface Options { seed: number; steps: number; done: (value: unknown) => void; failed: (e: unknown) => void; stopped: () => void }
type Run = (code: string, options: Options) => void;

const isDist = (v: unknown): v is Dist => typeof v === 'object' && v !== null && typeof (v as Dist).score === 'function';
const MOST = 200;

/** Puts WebPPL in place from its source text. */
export function createWebppl(source: string): (code: string, seed?: number) => WebpplResult {
  (0, eval)(source); // eslint-disable-line no-eval -- it's our own file, and it sets webpplRun
  const run = (globalThis as unknown as { webpplRun: Run }).webpplRun;
  return (code, seed = 1) => {
    const result: WebpplResult = { out: [] };
    const { log, error } = console;
    console.log = (...x: unknown[]) => { if (result.out.length < MOST) result.out.push(x.map((v) => (typeof v === 'string' ? v : writeValue(v))).join(' ')); };
    console.error = () => undefined;
    try {
      run(code, {
        seed,
        steps: WEBPPL_STEPS,
        done: (v) => Object.assign(result, isDist(v) ? readDist(v) : { value: v }),
        failed: (e) => { result.error = readError(e, code); },
        stopped: () => { result.stopped = true; },
      });
    } catch (e) {
      result.error = readError(e, code);
    } finally {
      Object.assign(console, { log, error });
    }
    return JSON.parse(JSON.stringify(result, (_, v: unknown) => (typeof v === 'function' ? 'a function' : v === undefined ? null : v))) as WebpplResult;
  };
}

function readDist(d: Dist): Partial<WebpplResult> {
  if (!d.support || d.isContinuous) return { value: `a ${d.meta?.name ?? 'continuous'} distribution` };
  const all = d.support().map((value) => ({ value, p: Math.exp(d.score(value)) })).filter((x) => x.p > 0);
  return { dist: all.sort((a, b) => b.p - a.p).slice(0, MOST) };
}

function readError(e: unknown, code: string): { text: string; line: number } {
  const x = e as { message?: string; description?: string; lineNumber?: number; wpplCallStack?: { fileName: string; lineNumber: number }[] };
  // An unknown name is best shown where it's written; WebPPL only knows which call it was in.
  const lost = /^(\w+) is not defined/.exec(x.message ?? '')?.[1];
  const at = lost ? code.split('\n').findIndex((l) => new RegExp(`\\b${lost}\\b`).test(l)) + 1 : 0;
  const line = x.lineNumber ?? (at || (x.wpplCallStack?.find((c) => c.fileName === 'program')?.lineNumber ?? 0));
  return { text: (x.description ?? x.message ?? String(e)).replace(/^Line \d+: /, ''), line };
}

/** A value as the app writes it: `true`, `"red"`, `[1, 2]`, `{rain: true}`. */
export function writeValue(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(writeValue).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${k}: ${writeValue(x)}`).join(', ')}}`;
  if (typeof v === 'number') return String(Number(v.toPrecision(6)));
  return typeof v === 'string' ? JSON.stringify(v) : String(v);
}

/** The same kind of thing, whatever order an object's names come in. */
export const valueKey = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : typeof x === 'number' ? Number(x.toPrecision(9)) : x));
