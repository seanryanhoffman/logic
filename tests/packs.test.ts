import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildParser } from '../scripts/peg/build.mjs';
import type { Language, ParseResult } from '../src/lang/pack';
import { readSuite } from '../src/lang/suite';
import { textOf } from '../src/lang/tree';
import { treeView } from '../src/lang/treeView';
import { loadLanguage, PACK_DIRS } from './packs';

// Every language pack passes the same checks: its parser is the one its grammar builds, its good and
// bad sentences behave, every word it shows has a gloss, and its sound table covers its spelling.

describe.each(PACK_DIRS)('language pack %s', (dir) => {
  let lang: Language;
  // Several checks read the same good sentences, and parsing is the slow part, so each is parsed once.
  const parsed = new Map<string, ParseResult>();
  const parse = (text: string) => {
    const r = parsed.get(text) ?? lang.parse(text);
    parsed.set(text, r);
    return r;
  };
  const read = (f: string) => readFileSync(join(dir, f), 'utf8');
  beforeAll(async () => {
    lang = await loadLanguage(dir);
  });

  it('has a complete manifest and a spec', () => {
    const m = lang.manifest;
    expect(m.format).toBe(1);
    expect(dir.endsWith(`/${m.id}`)).toBe(true);
    for (const f of ['name', 'version', 'about', 'source', 'start'] as const) expect(m[f], f).toBeTruthy();
    expect(read('spec.md').length).toBeGreaterThan(200);
    for (const c of m.courses ?? []) expect(existsSync(`content/${c}/course.json`), c).toBe(true);
  });

  it('has the parser its grammar builds', () => {
    expect(existsSync(join(dir, 'parser.js'))).toBe(existsSync(join(dir, 'grammar.peg')));
    if (existsSync(join(dir, 'grammar.peg'))) expect(read('parser.js') === buildParser(read('grammar.peg'), lang.manifest.start), 'run node scripts/build-packs.mjs').toBe(true);
  });

  it('parses its good sentences whole, and every word has a gloss', () => {
    const lines = readSuite(read('suite/good.txt'));
    expect(lines.length).toBeGreaterThan(1);
    const squash = (s: string) => s.replace(/[\s.,?!]/g, '').toLowerCase();
    for (const { text, note } of lines) {
      expect(note, `${text}: say where it comes from`).toBeTruthy();
      const r = parse(text);
      expect(r.ok, `should parse: ${text}`).toBe(true);
      if (!r.ok) continue;
      expect(squash(textOf(r.tree)), text).toBe(squash(text));
      const words = lang.words(r.tree);
      expect(squash(words.map((w) => w.text).join('')), text).toBe(squash(text));
      for (const w of words) if (!['foreign', 'cmevla', 'NAME', 'lujvo'].includes(w.cls)) expect(lang.gloss(w.text), `${w.text} in ${text}`).toBeTruthy();
    }
  });

  it('rejects its bad sentences and says where', () => {
    const lines = readSuite(read('suite/bad.txt'));
    expect(lines.length).toBeGreaterThan(1);
    for (const { text } of lines) {
      const r = parse(text);
      expect(r.ok, `should not parse: ${text}`).toBe(false);
      if (!r.ok) expect(r.at).toBeLessThanOrEqual(text.length);
    }
  });

  it('has a sound for every letter it uses', () => {
    const letters = new Set(Object.keys(lang.sounds.letters));
    for (const { text } of readSuite(read('suite/good.txt'))) {
      const r = parse(text);
      if (!r.ok) continue;
      for (const w of lang.words(r.tree)) if (w.cls !== 'foreign') for (const c of w.text.toLowerCase().replace(/[\d,]/g, '')) expect(letters.has(c) || c === 'h', `${c} in ${w.text}`).toBe(true);
    }
  });

  it('has a well-formed dictionary', () => {
    const seen = new Set<string>();
    for (const e of lang.entries()) {
      expect(e.word && e.type && e.definition, JSON.stringify(e)).toBeTruthy();
      expect(e.definition).not.toMatch(/\$|_\{/);
      expect(seen.has(e.word)).toBe(false);
      seen.add(e.word);
    }
  });
});

describe('a pack that extends another', () => {
  it('keeps the parent’s words, changes the ones it redefines, and parses its own grammar', async () => {
    const [tiko, sela] = await Promise.all([loadLanguage('tests/packs/tiko'), loadLanguage('tests/packs/tiko-sela')]);
    expect(sela.gloss('mika')).toBe('cat');
    expect([tiko.gloss('lapo'), sela.gloss('lapo')]).toEqual(['house', 'tent']);
    expect(tiko.gloss('sela')).toBeUndefined();
    expect([tiko.parse('ti pakan mika').ok, sela.parse('ti pakan mika').ok]).toEqual([false, true]);
    expect(sela.sounds).toEqual(tiko.sounds);
  });

  it('explains a parse with the names the pack gives its grammar', async () => {
    const sela = await loadLanguage('tests/packs/tiko-sela');
    const r = sela.parse('ti pakan mika li Tomo sela');
    if (!r.ok) throw new Error('should parse');
    const show = (b: ReturnType<typeof treeView>[number]): string => (b.role === 'word' ? `${b.text}=${b.say}` : `${b.role}(${b.inner.map((i) => show(i as typeof b)).join(' ')})`);
    expect(treeView(sela, r.tree).map(show).join(' ')).toBe(
      "sentence(when(ti=before) what happens(pakan=see) who or what does it(mika=cat whose(li=of Tomo=the name Tomo)) who or what it's done to(sela=moon))",
    );
  });
});
