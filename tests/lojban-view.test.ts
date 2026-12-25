import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { diagnose, missingCu, repairs } from '../src/lang/lojban/diagnose';
import { splitLujvo } from '../src/lang/lojban/lujvo';
import { LojbanViewer, type Claim, type Item, type View } from '../src/lang/lojban/view';
import type { Language } from '../src/lang/pack';
import { readPlaces, readSuite } from '../src/lang/suite';
import { loadLanguage } from './packs';

let lang: Language;
let viewer: LojbanViewer;
beforeAll(async () => {
  lang = await loadLanguage('packs/lojban');
  viewer = new LojbanViewer(lang);
});

const view = (text: string): View => {
  const r = lang.parse(text);
  if (!r.ok) throw new Error(`doesn't parse: ${text}`);
  return viewer.view(r.tree);
};

/** Every claim in a view, however deep. */
const claims = (items: Item[]): Claim[] => items.flatMap((i) => (i.kind === 'claim' ? [i, ...claims([...i.bits, ...i.places.flatMap((p) => p.inner)])] : claims(i.inner)));
const filled = (c: Claim, word: string) => {
  const m = c.meanings.find((x) => x.word === word)!;
  return Object.fromEntries(m.definition.flatMap((d) => (typeof d !== 'string' && d.text && d.text !== 'this thing' ? [[d.n, d.text]] : [])));
};

describe('the plain-language parse view', () => {
  it('puts every word in the place the reference grammar says it fills', () => {
    const lines = readPlaces(readFileSync('packs/lojban/suite/structure.txt', 'utf8'));
    expect(lines.length).toBeGreaterThan(40);
    for (const { text, places } of lines) {
      const all = claims(view(text).items);
      for (const { word, fill } of places) {
        const found = all.filter((c) => c.meanings.some((m) => m.word === word)).map((c) => filled(c, word));
        expect(found, `${text}: ${word}`).toContainEqual(fill);
      }
    }
  });

  it('accounts for every meaningful word of the good sentences', () => {
    const CONTENT = ['gismu', 'lujvo', "fu'ivla", 'KOhA', 'PU', 'BAI', 'NA', 'SE', 'GOhA', 'NAhE', 'ZAhO', 'FAhA', 'VA', 'ZI', 'COI', 'UI', 'LE', 'LA', 'cmevla'];
    for (const { text } of readSuite(readFileSync('packs/lojban/suite/good.txt', 'utf8'))) {
      const r = lang.parse(text);
      if (!r.ok) continue;
      const v = viewer.view(r.tree);
      const shown = JSON.stringify(v).toLowerCase();
      expect(shown, text).not.toMatch(/undefined|null|\[object/);
      if (/\b(si|sa|su)\b/.test(text)) continue; // erased words don't show
      for (const w of lang.words(r.tree)) if (CONTENT.includes(w.cls)) expect(shown.includes(w.text.toLowerCase()), `${w.text} in ${text}`).toBe(true);
    }
  });

  it('groups modifiers from the left, and tighter with bo', () => {
    const kinds = (t: string) => claims(view(t).items)[0]!.bits.map((b) => b.text);
    expect(kinds('ti cmalu nixli ckule')).toEqual(['cmalu nixli']);
    expect(kinds('ti cmalu nixli bo ckule')).toEqual(['cmalu', 'nixli']);
  });

  it('says what kind of thing was said', () => {
    expect(view('xu do klama').remarks.join()).toMatch(/yes-or-no/);
    expect(view('ma klama').remarks.join()).toMatch(/fills in the blank at «ma»/);
    expect(view('mi djuno lo du\'u ma kau klama').remarks).toEqual([]);
    expect(view('ko klama').remarks.join()).toMatch(/request/);
    expect(view('lo zarci klama').remarks.join()).toMatch(/no main predicate/);
    expect(view('mi klama').remarks).toEqual([]);
  });

  it('notices words that are shaped right but aren’t in the dictionary', () => {
    const [u] = view('mi klana lo zarci').unknown;
    expect(u!.word).toBe('klana');
    expect(u!.near).toContain('klama');
    expect(view('mi klama lo zarci').unknown).toEqual([]);
  });

  it('points out a place the word doesn’t have', () => {
    expect(claims(view('mi blanu do').items)[0]!.meanings[0]!.notes.join()).toMatch(/has 1 place, so «do»/);
  });

  it('lists attitudes and greetings on the side', () => {
    expect(view('coi la djan. .ui mi klama').asides.map((a) => a.text)).toEqual(['coi la djan', 'ui']);
  });
});

describe('compound words', () => {
  it('splits into the words they’re built from', () => {
    const split = (w: string) => splitLujvo(lang, w)?.map((e) => e.word);
    expect(split('selpa\'i')).toEqual(['se', 'prami']);
    expect(split('brivla')).toEqual(['bridi', 'valsi']);
    expect(split('zbasai')).toEqual(['zbasu', 'sanmi']);
    expect(split('klama')).toBeUndefined();
  });
});

describe('help with sentences that don’t parse', () => {
  const help = (text: string) => {
    const r = lang.parse(text);
    if (r.ok) throw new Error(`parses: ${text}`);
    return { ...diagnose(text, r.at, lang), fixes: repairs(text, r.at, lang).map((f) => f.text) };
  };

  it('finds the slip and offers a change that parses', () => {
    expect(help('mi klama djan').fixes).toContain('mi klama la .djan.');
    expect(help('le gerku cu mi batci').fixes).toContain('le gerku mi cu batci');
    expect(help('mi citka lo plise je lo badna').fixes).toContain('mi citka lo plise .e lo badna');
    expect(help('ti blanu .e cmalu').fixes).toContain('ti blanu je cmalu');
    expect(help('lo ci mi gerku cu bajra').fixes[0]).toBe('lo mi ci gerku cu bajra');
  });

  it('says what a sentence that stops short still needs', () => {
    expect(help('mi klama le').message).toMatch(/«le» needs a description/);
    expect(help('mi bbajra').message).toMatch(/isn’t shaped like any Lojban word/);
    expect(help('mi klama quick').spelling.join()).toMatch(/no q/);
  });

  it('gives a place and a message for every bad sentence, and only offers changes that parse', () => {
    for (const { text } of readSuite(readFileSync('packs/lojban/suite/bad.txt', 'utf8'))) {
      const h = help(text);
      expect(h.before + h.stuck + h.after, text).toBe(text);
      expect(h.stuck, text).toBeTruthy();
      expect(h.message, text).toBeTruthy();
      for (const f of h.fixes) expect(lang.parse(f).ok, `${text} → ${f}`).toBe(true);
    }
  });

  it('suggests «cu» when a sentence came out as one long description', () => {
    const cu = (t: string) => {
      const r = lang.parse(t);
      return r.ok ? missingCu(r.tree, t, lang)?.text : 'no parse';
    };
    expect(cu('lo zarci klama')).toBe('lo zarci cu klama');
    expect(cu('mi klama lo zarci')).toBeUndefined();
    expect(cu('lo gerku')).toBeUndefined();
  });
});
