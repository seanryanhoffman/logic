import { describe, expect, it } from 'vitest';
import { explore, outcomes, program, start, step, ThreadError, type Setup, type Wanted } from '../src/os/threads';

const run = (s: Setup, w: Wanted = {}) => explore(program(s), w);
const plus = ['n = n + 1;'];

describe('threads, in every order', () => {
  it('loses a count when two threads add at once', () => {
    const s = { shared: { n: 0 }, threads: { A: plus, B: plus } };
    expect(outcomes(program(s)).ends.map((m) => m.n).sort()).toEqual([1, 2]);
    const t = run(s, { ends: ['n == 2'] }).trouble!;
    expect(t.k).toBe('end');
    expect(t.k === 'end' && t.trace.map((m) => m.who)).toEqual([0, 1, 0, 1]);
    expect(run({ shared: { n: 0, m: 'lock' }, threads: { A: ['lock(&m);', 'n++;', 'unlock(&m);'], B: ['lock(m);', 'n += 1;', 'unlock(m);'] } }, { ends: ['n == 2'] }).trouble).toBeNull();
    expect(outcomes(program({ shared: { n: 0 }, threads: { A: ['add(&n, 1);'], B: ['add(&n, 1);'] } })).ends).toEqual([{ n: 2 }]);
  });
  it('finds a deadlock, and none when the locks are taken in one order', () => {
    const two = (a: string, b: string) => [`lock(${a});`, `lock(${b});`, `unlock(${b});`, `unlock(${a});`];
    const shared = { a: 'lock', b: 'lock' } as const;
    const t = run({ shared, threads: { A: two('a', 'b'), B: two('b', 'a') } }).trouble!;
    expect(t.k).toBe('stuck');
    expect(run({ shared, threads: { A: two('a', 'b'), B: two('a', 'b') } }).trouble).toBeNull();
  });
  it('knows that looking and then taking isn’t a lock, that xchg is, and that Peterson’s way works', () => {
    const naive = ['while (taken) ;', 'taken = 1;', 'critical;', 'taken = 0;'];
    expect(run({ shared: { taken: 0 }, threads: { A: naive, B: naive } }).trouble!.k).toBe('crowd');
    const good = ['while (xchg(&taken, 1)) ;', 'critical;', 'taken = 0;'];
    expect(run({ shared: { taken: 0 }, threads: { A: good, B: good } }).trouble).toBeNull();
    const cas = ['while (!cas(&taken, 0, 1)) ;', 'critical;', 'taken = 0;'];
    expect(run({ shared: { taken: 0 }, threads: { A: cas, B: cas } }).trouble).toBeNull();
    const peterson = (me: number, you: number) => [`want[${me}] = 1;`, `turn = ${you};`, `while (want[${you}] && turn == ${you}) ;`, 'critical;', `want[${me}] = 0;`];
    expect(run({ shared: { want: [0, 0], turn: 0 }, threads: { A: peterson(0, 1), B: peterson(1, 0) } }).trouble).toBeNull();
    const polite = (me: number, you: number) => [`want[${me}] = 1;`, `while (want[${you}]) ;`, 'critical;', `want[${me}] = 0;`];
    expect(run({ shared: { want: [0, 0] }, threads: { A: polite(0, 1), B: polite(1, 0) } }).trouble!.k).toBe('endless');
  });
  it('waits on conditions as POSIX does', () => {
    const shared = { ready: 0, m: 'lock', c: 'cond' } as const;
    const child = ['lock(m);', 'ready = 1;', 'signal(c);', 'unlock(m);'];
    expect(run({ shared, threads: { A: ['lock(m);', 'while (!ready) wait(c, m);', 'unlock(m);'], B: child } }).trouble).toBeNull();
    expect(run({ shared, threads: { A: ['lock(m);', 'wait(c, m);', 'unlock(m);'], B: child } }).trouble!.k).toBe('stuck');
    // One producer and two consumers with one condition: the wrong one can be woken.
    const s = (put: string, got: string, wake: string, look = 'while') => ({
      shared: { full: 0, m: 'lock', c: 'cond', d: 'cond' } as const,
      threads: {
        P: ['lock(m);', `${look} (full) wait(${put}, m);`, 'full = 1;', `${wake}(${got});`, 'unlock(m);', 'lock(m);', `${look} (full) wait(${put}, m);`, 'full = 1;', `${wake}(${got});`, 'unlock(m);'],
        A: ['lock(m);', `${look} (!full) wait(${got}, m);`, 'full = 0;', `${wake}(${put});`, 'unlock(m);'],
        B: ['lock(m);', `${look} (!full) wait(${got}, m);`, 'full = 0;', `${wake}(${put});`, 'unlock(m);'],
      },
    });
    expect(run(s('c', 'c', 'signal')).trouble!.k).toBe('stuck');
    expect(run(s('c', 'c', 'broadcast')).trouble).toBeNull();
    expect(run(s('c', 'd', 'signal')).trouble).toBeNull();
  });
  it('counts permits', () => {
    const t = ['down(s);', 'critical;', 'up(s);'];
    expect(run({ shared: { s: { sem: 1 } }, threads: { A: t, B: t, C: t } }).trouble).toBeNull();
    expect(run({ shared: { s: { sem: 2 } }, threads: { A: t, B: t, C: t } }).trouble!.k).toBe('crowd');
    expect(run({ shared: { s: { sem: 0 } }, threads: { A: t, B: t } }).trouble!.k).toBe('stuck');
  });
  it('has loops, branches, arrays and variables of its own', () => {
    const r = outcomes(program({ shared: { a: [3, 1, 2], best: 0 }, threads: { A: ['int i = 0;', 'while (i < 3) {', '  int x = a[i];', '  if (x > best) best = x; else i = i + 0;', '  i++;', '}'] } }));
    expect(r.ends).toEqual([{ a: [3, 1, 2], best: 3 }]);
    expect(outcomes(program({ shared: { n: 0 }, threads: { A: ['while (1) {', 'n++;', 'if (n == 3) break;', '}'] } })).ends).toEqual([{ n: 3 }]);
  });
  it('says what it can’t read, and what goes wrong while it runs', () => {
    const bad = (l: string[]) => { try { program({ shared: { n: 0, m: 'lock' }, threads: { A: l } }); return ''; } catch (e) { return `${(e as ThreadError).line}: ${(e as ThreadError).message}`; } };
    expect(bad(['n = 1', 'n = 2;'])).toBe('0: A `;` is missing at the end of this line.');
    expect(bad(['m = 1;'])).toBe('0: `m` is a lock, not a number.');
    expect(bad(['lock(q);'])).toBe('0: There’s no shared `q`.');
    expect(bad(['lock(n);'])).toBe('0: `lock` needs a lock, and `n` is a number.');
    expect(bad(['while (n) {', 'n--;'])).toMatch(/`}` is missing/);
    expect(bad(['int n = 3;'])).toMatch(/shared already/);
    expect(run({ shared: { m: 'lock' }, threads: { A: ['unlock(m);'] } }).trouble).toMatchObject({ k: 'error', thread: 'A', line: 0 });
    const p = program({ shared: { n: 5 }, threads: { A: plus } });
    const one = step(p, start(p), 0);
    expect(one.move.says).toBe('reads: n is 5');
    expect(step(p, one.state, 0).move.says).toBe('writes n = 6');
  });
});
