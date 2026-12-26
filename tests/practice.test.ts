import { describe, expect, it } from 'vitest';
import { bridgePrompt, correctionNote, readReply, startedLessons, studiedWords, TOPICS } from '../src/engine/bridge';
import { drillsFor, makeDrill, median, type DrillKind } from '../src/engine/drill';
import { isPracticeRecord, promptFor, shareKnown, unitReached, wordsMet, type JournalPrompt } from '../src/engine/practice';
import { computeProgress } from '../src/engine/progress';
import type { CourseDef } from '../src/engine/types';
import fol from '../content/fol/course.json';
import lojban from '../content/lojban/course.json';

const jbo = lojban as unknown as CourseDef;
const logic = fol as unknown as CourseDef;
const everything = (c: CourseDef) => new Set(c.decks.flatMap((d) => d.cards.map((k) => k.id)));
const upTo = (c: CourseDef, unit: number) => new Set(c.decks.filter((d) => d.unit! <= unit).flatMap((d) => d.cards.map((k) => k.id)));

describe('drills', () => {
  it('open only once there is enough studied material', () => {
    expect(drillsFor(jbo, new Set())).toEqual([]);
    expect(drillsFor(jbo, everything(jbo))).toEqual(['meaning', 'ear', 'places']);
    expect(drillsFor(logic, everything(logic))).toEqual(['rules']);
  });
  it.each([[jbo, 'meaning'], [jbo, 'ear'], [jbo, 'places'], [logic, 'rules']] as [CourseDef, DrillKind][])('$1.id questions of kind %s have one right answer among different choices', (course, kind) => {
    const next = makeDrill(kind, course, everything(course));
    let last = '';
    for (let i = 0; i < 400; i++) {
      const q = next();
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      expect(Boolean(q.ask || q.say || q.proof)).toBe(true);
      expect(q.from).not.toBe(last);
      last = q.from;
    }
  });
  it('asks only about words already studied, and marks the right meaning', () => {
    const studied = upTo(jbo, 2);
    const known = new Map(jbo.decks.flatMap((d) => d.cards).flatMap((c) => (c.kind === 'word' && studied.has(c.id) ? [[c.word, c.meaning]] : [])));
    const next = makeDrill('ear', jbo, studied);
    for (let i = 0; i < 200; i++) {
      const q = next();
      expect(q.options[q.answer]).toBe(known.get(q.say!));
      for (const o of q.options) expect([...known.values()]).toContain(o);
    }
  });
  it('never lets the shape of a choice give the answer away', () => {
    const next = makeDrill('ear', jbo, everything(jbo));
    for (let i = 0; i < 200; i++) expect(new Set(next().options.map((o) => /\bx1\b/.test(o))).size).toBe(1);
  });
  it('takes the middle of the times', () => expect([median([]), median([5]), median([9, 1, 5]), median([1, 3])]).toEqual([undefined, 5, 5, 2]));
});

describe('daily prompts', () => {
  const prompts: JournalPrompt[] = [2, 2, 5].map((after, i) => ({ jbo: `p${i}`, en: '', after }));
  it('stay the same all day, move on the next, and wait for the grammar they need', () => {
    const day = (d: number, h: number) => new Date(2026, 5, d, h);
    expect(promptFor(prompts, 2, day(1, 0))).toBe(promptFor(prompts, 2, day(1, 23)));
    expect(promptFor(prompts, 2, day(1, 9))).not.toBe(promptFor(prompts, 2, day(2, 9)));
    const seen = new Set(Array.from({ length: 12 }, (_, i) => promptFor(prompts, 2, day(1 + i, 9))!.jbo));
    expect([...seen].sort()).toEqual(['p0', 'p1']);
    expect(promptFor(prompts, 0, day(1, 9))!.jbo).toBe('p0');
  });
  it('knows the unit reached', () => {
    expect(unitReached(jbo, new Set())).toBe(0);
    expect(unitReached(jbo, upTo(jbo, 4))).toBe(4);
  });
});

describe('words met', () => {
  it('counts lesson words and studied cards, and takes names as known', () => {
    const met = wordsMet(jbo, upTo(jbo, 2));
    expect(met.has('prami')).toBe(true);
    expect(met.has('zmadu')).toBe(false);
    expect(shareKnown([{ jbo: 'la .alis. cu prami mi' }], met)).toBe(1);
    expect(shareKnown([{ jbo: 'mi zmadu' }], met)).toBe(0.5);
  });
});

describe('the bridge to Claude', () => {
  it('sends the words studied and nothing about the person', () => {
    const studied = upTo(jbo, 2);
    const text = bridgePrompt(TOPICS[2]!, studiedWords(jbo, studied), startedLessons(jbo, studied));
    expect(text).toMatch(/Words I know: .*\bgerku\b/);
    expect(text).not.toMatch(/\bzmadu\b/);
    expect(text).toMatch(/animals/);
  });
  it('reads a pasted answer however it is marked up', () => {
    const r = readReply('C: small slip\n**J:** xu do nelci lo mlatu\n- E: Do you like cats?\n> J: `mi nelci`\nN: mlatu = cat\n\nHere we go');
    expect(r).toEqual([
      { kind: 'note', text: 'small slip' }, { kind: 'jbo', text: 'xu do nelci lo mlatu' }, { kind: 'en', text: 'Do you like cats?' },
      { kind: 'jbo', text: 'mi nelci' }, { kind: 'new', text: 'mlatu = cat' }, { kind: 'other', text: 'Here we go' },
    ]);
  });
  it('writes a note about the rejected lines only when there are some', () => {
    expect(correctionNote([])).toBe('');
    expect(correctionNote([{ text: 'mi nelci lo', stuck: '' }])).toMatch(/rejected this line:\nJ: mi nelci lo\n/);
  });
});

describe('practice records', () => {
  const p = { id: 'a', at: Date.UTC(2026, 5, 10, 12), kind: 'journal' as const, course: 'lojban', ref: '', text: 'mi gleki', durationMs: 3 * 3_600_000, deviceId: 'd' };
  it('are checked before they are imported', () => {
    expect(isPracticeRecord(p)).toBe(true);
    for (const bad of [{ ...p, id: '' }, { ...p, at: 'x' }, { ...p, kind: 'x' }, { ...p, durationMs: undefined }, { ...p, right: -1 }, null]) expect(isPracticeRecord(bad)).toBe(false);
  });
  it('count toward the week, but a screen left open for hours does not', () => {
    const r = computeProgress({ courses: [jbo], records: [], practice: [p], states: new Map(), now: new Date(p.at), newCardsPerDay: 20 });
    expect([r.language.lines, r.minutesLast7, r.daysStudiedLast30]).toEqual([1, 10, 1]);
  });
});
