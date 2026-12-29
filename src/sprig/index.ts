import { assemble, Twig } from '../chips/twig';
import { check, type Checked } from './check';
import { parse, SprigError, type At, type Program } from './read';
import { DEEPEST, ROOM, run, TROUBLE, type Ran } from './run';
import { parseSpati } from './spati';
import { Stem, toStem, type Ins } from './stem';
import { toFastTwig } from './three';
import { CELL, CODES, toTwig, twigText, type Line } from './totwig';
import { window } from './window';

/** Sprig, or its sister in Lojban words. */
export type Tongue = 'sprig' | 'spati';
/** Reads and checks. The program is only there if nothing is wrong with it. */
export function understand(text: string, tongue: Tongue = 'sprig'): { program: Program | null; checked: Checked | null; errors: SprigError[] } {
  const errors: SprigError[] = [];
  const program = (tongue === 'spati' ? parseSpati : parse)(text, errors);
  if (errors.length) return { program: null, checked: null, errors: errors.sort((a, b) => a.at.line - b.at.line || a.at.col - b.at.col) };
  const checked = check(program);
  return { program: checked.errors.length ? null : program, checked, errors: checked.errors };
}
/** Walking through the tree, the stack machine, Twig straight from it, Twig after the small window, Twig with names in registers. */
export type Way = 'tree' | 'stem' | 'twig' | 'window' | 'fast';
export interface Built { stem: Ins[]; lines: Line[]; words: number[]; from: (At | undefined)[] }
export function build(p: Program, c: Checked, way: 'twig' | 'window' | 'fast'): Built {
  const stem = toStem(p, c.prints);
  const lines = way === 'fast' ? toFastTwig(stem) : way === 'window' ? window(toTwig(stem)).lines : toTwig(stem);
  const a = assemble(twigText(lines));
  if (a.errors.length) throw new Error(`Twig refuses line ${a.errors[0]!.line}: ${a.errors[0]!.message}`);
  return { stem, lines, words: a.words, from: lines.filter((l) => l.op).map((l) => l.at) };
}
/** What went wrong on Twig, read from the words that the program left behind. */
export function trouble(m: Twig, from: readonly (At | undefined)[]): SprigError | null {
  const code = CODES[m.mem[CELL.trouble]!];
  if (!code) return null;
  const at = from[m.mem[CELL.where]! - 1] ?? from[m.mem[CELL.t9]! - 1] ?? { line: 1, col: 1, len: 1 };
  const s = (n: number) => (n & 0x8000 ? n - 0x10000 : n);
  return new SprigError(code === 'place' ? TROUBLE.place(s(m.mem[CELL.i]!), s(m.mem[CELL.n]!)) : TROUBLE[code], at);
}
/** Runs a program one of the four ways. They have to agree on everything but the steps. */
export function runBy(way: Way, p: Program, c: Checked, most = 2_000_000, key = 0): Ran {
  if (way === 'tree') return run(p, most, key);
  if (way === 'stem') { const m = new Stem(toStem(p, c.prints), key).run(most); return { out: m.out, screen: m.screen, steps: m.steps, error: m.error }; }
  const b = build(p, c, way);
  const m = new Twig(b.words);
  m.key = key;
  m.run(most);
  return { out: m.text, screen: m.screen(), steps: m.steps, error: trouble(m, b.from) ?? (m.halted ? null : new SprigError(TROUBLE.long, b.from[m.pc] ?? { line: 1, col: 1, len: 1 })) };
}
export { DEEPEST, ROOM };
