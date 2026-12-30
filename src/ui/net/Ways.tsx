import { useMemo, useState } from 'react';
import type { GraphDef } from '../../algo/board';
import { bits, ip4, prefix, sayPrefix } from '../../net/bytes';
import { FAR, lookup, nodesOf, politics, readDeals, readLinks, rounds, sameTables, shortest, type Deals, type Links, type Route, type Tables, type Telling } from '../../net/routes';
import { BoardView } from '../algo/Board';

/** A router's table. */
export function RouteTable({ routes, on, onTap }: { routes: readonly Route[]; on?: number | null; onTap?: (i: number) => void }) {
  return (
    <div className="table-wrap">
      <table className={`data routes${onTap ? ' tapped' : ''}`} data-testid="routes">
        <thead><tr><th>For</th><th>Go by way of</th><th>Card</th></tr></thead>
        <tbody>{routes.map((r, i) => (
          <tr key={r.to} className={on === i ? 'on' : ''} onClick={onTap && (() => onTap(i))}>
            <td>{onTap ? <button type="button" className="row-pick" data-route={i} aria-pressed={on === i}>{r.to}</button> : r.to}</td><td>{r.via ?? 'it’s right here'}</td><td>{r.dev ?? ''}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
/** The address and the prefix it follows, bit under bit. */
export function SameBits({ address, to }: { address: string; to: string }) {
  const a = ip4(address)!, p = prefix(to)!;
  const cut = (s: string) => { let n = 0, i = 0; for (; i < s.length && n < p.len; i++) if (s[i] !== '.') n++; return [s.slice(0, i), s.slice(i)] as const; };
  return <div className="same-bits">{[[address, bits(a)], [sayPrefix(p), bits(p.at)]].map(([n, b]) => { const [x, y] = cut(b!); return <p key={n}><span className="small muted">{n}</span><code><b>{x}</b>{y}</code></p>; })}</div>;
}
export function LessonRoutes({ routes, address: first }: { routes: Route[]; address?: string }) {
  const [address, setAddress] = useState(first ?? '');
  const ok = ip4(address) !== null;
  const at = ok ? lookup(routes, address) : null;
  return (
    <>
      <label className="field">A packet for<input className="source" data-testid="route-address" value={address} onChange={(e) => setAddress(e.target.value)} inputMode="decimal" autoCorrect="off" spellCheck={false} /></label>
      <RouteTable routes={routes} on={at} />
      <p className="small" role="status">{!ok ? 'Type an address such as 10.1.2.3.' : at === null ? 'No line fits. The packet is thrown away.' : <>It goes {routes[at]!.via ? <>to {routes[at]!.via}</> : 'straight to the computer'}{routes[at]!.dev && <>, out of {routes[at]!.dev}</>}.</>}</p>
      {at !== null && <SameBits address={address} to={routes[at]!.to} />}
    </>
  );
}

/** Where the dots go if nobody says: in a ring. */
function ring(nodes: readonly string[]): GraphDef['at'] {
  if (nodes.length <= 2) return Object.fromEntries(nodes.map((n, i) => [n, [i * 2, 0]]));
  const r = Math.max(1.2, nodes.length / 4);
  return Object.fromEntries(nodes.map((n, i) => { const w = (2 * Math.PI * i) / nodes.length - Math.PI / 2; return [n, [Math.round(r * 1.35 * Math.cos(w) * 100) / 100, Math.round(r * Math.sin(w) * 100) / 100]]; }));
}
const same = (a: readonly string[], b: string, c: string) => a.includes(b) && a.includes(c);
export function LinksView({ links, at, hot, off, notes, bare }: { links: Links; at?: GraphDef['at']; hot?: string[]; off?: [string, string]; notes?: Record<string, string>; bare?: boolean }) {
  const shown = off ? links.filter(([a, b]) => !same(off, a, b)) : links;
  const graph: GraphDef = { at: at ?? ring(nodesOf(links)), links: shown.map(([a, b, c]) => (bare ? [a, b] : [a, b, String(c)])) };
  return <BoardView board={{ graph }} state={{ done: hot, notes }} />;
}
/** What every router believes: how far, and by way of whom. */
export function TablesView({ tables, before, nodes }: { tables: Tables; before?: Tables; nodes: readonly string[] }) {
  return (
    <div className="table-wrap">
      <table className="data believes" data-testid="tables">
        <thead><tr><th>Who</th>{nodes.map((n) => <th key={n}>to {n}</th>)}</tr></thead>
        <tbody>{nodes.map((a) => <tr key={a}><td><b>{a}</b></td>{nodes.map((b) => {
          const e = tables[a]![b]!, was = before?.[a]?.[b];
          return <td key={b} className={was && was.cost !== e.cost ? 'changed' : ''}>{a === b ? <span className="muted">–</span> : e.cost >= FAR ? <span className="muted">no way</span> : <>{e.cost}{e.via && e.via !== b && <small className="muted"> by {e.via}</small>}</>}</td>;
        })}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function LessonLinks({ links: text, rounds: n = 8, telling, map, at }: { links: string; rounds?: number; telling?: Telling; map?: string; at?: GraphDef['at'] }) {
  const links = useMemo(() => readLinks(text), [text]);
  const nodes = nodesOf(links);
  const all = useMemo(() => (map ? [] : rounds(links, n, telling)), [links, map, n, telling]);
  const found = useMemo(() => (map ? shortest(links, map) : []), [links, map]);
  const [k, setK] = useState(0);
  const bare = links.every(([, , c]) => c === 1);
  if (map) {
    const now = found.slice(0, k + 1);
    return (
      <>
        <LinksView links={links} at={at} hot={now.map((f) => f.node)} notes={Object.fromEntries(now.map((f) => [f.node, String(f.cost)]))} />
        <p className="small" role="status">{k === 0 ? `It starts at ${map}, which is 0 away from itself.` : `${now[k]!.node} is settled: ${now[k]!.cost} away${now[k]!.via !== now[k]!.node ? `, first step ${now[k]!.via}` : ''}.`}</p>
        <div className="actions"><button type="button" disabled={k === 0} onClick={() => setK(k - 1)}>Back</button><button type="button" className="primary" disabled={k === found.length - 1} onClick={() => setK(k + 1)}>Next</button></div>
      </>
    );
  }
  const cut = telling?.cut && k > telling.cut.after ? telling.cut.line : undefined;
  const still = k > 0 && sameTables(all[k]!, all[k - 1]!) && !(telling?.cut && k <= telling.cut.after);
  return (
    <>
      <LinksView links={links} at={at} off={cut} bare={bare} />
      <p className="small" role="status">{k === 0 ? 'Before anybody has told anybody anything.' : `After round ${k}.`}{cut && ` The line between ${cut[0]} and ${cut[1]} is broken.`}{still && ' Nothing changes any more.'}</p>
      <TablesView tables={all[k]!} before={all[k - 1]} nodes={nodes} />
      <div className="actions"><button type="button" disabled={k === 0} onClick={() => setK(k - 1)}>Back</button><button type="button" className="primary" disabled={k === all.length - 1} onClick={() => setK(k + 1)}>Next round</button></div>
    </>
  );
}

/** Whoever sells stands above whoever buys. */
function floors(d: Deals): GraphDef['at'] {
  const nodes = [...new Set([...d.up.flat(), ...d.peers.flat()])].sort();
  const level = Object.fromEntries(nodes.map((n) => [n, 0]));
  for (let i = 0; i < nodes.length; i++) for (const [p, c] of d.up) level[c] = Math.max(level[c]!, level[p]! + 1);
  const wide = Math.max(...Object.values(level).map((l) => nodes.filter((n) => level[n] === l).length));
  return Object.fromEntries(nodes.map((n) => { const row = nodes.filter((m) => level[m] === level[n]); return [n, [((row.indexOf(n) + 0.5) * wide * 1.4) / row.length, level[n]! * 1.3]]; }));
}
export function LessonDeals({ deals, home, at }: { deals: string; home: string; at?: GraphDef['at'] }) {
  const d = useMemo(() => readDeals(deals), [deals]);
  const [to, setTo] = useState(home);
  const ways = politics(d, to);
  const [from, setFrom] = useState<string | null>(null);
  const way = from ? ways[from] : null;
  const names = Object.keys(ways).sort();
  return (
    <>
      <BoardView board={{ graph: { at: at ?? floors(d), links: [...d.up.map(([p, c]): [string, string] => [p, c]), ...d.peers.map(([a, b]): [string, string, string] => [a, b, '='])] } }} state={{ hot: way ?? [], done: [to], lines: way ? way.slice(1).map((n, i) => `${way[i]}-${n}`) : [] }} />
      <p className="small muted">Whoever stands above sells to those below. “=” means that they swap for free. The routes lead to <select aria-label="The routes lead to" value={to} onChange={(e) => { setTo(e.target.value); setFrom(null); }}>{names.map((n) => <option key={n}>{n}</option>)}</select></p>
      <div className="table-wrap"><table className="data tapped"><thead><tr><th>From</th><th>Route</th></tr></thead><tbody>{names.filter((n) => n !== to).map((n) => <tr key={n} className={from === n ? 'on' : ''} onClick={() => setFrom(n)}><td><button type="button" className="row-pick">{n}</button></td><td>{ways[n]?.join(' → ') ?? 'none: nobody tells it about one'}</td></tr>)}</tbody></table></div>
    </>
  );
}
