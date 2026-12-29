import type { PromiseCard, PromiseProof } from '../engine/types';
import type { AnttRun } from '../antt/engine';
import { USUAL } from '../antt/usual';
import { firstProblem, GUARDED, GUARDS, uses } from '../antt/explain';

// A contract or an invariant that the learner writes in AnTT. What makes a good one is a few statements about it that
// have to be provable: it's true at the start, one round keeps it, it's enough at the end; or it accepts what's right and
// refuses what's wrong. AnTT proves them, and where it can't it often finds numbers at which they fail.

export interface Fails { at: string; value: string }
export interface JudgedPromise {
  ok: boolean;
  /** The search gave up: neither right nor wrong. */
  unsure?: true;
  says: string | null;
  /** The statement that couldn't be proved. */
  proof?: PromiseProof;
  /** Numbers at which it fails, if the prover found some. */
  at?: Fails[];
  run: AnttRun | null;
}

/** The numbers with which a tactic says that a statement fails. */
export function failsAt(text: string): Fails[] {
  const m = /the goal fails,(?: where it asks for `[^`]*`,)? at ((?:`[^`]*` = `?[^`,.\s]+`?(?:, )?)+)/.exec(text.replace(/\n\s*/g, ' '));
  return m ? [...m[1]!.matchAll(/`([^`]*)` = `?([^`,.\s]+)`?/g)].map((x) => ({ at: x[1]!, value: x[2]! })) : [];
}

export const topOf = (card: Pick<PromiseCard, 'given'>) => [...USUAL, ...(card.given ?? [])];
/** The whole file, and the line at which each part begins (counted from 1). */
export function promiseFile(card: Pick<PromiseCard, 'given' | 'proofs' | 'start'>, mine: string) {
  const lines = [...topOf(card), ...mine.split('\n')];
  // First of all, whether the thing still has the type that was asked for.
  const first = /^(?:abbrev )?(\S+) : (.+)$/.exec(card.start[0] ?? '');
  if (first) lines.push('', `asked-for : ${first[2]}`, `asked-for = ${first[1]}`);
  const typeAt = first ? lines.length - 1 : 0;
  lines.push('');
  const guardAt = lines.length + 1;
  lines.push(...GUARDS);
  // The proofs' own names get a prefix, so that a helper of the learner's may be called the same.
  const names = card.proofs.flatMap((p) => /^(\S+) :/.exec(p.lines[0]!)?.[1] ?? []);
  const hidden = (l: string) => l.replace(/[^\s(){},;]+/g, (w) => (names.includes(w) ? `hidden-${w}` : w));
  const starts = card.proofs.map((p) => { lines.push(''); const at = lines.length + 1; lines.push(...p.lines.map(hidden)); return at; });
  return { text: lines.join('\n'), mineAt: topOf(card).length + 1, typeAt, guardAt, starts };
}

/** Judges an answer; `check` runs AnTT. */
export async function judgePromise(card: PromiseCard, mine: string, check: (file: string) => Promise<AnttRun>): Promise<JudgedPromise> {
  const no = uses(mine, ['axiom', ...(card.without ?? [])]);
  if (no) return { ok: false, says: `Do it without \`${no}\`.`, run: null };
  const { text, mineAt, typeAt, guardAt, starts } = promiseFile(card, mine);
  const found = await check(text);
  // An open bracket is only missed further down, where the learner can't look.
  const last = mineAt + mine.split('\n').length - 1;
  const run = { ...found, errors: found.errors.map((e) => ((e.kind === 'Parse' || e.kind === 'Layout') && e.at && e.at.line > last ? { ...e, at: { ...e.at, line: last } } : e)) };
  if (run.ok) return { ok: true, says: null, run };
  const first = typeAt || (starts[0] ?? Infinity);
  // Something wrong with the answer itself hides everything after it.
  const own = run.errors.filter((e) => !e.at || e.at.line < first);
  if (run.stopped || own.length || run.holes.length || run.waiting.length) return { ok: false, says: firstProblem({ ...run, errors: own }, mineAt - 1) ?? 'This can’t be judged yet.', run };
  if (run.axioms.length) return { ok: false, says: firstProblem(run), run };
  const e = run.errors[0];
  if (!e?.at) return { ok: false, says: 'AnTT doesn’t accept this.', run };
  const line = e.at.line;
  if (line >= guardAt && line < starts[0]!) return { ok: false, says: GUARDED, run };
  if (line < guardAt) return { ok: false, says: 'What you wrote can be read, but it doesn’t have the type that’s asked for. Put the first line back as it was.', run };
  const proof = card.proofs[starts.findLastIndex((s) => s <= line)]!;
  // The proofs look inside every definition, which AnTT only allows if it's an `abbrev`.
  const closed = card.start[0]!.startsWith('abbrev ') ? /^(?!abbrev\b)(\S+) : /m.exec(mine)?.[1] : undefined;
  if (closed) return { ok: false, unsure: true, says: `Put \`abbrev\` in front of \`${closed}\`. Without it the proofs can’t look inside your definition.`, proof, run };
  // Only a search that found a counterexample, or two values that differ, has shown something. Otherwise the answer may still be right.
  const shown = (e.kind === 'NoProofFound' && !/found no proof|step limit/.test(e.text)) || / = refl$/.test(proof.lines.join('\n'));
  if (!shown) return { ok: false, unsure: true, says: `The app can’t settle this for what you wrote: “${proof.claim}” Maybe it isn’t so. Maybe it’s only said in a way that the search can’t follow, and a plainer way would do.`, proof, run };
  // Only the numbers that the statement itself names. The search also reports parts that it met on the way.
  const numbers = proof.lines.flatMap((l) => [...l.matchAll(/\(([^():]+) : ℕ\)/g)]).flatMap((m) => m[1]!.trim().split(/\s+/));
  return { ok: false, says: proof.says, proof, at: failsAt(e.text).filter((x) => numbers.includes(x.at) && /^\d+$/.test(x.value)), run };
}

/** What's wrong with a card, as far as it can be seen without running anything. */
export function promiseErrors(card: PromiseCard): string[] {
  const e: string[] = [];
  const lines = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((l) => typeof l === 'string');
  if (!card.prompt?.trim()) e.push('needs a prompt');
  for (const k of ['start', 'solution'] as const) if (!lines(card[k])) e.push(`${k} must be lines of AnTT`);
  for (const k of ['given', 'program', 'without'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines`);
  if (!Array.isArray(card.proofs) || !card.proofs.length || !card.proofs.every((p) => lines(p.lines) && p.claim?.trim() && p.says?.trim())) e.push('needs proofs, each with its claim, its lines and what to say when it fails');
  if (!Array.isArray(card.others) || !card.others.length || !card.others.every((o) => lines(o.answer) && Number.isInteger(o.fails) && o.fails >= 0 && o.fails < (card.proofs?.length ?? 0))) e.push('needs others: plausible wrong answers, each with the number of the proof that fails');
  if (lines(card.start) && lines(card.solution) && card.start.join('\n') === card.solution.join('\n')) e.push('the start is the solution');
  return e;
}
