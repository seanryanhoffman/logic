// Parse trees as the generated parsers give them: a node is [label, ...children] or, for a group in
// the grammar without a name, just [...children]. A leaf's text is a string.

export type Tree = string | Tree[];

export const labelOf = (n: Tree): string => (Array.isArray(n) && typeof n[0] === 'string' ? n[0] : '');

export function childrenOf(n: Tree): Tree[] {
  if (!Array.isArray(n)) return [];
  return typeof n[0] === 'string' ? n.slice(1) : n;
}

/** A node's children with the grammar's nameless groups opened up. */
export function parts(n: Tree): Tree[] {
  return childrenOf(n).flatMap((c) => (Array.isArray(c) && !labelOf(c) ? parts(c) : [c]));
}

/** The text a node covers, spaces included. */
export const textOf = (n: Tree): string => (typeof n === 'string' ? n : childrenOf(n).map(textOf).join(''));

/** The nearest nodes below (or at) `n` that pass the test, not looking inside one that does or that `stop` rules out. */
export function findAll(n: Tree, test: (label: string) => boolean, stop?: (label: string) => boolean): Tree[] {
  if (typeof n === 'string') return [];
  const l = labelOf(n);
  if (l && test(l)) return [n];
  if (l && stop?.(l)) return [];
  return childrenOf(n).flatMap((c) => findAll(c, test, stop));
}
