import { useMemo, useState } from 'react';
import { ask, chanceOfAll, query, rowsFor, type Network } from '../../prob/network';
import { evaluate, show, type Num } from '../../prob/num';
import { NetworkDrawing } from './NetworkDrawing';

/** The tables of a network: each thing's chance of being true, for each way its parents can be. */
export function NetworkTables({ net }: { net: Network }) {
  return (
    <div className="table-row net-tables">
      {net.vars.map((v) => {
        const parents = v.parents ?? [];
        return (
          <div key={v.id} className="table-wrap">
            <table className="truth">
              <thead><tr>{parents.map((p) => <th key={p}>{p}</th>)}<th className="main">{v.id}</th></tr></thead>
              <tbody>
                {rowsFor(parents).map((row, r) => <tr key={r}>{row.map((b, i) => <td key={i} className="letter">{b ? 'true' : 'false'}</td>)}<td className="main">{v.p[r]}</td></tr>)}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

/** Tapping goes round: not known, true, false. */
export function useKnown(): [Map<string, boolean>, (id: string) => void, () => void] {
  const [known, setKnown] = useState(new Map<string, boolean>());
  const tap = (id: string) => setKnown((k) => {
    const next = new Map(k);
    if (!k.has(id)) next.set(id, true);
    else if (k.get(id)) next.set(id, false);
    else next.delete(id);
    return next;
  });
  return [known, tap, () => setKnown(new Map())];
}

export function chancesNow(net: Network, known: ReadonlyMap<string, boolean>): Map<string, Num | null> {
  const given = [...known].map(([k, v]) => (v ? k : `!${k}`)).join(',');
  return new Map(net.vars.map((v) => [v.id, query(net, v.id, given)]));
}

const spell = (q: string) => `P(${q.replace(/!/g, '¬').replace(/\s*\|\s*/, ' | ')})`;

/** A network to look at and to play with: tap what you know, and every chance follows. */
export function NetworkPanel({ net, asks = [], tables = true }: { net: Network; asks?: string[]; tables?: boolean }) {
  const [known, tap, clear] = useKnown();
  const chances = useMemo(() => chancesNow(net, known), [net, known]);
  const possible = !known.size || chanceOfAll(net, known).x > 0;
  return (
    <div className="net-panel">
      <NetworkDrawing net={net} known={known} chances={chances} onTap={tap} />
      <p className="muted small">
        {known.size ? <>{possible ? 'Every chance now takes that into account.' : 'That can’t happen in this network.'} <button type="button" className="link small" onClick={clear}>Forget it</button></> : 'Tap a box to say it’s true, again for false, and once more to take it back.'}
      </p>
      {tables && <details><summary className="small">The tables</summary><NetworkTables net={net} /></details>}
      {asks.length > 0 && (
        <div className="pl-asks">{asks.map((q) => <p key={q}><code className="math">{spell(q)}</code><br /><span className="pl-says">{show(evaluateAsk(net, q))}</span></p>)}</div>
      )}
    </div>
  );
}
const evaluateAsk = (net: Network, q: string): Num => ask(net, q) ?? evaluate('0');
