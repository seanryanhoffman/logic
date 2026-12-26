import { describe, expect, it } from 'vitest';
import { make } from '../src/chips/hdl';
import { judgeAsm, judgeChip, sameText } from '../src/chips/judge';
import { layout } from '../src/chips/layout';
import { LIBRARY, sourceOf } from '../src/chips/library';
import { readBits } from '../src/chips/bits';

const or = { parts: ['Nand', 'Not'], solution: ['chip Or(a, b) -> out', '  out = Nand(Not(a), Not(b))'] };
const bit = { parts: ['Dff', 'Mux'], solution: ['chip Bit(in, load) -> out', '  out = Dff(Mux(out, in, load))'] };

describe('judging a chip', () => {
  it('takes any chip that does the same, and shows the case where another differs', () => {
    expect(judgeChip(or, or.solution.join('\n'))).toBeNull();
    expect(judgeChip(or, 'chip Or(a, b) -> out\n  x = Nand(a, a)\n  out = Nand(x, Not(b))')).toBeNull();
    const t = judgeChip(or, 'chip Or(a, b) -> out\n  out = Not(Nand(a, b))')!;
    expect(t.moments).toHaveLength(1);
    expect(t.moments![0]!.got).not.toEqual(t.moments![0]!.want);
  });
  it('refuses parts that aren’t allowed, another first line, and too many gates', () => {
    expect(judgeChip(or, 'chip Or(a, b) -> out\n  out = Or(a, b)')?.problem).toBeTruthy();
    expect(judgeChip(or, 'chip Or(a, c) -> out\n  out = Nand(Not(a), Not(c))')?.problem).toBeTruthy();
    expect(judgeChip(or, '')?.problem).toBeTruthy();
    expect(judgeChip({ ...or, most: 2 }, or.solution.join('\n'))?.works).toBe(true);
  });
  it('tries a chip that remembers over many ticks', () => {
    expect(judgeChip(bit, bit.solution.join('\n'))).toBeNull();
    const t = judgeChip(bit, 'chip Bit(in, load) -> out\n  out = Dff(in)')!;
    expect(t.moments!.length).toBeGreaterThan(1);
  });
});

describe('judging a program for Twig', () => {
  const twice = { solution: ['  add r2, r1, r1'], look: ['r2'], given: [{ regs: { r1: 5 } }, { regs: { r1: -3 } }] };
  it('looks only where it should, from every starting point', () => {
    expect(judgeAsm(twice, '  add r3, r1, r0\n  add r2, r3, r1')).toBeNull();
    expect(judgeAsm(twice, '  set r2, 10')).not.toBeNull();
    expect(judgeAsm(twice, '  sat r2, 10')).not.toBeNull();
  });
  it('stops a program that never ends', () => {
    expect(judgeAsm(twice, 'a:\n  addi r2, r2, 1\n  jz r0, a')).not.toBeNull();
  });
  it('compares numbers as numbers', () => {
    expect(sameText('+7', '7')).toBe(true);
    expect(sameText('−7', '-7')).toBe(true);
    expect(sameText('8', '7')).toBe(false);
  });
});

it('bits are read in every way the cards use', () => {
  expect([readBits(0xfffd, 16, 'signed'), readBits(0xfffd, 16, 'plain')]).toEqual(['-3', '65533']);
  expect(readBits(0b01000001, 8, 'letter')).toContain('A');
});

it('every chip of the course can be drawn: nothing on top of anything else, every wire tied to a box', () => {
  expect(LIBRARY.size).toBeGreaterThan(20);
  for (const name of LIBRARY.keys()) {
    const d = layout(make(sourceOf(name), LIBRARY));
    const ids = new Set(d.nodes.map((n) => n.id));
    for (const e of d.edges) expect(ids.has(e.from) && ids.has(e.to), `${name}: ${e.from} to ${e.to}`).toBe(true);
    for (const a of d.nodes) {
      expect(Number.isFinite(a.x + a.y) && a.x + a.w <= d.width + 1 && a.y + a.h <= d.height + 1, `${name}: ${a.label} is outside`).toBe(true);
      for (const b of d.nodes) if (a.id < b.id) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${name}: ${a.label} lies on ${b.label}`).toBe(false);
    }
  }
});
