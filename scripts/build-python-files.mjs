// Writes the word list the Python course works with: every gismu and the common small words, cut from
// the Lojban pack's dictionary. Run it after the dictionary or the glosses change.
import { readFileSync, writeFileSync } from 'node:fs';

const { words } = JSON.parse(readFileSync('packs/lojban/dictionary.json', 'utf8'));
const glosses = JSON.parse(readFileSync('packs/lojban/glosses.json', 'utf8'));
// Three gismu have no short meaning in the dictionary.
const MISSING = { jegvo: 'Judeo-Christian-Moslem', jukni: 'spider', tirxu: 'tiger' };
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const rows = [];
for (const w of words) {
  const short = w.gloss?.[0] ?? MISSING[w.word];
  if (w.type === 'gismu') {
    if (!short) throw new Error(`${w.word} has no short meaning`);
    rows.push([w.word, 'gismu', clean(short), clean(w.definition)]);
  }
  else if (/^cmavo$/.test(w.type) && glosses[w.word]) rows.push([w.word, 'cmavo', clean(glosses[w.word]), clean(w.definition)]);
}
rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
writeFileSync('content/python/files/words.tsv', `${rows.map((r) => r.join('\t')).join('\n')}\n`);
console.log(`${rows.length} words`);
