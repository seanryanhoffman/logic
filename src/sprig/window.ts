import type { Line } from './totwig';

// Looks at a program for Twig through a small window, a few instructions at a time, and swaps what it sees for something
// shorter that does the same. It never looks across a label, because someone could jump there from elsewhere.

export interface Rule { name: string; says: string; size: number; /** What stands there instead, or null if the rule doesn't fit. */ fits: (w: readonly Line[]) => Line[] | null }
const is = (l: Line | undefined, op: string, ...args: (string | null)[]): boolean => l?.op === op && args.every((a, i) => a === null || l.args[i] === a);
const writes = (l: Line): string | null => (l.op && !['store', 'jz', 'jnz', 'jump'].includes(l.op) ? l.args[0]! : null);
const reads = (l: Line, r: string): boolean => (writes(l) !== null && l.op !== 'high' ? l.args.slice(1) : l.args).some((a) => a.split(/[^\w]+/).includes(r));

export const RULES: Rule[] = [
  { name: 'up and down', says: 'What’s put on the stack and taken straight off again needn’t go there.', size: 4, fits: (w) => (is(w[0], 'store', null, '[r6]') && is(w[1], 'addi', 'r6', 'r6', '1') && is(w[2], 'addi', 'r6', 'r6', '-1') && is(w[3], 'load', null, '[r6]') ? [{ op: 'copy', args: [w[3]!.args[0]!, w[0]!.args[0]!], at: w[0]!.at }] : null) },
  { name: 'copy to itself', says: 'Copying a register into itself does nothing.', size: 1, fits: (w) => (w[0]!.op === 'copy' && w[0]!.args[0] === w[0]!.args[1] ? [] : null) },
  { name: 'straight there', says: 'A value that’s made in one register only to be copied to another can be made there.', size: 4, fits: (w) => {
    const [a, b, c, d] = w;
    const r = writes(a!);
    if (!r || a!.op === 'high' || !is(b, 'copy', null, r) || !is(c, 'addi', 'r6', 'r6', '-1') || !is(d, 'load', r, '[r6]')) return null;
    return [{ ...a!, args: [b!.args[0]!, ...a!.args.slice(1)] }, c!, d!];
  } },
  { name: 'around', says: 'A value that waits on the stack while something else gets done can wait in its register if nobody touches it.', size: 5, fits: (w) => {
    const [a, b, c, d, e] = w;
    if (!is(a, 'store', null, '[r6]') || !is(b, 'addi', 'r6', 'r6', '1') || !is(d, 'addi', 'r6', 'r6', '-1') || !is(e, 'load', a!.args[0]!, '[r6]')) return null;
    const r = a!.args[0]!;
    return !c?.op || writes(c) === null || writes(c) === r || writes(c) === 'r6' || writes(c) === 'r7' || reads(c, 'r6') ? null : [c];
  } },
  { name: 'back again', says: 'What has just been stored needn’t be loaded from there: the register still has it.', size: 2, fits: (w) => (w[0]?.op === 'store' && w[1]?.op === 'load' && w[0].args[1] === w[1].args[1] && !w[0].args[1]!.startsWith('[r0') ? [w[0], { ...w[1], op: 'copy', args: [w[1].args[0]!, w[0].args[0]!] }] : null) },
  { name: 'small numbers', says: 'A small number can stand in the instruction itself.', size: 2, fits: (w) => (is(w[0], 'set', 'r2') && is(w[1], 'add', 'r1', 'r1', 'r2') && /^-?\d+$/.test(w[0]!.args[1]!) && Math.abs(Number(w[0]!.args[1])) <= 31 ? [{ ...w[1]!, op: 'addi', args: ['r1', 'r1', w[0]!.args[1]!] }] : is(w[0], 'set', 'r2') && is(w[1], 'sub', 'r1', 'r1', 'r2') && /^-?\d+$/.test(w[0]!.args[1]!) && Math.abs(Number(w[0]!.args[1])) <= 31 ? [{ ...w[1]!, op: 'addi', args: ['r1', 'r1', String(-Number(w[0]!.args[1]))] }] : null) },
];

/** Lets the window pass over a program until nothing fits any more, and counts what each rule did. */
export function window(lines: readonly Line[], rules: readonly Rule[] = RULES): { lines: Line[]; used: Record<string, number> } {
  const out = [...lines];
  const used: Record<string, number> = {};
  for (let i = 0; i < out.length;) {
    const hit = rules.map((r) => { const w = out.slice(i, i + r.size); return w.length === r.size && w.every((l) => l.op) ? { r, to: r.fits(w) } : { r, to: null }; }).find((x) => x.to);
    if (!hit) { i++; continue; }
    out.splice(i, hit.r.size, ...hit.to!);
    used[hit.r.name] = (used[hit.r.name] ?? 0) + 1;
    i = Math.max(0, i - 5);
  }
  return { lines: out, used };
}
