import scale from '../../../packs/lojprob/scale.json';
import { LojbanViewer } from '../lojban/view';
import type { Language } from '../pack';
import { loadLanguage } from '../packs';
import { readerOf, type Reader } from './reader';

/** Lojprob's language pack with everything that reads it, loaded the first time it's needed. */
export interface Lojprob extends Reader {
  lang: Language;
  viewer: LojbanViewer;
}

let loaded: Promise<Lojprob> | null = null;

export function loadLojprob(): Promise<Lojprob> {
  if (!loaded) {
    loaded = loadLanguage('lojprob').then((lang) => ({ lang, viewer: new LojbanViewer(lang), ...readerOf(lang, scale) }));
    loaded.catch(() => { loaded = null; });
  }
  return loaded;
}
