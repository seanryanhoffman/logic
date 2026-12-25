import camxes from './camxes.js';

// Lojban parsing with standard camxes. Heavy (about 2 MB), so only tests and, later, the Lojban
// course load it.

export type LojbanParse = { ok: true; tree: unknown } | { ok: false; error: string };

/** Parses Lojban text exactly as written (no spelling fix-ups), apart from curly apostrophes. */
export function parseLojban(text: string): LojbanParse {
  try {
    return { ok: true, tree: camxes.parse(text.replace(/’/g, "'").trim()) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
