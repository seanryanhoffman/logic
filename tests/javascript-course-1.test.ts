import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBarProof } from '../src/logic/barproof';
import { checkProof, TFL_BASIC } from '../src/logic/proof';
import { jsCourse, provePart, typeCheck } from './javascriptCourse';

describe('JavaScript course, part 1 of 3', () => provePart(1, 3));

describe('JavaScript course: types', () => {
  it('the type checker finds exactly what each lesson says', () => {
    const pieces = jsCourse.decks.flatMap((d) => (d.lesson ?? []).flatMap((b, i) => (typeof b !== 'string' && 'typed' in b ? [{ name: `${d.id}-${i}`, lines: b.typed, error: b.error ?? '' }] : [])));
    expect(pieces.length).toBeGreaterThan(3);
    expect(typeCheck(pieces)).toEqual(Object.fromEntries(pieces.map((p) => [p.name, p.error])));
  }, 60_000);
});

describe('the proofs of the capstone', () => {
  const proofs = JSON.parse(readFileSync('content/python/files/proofs.json', 'utf8')) as { proof: string; wrong: number[] }[];
  it('are judged as the app judges them', () => {
    expect(proofs).toHaveLength(400);
    for (const p of proofs) {
      const found = checkProof(parseBarProof(p.proof.split('\n')), undefined, ['PR', 'AS', ...TFL_BASIC]).lines.flatMap((l, i) => (l.ok ? [] : [i + 1]));
      expect(found, p.proof).toEqual(p.wrong);
    }
  });
  it('hold right ones and wrong ones, and every rule both ways', () => {
    expect(proofs.filter((p) => !p.wrong.length).length).toBeGreaterThan(40);
    for (const rule of TFL_BASIC) {
      const seen = new Set(proofs.flatMap((p) => p.proof.split('\n').flatMap((l, i) => (l.includes(` : ${rule} `) ? [p.wrong.includes(i + 1)] : []))));
      expect([...seen].sort(), rule).toEqual([false, true]);
    }
  });
});
