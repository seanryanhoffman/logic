import type { Circuit } from './hdl';

/** A chip as it's drawn: parts in columns, from the inputs on the left to the outputs on the right. */
export interface Node { id: string; kind: 'in' | 'out' | 'part' | 'num'; label: string; x: number; y: number; w: number; h: number; pins: string[]; gives: string[]; /** Index of the part. */ part?: number; copies?: number }
export interface Edge { from: string; fromPin: number; to: string; toPin: number; points: [number, number][]; back: boolean; /** The wires it stands for. */ nets: number[]; label?: string }
export interface Drawing { nodes: Node[]; edges: Edge[]; width: number; height: number }

export const SHAPED = ['Not', 'And', 'Or', 'Xor', 'Nand', 'Nor'];
const GAP_X = 46;
const GAP_Y = 16;
const wide = (p: { name: string; width: number }) => 30 + 7.5 * p.name.length + (p.width > 1 ? 36 : 0);

export function layout(c: Circuit): Drawing {
  const nodes = new Map<string, Node>();
  const { opened } = c;
  const add = (n: Omit<Node, 'x' | 'y'>) => nodes.set(n.id, { ...n, x: 0, y: 0 });
  c.ins.forEach((p) => add({ id: `in:${p.name}`, kind: 'in', label: p.name, w: wide(p), h: 28, pins: [], gives: [p.name] }));
  c.parts.forEach((p, i) => {
    const small = SHAPED.includes(p.chip);
    const head = p.chip.length * 8 + 34;
    add({ id: `p${i}`, kind: 'part', label: p.chip, part: i, copies: p.copies, w: small ? 52 : Math.max(60, head), h: small ? 38 : Math.max(38, 14 + 15 * Math.max(p.args.length, p.outs.length)), pins: p.args.map(() => ''), gives: p.outs.map(() => '') });
  });
  c.outs.forEach((p) => add({ id: `out:${p.name}`, kind: 'out', label: p.name, w: wide(p), h: 28, pins: [p.name], gives: [] }));

  type Src = { id: string; pin: number };
  let numbers = 0;
  /** Everything that some wires of a signal come from. */
  const sources = (b: (typeof opened.drives)[number]['by'], depth = 0): Src[] => {
    if ('num' in b) { const id = `n${numbers++}`; add({ id, kind: 'num', label: String(b.num), w: 16 + 8 * String(b.num).length, h: 24, pins: [], gives: [''] }); return [{ id, pin: 0 }]; }
    if ('part' in b) return [{ id: `p${b.part}`, pin: b.out }];
    if (c.ins.some((p) => p.name === b.signal)) return [{ id: `in:${b.signal}`, pin: 0 }];
    if (depth > 40) return [];
    const out: Src[] = [];
    for (const d of opened.drives) if (d.signal === b.signal && d.from < b.from + b.width && b.from < d.from + d.width) out.push(...sources(d.by, depth + 1));
    return out;
  };
  const raw: { from: Src; to: string; pin: number }[] = [];
  const link = (from: Src[], to: string, pin: number) => {
    for (const f of from) if (!raw.some((r) => r.from.id === f.id && r.from.pin === f.pin && r.to === to && r.pin === pin)) raw.push({ from: f, to, pin });
  };
  c.parts.forEach((p, i) => p.args.forEach((a, k) => link(sources(a), `p${i}`, k)));
  c.outs.forEach((p) => link(sources({ signal: p.name, from: 0, width: p.width }), `out:${p.name}`, 0));

  // Columns: each part to the right of everything it needs. A wire that closes a circle runs back underneath.
  const into = new Map<string, typeof raw>();
  raw.forEach((r) => into.set(r.to, [...(into.get(r.to) ?? []), r]));
  const back = new Set<(typeof raw)[number]>();
  const layer = new Map<string, number>();
  const open = new Set<string>();
  const visit = (id: string): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    open.add(id);
    let at = 0;
    for (const r of into.get(id) ?? []) {
      if (open.has(r.from.id)) { back.add(r); continue; }
      at = Math.max(at, visit(r.from.id) + 1);
    }
    open.delete(id);
    layer.set(id, at);
    return at;
  };
  c.outs.forEach((p) => visit(`out:${p.name}`));
  [...nodes.keys()].forEach(visit);
  const last = Math.max(1, ...layer.values());
  c.outs.forEach((p) => layer.set(`out:${p.name}`, last));
  for (const [id, n] of nodes) if (n.kind === 'num') layer.set(id, Math.max(0, Math.min(...raw.filter((r) => r.from.id === id).map((r) => layer.get(r.to)!)) - 1));

  // Long wires pass through a place of their own in every column between.
  const cols: string[][] = Array.from({ length: last + 1 }, () => []);
  for (const [id, l] of layer) cols[l]!.push(id);
  const passes = new Map<string, { x: number; y: number }>();
  const chains = raw.map((r) => {
    if (back.has(r)) return [];
    const chain: string[] = [];
    for (let l = layer.get(r.from.id)! + 1; l < layer.get(r.to)!; l++) {
      const id = `via:${r.from.id}:${r.from.pin}:${l}`;
      if (!passes.has(id)) { passes.set(id, { x: 0, y: 0 }); cols[l]!.push(id); }
      chain.push(id);
    }
    return chain;
  });
  const near = new Map<string, { left: string[]; right: string[] }>();
  const tie = (a: string, b: string) => {
    for (const id of [a, b]) if (!near.has(id)) near.set(id, { left: [], right: [] });
    near.get(a)!.right.push(b);
    near.get(b)!.left.push(a);
  };
  raw.forEach((r, i) => { if (!back.has(r)) [r.from.id, ...chains[i]!, r.to].reduce((a, b) => (tie(a, b), b)); });
  const place = new Map<string, number>();
  cols.forEach((col) => col.forEach((id, i) => place.set(id, i)));
  for (let round = 0; round < 6; round++) {
    const side = round % 2 ? 'right' : 'left';
    for (const col of side === 'left' ? cols : [...cols].reverse()) {
      const want = (id: string) => { const ns = near.get(id)?.[side] ?? []; return ns.length ? ns.reduce((s, n) => s + place.get(n)!, 0) / ns.length : place.get(id)!; };
      const at = new Map(col.map((id) => [id, want(id)]));
      col.sort((a, b) => at.get(a)! - at.get(b)!);
      col.forEach((id, i) => place.set(id, i));
    }
  }
  // Heights: near the middle of what each is joined to, without overlapping.
  const high = (id: string) => nodes.get(id)?.h ?? 8;
  const y = new Map<string, number>();
  cols.forEach((col) => { let at = 0; for (const id of col) { y.set(id, at + high(id) / 2); at += high(id) + GAP_Y; } });
  for (let round = 0; round < 14; round++) {
    for (const col of round % 2 ? [...cols].reverse() : cols) {
      const goal = col.map((id) => { const n = near.get(id); const all = [...(n?.left ?? []), ...(n?.right ?? [])]; return all.length ? all.reduce((s, m) => s + y.get(m)!, 0) / all.length : y.get(id)!; });
      col.forEach((id, i) => y.set(id, goal[i]!));
      const room = (i: number) => (high(col[i - 1]!) + high(col[i]!)) / 2 + GAP_Y;
      for (let i = 1; i < col.length; i++) y.set(col[i]!, Math.max(y.get(col[i]!)!, y.get(col[i - 1]!)! + room(i)));
      const over = col.length ? (y.get(col[col.length - 1]!)! - goal[goal.length - 1]!) / 2 : 0;
      if (over > 0) col.forEach((id) => y.set(id, y.get(id)! - over));
    }
  }
  const top = Math.min(...[...y].map(([id, v]) => v - high(id) / 2));
  let x = 6;
  cols.forEach((col) => {
    const w = Math.max(...col.map((id) => nodes.get(id)?.w ?? 0));
    for (const id of col) {
      const n = nodes.get(id);
      const at = y.get(id)! - top + 6;
      if (n) { n.x = x + (n.kind === 'out' || n.kind === 'num' ? w - n.w : n.kind === 'in' ? 0 : (w - n.w) / 2); n.y = at - n.h / 2; } else Object.assign(passes.get(id)!, { x: x + w / 2, y: at });
    }
    x += w + GAP_X;
  });
  let bottom = Math.max(...[...nodes.values()].map((n) => n.y + n.h));
  const pinY = (n: Node, k: number, of: number) => n.y + (n.h * (k + 0.5)) / Math.max(1, of);
  const edges = raw.map((r, i): Edge => {
    const [a, b] = [nodes.get(r.from.id)!, nodes.get(r.to)!];
    const start: [number, number] = [a.x + a.w, pinY(a, r.from.pin, a.gives.length)];
    const end: [number, number] = [b.x, pinY(b, r.pin, b.pins.length)];
    const nets = a.kind === 'part' ? c.parts[a.part!]!.nets[r.from.pin]! : a.kind === 'in' ? c.ins.find((p) => p.name === a.label)!.nets : [];
    if (!back.has(r)) return { from: a.id, fromPin: r.from.pin, to: b.id, toPin: r.pin, back: false, nets, points: [start, ...chains[i]!.map((id) => [passes.get(id)!.x, passes.get(id)!.y] as [number, number]), end] };
    bottom += 12;
    return { from: a.id, fromPin: r.from.pin, to: b.id, toPin: r.pin, back: true, nets, points: [start, [start[0] + 14, start[1]], [start[0] + 14, bottom], [end[0] - 14, bottom], [end[0] - 14, end[1]], end] };
  });
  return { nodes: [...nodes.values()], edges, width: x - GAP_X + 6 + (back.size ? 14 : 0), height: bottom + 8 };
}
