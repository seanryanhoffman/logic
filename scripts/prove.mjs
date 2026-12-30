// Runs the tests, those on the list of proved things left out, and writes the list (tests/proved.txt) anew. See tests/proved.ts.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const now = 'tests/.proved-now.txt';
rmSync(now, { force: true });
const files = process.argv.slice(2);
const r = spawnSync('npx', ['vitest', 'run', ...files], { stdio: 'inherit', env: { ...process.env, PROVE: 'write' } });
const lines = existsSync(now) ? readFileSync(now, 'utf8').split('\n').filter(Boolean) : [];
// With only some files, or after a failure, nothing on the list is known to be out of date.
const kept = files.length || r.status ? readFileSync('tests/proved.txt', 'utf8').split('\n').filter(Boolean) : [];
const all = [...new Set([...lines, ...kept])].sort((a, b) => a.slice(25).localeCompare(b.slice(25), 'en', { numeric: true }) || a.localeCompare(b));
writeFileSync('tests/proved.txt', `${all.join('\n')}\n`);
rmSync(now, { force: true });
console.log(`${all.length} things proved.`);
process.exit(r.status ?? 1);
