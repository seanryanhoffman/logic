import type { Machine } from './machine';

/** A machine as it's drawn: states in columns, by how many arrows they are from the start. */
export interface Spot { name: string; x: number; y: number; r: number }
export interface Line { from: string; to: string; /** The arrow's shape as an SVG path, ending at the edge of its state. */ d: string; labels: string[]; x: number; y: number; arrows: number[] }
export interface Picture { spots: Spot[]; lines: Line[]; width: number; height: number; /** Where the arrow into the start begins. */ entry: [number, number, number, number] }

type Point = [number, number];
const GAP = 88;
const ROW = 82;
const TEXT = 13;
const LINE = 15;

export const nameWidth = (s: string) => [...s].length * 8.2;

/** `least` is the smallest circle to draw, for when more than the name goes into it. */
export function picture(m: Machine, label: (i: number) => string, least = 19): Picture {
  const cols = columns(m);
  let best = drawn(m, label, cols, least);
  // Swap neighbours within a column as long as that makes a clearer drawing.
  for (let tries = 0, better = m.arrows.length < 25; better && tries < 24;) {
    better = false;
    for (const col of cols) for (let i = 1; i < col.length && tries < 24; i++) {
      if (best.cost < 60) return best.picture;
      const swap = () => { [col[i - 1], col[i]] = [col[i]!, col[i - 1]!]; };
      swap();
      tries++;
      const next = drawn(m, label, cols, least);
      if (next.cost < best.cost - 5) { best = next; better = true; } else swap();
    }
  }
  return best.picture;
}

/** The states in columns; within a column, near the states that each is joined to. */
function columns(m: Machine): string[][] {
  const depth = new Map([[m.start, 0]]);
  for (const [s, d] of depth) for (const a of m.arrows) if (a.from === s && !depth.has(a.to)) depth.set(a.to, d + 1);
  const cols: string[][] = [];
  const last = Math.max(...depth.values());
  for (const s of m.states) (cols[depth.get(s) ?? last + 1] ??= []).push(s);
  const row = new Map<string, number>();
  const spread = (col: string[]) => col.forEach((s, i) => row.set(s, i - (col.length - 1) / 2));
  cols.forEach(spread);
  for (let round = 0; round < 6; round++) for (const col of cols) {
    const want = new Map(col.map((s) => { const near = m.arrows.flatMap((a) => (a.from === s && a.to !== s ? [a.to] : a.to === s && a.from !== s ? [a.from] : [])).filter((x) => !col.includes(x)); return [s, near.length ? near.reduce((n, x) => n + row.get(x)!, 0) / near.length : row.get(s)!]; }));
    col.sort((a, b) => want.get(a)! - want.get(b)!);
    spread(col);
  }
  return Array.from(cols, (c) => c ?? []);
}

function drawn(m: Machine, label: (i: number) => string, cols: string[][], least: number): { picture: Picture; cost: number } {
  const r = Math.max(least, ...m.states.map((s) => nameWidth(s) / 2 + 7));
  const row = new Map(cols.flatMap((col) => col.map((s, i) => [s, i - (col.length - 1) / 2] as const)));
  let total = 0;
  const pairs = new Map<string, { from: string; to: string; arrows: number[] }>();
  m.arrows.forEach((a, i) => { const k = `${a.from}\n${a.to}`; if (!pairs.has(k)) pairs.set(k, { from: a.from, to: a.to, arrows: [] }); pairs.get(k)!.arrows.push(i); });
  const stacked = m.arrows.some((a) => a.move || a.pop || a.push);
  const all = [...pairs.values()].map((p) => {
    const each = [...new Set(p.arrows.map(label))];
    const joined = each.join(', ');
    return { ...p, labels: stacked ? each : nameWidth(joined) < 60 ? [joined] : wrap(each) };
  });

  // Room between two columns for the widest words on an arrow from one to the next.
  const col = new Map(cols.flatMap((c, i) => c.map((s) => [s, i])));
  const widest = Math.max(0, ...all.filter((p) => Math.abs(col.get(p.from)! - col.get(p.to)!) === 1).flatMap((p) => p.labels.map(nameWidth)));
  const gap = Math.max(GAP, 2 * r + 46, 2 * r + widest + 22);
  const at = new Map<string, Point>();
  cols.forEach((col, i) => col.forEach((s) => at.set(s, [i * gap, row.get(s)! * Math.max(ROW, 2 * r + 40)])));

  type Box = [x0: number, y0: number, x1: number, y1: number];
  const boxes: Box[] = [];
  const used: Point[][] = [];
  const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const boxOf = (labels: string[], x: number, y: number): Box => { const w = Math.max(...labels.map(nameWidth)) / 2 + 2; const h = (labels.length * LINE) / 2 + 1; return [x - w, y - h, x + w, y + h]; };
  const inBox = (q: Point, o: Box) => q[0] > o[0] && q[0] < o[2] && q[1] > o[1] && q[1] < o[3];
  const lines: Line[] = [];
  // Straight ones between neighbours first; they have the least choice.
  all.sort((a, b) => { const len = (p: typeof a) => Math.hypot(at.get(p.from)![0] - at.get(p.to)![0], at.get(p.from)![1] - at.get(p.to)![1]) || 1e6; return len(a) - len(b); });
  for (const p of all) {
    const [a, b] = [at.get(p.from)!, at.get(p.to)!];
    let best: { cost: number; line: Line; pts: Point[]; box: Box } | null = null;
    const near = (q: Point, x: number, y: number, far: number) => (q[0] - x) ** 2 + (q[1] - y) ** 2 < far * far;
    /** What the curve itself costs, wherever its label goes. */
    const costOf = (curve: Point[]) => {
      let cost = 0;
      for (const [s, c] of at) {
        const own = s === p.from || s === p.to;
        // Its own states are touched at the ends, so there only the middle counts.
        const pts = own ? curve.slice(Math.ceil(curve.length * 0.3), Math.floor(curve.length * 0.7)) : curve;
        if ((p.from !== p.to || !own) && pts.some((q) => near(q, c[0], c[1], own ? r - 1 : r + 7))) cost += 300;
      }
      for (const o of boxes) if (curve.some((q) => inBox(q, o))) cost += 90;
      // Crossing is allowed but not liked; running along each other is worse.
      for (const u of used) for (const q of u) if (curve.some((c) => near(q, c[0], c[1], 5))) cost += 6;
      return cost;
    };
    const consider = (extra: number, curve: Point[], d: string, lx: number, ly: number) => {
      let cost = extra;
      if (best && cost >= best.cost) return;
      const box = boxOf(p.labels, lx, ly);
      for (const c of at.values()) if (near(c, Math.max(box[0], Math.min(c[0], box[2])), Math.max(box[1], Math.min(c[1], box[3])), r + 2)) cost += 200;
      for (const o of boxes) if (hits(o, box)) cost += 200;
      for (const u of used) if (u.some((q) => inBox(q, box))) cost += 60;
      if (!best || cost < best.cost) best = { cost, line: { from: p.from, to: p.to, d, labels: p.labels, x: lx, y: ly, arrows: p.arrows }, pts: curve, box };
    };
    if (p.from === p.to) {
      for (const [turn, extra] of [[-90, 0], [90, 12], [0, 40], [180, 45], [-45, 30], [45, 34], [-135, 36], [135, 40]] as const) {
        const [t, open] = [(turn * Math.PI) / 180, 0.42];
        const on = (angle: number, far: number): Point => [a[0] + far * Math.cos(t + angle), a[1] + far * Math.sin(t + angle)];
        const [s, c1, c2, e] = [on(-open, r), on(-open * 1.35, r + 38), on(open * 1.35, r + 38), on(open, r + 2)];
        const curve = sample((u) => cubic(s, c1, c2, e, u));
        const h = (p.labels.length * LINE) / 2 + 3;
        const w = Math.max(...p.labels.map(nameWidth)) / 2 + 4;
        const far = r + 25 + (Math.abs(Math.sin(t)) * h + Math.abs(Math.cos(t)) * w);
        const [lx, ly] = on(0, far);
        const entry = m.start === p.from && turn === 180 ? 300 : 0;
        consider(extra + entry + costOf(curve), curve, `M${fix(s)} C${fix(c1)} ${fix(c2)} ${fix(e)}`, lx, ly);
      }
    } else {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const len = Math.hypot(dx, dy);
      const [nx, ny] = [-dy / len, dx / len];
      const back = pairs.has(`${p.to}\n${p.from}`);
      const bends = back ? [18, 28, 42, 60, 80, 105, 135, -18, -42, -80] : [0, 24, -24, 42, -42, 62, -62, 85, -85, 110, -110, 140, -140];
      for (const bend of bends) {
        if (best && Math.abs(bend) * 0.8 >= (best as { cost: number }).cost) continue;
        const c: Point = [(a[0] + b[0]) / 2 + nx * bend * -1.6, (a[1] + b[1]) / 2 + ny * bend * -1.6];
        const quad = (u: number): Point => [(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1]];
        const [from, to] = [edge(quad, a, r, false), edge(quad, b, r + 2, true)];
        const curve = sample((u) => quad(from + (to - from) * u));
        const [s, e] = [quad(from), quad(to)];
        // The same curve between two of its points is again a quadratic one.
        const mid: Point = [2 * quad((from + to) / 2)[0] - (s[0] + e[0]) / 2, 2 * quad((from + to) / 2)[1] - (s[1] + e[1]) / 2];
        const w = Math.max(...p.labels.map(nameWidth)) / 2 + 3;
        const h = (p.labels.length * LINE) / 2 + 2;
        const own = costOf(curve);
        for (const side of bend > 0 ? [-1, 1] : bend < 0 ? [1, -1] : [ny > 0 || (ny === 0 && nx > 0) ? -1 : 1, ny > 0 || (ny === 0 && nx > 0) ? 1 : -1]) {
          const outer = bend === 0 ? 0 : (bend > 0) === (side < 0) ? 0 : 8;
          // In the middle of the arrow if there's room, or else nearer to one of its ends.
          for (const [u, away] of [[0.5, 0], [0.36, 9], [0.64, 9], [0.24, 16], [0.76, 16]] as const) {
            const [p0, p1, p2] = [curve[Math.round(u * 24) - 1]!, curve[Math.round(u * 24)]!, curve[Math.round(u * 24) + 1]!];
            const bit = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
            const [mx, my] = [-(p2[1] - p0[1]) / bit, (p2[0] - p0[0]) / bit];
            const off = Math.min(Math.abs(mx) > 0.01 ? w / Math.abs(mx) : 1e9, Math.abs(my) > 0.01 ? h / Math.abs(my) : 1e9);
            consider(own + Math.abs(bend) * 0.8 + outer + away + (bend === 0 && side > 0 ? 1 : 0), curve, `M${fix(s)} Q${fix(mid)} ${fix(e)}`, p1[0] + mx * side * off, p1[1] + my * side * off);
          }
        }
      }
    }
    total += best!.cost;
    lines.push(best!.line);
    boxes.push(best!.box);
    used.push(best!.pts);
  }

  // Everything into a frame that begins at 0.
  const s = at.get(m.start)!;
  const reach: Box[] = [...[...at.values()].map((c): Box => [c[0] - r - 2, c[1] - r - 2, c[0] + r + 2, c[1] + r + 2]), ...boxes, ...used.flat().map((q): Box => [q[0] - 2, q[1] - 2, q[0] + 2, q[1] + 2]), [s[0] - r - 26, s[1], s[0], s[1]]];
  const [x0, y0] = [Math.min(...reach.map((b) => b[0])) - 3, Math.min(...reach.map((b) => b[1])) - 3];
  const shift = (d: string) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => fix([Number(x) - x0, Number(y) - y0]));
  const done = {
    spots: m.states.map((name) => ({ name, x: at.get(name)![0] - x0, y: at.get(name)![1] - y0, r })),
    lines: lines.map((l) => ({ ...l, d: shift(l.d), x: l.x - x0, y: l.y - y0 })),
    width: Math.max(...reach.map((b) => b[2])) - x0 + 3,
    height: Math.max(...reach.map((b) => b[3])) - y0 + 3,
    entry: [s[0] - r - 24 - x0, s[1] - y0, s[0] - r - 2 - x0, s[1] - y0] as Picture['entry'],
  };
  return { picture: done, cost: total };
}

export const LABEL_SIZE = TEXT;
export const LABEL_LINE = LINE;
const fix = (p: Point) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`;
const sample = (f: (u: number) => Point): Point[] => Array.from({ length: 25 }, (_, i) => f(i / 24));
const cubic = (a: Point, b: Point, c: Point, d: Point, u: number): Point => [0, 1].map((k) => (1 - u) ** 3 * a[k]! + 3 * u * (1 - u) ** 2 * b[k]! + 3 * u * u * (1 - u) * c[k]! + u ** 3 * d[k]!) as Point;
/** Where a curve leaves, or enters, the circle around a state. */
function edge(f: (u: number) => Point, c: Point, r: number, end: boolean): number {
  let [lo, hi] = end ? [0.5, 1] : [0, 0.5];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const inside = Math.hypot(f(mid)[0] - c[0], f(mid)[1] - c[1]) < r;
    if (inside === end) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}
const wrap = (each: string[]): string[] => {
  const rows = [''];
  for (const e of each) { if (rows.at(-1) && nameWidth(`${rows.at(-1)}, ${e}`) > 60) { rows[rows.length - 1] += ','; rows.push(e); } else rows[rows.length - 1] += rows.at(-1) ? `, ${e}` : e; }
  return rows;
};
