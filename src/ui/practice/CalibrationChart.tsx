import { useState } from 'react';
import { bins, brier, type Bin, type Judged } from '../../engine/calibration';

const pc = (x: number) => `${Math.round(x * 100)}%`;
const says = (b: Bin) => `Around ${pc(b.said)} sure: ${b.right} of ${b.n} right (${pc(b.share)})`;

/** What the dashed line stands for. */
const Key = ({ children }: { children: string }) => <p className="chart-key muted small"><svg viewBox="0 0 28 8" aria-hidden="true"><line x1="1" x2="27" y1="4" y2="4" /></svg>{children}</p>;

/** How sure you were against how often you were right, with the numbers in a table below. */
export function CalibrationChart({ all }: { all: readonly Judged[] }) {
  const groups = bins(all);
  const [at, setAt] = useState<number | null>(null);
  const [W, H, L, R, T, B] = [360, 250, 40, 20, 12, 36];
  const x = (p: number) => L + ((p - 0.5) / 0.5) * (W - L - R);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  return (
    <>
      <Key>being exactly as sure as you should be</Key>
      <svg className="chart calibration" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Calibration chart. ${groups.map(says).join('. ')}.`} data-testid="calibration" onPointerLeave={() => setAt(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line className="grid-line" x1={L} x2={W - R} y1={y(p)} y2={y(p)} />
            <text x={L - 6} y={y(p) + 4} textAnchor="end">{pc(p)}</text>
          </g>
        ))}
        {[0.5, 0.6, 0.7, 0.8, 0.9, 1].map((p) => <text key={p} x={x(p)} y={H - B + 16} textAnchor="middle">{pc(p)}</text>)}
        <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle">How sure you were</text>
        <line className="ref" x1={x(0.5)} y1={y(0.5)} x2={x(1)} y2={y(1)} />
        {groups.map((b, i) => (
          <g key={b.from} className={`bin${at === i ? ' on' : ''}`} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <line className="spread" x1={x(b.said)} x2={x(b.said)} y1={y(b.low)} y2={y(b.high)} />
            <circle className="dot" cx={x(b.said)} cy={y(b.share)} r={6} />
            <rect className="hit" x={x(b.said) - 16} y={T} width={32} height={H - T - B} />
          </g>
        ))}
      </svg>
      <p className="muted small" role="status">{at !== null && groups[at] ? `${says(groups[at])}.` : 'Each dot is how often you were right when you were about that sure. The bar through it is where it could easily be by luck.'}</p>
      <details>
        <summary>The numbers</summary>
        <div className="table-wrap">
          <table className="truth grid">
            <thead><tr><th>How sure</th><th>Right</th><th>Share</th><th>Likely range</th></tr></thead>
            <tbody>{groups.map((b) => <tr key={b.from}><th scope="row">{pc(b.said)}</th><td>{b.right} of {b.n}</td><td>{pc(b.share)}</td><td>{Math.round(b.low * 100)}–{pc(b.high)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}

const BLOCK = 20;
/** The Brier score of each twenty answers in turn. */
export function ScoreOverTime({ all }: { all: readonly Judged[] }) {
  const blocks = Array.from({ length: Math.floor(all.length / BLOCK) }, (_, i) => brier(all.slice(i * BLOCK, (i + 1) * BLOCK)));
  const [at, setAt] = useState<number | null>(null);
  if (blocks.length < 2) return null;
  const [W, H, L, R, T, B] = [360, 150, 40, 14, 12, 34];
  const top = Math.max(0.4, ...blocks);
  const x = (i: number) => L + 10 + (i / (blocks.length - 1)) * (W - L - R - 20);
  const y = (s: number) => T + (1 - s / top) * (H - T - B);
  const wide = (W - L - R) / blocks.length;
  return (
    <>
      <p className="label">Your Brier score, twenty answers at a time (lower is better)</p>
      <Key>always saying 50%, which gives 0.25</Key>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Brier score of each twenty answers: ${blocks.map((b) => b.toFixed(2)).join(', ')}`} data-testid="score-line" onPointerLeave={() => setAt(null)}>
        {[0, 0.1, 0.2, 0.3, 0.4].map((s) => (
          <g key={s}><line className="grid-line" x1={L} x2={W - R} y1={y(s)} y2={y(s)} /><text x={L - 6} y={y(s) + 4} textAnchor="end">{s.toFixed(1)}</text></g>
        ))}
        <line className="ref" x1={L} x2={W - R} y1={y(0.25)} y2={y(0.25)} />
        <path className="series" d={blocks.map((b, i) => `${i ? 'L' : 'M'}${x(i)} ${y(b)}`).join('')} />
        {blocks.map((b, i) => (at === i || blocks.length <= 12) && <circle key={i} className="dot" cx={x(i)} cy={y(b)} r={5} />)}
        {blocks.map((_, i) => <rect key={i} className="hit" x={x(i) - wide / 2} y={T} width={wide} height={H - T - B} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />)}
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle">oldest to newest</text>
      </svg>
      <p className="muted small" role="status">{at !== null ? `Answers ${at * BLOCK + 1} to ${(at + 1) * BLOCK}: ${blocks[at]!.toFixed(3)}.` : `Oldest first: ${blocks.slice(-8).map((b) => b.toFixed(2)).join(', ')}.`}</p>
    </>
  );
}
