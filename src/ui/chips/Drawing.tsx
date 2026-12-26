import { useMemo } from 'react';
import type { Circuit } from '../../chips/hdl';
import { layout, SHAPED, type Node } from '../../chips/layout';

/** The outline of a gate as engineers draw it, in a box of 52 by 38. */
const SHAPE: Record<string, { body: string; extra?: string; bubble?: true }> = {
  And: { body: 'M4 2 H35 A17 17 0 0 1 35 36 H4 Z' },
  Nand: { body: 'M2 2 H23 A17 17 0 0 1 23 36 H2 Z', bubble: true },
  Or: { body: 'M2 2 H18 Q38 4 50 19 Q38 34 18 36 H2 Q12 19 2 2 Z' },
  Nor: { body: 'M2 2 H16 Q32 4 42 19 Q32 34 16 36 H2 Q12 19 2 2 Z', bubble: true },
  Xor: { body: 'M7 2 H21 Q40 4 50 19 Q40 34 21 36 H7 Q16 19 7 2 Z', extra: 'M1 2 Q10 19 1 36' },
  Not: { body: 'M6 2 V36 L42 19 Z', bubble: true },
};

const path = (pts: [number, number][], back: boolean): string => {
  if (back) return `M${pts.map((p) => p.join(' ')).join(' L')}`;
  let d = `M${pts[0]!.join(' ')}`;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const m = (a[0] + b[0]) / 2;
    d += ` C${m} ${a[1]} ${m} ${b[1]} ${b[0]} ${b[1]}`;
  }
  return d;
};

export interface DrawingProps {
  circuit: Circuit;
  /** Changes whenever the values may have changed. */
  beat?: number;
  /** Switches a single wire of an input. */
  onSwitch?: (name: string) => void;
  /** Leaves the values inside dark, for a question. */
  dark?: boolean;
  /** Parts to tap, and how each is marked. */
  onPart?: (i: number) => void;
  mark?: (i: number) => string;
}

/** A chip with its wires. A lit wire carries a 1; a thick one is a bundle and shows its number. */
export function Drawing({ circuit: c, onSwitch, dark, onPart, mark }: DrawingProps) {
  const d = useMemo(() => layout(c), [c]);
  const tap = (run: (() => void) | undefined, name: string) => (run ? {
    role: 'button', tabIndex: 0, 'aria-label': name, onClick: run,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } },
  } : {});
  const node = (n: Node) => {
    if (n.kind === 'num') return <text key={n.id} className="wire-num" x={n.x + n.w - 6} y={n.y + n.h / 2 + 4} textAnchor="end">{n.label}</text>;
    if (n.kind === 'part') {
      const s = SHAPE[n.label];
      const m = mark?.(n.part!) ?? '';
      const p = c.parts[n.part!]!;
      return (
        <g key={n.id} className={`gate ${m}${onPart ? ' tap' : ''}`} transform={`translate(${n.x} ${n.y})`} data-part={n.part} {...tap(onPart && (() => onPart(n.part!)), `${n.label}, part ${n.part! + 1}${m === 'picked' ? ', picked' : ''}`)}>
          {n.copies! > 1 && (s ? <path className="behind" d={s.body} transform="translate(4 -4)" /> : <rect className="behind" x={4} y={-4} width={n.w} height={n.h} rx={7} />)}
          {s ? <><path d={s.body} />{s.extra && <path className="open" d={s.extra} />}{s.bubble && <circle cx={46} cy={19} r={4} />}</> : <rect width={n.w} height={n.h} rx={7} />}
          <text x={s ? (n.label === 'Not' ? 18 : n.label === 'Or' || n.label === 'Xor' || n.label === 'And' ? 26 : 21) : n.w / 2} y={n.h / 2 + 4} className={s ? 'small' : ''}>{n.label}</text>
          {onPart && <rect className="touch" x={-6} y={-6} width={n.w + 12} height={n.h + 12} />}
          {p.copies > 1 && s && <text className="times" x={n.w - 2} y={-1}>×{p.copies}</text>}
        </g>
      );
    }
    const port = (n.kind === 'in' ? c.ins : c.outs).find((p) => p.name === n.label)!;
    const v = c.read(port.nets);
    const one = n.kind === 'in' && port.width === 1 && onSwitch;
    const hide = dark && n.kind === 'out';
    return (
      <g key={n.id} className={`port ${v && !hide ? 'lit' : ''}${one ? ' tap' : ''}`} transform={`translate(${n.x} ${n.y})`} {...tap(one ? () => onSwitch(n.label) : undefined, `${n.label} is ${v}. Switch it.`)}>
        <rect width={n.w} height={n.h} rx={14} />
        <text x={n.w / 2} y={n.h / 2 + 5}><tspan className="name">{n.label}</tspan>{hide ? '' : ` ${v}`}</text>
      </g>
    );
  };
  return (
    <div className="chip-scroll">
      <svg className="chip-svg" style={{ width: d.width, minWidth: Math.round(d.width * 0.7) }} viewBox={`0 0 ${d.width} ${d.height}`} role="group" aria-label={`The chip ${c.name}`} data-testid="chip-drawing">
        {d.edges.map((e, i) => {
          const v = c.read(e.nets);
          const inside = dark && !e.from.startsWith('in:');
          return <path key={i} className={`wire${v && !inside ? ' lit' : ''}${e.nets.length > 1 ? ' bundle' : ''}`} d={path(e.points, e.back)} />;
        })}
        {!dark && [...new Map(d.edges.filter((e) => e.nets.length > 1 && !e.from.startsWith('in:')).map((e) => [`${e.from}.${e.fromPin}`, e])).values()].map((e, i) => <text key={i} className="wire-value" x={e.points[0]![0] + 4} y={e.points[0]![1] - 5}>{c.read(e.nets)}</text>)}
        {d.nodes.map(node)}
      </svg>
    </div>
  );
}

export const isGate = (name: string) => SHAPED.includes(name);
