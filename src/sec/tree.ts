// Attack trees for Course 18: a goal at the top, and under it the ways to get there. A line's place says what it
// belongs to; `any` needs one of its parts, `all` needs every one of them, and a leaf says what it costs the attacker.
//
//   read her mail: any
//     guess the password: 200
//     from her laptop: all
//       get into the flat: 300
//       unlock the laptop: 150

export interface Node { name: string; kind: 'any' | 'all' | 'leaf'; cost: number; parts: Node[]; line: number }
export interface Measure { name: string; cost: number; /** What the named steps cost the attacker then; `null` when they're no longer possible. */ makes: Record<string, number | null> }

export function readTree(text: string): { tree: Node | null; errors: { line: number; message: string }[] } {
  const errors: { line: number; message: string }[] = [], open: { depth: number; node: Node }[] = [];
  let tree: Node | null = null;
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    const line = i + 1, depth = /^ */.exec(raw)![0].length, m = /^(.+):\s*(any|all|\d+)$/.exec(raw.trim());
    if (!m) { errors.push({ line, message: 'A line is a name, a colon, and `any`, `all` or a number.' }); return; }
    const node: Node = { name: m[1]!.trim(), kind: m[2] === 'any' || m[2] === 'all' ? m[2] : 'leaf', cost: /^\d/.test(m[2]!) ? Number(m[2]) : 0, parts: [], line };
    while (open.length && open.at(-1)!.depth >= depth) open.pop();
    const above = open.at(-1)?.node;
    if (!above) { if (tree) errors.push({ line, message: 'There’s only one goal at the top. Set this line further in.' }); else tree = node; }
    else if (above.kind === 'leaf') errors.push({ line, message: `“${above.name}” has a price, so it can’t have parts. Write \`any\` or \`all\` there.` });
    else above.parts.push(node);
    open.push({ depth, node });
  });
  const look = (n: Node): void => { if (n.kind !== 'leaf' && !n.parts.length) errors.push({ line: n.line, message: `“${n.name}” needs lines under it.` }); n.parts.forEach(look); };
  if (tree) look(tree); else if (!errors.length) errors.push({ line: 1, message: 'Begin with the attacker’s goal, such as `read her mail: any`.' });
  return { tree, errors };
}
export const leaves = (n: Node): Node[] => (n.kind === 'leaf' ? [n] : n.parts.flatMap(leaves));
export function priceOf(n: Node, taken: readonly Measure[]): number {
  let c: number = n.cost;
  // Two measures against the same step don't add up: the stronger one counts.
  for (const m of taken) if (n.name in m.makes) c = Math.max(c, m.makes[n.name] ?? Infinity);
  return c;
}
/** The cheapest way to the goal: what it costs and which steps it takes. */
export function cheapest(n: Node, taken: readonly Measure[] = []): { cost: number; steps: Node[] } {
  if (n.kind === 'leaf') return { cost: priceOf(n, taken), steps: [n] };
  const parts = n.parts.map((p) => cheapest(p, taken));
  return n.kind === 'any' ? parts.reduce((a, b) => (b.cost < a.cost ? b : a)) : { cost: parts.reduce((a, b) => a + b.cost, 0), steps: parts.flatMap((p) => p.steps) };
}
export const spent = (m: readonly Measure[]) => m.reduce((n, x) => n + x.cost, 0);
/** The cheapest set of measures after which every attack costs at least `atLeast`. */
export function best(tree: Node, all: readonly Measure[], atLeast: number): Measure[] | null {
  let found: Measure[] | null = null;
  for (let bits = 0; bits < 2 ** all.length; bits++) {
    const some = all.filter((_, i) => bits & (1 << i));
    if ((!found || spent(some) < spent(found)) && cheapest(tree, some).cost >= atLeast) found = some;
  }
  return found;
}
