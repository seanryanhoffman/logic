// A conversation over TCP, written as a script (Course 17, unit 5):
//
//   A 100, B 300            the two sides and their first numbers
//   A SYN                   what each sends, in order
//   B SYN
//   A                       only an acknowledgement
//   A 5                     five bytes
//   A 5 lost                five more that don't arrive
//   A again 5               line 5 of the conversation once more
//   B FIN
//
// The numbers of each segment follow from that.

export interface Segment { from: string; to: string; flags: string[]; seq: number; ack: number | null; size: number; lost: boolean; again?: number; /** What it says, for the lesson. */ line: number }
export interface Talk { sides: [string, string]; first: [number, number]; segments: Segment[] }
interface End { next: number; /** The byte it waits for. */ want: number | null; /** Pieces that came too early: from, to. */ early: [number, number][] }

export function readTalk(script: readonly string[]): Talk {
  const m = /^(\w+)\s+(\d+)\s*,\s*(\w+)\s+(\d+)$/.exec(script[0]?.trim() ?? '');
  if (!m) throw new Error('The first line names both sides and their first numbers, as in “A 100, B 300”.');
  const sides: [string, string] = [m[1]!, m[3]!], first: [number, number] = [Number(m[2]), Number(m[4])];
  const ends: Record<string, End> = { [sides[0]]: { next: first[0], want: null, early: [] }, [sides[1]]: { next: first[1], want: null, early: [] } };
  const out: Segment[] = [];
  script.slice(1).forEach((raw, i) => {
    const w = raw.trim().split(/\s+/);
    const from = w.shift()!;
    if (!sides.includes(from)) throw new Error(`Line ${i + 1}: there’s no side called ${from}.`);
    const to = sides[0] === from ? sides[1] : sides[0], me = ends[from]!, you = ends[to]!;
    const lost = w.at(-1) === 'lost' && !!w.pop();
    let s: Segment;
    if (w[0] === 'again') {
      const old = out[Number(w[1]) - 1];
      if (!old || old.from !== from) throw new Error(`Line ${i + 1}: ${from} didn’t send line ${w[1]}.`);
      s = { ...old, ack: me.want, lost, again: Number(w[1]), line: i + 1 };
    } else {
      const flags = w.filter((x) => /^(SYN|FIN)$/.test(x)), sizes = w.filter((x) => /^\d+$/.test(x)).map(Number);
      if (flags.length + sizes.length !== w.length || sizes.length > 1) throw new Error(`Line ${i + 1}: “${raw}” isn’t clear.`);
      const size = sizes[0] ?? 0;
      s = { from, to, flags, seq: me.next, ack: me.want, size, lost, line: i + 1 };
      me.next += size + flags.length;
    }
    if (s.ack !== null && !s.flags.includes('ACK')) s = { ...s, flags: [...s.flags, 'ACK'] };
    out.push(s);
    if (lost) return;
    const long = s.size + s.flags.filter((f) => f !== 'ACK').length;
    if (s.flags.includes('SYN') && you.want === null) you.want = s.seq + 1;
    else if (long && you.want !== null) {
      you.early.push([s.seq, s.seq + long]);
      for (let moved = true; moved; ) {
        moved = false;
        for (const [a, b] of you.early) if (a <= you.want && b > you.want) { you.want = b; moved = true; }
      }
    }
  });
  return { sides, first, segments: out };
}
export const sayFlags = (s: Segment) => s.flags.join(' ') || '—';
