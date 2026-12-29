import type { Crate } from '../engine/types';

// Whole Rattle programs are built and proved by a runner outside the app (runner/README.md). The app adds a job to the
// learner's own database, and the runner adds its answer; without a runner the job can be copied to a terminal instead.

/** What Rattle made of a crate. `runner/crate.mjs` writes it. */
export interface Answer {
  /** Built, with every proof checked. */
  proved: boolean;
  /** What the compiler refused, or what the prover says is wrong, each with its line in the program if it has one. */
  says: { line?: number; text: string }[];
  /** What it leaves to prove. */
  open: string[];
  /** What the program printed, if it ran, and the number that it ended with. */
  out?: string;
  code?: number;
  /** It ran out of time, or something else went wrong with the runner itself. */
  trouble?: string;
}
export interface Job { id: string; crate: Crate }

export interface JobBackend {
  add(job: Job): Promise<void>;
  /** The answer to a job, or null if there's none yet. */
  answer(id: string): Promise<Answer | null>;
}

/** The marks around tappable places never go to Rattle. */
export const jobOf = (crate: Crate, id: string): Job => ({ id, crate: { ...crate, program: crate.program.map((l) => l.replace(/[⟦⟧]/g, '')) } });

/** What to paste into a terminal that has Rattle. */
export const pasteText = (crate: Crate): string => `node runner/rattle.mjs <<'END'\n${JSON.stringify(jobOf(crate, 'pasted').crate)}\nEND\n`;

/** A crate's name in tests/rattle/receipts.json: a short hash (cyrb53) of what Rattle gets to see. */
export function receiptKey(crate: Crate): string {
  const c = jobOf(crate, '').crate;
  const text = JSON.stringify([c.program, c.rust ?? null, c.auto ?? null, c.specs ?? null, c.invariants ?? null, c.proofs ?? null]);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export interface Judged { ok: boolean; says: string }
export function judgeAnswer(a: Answer, prints: string): Judged {
  const tidy = (s: string) => s.replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
  if (a.trouble) return { ok: false, says: a.trouble };
  if (a.says.length) return { ok: false, says: 'Rattle refuses it.' };
  if (a.open.length) return { ok: false, says: `Rattle leaves ${a.open.length === 1 ? 'something' : `${a.open.length} things`} to prove.` };
  if (!a.proved) return { ok: false, says: 'Rattle didn’t get to the end of its proof.' };
  if (tidy(a.out ?? '') !== tidy(prints)) return { ok: false, says: 'Rattle proves it, but it doesn’t print what it should.' };
  return { ok: true, says: 'Rattle builds it, proves it, and it prints what it should.' };
}

/** Asks for an answer now and then until there's one, `stop` says so, or the time is up. */
export async function waitFor(b: JobBackend, id: string, stop: () => boolean, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), limitMs = 15 * 60_000): Promise<Answer | null> {
  for (let waited = 0, pause = 2000; waited <= limitMs && !stop(); waited += pause, pause = Math.min(10_000, pause * 1.2)) {
    const a = await b.answer(id);
    if (a) return a;
    await sleep(pause);
  }
  return null;
}
