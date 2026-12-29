import type { Crate, SpotsCard } from '../engine/types';

// Places in a program are marked ⟦like this⟧. They never overlap, and none runs over the end of a line.

export interface Piece { text: string; spot?: number }
export function pieces(program: readonly string[]): Piece[] {
  let n = 0;
  return program.join('\n').split(/(⟦[^⟦⟧\n]*⟧)/).filter((p) => p !== '').map((p) => (p.startsWith('⟦') ? { text: p.slice(1, -1), spot: n++ } : { text: p }));
}
export const unmark = (text: string) => text.replace(/[⟦⟧]/g, '');
/** The line, counted from 1, at which each marked place stands. */
export function spotLines(program: readonly string[]): number[] {
  return program.flatMap((l, i) => Array.from({ length: l.split('⟦').length - 1 }, () => i + 1));
}
export const plainCrate = (c: Crate): Crate => ({ ...c, program: c.program.map(unmark) });

export type JudgedSpots = { ok: true } | { ok: false; says: string }
export function judgeSpots(card: SpotsCard, picked: readonly number[]): JudgedSpots {
  const right = new Set(card.right);
  const extra = picked.filter((x) => !right.has(x));
  const missing = card.right.length - (picked.length - extra.length);
  if (!extra.length && !missing) return { ok: true };
  if (card.right.length === 1) return { ok: false, says: 'Not there.' };
  if (extra.length) return { ok: false, says: `${extra.length === 1 ? 'One of the places you tapped doesn’t' : `${extra.length} of the places you tapped don’t`} belong.` };
  return { ok: false, says: `So far so good, but ${missing === 1 ? 'one is' : `${missing} are`} missing.` };
}

export function spotsErrors(card: SpotsCard): string[] {
  const e: string[] = [];
  const n = pieces(card.crate?.program ?? []).filter((p) => p.spot !== undefined).length;
  if (!card.prompt?.trim()) e.push('needs a prompt');
  if (n < 2) e.push('needs at least two places marked ⟦like this⟧');
  if (!card.right?.length || new Set(card.right).size !== card.right.length || !card.right.every((x) => Number.isInteger(x) && x >= 0 && x < n)) e.push('right must be some of the places, counted from 0');
  else if (card.right.length === n && n > 1) e.push('at least one place must be wrong');
  if ((card.crate?.program ?? []).some((l) => l.split('⟦').length !== l.split('⟧').length)) e.push('every ⟦ needs its ⟧ on the same line');
  if (card.because === 'refused' && card.right?.length !== 1) e.push('Rattle refuses at one place, so there must be one');
  return e;
}
