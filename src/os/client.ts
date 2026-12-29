import { getMachine } from '../sandbox/useMachine';
import { judgeC, cJob, forbidden, type JudgedC } from './cards';
import { read, script, type CJob, type CResult } from './c';
import type { CCard } from '../engine/types';

// C runs on the practice Linux computer, beside whatever is going on in its terminal.

/** Gets the machine going, so that it's up by the time a program is ready. */
export const startC = () => getMachine().then(() => undefined);

export async function runC(job: CJob): Promise<CResult> {
  const m = await getMachine();
  const r = await m.run(script(job), 20_000 + 9_000 * job.runs.length);
  if (!r.output.includes('@built ')) throw new Error(r.output.trim() || 'The practice Linux didn’t answer. Try again.');
  return read(r.output, job);
}

export async function tryC(card: CCard, answer: string): Promise<{ judged: JudgedC; result?: CResult }> {
  const no = forbidden(card, answer);
  if (no) return { judged: { ok: null, says: no } };
  const result = await runC(cJob(card, answer));
  return { judged: judgeC(card, result), result };
}
