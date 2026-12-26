import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardDef, CourseDef, DeckDef } from '../src/engine/types';
import { clipName, shownLojban } from '../src/lang/audio';
import { LojbanViewer, type Item } from '../src/lang/lojban/view';
import { gradeWriting } from '../src/lang/lojban/grade';
import { splitLujvo } from '../src/lang/lojban/lujvo';
import { decibansOf } from '../src/lang/lojprob/decibans';
import { passage, readerOf } from '../src/lang/lojprob/reader';
import type { ScaleWord } from '../src/lang/lojprob/translate';
import { evaluate } from '../src/prob/num';
import { loadLanguage } from './packs';

// Holds the Lojprob course to what it teaches: no sentence falls into the traps outside the lessons
// about them, every change of mind adds up, words are taught before they're used, and the answers
// taken from the Lojprob repository's course are worked out again.

const json = <T,>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
const course = json<CourseDef>('content/lojprob/course.json');
const lojbanCourse = json<CourseDef>('content/lojban/course.json');
const scale = json<(ScaleWord & { odds: string; percent: string })[]>('packs/lojprob/scale.json');
const lang = await loadLanguage('packs/lojprob');
const viewer = new LojbanViewer(lang);
const reader = readerOf(lang, scale);
const cards = course.decks.flatMap((d) => d.cards);
const NEW = /(^|\s)(la'a'o|cu'o'o|ja'o'o|ku'a'o)(?=\s|$)/;

/** Whole sentences a deck puts forward as right: lesson examples and the answers of its cards. */
const sentencesOf = (d: DeckDef): string[] => [
  ...(d.lesson ?? []).flatMap((b) => (typeof b === 'object' && 'jbo' in b ? [b.jbo] : [])),
  ...d.cards.flatMap(answersOf),
];
const answersOf = (c: CardDef): string[] =>
  c.kind === 'write' ? [c.answer, ...(c.also ?? [])] : c.kind === 'say' || c.kind === 'listen' ? [c.text] : c.kind === 'word' && c.example ? [c.example.jbo] : c.kind === 'update' ? c.solution : [];

describe('the Lojprob course’s sentences', () => {
  it('fall into no trap, except the examples in the lessons about traps', () => {
    const found = course.decks.flatMap((d) => (d.unit === 6 ? d.cards.flatMap(answersOf) : sentencesOf(d)).flatMap((t) => reader.read(t).findings.map((f) => `${d.id}: ${t} → ${f.rule}`)));
    expect(found).toEqual([]);
  });
  it('show real traps in the lessons about traps', () => {
    for (const d of course.decks.filter((x) => x.unit === 6)) {
      const caught = (d.lesson ?? []).filter((b) => typeof b === 'object' && 'jbo' in b && reader.read(b.jbo).findings.length > 0);
      expect(caught.length, d.id).toBeGreaterThanOrEqual(4);
    }
  });
  it('mean something the app can put as claims, wherever they use a Lojprob word', () => {
    const silent = course.decks.filter((d) => d.unit !== 6).flatMap((d) => sentencesOf(d).filter((t) => NEW.test(t) && !reader.read(t).clauses).map((t) => `${d.id}: ${t}`));
    expect(silent).toEqual([]);
  });
  it('use a word only once some lesson or card so far has introduced it', () => {
    const known = new Set(shownLojban([lojbanCourse]).flatMap((s) => clipName(s.text).split(' ')));
    const problems: string[] = [];
    for (const d of course.decks) {
      const taught = d.cards.flatMap((c) => (c.kind === 'word' ? [c.word] : []));
      const said = (d.lesson ?? []).flatMap((b) => [...JSON.stringify(typeof b === 'object' && 'jbo' in b ? b.en : b).matchAll(/«([^»]+)»/g)].flatMap((m) => clipName(m[1]!).split(' ')));
      for (const w of [...taught, ...said]) known.add(w);
      for (const t of sentencesOf(d)) for (const w of clipName(t).split(' ')) {
        // Digits run together («pano») are read as the digits they're made of.
        const digits = /^(no|pa|re|ci|vo|mu|xa|ze|bi|so|pi)+(zo)?$/.test(w); // «sozo» is the trap about «zo»
        if (!known.has(w) && !digits && /[aeiouy]$/.test(w) && !splitLujvo(lang, w)) problems.push(`${d.id}: ${w} in ${t}`);
      }
    }
    expect(problems).toEqual([]);
  });
  it('never fill a place their predicate lacks, outside the lessons about traps', () => {
    const notes = (i: Item): string[] => (i.kind === 'bit' ? i.inner.flatMap(notes) : [...i.meanings.flatMap((m) => m.notes), ...i.places.flatMap((p) => p.inner.flatMap(notes)), ...i.bits.flatMap(notes)]);
    for (const d of course.decks.filter((x) => x.unit !== 6)) for (const t of sentencesOf(d)) {
      const r = lang.parse(t);
      expect(r.ok, t).toBe(true);
      if (r.ok) expect(viewer.view(r.tree).items.flatMap(notes).filter((n) => n.includes('nothing to do there')), t).toEqual([]);
    }
  });
});

describe('changes of mind', () => {
  it('add up wherever a lesson tells one', () => {
    let told = 0;
    for (const d of course.decks) {
      const runs: string[][] = [[]];
      for (const b of d.lesson ?? []) (typeof b === 'object' && 'jbo' in b ? runs.at(-1)!.push(b.jbo) : runs.push([]));
      for (const run of runs) {
        const u = run.some((t) => t.startsWith("ja'o")) ? reader.read(passage(run)).update : null;
        if (!u) continue;
        told++;
        expect(u, passage(run)).toMatchObject({ addsUp: true, overlapsUnsaid: false });
      }
    }
    expect(told).toBeGreaterThanOrEqual(11);
  });
  it('add up in every card that asks for one, and the answer grades right', () => {
    const updates = cards.flatMap((c) => (c.kind === 'update' ? [c] : []));
    expect(updates.length).toBeGreaterThanOrEqual(12);
    for (const c of updates) expect(reader.gradeUpdate(passage(c.solution), c.solution, c.own), c.id).toMatchObject({ verdict: 'right', problems: [] });
  });
  it('may end with a rough word that covers the total, but not start or continue differently', () => {
    const c = cards.find((x) => x.id === 'lojprob/two-clues/bob')!;
    if (c.kind !== 'update') throw new Error('wrong kind');
    const grade = (s: string[]) => reader.gradeUpdate(passage(s), c.solution).verdict;
    expect(grade(c.solution.with(-1, "ja'o la'aru'e la .bob. cu bilma"))).toBe('right');
    expect(grade(c.solution.with(-1, "ja'o la'asai la .bob. cu bilma"))).toBe('wrong');
    expect(grade(c.solution.with(0, "ni'u mu la'a'o la .bob. cu bilma").with(-1, "ja'o xa la'a'o la .bob. cu bilma"))).toBe('different');
  });
  it('wonder about the sign when clues against a claim share something', () => {
    const ILL = 'lo nu la .bob. cu bilma';
    const story = (overlap: string, end: string) => ["no la'a'o la .bob. cu bilma", `lo nu la .bob. cu bajra cu ni'u xa ja'o'o ${ILL}`, `lo nu la .bob. cu gunka cu ni'u xa ja'o'o ${ILL}`, `lo nu la .bob. cu gunka cu ${overlap} ku'a'o lo nu la .bob. cu bajra kei ${ILL}`, `ja'o ${end} la'a'o la .bob. cu bilma`];
    expect(reader.read(passage(story("ni'u vo", "ni'u bi"))).update).toMatchObject({ addsUp: true, signDoubt: false });
    expect(reader.read(passage(story('vo', "ni'u paxa"))).update).toMatchObject({ addsUp: true, signDoubt: true });
    for (const c of cards) if (c.kind === 'update') expect(reader.read(passage(c.solution)).update!.signDoubt, c.id).toBe(false);
  });
  it('need three clues in the capstone’s own story', () => {
    const own = cards.find((c) => c.id === 'lojprob/capstone/own')!;
    if (own.kind !== 'update') throw new Error('wrong kind');
    expect(own.own).toBe(3);
    expect(reader.gradeUpdate(passage(own.solution.filter((s) => !s.includes('bajra')).with(-1, "ja'o vo la'a'o lo gerku cu bilma")), own.solution, 3).verdict).toBe('wrong');
  });
});

describe('writing', () => {
  it('grades each stored answer right', () => {
    for (const c of cards) if (c.kind === 'write') for (const a of [c.answer, ...(c.also ?? [])]) expect(gradeWriting(a, [c.answer, ...(c.also ?? [])], lang, viewer).verdict, a).toBe('right');
  });
  it('has the numbers of the English in the Lojban', () => {
    for (const c of cards) {
      if (c.kind !== 'write') continue;
      const wanted = [...c.en.replace(/^Repair.*/, '').matchAll(/([+−])(\d+)/g)].map((m) => (m[1] === '−' ? -1 : 1) * Number(m[2]));
      if (!wanted.length || /rough word/.test(c.en)) continue;
      const DIGIT = ['no', 'pa', 're', 'ci', 'vo', 'mu', 'xa', 'ze', 'bi', 'so'];
      const got = [...c.answer.matchAll(/(ni'u )?((?:no|pa|re|ci|vo|mu|xa|ze|bi|so)+) (?:la'a'o|cu'o'o|ja'o'o|ku'a'o)/g)].map((m) => (m[1] ? -1 : 1) * Number(m[2]!.match(/../g)!.map((x) => DIGIT.indexOf(x)).join('')));
      expect(got, c.id).toEqual(wanted);
    }
  });
});

describe('the Lojprob repository’s own material', () => {
  interface Drill { id: string; type: string; answer: string | number; sentence?: string; choices?: string[]; check?: { update?: { start: number; add: number[]; subtract: number[] }; db_of_odds?: [number, number]; percent_of_db?: number; anchor_of?: string; band_of_db?: number; odds_of_db?: number } }
  const drills = json<{ lessons: { drills: Drill[] }[] }>('packs/lojprob/source/course.json').lessons.flatMap((l) => l.drills);
  const plain = (s: string) => s.replace(/[«»`]/g, '').toLowerCase();
  const find = (id: string) => cards.find((c) => c.id.endsWith(`/${id}`));

  it('is all here: 25 drills, each asking for the same answer', () => {
    expect(drills.length).toBe(25);
    for (const d of drills) {
      const c = find(d.id);
      if (d.type === 'number') {
        if (c?.kind !== 'number') throw new Error(`${d.id} is not a number card`);
        expect(Number(c.answer), d.id).toBe(d.answer);
        const { check } = d;
        const again = check?.update ? check.update.start + sum(check.update.add) - sum(check.update.subtract)
          : check?.db_of_odds ? decibansOf(...check.db_of_odds)
            : check?.percent_of_db !== undefined ? 100 / (1 + 10 ** (-check.percent_of_db / 10))
              : scale.find((s) => s.form === "la'asai")!.db!;
        expect(Math.abs(again - Number(c.answer)), d.id).toBeLessThan(0.06);
      } else {
        if (c?.kind !== 'choice') throw new Error(`${d.id} is not a choice card`);
        if (d.type === 'choose') expect(plain(c.choices[c.answer]!), d.id).toContain(plain(String(d.answer)));
        const db = d.check?.band_of_db;
        if (db !== undefined) {
          const w = scale.find((s) => s.form === plain(c.choices[c.answer]!))!;
          expect(db > (w.min ?? -Infinity) && db < (w.max ?? Infinity), d.id).toBe(true);
        }
        if (d.check?.odds_of_db !== undefined) {
          const [a, b] = c.choices[c.answer]!.split(' to ').map(Number) as [number, number];
          expect(Math.abs(decibansOf(a, b) - d.check.odds_of_db), d.id).toBeLessThan(0.1);
        }
      }
    }
  });
  it('gives the rough words their own numbers, in the table and on the cards', () => {
    const table = JSON.stringify(course.decks.find((d) => d.id === 'rough-words')!.lesson);
    for (const w of scale.filter((s) => s.about !== undefined && /cai|sai|ru'e|cu'i/.test(s.form))) {
      const c = cards.find((x) => x.kind === 'basic' && x.front.startsWith(`«${w.form}»`));
      if (c?.kind !== 'basic') throw new Error(w.form);
      const db = `${w.db > 0 ? '+' : w.db < 0 ? '−' : ''}${Math.abs(w.db)}`;
      expect(c.back, w.form).toMatch(new RegExp(`^${db.replace('+', '\\+')} dB: .*${w.percent}`));
      expect(table, w.form).toContain(`["«${w.form}»","${db}"`);
    }
  });
});
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('numbers', () => {
  it('that are given as sums come to what the explanation says', () => {
    for (const c of cards) {
      if (c.kind !== 'number' || !c.explain) continue;
      const said = [...c.explain.matchAll(/= ([+−]?\d+)/g)].at(-1);
      if (!said || !/[+-]/.test(c.answer.slice(1))) continue;
      expect(evaluate(c.answer).x, c.id).toBe(Number(said[1]!.replace('−', '-')));
    }
  });
});
