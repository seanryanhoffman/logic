// Addresses: from the one a program uses to the place in memory, and which page has to go when memory is full.

export type Access = 'read' | 'write' | 'run';
export interface Page { frame: number; /** What's allowed: letters out of r, w, x. Everything, if it doesn't say. */ may?: string; /** On disk, not in memory. */ out?: true }
export type Table = Record<number, Page>;

export interface Space {
  /** Bits of a program's address, and of the place inside a page. */
  bits: number;
  offset: number;
  /** One table, by page number; or two levels, where `inner` bits of the page number go into the second. */
  table?: Table;
  tables?: Record<number, Table>;
  inner?: number;
  /** Instead of pages: the whole program moved by `base`, and no address from `limit` on. */
  base?: number;
  limit?: number;
}
export type Fault = 'outside' | 'missing' | 'forbidden' | 'disk';
export type Found = { at: number; page?: number; frame?: number; offset?: number } | { fault: Fault; page?: number };

export function parts(s: Space, address: number): { page: number; offset: number; outer?: number; inner?: number } {
  const size = 2 ** s.offset;
  const page = Math.floor(address / size);
  const inner = s.inner === undefined ? undefined : 2 ** s.inner;
  return { page, offset: address % size, ...(inner ? { outer: Math.floor(page / inner), inner: page % inner } : {}) };
}

export function translate(s: Space, address: number, access: Access = 'read'): Found {
  if (s.base !== undefined) return address >= (s.limit ?? 2 ** s.bits) ? { fault: 'outside' } : { at: s.base + address };
  if (address >= 2 ** s.bits) return { fault: 'outside' };
  const p = parts(s, address);
  const page = s.tables ? s.tables[p.outer!]?.[p.inner!] : s.table?.[p.page];
  if (!page) return { fault: 'missing', page: p.page };
  if (page.may !== undefined && !page.may.includes(access === 'run' ? 'x' : access[0]!)) return { fault: 'forbidden', page: p.page };
  if (page.out) return { fault: 'disk', page: p.page };
  return { at: page.frame * 2 ** s.offset + p.offset, page: p.page, frame: page.frame, offset: p.offset };
}

export const FAULTS: Record<Fault, string> = {
  outside: 'the address is outside the program’s memory',
  missing: 'that page isn’t in the table',
  forbidden: 'the page is there, but this isn’t allowed on it',
  disk: 'the page is on the disk, so the system has to fetch it first',
};

export const bin = (n: number, width: number) => n.toString(2).padStart(width, '0');

// Which page goes

export type Replace = 'fifo' | 'lru' | 'opt' | 'clock';
export const REPLACE: Record<Replace, string> = {
  fifo: 'First in, first out: the page that has been here longest goes.',
  lru: 'Least recently used: the page that hasn’t been used for the longest time goes.',
  opt: 'The best there could be: the page that’s needed again furthest in the future goes.',
  clock: 'The clock: the hand goes round. A page used since the hand last passed loses its mark and stays; the first one without a mark goes.',
};
export interface Visit {
  page: string;
  hit: boolean;
  /** The page that had to go, or none if there was room. */
  out?: string;
  /** What's in memory afterwards, place by place. */
  frames: (string | null)[];
  /** The clock's marks and hand afterwards. */
  marks?: boolean[];
  hand?: number;
  /** For the best rule: others that would have done as well. */
  also?: string[];
}
export function visits(trace: string[], frames: number, rule: Replace): Visit[] {
  const mem: (string | null)[] = Array(frames).fill(null);
  const came: number[] = Array(frames).fill(0), used: number[] = Array(frames).fill(0);
  const marks: boolean[] = Array(frames).fill(false);
  let hand = 0;
  return trace.map((page, t) => {
    let i = mem.indexOf(page);
    const hit = i >= 0;
    let out: string | undefined;
    let also: string[] | undefined;
    if (!hit) {
      i = mem.indexOf(null);
      if (i < 0) {
        if (rule === 'fifo') i = came.indexOf(Math.min(...came));
        else if (rule === 'lru') i = used.indexOf(Math.min(...used));
        else if (rule === 'opt') {
          const next = mem.map((p) => { const n = trace.indexOf(p!, t); return n < 0 ? Infinity : n; });
          const far = Math.max(...next);
          i = next.indexOf(far);
          const same = mem.filter((_, k) => k !== i && next[k] === far) as string[];
          if (same.length) also = same;
        } else {
          while (marks[hand]) { marks[hand] = false; hand = (hand + 1) % frames; }
          i = hand;
        }
        out = mem[i]!;
      }
      mem[i] = page;
      came[i] = t + 1;
      if (rule === 'clock') hand = (i + 1) % frames;
    }
    used[i] = t + 1;
    marks[i] = true;
    return { page, hit, ...(out !== undefined ? { out } : {}), frames: [...mem], ...(rule === 'clock' ? { marks: [...marks], hand } : {}), ...(also ? { also } : {}) };
  });
}
