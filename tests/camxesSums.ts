import type { Expr } from '../src/sprig/read';
import { readPack } from './packs';

// What camxes makes of the first number in a text, as brackets: `(* (+ 2 3) 4)`. Spati's reader has to group it alike.
// Asking only whether both accept a text isn't enough: both took `li va'a xy su'i pa`, and read different things.

type Node = string | Node[];
const { parser } = await readPack('packs/lojban');
const named = (n: Node | undefined): string | null => (Array.isArray(n) && typeof n[0] === 'string' && /^[A-Za-z]\w+$/.test(n[0]) ? n[0] : null);
/** The nearest nodes with names below this one. */
const below = (n: Node): Node[] => (Array.isArray(n) ? n.filter(Array.isArray).flatMap((k) => (named(k) ? [k] : below(k))) : []);
const find = (n: Node, name: string): Node | null => (named(n) === name ? n : Array.isArray(n) ? n.reduce<Node | null>((a, k) => a ?? find(k, name), null) : null);
/** The words below a node, one after another: `pa re` is `pare`. */
const words = (n: Node): string => (typeof n === 'string' ? (n.length === 1 ? n : '') : (typeof n[0] === 'string' && n.length > 1 && /^\w+$/.test(n[0]) ? n.slice(1) : n).map(words).join('')).replace(/[\s.,]+/g, '');

const DIGITS: Record<string, string> = { no: '0', pa: '1', re: '2', ci: '3', vo: '4', mu: '5', xa: '6', ze: '7', bi: '8', so: '9' };
const SIGN: Record<string, string> = { "su'i": '+', "vu'u": '-', "pi'i": '*', "na'udilcu": '/', "na'uvedilcu": '%', "va'a": 'neg' };
const lerfu = (w: string) => w.replace(/y'y/g, 'yhy');
function sign(n: Node): string {
  const w = words(n).replace(/te'u$/, '');
  return SIGN[w] ?? (w.startsWith("ma'o") ? lerfu(w.slice(4).replace(/boi$/, '')) : `?${w}`);
}
function sum(n: Node): string {
  switch (named(n)) {
    case 'mex': case 'mex_0': case 'mex_1': {
      const parts = below(n).filter((k) => /^(mex_\d|operator|BIhE_clause)$/.test(named(k)!));
      let left = sum(parts[0]!);
      for (let i = 1; i < parts.length; ) {
        if (named(parts[i]) === 'BIhE_clause') i++;
        left = `(${sign(parts[i]!)} ${left} ${sum(parts[i + 1]!)})`;
        i += 2;
      }
      return left;
    }
    case 'mex_2': return sum(below(n)[0]!);
    case 'mex_forethought': return `(${sign(find(n, 'operator')!)} ${below(find(n, 'fore_operands')!).filter((k) => named(k) === 'mex_2').map(sum).join(' ')})`;
    case 'operand': {
      const inside = below(find(n, 'operand_3')!).flatMap((k) => (named(k) === 'quantifier' ? below(k) : [k]));
      if (inside.some((k) => named(k) === 'VEI_clause')) return sum(inside.find((k) => named(k) === 'mex')!);
      const w = words(n).replace(/(boi|te'u)$/, '').replace(/ku$/, '');
      if (w === "mo'elobatke") return '(key)';
      const digits = w.replace(/^ni'u/, '');
      if (/^(no|pa|re|ci|vo|mu|xa|ze|bi|so)+$/.test(digits)) { const v = String(Number(digits.replace(/../g, (d) => DIGITS[d]!))); return w === digits ? v : `(neg ${v})`; }
      return lerfu(w);
    }
    default: return `?${named(n)}`;
  }
}
export function camxesSum(text: string): string {
  const tree = (parser as { parse: (t: string) => Node }).parse(text);
  const m = find(tree, 'mex');
  return m ? sum(m) : 'no number';
}
/** The same for a tree of Spati's reader. */
export const spatiSum = (e: Expr): string => (e.k === 'num' ? String(e.n) : e.k === 'name' ? e.name : e.k === 'un' ? `(neg ${spatiSum(e.a)})` : e.k === 'bin' ? `(${e.op} ${spatiSum(e.a)} ${spatiSum(e.b)})` : e.k === 'call' ? `(${[e.f, ...e.args.map(spatiSum)].join(' ')})` : '?');
