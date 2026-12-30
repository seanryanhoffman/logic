import { checksum, crc32, hex, hexOf, ip4, ip6, num, say4, say6, split, textOf } from './bytes';

// Reading and making packets: Ethernet, ARP, IPv4, IPv6, ICMP, UDP, TCP, DNS, and the text of HTTP.

export interface Field { id: string; name: string; /** In bits from the start of the packet. */ from: number; bits: number; value: string; /** What a learner may type for it. */ also?: string[] }
export interface Layer { name: string; from: number; to: number; fields: Field[]; wrong?: string }

export const PROTOCOLS: Record<number, string> = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 58: 'ICMPv6' };
export const TYPES: Record<number, string> = { 0x0800: 'IPv4', 0x0806: 'ARP', 0x86dd: 'IPv6', 0x8100: 'VLAN' };
const PORTS: Record<number, string> = { 53: 'DNS', 67: 'DHCP server', 68: 'DHCP', 80: 'HTTP', 443: 'HTTPS', 22: 'SSH', 25: 'mail' };
const ICMP: Record<string, string> = { '0.0': 'echo reply', '8.0': 'echo request', '3.0': 'network can’t be reached', '3.1': 'host can’t be reached', '3.3': 'no one at this port', '3.4': 'too big, and mustn’t be cut', '11.0': 'time to live is over' };
export const FLAGS = ['CWR', 'ECE', 'URG', 'ACK', 'PSH', 'RST', 'SYN', 'FIN'];
export const RECORDS: Record<number, string> = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT', 28: 'AAAA' };

class Reader {
  layers: Layer[] = [];
  at = 0;
  private readonly b: readonly number[];
  constructor(b: readonly number[]) { this.b = b; }
  layer(name: string) { this.layers.push({ name, from: this.at, to: this.b.length, fields: [] }); }
  get now() { return this.layers.at(-1)!; }
  add(id: string, name: string, from: number, bits: number, value: string, also?: string[]) { this.now.fields.push(also?.length ? { id, name, from, bits, value, also } : { id, name, from, bits, value }); }
  /** Whole bytes from here on. */
  take(id: string, name: string, size: number, say?: (n: number, b: number[]) => string | [string, ...string[]]): number {
    const part = this.b.slice(this.at, this.at + size);
    if (part.length < size) throw new Short();
    const s = say?.(num(part), part) ?? String(num(part));
    this.add(id, name, this.at * 8, size * 8, Array.isArray(s) ? s[0]! : s, Array.isArray(s) ? s.slice(1) : undefined);
    this.at += size;
    return num(part);
  }
  /** Some bits of the byte (or two) that stands `back` bytes before here. */
  bits(id: string, name: string, byte: number, skip: number, n: number, say?: (v: number) => string | [string, ...string[]]): number {
    const from = byte * 8 + skip;
    const span = this.b.slice(byte, byte + Math.ceil((skip + n) / 8));
    const v = Math.floor(num(span) / 2 ** (span.length * 8 - skip - n)) % 2 ** n;
    const s = say?.(v) ?? String(v);
    this.add(id, name, from, n, Array.isArray(s) ? s[0]! : s, Array.isArray(s) ? s.slice(1) : undefined);
    return v;
  }
  need(n: number) { if (this.at + n > this.b.length) throw new Short(); }
  end(at: number) { this.now.to = at; }
}
class Short extends Error {}

export const sayMac = (b: readonly number[]) => b.map((x) => hex(x)).join(':');
const named = (names: Record<number, string>, digits?: number) => (n: number): [string, ...string[]] => {
  const v = digits ? `0x${hex(n, digits)}` : String(n);
  return names[n] ? [`${v} (${names[n]})`, v, names[n]!, String(n)] : [v, String(n)];
};
const plainHex = (d: number) => (n: number): [string, ...string[]] => [`0x${hex(n, d)}`, String(n)];

/** All layers of a packet. What can't be read any more is said in the last one. */
export function dissect(b: readonly number[], start: 'ethernet' | 'ip' = 'ethernet'): Layer[] {
  const r = new Reader(b);
  try { if (start === 'ethernet') ethernet(r, b); else ip(r, b); } catch (e) {
    if (!(e instanceof Short) || !r.layers.length) throw e;
    r.now.wrong = 'The packet ends in the middle of this.';
  }
  return r.layers.filter((l) => l.fields.length || l.wrong);
}
function ethernet(r: Reader, b: readonly number[]) {
  r.layer('Ethernet');
  r.take('eth.dst', 'to card', 6, (_, x) => sayMac(x));
  r.take('eth.src', 'from card', 6, (_, x) => sayMac(x));
  const type = r.take('eth.type', 'what’s inside', 2, named(TYPES, 4));
  r.end(r.at);
  if (type === 0x0806) arp(r); else if (type === 0x0800 || type === 0x86dd) ip(r, b); else rest(r, b, 'Contents');
}
function arp(r: Reader) {
  r.layer('ARP');
  r.take('arp.hardware', 'kind of card', 2, named({ 1: 'Ethernet' }));
  r.take('arp.type', 'kind of address', 2, named(TYPES, 4));
  r.take('arp.hsize', 'length of a card’s address', 1);
  r.take('arp.psize', 'length of an address', 1);
  r.take('arp.op', 'question or answer', 2, named({ 1: 'question', 2: 'answer' }));
  r.take('arp.sha', 'sender’s card', 6, (_, x) => sayMac(x));
  r.take('arp.spa', 'sender’s address', 4, (n) => say4(n));
  r.take('arp.tha', 'wanted card', 6, (_, x) => sayMac(x));
  r.take('arp.tpa', 'wanted address', 4, (n) => say4(n));
  r.end(r.at);
}
function ip(r: Reader, b: readonly number[]) {
  const v = (b[r.at] ?? 0) >> 4;
  if (v === 6) return ip6layer(r, b);
  r.layer('IPv4');
  const top = r.at;
  r.need(1);
  r.bits('ip.version', 'version', top, 0, 4);
  const head = r.bits('ip.ihl', 'length of the header, in words of four bytes', top, 4, 4) * 4;
  r.at++;
  r.take('ip.tos', 'kind of service', 1, plainHex(2));
  const total = r.take('ip.length', 'length of all', 2);
  r.take('ip.id', 'number of the packet', 2, plainHex(4));
  r.need(2);
  r.bits('ip.df', 'don’t cut', r.at, 1, 1);
  const more = r.bits('ip.mf', 'more pieces follow', r.at, 2, 1);
  const cut = r.bits('ip.offset', 'where this piece belongs, in eights', r.at, 3, 13);
  r.at += 2;
  r.take('ip.ttl', 'time to live', 1);
  const proto = r.take('ip.protocol', 'what’s inside', 1, named(PROTOCOLS));
  r.take('ip.checksum', 'checksum of the header', 2, plainHex(4));
  r.take('ip.src', 'from', 4, (n) => say4(n));
  r.take('ip.dst', 'to', 4, (n) => say4(n));
  if (head > 20) r.take('ip.options', 'options', head - 20, (_, x) => hexOf(x));
  r.end(top + head);
  if (checksum(b.slice(top, top + head)) !== 0) r.now.wrong = 'The checksum of the header is wrong.';
  r.at = top + head;
  const body = b.slice(0, Math.min(b.length, top + total));
  if (cut) return rest(r, body, 'A later piece');
  if (more) return rest(r, body, 'The first piece');
  inside(r, body, proto, b.slice(top + 12, top + 20));
}
function ip6layer(r: Reader, b: readonly number[]) {
  r.layer('IPv6');
  const top = r.at;
  r.need(4);
  r.bits('ip6.version', 'version', top, 0, 4);
  r.bits('ip6.class', 'kind of service', top, 4, 8);
  r.bits('ip6.flow', 'number of the flow', top, 12, 20);
  r.at += 4;
  const len = r.take('ip6.length', 'length of what’s inside', 2);
  const proto = r.take('ip6.next', 'what’s inside', 1, named(PROTOCOLS));
  r.take('ip6.hops', 'hops left', 1);
  const say = (_: number, x: number[]) => say6(Array.from({ length: 8 }, (_v, i) => x[2 * i]! * 256 + x[2 * i + 1]!));
  r.take('ip6.src', 'from', 16, say);
  r.take('ip6.dst', 'to', 16, say);
  r.end(r.at);
  inside(r, b.slice(0, Math.min(b.length, top + 40 + len)), proto, b.slice(top + 8, top + 40));
}
function inside(r: Reader, b: readonly number[], proto: number, ends: readonly number[]) {
  const top = r.at;
  const sum = () => { if (checksum([...ends, 0, proto, ...split(b.length - top, 2), ...b.slice(top)]) !== 0) r.now.wrong = 'The checksum is wrong.'; };
  if (proto === 1 || proto === 58) {
    r.layer(proto === 1 ? 'ICMP' : 'ICMPv6');
    const type = b[top] ?? 0, code = b[top + 1] ?? 0;
    r.take('icmp.type', 'type', 1, (n) => (proto === 1 && ICMP[`${type}.${code}`] ? [`${n} (${ICMP[`${type}.${code}`]})`, String(n)] : String(n)));
    r.take('icmp.code', 'code', 1);
    r.take('icmp.checksum', 'checksum', 2, plainHex(4));
    if (proto === 1 && (type === 0 || type === 8)) { r.take('icmp.id', 'who asks', 2); r.take('icmp.seq', 'which question', 2); } else r.take('icmp.rest', 'more about it', 4, plainHex(8));
    r.end(r.at);
    if (proto === 1 && checksum(b.slice(top)) !== 0) r.now.wrong = 'The checksum is wrong.';
    if (proto === 1 && (type === 3 || type === 11)) { r.layers.push(...dissect(b.slice(r.at), 'ip').map((l) => ({ name: `The packet it’s about: ${l.name}`, from: l.from + r.at, to: l.to + r.at, fields: l.fields.map((f) => ({ ...f, id: `about.${f.id}`, from: f.from + r.at * 8 })) }))); return; }
    return rest(r, b, 'Contents');
  }
  if (proto === 17) {
    r.layer('UDP');
    const from = r.take('udp.src', 'from port', 2, named(PORTS));
    const to = r.take('udp.dst', 'to port', 2, named(PORTS));
    r.take('udp.length', 'length with this header', 2);
    const c = r.take('udp.checksum', 'checksum', 2, plainHex(4));
    r.end(r.at);
    if (c) sum();
    return from === 53 || to === 53 ? dns(r, b) : rest(r, b, 'Contents');
  }
  if (proto === 6) {
    r.layer('TCP');
    r.take('tcp.src', 'from port', 2, named(PORTS));
    r.take('tcp.dst', 'to port', 2, named(PORTS));
    r.take('tcp.seq', 'number of the first byte', 4);
    r.take('tcp.ack', 'number of the byte expected next', 4);
    r.need(2);
    const head = r.bits('tcp.offset', 'length of the header, in words of four bytes', r.at, 0, 4) * 4;
    r.bits('tcp.flags', 'flags', r.at + 1, 0, 8, (v) => { const on = FLAGS.filter((_, i) => v & (1 << (7 - i))); return [on.join(' ') || 'none', on.join(','), on.join('+'), [...on].reverse().join(' '), [...on].reverse().join('+')]; });
    r.at += 2;
    r.take('tcp.window', 'room at the receiver', 2);
    r.take('tcp.checksum', 'checksum', 2, plainHex(4));
    r.take('tcp.urgent', 'urgent', 2);
    if (head > 20) r.take('tcp.options', 'options', head - 20, (_, x) => hexOf(x));
    r.end(r.at);
    sum();
    return rest(r, b, 'Contents');
  }
  rest(r, b, 'Contents');
}
function rest(r: Reader, b: readonly number[], name: string) {
  if (r.at >= b.length) return;
  r.layer(name);
  r.take('data', 'contents', b.length - r.at, (_, x) => textOf(x));
  r.end(r.at);
}
function dns(r: Reader, b: readonly number[]) {
  r.layer('DNS');
  const top = r.at;
  r.take('dns.id', 'number of the question', 2, plainHex(4));
  r.need(2);
  r.bits('dns.qr', 'answer?', r.at, 0, 1);
  r.bits('dns.aa', 'from who’s in charge', r.at, 5, 1);
  r.bits('dns.rd', 'please ask on', r.at, 7, 1);
  r.bits('dns.rcode', 'how it went', r.at + 1, 4, 4, named({ 0: 'fine', 3: 'no such name' }));
  r.at += 2;
  const n = [r.take('dns.questions', 'questions', 2), r.take('dns.answers', 'answers', 2), r.take('dns.authority', 'who’s in charge', 2), r.take('dns.additional', 'extra', 2)];
  /** A name from `at` on, and where it ends. A length of 192 or more points at an earlier place. */
  const name = (at: number): [string, number] => {
    const out: string[] = [];
    let end = -1;
    for (let hops = 0; hops < 40; hops++) {
      const l = b[at];
      if (l === undefined) throw new Short();
      if (l === 0) return [out.join('.') || '.', end < 0 ? at + 1 : end];
      if (l >= 192) { if (end < 0) end = at + 2; at = top + (l - 192) * 256 + (b[at + 1] ?? 0); continue; }
      out.push(textOf(b.slice(at + 1, at + 1 + l)));
      at += 1 + l;
    }
    throw new Short();
  };
  const read = (id: string, say: string) => { const [s, end] = name(r.at); r.take(id, say, end - r.at, () => s); };
  for (let i = 0; i < n[0]!; i++) { const k = n[0]! > 1 ? `dns.q${i + 1}` : 'dns.q'; read(`${k}.name`, 'name asked about'); r.take(`${k}.type`, 'kind of record', 2, named(RECORDS)); r.take(`${k}.class`, 'class', 2, named({ 1: 'internet' })); }
  let k = 0;
  for (const [j, part] of ['answer', 'in charge', 'extra'].entries()) for (let i = 0; i < n[j + 1]!; i++) {
    const id = `dns.r${++k}`;
    read(`${id}.name`, `${part}: name`);
    const type = r.take(`${id}.type`, 'kind of record', 2, named(RECORDS));
    r.take(`${id}.class`, 'class', 2, named({ 1: 'internet' }));
    r.take(`${id}.ttl`, 'good for, in seconds', 4);
    const len = r.take(`${id}.size`, 'length of the data', 2);
    const at = r.at;
    r.take(`${id}.data`, 'data', len, (v, x) => (type === 1 ? say4(v) : type === 28 ? say6(Array.from({ length: 8 }, (_v, q) => x[2 * q]! * 256 + x[2 * q + 1]!)) : type === 2 || type === 5 || type === 12 ? name(at)[0] : type === 15 ? `${x[0]! * 256 + x[1]!} ${name(at + 2)[0]}` : textOf(x)));
  }
  r.end(r.at);
}

/** What's wrong with an answer about a field, or null. */
export const fieldOf = (layers: readonly Layer[], id: string) => layers.flatMap((l) => l.fields).find((f) => f.id === id);
/** The bytes a field lies in. */
export const spanOf = (f: Field): number[] => { const a = Math.floor(f.from / 8), z = Math.ceil((f.from + f.bits) / 8); return Array.from({ length: z - a }, (_, i) => a + i); };

// ---------- making packets ----------

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const mac = (s: string) => s.split(':').map((x) => parseInt(x, 16));
export interface Made {
  eth?: { dst: string; src: string };
  arp?: { op: 1 | 2; sha: string; spa: string; tha?: string; tpa: string };
  ip?: { src: string; dst: string; ttl?: number; id?: number; df?: boolean; mf?: boolean; offset?: number; protocol?: number };
  udp?: { src: number; dst: number };
  tcp?: { src: number; dst: number; seq: number; ack?: number; flags: string; window?: number; mss?: number };
  icmp?: { type: number; code?: number; id?: number; seq?: number; about?: number[] };
  dns?: { id: number; question: string; type?: string; answers?: { name: string; type: string; ttl: number; data: string }[]; aa?: boolean; missing?: boolean };
  data?: string | number[];
}
const kindOf = (t: string) => Number(Object.entries(RECORDS).find(([, v]) => v === t)![0]);
const label = (n: string) => (n === '.' ? [0] : [...n.split('.').flatMap((l) => [l.length, ...ascii(l)]), 0]);
export function dnsBytes(d: NonNullable<Made['dns']>): number[] {
  const answers = d.answers ?? [];
  const reply = d.answers || d.missing;
  const out = [...split(d.id, 2), (reply ? 128 : 0) + (d.aa ? 4 : 0) + 1, (reply ? 128 : 0) + (d.missing ? 3 : 0), 0, 1, ...split(answers.length, 2), 0, 0, 0, 0, ...label(d.question), ...split(kindOf(d.type ?? 'A'), 2), 0, 1];
  for (const a of answers) {
    const data = a.type === 'A' ? split(ip4(a.data)!, 4) : a.type === 'AAAA' ? ip6(a.data)!.flatMap((x) => split(x, 2)) : a.type === 'TXT' ? [a.data.length, ...ascii(a.data)] : a.type === 'MX' ? [...split(Number(a.data.split(' ')[0]), 2), ...label(a.data.split(' ')[1]!)] : label(a.data);
    // The name of the question is only pointed at.
    out.push(...(a.name === d.question ? [192, 12] : label(a.name)), ...split(kindOf(a.type), 2), 0, 1, ...split(a.ttl, 4), ...split(data.length, 2), ...data);
  }
  return out;
}
export function makePacket(m: Made): number[] {
  let body: number[] = m.dns ? dnsBytes(m.dns) : typeof m.data === 'string' ? ascii(m.data) : [...(m.data ?? [])];
  let type = 0x0800;
  if (m.arp) { body = [0, 1, 8, 0, 6, 4, 0, m.arp.op, ...mac(m.arp.sha), ...split(ip4(m.arp.spa)!, 4), ...mac(m.arp.tha ?? '00:00:00:00:00:00'), ...split(ip4(m.arp.tpa)!, 4)]; type = 0x0806; }
  if (m.ip) {
    const v6 = m.ip.src.includes(':');
    const ends = v6 ? [...ip6(m.ip.src)!, ...ip6(m.ip.dst)!].flatMap((x) => split(x, 2)) : [...split(ip4(m.ip.src)!, 4), ...split(ip4(m.ip.dst)!, 4)];
    const proto = m.ip.protocol ?? (m.tcp ? 6 : m.icmp ? (v6 ? 58 : 1) : 17);
    const summed = (h: number[], at: number) => {
      const c = checksum([...(proto === 1 ? [] : [...ends, 0, proto, ...split(h.length, 2)]), ...h]);
      return [...h.slice(0, at), ...split(proto === 17 && c === 0 ? 0xffff : c, 2), ...h.slice(at + 2)];
    };
    if (m.icmp) body = summed([m.icmp.type, m.icmp.code ?? 0, 0, 0, ...(m.icmp.about ? [0, 0, 0, 0, ...m.icmp.about] : [...split(m.icmp.id ?? 0, 2), ...split(m.icmp.seq ?? 0, 2)]), ...body], 2);
    if (m.udp) body = summed([...split(m.udp.src, 2), ...split(m.udp.dst, 2), ...split(body.length + 8, 2), 0, 0, ...body], 6);
    if (m.tcp) {
      const on = m.tcp.flags.split(/[ ,+]+/).filter(Boolean);
      const flags = FLAGS.reduce((a, f, i) => a + (on.includes(f) ? 1 << (7 - i) : 0), 0);
      const opt = m.tcp.mss ? [2, 4, ...split(m.tcp.mss, 2)] : [];
      body = summed([...split(m.tcp.src, 2), ...split(m.tcp.dst, 2), ...split(m.tcp.seq, 4), ...split(m.tcp.ack ?? 0, 4), ((20 + opt.length) / 4) << 4, flags, ...split(m.tcp.window ?? 64240, 2), 0, 0, 0, 0, ...opt, ...body], 16);
    }
    if (v6) { body = [0x60, 0, 0, 0, ...split(body.length, 2), proto, m.ip.ttl ?? 64, ...ends, ...body]; type = 0x86dd; } else {
      const h = [0x45, 0, ...split(body.length + 20, 2), ...split(m.ip.id ?? 1, 2), ...split((m.ip.df ? 0x4000 : 0) + (m.ip.mf ? 0x2000 : 0) + (m.ip.offset ?? 0), 2), m.ip.ttl ?? 64, proto, 0, 0, ...ends];
      const c = checksum(h);
      h[10] = c >> 8; h[11] = c & 255;
      body = [...h, ...body];
    }
  }
  return m.eth ? [...mac(m.eth.dst), ...mac(m.eth.src), ...split(type, 2), ...body] : body;
}
/** The four check bytes at the end of a frame, in the order in which they go over the wire. */
export const frameCheck = (b: readonly number[]) => { const c = crc32(b); return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24]; };
