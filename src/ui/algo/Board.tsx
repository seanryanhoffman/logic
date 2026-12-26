import type { Board, BoardState, GraphDef, TreeNode } from '../../algo/board';

interface Props {
  board: Board;
  state?: BoardState;
  /** Things tapped so far, in order. */
  picked?: readonly string[];
  onTap?: (id: string) => void;
}

const lookOf = (s: BoardState, id: string) =>
  [s.hot?.includes(id) && 'hot', s.done?.includes(id) && 'done', s.off?.includes(id) && 'off'].filter(Boolean).join(' ');
const SAYS: Record<string, string> = { hot: 'being looked at', done: 'finished', off: 'ruled out' };
const aloud = (name: string, look: string, k: number) => [name, ...look.split(' ').filter(Boolean).map((l) => SAYS[l]), k >= 0 && `tapped as number ${k + 1}`].filter(Boolean).join(', ');

/** A drawing of what an algorithm works on. With `onTap`, its parts are buttons. */
export function BoardView({ board, state = {}, picked = [], onTap }: Props) {
  const shared = { state, picked, onTap };
  return (
    <div className="board" data-testid="board">
      {'row' in board ? <Row row={state.row ?? board.row} {...shared} />
        : 'cells' in board ? <Cells cells={state.cells ?? board.cells} heads={board.heads} {...shared} />
          : 'tree' in board ? <Tree tree={state.tree ?? board.tree} {...shared} />
            : <Graph graph={board.graph} {...shared} />}
      {Object.entries(state.side ?? {}).map(([name, items]) => (
        <p key={name} className="board-side"><span className="role">{name}</span> {items.length ? items.map((x, i) => <code key={i}>{x}</code>) : <span className="muted small">empty</span>}</p>
      ))}
    </div>
  );
}

type Inner = Omit<Props, 'board' | 'state'> & { state: BoardState; picked: readonly string[] };

function Row({ row, state, picked, onTap }: Inner & { row: string[] }) {
  const marks = Object.entries(state.marks ?? {});
  const under = (i: number) => marks.filter(([, at]) => at === String(i)).map(([m]) => m);
  const box = (i: number, x: string) => {
    const id = String(i);
    const k = picked.indexOf(id);
    const cls = `cell ${lookOf(state, id)}${k >= 0 ? ' picked' : ''}`;
    const inner = <>{x}{k >= 0 && <small className="pick">{k + 1}</small>}</>;
    return onTap
      ? <button type="button" className={cls} data-id={id} aria-label={aloud(`${x}, place ${i}`, lookOf(state, id), k)} onClick={() => onTap(id)}>{inner}</button>
      : <span className={cls} data-id={id}>{inner}</span>;
  };
  const end = (i: number) => under(i).length > 0 && <li className="end"><span className="cell none" /><span className="place">{i}</span><span className="mark">{under(i).join(' ')}</span></li>;
  return (
    <ol className="board-row">
      {end(-1)}
      {row.map((x, i) => (
        <li key={i}>
          {box(i, x)}
          <span className="place">{state.notes?.[i] ?? i}</span>
          {under(i).map((m) => <span key={m} className="mark">{m}</span>)}
        </li>
      ))}
      {end(row.length)}
    </ol>
  );
}

function Cells({ cells, heads, state, picked, onTap }: Inner & { cells: string[][]; heads?: string }) {
  return (
    <div className="table-wrap">
      <table className="board-cells">
        <tbody>
          {cells.map((r, i) => (
            <tr key={i}>
              {r.map((x, k) => {
                const id = `${i},${k}`;
                if ((i === 0 && heads !== undefined && heads !== 'left') || (k === 0 && heads !== undefined && heads !== 'top')) return <th key={k}>{x}</th>;
                const n = picked.indexOf(id);
                const cls = `${lookOf(state, id)}${n >= 0 ? ' picked' : ''}`;
                return (
                  <td key={k} className={cls} data-id={id}>
                    {onTap ? <button type="button" aria-label={aloud(`row ${i}, column ${k}: ${x || 'empty'}`, lookOf(state, id), n)} onClick={() => onTap(id)}>{x || ' '}{n >= 0 && <small className="pick">{n + 1}</small>}</button> : x}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const widthOf = (t: string) => Math.max(38, t.length * 9 + 18);
const HIGH = 38;

/** How far it is from the middle of a rounded box to its rim, in the direction (ux, uy). */
function rimOf(width: number, ux: number, uy: number): number {
  const r = HIGH / 2;
  const flat = width / 2 - r;
  return uy > 0 && (ux * r) / uy <= flat ? r / uy : flat * ux + Math.sqrt(r * r - (flat * uy) ** 2);
}

/** One node or dot, as a button when it can be tapped. */
function Dot({ id, label, x, y, state, picked, onTap }: Inner & { id: string; label: string; x: number; y: number }) {
  const w = widthOf(label);
  const k = picked.indexOf(id);
  const look = lookOf(state, id);
  const tap = onTap && {
    role: 'button', tabIndex: 0, 'aria-label': aloud(label, look, k), onClick: () => onTap(id),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(id); } },
  };
  const note = state.notes?.[id];
  const marks = Object.entries(state.marks ?? {}).filter(([, at]) => at === id).map(([m]) => m).join(' ');
  return (
    <g className={`dot ${look}${k >= 0 ? ' picked' : ''}${onTap ? ' tap' : ''}`} data-id={id} {...tap}>
      <rect x={x - w / 2} y={y - HIGH / 2} width={w} height={HIGH} rx={HIGH / 2} />
      <text x={x} y={y + 5}>{label}</text>
      {note !== undefined && <text className="note" x={x + w / 2 + 3} y={y - HIGH / 2 + 5}>{note}</text>}
      {marks && <text className="note mark" x={x} y={y + HIGH / 2 + 14}>{marks}</text>}
      {k >= 0 && <><circle className="pick" cx={x - w / 2 + 3} cy={y - HIGH / 2 + 3} r="10" /><text className="pick" x={x - w / 2 + 3} y={y - HIGH / 2 + 7}>{k + 1}</text></>}
    </g>
  );
}

const GAP = 12;
interface Spot { node: TreeNode; x: number; y: number; from?: Spot }

/** Every node over the middle of its children; a missing child keeps its side free. */
function placeTree(t: TreeNode): { spots: Spot[]; width: number; height: number } {
  const label = (n: TreeNode) => n.t ?? n.id;
  const size = (n: TreeNode | null): number => (n === null ? 22 : Math.max(widthOf(label(n)) + GAP, (n.kids ?? []).reduce((s, k) => s + size(k), 0)));
  const spots: Spot[] = [];
  const put = (n: TreeNode, left: number, depth: number, from?: Spot) => {
    const all = size(n);
    const kids = n.kids ?? [];
    const spot: Spot = { node: n, x: left + all / 2, y: 26 + depth * 72, from };
    spots.push(spot);
    let x = left + (all - kids.reduce((s, k) => s + size(k), 0)) / 2;
    const first = spots.length;
    for (const k of kids) {
      if (k) put(k, x, depth + 1, spot);
      x += size(k);
    }
    const mine = spots.slice(first).filter((s) => s.from === spot);
    if (mine.length === kids.length && kids.length > 1) spot.x = (mine[0]!.x + mine.at(-1)!.x) / 2;
  };
  put(t, 0, 0);
  return { spots, width: size(t), height: Math.max(...spots.map((s) => s.y)) + 36 };
}

function Tree({ tree, ...rest }: Inner & { tree: TreeNode }) {
  const { spots, width, height } = placeTree(tree);
  const w = Math.max(width, 260);
  const dx = (w - width) / 2;
  const { state } = rest;
  return (
    <svg className="board-svg" viewBox={`${-dx - 6} 0 ${w + 24} ${height}`} style={{ maxWidth: Math.max(w * 1.15, 300) }} role="group" aria-label="A tree">
      {spots.map((s) => s.from && (
        <g key={s.node.id}>
          <line className={state.lines?.some((l) => l === `${s.from!.node.id}-${s.node.id}`) ? 'on' : ''} x1={s.from.x} y1={s.from.y + HIGH / 2} x2={s.x} y2={s.y - HIGH / 2} />
          {s.node.on && <text className="note on-line" x={(s.from.x + s.x) / 2} y={(s.from.y + s.y) / 2 + 4}>{s.node.on}</text>}
        </g>
      ))}
      {spots.map((s) => <Dot key={s.node.id} id={s.node.id} label={s.node.t ?? s.node.id} x={s.x} y={s.y} {...rest} />)}
    </svg>
  );
}

function Graph({ graph, ...rest }: Inner & { graph: GraphDef }) {
  const ids = Object.keys(graph.at);
  const xs = Object.values(graph.at).map(([x]) => x);
  const ys = Object.values(graph.at).map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const wide = Math.max(...ids.map(widthOf));
  const [stepX, stepY] = [Math.max(84, wide * 0.8 + 26), 78];
  const at = (id: string) => ({ x: (graph.at[id]![0] - left) * stepX + wide / 2 + 14, y: (graph.at[id]![1] - top) * stepY + 34 });
  const width = (Math.max(...xs) - left) * stepX + wide + 40;
  const height = (Math.max(...ys) - top) * stepY + 72;
  const on = (x: string, y: string) => rest.state.lines?.some((l) => l === `${x}-${y}` || (!graph.arrows && l === `${y}-${x}`));
  const both = new Set(graph.links.map(([x, y]) => `${x}-${y}`));
  return (
    <svg className="board-svg" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: Math.max(width * 1.15, 300) }} role="group" aria-label={`A graph: ${graph.links.map(([x, y, w]) => `${x} ${graph.arrows ? 'to' : 'and'} ${y}${w ? ` (${w})` : ''}`).join(', ')}.`}>
      <defs>
        <marker id="board-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" /></marker>
        <marker id="board-tip-on" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path className="on" d="M0 0 L8 4 L0 8 z" /></marker>
      </defs>
      {graph.links.map(([x, y, w]) => {
        const [a, b] = [at(x), at(y)];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const len = Math.hypot(dx, dy) || 1;
        // Stop at the edge of each box; two arrows between the same dots run side by side.
        const edge = (id: string) => rimOf(widthOf(id), Math.abs(dx) / len, Math.abs(dy) / len) + 2;
        const side = graph.arrows && both.has(`${y}-${x}`) ? 7 : 0;
        const [ox, oy] = [(-dy / len) * side, (dx / len) * side];
        const [p, q] = [edge(x), edge(y)];
        const lit = on(x, y);
        const mid = { x: a.x + dx * 0.5 + ox * 2, y: a.y + dy * 0.5 + oy * 2 };
        return (
          <g key={`${x}-${y}`}>
            <line className={lit ? 'on' : ''} x1={a.x + (dx / len) * p + ox} y1={a.y + (dy / len) * p + oy} x2={b.x - (dx / len) * q + ox} y2={b.y - (dy / len) * q + oy} markerEnd={graph.arrows ? `url(#board-tip${lit ? '-on' : ''})` : undefined} />
            {w && <text className="note on-line" x={mid.x} y={mid.y + 4}>{w}</text>}
          </g>
        );
      })}
      {ids.map((id) => <Dot key={id} id={id} label={id} {...at(id)} {...rest} />)}
    </svg>
  );
}
