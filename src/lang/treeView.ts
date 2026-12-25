import type { Language } from './pack';
import { childrenOf, labelOf, textOf, type Tree } from './tree';
import type { Bit } from './lojban/view';

/**
 * The parse view for languages outside the Lojban family: the grammar's own rules, under the plain
 * names the pack gives them, with each word glossed. Rules without a name are passed over.
 */
export function treeView(lang: Language, tree: Tree): Bit[] {
  const { view } = lang.manifest;
  if (view.kind !== 'tree') throw new Error(`${lang.manifest.id} has its own view`);
  const walk = (n: Tree): Bit[] => {
    if (typeof n === 'string') return [];
    const l = labelOf(n);
    const label = view.labels[l];
    const text = textOf(n).trim();
    if (view.words.includes(l)) return [{ kind: 'bit', role: 'word', text, say: lang.gloss(text) ?? (/^[A-Z]/.test(text) ? `the name ${text}` : 'not in the dictionary'), inner: [] }];
    const inner = childrenOf(n).flatMap(walk);
    return label ? [{ kind: 'bit', role: label, text, say: '', inner }] : inner;
  };
  return walk(tree);
}
