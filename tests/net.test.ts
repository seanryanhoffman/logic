import { describe, expect, it } from 'vitest';
import { bytesOf, checksum, crc, crc32, first, hex, ip4, ip6, last, prefix, say4, say6, sayPrefix } from '../src/net/bytes';
import { dissect, fieldOf, makePacket, spanOf } from '../src/net/packet';
import { check, readProtocol, type Line } from '../src/net/protocol';
import { lookup, politics, readDeals, readLinks, rounds, shortest } from '../src/net/routes';
import { reply, resolve, type Zone } from '../src/net/names';
import { readTalk } from '../src/net/talk';
import { fairness, sharing, windows } from '../src/net/window';

describe('addresses and checksums', () => {
  it('reads and writes addresses', () => {
    expect(say4(ip4('10.0.3.255')!)).toBe('10.0.3.255');
    expect([ip4('10.0.3.256'), ip4('10.0.3'), prefix('10.0.0.0/33'), ip6('1::2::3'), ip6('1:2:3')]).toEqual([null, null, null, null, null]);
    const p = prefix('192.168.70.130/20')!;
    expect([sayPrefix(p), say4(first(p)), say4(last(p))]).toEqual(['192.168.64.0/20', '192.168.64.0', '192.168.79.255']);
    // The examples of RFC 5952.
    for (const [a, b] of [['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'], ['2001:0db8::0001', '2001:db8::1'], ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'], ['::', '::'], ['::1', '::1'], ['fe80::', 'fe80::']]) expect(say6(ip6(a!)!)).toBe(b);
  });
  it('works out checksums as the standards do', () => {
    expect(hex(checksum(bytesOf('45 00 00 73 00 00 40 00 40 11 00 00 c0 a8 00 01 c0 a8 00 c7')), 4)).toBe('b861');
    expect(crc32([...'123456789'].map((c) => c.charCodeAt(0)))).toBe(0xcbf43926);
    expect(crc('11010011101100', '1011')).toBe('100');
  });
});

describe('packets', () => {
  const eth = { dst: '02:00:00:00:00:02', src: '02:00:00:00:00:01' };
  const all = (b: number[]) => dissect(b).flatMap((l) => (l.wrong ? [l.wrong] : []));
  it('reads what it makes', () => {
    const made = [
      makePacket({ eth, arp: { op: 1, sha: eth.src, spa: '10.0.0.1', tpa: '10.0.0.2' } }),
      makePacket({ eth, ip: { src: '10.0.0.1', dst: '10.0.0.2' }, icmp: { type: 8, id: 7, seq: 1 }, data: 'abc' }),
      makePacket({ eth, ip: { src: '10.0.0.1', dst: '10.0.0.2', ttl: 3 }, udp: { src: 5353, dst: 53 }, dns: { id: 0x1234, question: 'www.example', answers: [{ name: 'www.example', type: 'CNAME', ttl: 60, data: 'web.example' }, { name: 'web.example', type: 'A', ttl: 60, data: '10.0.0.7' }] } }),
      makePacket({ eth, ip: { src: '2001:db8::1', dst: '2001:db8::2' }, tcp: { src: 4000, dst: 80, seq: 100, ack: 300, flags: 'PSH ACK' }, data: 'GET / HTTP/1.1\r\n\r\n' }),
    ];
    expect(made.flatMap(all)).toEqual([]);
    const dns = dissect(made[2]!);
    expect(dns.map((l) => l.name)).toEqual(['Ethernet', 'IPv4', 'UDP', 'DNS']);
    expect(['dns.q.name', 'dns.r1.data', 'dns.r2.data', 'dns.r2.ttl'].map((f) => fieldOf(dns, f)!.value)).toEqual(['www.example', 'web.example', '10.0.0.7', '60']);
    expect(fieldOf(dissect(made[3]!), 'tcp.flags')!.value).toBe('ACK PSH');
    expect(spanOf(fieldOf(dns, 'ip.dst')!)).toEqual([30, 31, 32, 33]);
  });
  it('notices damage and packets that are cut off', () => {
    const b = makePacket({ eth, ip: { src: '10.0.0.1', dst: '10.0.0.2' }, tcp: { src: 1, dst: 2, seq: 1, flags: 'SYN' } });
    expect(all(b.map((x, i) => (i === 22 ? 63 : x)))).toEqual(['The checksum of the header is wrong.']);
    expect(all(b.map((x, i) => (i === 40 ? x ^ 1 : x)))).toEqual(['The checksum is wrong.']);
    for (let n = 1; n < b.length; n++) expect(all(b.slice(0, n)).length, `${n} bytes`).toBeGreaterThanOrEqual(n === 14 ? 0 : 1);
  });
});

describe('ways', () => {
  it('takes the longest prefix', () => {
    const t = [{ to: 'default' }, { to: '10.0.0.0/8' }, { to: '10.1.0.0/16' }, { to: '10.1.2.128/25' }];
    expect(['8.8.8.8', '10.9.1.1', '10.1.2.3', '10.1.2.200'].map((a) => lookup(t, a))).toEqual([0, 1, 2, 3]);
    expect(lookup(t.slice(1), '8.8.8.8')).toBe(null);
  });
  it('tells the neighbours until everybody knows what Dijkstra knows', () => {
    const l = readLinks('A-B 1, B-C 2, C-D 1, A-D 7, B-E 6, D-E 1');
    const end = rounds(l, 6).at(-1)!;
    for (const n of 'ABCDE') for (const f of shortest(l, n)) expect(end[n]![f.node]!.cost).toBe(f.cost);
    expect(shortest(l, 'A').map((f) => `${f.node}${f.cost}${f.via ?? ''}`)).toEqual(['A0', 'B1B', 'C3B', 'D4B', 'E5B']);
  });
  it('counts up slowly when a line breaks, and not when neighbours are spared', () => {
    const l = readLinks('A-B, B-C'), cut = { after: 3, line: ['B', 'C'] as [string, string] };
    expect(rounds(l, 8, { cut }).slice(3).map((t) => [t.A!.C!.cost, t.B!.C!.cost])).toEqual([[2, 1], [2, 3], [4, 3], [4, 5], [6, 5], [6, 7]]);
    expect(rounds(l, 5, { cut, split: true }).slice(3).map((t) => [t.A!.C!.cost, t.B!.C!.cost])).toEqual([[2, 1], [2, 16], [16, 16]]);
  });
  it('carries traffic only for those who pay', () => {
    // Two big ones that are peers, one customer each, and one that buys from both.
    const d = readDeals('P=Q, P>A, Q>B, P>C, Q>C');
    expect(politics(d, 'B')).toMatchObject({ Q: ['Q', 'B'], P: ['P', 'Q', 'B'], A: ['A', 'P', 'Q', 'B'], C: ['C', 'Q', 'B'] });
    // C never carries anything between its two providers.
    expect(politics(readDeals('P>C, Q>C, P>A, Q>B'), 'B').A).toBe(null);
  });
});

describe('protocols', () => {
  const RECEIVER = 'receiver\ng0: got d0 -> deliver -> send a0 -> g1\ng0: got d1 -> send a1 -> g0\ng1: got d1 -> deliver -> send a1 -> g0\ng1: got d0 -> send a0 -> g1';
  const TWO = `sender\nr0: next -> send d0 -> w0\nw0: got a0 -> r1\nw0: late -> send d0 -> w0\nr1: next -> send d1 -> w1\nw1: got a1 -> r0\nw1: late -> send d1 -> w1\n${RECEIVER}`;
  const does = (t: string, line: Line) => { const { protocol, errors } = readProtocol(t); expect(errors).toEqual([]); return check(protocol, line).ok; };
  it('knows what the textbooks know about them', () => {
    const tell = 'sender\nready: next -> send d -> ready\nreceiver\nwant: got d -> deliver -> want';
    expect([does(tell, {}), does(tell, { lose: true }), does(tell, { twice: true }), does(tell, { order: true })]).toEqual([true, false, false, false]);
    expect([does(TWO, {}), does(TWO, { lose: true }), does(TWO, { lose: true, twice: true }), does(TWO, { order: true })]).toEqual([true, true, true, false]);
    // One acknowledgement for both is only enough if nobody loses patience too early.
    const one = TWO.replace(/a[01]/g, 'a');
    expect([does(one, { lose: true }), does(one, { lose: true, patient: true })]).toEqual([false, true]);
    expect(does(TWO.replace('w0: late -> send d0 -> w0\n', ''), { lose: true })).toBe(false);
  });
  it('takes messages of several words', () => {
    const { protocol, errors } = readProtocol(TWO.replace(/a0/g, 'je’e no').replace(/a1/g, "je'e pa"));
    expect(errors).toEqual([]);
    expect(protocol.sender[1]!.msg).toBe("je'e no");
    expect(check(protocol, { lose: true, twice: true }).ok).toBe(true);
    expect(readProtocol('sender\na: next -> send d deliver -> a').errors[0]!.message).toMatch(/isn’t something to do/);
  });
  it('says what’s wrong with a line', () => {
    const says = (t: string) => readProtocol(t).errors.map((e) => `${e.line}: ${e.message}`);
    expect(says('a: next -> a')[0]).toMatch(/^1: Begin with a line/);
    expect(says('sender\na: next -> send -> a\nreceiver\nb: got d -> deliver -> b')).toEqual(['2: `send` isn’t something to do. There are `send` with a message, and `deliver`.']);
    expect(says('sender\na: next -> send d -> c\nreceiver\nb: got d -> deliver -> b')).toEqual(['2: The state `c` has no line of its own, so nothing would ever happen there.']);
    expect(says('sender\na: next -> send d -> a\nreceiver\nb: next -> b')[0]).toMatch(/Only the sender/);
  });
});

describe('TCP', () => {
  const numbers = (s: string[]) => readTalk(s).segments.map((x) => `${x.from} ${x.flags.join('+')} ${x.seq} ${x.ack ?? '-'} ${x.size}`);
  it('counts bytes', () => {
    expect(numbers(['A 100, B 300', 'A SYN', 'B SYN', 'A', 'A 5', 'B', 'B 10', 'A FIN', 'B FIN', 'A'])).toEqual(['A SYN 100 - 0', 'B SYN+ACK 300 101 0', 'A ACK 101 301 0', 'A ACK 101 301 5', 'B ACK 301 106 0', 'B ACK 301 106 10', 'A FIN+ACK 106 311 0', 'B FIN+ACK 311 107 0', 'A ACK 107 312 0']);
  });
  it('acknowledges only what’s there without a gap', () => {
    expect(numbers(['A 0, B 0', 'A SYN', 'B SYN', 'A 100', 'A 100 lost', 'A 100', 'B', 'A again 4', 'B']).slice(5)).toEqual(['B ACK 1 101 0', 'A ACK 101 1 100', 'B ACK 1 301 0']);
  });
});

describe('sharing a line', () => {
  it('grows and shrinks as TCP does', () => {
    const w = (style: 'reno' | 'tahoe') => windows(10, 8, [{ round: 6, what: 'missing' }], style).map((r) => r.window);
    expect(w('reno')).toEqual([1, 2, 4, 8, 9, 10, 5, 6, 7, 8]);
    expect(w('tahoe')).toEqual([1, 2, 4, 8, 9, 10, 1, 2, 4, 5]);
  });
  it('gets fairer by halving, not by taking away one', () => {
    const last2 = (b: 'half' | 'one less') => fairness(sharing(1, 19, 20, 200, b).at(-1)!);
    expect(last2('half')).toBeGreaterThan(0.99);
    expect(last2('one less')).toBeLessThan(0.6);
  });
});

describe('names', () => {
  const zones: Zone[] = [
    { server: 'root.', zone: '.', lines: ['example. NS ns.example.', 'org. NS ns.org.'] },
    { server: 'ns.example.', zone: 'example.', lines: ['shop.example. NS ns.shop.example.', 'www.example. 300 A 10.0.0.7', 'mail.example. CNAME host.org.'] },
    { server: 'ns.shop.example.', zone: 'shop.example.', lines: ['shop.example. A 10.0.0.9', 'www.shop.example. CNAME shop.example.'] },
    { server: 'ns.org.', zone: 'org.', lines: ['host.org. A 10.0.1.1'] },
  ];
  const way = (n: string, known: string[] = []) => { const r = resolve(zones, n, 'A', known); return `${r.asked.map((a) => a.server).join(' ')} | ${r.answer?.map((l) => l.data).join() ?? 'none'}`; };
  it('asks from the top down and starts lower if it remembers', () => {
    expect(way('www.example')).toBe('root. ns.example. | 10.0.0.7');
    expect(way('www.shop.example')).toBe('root. ns.example. ns.shop.example. ns.shop.example. | 10.0.0.9');
    expect(way('mail.example')).toBe('root. ns.example. root. ns.org. | 10.0.1.1');
    expect(way('nothing.example')).toBe('root. ns.example. | none');
    expect(way('www.example', ['example. NS ns.example.'])).toBe('ns.example. | 10.0.0.7');
    expect(way('www.example', ['www.example. A 10.0.0.7'])).toBe(' | 10.0.0.7');
    expect(reply(zones[1]!, 'www.shop.example', 'A').says).toBe('referral');
  });
});
