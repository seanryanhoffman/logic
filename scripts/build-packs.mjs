import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildParser } from './peg/build.mjs';

// Builds parser.js from grammar.peg for every language pack: node scripts/build-packs.mjs
for (const root of ['packs', 'tests/packs']) {
  for (const d of readdirSync(root, { withFileTypes: true })) {
    const dir = join(root, d.name);
    if (!d.isDirectory() || !existsSync(join(dir, 'grammar.peg'))) continue;
    const { start } = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
    const code = buildParser(readFileSync(join(dir, 'grammar.peg'), 'utf8'), start);
    writeFileSync(join(dir, 'parser.js'), code);
    console.log(`${dir}/parser.js (${Math.round(code.length / 1024)} KB)`);
  }
}
