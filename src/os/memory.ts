import { source, type CJob } from './c';

// Pictures of a C program's memory. They're never drawn by hand: a line `//@ x, *p, a[0..3]` in the program prints where
// those things stand and what's in them, and the picture is made of that.

export interface Box { name: string; at: number; size: number; kind: 'int' | 'char' | 'address' | 'other'; value: string; where: 'stack' | 'heap' | 'globals' }

const HELP = `#include <stdio.h>
extern char _end[];
#define PIC_K(x) _Generic((x), char: 'c', signed char: 'c', unsigned char: 'c', int: 'i', unsigned: 'i', long: 'i', unsigned long: 'i', short: 'i', double: 'd', default: 'p')
#define PIC(n, x) do { printf("@m\\t%s\\t%lu\\t%d\\t%c%c\\t", n, (unsigned long)&(x), (int)sizeof(x), PIC_K(x), (unsigned long)&(x) >= 0xbf000000ul ? 's' : (char *)&(x) >= _end ? 'h' : 'g'); pic_v(&(x), sizeof(x), PIC_K(x)); } while (0)
static void pic_v(void *p, int size, char k) {
  if (k == 'c') printf("%d\\n", *(char *)p);
  else if (k == 'd') printf("%g\\n", *(double *)p);
  else if (k == 'p') printf("%lu\\n", *(unsigned long *)p);
  else printf("%d\\n", size == 2 ? *(short *)p : *(int *)p);
}
`;
const MARK = /^(\s*)\/\/@\s*(.+)$/;
/** The program as it's shown, without the marks. */
export const shown = (program: string[]) => program.filter((l) => !MARK.test(l));

export function pictureJob(program: string[]): CJob {
  const lines = program.map((l) => {
    const m = MARK.exec(l);
    if (!m) return l;
    return m[2]!.split(/\s*,\s*/).flatMap((x) => {
      const r = /^(.*)\[(\d+)\.\.(\d+)\]$/.exec(x);
      return r ? Array.from({ length: +r[3]! - +r[2]! + 1 }, (_, i) => `${r[1]}[${+r[2]! + i}]`) : [x];
    }).map((x) => `PIC(${JSON.stringify(x)}, ${x});`).join(' ');
  });
  return { given: HELP, program: lines.join('\n'), runs: [{}] };
}
export const pictureSource = (program: string[]) => source(pictureJob(program));

export function boxes(out: string): Box[] {
  const all = new Map<number, Box>();
  for (const l of out.split('\n')) {
    const m = /^@m\t(.+)\t(\d+)\t(\d+)\t(.)(.)\t(.*)$/.exec(l);
    if (!m) continue;
    const at = Number(m[2]);
    const kind = m[4] === 'c' ? 'char' : m[4] === 'i' ? 'int' : m[4] === 'p' ? 'address' : 'other';
    all.set(at, { name: m[1]!, at, size: Number(m[3]), kind, value: m[6]!, where: m[5] === 's' ? 'stack' : m[5] === 'h' ? 'heap' : 'globals' });
  }
  return [...all.values()].sort((a, b) => b.at - a.at);
}
export const hex = (n: number) => `0x${n.toString(16)}`;
export const letter = (code: number) => (code === 0 ? '\\0' : code === 10 ? '\\n' : code >= 32 && code < 127 ? String.fromCharCode(code) : String(code));
