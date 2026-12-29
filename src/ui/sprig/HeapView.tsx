import { useMemo } from 'react';
import { counts, reached, type Heap } from '../../sprig/heap';

const W = 46, H = 34, COL = 82, ROW = 58, PAD = 10;
/** Names on the left; each thing as far right as it's away from them; what nobody gets at stands below. */
export function placeHeap(h: Heap): { at: Map<string, [number, number]>; roots: Map<string, [number, number]>; width: number; height: number } {
  const live = reached(h);
  const col = new Map<string, number>();
  let layer = [...new Set(h.roots.flatMap((r) => (r.to ? [r.to] : [])))];
  for (let c = 1; layer.length; c++) {
    for (const x of layer) col.set(x, c);
    layer = [...new Set(layer.flatMap((x) => h.things.find((t) => t.id === x)!.holds))].filter((x) => !col.has(x));
  }
  const at = new Map<string, [number, number]>();
  const roots = new Map(h.roots.map((r, i): [string, [number, number]] => [r.name, [0, i]]));
  const rows = new Map<number, number>();
  // Things stand near the row of what holds on to them.
  for (const t of [...h.things].filter((x) => live.has(x.id)).sort((a, b) => col.get(a.id)! - col.get(b.id)!)) {
    const c = col.get(t.id)!;
    const from = c === 1 ? h.roots.findIndex((r) => r.to === t.id) : at.get(h.things.find((x) => x.holds.includes(t.id) && col.get(x.id) === c - 1)!.id)![1];
    const r = Math.max(rows.get(c) ?? 0, from);
    rows.set(c, r + 1);
    at.set(t.id, [c, r]);
  }
  const deep = Math.max(h.roots.length, ...rows.values());
  const dead = h.things.filter((t) => !live.has(t.id));
  const wide = Math.max(3, ...[...at.values()].map(([c]) => c));
  dead.forEach((t, i) => at.set(t.id, [i % wide + (dead.length > 1 || wide > 3 ? 0.5 : 1), deep + 0.25 + Math.floor(i / wide)]));
  const xs = [...at.values(), ...roots.values()];
  return { at, roots, width: PAD * 2 + W + 6 + COL * Math.max(...xs.map((p) => p[0])), height: PAD * 2 + H + ROW * Math.max(...xs.map((p) => p[1])) };
}

/** Memory drawn: who holds on to what. Things can be tapped. */
export function HeapView({ heap, picked = [], right, onPick, count, order }: { heap: Heap; picked?: readonly string[]; right?: readonly string[]; onPick?: (id: string) => void; /** Show how many hold on to each. */ count?: boolean; /** Picks are numbered. */ order?: boolean }) {
  const p = useMemo(() => placeHeap(heap), [heap]);
  const n = useMemo(() => counts(heap), [heap]);
  const mid = ([c, r]: [number, number]): [number, number] => [PAD + W / 2 + c * COL, PAD + H / 2 + r * ROW];
  const edge = (a: [number, number], b: [number, number], both: boolean): string => {
    const [[x1, y1], [x2, y2]] = [mid(a), mid(b)];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    const out = (extra: number) => Math.min(Math.abs(ux) > 0.01 ? (W / 2 + extra) / Math.abs(ux) : Infinity, Math.abs(uy) > 0.01 ? (H / 2 + extra) / Math.abs(uy) : Infinity);
    // Two arrows between the same things, and arrows along a row past other things, are bent.
    const hits = (bend: number) => [...p.at.values()].some((q) => q !== b && q !== a && (() => { const [x, y] = mid(q); for (let i = 1; i < 20; i++) { const t = i / 20; const off = 2 * t * (1 - t) * bend; if (Math.abs(x1 + ux * len * t - uy * off - x) < W / 2 + 3 && Math.abs(y1 + uy * len * t + ux * off - y) < H / 2 + 3) return true; } return false; })());
    const past = hits(0);
    const bend = past ? ([34, -34, 60, -60].find((x) => !hits(x)) ?? 34) : both ? 12 : 0;
    const [s, e] = [out(0), out(7)];
    const [sx, sy, ex, ey] = [x1 + ux * s - uy * bend * 0.4, y1 + uy * s + ux * bend * 0.4, x2 - ux * e - uy * bend * 0.4, y2 - uy * e + ux * bend * 0.4];
    return bend ? `M ${sx} ${sy} Q ${(sx + ex) / 2 - uy * bend} ${(sy + ey) / 2 + ux * bend} ${ex} ${ey}` : `M ${sx} ${sy} L ${ex} ${ey}`;
  };
  return (
    <div className="chip-scroll">
      <svg className="heap-svg" style={{ width: p.width, minWidth: Math.round(p.width * 0.85) }} viewBox={`0 0 ${p.width} ${p.height}`} role="group" aria-label="Memory" data-testid="heap">
        <defs><marker id="heap-tip" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" /></marker></defs>
        {heap.roots.map((r) => r.to && <path key={r.name} className="edge" markerEnd="url(#heap-tip)" d={edge(p.roots.get(r.name)!, p.at.get(r.to)!, false)} />)}
        {heap.things.flatMap((t) => t.holds.map((x, i) => (x === t.id
          ? <path key={`${t.id}.${i}`} className="edge" markerEnd="url(#heap-tip)" d={(() => { const [cx, cy] = mid(p.at.get(t.id)!); return `M ${cx + 6} ${cy - H / 2} c 4 -16 22 -16 ${W / 2 + 2} ${H / 2 - 5}`; })()} />
          : <path key={`${t.id}.${i}`} className="edge" markerEnd="url(#heap-tip)" d={edge(p.at.get(t.id)!, p.at.get(x)!, heap.things.find((y) => y.id === x)!.holds.includes(t.id))} />)))}
        {heap.roots.map((r) => { const [x, y] = mid(p.roots.get(r.name)!); return <g key={r.name} className="root"><text x={x} y={y + 5}>{r.name}</text>{!r.to && <text className="none" x={x + 30} y={y + 5}>–</text>}</g>; })}
        {heap.things.map((t) => {
          const [x, y] = mid(p.at.get(t.id)!);
          const k = picked.indexOf(t.id);
          const state = right ? (right.includes(t.id) ? ' right' : k >= 0 ? ' wrong' : ' dim') : k >= 0 ? ' on' : '';
          const no = right && order ? right.indexOf(t.id) : k;
          const tap = onPick && !right ? () => onPick(t.id) : undefined;
          return (
            <g key={t.id} className={`thing${state}`} data-thing={t.id} role={tap ? 'button' : undefined} tabIndex={tap ? 0 : undefined} aria-pressed={tap ? k >= 0 : undefined} aria-label={`${t.id}${count ? `, ${n.get(t.id)} hold on to it` : ''}`} onClick={tap} onKeyDown={tap && ((e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } })}>
              <rect x={x - W / 2} y={y - H / 2} width={W} height={H} rx={8} />
              <text x={x} y={y + 5}>{t.id}</text>
              {count && <text className="count" x={x + W / 2 - 7} y={y - H / 2 + 11}>{n.get(t.id)}</text>}
              {order && no >= 0 && <text className="count" x={x + W / 2 - 7} y={y - H / 2 + 11}>{no + 1}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
