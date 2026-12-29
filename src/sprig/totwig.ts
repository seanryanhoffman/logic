import type { At } from './read';
import type { Ins } from './stem';
import { ROOM } from './run';

// From the stack machine down to Twig, the computer of Course 8. Every instruction of Stem becomes a few of Twig's.
//
// Registers: r6 is the first free place of the stack, r5 the place of the function's first slot, r7 the way back, r1 to r4 are
// for working things out. Memory: a few words for the running program itself, then lists from HEAP on, then the stack from STACK on.

export interface Line { label?: string; op?: string; args: string[]; at?: At }
export const HEAP = 256;
/** The upper half of memory, so that addresses in it can be compared by `less`, which takes them all for numbers below nought. */
export const STACK = 0x8000;
export const LIMIT = 64700;
/** Words that the running program keeps for itself. */
export const CELL = { heap: 1, trouble: 2, where: 3, i: 4, n: 5, t6: 6, left: 7, limit: 8, t9: 9, t10: 10, t11: 11, t12: 12 } as const;
export const CODES = ['', 'zero', 'place', 'size', 'room', 'deep'] as const;

const parse = (s: string): Line[] => s.trim().split('\n').flatMap((raw): Line[] => {
  const m = /^\s*(?:(\w+):)?\s*(?:(\w+)\s*(.*))?$/.exec(raw.replace(/#.*$/, ''))!;
  const out: Line[] = [];
  if (m[1]) out.push({ label: m[1], args: [] });
  if (m[2]) out.push({ op: m[2], args: m[3] ? (m[3].match(/\[[^\]]*\]|[^,\s]+/g) ?? []) : [] });
  return out;
});

/** The parts that a program brings along because Twig has no instruction for them. Inputs are in r1, r2 and r3, the result in r1. */
export const PARTS: Record<string, { needs: string[]; code: string }> = {
  mul: { needs: [], code: `
mul: set r3, 0
mul_again: jz r2, mul_end
 set r4, 1
 and r4, r2, r4
 jz r4, mul_even
 add r3, r3, r1
mul_even: add r1, r1, r1
 right r2, r2
 jz r0, mul_again
mul_end: copy r1, r3
 jump r7` },
  // r1 / r2 rounded down goes to r1, what's left to r2. It works with the numbers without their signs, bit by bit.
  div: { needs: ['bad_zero'], code: `
div: jz r2, bad_zero
 store r5, [r0 + 6]
 less r3, r2, r0
 store r3, [r0 + 9]
 less r4, r1, r0
 xor r3, r3, r4
 store r3, [r0 + 10]
 jz r4, div_a
 sub r1, r0, r1
div_a: less r3, r2, r0
 jz r3, div_b
 sub r2, r0, r2
div_b: set r3, 0
 set r5, 16
div_again: less r4, r1, r0
 add r3, r3, r3
 add r3, r3, r4
 add r1, r1, r1
 sub r4, r3, r2
 less r4, r4, r0
 jnz r4, div_less
 sub r3, r3, r2
 addi r1, r1, 1
div_less: addi r5, r5, -1
 jnz r5, div_again
 load r5, [r0 + 6]
 load r4, [r0 + 10]
 jz r4, div_sign
 sub r1, r0, r1
 jz r3, div_sign
 addi r1, r1, -1
 sub r3, r2, r3
div_sign: load r4, [r0 + 9]
 copy r2, r3
 jz r4, div_end
 sub r2, r0, r2
div_end: jump r7` },
  // Makes room for r1 things. Their number stands in front of them.
  new: { needs: ['bad_room'], code: `
new: load r3, [r0 + 7]
 sub r3, r3, r1
 addi r3, r3, -1
 less r4, r3, r0
 jnz r4, bad_room
 store r3, [r0 + 7]
 load r3, [r0 + 1]
 add r4, r3, r1
 addi r4, r4, 1
 store r4, [r0 + 1]
 store r1, [r3]
 copy r1, r3
 jump r7` },
  // r1 things lie on top of the stack. They move into a new list.
  make: { needs: ['new'], code: `
make: store r7, [r0 + 9]
 set r3, <new
 high r3, >new
 jump r7, r3
 load r7, [r0 + 9]
 load r2, [r1]
 add r3, r1, r2
make_again: jz r2, make_end
 addi r6, r6, -1
 load r4, [r6]
 store r4, [r3]
 addi r3, r3, -1
 addi r2, r2, -1
 jz r0, make_again
make_end: jump r7` },
  list: { needs: ['new', 'bad_size'], code: `
list: less r3, r1, r0
 jnz r3, bad_size
 store r7, [r0 + 9]
 set r3, <new
 high r3, >new
 jump r7, r3
 load r7, [r0 + 9]
 copy r3, r1
 load r4, [r1]
list_again: jz r4, list_end
 addi r3, r3, 1
 store r2, [r3]
 addi r4, r4, -1
 jz r0, list_again
list_end: jump r7` },
  at: { needs: ['bad_place'], code: `
at: load r3, [r1]
 less r4, r2, r3
 jz r4, bad_place
 less r4, r2, r0
 jnz r4, bad_place
 add r1, r1, r2
 load r1, [r1 + 1]
 jump r7` },
  put: { needs: ['bad_place'], code: `
put: store r3, [r0 + 6]
 load r3, [r1]
 less r4, r2, r3
 jz r4, bad_place
 less r4, r2, r0
 jnz r4, bad_place
 add r1, r1, r2
 load r3, [r0 + 6]
 store r3, [r1 + 1]
 jump r7` },
  // Counts how often 10000, 1000, 100, 10 and 1 fit in. It works below nought, where there's room for one number more.
  print: { needs: [], code: `
print: store r7, [r0 + 9]
 store r0, [r0 + 10]
 less r2, r1, r0
 jz r2, print_flip
 set r2, 45
 store r2, [r0 - 2]
 jz r0, print_go
print_flip: sub r1, r0, r1
print_go: set r2, 16
 high r2, 39
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 232
 high r2, 3
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 100
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 10
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 48
 sub r2, r2, r1
 store r2, [r0 - 2]
 set r2, 10
 store r2, [r0 - 2]
 load r7, [r0 + 9]
 jump r7
print_digit: set r3, 0
print_more: add r4, r1, r2
 less r4, r0, r4
 jnz r4, print_full
 add r1, r1, r2
 addi r3, r3, 1
 jz r0, print_more
print_full: load r4, [r0 + 10]
 or r4, r4, r3
 jz r4, print_skip
 store r4, [r0 + 10]
 set r4, 48
 add r3, r3, r4
 store r3, [r0 - 2]
print_skip: jump r7` },
  truth: { needs: [], code: `
truth: jz r1, truth_not
 set r1, 116
 store r1, [r0 - 2]
 set r1, 114
 store r1, [r0 - 2]
 set r1, 117
 store r1, [r0 - 2]
 jz r0, truth_end
truth_not: set r1, 102
 store r1, [r0 - 2]
 set r1, 97
 store r1, [r0 - 2]
 set r1, 108
 store r1, [r0 - 2]
 set r1, 115
 store r1, [r0 - 2]
truth_end: set r1, 101
 store r1, [r0 - 2]
 set r1, 10
 store r1, [r0 - 2]
 jump r7` },
  write: { needs: [], code: `
write: load r2, [r1]
write_again: jz r2, write_end
 addi r1, r1, 1
 load r3, [r1]
 store r3, [r0 - 2]
 addi r2, r2, -1
 jz r0, write_again
write_end: jump r7` },
  // The dot's row goes to r4, the dot alone to r3. Outside the screen nothing happens.
  dot: { needs: [], code: `
dot: or r3, r1, r2
 set r4, 15
 less r4, r4, r3
 jnz r4, dot_end
 less r4, r3, r0
 jnz r4, dot_end
 set r3, 0
 high r3, 128
dot_again: jz r1, dot_there
 right r3, r3
 addi r1, r1, -1
 jz r0, dot_again
dot_there: load r4, [r2 - 32]
 or r4, r4, r3
 store r4, [r2 - 32]
dot_end: jump r7` },
  undot: { needs: [], code: `
undot: or r3, r1, r2
 set r4, 15
 less r4, r4, r3
 jnz r4, undot_end
 less r4, r3, r0
 jnz r4, undot_end
 set r3, 0
 high r3, 128
undot_again: jz r1, undot_there
 right r3, r3
 addi r1, r1, -1
 jz r0, undot_again
undot_there: load r4, [r2 - 32]
 or r4, r4, r3
 xor r4, r4, r3
 store r4, [r2 - 32]
undot_end: jump r7` },
  bad_zero: { needs: ['trouble'], code: 'bad_zero: set r4, 1\n jz r0, trouble' },
  bad_place: { needs: ['trouble'], code: 'bad_place: set r4, 2\n jz r0, trouble' },
  bad_size: { needs: ['trouble'], code: 'bad_size: set r4, 3\n jz r0, trouble' },
  bad_room: { needs: ['trouble'], code: 'bad_room: set r4, 4\n jz r0, trouble' },
  bad_deep: { needs: ['trouble'], code: 'bad_deep: set r4, 5\n jz r0, trouble' },
  // Notes what went wrong and where, and stands still.
  trouble: { needs: [], code: `
trouble: store r4, [r0 + 2]
 store r7, [r0 + 3]
 store r2, [r0 + 4]
 store r3, [r0 + 5]
stand: jz r0, stand` },
};

/** Collects lines, and the parts that they need. */
export class Writer {
  readonly lines: Line[] = [];
  readonly parts = new Set<string>();
  at: At | undefined;
  op(op: string, ...args: (string | number)[]): void { this.lines.push({ op, args: args.map(String), at: this.at }); }
  label(name: string): void { this.lines.push({ label: name, args: [] }); }
  /** A number into a register: one instruction if it's small, two otherwise. */
  num(r: string, n: number): void {
    const w = n & 0xffff;
    if (n >= -256 && n <= 255) this.op('set', r, n);
    else { this.op('set', r, w & 255); this.op('high', r, w >> 8); }
  }
  /** a := b + n */
  plus(a: string, b: string, n: number, spare: string): void {
    if (n === 0) { if (a !== b) this.op('copy', a, b); } else if (n >= -32 && n <= 31) this.op('addi', a, b, n);
    else { this.num(spare, n); this.op('add', a, b, spare); }
  }
  /** Loads or stores at [base + n], also when n is too big to stand in the instruction. */
  mem(op: 'load' | 'store', r: string, base: string, n: number, spare: string): void {
    if (n >= -32 && n <= 31) this.op(op, r, place(base, n));
    else { this.num(spare, n); this.op('add', spare, spare, base); this.op(op, r, `[${spare}]`); }
  }
  /** Calls something of the program's own, or one of the parts. */
  call(name: string, spare: string): void { this.op('set', spare, `<${name}`); this.op('high', spare, `>${name}`); this.op('jump', 'r7', spare); }
  part(name: string, spare: string): void { this.need(name); this.call(name, spare); }
  need(name: string): void { if (!this.parts.has(name)) { this.parts.add(name); PARTS[name]!.needs.forEach((n) => this.need(n)); } }
  /** What every program begins with. */
  begin(): void {
    this.num('r1', HEAP); this.op('store', 'r1', '[r0 + 1]');
    this.num('r1', ROOM); this.op('store', 'r1', '[r0 + 7]');
    this.num('r1', LIMIT); this.op('store', 'r1', '[r0 + 8]');
    this.num('r6', STACK);
  }
  finish(): Line[] {
    this.at = undefined;
    for (const n of Object.keys(PARTS)) if (this.parts.has(n)) this.lines.push(...parse(PARTS[n]!.code));
    return reach(this.lines);
  }
}
export const place = (base: string, n: number): string => (n === 0 ? `[${base}]` : `[${base} ${n < 0 ? '-' : '+'} ${Math.abs(n)}]`);

/** `jz` and `jnz` reach 255 instructions. Where that isn't enough, the jump becomes a longer one through r7. */
export function reach(lines: readonly Line[]): Line[] {
  let now = [...lines];
  let n = 0;
  for (;;) {
    const where = new Map<string, number>();
    let pc = 0;
    for (const l of now) if (l.label) where.set(l.label, pc); else pc++;
    pc = 0;
    let changed = false;
    now = now.flatMap((l): Line[] => {
      if (l.label) return [l];
      const here = pc++;
      const to = l.args[1];
      if ((l.op !== 'jz' && l.op !== 'jnz') || !where.has(to!) || Math.abs(where.get(to!)! - here) <= 240) return [l];
      changed = true;
      const long: Line[] = [{ op: 'set', args: ['r7', `<${to}`], at: l.at }, { op: 'high', args: ['r7', `>${to}`], at: l.at }, { op: 'jump', args: ['r7'], at: l.at }];
      if (l.op === 'jz' && l.args[0] === 'r0') return long;
      const skip = `near${++n}`;
      return [{ op: l.op === 'jz' ? 'jnz' : 'jz', args: [l.args[0]!, skip], at: l.at }, ...long, { label: skip, args: [] }];
    });
    if (!changed) return now;
  }
}
export function twigText(lines: readonly Line[]): string {
  return lines.map((l) => (l.label ? `${l.label}:` : `  ${l.op} ${l.args.join(', ')}`)).join('\n');
}

/** A name of Sprig as a label. It can't be mistaken for a register, an instruction or a part. */
export const nameOf = (f: string): string => (f === 'main' ? 'main' : `f_${f}`);

/** One instruction of Stem after another. */
export function toTwig(code: readonly Ins[]): Line[] {
  const w = new Writer();
  w.begin();
  let slots = 0;
  let inputs = 0;
  let near = 0;
  const pop = (r: string) => { w.op('addi', 'r6', 'r6', -1); w.op('load', r, '[r6]'); };
  const push = (r: string) => { w.op('store', r, '[r6]'); w.op('addi', 'r6', 'r6', 1); };
  const two = () => { pop('r2'); pop('r1'); };
  for (const i of code) {
    w.at = i.at;
    switch (i.op) {
      case 'fn':
        w.label(nameOf(i.name));
        [inputs, slots] = [i.inputs, i.slots];
        if (i.name !== 'main') {
          w.need('bad_deep');
          w.op('load', 'r1', '[r0 + 8]'); w.op('less', 'r1', 'r1', 'r6'); w.op('jnz', 'r1', 'bad_deep');
          w.mem('store', 'r7', 'r6', slots, 'r1');
          w.mem('store', 'r5', 'r6', slots + 1, 'r1');
          w.plus('r5', 'r6', -inputs, 'r1');
          w.plus('r6', 'r6', slots + 2, 'r1');
        } else { w.op('copy', 'r5', 'r6'); w.plus('r6', 'r6', slots, 'r1'); }
        break;
      case 'label': w.label(i.name); break;
      case 'push': w.num('r1', i.n); push('r1'); break;
      case 'pop': w.op('addi', 'r6', 'r6', -1); break;
      case 'dup': w.op('load', 'r1', '[r6 - 1]'); push('r1'); break;
      case 'swap': two(); push('r2'); push('r1'); break;
      case 'get': w.mem('load', 'r1', 'r5', i.n, 'r2'); push('r1'); break;
      case 'set': pop('r1'); w.mem('store', 'r1', 'r5', i.n, 'r2'); break;
      case 'add': case 'sub': case 'less': two(); w.op(i.op, 'r1', 'r1', 'r2'); push('r1'); break;
      case 'mul': two(); w.part('mul', 'r3'); push('r1'); break;
      case 'div': two(); w.part('div', 'r3'); push('r1'); break;
      case 'rem': two(); w.part('div', 'r3'); push('r2'); break;
      case 'same': two(); w.op('xor', 'r2', 'r1', 'r2'); w.op('set', 'r1', 1); w.op('jz', 'r2', `yes${++near}`); w.op('set', 'r1', 0); w.label(`yes${near}`); push('r1'); break;
      case 'not': pop('r2'); w.op('set', 'r1', 1); w.op('jz', 'r2', `yes${++near}`); w.op('set', 'r1', 0); w.label(`yes${near}`); push('r1'); break;
      case 'jump': w.op('jz', 'r0', i.to); break;
      case 'unless': pop('r1'); w.op('jz', 'r1', i.to); break;
      case 'call': w.call(nameOf(i.to), 'r1'); break;
      case 'ret':
        pop('r1');
        w.mem('load', 'r7', 'r5', inputs + slots, 'r2');
        w.op('copy', 'r6', 'r5');
        w.mem('load', 'r5', 'r6', inputs + slots + 1, 'r2');
        push('r1');
        w.op('jump', 'r7');
        break;
      case 'stop': w.op('jz', 'r0', 0); break;
      case 'make': w.num('r1', i.n); w.part('make', 'r3'); push('r1'); break;
      case 'list': two(); w.part('list', 'r3'); push('r1'); break;
      case 'at': two(); w.part('at', 'r3'); push('r1'); break;
      case 'put': pop('r3'); two(); w.part('put', 'r4'); break;
      case 'len': pop('r1'); w.op('load', 'r1', '[r1]'); push('r1'); break;
      case 'print': case 'truth': case 'write': pop('r1'); w.part(i.op, 'r3'); break;
      case 'dot': case 'undot': two(); w.part(i.op, 'r3'); break;
      case 'key': w.op('load', 'r1', '[r0 - 1]'); push('r1'); break;
    }
  }
  return w.finish();
}
