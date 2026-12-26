// Larger files that several cards share. A card names one as `"words.tsv": "@words.tsv"`.
const shared = import.meta.glob<string>('../../content/python/files/*', { query: '?raw', import: 'default' });

/** The files with every shared one filled in. */
export async function withShared<T extends Record<string, string> | undefined>(files: T): Promise<T> {
  if (!files) return files;
  const out: Record<string, string> = {};
  for (const [name, text] of Object.entries(files)) {
    const load = text.startsWith('@') ? shared[`../../content/python/files/${text.slice(1)}`] : undefined;
    out[name] = load ? await load() : text;
  }
  return out as T;
}
