// Writes the larger files the Python and Algorithms courses work with. words.tsv: every gismu and the
// common small words, cut from the Lojban pack's dictionary. concepts.tsv: the concept map of the first
// courses. Run it after the dictionary, the glosses or those maps change, then fix the numbers the
// lessons quote (the tests say which).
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

// A concept a line: its id, its title, how long it takes, and the ids it needs. The time is a rough
// guess: five minutes for each lesson and a minute for each card.
const concepts = ['fol', 'lojban', 'prolog', 'python', 'probability', 'lojprob'].flatMap((id) => {
  const { decks } = JSON.parse(readFileSync(`content/${id}/course.json`, 'utf8'));
  const cards = new Map(decks.map((d) => [d.id, d.cards.length]));
  return JSON.parse(readFileSync(`content/${id}/concepts.json`, 'utf8')).map((c) => [
    c.id, c.title, c.decks.reduce((n, d) => n + 5 + cards.get(d), 0), (c.needs ?? []).join(' '),
  ]);
});
writeFileSync('content/python/files/concepts.tsv', `${concepts.map((r) => r.join('\t')).join('\n')}\n`);
console.log(`${concepts.length} concepts`);
