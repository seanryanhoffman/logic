import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { JournalPrompt, Reading } from '../src/engine/practice';
import type { CourseDef } from '../src/engine/types';
import { clipName, practiceLojban, sameSounds, SHARDS, shardOf, shownLojban, spellingToIpa, type Shard } from '../src/lang/audio';
import { splitLujvo } from '../src/lang/lojban/lujvo';
import { distance, gradeWriting } from '../src/lang/lojban/grade';
import { LojbanViewer, type Item } from '../src/lang/lojban/view';
import type { SoundTable } from '../src/lang/pack';
import { loadLanguage } from './packs';

// What makes the Lojban course trustworthy: its sentences parse (content.test.ts), every piece has
// a clip that says it correctly, words and places agree with the dictionary, and nothing is asked
// for before it's taught.

const lang = await loadLanguage('packs/lojban');
const viewer = new LojbanViewer(lang);
const json = <T,>(p: string) => JSON.parse(readFileSync(p, 'utf8')) as T;
const courses = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => json<CourseDef>(`content/${d.name}/course.json`));
const course = courses.find((c) => c.id === 'lojban')!;
const cards = course.decks.flatMap((d) => d.cards);
const readings = json<Reading[]>('content/lojban/readings.json');
const prompts = json<JournalPrompt[]>('content/lojban/prompts.json');
const extra = practiceLojban(readings, prompts);
const sounds = json<SoundTable>('packs/lojban/sounds.json');
const words = new Map(json<{ words: { word: string; definition: string }[] }>('packs/lojban/dictionary.json').words.map((w) => [w.word, w]));

describe('audio clips', () => {
  const shards = Array.from({ length: SHARDS }, (_, n) => json<Shard>(`packs/lojban/audio/${String(n).padStart(2, '0')}.json`));
  const wanted = new Set([...shownLojban(courses), ...extra].map((t) => clipName(t.text)));
  it('has a clip for every piece of Lojban shown, and no leftovers (run node scripts/build-audio.mjs)', () => {
    const missing = [...wanted].filter((n) => !shards[shardOf(n)]![n]);
    const extra = shards.flatMap((s) => Object.keys(s)).filter((n) => !wanted.has(n));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });
  it('says each one the way it is spelled', () => {
    for (const [name, [ipa]] of shards.flatMap((s) => Object.entries(s))) expect(sameSounds(ipa), name).toBe(sameSounds(spellingToIpa(name, sounds)));
  });
  it('holds real MP3 data of a sensible length', () => {
    for (const [name, [, mp3]] of shards.flatMap((s) => Object.entries(s))) {
      const b = Buffer.from(mp3, 'base64');
      expect(b[0] === 0xff && (b[1]! & 0xe0) === 0xe0, name).toBe(true);
      const seconds = (b.length * 8) / 24_000;
      expect(seconds, name).toBeGreaterThan(0.15);
      expect(seconds, name).toBeLessThan(1.5 + name.length * 0.2);
    }
  });
  it('treats spellings that sound alike as one clip', () => {
    expect(clipName(' .ui  MI klama. ')).toBe('ui mi klama');
    expect(clipName('mi’o')).toBe("mi'o");
  });
});

describe('words and places', () => {
  const placesOf = (w: string) => Math.max(0, ...[...words.get(w)!.definition.matchAll(/x(\d)/g)].map((m) => Number(m[1])));
  it('has every word card in the dictionary, with places it really has', () => {
    for (const c of cards) {
      if (c.kind !== 'word') continue;
      expect(words.has(c.word), c.word).toBe(true);
      for (const m of c.meaning.matchAll(/x(\d)/g)) expect(Number(m[1]), c.word).toBeLessThanOrEqual(placesOf(c.word));
    }
  });
  it('lists all the places on a places card', () => {
    for (const c of cards) if (c.kind === 'places') expect(c.places.length, c.word).toBe(placesOf(c.word));
  });
  it('never gives two words the same meaning to translate back', () => {
    const asks = cards.flatMap((c) => (c.kind === 'word' && c.ask === 'word' ? [c.meaning] : []));
    expect(asks.filter((m, i) => asks.indexOf(m) !== i)).toEqual([]);
  });
});

describe('sentences', () => {
  const views = shownLojban([course]).flatMap(({ where, text }) => {
    const r = lang.parse(text);
    return r.ok ? [{ where, text, view: viewer.view(r.tree) }] : [];
  });
  it('never fill a place their predicate lacks', () => {
    const notes = (i: Item): string[] => (i.kind === 'bit' ? i.inner.flatMap(notes) : [...i.meanings.flatMap((m) => m.notes), ...i.places.flatMap((p) => p.inner.flatMap(notes)), ...i.bits.flatMap(notes)]);
    expect(views.flatMap(({ where, view }) => view.items.flatMap(notes).filter((n) => n.includes('nothing to do there')).map((n) => `${where}: ${n}`))).toEqual([]);
  });
  it('make a claim when their English is a full sentence', () => {
    const pairs = course.decks.flatMap((d) => [
      ...(d.lesson ?? []).flatMap((b) => (typeof b === 'object' && 'jbo' in b ? [b] : [])),
      ...d.cards.flatMap((c) => (c.kind === 'say' ? [{ jbo: c.text, en: c.en }] : c.kind === 'write' || c.kind === 'think' ? [{ jbo: c.answer, en: c.en }] : c.kind === 'word' && c.example ? [c.example] : c.kind === 'listen' && c.en ? [{ jbo: c.text, en: c.en }] : [])),
    ]);
    const bare = pairs.filter(({ jbo, en }) => {
      if (!/^[A-Z*(].*[.?!)]$/.test(en) || !/\s/.test(jbo)) return false; // a word, a phrase, or a one-word answer
      const r = lang.parse(jbo);
      if (!r.ok) return true;
      const v = viewer.view(r.tree);
      return !v.items.some((i) => i.kind === 'claim') && !v.asides.length;
    });
    expect(bare).toEqual([]);
  });
});

describe('readings and daily prompts', () => {
  it('parse, with dictionary words only', () => {
    const problems = extra.flatMap(({ where, text }) => {
      const r = lang.parse(text);
      // A single little word named in an explanation can't always parse alone.
      if (!r.ok) return /\s/.test(text.trim()) ? [`${where}: ${text}`] : [];
      return lang.words(r.tree).filter((w) => !['cmevla', 'foreign'].includes(w.cls) && !lang.gloss(w.text) && !splitLujvo(lang, w.text)).map((w) => `${where}: ${w.text}`);
    });
    expect(problems).toEqual([]);
  });
  it('say where they come from, in the right words', () => {
    for (const r of readings) {
      expect(r.credit, r.id).toMatch(r.made === 'written' ? /by Claude, an AI/ : r.made === 'quoted' ? /tatoeba\.org.*CC BY 2\.0 FR/ : /Lojban for Beginners.*CC BY 2\.5/);
      expect(r.lines.length, r.id).toBeGreaterThan(5);
      expect(r.lines.every((l) => l.jbo && l.en), r.id).toBe(true);
      expect(r.questions.length, r.id).toBeGreaterThan(1);
      for (const q of r.questions) expect(q.choices[q.answer], `${r.id}: ${q.q}`).toBeTruthy();
      expect(course.units!.some((u) => u.n === r.after), r.id).toBe(true);
    }
    expect(new Set(readings.map((r) => r.id)).size).toBe(readings.length);
  });
  it('has a prompt to answer from the first sentences on', () => {
    expect(prompts.some((p) => p.after === 2)).toBe(true);
    for (const p of prompts) expect(lang.parse(p.jbo).ok, p.jbo).toBe(true);
  });
});

describe('teaching order', () => {
  it('uses a word only once some lesson or card so far has introduced it', () => {
    const known = new Set<string>();
    const learn = (t: string) => clipName(t).split(' ').forEach((w) => known.add(w));
    const problems: string[] = [];
    for (const d of course.decks) {
      for (const b of d.lesson ?? []) {
        for (const m of JSON.stringify(b).matchAll(/«([^»]+)»/g)) learn(m[1]!);
        if (typeof b === 'object' && 'jbo' in b) learn(b.jbo);
      }
      for (const c of d.cards) if (c.kind === 'word' && c.ask === 'meaning') learn(c.word);
      if (d.unit === 1) continue; // the sounds unit plays words for their sound alone
      for (const c of d.cards) {
        const uses = c.kind === 'write' ? [c.answer] : c.kind === 'think' ? [c.answer, c.ask ?? ''] : c.kind === 'say' || c.kind === 'listen' ? [c.text] : c.kind === 'word' && c.example ? [c.example.jbo] : c.kind === 'places' ? [c.word] : [];
        for (const w of uses.flatMap((t) => clipName(t).split(' '))) if (!known.has(w) && /[aeiouy]$/.test(w)) problems.push(`${c.id}: ${w}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('grading writing', () => {
  const grade = (t: string, ...answers: string[]) => gradeWriting(t, answers, lang, viewer).verdict;
  it('accepts every stored answer, and does not need the alternatives that only reorder', () => {
    for (const c of cards) if (c.kind === 'write' || c.kind === 'think') for (const a of [c.answer, ...(c.also ?? [])]) expect(grade(a, c.answer, ...(c.also ?? [])), a).toBe('right');
  });
  it.each([
    ['mi prami do', 'do se prami mi'],
    ['mi prami do', 'fe do fa mi prami'],
    ['mi prami do', 'mi do prami'],
    ['mi klama lo zarci', 'mi cu klama lo zarci ku'],
    ['lo gerku cu viska mi', '.i lo gerku ku viska mi vau'],
    ['mi dunda lo plise lo gerku', 'mi dunda fi lo gerku fe lo plise'],
    ['coi .djan.', 'coi djan'],
  ])('takes %s and %s as the same', (a, b) => expect(grade(b, a)).toBe('right'));
  it.each([
    ['mi prami do', 'do prami mi'],
    ['mi prami do', 'mi prami do ti'],
    ['mi na nelci lo ckafi', 'mi nelci lo ckafi'],
    ["mi tavla zo'e do", 'mi tavla do'],
    ['mi klama lo zarci fu lo karce', 'mi klama lo zarci lo karce'],
    ['mi pu klama', 'mi ba klama'],
    ['xu do tatpi', 'do tatpi'],
    ['ko klama ti', 'do klama ti'],
    ['ci lo gerku cu bajra', 'lo ci gerku cu bajra'],
    ['lo cmalu gerku cu cadzu', 'lo gerku cu cmalu cadzu'],
    ['mi citka gi\'e pinxe', 'mi citka gi\'a pinxe'],
    ['.ui mi klama', '.oi mi klama'],
    ['mi viska lo gerku .i ri viska mi', 'mi viska lo gerku .i mi viska ri'],
    ['lo gerku pe mi cu sipna', 'lo gerku pe do cu sipna'],
    ['lo mamta be mi cu sipna', 'lo mamta be do cu sipna'],
    ['li pa mu', 'li mu pa'],
    ['ti cmalu nixli bo ckule', 'ti cmalu nixli ckule'],
  ])('tells %s from %s', (a, b) => expect(grade(b, a)).toBe('different'));
  it('never counts an answer as right without the «cu» that a description needs', () => {
    // After a pronoun or a name, or before «na», nothing can run together, so «cu» is optional there.
    const needs = cards.flatMap((c) => (c.kind === 'write' && /^(\S+ )?lo (.* )?[^ .']{4,}[aeiou] cu (?!na )/.test(c.answer) ? [c] : []));
    expect(needs.length).toBeGreaterThan(10);
    for (const c of needs) expect(grade(c.answer.replace(' cu ', ' '), c.answer, ...(c.also ?? [])), c.answer).not.toBe('right');
  });
  it('points at the trouble when it is not a sentence', () => {
    const g = gradeWriting('mi klama le', ['mi klama'], lang, viewer);
    expect(g.verdict).toBe('ungrammatical');
  });
  it('says so when a sentence has no main predicate, unless the answer has none either', () => {
    expect(grade('lo gerku pinxe lo djacu', 'lo gerku cu pinxe lo djacu')).toBe('no claim');
    expect(grade('li mu pa', 'li pa mu')).toBe('different');
  });
  it('counts letters that differ', () => expect([distance('klama', 'klama'), distance('kama', 'klama'), distance('klema', 'klama'), distance('do', 'klama')]).toEqual([0, 1, 1, 5]));
});
