import { decimal, fraction, show, type Num } from '../../prob/num';

const percent = (x: number) => (x > 0 && x < 0.001 ? 'under 0.1%' : x > 0.999 && x < 1 ? 'over 99.9%' : `${decimal(x * 100, 1)}%`);
const MOST = 12;

/** Chances as bars from 0 to 100%, each with its number; the exact value shows on hover and for screen readers. */
export function ChanceBars({ rows, exact = false }: { rows: [string, Num][]; exact?: boolean }) {
  const shown = rows.slice(0, MOST);
  return (
    <div className="chance-bars" data-testid="chance-bars">
      {shown.map(([name, p]) => {
        const f = fraction(p);
        return (
          <div key={name} className="chance-row" title={`${name}: ${show(p)}`}>
            <span className="chance-name">{name}</span>
            <span className="chance-track" aria-hidden="true"><span style={{ width: `${p.x * 100}%` }} /></span>
            <span className="chance-value">{percent(p.x)}{exact && f && f.length <= 9 && !/^[01]$/.test(f) && <small> {f}</small>}</span>
          </div>
        );
      })}
      {rows.length > MOST && <p className="muted small">And {rows.length - MOST} more.</p>}
    </div>
  );
}
