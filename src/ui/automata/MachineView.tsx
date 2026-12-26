import { useMemo } from 'react';
import { EMPTY, type Arrow, type Machine } from '../../automata/machine';
import { LABEL_LINE, picture } from '../../automata/layout';

export const arrowLabel = (a: Arrow): string => {
  if (a.move) return a.write === a.read ? `${a.read} ${a.move}` : `${a.read} → ${a.write} ${a.move}`;
  return [a.read, a.pop && `pop ${a.pop}`, a.push && `push ${a.push}`].filter(Boolean).join(' ');
};
/** An arrow for several letters that do the same is written once, `0,1 R`, as in the text. */
function labels(m: Machine): string[] {
  const rest = (a: Arrow) => (a.move ? (a.write === a.read ? ` ${a.move}` : ` → ${a.write} ${a.move}`) : arrowLabel(a).slice(a.read.length));
  // Four or more letters in a row, such as the ten digits, are drawn as `0–9`.
  const runs = (letters: string[]): Map<string, string> => {
    const sorted = [...new Set(letters)].filter((l) => l.length === 1).sort();
    const out = new Map<string, string>();
    for (let i = 0; i < sorted.length;) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1]!.charCodeAt(0) === sorted[j]!.charCodeAt(0) + 1) j++;
      if (j - i >= 3) for (let k = i; k <= j; k++) out.set(sorted[k]!, `${sorted[i]}–${sorted[j]}`);
      i = j + 1;
    }
    return out;
  };
  if (!m.arrows.some((a) => a.move || a.pop || a.push)) return m.arrows.map((a) => runs(m.arrows.filter((b) => b.from === a.from && b.to === a.to).map((b) => b.read)).get(a.read) ?? a.read);
  return m.arrows.map((a) => [...new Set(m.arrows.filter((b) => b.from === a.from && b.to === a.to && rest(b) === rest(a)).map((b) => b.read))].join(',') + rest(a));
}

export interface MachineViewProps {
  machine: Machine;
  /** States that are lit: where it is now. */
  on?: readonly string[];
  /** Arrows just taken. */
  used?: readonly number[];
  onState?: (s: string) => void;
  mark?: (s: string) => string;
}

/** A machine as circles and arrows. A double circle accepts; the arrow from nowhere leads to the start. */
export function MachineView({ machine: m, on = [], used = [], onState, mark }: MachineViewProps) {
  const p = useMemo(() => { const l = labels(m); return picture(m, (i) => l[i]!); }, [m]);
  return (
    <div className="chip-scroll">
      <svg className="machine-svg" style={{ width: p.width, minWidth: Math.round(p.width * 0.78) }} viewBox={`0 0 ${p.width} ${p.height}`} role="group" aria-label="The machine" data-testid="machine">
        <defs>
          {['tip', 'tip-on'].map((id) => <marker key={id} id={id} className={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 Z" /></marker>)}
        </defs>
        <path className="arrow" d={`M${p.entry[0]} ${p.entry[1]} L${p.entry[2]} ${p.entry[3]}`} markerEnd="url(#tip)" />
        {p.lines.map((l) => {
          const lit = l.arrows.some((a) => used.includes(a));
          return <path key={`${l.from} ${l.to}`} className={`arrow${lit ? ' on' : ''}`} d={l.d} markerEnd={`url(#${lit ? 'tip-on' : 'tip'})`} />;
        })}
        {p.lines.map((l) => (
          <text key={`${l.from} ${l.to}`} className={l.arrows.some((a) => used.includes(a)) ? 'on' : ''} x={l.x} y={l.y - ((l.labels.length - 1) * LABEL_LINE) / 2 + 4.5}>
            {l.labels.map((t, i) => <tspan key={i} x={l.x} dy={i ? LABEL_LINE : 0}>{t}</tspan>)}
          </text>
        ))}
        {p.spots.map((s) => {
          const lit = on.includes(s.name);
          const tap = onState && { role: 'button', tabIndex: 0, onClick: () => onState(s.name), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onState(s.name); } } };
          return (
            <g key={s.name} className={`state${lit ? ' on' : ''} ${mark?.(s.name) ?? ''}${onState ? ' tap' : ''}`} transform={`translate(${s.x} ${s.y})`} data-state={s.name} aria-label={`State ${s.name}${m.accept.has(s.name) ? ', accepting' : ''}${lit ? ', now' : ''}`} {...tap}>
              <circle r={s.r} />
              {m.accept.has(s.name) && <circle className="inner" r={s.r - 4} />}
              <text y={5}>{s.name}</text>
              {onState && <circle className="touch" r={s.r + 9} />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export { EMPTY };
