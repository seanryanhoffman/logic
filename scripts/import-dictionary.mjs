import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Turns lensisku's English export into packs/lojban/dictionary.json:
//   curl -o en.json https://lensisku.lojban.org/api/export/cached/en/json
//   node scripts/import-dictionary.mjs en.json 2026-12-25
// lensisku states that all its content is public domain.

const [file, date] = process.argv.slice(2);
const raw = readFileSync(file);
const KEEP = ['gismu', 'cmavo', 'cmavo-compound', 'lujvo', "fu'ivla", 'cmevla', 'zei-lujvo', 'bu-letteral', 'experimental gismu', 'experimental cmavo'];

/** Place names become x1, x2 and so on. Compound words name places after their parts ($k_1=b_1$); those are numbered in order. */
export function plainDefinition(def) {
  const seen = new Map();
  const numbered = /\$\s*x_?\{?\d/.test(def);
  return def
    .replace(/\$([^$]*)\$/g, (_, m) => {
      const names = m.replace(/\\[a-z]+/g, ' ').match(/[a-z]+'?[a-z]*_?\{?\d+\}?/g);
      if (!names) return m.replace(/[{}\\]/g, '');
      const ids = names.map((n) => n.replace(/[{}_]/g, ''));
      if (numbered) return ids.filter((n) => /^x\d+$/.test(n)).join(', ') || ids.join('=');
      const known = ids.find((n) => seen.has(n));
      const n = known ? seen.get(known) : new Set(seen.values()).size + 1;
      for (const id of ids) if (!seen.has(id)) seen.set(id, n);
      return `x${n}`;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const best = new Map();
for (const e of JSON.parse(raw.toString('utf8'))) {
  if (!KEEP.includes(e.word_type)) continue;
  const old = best.get(e.word);
  if (!old || e.score > old.score) best.set(e.word, e);
}
const words = [...best.values()]
  .sort((a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0))
  .map((e) => {
    const out = { word: e.word, type: e.word_type };
    if (e.selmaho) out.selmaho = e.selmaho;
    out.definition = plainDefinition(e.definition);
    const gloss = [...new Set((e.gloss_keywords ?? []).map((g) => g.word))].slice(0, 4);
    if (gloss.length) out.gloss = gloss;
    if (e.rafsi && e.word_type !== 'lujvo') out.rafsi = e.rafsi.split(' ');
    return out;
  });
const source = {
  name: 'lensisku, English export',
  url: 'https://lensisku.lojban.org/api/export/cached/en/json',
  license: 'Public domain (stated at lensisku.lojban.org)',
  retrieved: date,
  sha256: createHash('sha256').update(raw).digest('hex'),
};
writeFileSync('packs/lojban/dictionary.json', `{"source":${JSON.stringify(source)},\n"words":[\n${words.map((w) => JSON.stringify(w)).join(',\n')}\n]}\n`);
console.log(`${words.length} words`);
