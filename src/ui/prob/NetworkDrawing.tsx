import { layers, type Network } from '../../prob/network';
import { decimal, type Num } from '../../prob/num';

const ROW = 92;
const BOX = 44;
const PAD = 8;
const widthOf = (id: string) => Math.max(64, id.length * 8.2 + 24);

interface Placed { x: number; y: number; w: number }

/** Where each box goes: rows from causes down to effects, spread over the width. */
function place(net: Network): { at: Map<string, Placed>; width: number; height: number } {
  const rows = layers(net);
  const needed = rows.map((r) => r.reduce((s, id) => s + widthOf(id) + 14, 14));
  const width = Math.max(320, ...needed);
  const at = new Map<string, Placed>();
  rows.forEach((r, k) => {
    const free = (width - r.reduce((s, id) => s + widthOf(id), 0)) / (r.length + 1);
    let x = 0;
    for (const id of r) {
      x += free;
      at.set(id, { x: x + widthOf(id) / 2, y: PAD + BOX / 2 + k * ROW, w: widthOf(id) });
      x += widthOf(id);
    }
  });
  return { at, width, height: (rows.length - 1) * ROW + BOX + 2 * PAD };
}

/** An arrow from the bottom of one box to the top of another, bent sideways where a box is in the way. */
function arrow(from: Placed, to: Placed, others: Placed[], spread: number): { d: string; from: number } {
  const [x1, y1] = [from.x, from.y + BOX / 2 + 1];
  const [x2, y2] = [to.x + spread, to.y - BOX / 2 - 7];
  const my = (y1 + y2) / 2;
  const hits = (cx: number) => others.some((o) => Array.from({ length: 19 }, (_, i) => (i + 1) / 20).some((t) => {
    const [x, y] = [(1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * my + t * t * y2];
    return Math.abs(x - o.x) < o.w / 2 + 6 && Math.abs(y - o.y) < BOX / 2 + 5;
  }));
  const middle = (x1 + x2) / 2;
  const cx = [0, 60, -60, 120, -120, 180, -180, 240, -240].map((d) => middle + d).find((c) => !hits(c)) ?? middle;
  return { d: `M ${x1} ${y1} Q ${cx} ${my} ${x2} ${y2}`, from: cx };
}

interface Props {
  net: Network;
  /** What's known, shown as true or false. */
  known?: ReadonlyMap<string, boolean>;
  /** The chance each thing is true, given what's known. */
  chances?: ReadonlyMap<string, Num | null>;
  /** Boxes to pick out. */
  marked?: readonly string[];
  onTap?: (id: string) => void;
}

/** A network as boxes and arrows. With `chances`, each box shows how likely it is; with `onTap`, boxes are buttons. */
export function NetworkDrawing({ net, known, chances, marked = [], onTap }: Props) {
  const { at, width, height } = place(net);
  const boxes = net.vars.map((v) => ({ id: v.id, ...at.get(v.id)! }));
  const words = net.vars.map((v) => (v.parents?.length ? `${v.id} depends on ${v.parents.join(' and ')}` : `${v.id} depends on nothing here`)).join('; ');
  return (
    <svg className="network" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: Math.max(width, 420) }} role="group" aria-label={`Network: ${words}.`} data-testid="network">
      <defs>
        <marker id="net-tip" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" /></marker>
      </defs>
      {net.vars.flatMap((v) => {
        const lines = (v.parents ?? []).filter((p) => at.has(p)).map((p) => {
          const between = boxes.filter((b) => b.id !== p && b.id !== v.id);
          return { p, draw: (spread: number) => arrow(at.get(p)!, at.get(v.id)!, between, spread) };
        });
        // Side by side at the tip, in the order they come in from left to right, so that they don't cross.
        const order = lines.map((l) => ({ p: l.p, x: l.draw(0).from })).sort((a, b) => a.x - b.x).map((l) => l.p);
        return lines.map((l) => <path key={`${l.p}>${v.id}`} className="net-arrow" markerEnd="url(#net-tip)" d={l.draw((order.indexOf(l.p) - (lines.length - 1) / 2) * 16).d} />);
      })}
      {boxes.map((b) => {
        const k = known?.get(b.id);
        const p = chances?.get(b.id);
        const under = k !== undefined ? (k ? 'true' : 'false') : p ? `${decimal(p.x * 100, 1)}%` : '';
        const say = `${b.id}${k !== undefined ? `, known to be ${under}` : under ? `, ${under}` : ''}`;
        const tap = onTap && {
          role: 'button', tabIndex: 0, 'aria-label': say, onClick: () => onTap(b.id),
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(b.id); } },
        };
        return (
          <g key={b.id} className={`net-box${k === undefined ? '' : ' known'}${marked.includes(b.id) ? ' marked' : ''}${onTap ? ' tap' : ''}`} {...tap} data-id={b.id}>
            <rect x={b.x - b.w / 2} y={b.y - BOX / 2} width={b.w} height={BOX} rx="10" />
            {k === undefined && p && <><rect className="net-track" x={b.x - b.w / 2 + 10} y={b.y + BOX / 2 - 7} width={b.w - 20} height="3" rx="1.5" /><rect className="net-fill" x={b.x - b.w / 2 + 10} y={b.y + BOX / 2 - 7} width={(b.w - 20) * p.x} height="3" rx="1.5" /></>}
            <text x={b.x} y={under ? b.y - 5 : b.y + 5}>{b.id}</text>
            {under && <text className="net-under" x={b.x} y={b.y + 10}>{under}</text>}
          </g>
        );
      })}
    </svg>
  );
}
