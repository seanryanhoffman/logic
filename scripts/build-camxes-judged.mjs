// Makes content/python/files/camxes.json for the capstone of the automata course: which rows of
// eight Lojban words camxes takes. `yes` holds every row of at most `upto` words that it takes (any
// other row of them is a no), and `longer` holds some longer rows, each with camxes's verdict.
// tests/automata-course-3.test.ts asks camxes about all of them again.
// Run: node scripts/build-camxes-judged.mjs
import { writeFileSync } from 'node:fs';
import parser from '../packs/lojban/parser.js';

const words = ['mi', 'lo', 'gerku', 'prami', 'cu', 'ku', 'na', 'se'];
const upto = 4;
const takes = (text) => { try { parser.parse(text); return true; } catch { return false; } };

const yes = [];
let rows = [[]];
for (let n = 1; n <= upto; n++) {
  rows = rows.flatMap((r) => words.map((w) => [...r, w]));
  yes.push(...rows.map((r) => r.join(' ')).filter(takes));
}

// Longer rows from likely pieces, since nearly all rows of random words are wrong. The same small
// random numbers every time, so that the file only changes when this script does.
let seed = 20261227;
const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const pieces = ['mi', 'lo gerku', 'lo gerku ku', 'lo mi gerku ku', 'lo lo gerku ku prami', 'lo se prami', 'cu', 'na', 'na ku', 'prami', 'se prami', 'gerku', 'ku', 'se'];
const good = new Set();
const bad = new Set();
while (good.size < 150 || bad.size < 150) {
  const row = Array.from({ length: 3 + random(4) }, () => pieces[random(pieces.length)]).join(' ');
  const n = row.split(' ').length;
  if (n <= upto || n > 9) continue;
  const into = takes(row) ? good : bad;
  if (into.size < 150) into.add(row);
}
const longer = [...good].map((r) => [r, true]).concat([...bad].map((r) => [r, false])).sort((a, b) => a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1));
const out = { words, upto, yes, longer };
writeFileSync('content/python/files/camxes.json', `{\n"words": ${JSON.stringify(out.words)},\n"upto": ${upto},\n"yes": [\n${yes.map((r) => JSON.stringify(r)).join(',\n')}\n],\n"longer": [\n${longer.map((r) => JSON.stringify(r)).join(',\n')}\n]\n}\n`);
console.log(`${yes.length} of ${Array.from({ length: upto }, (_, i) => words.length ** (i + 1)).reduce((a, b) => a + b)} short rows, ${longer.length} longer ones`);
