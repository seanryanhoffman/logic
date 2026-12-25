import type { Entry, Language } from '../pack';

const V = '[aeiou]';
const C = '[bcdfgjklmnprstvxz]';
const SHORT = [new RegExp(`^${C}${V}${C}$`), new RegExp(`^${C}${C}${V}$`), new RegExp(`^${C}${V}'?${V}$`)];

const tables = new WeakMap<Language, Map<string, Entry>>();

/** Every short form (rafsi) to the word it stands for, plus each root's long forms. */
function rafsiTable(lang: Language): Map<string, Entry> {
  let t = tables.get(lang);
  if (t) return t;
  t = new Map();
  for (const e of lang.entries()) {
    if (e.type !== 'gismu' && e.type !== 'cmavo') continue;
    for (const r of e.rafsi ?? []) if (SHORT.some((p) => p.test(r))) t.set(r, e);
  }
  for (const e of lang.entries()) {
    if (e.type !== 'gismu') continue;
    t.set(e.word, e);
    t.set(`${e.word.slice(0, 4)}y`, e);
  }
  tables.set(lang, t);
  return t;
}

/** Splits a compound word into the words it's built from, or null if it doesn't split cleanly. */
export function splitLujvo(lang: Language, word: string): Entry[] | null {
  const table = rafsiTable(lang);
  const go = (rest: string, first: boolean): Entry[] | null => {
    if (!rest) return first ? null : [];
    for (const len of [5, 4, 3]) {
      const e = table.get(rest.slice(0, len));
      if (!e || rest.length < len) continue;
      const piece = rest.slice(0, len);
      const after = rest.slice(len);
      // A full five-letter root only ends a compound. A hyphen (y, or r or n after a vowel pair) may follow a short form.
      const isRoot = e.word === piece && len === 5;
      if (isRoot && after) continue;
      if (piece.endsWith('y') && !after) continue;
      const nexts = [after];
      if (after[0] === 'y') nexts.push(after.slice(1));
      if (first && /^[rn]/.test(after) && SHORT[2]!.test(piece)) nexts.push(after.slice(1));
      for (const n of nexts) {
        const tail = go(n, false);
        if (tail && (n || !first)) return [e, ...tail];
      }
    }
    return null;
  };
  const found = go(word.toLowerCase(), true);
  return found && found.length > 1 ? found : null;
}
