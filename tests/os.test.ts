import { describe, expect, it } from 'vitest';
import { diskAnswer, judgeDisk, judgeSchedule, judgeSync, judgeTranslate, judgeVisit, readNumber, wayTo } from '../src/os/cards';
import { copyOf, find, format, halfway, inspect, perform, textOf, type Work } from '../src/os/disk';
import { translate, visits, type Replace } from '../src/os/pages';
import { mean, run, times, type Job, type Plan } from '../src/os/sched';
import type { DiskCard, EvictCard, RaceCard, ScheduleCard, SyncCard, TranslateCard } from '../src/engine/types';

const line = (p: Plan) => run(p).map((r) => r.name ?? '-').join('');
const JOBS: Job[] = [{ name: 'A', at: 0, needs: 5 }, { name: 'B', at: 1, needs: 3 }, { name: 'C', at: 2, needs: 1 }];

describe('whose turn it is', () => {
  it('follows each rule', () => {
    expect(line({ jobs: JOBS, rule: 'fifo' })).toBe('AAAAABBBC');
    expect(line({ jobs: JOBS, rule: 'sjf' })).toBe('AAAAACBBB');
    expect(line({ jobs: JOBS, rule: 'stcf' })).toBe('ABCBBAAAA');
    // Worked out by hand. t1: B joins, then A goes to the end behind it. t2: C joins, then B behind A.
    expect(line({ jobs: JOBS, rule: 'rr', slice: 1 })).toBe('ABACBABAA');
    expect(line({ jobs: JOBS, rule: 'rr', slice: 2 })).toBe('AABBCAABA');
    expect(line({ jobs: [{ name: 'A', at: 0, needs: 4 }, { name: 'B', at: 0, needs: 4, weight: 2 }], rule: 'fair' })).toBe('ABBABBAA');
  });
  it('sends whoever uses up its time a level down, even in small pieces', () => {
    const game: Job[] = [{ name: 'A', at: 0, needs: 8 }, { name: 'G', at: 0, needs: 6, every: 1, waits: 1 }];
    const fairly = line({ jobs: game, rule: 'mlfq', slice: 2, levels: 2 });
    const gamed = line({ jobs: game, rule: 'mlfq', slice: 2, levels: 2, forgets: true });
    expect(gamed.lastIndexOf('G')).toBeLessThan(fairly.lastIndexOf('G'));
  });
  it('leaves the processor idle when everyone waits, and measures times', () => {
    expect(line({ jobs: [{ name: 'A', at: 1, needs: 2, every: 1, waits: 2 }], rule: 'fifo' })).toBe('-A--A');
    const t = times(JOBS, [...'AAAAABBBC']);
    expect(t.map((x) => [x.response, x.turnaround])).toEqual([[0, 5], [4, 7], [6, 7]]);
    expect(mean([5, 7, 7])).toBe(6.33);
  });
  it('gives every job exactly the time it needs, whatever the rule', () => {
    let seed = 7;
    const r = (n: number) => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed % n; };
    for (let k = 0; k < 300; k++) {
      const jobs = Array.from({ length: 2 + r(3) }, (_, i) => ({ name: 'ABCDE'[i]!, at: r(6), needs: 1 + r(6), ...(r(3) ? {} : { every: 1 + r(3), waits: 1 + r(3) }), ...(r(3) ? {} : { weight: 1 + r(3) }) }));
      for (const rule of ['fifo', 'sjf', 'stcf', 'rr', 'mlfq', 'fair', 'lottery'] as const) {
        const rows = run({ jobs, rule, slice: 1 + r(3), boost: r(2) ? 5 + r(9) : undefined, draws: Array.from({ length: 60 }, () => r(50)) });
        for (const j of jobs) {
          expect(rows.filter((x) => x.name === j.name).length, `${rule} ${JSON.stringify(jobs)}`).toBe(j.needs);
          expect(rows.findIndex((x) => x.name === j.name)).toBeGreaterThanOrEqual(j.at);
        }
      }
    }
  });
  it('says where a schedule goes wrong', () => {
    const card: ScheduleCard = { id: 'x', kind: 'schedule', plan: { jobs: JOBS, rule: 'fifo' } };
    expect(judgeSchedule(card, [...'AAAAABBBC']).ok).toBe(true);
    expect(judgeSchedule(card, [...'AAAAAC'])).toMatchObject({ ok: false, says: expect.stringContaining('right up to time 5') });
    expect(judgeSchedule(card, [...'AAAA']).ok).toBe(null);
  });
});

describe('addresses', () => {
  const card: TranslateCard = { id: 'x', kind: 'translate', space: { bits: 8, offset: 4, table: { 0: { frame: 3, may: 'rx' }, 1: { frame: 7 }, 2: { frame: 1, out: true } } }, address: 0x1a };
  it('finds the place, or the reason why there’s none', () => {
    expect(translate(card.space, 0x1a)).toMatchObject({ at: 0x7a });
    expect(translate(card.space, 0x04, 'write')).toMatchObject({ fault: 'forbidden' });
    expect(translate(card.space, 0x04, 'run')).toMatchObject({ at: 0x34 });
    expect(translate(card.space, 0x20)).toMatchObject({ fault: 'disk' });
    expect(translate(card.space, 0x30)).toMatchObject({ fault: 'missing' });
    expect(translate({ bits: 8, offset: 0, base: 0x40, limit: 0x20 }, 0x1f)).toMatchObject({ at: 0x5f });
    expect(translate({ bits: 8, offset: 0, base: 0x40, limit: 0x20 }, 0x20)).toMatchObject({ fault: 'outside' });
    expect(translate({ bits: 6, offset: 2, inner: 2, tables: { 2: { 1: { frame: 9 } } } }, 0b100111)).toMatchObject({ at: 39 });
  });
  it('tells the usual slips apart', () => {
    expect(judgeTranslate(card, 0x7a).ok).toBe(true);
    expect(judgeTranslate(card, 0x70)).toMatchObject({ says: expect.stringContaining('inside the page is still missing') });
    expect(judgeTranslate(card, 0x11)).toMatchObject({ says: expect.stringContaining('not added') });
    expect(judgeTranslate(card, 0x3a)).toMatchObject({ says: expect.stringContaining('wrong frame') });
    expect(judgeTranslate(card, 'fault').ok).toBe(false);
    expect([readNumber('0x1A'), readNumber('0b1 01'), readNumber('26'), readNumber('1a')]).toEqual([26, 5, 26, null]);
  });
});

describe('which page goes', () => {
  const missed = (t: string, n: number, r: Replace) => visits([...t], n, r).filter((v) => !v.hit).length;
  it('counts what the textbooks count', () => {
    // Bélády’s example: with first in, first out, more memory can mean more to fetch.
    expect([3, 4].map((n) => missed('123412512345', n, 'fifo'))).toEqual([9, 10]);
    expect([3, 4].map((n) => missed('123412512345', n, 'lru'))).toEqual([10, 8]);
    expect([3, 4].map((n) => missed('123412512345', n, 'opt'))).toEqual([7, 6]);
    // The usual example of 20 visits (Silberschatz): 15, 12 and 9 with three places.
    expect(['fifo', 'lru', 'opt'].map((r) => missed('70120304230321201701', 3, r as Replace))).toEqual([15, 12, 9]);
  });
  it('never does better than the best rule', () => {
    let seed = 3;
    const r = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return 'ABCDE'[(seed >> 8) % 5]!; };
    for (let k = 0; k < 200; k++) {
      const t = Array.from({ length: 14 }, r).join('');
      for (const n of [2, 3]) for (const rule of ['fifo', 'lru', 'clock'] as const) expect(missed(t, n, rule), t).toBeGreaterThanOrEqual(missed(t, n, 'opt'));
    }
  });
  it('judges one visit at a time', () => {
    const card: EvictCard = { id: 'x', kind: 'evict', trace: [...'ABCA'], frames: 2, rule: 'lru' };
    expect(judgeVisit(card, 0, 'room').ok).toBe(true);
    expect(judgeVisit(card, 2, { out: 'A' }).ok).toBe(true);
    expect(judgeVisit(card, 2, { out: 'B' }).ok).toBe(false);
    expect(judgeVisit(card, 3, 'hit').ok).toBe(false);
  });
});

describe('the disk', () => {
  const files = { 'home/a.txt': ['one', 'two'], 'b.txt': ['x'] };
  it('reads from the root down', () => {
    const d = format(files);
    expect(textOf(d, '/home/a.txt')).toBe('onetwo');
    expect(perform(d, { do: 'read', path: '/home/a.txt' }).map((t) => t.place)).toEqual(['inode 0', 'data 0', 'inode 1', 'data 1', 'inode 2', 'data 2']);
  });
  it('leaves a disk that fits together after every kind of work', () => {
    const works: Work[] = [{ do: 'append', path: '/b.txt', text: 'y' }, { do: 'create', path: '/home/c' }, { do: 'mkdir', path: '/d' }, { do: 'link', path: '/d/a', to: '/home/a.txt' }, { do: 'remove', path: '/home/a.txt' }, { do: 'remove', path: '/d/a' }];
    const d = format(files);
    for (const w of works) { perform(d, w); expect(inspect(d), JSON.stringify(w)).toEqual([]); }
    expect(find(d, '/home/a.txt')).toBe(null);
    for (const w of works.slice(0, 5)) {
      const before = format(files);
      for (const x of works) { if (x === w) break; perform(before, x); }
      const wrote = perform(copyOf(before), w).filter((t) => t.write).map((t) => t.place);
      expect(halfway(before, w, []), JSON.stringify(w)).toEqual(before);
      const after = copyOf(before); perform(after, w);
      expect(halfway(before, w, wrote)).toEqual(after);
    }
  });
  it('says what a power cut leaves behind', () => {
    const work: Work = { do: 'append', path: '/b.txt', text: 'y' };
    const after = (arrived: DiskCard['arrived']) => diskAnswer({ id: 'x', kind: 'disk', files, work, ask: 'wrong', arrived }).sort();
    // The cases of Operating Systems: Three Easy Pieces, chapter 42: only the data, only the inode, only the map.
    expect(after(['data 5'])).toEqual([]);
    expect(after(['inode 3'])).toEqual(['garbage', 'shared']);
    expect(after(['data map'])).toEqual(['lost']);
    // And two of the three.
    expect(after(['inode 3', 'data map'])).toEqual(['garbage']);
    expect(after(['inode 3', 'data 5'])).toEqual(['shared']);
    expect(after(['data map', 'data 5'])).toEqual(['lost']);
  });
  it('judges order for reading and a set for writing', () => {
    const read: DiskCard = { id: 'x', kind: 'disk', files, work: { do: 'read', path: '/b.txt' }, ask: 'reads' };
    expect(judgeDisk(read, diskAnswer(read)).ok).toBe(true);
    expect(judgeDisk(read, [...diskAnswer(read)].reverse()).ok).toBe(false);
    const write: DiskCard = { ...read, work: { do: 'create', path: '/c' }, ask: 'writes' };
    expect(judgeDisk(write, [...diskAnswer(write)].reverse()).ok).toBe(true);
    expect(judgeDisk(write, diskAnswer(write).slice(1)).ok).toBe(false);
  });
});

describe('cards on threads', () => {
  const race: RaceCard = { id: 'x', kind: 'race', prompt: 'x', shared: { n: 0 }, threads: { A: ['n = n + 1;'], B: ['n = n + 1;'] }, aim: { end: 'n == 1' } };
  const sync: SyncCard = { id: 'y', kind: 'sync', prompt: 'x', shared: { n: 0, m: 'lock' }, threads: race.threads, ends: ['n == 2'], keep: ['n = n + 1;'], solution: { A: ['lock(m);', 'n = n + 1;', 'unlock(m);'], B: ['lock(m);', 'n = n + 1;', 'unlock(m);'] } };
  it('finds the way to a lost count', () => expect(wayTo(race)!.map((m) => m.who)).toHaveLength(4));
  it('takes any program that’s right in every order, and no other', () => {
    expect(judgeSync(sync, sync.solution).ok).toBe(true);
    expect(judgeSync(sync, { ...sync.solution, B: race.threads.B! })).toMatchObject({ ok: false, trouble: { k: 'end' } });
    expect(judgeSync(sync, { A: ['add(&n, 1);'], B: ['add(&n, 1);'] })).toMatchObject({ ok: false, says: expect.stringContaining('still has to do') });
    expect(judgeSync(sync, { A: ['lock(m'] }).ok).toBe(null);
    const tool = { ...sync, uses: { B: ['add(|lock('] } };
    expect(judgeSync(tool, sync.solution).ok).toBe(true);
    expect(judgeSync({ ...tool, uses: { B: ['xchg('] } }, sync.solution)).toMatchObject({ ok: false, says: expect.stringContaining('has to use `xchg`') });
  });
});
