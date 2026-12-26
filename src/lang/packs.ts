import { makeLanguage, type Dictionary, type Language, type PackFiles, type PackManifest, type Parser, type SoundTable } from './pack';

// Loads language packs in the browser. Every folder in packs/ is found when the app is built, and
// each pack is its own download, fetched the first time something needs that language. The made-up
// packs in tests/packs/ are never part of the app.

type Loader<T> = Record<string, () => Promise<T>>;
const manifests = import.meta.glob('../../packs/*/pack.json', { import: 'default' }) as Loader<PackManifest>;
const specs = import.meta.glob('../../packs/*/spec.md', { import: 'default', query: '?raw' }) as Loader<string>;
const parsers = import.meta.glob('../../packs/*/parser.js', { import: 'default' }) as Loader<Parser>;
const dictionaries = import.meta.glob('../../packs/*/dictionary.json', { import: 'default' }) as Loader<Dictionary>;
const glosses = import.meta.glob('../../packs/*/glosses.json', { import: 'default' }) as Loader<Record<string, string>>;
const sounds = import.meta.glob('../../packs/*/sounds.json', { import: 'default' }) as Loader<SoundTable>;

/** `whole` is false for a pack that another one extends with a grammar of its own: its parser is then never used. */
async function readPack(id: string, whole = true): Promise<PackFiles> {
  const at = (f: string) => `../../packs/${id}/${f}`;
  const manifest = await manifests[at('pack.json')]?.();
  if (!manifest) throw new Error(`There is no language pack called ${id}.`);
  const [spec, parser, dictionary, gloss, sound] = await Promise.all([
    specs[at('spec.md')]?.(), whole ? parsers[at('parser.js')]?.() : undefined, dictionaries[at('dictionary.json')]?.(), glosses[at('glosses.json')]?.(), sounds[at('sounds.json')]?.(),
  ]);
  return { manifest, spec: spec ?? '', parser, dictionary, glosses: gloss, sounds: sound };
}

const loaded = new Map<string, Promise<Language>>();

export function loadLanguage(id: string): Promise<Language> {
  let p = loaded.get(id);
  if (!p) {
    p = readPack(id).then(async (files) => makeLanguage(files, files.manifest.extends ? await readPack(files.manifest.extends, !files.parser) : undefined));
    // A failed download (offline before the first visit finished) can be tried again.
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return p;
}
