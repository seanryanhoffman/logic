// Copies Lojprob's grammar, lexicon and sentences from its own repository into packs/lojprob/:
//   node scripts/import-lojprob.mjs path/to/lojprob
// The copy is of one commit, named below, whatever the clone has checked out. To take a newer
// version: change COMMIT, run this, run scripts/build-packs.mjs and scripts/build-audio.mjs, then
// the tests. Everything in packs/lojprob/ except pack.json and spec.md comes from here, so never
// edit those files by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const COMMIT = '007da8fa0e18c4c08e7b462dee948bbacd90b2e4';
const OUT = 'packs/lojprob';
const clone = process.argv[2];
if (!clone) {
  console.error('usage: node scripts/import-lojprob.mjs path/to/lojprob');
  process.exit(2);
}
const show = (path) => execFileSync('git', ['-C', clone, 'show', `${COMMIT}:${path}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
const save = (path, text) => writeFileSync(join(OUT, path), text);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
mkdirSync(join(OUT, 'suite'), { recursive: true });
mkdirSync(join(OUT, 'source'), { recursive: true });

// Copies, unchanged.
save('grammar.peg', show('grammar/lojprob.peg'));
for (const [from, to] of [['lexicon/lexicon.json', 'lexicon'], ['corpus/corpus.json', 'corpus'], ['tests/grammar/cases.json', 'cases'], ['course/course.json', 'course']]) save(`source/${to}.json`, show(from));

// What the app itself needs, taken from the copies.
const { entries } = JSON.parse(show('lexicon/lexicon.json'));
const words = entries.filter((e) => e.kind === 'word');
const date = execFileSync('git', ['-C', clone, 'show', '-s', '--format=%cs', COMMIT], { encoding: 'utf8' }).trim();
save('dictionary.json', json({
  source: { name: 'Lojprob', url: 'https://github.com/seanryanhoffman/lojprob', license: 'by the author of Lojprob, who also owns this app', retrieved: date, commit: COMMIT },
  words: words.map((e) => ({ word: e.form, type: 'cmavo (Lojprob)', selmaho: e.selmaho, definition: e.definition, gloss: [e.gloss] })),
}));
save('glosses.json', json(Object.fromEntries(words.map((e) => [e.form, e.gloss]))));
save('scale.json', json(entries.filter((e) => e.kind === 'convention').map((e) => ({ form: e.form, gloss: e.gloss, db: e.anchor.db, about: e.anchor.comparison === 'about', odds: e.anchor.odds, percent: e.anchor.probability_percent, ...e.anchor.band }))));

const sentences = [...JSON.parse(show('tests/grammar/cases.json')), ...JSON.parse(show('corpus/corpus.json')).sentences];
const suite = (kinds, note) => sentences.filter((s) => kinds.includes(s.kind)).map((s) => `${s.text}  # ${s.id}${note(s)}`).join('\n');
save('suite/good.txt', `# Lojprob's own sentences, from its grammar tests and its corpus (commit ${COMMIT.slice(0, 7)}), by id.\n# The ones marked "trap" parse too, but don't mean what the writer wanted.\n${suite(['good', 'trap'], (s) => (s.kind === 'trap' ? ' (trap)' : ''))}\n`);
save('suite/bad.txt', `# Sentences that must not parse, from Lojprob's grammar tests and its corpus (commit ${COMMIT.slice(0, 7)}), by id.\n${suite(['bad'], () => '')}\n`);

const manifest = JSON.parse(readFileSync(join(OUT, 'pack.json'), 'utf8'));
if (!manifest.source.includes(COMMIT.slice(0, 7))) console.warn(`packs/lojprob/pack.json should name commit ${COMMIT.slice(0, 7)} in its source`);
console.log(`${words.length} words, ${sentences.length} sentences from ${COMMIT.slice(0, 7)}`);
