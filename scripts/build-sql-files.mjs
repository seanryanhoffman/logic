// Writes content/sql/files/dictionary.sql, the Lojban dictionary as four tables, from the Lojban pack:
// every root word (gismu) with its places and short forms (rafsi), and the compounds (lujvo) that can be
// taken apart into words of the dictionary in exactly one way. Run it after the dictionary changes, then
// fix the numbers the lessons quote (the tests say which).
import { readFileSync, writeFileSync } from 'node:fs';

const { words } = JSON.parse(readFileSync('packs/lojban/dictionary.json', 'utf8'));
const glosses = JSON.parse(readFileSync('packs/lojban/glosses.json', 'utf8'));
const MISSING = { jegvo: 'Judeo-Christian-Moslem', jukni: 'spider', tirxu: 'tiger' };
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const q = (s) => (s === null ? 'NULL' : typeof s === 'number' ? String(s) : `'${s.replace(/'/g, "''")}'`);

const gismu = words.filter((w) => w.type === 'gismu');
const cmavo = words.filter((w) => w.type === 'cmavo' && w.rafsi?.length);
/** Short form to word. A root's own four and five letters work as well. */
const short = new Map([...gismu, ...cmavo].flatMap((w) => (w.rafsi ?? []).map((r) => [r, w.word])));
const long = new Set(gismu.map((w) => w.word));
const four = new Map(gismu.map((w) => [w.word.slice(0, 4), w.word]));

const V = '[aeiou]', C = "[bcdfgjklmnprstvxz]";
const CVC = new RegExp(`^${C}${V}${C}$`), CVV = new RegExp(`^${C}(?:${V}'${V}|ai|ei|oi|au)$`);
/** Every way to take a compound apart into short forms. */
function apart(s, first = true) {
  const out = [];
  const go = (part, word, rest) => { for (const r of rest === '' ? [[]] : apart(rest, false)) out.push([word, ...r]); };
  if (!first && long.has(s)) out.push([s]);
  for (const n of [3, 4]) {
    const r = s.slice(0, n), rest = s.slice(n);
    if (r.length === n && short.has(r)) {
      const w = short.get(r);
      if (rest === '') { if (!first && !CVC.test(r)) out.push([w]); continue; }
      go(r, w, rest);
      if (CVC.test(r) && rest[0] === 'y') go(r, w, rest.slice(1));
      // After a first form like «kla'a», an r (or an n before r) only holds the word together.
      if (first && CVV.test(r) && (rest[0] === 'r' || (rest[0] === 'n' && rest[1] === 'r'))) go(r, w, rest.slice(1));
    }
    if (n === 4 && four.has(r) && rest[0] === 'y') go(r, four.get(r), rest.slice(1));
  }
  return out;
}

const word = [], place = [], rafsi = [], part = [];
for (const w of gismu) {
  word.push([w.word, 'gismu', clean(w.gloss?.[0] ?? MISSING[w.word]), clean(w.definition)]);
  for (const r of w.rafsi ?? []) if (r.length < w.word.length && !four.has(r)) rafsi.push([r, w.word]);
  // The places in the order the definition names them, each with the words that lead to it.
  const text = clean(w.definition).replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
  const seen = new Set();
  let from = 0;
  for (const m of text.matchAll(/\bx(\d)\b/g)) {
    if (!seen.has(m[1])) {
      const link = clean(text.slice(from, m.index)).replace(/\/(?=\s|$)/g, '').replace(/^[\s,;:.]+|[\s,;:]+$/g, '');
      place.push([w.word, Number(m[1]), link || null]);
      seen.add(m[1]);
    }
    from = m.index + m[0].length;
  }
}
const used = new Set();
const RUDE = /sex|fuck|shit|penis|vagin|orgas|porn|rape|masturb|genital|testic|semen|slut|whore|anus|anal\b|breast|nipple|incest|nigg|faggot|bastard|bitch|erotic|clitor|coit|intercourse|prostitut|suicid/i;
for (const w of words) {
  if (w.type !== 'lujvo' || !w.gloss?.[0] || RUDE.test(w.gloss[0] + w.definition)) continue;
  const ways = [...new Set(apart(w.word).map((a) => a.join(' ')))];
  if (ways.length !== 1) continue;
  word.push([w.word, 'lujvo', clean(w.gloss[0]), null]);
  ways[0].split(' ').forEach((p, i) => { part.push([w.word, i + 1, p]); used.add(p); });
}
for (const w of cmavo) if (used.has(w.word)) {
  word.push([w.word, 'cmavo', clean(glosses[w.word] ?? w.gloss?.[0] ?? ''), clean(w.definition)]);
  for (const r of w.rafsi) rafsi.push([r, w.word]);
}
const byKey = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
const insert = (table, rows) => {
  const out = [];
  for (let i = 0; i < rows.length; i += 400) out.push(`INSERT INTO ${table} VALUES\n${rows.slice(i, i + 400).map((r) => `(${r.map(q).join(',')})`).join(',\n')};`);
  return out.join('\n');
};
for (const rows of [word, rafsi]) rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
for (const rows of [place, part]) rows.sort(byKey);
writeFileSync('content/sql/files/dictionary.sql', `-- The Lojban dictionary as tables, made by scripts/build-sql-files.mjs from the public-domain dictionary (lensisku).
CREATE TABLE word (word TEXT PRIMARY KEY, type TEXT, gloss TEXT, meaning TEXT);
CREATE TABLE place (word TEXT REFERENCES word, n INTEGER, link TEXT, PRIMARY KEY (word, n));
CREATE TABLE rafsi (rafsi TEXT PRIMARY KEY, word TEXT REFERENCES word);
CREATE TABLE part (compound TEXT REFERENCES word, n INTEGER, word TEXT REFERENCES word, PRIMARY KEY (compound, n));
${insert('word', word)}
${insert('place', place)}
${insert('rafsi', rafsi)}
${insert('part', part)}
`);
console.log({ word: word.length, place: place.length, rafsi: rafsi.length, part: part.length, compounds: new Set(part.map((p) => p[0])).size, empty: word.filter((w) => !w[2]).map((w) => w[0]) });
