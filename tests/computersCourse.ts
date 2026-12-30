import { expect } from 'vitest';
import { judgeAsm, judgeChip, LIMIT, load, traceOf } from '../src/chips/judge';
import { readBits } from '../src/chips/bits';
import { make } from '../src/chips/hdl';
import { LIBRARY, known } from '../src/chips/library';
import { assemble } from '../src/chips/twig';
import type { BitsAs, CardDef, DeckDef } from '../src/engine/types';
import { proving } from './proved';
import { cardHolds, courseOf, lessonHolds } from './pythonCourse';

export const course = courseOf('computers');
const WAYS: BitsAs[] = ['plain', 'signed', 'hex', 'letter', 'twig'];

async function holds(c: CardDef): Promise<void> {
  if (c.kind === 'chip') {
    expect(judgeChip(c, c.solution.join('\n')), `${c.id}: its solution passes`).toBeNull();
    if (c.starter) expect(judgeChip(c, c.starter.join('\n')), `${c.id}: it isn’t done before it’s begun`).not.toBeNull();
    for (const p of c.parts) expect(known(p) || c.starter?.some((l) => l.startsWith(`chip ${p}(`)), `${c.id}: there is a part ${p}`).toBeTruthy();
  } else if (c.kind === 'wires') {
    const m = make(c.chip.join('\n'), LIBRARY);
    expect(Object.keys(c.set).sort(), `${c.id}: every input has a value`).toEqual(m.ins.map((p) => p.name).sort());
    for (const [n, v] of Object.entries(c.set)) m.set(n, v);
    m.settle();
    expect(new Set(m.parts.map((p) => m.read(p.nets[0]!))).size, `${c.id}: some gates are lit and some aren’t`).toBe(2);
  } else if (c.kind === 'bits') {
    if (c.gives !== undefined && !/^r[0-7]$/.test(c.gives) && !c.fields) expect(WAYS.map((w) => readBits(c.value, c.width, w)), `${c.id}: the bits can be read like that`).toContain(c.gives);
  } else if (c.kind === 'asm') {
    expect(judgeAsm(c, c.solution.join('\n')), `${c.id}: its solution passes`).toBeNull();
    expect(judgeAsm(c, (c.starter ?? []).join('\n')), `${c.id}: it isn’t done before it’s begun`).not.toBeNull();
  } else if (c.kind === 'trace') {
    expect(traceOf(c), `${c.id}: what it leaves`).toBe(c.answer);
    if (c.choices) expect(c.choices, c.id).toContain(c.answer);
  } else await cardHolds(c);
}

/** Chips in the lesson can be built, and programs run to their end. */
function blocksHold(d: DeckDef): void {
  for (const b of d.lesson ?? []) {
    if (typeof b === 'string') continue;
    if ('chip' in b) {
      const m = make(b.chip.join('\n'), LIBRARY);
      for (const n of Object.keys(b.set ?? {})) expect(m.ins.map((p) => p.name), `${d.id}: an input ${n}`).toContain(n);
    } else if ('twig' in b) {
      const a = assemble(b.twig.join('\n'));
      expect(a.errors, d.id).toEqual([]);
      const m = load(a.words, b.given);
      m.run(LIMIT);
      expect(m.halted, `${d.id}: the program ends`).toBe(true);
    }
  }
}

const prove = proving('computers', ['tests/computersCourse.ts'], ['content/python/files']);
export function provePart(from: number, to: number) {
  for (const d of course.decks.filter((x) => (x.unit ?? 0) >= from && (x.unit ?? 0) <= to)) {
    prove(`${d.id}: everything holds`, [d.lesson, d.cards], async () => {
      await blocksHold(d);
      await lessonHolds(d);
      for (const c of d.cards) await holds(c);
    }, 180_000);
  }
}
