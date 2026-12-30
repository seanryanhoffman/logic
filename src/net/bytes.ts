// Addresses, prefixes and checksums of Course 17.

export const hex = (n: number, digits = 2) => n.toString(16).padStart(digits, '0');
export const bytesOf = (text: string): number[] => (text.replace(/\s+/g, '').match(/../g) ?? []).map((x) => parseInt(x, 16));
export const hexOf = (b: readonly number[]) => b.map((x) => hex(x)).join(' ');
export const textOf = (b: readonly number[]) => b.map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : x === 13 ? '␍' : x === 10 ? '␊' : '·')).join('');
export const num = (b: readonly number[]) => b.reduce((a, x) => a * 256 + x, 0);
export const split = (n: number, size: number): number[] => Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** (size - 1 - i)) % 256);

/** `10.0.3.7` as a number, or null. */
export function ip4(text: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text.trim());
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.some((x) => x > 255) ? null : num(p);
}
export const say4 = (n: number) => split(n, 4).join('.');
export interface Prefix { at: number; len: number }
/** `10.0.0.0/8`, or `default` for 0.0.0.0/0. An address without a length is a prefix of 32. */
export function prefix(text: string): Prefix | null {
  if (text.trim() === 'default') return { at: 0, len: 0 };
  const [a, l = '32', more] = text.trim().split('/');
  const at = ip4(a ?? '');
  if (at === null || more !== undefined || !/^\d{1,2}$/.test(l) || Number(l) > 32) return null;
  return { at, len: Number(l) };
}
export const maskOf = (len: number) => (len === 0 ? 0 : 2 ** 32 - 2 ** (32 - len));
export const first = (p: Prefix) => p.at - (p.at % 2 ** (32 - p.len));
export const last = (p: Prefix) => first(p) + 2 ** (32 - p.len) - 1;
export const holds = (p: Prefix, a: number) => a >= first(p) && a <= last(p);
export const sayPrefix = (p: Prefix) => `${say4(first(p))}/${p.len}`;
/** The bits of an address, in groups of eight. */
export const bits = (n: number) => split(n, 4).map((x) => x.toString(2).padStart(8, '0')).join('.');

/** The checksum of IP, TCP and UDP: add 16-bit numbers, bring what's carried out round to the front, and turn all bits over. */
export function checksum(b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < b.length; i += 2) { s += b[i]! * 256 + (b[i + 1] ?? 0); if (s > 0xffff) s -= 0xffff; }
  return 0xffff - s;
}
/** What's left after dividing by a polynomial, in text: `crc('1101', '101')`. */
export function crc(message: string, by: string): string {
  const b = [...message + '0'.repeat(by.length - 1)].map(Number);
  for (let i = 0; i < message.length; i++) if (b[i]) for (let k = 0; k < by.length; k++) b[i + k]! ^= Number(by[k]);
  return b.slice(message.length).join('');
}
/** The 32-bit CRC of Ethernet, zip files and PNG pictures. */
export function crc32(b: readonly number[]): number {
  let c = 0xffffffff;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return (c ^ 0xffffffff) >>> 0;
}

/** An IPv6 address as eight numbers, or null. */
export function ip6(text: string): number[] | null {
  const t = text.trim().toLowerCase();
  if (!/^[0-9a-f:]+$/.test(t) || (t.match(/::/g)?.length ?? 0) > 1 || /:::/.test(t)) return null;
  const part = (s: string) => (s ? s.split(':') : []);
  const [l, r] = t.split('::') as [string, string | undefined];
  const a = part(l), z = part(r ?? '');
  const gap = 8 - a.length - z.length;
  if (r === undefined ? gap !== 0 : gap < 1) return null;
  const all = [...a, ...Array<string>(r === undefined ? 0 : gap).fill('0'), ...z];
  return all.every((x) => /^[0-9a-f]{1,4}$/.test(x)) ? all.map((x) => parseInt(x, 16)) : null;
}
/** The short way of writing it (RFC 5952): no leading noughts, and the longest run of at least two noughts as `::`. */
export function say6(p: readonly number[]): string {
  let best = -1, long = 1;
  for (let i = 0; i < 8; i++) { let k = i; while (k < 8 && p[k] === 0) k++; if (k - i > long) { best = i; long = k - i; } }
  const h = p.map((x) => x.toString(16));
  return best < 0 ? h.join(':') : `${h.slice(0, best).join(':')}::${h.slice(best + long).join(':')}`;
}
