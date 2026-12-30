import { holds, ip4, prefix } from './bytes';

// Which way a packet goes, and how routers find out (Course 17, units 3 and 4).

export interface Route { to: string; via?: string; dev?: string }
/** The line of the table that a packet for `address` follows: of those that fit, the one with the longest prefix. */
export function lookup(table: readonly Route[], address: string): number | null {
  const a = ip4(address)!;
  let best: number | null = null;
  table.forEach((r, i) => { const p = prefix(r.to)!; if (holds(p, a) && (best === null || p.len > prefix(table[best]!.to)!.len)) best = i; });
  return best;
}

// ---------- telling the neighbours ----------

/** `A-B 1, B-C 4` */
export type Links = [string, string, number][];
export function readLinks(text: string): Links {
  return text.split(',').map((t) => {
    const m = /^\s*(\w+)\s*-\s*(\w+)(?:\s+(\d+))?\s*$/.exec(t);
    if (!m || m[1] === m[2]) throw new Error(`“${t.trim()}” isn’t a line between two routers.`);
    return [m[1]!, m[2]!, Number(m[3] ?? 1)];
  });
}
export const nodesOf = (l: Links) => [...new Set(l.flatMap(([a, b]) => [a, b]))].sort();
export const neighbours = (l: Links, n: string): [string, number][] => l.flatMap(([a, b, c]): [string, number][] => (a === n ? [[b, c]] : b === n ? [[a, c]] : [])).sort((x, y) => (x[0] < y[0] ? -1 : 1));
/** This many means: no way there (as in RIP). */
export const FAR = 16;
export interface Entry { cost: number; via: string | null }
/** What each router believes about each: `tables.A.C` is A's way to C. */
export type Tables = Record<string, Record<string, Entry>>;
export interface Telling { /** Don't tell a neighbour about ways that go through it. */ split?: boolean; /** The line that breaks, and after which round. */ cut?: { after: number; line: [string, string] } }

/** The tables after 0, 1, 2, … rounds. In each round everybody tells all neighbours at the same time. */
export function rounds(links: Links, n: number, o: Telling = {}): Tables[] {
  const nodes = nodesOf(links);
  const cutNow = (k: number) => (o.cut && k > o.cut.after ? links.filter(([a, b]) => !(o.cut!.line.includes(a) && o.cut!.line.includes(b))) : links);
  let now: Tables = Object.fromEntries(nodes.map((a) => [a, Object.fromEntries(nodes.map((b) => [b, { cost: a === b ? 0 : FAR, via: null }]))]));
  const out = [now];
  for (let k = 1; k <= n; k++) {
    const l = cutNow(k), old = now;
    now = Object.fromEntries(nodes.map((a) => [a, Object.fromEntries(nodes.map((b) => {
      if (a === b) return [b, { cost: 0, via: null }];
      let best: Entry = { cost: FAR, via: null };
      for (const [m, c] of neighbours(l, a)) {
        const told = old[m]![b]!;
        const cost = Math.min(FAR, c + (o.split && told.via === a ? FAR : told.cost));
        if (cost < best.cost || (cost === best.cost && cost < FAR && m === old[a]![b]!.via)) best = { cost, via: m };
      }
      return [b, best];
    }))]));
    out.push(now);
  }
  return out;
}
export const sameTables = (a: Tables, b: Tables) => JSON.stringify(a) === JSON.stringify(b);

// ---------- a map for everyone ----------

export interface Found { node: string; cost: number; via: string | null }
/** Dijkstra: the routers in the order in which they're settled, with the first step towards each. */
export function shortest(links: Links, from: string): Found[] {
  const out: Found[] = [];
  const open = new Map<string, Found>([[from, { node: from, cost: 0, via: null }]]);
  while (open.size) {
    const x = [...open.values()].reduce((a, b) => (b.cost < a.cost || (b.cost === a.cost && b.node < a.node) ? b : a));
    open.delete(x.node);
    out.push(x);
    for (const [m, c] of neighbours(links, x.node)) {
      if (out.some((f) => f.node === m)) continue;
      const cost = x.cost + c, was = open.get(m);
      if (!was || cost < was.cost) open.set(m, { node: m, cost, via: x.via ?? m });
    }
  }
  return out;
}

// ---------- networks that belong to somebody ----------

/** `A>B`: A is B's provider. `A=B`: they swap traffic for free. */
export interface Deals { up: [provider: string, customer: string][]; peers: [string, string][] }
export function readDeals(text: string): Deals {
  const out: Deals = { up: [], peers: [] };
  for (const t of text.split(',')) {
    const m = /^\s*(\w+)\s*([>=])\s*(\w+)\s*$/.exec(t);
    if (!m) throw new Error(`“${t.trim()}” isn’t a deal such as A>B or A=B.`);
    if (m[2] === '>') out.up.push([m[1]!, m[3]!]); else out.peers.push([m[1]!, m[3]!]);
  }
  return out;
}
type Kind = 'customer' | 'peer' | 'provider';
const RANK: Record<Kind, number> = { customer: 0, peer: 1, provider: 2 };
/** Each network's route to `home`, by the usual rules: prefer a customer's route to a peer's, and that to a provider's; then the
 *  shorter path; then the first name. A route learnt from a peer or a provider is only told to customers. */
export function politics(d: Deals, home: string): Record<string, string[] | null> {
  const all = [...new Set([...d.up.flat(), ...d.peers.flat()])].sort();
  const links = all.flatMap((a) => [...d.up.filter(([, c]) => c === a).map(([p]): [string, string, Kind] => [a, p, 'provider']), ...d.up.filter(([p]) => p === a).map(([, c]): [string, string, Kind] => [a, c, 'customer']), ...d.peers.filter((x) => x.includes(a)).map((x): [string, string, Kind] => [a, x[0] === a ? x[1] : x[0], 'peer'])]);
  let best: Record<string, { path: string[]; kind: Kind | 'own' } | null> = Object.fromEntries(all.map((a) => [a, a === home ? { path: [a], kind: 'own' } : null]));
  for (let k = 0; k < all.length * 3; k++) {
    const old = best;
    best = Object.fromEntries(all.map((a) => {
      if (a === home) return [a, old[a]!];
      const offers = links.filter(([x]) => x === a).flatMap(([, b, kind]) => {
        const r = old[b];
        // b tells a if the route is its own or a customer's, or if a is b's customer.
        return r && !r.path.includes(a) && (r.kind === 'own' || r.kind === 'customer' || kind === 'provider') ? [{ path: [a, ...r.path], kind }] : [];
      });
      offers.sort((x, y) => RANK[x.kind] - RANK[y.kind] || x.path.length - y.path.length || (x.path[1]! < y.path[1]! ? -1 : 1));
      return [a, offers[0] ?? null];
    }));
    if (JSON.stringify(old) === JSON.stringify(best)) break;
  }
  return Object.fromEntries(all.map((a) => [a, best[a]?.path ?? null]));
}
