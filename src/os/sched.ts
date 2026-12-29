// Who gets the processor when. Time goes in whole units; a schedule is one letter for each, or null when nobody can run.

export interface Job {
  name: string;
  /** When it comes in. */
  at: number;
  /** How much processor time it needs. */
  needs: number;
  /** After every `every` units of work it waits `waits` units for something slow, such as the disk. */
  every?: number;
  waits?: number;
  /** For fair shares: twice the weight, twice the time. */
  weight?: number;
}
export type Rule = 'fifo' | 'sjf' | 'stcf' | 'rr' | 'mlfq' | 'fair' | 'lottery';
export interface Plan {
  jobs: Job[];
  rule: Rule;
  /** Units a job may keep the processor: round robin, fair shares, the lottery, and each level of the queues. */
  slice?: number;
  /** For the queues: how many levels, and after how long everyone goes back to the top. */
  levels?: number;
  boost?: number;
  /** For the queues: whoever waits for something starts a new turn afterwards, so it can stay on top for ever. */
  forgets?: true;
  /** For the lottery: the numbers drawn. */
  draws?: number[];
}
export interface Row { name: string | null; why: string; /** Virtual times or queues at that moment. */ note?: Record<string, number> }

interface Live extends Job { left: number; since: number; back: number; level: number; used: number; virtual: number; first?: number; end?: number; order: number }

export const RULES: Record<Rule, string> = {
  fifo: 'First come, first served: whoever came first runs until done.',
  sjf: 'Shortest job first: when the processor is free, the shortest job that’s there runs until done.',
  stcf: 'Shortest time to completion first: whoever has the least left runs, and a newcomer may cut in.',
  rr: 'Round robin: everyone in the line gets a turn of the same length; then it’s back to the end of the line. A job that comes just as a turn ends joins the line first.',
  mlfq: 'Queues with levels: the highest level that has jobs takes turns. Whoever uses up its turn drops a level.',
  fair: 'Fair shares: whoever has the least virtual time runs. It grows by the time used, divided by the weight. A newcomer starts level with the least there is. On a tie, the one that came first goes, then the earlier letter.',
  lottery: 'A lottery: each turn a ticket is drawn, and whoever holds it runs.',
};

/** Ties go to the job that came first, and then to the earlier letter. */
export function run(plan: Plan): Row[] {
  const slice = plan.slice ?? 1;
  const levels = plan.levels ?? 3;
  const jobs: Live[] = plan.jobs.map((j, i) => ({ ...j, left: j.needs, since: 0, back: j.at, level: 0, used: 0, virtual: 0, order: i }));
  const rows: Row[] = [];
  /** The line for taking turns; for the queues, one line for all levels, looked through from the top. */
  const line: Live[] = [];
  let now: Live | null = null;
  let turn = 0;
  let draw = 0;
  const byArrival = (a: Live, b: Live) => a.at - b.at || a.order - b.order;
  for (let t = 0; jobs.some((j) => j.left) && t < 200; t++) {
    const came = jobs.filter((j) => j.left && j.back === t && !line.includes(j) && j !== now).sort(byArrival);
    if (plan.rule === 'fair') {
      // A newcomer, or one that slept, starts level with the least there is: it can't save up time.
      const least = Math.min(...jobs.filter((j) => j.left && j.back <= t && !came.includes(j)).map((j) => j.virtual));
      for (const j of came) if (Number.isFinite(least)) j.virtual = Math.max(j.virtual, least);
    }
    const spent = now !== null && (plan.rule === 'mlfq' ? now.used : turn) >= slice; // its turn is over
    line.push(...came);
    if (plan.rule === 'mlfq') {
      if (spent && now!.left) { now!.level = Math.min(levels - 1, now!.level + 1); now!.used = 0; line.push(now!); now = null; }
      if (plan.boost && t && t % plan.boost === 0) { if (now) { line.unshift(now); now = null; } for (const j of jobs) { j.level = 0; j.used = 0; } }
      if (now && line.some((j) => j.level < now!.level)) { line.unshift(now); now = null; }
    } else if (plan.rule === 'rr' || plan.rule === 'fair' || plan.rule === 'lottery') {
      if (spent && now) { line.push(now); now = null; }
    } else if (plan.rule === 'stcf' && now) { line.push(now); now = null; }
    let why = '';
    if (!now && line.length) {
      let pick = line[0]!;
      const least = (f: (j: Live) => number) => [...line].sort((a, b) => f(a) - f(b) || byArrival(a, b))[0]!;
      switch (plan.rule) {
        case 'fifo': pick = [...line].sort(byArrival)[0]!; why = line.length > 1 ? `of those waiting, ${pick.name} came first` : `only ${pick.name} is waiting`; break;
        case 'sjf': pick = least((j) => j.needs); why = line.length > 1 ? `of those waiting, ${pick.name} is the shortest, with ${pick.needs}` : `only ${pick.name} is waiting`; break;
        case 'stcf': pick = least((j) => j.left); why = line.length > 1 ? `${pick.name} has the least left, ${pick.left}` : `only ${pick.name} is there`; break;
        case 'rr': why = line.length > 1 ? `${pick.name} is at the head of the line` : `nobody else is waiting`; break;
        case 'mlfq': { const top = Math.min(...line.map((j) => j.level)); pick = line.find((j) => j.level === top)!; why = `${pick.name} is the first in the highest queue that isn’t empty`; break; }
        case 'fair': pick = least((j) => j.virtual); why = `${pick.name} has the least virtual time, ${round(pick.virtual)}`; break;
        case 'lottery': {
          const total = [...line].sort(byArrival); let n = (plan.draws ?? [])[draw++] ?? 0;
          const ticket = n % total.reduce((s, j) => s + (j.weight ?? 1), 0); n = ticket;
          for (const j of total) { if (n < (j.weight ?? 1)) { pick = j; break; } n -= j.weight ?? 1; }
          why = `ticket ${ticket} belongs to ${pick.name}`; break;
        }
      }
      line.splice(line.indexOf(pick), 1);
      now = pick;
      turn = 0;
    } else if (now) why = plan.rule === 'fifo' || plan.rule === 'sjf' ? `${now.name} runs until it’s done` : `${now.name}’s turn isn’t over`;
    const note = plan.rule === 'fair' ? Object.fromEntries(jobs.filter((j) => j.left && j.at <= t).map((j) => [j.name, round(j.virtual)])) : plan.rule === 'mlfq' ? Object.fromEntries(jobs.filter((j) => j.left && j.at <= t).map((j) => [j.name, levels - 1 - j.level])) : undefined;
    if (!now) { rows.push({ name: null, why: 'nobody can run', note }); continue; }
    now.first ??= t;
    rows.push({ name: now.name, why, note });
    now.left--; now.since++; turn++; now.used++;
    now.virtual += 1 / (now.weight ?? 1);
    if (!now.left) { now.end = t + 1; now = null; } else if (now.every && now.since % now.every === 0) {
      // It waits for something. Whoever hasn't used up its time on this level stays there.
      now.back = t + 1 + (now.waits ?? 1);
      if (plan.rule === 'mlfq') { if (plan.forgets) now.used = 0; else if (now.used >= slice) { now.level = Math.min(levels - 1, now.level + 1); now.used = 0; } }
      now = null;
    }
  }
  return rows;
}
const round = (n: number) => Math.round(n * 100) / 100;

export interface Times { name: string; /** From coming in to the first turn. */ response: number; /** From coming in to being done. */ turnaround: number }
export function times(jobs: Job[], names: (string | null)[]): Times[] {
  return jobs.map((j) => ({ name: j.name, response: names.indexOf(j.name) - j.at, turnaround: names.lastIndexOf(j.name) + 1 - j.at }));
}
export const mean = (xs: number[]) => round(xs.reduce((a, b) => a + b, 0) / xs.length);
