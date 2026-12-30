import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { it } from 'vitest';

// Running every program of every course again takes longer than the ten minutes GitHub's check has. So what has been
// run and came out right is written down in tests/proved.txt: a hash of the lesson or card together with everything that
// has a say in how it comes out (the engine, the grading, this test's own code, the packages). If any of that changes
// by one letter, the hash is another one and the thing is run again. A line in the file only ever says "this very thing
// was run and passed", and is written by `npm run prove`, never by hand.
//
//   vitest run             runs what isn't on the list, and what isn't proved this way
//   PROVE=all vitest run   runs everything (GitHub does before it puts the app online)
//   npm run prove          runs what isn't on the list and writes the list anew, without what's gone

const LIST = 'tests/proved.txt';
export const FOUND = 'tests/.proved-now.txt';
const mode = process.env.PROVE;
const known = new Set(mode === 'all' || !existsSync(LIST) ? [] : readFileSync(LIST, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' ')[0]!));
const sha = (...x: (string | Buffer)[]) => { const h = createHash('sha256'); for (const y of x) h.update(y).update('\0'); return h.digest('hex'); };

const hashes = new Map<string, string>();
function hashOf(path: string): string {
  let h = hashes.get(path);
  if (!h) hashes.set(path, (h = statSync(path).isDirectory() ? sha(...readdirSync(path).sort().map((f) => `${f} ${hashOf(join(path, f))}`)) : sha(readFileSync(path))));
  return h;
}
/** A file and every file of ours that it brings in, however far down. */
function closure(start: readonly string[]): string[] {
  const seen = new Set<string>(), todo = [...start];
  for (let f = todo.pop(); f; f = todo.pop()) {
    if (seen.has(f)) continue;
    seen.add(f);
    if (!/\.(ts|tsx|mjs|js)$/.test(f)) continue;
    // What's only a type is gone when the program runs, so it has no say.
    for (const [, x] of readFileSync(f, 'utf8').replace(/^(?:im|ex)port type [^;]*;/gm, '').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const at = join(dirname(f), x!.replace(/\?.*$/, ''));
      const to = [at, `${at}.ts`, `${at}.tsx`, `${at}.mjs`, `${at}.js`, join(at, 'index.ts')].find((p) => existsSync(p) && statSync(p).isFile());
      if (to) todo.push(to);
    }
  }
  return [...seen].sort();
}

/**
 * Tests that needn't be run twice. `code` is the test's own files, whose imports are followed; `data` is what they read
 * from disk, files or folders. Both must be complete: what's left out here could change without the thing being run again.
 */
export function proving(kind: string, code: readonly string[], data: readonly string[] = []) {
  const world = sha(kind, ...[...closure([...code, 'tests/proved.ts']), ...data, 'package-lock.json'].map((f) => `${f} ${hashOf(f)}`));
  return (name: string, subject: unknown, go: () => void | Promise<void>, timeout?: number): void => {
    const key = sha(world, name, JSON.stringify(subject) ?? '').slice(0, 24);
    const note = () => { if (mode === 'write') appendFileSync(FOUND, `${key} ${kind} ${name.replace(/\s+/g, ' ')}\n`); };
    if (known.has(key)) { note(); it.skip(`${name} (proved before)`, () => {}); return; }
    it(name, async () => { await go(); note(); }, timeout);
  };
}
