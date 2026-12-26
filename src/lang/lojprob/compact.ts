import type { Tree } from '../tree';

// Cuts a full parse tree down to its words and the four phrase names that matter (BRIDI, SELBRI,
// SUMTI, PRENEX), as ilmentufa's camxes_postproc.js does in its "CN" mode (MIT licence, see
// packs/lojban/LICENSE.ilmentufa). Lojprob's sentences are recorded with their trees in this form,
// so the tests can prove that this app reads every one the same way.

export type Compact = string | Compact[];

const NAMES: Record<string, string> = { cmevla: 'C', gismu: 'G', lujvo: 'L', fuhivla: 'Z', prenex: 'PRENEX', sentence: 'BRIDI', selbri: 'SELBRI', sumti: 'SUMTI' };
const WORDS = new Set(['cmevla', 'gismu', 'lujvo', 'fuhivla', 'ga_clause', 'gu_clause']);
const PHRASES = new Set(['prenex', 'sentence', 'selbri', 'sumti']);
const WORD_CLASS = /^[IUBCDFGJKLMNPRSTVXZ]?([AEIOUY]|(AI|EI|OI|AU))(h([AEIOUY]|(AI|EI|OI|AU)))*$/;

const joined = (n: Tree): string => (typeof n === 'string' ? n : n.slice(typeof n[0] === 'string' ? 1 : 0).map(joined).join(''));

export function compact(n: Tree): Compact | null {
  if (typeof n === 'string') return n;
  if (!n.length) return null;
  const name = typeof n[0] === 'string' ? n[0] : '';
  const isClass = WORD_CLASS.test(name);
  if (name === 'spaces' || name === 'initial_spaces' || (isClass && n.length === 1)) return null;
  if (isClass || WORDS.has(name)) return `${NAMES[name] ?? name}${joined(n) && ':'}${joined(n)}`;
  const kids = n.slice(name ? 1 : 0).flatMap((c) => {
    const k = compact(c);
    return k === null ? [] : [k];
  });
  if (!PHRASES.has(name)) return kids.length === 0 ? null : kids.length === 1 ? kids[0]! : kids;
  const label = NAMES[name]!;
  return kids.length === 1 && typeof kids[0] === 'string' ? (kids[0].includes(':') ? [`${label}:`, kids[0]] : `${label}:${kids[0]}`) : [label, ...kids];
}

/** The tree written with brackets, exactly as the Lojprob repository records it (`expect_tree`). */
export function brackets(tree: Tree): string {
  const s = JSON.stringify(compact(tree) ?? []).replace(/"/g, '').replace(/\[([a-zA-Z0-9_-]+),\[/g, '[$1: [').replace(/,/g, ' ');
  const small = (n: number) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]!);
  let floor = 0;
  return s.replace(/[[\]]/g, (c) => {
    if (c === ']') floor--;
    const n = floor % 4;
    const num = floor && !n ? small(floor / 4) : '';
    if (c === '[') floor++;
    return c === '[' ? '([{<'[n]! + num : num + ')]}>'[n]!;
  });
}
