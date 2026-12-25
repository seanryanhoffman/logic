import { childrenOf, labelOf, textOf, type Tree } from './tree';

// A language pack is a folder (packs/<id>/) that adds a language without changing the app:
//   pack.json        this file's PackManifest
//   spec.md          what the language is, in plain words
//   grammar.peg      its grammar, in the notation camxes uses; scripts/build-packs.mjs makes parser.js
//   dictionary.json  its words, in the same format as the Lojban dictionary
//   glosses.json     optional: plain-English glosses that win over the dictionary's own
//   sounds.json      what each letter sounds like, for generating audio
//   suite/good.txt   sentences that must parse, one per line, "# source" after each
//   suite/bad.txt    sentences that must not
// A pack that extends another one leaves out what it doesn't change. tests/packs.test.ts holds
// every pack to the same checks.

export interface PackManifest {
  format: 1;
  id: string;
  name: string;
  version: string;
  /** One sentence on what the language is. */
  about: string;
  /** Where the material comes from, and its license. */
  source: string;
  /** The pack this one is a branch of. */
  extends?: string;
  /** The grammar rule a whole text has to match. */
  start: string;
  /** How a parse is explained: `lojban` for Lojban and its branches, or labels for the grammar's own rules. */
  view: { kind: 'lojban' } | { kind: 'tree'; words: string[]; labels: Record<string, string> };
  /** Courses under content/ that teach the language. */
  courses?: string[];
}

export interface Entry {
  word: string;
  type: string;
  /** The word's grammatical class, for Lojban's little words. */
  selmaho?: string;
  /** Places are written x1, x2 and so on. */
  definition: string;
  gloss?: string[];
  rafsi?: string[];
}

export interface Dictionary {
  source: { name: string; url: string; license: string; retrieved: string; sha256?: string };
  words: Entry[];
}

export interface SoundTable {
  /** Letter or letter group to its sound: IPA, and an English pointer. */
  letters: Record<string, { ipa: string; like: string }>;
  /** The eSpeak NG voice that reads the language aloud. */
  voice?: string;
}

export interface Parser {
  parse(text: string): Tree;
}

export interface PackFiles {
  manifest: PackManifest;
  spec: string;
  parser?: Parser;
  dictionary?: Dictionary;
  glosses?: Record<string, string>;
  sounds?: SoundTable;
}

export type ParseResult =
  | { ok: true; text: string; tree: Tree }
  /** `at` is how far the parser got before nothing in the grammar could follow. */
  | { ok: false; text: string; at: number };

/** A word as it stands in a parsed text. `cls` is its grammatical class; `foreign` text is quoted from another language. */
export interface Word {
  text: string;
  cls: string;
}

export interface Language {
  manifest: PackManifest;
  parse(text: string): ParseResult;
  lookup(word: string): Entry | undefined;
  /** A short plain-English gloss, or undefined for a word nobody has listed. */
  gloss(word: string): string | undefined;
  words(tree: Tree): Word[];
  entries(): Iterable<Entry>;
  sounds: SoundTable;
}

/** Phones type curly apostrophes and long spaces; no language here tells them apart. */
export const tidy = (text: string): string => text.replace(/[’‘ʼ`]/g, "'").replace(/\s+/g, ' ').trim();

/** Puts a pack together, taking whatever it leaves out from the pack it extends. */
export function makeLanguage(files: PackFiles, base?: PackFiles): Language {
  const { manifest } = files;
  if (manifest.extends && base?.manifest.id !== manifest.extends) throw new Error(`${manifest.id} extends ${manifest.extends}, which wasn't loaded`);
  const parser = files.parser ?? base?.parser;
  const sounds = files.sounds ?? base?.sounds;
  if (!parser || !sounds) throw new Error(`${manifest.id} has no ${parser ? 'sound table' : 'parser'}`);
  const entries = new Map<string, Entry>();
  for (const d of [base?.dictionary, files.dictionary]) for (const e of d?.words ?? []) entries.set(e.word, e);
  const glosses = new Map([...Object.entries(base?.glosses ?? {}), ...Object.entries(files.glosses ?? {})]);
  const lookup = (word: string) => entries.get(word) ?? entries.get(word.toLowerCase());
  return {
    manifest,
    sounds,
    lookup,
    gloss: (word) => glosses.get(word) ?? glosses.get(word.toLowerCase()) ?? lookup(word)?.gloss?.slice(0, 2).join(', ') ?? lookup(word)?.definition,
    entries: () => entries.values(),
    words: (tree) => (manifest.view.kind === 'lojban' ? lojbanWords(tree) : treeWords(tree, new Set(manifest.view.words))),
    parse(raw) {
      const text = tidy(raw);
      try {
        return { ok: true, text, tree: parser.parse(text) };
      } catch (e) {
        const at = (e as { offset?: number }).offset;
        if (typeof at !== 'number') throw e;
        return { ok: false, text, at };
      }
    },
  };
}

function treeWords(tree: Tree, classes: Set<string>): Word[] {
  if (typeof tree === 'string') return [];
  const cls = labelOf(tree);
  if (classes.has(cls)) return [{ text: textOf(tree).trim(), cls }];
  return childrenOf(tree).flatMap((c) => treeWords(c, classes));
}

const BRIVLA_KINDS: Record<string, string> = { fuhivla: "fu'ivla" };

/** Lojban's words: nodes named after a word class (KOhA, LE, …), with predicate words split into gismu, lujvo and fu'ivla. */
function lojbanWords(tree: Tree, quoting = false): Word[] {
  if (typeof tree === 'string') return quoting && /\S/.test(tree.replace(/[.,?!]/g, '')) ? [{ text: tree.trim(), cls: 'foreign' }] : [];
  const label = labelOf(tree);
  if (/spaces$/.test(label)) return [];
  if (/^[A-Z][A-Za-z]*$/.test(label)) {
    const text = textOf(tree).replace(/[\s.]/g, '');
    if (!text) return []; // a terminator that was left out
    const inner = childrenOf(tree)[0];
    const kind = label === 'BRIVLA' && inner ? labelOf(inner) : '';
    return [{ text, cls: label === 'BRIVLA' ? (BRIVLA_KINDS[kind] ?? (kind || 'brivla')) : label === 'CMEVLA' ? 'cmevla' : label }];
  }
  const zoi = label === 'ZOI_pre' || (quoting && !label);
  const out = childrenOf(tree).flatMap((c) => lojbanWords(c, zoi));
  // Quoted foreign text arrives letter by letter or word by word: join it back up.
  return label === 'ZOI_pre' ? joinForeign(tree, out) : out;
}

function joinForeign(tree: Tree, words: Word[]): Word[] {
  const lojban = words.filter((w) => w.cls !== 'foreign');
  const [zoi, open, close] = [lojban[0]!, lojban[1]!, lojban.at(-1)!];
  const all = textOf(tree);
  const from = all.indexOf(open.text, all.indexOf(zoi.text) + zoi.text.length) + open.text.length;
  const inside = all.slice(from, all.lastIndexOf(close.text)).replace(/^[\s.]+|[\s.]+$/g, '');
  return [zoi, open, ...(inside ? [{ text: inside, cls: 'foreign' }] : []), close];
}
