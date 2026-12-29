// Twig, the small computer of Course 8: 16-bit words, eight registers, sixteen instructions.
// Its hardware is `Cpu` in library.txt; this runs the same instructions directly, and
// tests/twig.test.ts proves that the two agree.
//
//   op(4) d(3) a(3) 000 b(3)   add sub and or xor copy right less
//   op(4) d(3) a(3) n(6)       addi load store jump
//   op(4) d(3) n(9)            set high jz jnz
//
// r0 is always 0. The screen is 16 rows of 16 dots, one word a row, at addresses -32 to -17.
// Storing at -2 writes a character; loading from -1 gives the key that's held down.

import { slip } from './hdl';

export const OPS = ['add', 'sub', 'and', 'or', 'xor', 'copy', 'right', 'less', 'addi', 'load', 'store', 'set', 'high', 'jz', 'jnz', 'jump'] as const;
export type Op = (typeof OPS)[number];
export const SCREEN = 0xffe0;
export const PRINT = 0xfffe;
export const KEY = 0xffff;

export const signed = (n: number): number => (n & 0x8000 ? (n & 0xffff) - 0x10000 : n & 0xffff);
const word = (n: number): number => n & 0xffff;

export interface AsmError { line: number; message: string }
export interface Assembled { words: number[]; /** The line each instruction came from. */ lines: number[]; labels: Record<string, number>; errors: AsmError[] }

/** The shape of what follows each instruction. d, a, b are registers; [a+n] an address; n6, n8, n9 numbers; to a place to jump to. */
export const FORMS: Record<Op, string> = {
  add: 'd a b', sub: 'd a b', and: 'd a b', or: 'd a b', xor: 'd a b', copy: 'd b', right: 'd a', less: 'd a b',
  addi: 'd a n6', load: 'd [a+n6]', store: 'd [a+n6]', set: 'd n9', high: 'd n8', jz: 'd to', jnz: 'd to', jump: 'jump',
};
/** How each instruction is written. */
export const USAGE: Record<Op, string> = {
  add: 'add r1, r2, r3', sub: 'sub r1, r2, r3', and: 'and r1, r2, r3', or: 'or r1, r2, r3', xor: 'xor r1, r2, r3', copy: 'copy r1, r2', right: 'right r1, r2', less: 'less r1, r2, r3',
  addi: 'addi r1, r2, 5', load: 'load r1, [r2 + 3]', store: 'store r1, [r2 + 3]', set: 'set r1, 100', high: 'high r1, 200', jz: 'jz r1, label', jnz: 'jnz r1, label', jump: 'jump r7, r6',
};

const literal = (s: string): number | null => {
  const m = /^(-?)(?:(\d+)|0x([0-9a-f]+)|0b([01]+)|'(.)')$/i.exec(s);
  if (!m) return null;
  const n = m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? parseInt(m[3], 16) : m[4] !== undefined ? parseInt(m[4], 2) : m[5]!.codePointAt(0)!;
  return m[1] ? -n : n;
};

/** Turns a program into numbers. Every mistake is reported, not only the first. */
export function assemble(text: string): Assembled {
  const out: Assembled = { words: [], lines: [], labels: {}, errors: [] };
  const todo: { op: string; args: string[]; line: number }[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = i + 1;
    let s = raw.replace(/#(?!').*$/, '').trim();
    for (let m; (m = /^([^\s:,'[\]]+)\s*:\s*/.exec(s)); s = s.slice(m[0].length)) {
      const name = m[1]!;
      if (!/^[A-Za-z_]\w*$/.test(name)) out.errors.push({ line, message: `\`${name}\` can’t be a label. Use letters, digits and \`_\`, with a letter first.` });
      else if (/^r[0-7]$/.test(name) || (OPS as readonly string[]).includes(name)) out.errors.push({ line, message: `\`${name}\` can’t be a label: it already means something.` });
      else if (Object.hasOwn(out.labels, name)) out.errors.push({ line, message: `There are two labels called \`${name}\`.` });
      else out.labels[name] = todo.length;
    }
    if (!s) return;
    const op = /^\S+/.exec(s)![0];
    const rest = s.slice(op.length).trim();
    const args = rest ? (rest.match(/\[[^\]]*\]?|'.'|[^,]+/g) ?? []).map((a) => a.trim()).filter(Boolean) : [];
    todo.push({ op, args, line });
  });
  todo.forEach(({ op, args, line }, pc) => {
    out.lines.push(line);
    const bad = (message: string): 0 => { out.errors.push({ line, message }); return 0; };
    const reg = (s: string | undefined): number => {
      const m = /^r([0-7])$/.exec(s ?? '');
      return m ? Number(m[1]) : bad(s === undefined ? `Something is missing. It’s written like this: \`${USAGE[op as Op]}\`.` : /^r\d+$/.test(s) ? `There’s no \`${s}\`. The registers are r0 to r7.` : `Here a register should stand, r0 to r7, not \`${s}\`.`);
    };
    const num = (s: string | undefined, low: number, high: number): number => {
      if (s === undefined) return bad(`A number is missing. It’s written like this: \`${USAGE[op as Op]}\`.`);
      // `<label` and `>label` are the two halves of a label's address, for `set` and `high`.
      const half = /^([<>])([A-Za-z_]\w*)$/.exec(s);
      if (half && Object.hasOwn(out.labels, half[2]!)) return half[1] === '<' ? out.labels[half[2]!]! & 255 : out.labels[half[2]!]! >> 8;
      const n = literal(s) ?? (Object.hasOwn(out.labels, s) ? out.labels[s]! : null);
      if (n === null) return bad(/^[A-Za-z_]\w*$/.test(s) ? `There’s no label \`${s}\`.` : `\`${s}\` isn’t a number.`);
      if (n < low || n > high) return bad(`${n} doesn’t fit here. The number has to be from ${low} to ${high}.`);
      return n;
    };
    const place = (s: string | undefined): [number, number] => {
      const m = /^\[\s*(r\d+)?\s*(?:([+-])?\s*([^\s\]+-][^\s\]]*))?\s*\]$/.exec(s ?? '');
      if (!m || (!m[1] && !m[3]) || (m[1] && m[3] && !m[2])) return [bad(`Here an address in brackets should stand, such as \`[r2 + 3]\`${s ? `, not \`${s}\`` : ''}.`), 0];
      return [m[1] ? reg(m[1]) : 0, m[3] ? num(`${m[2] === '-' ? '-' : ''}${m[3]}`, -32, 31) : 0];
    };
    const k = (OPS as readonly string[]).indexOf(op);
    if (op === 'word') { out.words.push(word(num(args[0], -32768, 65535))); return; }
    if (k < 0) {
      const near = OPS.find((o) => slip(op, o));
      bad(`There’s no instruction \`${op}\`.${near ? ` Do you mean \`${near}\`?` : ''}`);
      out.words.push(0);
      return;
    }
    const form = FORMS[op as Op];
    const want = op === 'jump' ? [1, 2] : [form.split(' ').length];
    if (args.length > want[want.length - 1]!) { bad(`There’s too much after \`${op}\`. It’s written like this: \`${USAGE[op as Op]}\`.`); out.words.push(0); return; }
    let w = k << 12;
    const d = (n: number) => { w |= n << 9; };
    const a = (n: number) => { w |= n << 6; };
    if (op === 'jump') {
      // `jump r6` goes there; `jump r7, r6` also keeps the way back.
      if (args.length > 1) d(reg(args[0]));
      const to = args[args.length - 1];
      if (to?.startsWith('[')) { const [r, n] = place(to); a(r); w |= n & 63; } else a(reg(to));
    } else {
      d(reg(args[0]));
      const [x, y] = [args[1], args[2]];
      if (form === 'd a b') { a(reg(x)); w |= reg(y); } else if (form === 'd b') w |= reg(x);
      else if (form === 'd a') a(reg(x));
      else if (form === 'd a n6') { a(reg(x)); w |= num(y, -32, 31) & 63; } else if (form === 'd [a+n6]') { const [r, n] = place(x); a(r); w |= n & 63; } else if (form === 'd n9') w |= num(x, -256, 255) & 511;
      else if (form === 'd n8') w |= num(x, 0, 255);
      else if (x !== undefined && Object.hasOwn(out.labels, x)) {
        const far = out.labels[x]! - pc;
        if (far < -256 || far > 255) bad(`\`${x}\` is ${Math.abs(far)} instructions away. \`${op}\` reaches 255.`);
        w |= far & 511;
      } else w |= num(x, -256, 255) & 511;
    }
    out.words.push(word(w));
  });
  return out;
}

/** An instruction as text. Jumps show how far they go. */
export function disassemble(w: number): string {
  const op = OPS[w >> 12]!;
  const [d, a, b] = [(w >> 9) & 7, (w >> 6) & 7, w & 7].map((r) => `r${r}`) as [string, string, string];
  const six = (w & 63) - (w & 32 ? 64 : 0);
  const nine = (w & 511) - (w & 256 ? 512 : 0);
  const at = `[${a}${six ? ` ${six < 0 ? '-' : '+'} ${Math.abs(six)}` : ''}]`;
  switch (FORMS[op]) {
    case 'd a b': return `${op} ${d}, ${a}, ${b}`;
    case 'd b': return `${op} ${d}, ${b}`;
    case 'd a': return `${op} ${d}, ${a}`;
    case 'd a n6': return `${op} ${d}, ${a}, ${six}`;
    case 'd [a+n6]': return `${op} ${d}, ${at}`;
    case 'd n8': return `${op} ${d}, ${w & 255}`;
    case 'jump': return `jump ${d === 'r0' ? '' : `${d}, `}${six ? at : a}`;
    default: return `${op} ${d}, ${nine}`;
  }
}

/** The machine as it runs. */
export class Twig {
  readonly r = new Uint16Array(8);
  readonly mem = new Uint16Array(65536);
  readonly rom = new Uint16Array(65536);
  pc = 0;
  steps = 0;
  /** What has been written, character by character. */
  text = '';
  key = 0;
  /** It stands on a jump to itself, or has run past the end of the program. */
  halted = false;
  /** The address that was stored to in the last step. */
  touched: number | null = null;
  constructor(readonly words: readonly number[]) { this.rom.set(words); }

  step(): void {
    if (this.halted) return;
    if (this.pc >= this.words.length) { this.halted = true; return; }
    const { r, mem } = this;
    const w = this.rom[this.pc]!;
    const op = w >> 12;
    const d = (w >> 9) & 7;
    const x = r[(w >> 6) & 7]!;
    const y = r[w & 7]!;
    const six = (w & 63) - (w & 32 ? 64 : 0);
    const nine = (w & 511) - (w & 256 ? 512 : 0);
    let next = this.pc + 1;
    let v: number | null = null;
    this.touched = null;
    switch (op) {
      case 0: v = x + y; break;
      case 1: v = x - y; break;
      case 2: v = x & y; break;
      case 3: v = x | y; break;
      case 4: v = x ^ y; break;
      case 5: v = y; break;
      case 6: v = x >> 1; break;
      case 7: v = signed(x) < signed(y) ? 1 : 0; break;
      case 8: v = x + six; break;
      case 9: { const at = word(x + six); v = at === KEY ? this.key : mem[at]!; break; }
      case 10: {
        const at = word(x + six);
        mem[at] = r[d]!;
        this.touched = at;
        if (at === PRINT && this.text.length < 5000) this.text += String.fromCharCode(r[d]!);
        break;
      }
      case 11: v = nine; break;
      case 12: v = ((w & 255) << 8) | (r[d]! & 255); break;
      case 13: if (!r[d]) next = this.pc + nine; break;
      case 14: if (r[d]) next = this.pc + nine; break;
      default: v = next; next = x + six;
    }
    if (v !== null && d) r[d] = v;
    this.steps++;
    next = word(next);
    if (next === this.pc) this.halted = true;
    this.pc = next;
  }
  /** Runs until it halts or the steps are used up. */
  run(most: number): void {
    for (let i = 0; i < most && !this.halted; i++) this.step();
  }
  screen(): number[] { return [...this.mem.subarray(SCREEN, SCREEN + 16)]; }
}
