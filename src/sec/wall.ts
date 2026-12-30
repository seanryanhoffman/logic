// Firewalls for Course 18. A list of rules is read from the top, and the first one that fits a packet decides:
//
//   allow answers
//   allow tcp from internet to web port 80, 443
//   deny from guests to office
//   otherwise deny
//
// Whether two lists let the same packets through isn't tried with a few examples but decided: `compare` takes one
// packet out of every kind that any of the rules could tell apart.

import { first, ip4, last, prefix, say4 } from '../net/bytes';

export interface Packet { proto: 'tcp' | 'udp' | 'ping'; from: number; to: number; port: number; /** Belongs to a conversation that was let through before. */ answer: boolean }
export interface WallRule { allow: boolean; proto?: Packet['proto']; from?: Place; to?: Place; ports?: [number, number][]; answers?: true; line: number; text: string }
interface Place { name: string; in: (a: number) => boolean; edges: number[] }
export interface Wall { rules: WallRule[]; otherwise: boolean }
export interface WallError { line: number; message: string }
/** Names for networks and computers, such as `office: 10.0.1.0/24`. `internet` is everything that has no name. */
export type Names = Record<string, string>;

const range = (to: string): [number, number] | null => { const p = prefix(to); return p && [first(p), last(p)]; };
function place(w: string, names: Names): Place | null {
  if (w === 'internet') {
    const own = Object.values(names).map((x) => range(x)!);
    return { name: w, in: (a) => !own.some(([x, y]) => a >= x && a <= y), edges: own.flatMap(([x, y]) => [x, y + 1]) };
  }
  const r = range(names[w] ?? w);
  return r && { name: w, in: (a) => a >= r[0] && a <= r[1], edges: [r[0], r[1] + 1] };
}
export function readWall(text: string, names: Names = {}): { wall: Wall; errors: WallError[] } {
  const wall: Wall = { rules: [], otherwise: false }, errors: WallError[] = [];
  let closed = 0;
  text.split('\n').forEach((raw, i) => {
    const line = i + 1, t = raw.replace(/#.*/, '').trim().toLowerCase();
    if (!t) return;
    const bad = (message: string) => { errors.push({ line, message }); };
    if (closed) return bad('Nothing can come after `otherwise`.');
    const last = /^otherwise\s+(allow|deny)$/.exec(t);
    if (last) { wall.otherwise = last[1] === 'allow'; closed = line; return; }
    const w = t.replace(/\s*,\s*/g, ',').replace(/\s*-\s*(?=\d)/g, '-').split(/\s+/);
    if (w[0] !== 'allow' && w[0] !== 'deny') return bad('A rule begins with `allow` or `deny`.');
    const r: WallRule = { allow: w[0] === 'allow', line, text: t };
    if (w.length === 1) return bad(`${r.allow ? 'Allow' : 'Deny'} what? For everything, write \`${w[0]} all\`.`);
    for (let k = 1; k < w.length; k++) {
      const x = w[k]!;
      if (x === 'all' && w.length === 2) continue;
      if (x === 'answers') { r.answers = true; continue; }
      if (x === 'tcp' || x === 'udp' || x === 'ping') { if (r.proto) return bad('One rule is about one of `tcp`, `udp` and `ping`, or about all of them if it names none.'); r.proto = x; continue; }
      if (x === 'from' || x === 'to') {
        const y = w[++k];
        if (!y) return bad(`After \`${x}\` there should be a place.`);
        if (r[x]) return bad(`There’s already a \`${x}\` in this rule.`);
        const p = place(y, names);
        if (!p) return bad(`\`${y}\` isn’t an address, and there’s no place of that name. There are ${[...Object.keys(names), 'internet'].map((n) => `\`${n}\``).join(', ')}.`);
        r[x] = p; continue;
      }
      if (x === 'port' || x === 'ports') {
        const y = w[++k];
        const ports = y?.split(',').map((q): [number, number] | null => { const m = /^(\d+)(?:-(\d+))?$/.exec(q); if (!m) return null; const a = Number(m[1]), b = Number(m[2] ?? a); return a <= b && b < 65536 ? [a, b] : null; });
        if (!ports || ports.some((q) => !q)) return bad('After `port` there are numbers up to 65535, as in `port 80, 443` or `port 8000-8010`.');
        r.ports = ports as [number, number][]; continue;
      }
      return bad(`\`${x}\` can’t be read here. A rule is made of \`tcp\`, \`udp\`, \`ping\`, \`from …\`, \`to …\`, \`port …\` and \`answers\`.`);
    }
    if (r.ports && r.proto === 'ping') return bad('A ping has no port.');
    wall.rules.push(r);
  });
  return { wall, errors };
}
export const fits = (r: WallRule, p: Packet) => (!r.answers || p.answer) && (!r.proto || r.proto === p.proto) && (!r.from || r.from.in(p.from)) && (!r.to || r.to.in(p.to)) && (!r.ports || (p.proto !== 'ping' && r.ports.some(([a, b]) => p.port >= a && p.port <= b)));
export function decide(w: Wall, p: Packet): { allow: boolean; by: WallRule | null } { const by = w.rules.find((r) => fits(r, p)) ?? null; return { allow: by ? by.allow : w.otherwise, by }; }

/** One packet of every kind that the rules, or the named places, can tell apart. */
export function kinds(walls: readonly Wall[], names: Names = {}): Packet[] {
  const rules = walls.flatMap((w) => w.rules), all = Object.keys(names).map((n) => place(n, names)!);
  // An ordinary address somewhere on the internet comes first, so that it's the one that's named.
  const home = ip4('203.0.113.9')!, other = ip4('198.51.100.7')!;
  const addresses = (side: 'from' | 'to') => {
    const e = [...new Set([0, ...[...rules.flatMap((r) => (r[side] ? [r[side]!] : [])), ...all].flatMap((p) => p.edges)])].filter((x) => x < 2 ** 32).sort((a, b) => a - b);
    const cells = e.map((x, i) => { const end = e[i + 1] ?? 2 ** 32; return home >= x && home < end ? home : end - x > 7 ? x + 7 : x; });
    // With no addresses to tell apart, every cell collapses to `home`; a second generic address keeps packets of both directions flowing, so rules that differ only on proto or port are still compared.
    if (new Set(cells).size < 2) cells.push(cells[0] === other ? home : other);
    return cells.sort((a, b) => Number(b === home) - Number(a === home));
  };
  const cuts = [...new Set([0, ...rules.flatMap((r) => r.ports ?? []).flatMap(([a, b]) => [a, b + 1])])].filter((x) => x < 65536).sort((a, b) => a - b);
  const ports = cuts.map((x, i) => { const end = cuts[i + 1] ?? 65536; return [22, 80, 443, 53].find((q) => q >= x && q < end) ?? (x === 0 ? end - 1 : x); });
  const out: Packet[] = [];
  for (const answer of [false, true]) for (const proto of ['tcp', 'udp', 'ping'] as const) for (const port of proto === 'ping' ? [0] : ports) for (const from of addresses('from')) for (const to of addresses('to')) if (from !== to) out.push({ proto, port, from, to, answer });
  return out;
}
export function sayPlace(a: number, names: Names): string { const n = Object.entries(names).filter(([, x]) => { const r = range(x)!; return a >= r[0] && a <= r[1]; }).sort((x, y) => (range(x[1])![1] - range(x[1])![0]) - (range(y[1])![1] - range(y[1])![0]))[0]; return n && range(n[1])![0] === range(n[1])![1] ? `\`${n[0]}\`` : `\`${say4(a)}\` (${n ? n[0] : 'internet'})`; }
export const sayPacket = (p: Packet, names: Names) => `${p.answer ? 'an answer, ' : ''}${p.proto === 'ping' ? 'a ping' : `${p.proto} to port ${p.port}`}, from ${sayPlace(p.from, names)} to ${sayPlace(p.to, names)}`;

export interface Difference { packet: Packet; /** What the first list does with it. */ allow: boolean; by: WallRule | null }
/** The first packet that two lists treat differently. Packets that `free` allows may go either way. */
export function compare(mine: Wall, want: Wall, names: Names = {}, free?: Wall): Difference | null {
  let shut: Difference | null = null;
  for (const packet of kinds(free ? [mine, want, free] : [mine, want], names)) {
    const a = decide(mine, packet);
    if (a.allow === decide(want, packet).allow || (free && decide(free, packet).allow)) continue;
    // What gets in though it mustn't is the worse mistake, and is told first.
    if (a.allow) return { packet, ...a };
    shut ??= { packet, ...a };
  }
  return shut;
}
/** Rules that never decide anything, because the ones above them always come first. */
export function idle(w: Wall, names: Names = {}): WallRule[] { const used = new Set(kinds([w], names).map((p) => decide(w, p).by)); return w.rules.filter((r) => !used.has(r)); }
