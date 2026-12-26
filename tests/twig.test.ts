import { describe, expect, it } from 'vitest';
import { build, make, type Circuit } from '../src/chips/hdl';
import { LIBRARY } from '../src/chips/library';
import { PROGRAMS } from '../src/ui/chips/programs';
import { assemble, disassemble, OPS, Twig } from '../src/chips/twig';

const chip = (name: string): Circuit => build(LIBRARY.get(name)!, LIBRARY);
/** Numbers that look random and are the same every time. */
function* dice(seed = 1): Generator<number> { for (let x = seed; ; ) { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; yield (x >> 8) & 0xffff; } }
const wrong = (source: string): string => { try { make(source, LIBRARY); return ''; } catch (e) { return (e as Error).message; } };

describe('chips', () => {
  it('small chips do what their names say, for every input', () => {
    const two = (name: string, f: (a: number, b: number) => number) => {
      const c = chip(name);
      for (const a of [0, 1]) for (const b of [0, 1]) { c.set('a', a); c.set('b', b); c.settle(); expect(c.out('out'), `${name} ${a} ${b}`).toBe(f(a, b)); }
    };
    two('And', (a, b) => a & b); two('Or', (a, b) => a | b); two('Xor', (a, b) => a ^ b);
    const m = chip('Mux');
    for (let i = 0; i < 8; i++) { m.set('a', i & 1); m.set('b', (i >> 1) & 1); m.set('sel', i >> 2); m.settle(); expect(m.out('out')).toBe(i >> 2 ? (i >> 1) & 1 : i & 1); }
  });
  it('the ALU does its eight things', () => {
    const c = chip('Alu');
    const g = dice();
    const s = (n: number) => (n & 0x8000 ? n - 65536 : n);
    const f = [(x: number, y: number) => x + y, (x: number, y: number) => x - y, (x: number, y: number) => x & y, (x: number, y: number) => x | y, (x: number, y: number) => x ^ y, (_: number, y: number) => y, (x: number) => x >> 1, (x: number, y: number) => (s(x) < s(y) ? 1 : 0)];
    for (let i = 0; i < 800; i++) {
      const [x, y] = i < 200 ? [[0, 1, 0x7fff, 0x8000, 0xffff][i % 5]!, [0, 1, 0x7fff, 0x8000, 0xffff][Math.floor(i / 5) % 5]!] : [g.next().value as number, g.next().value as number];
      const op = i % 8;
      c.set('x', x); c.set('y', y); c.set('op', op); c.settle();
      expect(c.out('out'), `${op}: ${x} ${y}`).toBe(f[op]!(x, y) & 0xffff);
    }
  });
  it('a register keeps its value until it’s told to load', () => {
    const c = make('chip R(in[16], load) -> out[16]\n out = Dff(Mux(out, in, load))', LIBRARY);
    expect(c.remembers).toBe(true);
    c.set('in', 700); c.set('load', 1); c.settle(); expect(c.out('out')).toBe(0);
    c.tick(); expect(c.out('out')).toBe(700);
    c.set('in', 5); c.set('load', 0); c.tick(); expect(c.out('out')).toBe(700);
    c.reset(); expect(c.out('out')).toBe(0);
    expect(c.dffs).toBe(16);
  });
  it('says plainly what’s wrong with a chip', () => {
    expect(wrong('chip A(a) -> out\n out = Nad(a, a)')).toMatch(/no chip `Nad`.*mean `Nand`/);
    expect(wrong('chip A(a) -> out\n out = Nand(a)')).toMatch(/needs 2 inputs, `a` and `b`, but gets 1/);
    expect(wrong('chip A(a) -> out\n out = Nand(a, b)')).toMatch(/Nothing gives `b` a value/);
    expect(wrong('chip A(a) -> out\n x = Not(a)')).toMatch(/Nothing gives `out` a value/);
    expect(wrong('chip A(a) -> out\n out = Nand(a, out)')).toMatch(/`out` goes round in a circle/);
    expect(wrong('chip A(a) -> out\n x = y\n y = x\n out = Not(x)')).toMatch(/circle|how many wires/);
    expect(wrong('chip A(a) -> out\n out = Not(a)\n out = a')).toMatch(/gets a value twice/);
    expect(wrong('chip A(a) -> out\n a = Not(a)\n out = a')).toMatch(/is an input/);
    expect(wrong('chip A(a) -> out\n out = HalfAdder(a, a)')).toMatch(/gives 2 results/);
    expect(wrong('chip A(a) -> out\n out = Not(HalfAdder(a, a))')).toMatch(/line of its own/);
    expect(wrong('chip A(a[4]) -> out\n out = a[4]')).toMatch(/wires 0 to 3/);
    expect(wrong('chip A(a[4]) -> out\n out = a')).toMatch(/has 1 wire, but gets 4/);
    expect(wrong('chip A(a[4]) -> out[16]\n out = Add(a, a)')).toMatch(/has 16 wires, but gets 4/);
    expect(wrong('chip A(a[4], b[3]) -> out[4]\n out = And(a, b)')).toMatch(/different sizes/);
    expect(wrong('chip A(a) -> out[4]\n out[0..2] = a')).toMatch(/Nothing gives `out\[3\]`/);
    expect(wrong('chip A(a) -> out\n out = A(a)')).toMatch(/itself/);
    expect(wrong('chip A(a) -> out\n out Not(a)')).toMatch(/should be a `=`/);
    expect(wrong('')).toMatch(/no chip here yet/);
    expect(wrong('out = 1')).toMatch(/begins with a line/);
  });
});

describe('Twig', () => {
  const bothWays = (words: number[], ticks: number, set?: (m: Twig, c: Circuit) => void) => {
    const m = new Twig(words);
    const c = chip('Computer');
    c.memories.find((x) => x.kind === 'Rom')!.words.set(words);
    const ram = c.memories.find((x) => x.kind === 'Ram')!.words;
    set?.(m, c);
    c.settle();
    for (let i = 0; i < ticks && !m.halted; i++) {
      expect(c.out('pc'), `step ${i}: ${disassemble(words[m.pc]!)}`).toBe(m.pc);
      m.step();
      c.tick();
    }
    expect(ram.every((w, i) => i > 0xfffd || w === m.mem[i])).toBe(true);
    return { m, c };
  };
  it('the gates and the quick version agree on programs made of dice', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = dice(seed);
      // A load from the key's address is the one thing the bare gates don't have.
      const words = Array.from({ length: 200 }, () => g.next().value as number);
      const m = new Twig(words);
      const c = chip('Computer');
      c.memories.find((x) => x.kind === 'Rom')!.words.set(words);
      c.settle();
      for (let i = 0; i < 400 && !m.halted && m.pc < 200; i++) {
        const w = words[m.pc]!;
        expect(c.read(c.signals.get('data')!), `seed ${seed} step ${i}: the register read`).toBe(m.r[w & 0x8000 ? (w >> 9) & 7 : w & 7]);
        expect(c.out('pc'), `seed ${seed} step ${i}`).toBe(m.pc);
        if (w >> 12 === 9 && ((m.r[(w >> 6) & 7]! + (w & 63) - (w & 32 ? 64 : 0)) & 0xffff) === 0xffff) break;
        m.step();
        c.tick();
      }
    }
  });
  it('runs a real program on the gates: 13 times 11, by adding', () => {
    const a = assemble('set r1, 13\nset r2, 11\nloop:\n jz r2, end\n add r3, r3, r1\n addi r2, r2, -1\n jz r0, loop\nend:\n store r3, [r0 + 5]\nstop: jz r0, stop');
    expect(a.errors).toEqual([]);
    const { m, c } = bothWays(a.words, 500);
    expect(m.mem[5]).toBe(143);
    expect(m.halted).toBe(true);
    expect(c.nands).toBeGreaterThan(2000);
  });
  it('every instruction is read back as it was written', () => {
    const g = dice(7);
    for (let i = 0; i < 4000; i++) {
      const w = g.next().value as number;
      const text = disassemble(w);
      const again = assemble(text);
      expect(again.errors, text).toEqual([]);
      expect(disassemble(again.words[0]!)).toBe(text);
    }
    expect(OPS.length).toBe(16);
  });
  it('explains mistakes in a program', () => {
    const e = (s: string) => assemble(s).errors.map((x) => `${x.line}: ${x.message}`).join('\n');
    expect(e('ad r1, r2, r3')).toMatch(/no instruction `ad`.*mean `add`/);
    expect(e('add r1, r2')).toMatch(/missing.*add r1, r2, r3/);
    expect(e('add r1, r2, r9')).toMatch(/no `r9`/);
    expect(e('add r1, r2, 5')).toMatch(/register should stand/);
    expect(e('set r1, 500')).toMatch(/from -256 to 255/);
    expect(e('jz r1, nowhere')).toMatch(/no label `nowhere`/);
    expect(e('load r1, r2')).toMatch(/address in brackets/);
    expect(e('a: a: set r1, 1')).toMatch(/two labels/);
    expect(e('set r1, 5, 6')).toMatch(/too much/);
    expect(e("set r1, 'A' # a letter")).toBe('');
    expect(e('store r1, [-2]\nload r2, [r3 - 1]\nload r2, [r3]')).toBe('');
  });
  it('writes, draws and stops', () => {
    const m = new Twig(assemble("set r1, 'H'\nstore r1, [-2]\nset r1, 'i'\nstore r1, [-2]\nset r2, -32\nset r1, 7\nstore r1, [r2 + 3]").words);
    m.run(100);
    expect(m.text).toBe('Hi');
    expect(m.screen()[3]).toBe(7);
    expect(m.halted).toBe(true);
  });
  it('the Lab’s programs work', () => {
    const run = (name: string, steps = 100_000, key = 0) => { const a = assemble(PROGRAMS.find((p) => p.name === name)!.text); expect(a.errors, name).toEqual([]); const m = new Twig(a.words); m.key = key; m.run(steps); return m; };
    expect(run('Hello').text).toBe('hi!');
    expect(run('Times').r[3]).toBe(156);
    const face = run('A picture').screen();
    expect(face.filter(Boolean).length).toBe(8);
    // The face is the same from both sides, but for nothing.
    for (const w of face) expect([...w.toString(2).padStart(16, '0')].reverse().join('')).toBe(w.toString(2).padStart(16, '0'));
    const still = run('Catch', 3_000_000);
    expect(still.text).toMatch(/^[*.]{50,}$/);
    expect(new Set(still.text).size).toBe(2);
    expect(run('Catch', 60_000, 27).screen()[15]).toBe(0b1110000000000000);
    expect(run('Catch', 60_000, 26).screen()[15]! & 7).toBe(7);
  });
});
