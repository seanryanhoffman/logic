// The tree of names (Course 17, unit 8). A zone is written as its lines: `shop.example. A 10.0.0.7`, `example. NS ns.example.`
// Each server is in charge of one zone and knows, for the zones below it, who's in charge there.

export interface Zone { server: string; zone: string; lines: string[] }
export interface Line { name: string; type: string; data: string; ttl: number }
const full = (n: string) => (n === '.' || n.endsWith('.') ? n : `${n}.`).toLowerCase();
export function readLine(text: string): Line {
  const m = /^(\S+)\s+(?:(\d+)\s+)?(A|AAAA|NS|CNAME|MX|TXT)\s+(.+)$/.exec(text.trim());
  if (!m) throw new Error(`“${text}” isn’t a line of a zone.`);
  return { name: full(m[1]!), type: m[3]!, data: m[3] === 'NS' || m[3] === 'CNAME' ? full(m[4]!) : m[4]!, ttl: Number(m[2] ?? 3600) };
}
export const under = (name: string, zone: string) => zone === '.' || name === zone || name.endsWith(`.${zone}`);
export interface Asked { server: string; name: string; says: 'answer' | 'referral' | 'alias' | 'nothing'; lines: Line[] }

/** What one server says. */
export function reply(z: Zone, name: string, type: string): Asked {
  const n = full(name), all = z.lines.map(readLine);
  const here = all.filter((l) => l.name === n);
  // A zone below that belongs to somebody else?
  const below = all.filter((l) => l.type === 'NS' && l.name !== full(z.zone) && under(n, l.name)).sort((a, b) => b.name.length - a.name.length);
  if (below.length) return { server: z.server, name: n, says: 'referral', lines: below.filter((l) => l.name === below[0]!.name) };
  const right = here.filter((l) => l.type === type);
  if (right.length) return { server: z.server, name: n, says: 'answer', lines: right };
  const alias = here.filter((l) => l.type === 'CNAME');
  return alias.length ? { server: z.server, name: n, says: 'alias', lines: alias } : { server: z.server, name: n, says: 'nothing', lines: [] };
}
/** Asks from the top down, as a resolver does, and starts lower if it remembers who's in charge there. */
export function resolve(zones: readonly Zone[], name: string, type = 'A', remembered: readonly string[] = []): { asked: Asked[]; answer: Line[] | null; learnt: string[] } {
  const known = remembered.map(readLine), asked: Asked[] = [];
  let n = full(name);
  for (let turns = 0; turns < 8; turns++) {
    const have = known.filter((l) => l.name === n && l.type === type);
    if (have.length) return done(have);
    const alias = known.find((l) => l.name === n && l.type === 'CNAME');
    if (alias) { n = alias.data; continue; }
    for (let steps = 0; ; steps++) {
      const near = known.filter((l) => l.type === 'NS' && under(n, l.name)).sort((a, b) => b.name.length - a.name.length)[0];
      const z = zones.find((x) => (near ? x.server === near.data && full(x.zone) === near.name : full(x.zone) === '.'));
      if (!z || steps > 8) throw new Error(`Nobody is in charge of ${n} here${near ? ` (${near.data})` : ''}.`);
      const r = reply(z, n, type);
      asked.push(r);
      if (r.says === 'referral') { known.push(...r.lines); continue; }
      if (r.says === 'answer') { known.push(...r.lines); return done(r.lines); }
      if (r.says === 'nothing') return done(null);
      known.push(...r.lines);
      n = r.lines[0]!.data;
      break;
    }
  }
  throw new Error('The aliases go round in a circle.');
  function done(answer: Line[] | null) { return { asked, answer, learnt: known.slice(remembered.length).map((l) => `${l.name} ${l.type} ${l.data}`) }; }
}
