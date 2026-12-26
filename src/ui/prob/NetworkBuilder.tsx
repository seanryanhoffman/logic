import { MAX_PARENTS, MAX_VARS, rowsFor, type Network, type NetVar } from '../../prob/network';

interface Props {
  net: Network;
  onChange: (n: Network) => void;
  /** Things can be added, renamed and removed; otherwise only arrows and chances change. */
  open?: boolean;
  /** The arrows stay as they are. */
  fixedArrows?: boolean;
}

/** When a parent comes or goes, chances already typed stay where they still make sense. */
function withParents(v: NetVar, parents: string[]): NetVar {
  const old = v.parents ?? [];
  const p = rowsFor(parents).map((row) => {
    const is = new Map(parents.map((x, i) => [x, row[i]!]));
    // A new parent splits each chance in two; one that goes leaves the chance where it was true.
    const at = old.reduce((r, x) => r * 2 + (is.get(x) ?? true ? 0 : 1), 0);
    return v.p[at] ?? '';
  });
  return { ...v, parents, p };
}

/** Everything that depends on `id`, near or far. */
function below(net: Network, id: string): Set<string> {
  const out = new Set<string>();
  const go = (x: string) => { for (const v of net.vars) if (v.parents?.includes(x) && !out.has(v.id)) { out.add(v.id); go(v.id); } };
  go(id);
  return out;
}

export function NetworkBuilder({ net, onChange, open = false, fixedArrows = false }: Props) {
  const set = (i: number, v: NetVar) => onChange({ vars: net.vars.map((x, k) => (k === i ? v : x)) });
  const rename = (i: number, name: string) => {
    const id = name.toLowerCase().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, '').replace(/^[^a-z]+/, '');
    const old = net.vars[i]!.id;
    onChange({ vars: net.vars.map((v, k) => ({ ...v, id: k === i ? id : v.id, parents: v.parents?.map((p) => (p === old ? id : p)) })) });
  };
  const add = () => {
    let n = net.vars.length + 1;
    while (net.vars.some((v) => v.id === `thing${n}`)) n++;
    onChange({ vars: [...net.vars, { id: `thing${n}`, p: ['0.5'] }] });
  };
  const remove = (i: number) => {
    const id = net.vars[i]!.id;
    onChange({ vars: net.vars.filter((_, k) => k !== i).map((v) => (v.parents?.includes(id) ? withParents(v, v.parents.filter((p) => p !== id)) : v)) });
  };
  return (
    <div className="net-builder" data-testid="network-builder">
      {net.vars.map((v, i) => {
        const parents = v.parents ?? [];
        const under = below(net, v.id);
        const can = net.vars.filter((o) => o.id !== v.id && !under.has(o.id));
        return (
          <section key={i} className="net-var" aria-label={v.id} data-id={v.id}>
            {open ? (
              <div className="net-name">
                <input type="text" value={v.id} aria-label={`Name of thing ${i + 1}`} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => rename(i, e.target.value)} />
                <button type="button" className="link small" onClick={() => remove(i)}>Remove</button>
              </div>
            ) : <h4><code className="math">{v.id}</code>{v.label && <span className="muted small"> {v.label}</span>}</h4>}
            {!fixedArrows && can.length > 0 && (
              <div className="mb-row">
                <span className="mb-label">Depends directly on</span>
                <div className="chips">
                  {can.map((o) => {
                    const on = parents.includes(o.id);
                    return <button key={o.id} type="button" className={`chip${on ? ' on' : ''}`} aria-pressed={on} disabled={!on && parents.length >= MAX_PARENTS} onClick={() => set(i, withParents(v, on ? parents.filter((p) => p !== o.id) : [...parents, o.id]))}>{o.id}</button>;
                  })}
                </div>
              </div>
            )}
            <div className="net-rows">
              {rowsFor(parents).map((row, r) => {
                const when = row.map((b, k) => `${parents[k]} is ${b ? 'true' : 'false'}`).join(', ');
                return (
                  <label key={r}>
                    <span>{parents.length ? <>If {when}</> : 'Chance it’s true'}</span>
                    <input type="text" className="chance-input" value={v.p[r] ?? ''} aria-label={`Chance of ${v.id}${when ? ` if ${when}` : ''}`} placeholder="0 to 1" autoComplete="off" onChange={(e) => set(i, { ...v, p: v.p.map((x, k) => (k === r ? e.target.value : x)) })} />
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}
      {open && net.vars.length < MAX_VARS && <button type="button" onClick={add}>Add a thing</button>}
    </div>
  );
}
