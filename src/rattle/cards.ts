import type { Crate, LessonBlock, RattleCard, RunsCard } from '../engine/types';

// What's wrong with a Rattle card or lesson block, as far as it can be seen without Rattle. Whether Rattle answers as
// the course says is checked against its receipts in tests/rattle-course.test.ts.

const lines = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((l) => typeof l === 'string');
const FILES = ['specs', 'invariants', 'proofs'] as const;
const partErrors = (c: Omit<Crate, 'program'>) => FILES.filter((k) => c[k] !== undefined && !lines(c[k])).map((k) => `${k} must be lines of AnTT`);
export function crateErrors(c: Crate | undefined): string[] {
  if (!c || !lines(c.program)) return ['needs a program'];
  return partErrors(c);
}

export function runsErrors(card: RunsCard): string[] {
  const e = crateErrors(card.crate);
  if (typeof card.answer !== 'string' || !card.answer.trim()) e.push('needs an answer');
  if (card.choices && (card.choices.length < 2 || new Set(card.choices).size !== card.choices.length || !card.choices.every((c) => c?.trim()) || !card.choices.includes(card.answer))) e.push('choices must differ and include the answer');
  return e;
}

export function rattleErrors(card: RattleCard): string[] {
  const e = card.crate ? partErrors(card.crate) : [];
  if (!card.prompt?.trim()) e.push('needs a prompt');
  for (const k of ['start', 'solution', 'look'] as const) if (!lines(card[k])) e.push(`${k} must be lines`);
  if (e.length) return e;
  if (card.start.join('\n') === card.solution.join('\n')) e.push('the start is the solution');
  for (const k of card.keep ?? []) for (const [name, l] of [['start', card.start], ['solution', card.solution]] as const) if (!l.some((x) => x.trim() === k.trim())) e.push(`the ${name} lacks a line that has to stay: ${k.trim()}`);
  if (!card.prints?.trim()) e.push('needs what it prints');
  return e;
}

export function crateBlockErrors(b: Extract<LessonBlock, { crate: unknown }>): string[] {
  const e = crateErrors(b.crate);
  if ([b.out, b.refused, b.open].filter((x) => x !== undefined).length > 1) e.push('it either prints something, or is refused, or leaves something to prove');
  if (b.open !== undefined && !lines(b.open)) e.push('open must be the statements it leaves');
  return e;
}
