import { EMPTY, Slip } from './machine';

/**
 * Grammars whose rules replace one sign by others, wherever it stands:
 *
 *   S -> a S b | ε
 *
 * The signs are separated by spaces. What stands before an arrow somewhere is a kind; anything else is
 * a letter (or, in a grammar of sentences, a word). The first kind is the one to begin with.
 */
export interface Rule { from: string; to: string[]; line: number }
/** A kind that can begin with itself, directly or through others. */
export function leftRound(g: Grammar): string | undefined {
  const none = new Set<string>();
  for (let more = true; more;) {
    more = false;
    for (const r of g.rules) if (!none.has(r.from) && r.to.every((s) => none.has(s))) { none.add(r.from); more = true; }
  }
  const first = (kind: string) => g.rules.filter((r) => r.from === kind).flatMap((r) => {
    const end = r.to.findIndex((s) => !none.has(s));
    return r.to.slice(0, end < 0 ? undefined : end + 1).filter((s) => g.kinds.includes(s));
  });
  return g.kinds.find((k) => {
    const seen = new Set(first(k));
    for (const s of seen) first(s).forEach((x) => seen.add(x));
    return seen.has(k);
  });
}

export interface Grammar { start: string; kinds: string[]; rules: Rule[]; /** Its letters are whole words. */ words: boolean }

export function readGrammar(text: string, words = false): Grammar {
  const rows: { from: string; right: string; line: number }[] = [];
  text.split('\n').forEach((raw, i) => {
    const t = raw.replace(/#.*$/, '').replaceAll('→', '->').trim();
    if (!t) return;
    const [from, right, more] = t.split('->').map((s) => s.trim());
    if (right === undefined) {
      // A line that begins with `|` goes on with the rule above it.
      if (t.startsWith('|') && rows.length) { rows.at(-1)!.right += ` ${t}`; return; }
      throw new Slip('A rule needs an arrow, as in `S -> a S b | ε`.', i + 1);
    }
    if (more !== undefined) throw new Slip('Only one arrow in a rule.', i + 1);
    if (!from || /\s/.test(from)) throw new Slip('Before the arrow stands exactly one kind, such as `S`.', i + 1);
    if (from === EMPTY || from === '|') throw new Slip(`\`${from}\` can’t stand before the arrow.`, i + 1);
    rows.push({ from, right, line: i + 1 });
  });
  if (!rows.length) throw new Slip('There are no rules yet.');
  const kinds = [...new Set(rows.map((r) => r.from))];
  const rules = rows.flatMap((r) => r.right.split('|').map((option): Rule => {
    const signs = option.split(/\s+/).filter(Boolean).map((s) => (s === 'eps' ? EMPTY : s));
    if (!signs.length) throw new Slip('One of the choices is empty. For “nothing”, write `ε`.', r.line);
    if (signs.length > 1 && signs.includes(EMPTY)) throw new Slip('`ε` means “nothing”, so it stands alone.', r.line);
    // Without words, `ab` is the letter a and then the letter b.
    const to = signs[0] === EMPTY ? [] : signs.flatMap((s) => (kinds.includes(s) || words ? [s] : [...s]));
    const kind = !words && signs.find((s) => /^\p{Lu}/u.test(s) && !kinds.includes(s));
    if (kind) throw new Slip(`There’s no rule for \`${kind}\`.${[...kind].some((c) => kinds.includes(c)) ? ' Put spaces between the signs.' : ''}`, r.line);
    return { from: r.from, to, line: r.line };
  }));
  return { start: kinds[0]!, kinds, rules, words };
}

export const isKind = (g: Grammar, s: string) => g.kinds.includes(s);
export const splitWord = (g: Pick<Grammar, 'words'>, w: string): string[] => (g.words ? w.split(/\s+/).filter(Boolean) : [...w.replace(/\s/g, '')]);
export const showWord = (g: Pick<Grammar, 'words'>, w: string[]): string => (w.length ? w.join(g.words ? ' ' : '') : EMPTY);

/** Every word of the grammar with at most so many letters, by length. */
export function wordsUpTo(g: Grammar, most: number, limit = 60_000): Set<string>[] {
  const all = new Map(g.kinds.map((k) => [k, Array.from({ length: most + 1 }, () => new Set<string>())]));
  const glue = g.words ? ' ' : '';
  const size = (k: string, n: number) => all.get(k)![n]!.size;
  let total = 0;
  for (let n = 0; n <= most; n++) {
    for (let before = -1; before !== g.kinds.reduce((s, k) => s + size(k, n), 0);) {
      before = g.kinds.reduce((s, k) => s + size(k, n), 0);
      for (const r of g.rules) {
        // What the first signs of the rule can give, by length.
        let made: Set<string>[] = [new Set([''])];
        for (const sign of r.to) {
          const next: Set<string>[] = [];
          made.forEach((ws, len) => {
            if (!ws.size) return;
            const options = isKind(g, sign) ? all.get(sign)! : [undefined, new Set([sign])];
            options.forEach((o, m) => { if (o?.size && len + m <= n) for (const w of ws) for (const x of o) { (next[len + m] ??= new Set()).add(w && x ? w + glue + x : w + x); if (++total > 20_000_000) throw new Slip('This grammar gives too many words to try them all.'); } });
          });
          made = Array.from(next, (s) => s ?? new Set<string>());
        }
        for (const w of made[n] ?? []) all.get(r.from)![n]!.add(w);
      }
    }
    if (size(g.start, n) > limit) throw new Slip('This grammar gives too many words to try them all.');
  }
  return all.get(g.start)!;
}

export type Tree = { kind: string; kids: Tree[] } | string;

/** The trees for a word, at most `most`. Going round without reading isn't followed: `round` says that it's possible. */
export function trees(g: Grammar, word: string[], most = 3): { trees: Tree[]; round: boolean } {
  const least = shortest(g);
  const min = (signs: string[]) => signs.reduce((n, s) => n + (isKind(g, s) ? least.get(s)! : 1), 0);
  const known = new Map<string, Tree[]>();
  const open = new Set<string>();
  let round = false;
  const ofKind = (kind: string, from: number, to: number): Tree[] => {
    const key = `${kind} ${from} ${to}`;
    const k = known.get(key);
    if (k) return k;
    if (open.has(key)) { round = true; return []; }
    open.add(key);
    const out: Tree[] = [];
    for (const r of g.rules) if (r.from === kind && out.length < most) for (const kids of ofSigns(r.to, from, to)) { out.push({ kind, kids }); if (out.length >= most) break; }
    open.delete(key);
    known.set(key, out);
    return out;
  };
  const ofSigns = (signs: string[], from: number, to: number): Tree[][] => {
    if (!signs.length) return from === to ? [[]] : [];
    if (min(signs) > to - from) return [];
    const [first, ...rest] = signs;
    if (!isKind(g, first!)) return word[from] === first && from < to ? ofSigns(rest, from + 1, to).map((k) => [first!, ...k]) : [];
    const out: Tree[][] = [];
    const last = to - min(rest);
    for (let mid = rest.length ? from + least.get(first!)! : to; mid <= last && out.length < most; mid++) {
      const after = ofSigns(rest, mid, to);
      if (!after.length) continue;
      for (const a of ofKind(first!, from, mid)) for (const b of after) if (out.length < most) out.push([a, ...b]);
    }
    return out;
  };
  return { trees: ofKind(g.start, 0, word.length), round };
}

/** The length of the shortest word of each kind (infinite if it never ends). */
function shortest(g: Grammar): Map<string, number> {
  const n = new Map(g.kinds.map((k) => [k, Infinity]));
  for (let again = true; again;) {
    again = false;
    for (const r of g.rules) {
      const len = r.to.reduce((s, x) => s + (n.get(x) ?? 1), 0);
      if (len < n.get(r.from)!) { n.set(r.from, len); again = true; }
    }
  }
  return n;
}

export const inGrammar = (g: Grammar, word: string[]): boolean => trees(g, word, 1).trees.length > 0;

/** How a tree groups its letters: every kind with at least two parts gets brackets. */
export function groups(t: Tree, glue = ''): string {
  if (typeof t === 'string') return t;
  const kids = t.kids.map((k) => groups(k, glue)).filter(Boolean);
  return kids.length > 1 ? `(${kids.join(glue)})` : kids[0] ?? '';
}

/** Replaces the leftmost kind by the right side of a rule; null if the rule doesn't fit. */
export function derive(g: Grammar, now: string[], rule: Rule): string[] | null {
  const i = now.findIndex((s) => isKind(g, s));
  return i < 0 || now[i] !== rule.from ? null : [...now.slice(0, i), ...rule.to, ...now.slice(i + 1)];
}

/** The rules used, always replacing the leftmost kind: one list for every tree. */
export function rulesOf(g: Grammar, t: Tree): Rule[] {
  if (typeof t === 'string') return [];
  const signs = t.kids.map((k) => (typeof k === 'string' ? k : k.kind));
  const r = g.rules.find((x) => x.from === t.kind && x.to.length === signs.length && x.to.every((s, i) => s === signs[i]))!;
  return [r, ...t.kids.flatMap((k) => rulesOf(g, k))];
}
