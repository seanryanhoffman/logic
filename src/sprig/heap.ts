// Memory as a picture: things that hold on to other things, and names of the program that hold on to some of them.

export interface Thing { id: string; /** What it holds on to. */ holds: string[] }
export interface Heap { roots: { name: string; to: string | null }[]; things: Thing[] }

/** Everything the program can still get at. */
export function reached(h: Heap): Set<string> {
  const seen = new Set<string>();
  const todo = h.roots.flatMap((r) => (r.to ? [r.to] : []));
  while (todo.length) {
    const x = todo.pop()!;
    if (seen.has(x)) continue;
    seen.add(x);
    todo.push(...(h.things.find((t) => t.id === x)?.holds ?? []));
  }
  return seen;
}
/** What a collector that marks and sweeps throws away. */
export const swept = (h: Heap): string[] => { const s = reached(h); return h.things.map((t) => t.id).filter((x) => !s.has(x)); };
/** How many hold on to each thing. */
export function counts(h: Heap): Map<string, number> {
  const n = new Map(h.things.map((t) => [t.id, 0]));
  for (const x of [...h.roots.flatMap((r) => (r.to ? [r.to] : [])), ...h.things.flatMap((t) => t.holds)]) n.set(x, (n.get(x) ?? 0) + 1);
  return n;
}
/** What counting frees when some names let go: whatever drops to nought, and what only that held on to. Circles stay. */
export function freed(h: Heap, dropped: readonly string[]): string[] {
  const n = counts(h);
  const out: string[] = [];
  const less = (x: string) => {
    n.set(x, n.get(x)! - 1);
    if (n.get(x) !== 0) return;
    out.push(x);
    h.things.find((t) => t.id === x)!.holds.forEach(less);
  };
  for (const r of h.roots) if (dropped.includes(r.name) && r.to) less(r.to);
  return h.things.map((t) => t.id).filter((x) => out.includes(x));
}
/** The order in which a collector that moves things finds them: first what the names hold, then what those hold, and so on. */
export function moved(h: Heap): string[] {
  const out: string[] = [];
  const add = (x: string | null) => { if (x && !out.includes(x)) out.push(x); };
  h.roots.forEach((r) => add(r.to));
  for (let i = 0; i < out.length; i++) h.things.find((t) => t.id === out[i])!.holds.forEach(add);
  return out;
}
/** Things nobody gets at any more but that hold on to each other. */
export function lost(h: Heap): string[] {
  const dead = swept(h);
  const inside = (x: string, seen: Set<string>): boolean => h.things.find((t) => t.id === x)!.holds.some((y) => y === [...seen][0] || (!seen.has(y) && inside(y, new Set([...seen, y]))));
  return dead.filter((x) => inside(x, new Set([x])));
}
