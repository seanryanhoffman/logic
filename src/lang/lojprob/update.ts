import { signed } from './decibans';
import { number, show, type Claim, type Clause, type Formula } from './translate';

// Follows a belief through a passage: where it starts, what each clue adds, what overlaps take off,
// and whether each belief stated on the way is what the sum comes to.

export interface Step {
  kind: 'start' | 'clue' | 'overlap' | 'belief';
  /** A number or, for a stated belief, how it was put: "+3", "at least +3", "+6.5 to +15.5". */
  says: string;
  /** The clue or clues, as formulas. */
  about?: string;
  /** The running total after this step. */
  total: number;
  /** For a stated belief: whether it matches the total. */
  ok?: boolean;
}

export interface Update {
  /** The claim whose odds are followed, as a formula. */
  claim: string;
  steps: Step[];
  clues: number;
  /** Two or more clues weighed on their own, with fewer overlaps stated than that needs. */
  overlapsUnsaid: boolean;
  /** An overlap above zero between clues that all speak against the claim: what they share usually has a minus. */
  signDoubt: boolean;
  /** Ends by stating a belief that the sum supports, with every belief on the way right too. */
  addsUp: boolean;
  /** What stops the passage being one update, if anything. */
  problem?: string;
}

const beliefOf = (f: Formula): { phi: Formula; ok: (total: number) => boolean; says: string; exact?: number } | null => {
  if (f.f === 'band') {
    const [lo, hi] = [f.lo ?? -Infinity, f.hi ?? Infinity];
    return { phi: f.phi, ok: (t) => t > lo && t < hi, says: f.lo === null ? `below ${signed(hi)}` : f.hi === null ? `above ${signed(lo)}` : `${signed(lo)} to ${signed(hi)}` };
  }
  if (f.f !== 'claim' || f.kind !== 'dB' || f.value === '?' || f.time) return null;
  const v = f.value;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const tests: Record<string, [(t: number) => boolean, string]> = {
    '=': [(t) => near(t, v), ''],
    '≈': [(t) => Math.abs(t - v) <= Math.max(1, 0.2 * Math.abs(v)), 'about '],
    '≥': [(t) => t > v || near(t, v), 'at least '],
    '≤': [(t) => t < v || near(t, v), 'at most '],
    '>': [(t) => t > v, 'more than '],
    '<': [(t) => t < v, 'less than '],
  };
  const [ok, word] = tests[f.op]!;
  return { phi: f.args.phi!, ok, says: word + (Number.isFinite(v) ? signed(v) : 'certain'), exact: f.op === '=' ? v : undefined };
};

/** The passage as one update, or null when it states no belief to start from or gives no clue. */
export function followUpdate(clauses: readonly Clause[]): Update | null {
  const claims = clauses.filter((c) => c.kind === 'ATT' || c.kind === 'ASSERT').map((c) => c.formula);
  const start = claims.map(beliefOf).find((b) => b);
  if (!start || !claims.some((f) => f.f === 'claim' && f.kind === 'W')) return null;
  const claim = show(start.phi);
  const out: Update = { claim, steps: [], clues: 0, overlapsUnsaid: false, signDoubt: false, addsUp: false };
  const fail = (why: string) => { out.problem ??= why; };
  if (start.exact === undefined) {
    fail('The belief it starts from needs an exact number.');
    return out;
  }
  let total = 0;
  let alone = 0;
  let against = true;
  let overlaps = 0;
  let stated = false;
  for (const f of claims) {
    const b = beliefOf(f);
    if (b) {
      if (show(b.phi) !== claim) continue; // a belief about something else
      if (!out.steps.length) {
        total = b.exact!;
        out.steps.push({ kind: 'start', says: b.says, total });
        continue;
      }
      out.steps.push({ kind: 'belief', says: b.says, total, ok: b.ok(total) });
      stated = true;
      continue;
    }
    if (f.f !== 'claim' || (f.kind !== 'W' && f.kind !== 'OV')) continue;
    const c = f as Claim;
    const what = c.kind === 'W' ? 'clue' : 'overlap';
    if (!out.steps.length) fail(`The belief has to come before the first ${what}.`);
    else if (show(c.args.h!) !== claim) fail(`One ${what} is about another claim: ${show(c.args.h!)}.`);
    else if (c.op !== '=' || typeof c.value !== 'number') fail(`Every ${what} needs an exact number.`);
    else if (c.args.rival && show(c.args.rival) !== show({ f: 'not', phi: c.args.h! })) fail(`One ${what} weighs the claim against a rival, not against its being false.`);
    else {
      total += c.kind === 'W' ? c.value : -c.value;
      stated = false;
      if (c.kind === 'W') {
        out.clues++;
        against &&= c.value < 0;
        if (!c.args.bg) alone++;
      } else {
        overlaps++;
        if (against && c.value > 0) out.signDoubt = true;
      }
      out.steps.push({ kind: what, says: signed(c.kind === 'W' ? c.value : -c.value), about: c.kind === 'W' ? show(c.args.e!) : `${show(c.args.e1!)}, ${show(c.args.e2!)}`, total });
    }
  }
  out.overlapsUnsaid = alone > 1 && overlaps < alone - 1;
  if (!stated) fail('It never says where the belief ends up.');
  out.addsUp = !out.problem && out.steps.every((s) => s.ok !== false);
  return out;
}

/** What makes up an update, each as one string: the starting belief, the clues and the overlaps, however they were said («la'a'o» or «cu'o'o»; the order of an overlap's clues). Beliefs stated later follow from these. */
export function updateClaims(clauses: readonly Clause[]): string[] {
  let started = false;
  return clauses.filter((c) => c.kind !== 'EVID' && c.kind !== 'ASK').flatMap(({ formula: f }) => {
    const b = beliefOf(f);
    if (b) {
      if (started) return [];
      started = true;
      return [`${show(b.phi)}: ${b.says}`];
    }
    if (f.f !== 'claim') return [];
    if (f.kind === 'W') return [`${show(f.args.e!)} for ${show(f.args.h!)}${f.args.bg ? ` given ${show(f.args.bg)}` : ''}: ${f.op} ${number(f.value)}`];
    if (f.kind === 'OV') return [`${[show(f.args.e1!), show(f.args.e2!)].sort().join(' and ')} for ${show(f.args.h!)}: ${f.op} ${number(f.value)}`];
    return [];
  });
}
