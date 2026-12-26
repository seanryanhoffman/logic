// Drawings of what an algorithm works on: a row of boxes, a tree, a graph, or a table. A lesson
// steps through states of one (`watch` blocks), and a `tap` card asks for the next things an
// algorithm would touch. Everything drawn is made by a Python program kept beside it (`by`), and the
// tests run that program again.

export interface TreeNode {
  /** Unique in the tree; also what's written in the node, unless `t` says otherwise. */
  id: string;
  t?: string;
  /** Left to right. In a two-way tree, null keeps the place of a missing child. */
  kids?: (TreeNode | null)[];
  /** Written on the branch down to this node. */
  on?: string;
}

export interface GraphDef {
  /** Where each dot goes, in columns and rows. */
  at: Record<string, [number, number]>;
  /** From, to, and what's written on the line. */
  links: ([string, string] | [string, string, string])[];
  arrows?: boolean;
}

export type Board =
  /** Boxes in a row, named by position: '0', '1', … */
  | { row: string[] }
  | { tree: TreeNode }
  | { graph: GraphDef }
  /** A table; its boxes are named 'row,column', counted from 0. The first row and column may be headings. */
  | { cells: string[][]; heads?: 'top' | 'left' | 'both' };

/** What changes from one step to the next. */
export interface BoardState {
  /** One sentence on what just happened. */
  say?: string;
  /** Being looked at now. */
  hot?: string[];
  /** Finished, found, or in its final place. */
  done?: string[];
  /** Ruled out. */
  off?: string[];
  /** Names pointing at boxes, such as low and high. */
  marks?: Record<string, string>;
  /** A small note at a dot or node, such as its distance. */
  notes?: Record<string, string>;
  /** Lines picked out, as 'a-b'. */
  lines?: string[];
  /** The contents now, where they change. */
  row?: string[];
  tree?: TreeNode;
  cells?: string[][];
  /** Lists kept beside the drawing: a stack, a queue. */
  side?: Record<string, string[]>;
}

export function treeIds(t: TreeNode): string[] {
  return [t.id, ...(t.kids ?? []).flatMap((k) => (k ? treeIds(k) : []))];
}

/** The names of everything that can be marked or tapped. */
export function idsOf(b: Board, s: BoardState = {}): string[] {
  if ('row' in b) return (s.row ?? b.row).map((_, i) => String(i));
  if ('tree' in b) return treeIds(s.tree ?? b.tree);
  if ('graph' in b) return Object.keys(b.graph.at);
  return (s.cells ?? b.cells).flatMap((r, i) => r.map((_, k) => `${i},${k}`));
}

const branches = (t: TreeNode): string[] => (t.kids ?? []).flatMap((k) => (k ? [`${t.id}-${k.id}`, ...branches(k)] : []));
const lineIds = (b: Board, s: BoardState): string[] => ('tree' in b ? branches(s.tree ?? b.tree) : 'graph' in b ? b.graph.links.flatMap(([x, y]) => (b.graph.arrows ? [`${x}-${y}`] : [`${x}-${y}`, `${y}-${x}`])) : []);

export function boardProblems(b: Board): string[] {
  if (!b || typeof b !== 'object') return ['needs a drawing'];
  if ('row' in b) return Array.isArray(b.row) && b.row.length > 0 && b.row.every((x) => typeof x === 'string') ? [] : ['a row needs boxes'];
  if ('tree' in b) {
    const ids = b.tree?.id ? treeIds(b.tree) : [];
    return !ids.length ? ['a tree needs nodes with ids'] : new Set(ids).size !== ids.length ? ['two nodes of the tree share an id'] : [];
  }
  if ('graph' in b) {
    const ids = Object.keys(b.graph?.at ?? {});
    const e = ids.length ? [] : ['a graph needs dots'];
    for (const [x, y] of b.graph?.links ?? []) if (!ids.includes(x) || !ids.includes(y)) e.push(`the line ${x}-${y} goes to a dot that isn’t there`);
    const spots = Object.values(b.graph?.at ?? {}).map(String);
    if (new Set(spots).size !== spots.length) e.push('two dots are in the same place');
    return e;
  }
  if ('cells' in b) return Array.isArray(b.cells) && b.cells.length > 0 && b.cells.every((r) => Array.isArray(r) && r.length === b.cells[0]!.length) ? [] : ['a table needs rows of the same length'];
  return ['needs a row, a tree, a graph or cells'];
}

export function stateProblems(b: Board, s: BoardState): string[] {
  const ids = new Set(idsOf(b, s));
  const named = [...(s.hot ?? []), ...(s.done ?? []), ...(s.off ?? []), ...Object.keys(s.notes ?? {})];
  // A mark may stand just past either end of a row, as `high` does when a search runs out.
  const marked = Object.values(s.marks ?? {}).filter((m) => !('row' in b && (m === '-1' || m === String(ids.size))));
  return [
    ...[...named, ...marked].filter((x) => !ids.has(x)).map((x) => `there’s no ${x} in the drawing`),
    ...(s.lines ?? []).filter((l) => !lineIds(b, s).includes(l)).map((l) => `there’s no line ${l}`),
  ];
}

/** How work can grow with the size n, slowest first. */
export const GROWTHS = ['1', 'log n', 'n', 'n log n', 'n²', 'n³', '2ⁿ'] as const;
export type Growth = (typeof GROWTHS)[number];

export const growthOf: Record<Growth, (n: number) => number> = {
  '1': () => 1, 'log n': (n) => Math.log2(n), n: (n) => n, 'n log n': (n) => n * Math.log2(n), 'n²': (n) => n * n, 'n³': (n) => n ** 3, '2ⁿ': (n) => 2 ** n,
};

/** The growth that fits measured steps best: the one whose ratio to them changes least over the larger sizes. */
export function fitGrowth(measured: readonly (readonly [number, number])[]): Growth {
  const late = measured.slice(-Math.max(2, Math.ceil(measured.length * 0.6)));
  const spread = (g: Growth) => {
    const r = late.map(([n, s]) => Math.log((s + 1) / growthOf[g](n)));
    return Math.max(...r) - Math.min(...r);
  };
  return [...GROWTHS].sort((a, b) => spread(a) - spread(b))[0]!;
}
