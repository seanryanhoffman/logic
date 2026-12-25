import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeLanguage, type Language, type PackFiles, type PackManifest, type Parser } from '../src/lang/pack';

// Reads language packs from disk for the tests: the real ones in packs/ and the made-up ones in tests/packs/.

export const PACK_DIRS = ['packs', 'tests/packs'].flatMap((root) =>
  readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(root, d.name)),
);

export async function readPack(dir: string): Promise<PackFiles> {
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : undefined);
  const json = <T,>(f: string): T | undefined => {
    const t = read(f);
    return t === undefined ? undefined : (JSON.parse(t) as T);
  };
  const parser = existsSync(join(dir, 'parser.js')) ? ((await import(/* @vite-ignore */ pathToFileURL(resolve(dir, 'parser.js')).href)) as { default: Parser }).default : undefined;
  return { manifest: json<PackManifest>('pack.json')!, spec: read('spec.md') ?? '', parser, dictionary: json('dictionary.json'), glosses: json('glosses.json'), sounds: json('sounds.json') };
}

export async function loadLanguage(dir: string): Promise<Language> {
  const files = await readPack(dir);
  const parent = files.manifest.extends;
  const base = parent ? PACK_DIRS.find((d) => d.split('/').at(-1) === parent) : undefined;
  return makeLanguage(files, base ? await readPack(base) : undefined);
}
