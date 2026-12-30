import { useState } from 'react';
import { fairness, sharing, windows, type Style, type Trouble } from '../../net/window';

const NAMES: Record<Style, string> = { reno: 'Halving (Reno)', tahoe: 'Back to one (Tahoe)' };
const TROUBLE: Record<Trouble['what'], string> = { missing: 'one is missing', silence: 'nothing comes back' };

/** How much is on the way in each round. */
export function WindowChart({ rounds, limit, trouble = [], styles = ['reno'], hide = [] }: { rounds: number; limit: number; trouble?: readonly Trouble[]; styles?: readonly Style[]; hide?: readonly number[] }) {
  const [at, setAt] = useState<number | null>(null);
  const all = styles.map((s) => windows(rounds, limit, trouble, s));
  const [W, H, L, R, T, B] = [360, 210, 34, 12, 14, 34];
  const top = Math.max(4, ...all.flat().map((r) => r.window)) * 1.08;
  const step = top > 40 ? 20 : top > 20 ? 10 : top > 10 ? 5 : 2;
  const x = (k: number) => L + 8 + ((k - 1) / Math.max(1, rounds - 1)) * (W - L - R - 16);
  const y = (w: number) => T + (1 - w / top) * (H - T - B);
  const wide = (W - L - R) / rounds;
  const shown = (k: number) => !hide.includes(k);
  const path = (r: { window: number }[]) => { let pen = false; return r.map((p, i) => { if (!shown(i + 1)) { pen = false; return ''; } const c = `${pen ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(p.window).toFixed(1)}`; pen = true; return c; }).join(''); };
  return (
    <>
      {styles.length > 1 && <p className="legend small">{styles.map((s, i) => <span key={s}><svg viewBox="0 0 28 8" aria-hidden="true"><line className={`series s${i}`} x1="1" x2="27" y1="4" y2="4" /></svg>{NAMES[s]}</span>)}</p>}
      <svg className="chart windows" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="windows" aria-label={`Packets on the way per round. ${styles.map((s, i) => `${NAMES[s]}: ${all[i]!.map((r, k) => (shown(k + 1) ? r.window : '?')).join(', ')}`).join('. ')}`} onPointerLeave={() => setAt(null)}>
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line className="grid-line" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {Array.from({ length: rounds }, (_, i) => i + 1).filter((k) => rounds <= 12 || k % 5 === 0 || k === 1).map((k) => <text key={k} x={x(k)} y={H - B + 16} textAnchor="middle">{k}</text>)}
        <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle">round</text>
        {trouble.map((t) => <line key={t.round} className="ref" x1={x(t.round) + wide / 2} x2={x(t.round) + wide / 2} y1={T} y2={H - B} />)}
        {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={T} y2={H - B} />}
        {[...all].map((r, i) => <g key={i}><path className={`series s${i}`} d={path(r)} />{r.map((p, k) => shown(k + 1) && (rounds <= 16 || at === k + 1) && <circle key={k} className={`dot s${i}`} cx={x(k + 1)} cy={y(p.window)} r={4} />)}</g>).reverse()}
        {Array.from({ length: rounds }, (_, i) => <rect key={i} className="hit" x={x(i + 1) - wide / 2} y={T} width={wide} height={H - T - B} onPointerEnter={() => setAt(i + 1)} onPointerDown={() => setAt(i + 1)} />)}
      </svg>
      <p className="muted small" role="status">{at !== null && shown(at) ? `Round ${at}: ${styles.map((s, i) => `${all[i]![at - 1]!.window}${styles.length > 1 ? ` (${NAMES[s]})` : ''}`).join(', ')}.${trouble.find((t) => t.round === at) ? ` At its end ${TROUBLE[trouble.find((t) => t.round === at)!.what]}.` : ''}` : trouble.length ? `Dashed: ${trouble.map((t) => `after round ${t.round} ${TROUBLE[t.what]}`).join('; ')}.` : 'Packets on the way in each round.'}</p>
      {!hide.length && <details><summary>The numbers</summary><div className="table-wrap"><table className="data"><thead><tr><th className="n">Round</th>{styles.map((s) => <th key={s} className="n">{styles.length > 1 ? NAMES[s] : 'On the way'}</th>)}{styles.length === 1 && <th className="n">Doubles up to</th>}</tr></thead><tbody>{all[0]!.map((r, k) => <tr key={k}><td className="n">{k + 1}</td>{all.map((a, i) => <td key={i} className="n">{a[k]!.window}</td>)}{styles.length === 1 && <td className="n">{r.limit}</td>}</tr>)}</tbody></table></div></details>}
    </>
  );
}

/** What two senders on one line send: one to the right, the other upwards. */
export function SharingChart({ from, room, turns, back }: { from: [number, number]; room: number; turns: number; back?: 'half' | 'one less' }) {
  const [n, setN] = useState(turns);
  const way = sharing(from[0], from[1], room, turns, back);
  const S = 280, P = 34, top = room * 1.15;
  const x = (v: number) => P + (v / top) * (S - P - 10), y = (v: number) => S - P - (v / top) * (S - P - 10);
  const now = way[n]!;
  const f = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  return (
    <>
      <svg className="chart sharing" viewBox={`0 0 ${S} ${S}`} role="img" data-testid="sharing" aria-label={`Two senders. They begin with ${from.join(' and ')} and end with ${way.at(-1)!.map(f).join(' and ')}.`}>
        <line className="grid-line" x1={P} x2={S - 10} y1={y(0)} y2={y(0)} /><line className="grid-line" x1={P} x2={P} y1={10} y2={y(0)} />
        <line className="ref" x1={x(room)} y1={y(0)} x2={x(0)} y2={y(room)} />
        <line className="cross" x1={x(0)} y1={y(0)} x2={x(room * 0.62)} y2={y(room * 0.62)} />
        <text x={x(room * 0.62) + 4} y={y(room * 0.62) - 4}>the same for both</text>
        <text x={x(room) - 4} y={y(0) + 14} textAnchor="end">{room}</text><text x={P - 5} y={y(room) + 4} textAnchor="end">{room}</text>
        <text x={(S + P) / 2} y={S - 6} textAnchor="middle">what the first sends</text><text transform={`translate(11 ${(S - P) / 2}) rotate(-90)`} textAnchor="middle">what the second sends</text>
        <path className="series" d={way.slice(0, n + 1).map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('')} />
        <circle className="dot" cx={x(now[0])} cy={y(now[1])} r={5} />
      </svg>
      <label className="field">Turns: {n}<input type="range" min={0} max={turns} value={n} onChange={(e) => setN(Number(e.target.value))} /></label>
      <p className="muted small" role="status">The first sends {f(now[0])}, the second {f(now[1])}. Beyond the dashed line it’s too much. Fairness: {fairness(now).toFixed(2)} of 1.</p>
    </>
  );
}
