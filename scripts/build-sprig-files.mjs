// Makes two files for Course 16 in content/python/files/, both from the app's own compiler (src/sprig/):
// twig_parts.py, the routines that a compiled program brings along, and programs.json, Sprig programs with what they
// print, on which the learner's own compiler is tried.
// Run: node scripts/build-sprig-files.mjs
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { PARTS } = await vite.ssrLoadModule('/src/sprig/totwig.ts');
const { understand, runBy } = await vite.ssrLoadModule('/src/sprig/index.ts');
const { randomProgram } = await vite.ssrLoadModule('/tests/sprigPrograms.ts');
const { EXAMPLES } = await vite.ssrLoadModule('/src/ui/sprig/examples.ts');
const FILES = 'content/python/files/';

const quoted = (x) => `"${x}"`;
writeFileSync(`${FILES}twig_parts.py`, `"""The routines that a compiled program brings along, in Twig's instructions.

Each has the names of those that it needs, and its lines. Inputs are in r1, r2
and r3, the result is in r1. They may use r1 to r4. Memory below 16 is theirs:
the next free place for a list is at 1, how much room is left at 7, and how far
the stack may grow at 8.
"""

PARTS = {
${Object.entries(PARTS).map(([name, p]) => `    ${quoted(name)}: ([${p.needs.map(quoted).join(', ')}], """\n${p.code.trim()}\n"""),`).join('\n')}
}
`);

const programs = [];
const add = (text) => {
  const { program, checked } = understand(text);
  if (!program) return false;
  const r = runBy('tree', program, checked, 20_000);
  if (r.error || r.out.length > 400 || runBy('twig', program, checked, 40_000).error) return false;
  programs.push({ text, out: r.out });
  return true;
};
for (const [, text] of EXAMPLES) add(text);
for (let seed = 1; programs.length < 40; seed++) {
  const text = randomProgram(seed);
  if (text.split('\n').length <= 60) add(text);
}
writeFileSync(`${FILES}programs.json`, `[\n${programs.map((p) => ` ${JSON.stringify(p)}`).join(',\n')}\n]\n`);
console.log(programs.length, 'programs');
await vite.close();
