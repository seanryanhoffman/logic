import { describe, expect, it } from 'vitest';
import { afterSearch, judgeFill, judgeSecure, judgeWall, treeOf } from '../src/sec/cards';
import { broken, fits, give, readProto, say, sayAct, search, worldWith } from '../src/sec/enemy';
import { bytesOf, fill, tale, type Memory } from '../src/sec/memory';
import { best, cheapest, readTree, type Measure } from '../src/sec/tree';
import { compare, decide, idle, kinds, readWall } from '../src/sec/wall';
import { sayTime, seconds } from '../src/sec/worth';

const proto = (t: string) => { const { proto, errors } = readProto(t); expect(errors).toEqual([]); return proto; };
const attack = (t: string, runs?: number) => search(proto(t), { runs });

describe('protocols against the enemy: what the literature says, the search says too', () => {
  const NS = 'A -> B: {A, Na}pk(B)\nB -> A: {Na, Nb}pk(A)\nA -> B: {Nb}pk(B)\n';
  it('finds Lowe’s attack on Needham and Schroeder’s protocol, and none in his repair', () => {
    const a = attack(`${NS}B knows A on Na, Nb`).attack!;
    const told = a.acts.map((x) => sayAct(x, a.world)).filter((s) => !/^`b` waits/.test(s));
    expect(told).toEqual([
      '`a` begins to talk to `e` and sends `{a, Na}pk(e)`.',
      'The enemy makes a message, as if from `a`, to `b`: `{a, Na}pk(b)`. It sends `{Na, Nb}pk(a)`.',
      'The enemy hands over a message that was sent before, to `a`: `{Na, Nb}pk(a)`. It sends `{Nb}pk(e)`. `a` is done.',
      'The enemy makes a message, as if from `a`, to `b`: `{Nb}pk(b)`. `b` is done.',
    ]);
    expect(a.broken.says).toBe('`b` is done and takes `a` for the partner, but `a` was talking to `e`.');
    expect(attack(`${NS}A knows B on Na, Nb`).attack).toBeNull();
    const fixed = attack(`${NS.replace('{Na, Nb}pk(A)', '{B, Na, Nb}pk(A)')}secret Na, Nb\nA knows B on Na, Nb, once\nB knows A on Na, Nb, once`);
    expect(fixed).toMatchObject({ attack: null, whole: true });
  });
  it('knows the difference between signed, signed for somebody, and fresh', () => {
    expect(attack('A -> B: {M}sk(A)\nB knows A on M').attack!.broken.says).toMatch(/`a` was talking to `e`/);
    expect(attack('A -> B: {B, M}sk(A)\nB knows A on M').attack).toBeNull();
    expect(attack('A -> B: {B, M}sk(A)\nB knows A on M, once').attack!.broken.says).toBe('`b` has accepted twice what `a` said only once.');
    expect(attack('B -> A: Nb\nA -> B: {B, Nb, M}sk(A)\nB knows A on M, once').attack).toBeNull();
  });
  it('sends somebody their own question back, unless the answer says who it’s for', () => {
    expect(attack('A -> B: A, Na\nB -> A: {Na}k(A, B)\nA knows B').attack).not.toBeNull();
    expect(attack('A -> B: A, Na\nB -> A: {B, Na}k(A, B)\nA knows B, once').attack).toBeNull();
  });
  it('uses an old key that was lost', () => {
    const t = 'A -> S: A, B, Na\nS -> A: {Na, B, Kab, {Kab, A}k(B, S)}k(A, S)\nA -> B: {Kab, A}k(B, S)\nB -> A: {Nb}Kab\nA -> B: {Nb, 1}Kab\nsecret Kab';
    expect(attack(t)).toMatchObject({ attack: null, whole: true });
    expect(attack(`${t}\nlost Kab`).attack!.broken.says).toMatch(/The enemy knows it too/);
  });
  it('stands in the middle when two make a key, unless they sign for each other', () => {
    expect(attack('A -> B: g^x\nB -> A: g^y\nA -> B: {M}g^x^y\nsecret M').attack!.acts).toHaveLength(2);
    expect(attack('A -> B: A, g^x\nB -> A: g^y, {g^x, g^y}sk(B)\nA -> B: {g^x, g^y}sk(A)\nB knows A on g^x^y').attack!.broken.says).toMatch(/`a` was talking to `e`/);
    expect(attack('A -> B: A, g^x\nB -> A: g^y, {g^x, g^y, A}sk(B)\nA -> B: {g^x, g^y, B}sk(A)\nsecret g^x^y\nB knows A on g^x^y\nA knows B on g^x^y')).toMatchObject({ attack: null, whole: true });
    // A visitor without a name can still be sure of the server.
    expect(attack('A -> B: Na, g^x\nB -> A: g^y, {Na, g^x, g^y}sk(B)\nA -> B: {M}g^x^y\nsecret M\nA knows B on g^x^y')).toMatchObject({ attack: null, whole: true });
  });
  it('checks a fingerprint against what comes later', () => {
    const p = proto('A -> B: A, h(M)\nB -> A: Nb\nA -> B: M\nsecret Nb'), { world } = worldWith(p, ['A a e', 'B b']);
    const [x] = fits(p, world, 1).filter((t) => /^a, h\(Ne\)$/.test(say(t, world)));
    const w = give(p, world, 1, x!)!.world;
    expect(fits(p, w, 1).map((t) => say(t, w))).toEqual(['Ne']);
  });
  it('says what can’t be read, sent or meant', () => {
    const wrong = (t: string) => readProto(t).errors[0]?.message;
    expect(wrong('A -> B: {Na}B')).toMatch(/participant, not a key/);
    expect(wrong('A -> B: Na\nB -> A: {Na}sk(A)')).toMatch(/`sk\(A\)` is known only to `A`/);
    expect(wrong('A -> B: {Na}pk(B)\nA -> B: Nb\nB -> A: {Nc}k(A, S)')).toMatch(/There|belongs|participant/);
    expect(wrong('A -> B: Na\nsecret Nb')).toMatch(/doesn’t occur/);
    expect(wrong('A tells B')).toMatch(/neither a message/);
    expect(wrong('A -> B: {Na}Kab\nB -> A: Na')).toMatch(/has never got `Na`/);
  });
  it('lets the player win only by breaking what has to hold', () => {
    const p = proto(`${NS}B knows A`);
    let { world } = worldWith(p, ['A a e', 'B b']);
    const step = (i: number, text: string) => { const x = fits(p, world, i).find((t) => say(t, world) === text); expect(x, text).toBeDefined(); world = give(p, world, i, x!)!.world; };
    step(1, 'a, Na'.replace(/.*/, '{a, Na}pk(b)')); step(0, '{Na, Nb}pk(a)');
    expect(broken(p, world)).toBeNull();
    step(1, '{Nb}pk(b)');
    expect(broken(p, world)).not.toBeNull();
  });
});

describe('memory that’s run over', () => {
  const m: Memory = { stack: [{ name: 'name', size: 8 }, { name: 'ok', size: 4, kind: 'number', holds: 0 }, { name: 'back', size: 4, kind: 'back', holds: 'main' }], copy: { into: 'name', how: 'line' }, places: { main: '0x08049220', open: '0x08049196' } };
  const f = (t: string, x: Memory = m) => fill(x, bytesOf(t).bytes);
  it('writes on into the next variable, smallest byte first, with a zero behind', () => {
    expect(f('abcdefg').slots[1]!.bytes).toEqual([0, 0, 0, 0]);
    expect(f('abcdefgh').slots[1]!.hit).toEqual([true, false, false, false]);
    expect(f('abcdefgh\\x01').slots[1]!.bytes).toEqual([1, 0, 0, 0]);
    expect(f('abcdefghAB').slots[1]!.bytes).toEqual([65, 66, 0, 0]);
  });
  it('changes where the function returns to', () => {
    expect(f('abcdefghABCD\\x96\\x91\\x04\\x08').back).toEqual({ at: '0x08049196', place: 'open', changed: true });
    expect(tale(m, f('abcdefghABCDEFGH'))).toMatch(/0x48474645/);
  });
  it('stops at a zero or at a line’s end, as the function does that copies, and at its limit', () => {
    expect(fill({ ...m, copy: { into: 'name', how: 'text' } }, bytesOf('ab\\0cdefghijk').bytes).slots[1]!.hit).not.toContain(true);
    expect(fill(m, bytesOf('ab\\0cdefghijk').bytes).slots[1]!.hit).toContain(true);
    expect(fill({ ...m, copy: { into: 'name', how: 'line', most: 8 } }, bytesOf('abcdefghijkl').bytes).slots[0]!.bytes.at(-1)).toBe(0);
  });
  it('notices a guard that was run over, but not one that got its own value again', () => {
    const g: Memory = { ...m, stack: [m.stack[0]!, { name: 'guard', size: 4, kind: 'guard', holds: 0x11223300 }, m.stack[2]!] };
    expect(judgeFill({ memory: g, want: [{ back: 'open' }] }, 'abcdefghABCD\\x96\\x91\\x04\\x08').verdict.ok).toBe(false);
    expect(judgeFill({ memory: g, want: [{ back: 'open' }] }, 'abcdefgh\\x00\\x33\\x22\\x11\\x96\\x91\\x04\\x08').verdict.ok).toBe(true);
  });
});

describe('firewalls', () => {
  const names = { office: '10.0.1.0/24', web: '10.0.3.80' };
  const wall = (t: string) => { const { wall, errors } = readWall(t, names); expect(errors).toEqual([]); return wall; };
  it('lets the first rule that fits decide', () => {
    const w = wall('deny from 10.0.1.7 to internet\nallow from office to internet');
    const p = kinds([w], names).filter((x) => !x.answer && x.proto === 'tcp');
    expect(p.some((x) => decide(w, x).by?.line === 1)).toBe(true);
    expect(idle(wall('allow all\ndeny from office'), names).map((r) => r.line)).toEqual([2]);
  });
  it('finds the one port or address in which two lists differ', () => {
    const a = wall('allow tcp from internet to web port 80-90\notherwise deny'), b = wall('allow tcp from internet to web port 80-89\notherwise deny');
    expect(compare(a, b, names)).toMatchObject({ allow: true, packet: { port: 90, proto: 'tcp' } });
    expect(compare(wall('allow from office'), wall('allow from 10.0.1.0/25\nallow from 10.0.1.128/25'), names)).toBeNull();
    expect(compare(wall('allow from office'), wall('allow from 10.0.1.0/25'), names)).not.toBeNull();
  });
  it('tells what mustn’t get in before what should', () => {
    const j = judgeWall({ names, solution: ['allow answers', 'allow tcp from internet to web port 443'] }, 'allow tcp from internet to office port 443');
    expect(j.verdict).toMatchObject({ ok: false, says: expect.stringMatching(/mustn’t/) });
  });
  it('explains what it can’t read', () => {
    for (const t of ['permit all', 'allow', 'allow tcp udp', 'allow from nowhere', 'allow ping port 7', 'allow port 99999', 'otherwise deny\nallow all']) expect(readWall(t, names).errors, t).toHaveLength(1);
  });
});

describe('trees of attacks, and passwords', () => {
  const tree = treeOf(['get in: any', '  guess: 200', '  steal: all', '    laptop: 100', '    pin: 50']);
  it('adds up what belongs together and takes the cheapest of the rest', () => {
    expect(cheapest(tree)).toMatchObject({ cost: 150 });
    const m: Measure[] = [{ name: 'a', cost: 10, makes: { pin: null } }, { name: 'b', cost: 30, makes: { guess: 900 } }, { name: 'c', cost: 5, makes: { laptop: 120 } }];
    expect(cheapest(tree, [m[0]!]).cost).toBe(200);
    expect(best(tree, m, 200)).toEqual([m[0]]);
    expect(best(tree, m, 1000)).toBeNull();
    expect(readTree('a: 5\n  b: 3').errors).toHaveLength(1);
  });
  it('says long times in words', () => {
    expect(sayTime(0.2)).toBe('less than a second'); expect(sayTime(1)).toBe('1 second'); expect(sayTime(7200)).toBe('2 hours');
    expect(sayTime(seconds({ from: 10, long: 4 }, 10))).toBe('8.3 minutes');
    expect(sayTime(86400 * 365.25 * 2.5e9)).toBe('2.5 billion years');
  });
});

it('a protocol card says no to what isn’t allowed before it searches', () => {
  const card = { id: 'x', kind: 'secure' as const, prompt: '', goals: ['B knows A on M'], start: ['A -> B: M'], solution: ['A -> B: {B, M}sk(A)'], without: ['sk'] };
  expect(judgeSecure(card, 'A -> B: {B, M}sk(A)').verdict.ok).toBe(false);
  expect(judgeSecure(card, 'A -> B: {B, M}k(A, B)').verdict.ok).toBe(true);
  expect(judgeSecure(card, 'A -> B: M\nsecret M').errors).toHaveLength(1);
});

describe('the search is sound in the dangerous directions (M26 review)', () => {
  const p = (t: string) => { const { proto, errors } = readProto(t); expect(errors).toEqual([]); return proto; };
  it('never calls a protocol secure when the search ran out of room', () => {
    // A real, attackable protocol, but searched with a tiny budget so it gives up first.
    const NS = p('A -> B: {A, Na}pk(B)\nB -> A: {Na, Nb}pk(A)\nA -> B: {Nb}pk(B)\nB knows A on Na, Nb');
    const gaveUp = search(NS, {}, 3);
    expect(gaveUp).toMatchObject({ attack: null, whole: false });
    expect(afterSearch(gaveUp).ok).toBeNull();                 // undecided, NOT secure
    expect(afterSearch({ attack: null, seen: 10, whole: true, runs: 2 }).ok).toBe(true);
  });
  it('lets the enemy forge the fingerprint of a value it knows', () => {
    // No key protects the fingerprint, so the enemy can freshly hash its own value and impersonate: broken.
    // (Before the fix, forge only offered hashes already seen on the wire, so this attack was missed.)
    expect(search(p('A -> B: M, h(M)\nB knows A on M'), {}).attack).not.toBeNull();
  });
  it('compares two firewalls that name no places (empty-kinds bug)', () => {
    const mine = readWall('allow tcp port 80\notherwise deny', {}).wall, want = readWall('otherwise deny', {}).wall;
    expect(kinds([mine, want], {}).length).toBeGreaterThan(0);
    expect(compare(mine, want, {})).not.toBeNull();            // mine lets tcp/80 through; want doesn't
    expect(idle(mine, {})).toEqual([]);                        // the allow rule is reached, not idle
  });
});
