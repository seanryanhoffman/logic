import { describe, expect, it } from 'vitest';
import { asksSure, bins, bits, brier, doubted, fact, factsIn, forecasts, judged, makeClaim, makeRange, rangesHeld, refOf, sources, sureOf, toAvoid, tooClose, verdict, type FactFile, type Judged } from '../src/engine/calibration';
import { isPracticeRecord, type PracticeKind, type PracticeRecord } from '../src/engine/practice';
import file from '../content/probability/facts.json';

const facts = file as unknown as FactFile;
/** The same numbers every run. */
function dice(seed: number) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
let n = 0;
const log = (kind: PracticeKind, more: Partial<PracticeRecord> = {}): PracticeRecord => ({ id: `r${++n}`, at: n, kind, course: 'probability', ref: '', durationMs: 0, deviceId: 'a', ...more });

describe('the table of facts', () => {
  it('says where it comes from and when', () => {
    expect(facts.source.url).toMatch(/^https:/);
    expect(facts.source.license).toBeTruthy();
    expect(facts.source.retrieved).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it.each(facts.topics.map((t) => [t.id, t] as const))('%s: every fact has a name, a value and a source, once', (_, t) => {
    for (const s of [t.ask, t.more, t.over, t.under, t.says]) expect(s).toContain('{x}');
    expect(t.facts.length).toBeGreaterThan(15);
    for (const f of t.facts) {
      expect(f[1]).toBeTruthy();
      expect(f[2], f[1]).toBeGreaterThan(0);
      for (const url of sources(f)) expect(url).toMatch(/^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/);
      expect(fact(t, f)).not.toMatch(/[{}]|undefined|NaN/);
    }
    expect(new Set(t.facts.map((f) => f[0])).size).toBe(t.facts.length);
    expect(new Set(t.facts.map((f) => f[1])).size).toBe(t.facts.length);
  });
  it('agrees with a few things anyone can look up', () => {
    const get = (topic: string, name: string) => facts.topics.find((t) => t.id === topic)!.facts.find((f) => f[1] === name)?.[2];
    expect(get('mountain', 'Mount Everest')).toBe(8849);
    expect(get('element', 'gold')).toBe(79);
    expect(get('born', 'Albert Einstein')).toBe(1879);
    expect(get('film', 'The Matrix')).toBe(1999);
    expect(get('building', 'the Eiffel Tower')).toBe(330);
    expect(get('distance', 'London to Paris')).toBeCloseTo(340, -1.5);
    expect(get('area', 'Iceland')).toBeCloseTo(103000, -3);
  });
});

describe('questions', () => {
  it('claims are true or false as the table has it, and never hang on a hair', () => {
    const random = dice(7);
    let yes = 0;
    const seen = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const c = makeClaim(facts.topics, new Set(), random);
      seen.add(c.topic.id);
      if (c.truth) yes++;
      expect(c.text).toMatch(/^[“\p{Lu}\d].*\.$/u);
      expect(c.text).not.toMatch(/[{}]|undefined|NaN/);
      expect(c.text).not.toMatch(/[^.]\.\.$/);
      expect(factsIn(c.ref)).toEqual(c.facts.map((f) => refOf(c.topic, f)));
      const [x, y] = c.facts;
      if (y) {
        expect(c.truth).toBe(x![2] > y[2]);
        expect(tooClose(c.topic, x![2], y[2])).toBe(false);
      } else {
        const [, sign, limit] = /\/([<>])([\d.]+)$/.exec(c.ref)!;
        expect(c.truth).toBe(sign === '>' ? x![2] > Number(limit) : x![2] < Number(limit));
        expect(c.text.replace(/,/g, '')).toContain(limit!);
      }
    }
    expect(seen.size).toBe(facts.topics.length);
    // Neither answer is the safe one.
    expect(yes / 4000).toBeGreaterThan(0.44);
    expect(yes / 4000).toBeLessThan(0.56);
  });
  it('ranges ask for a number the table has', () => {
    const random = dice(3);
    for (let i = 0; i < 500; i++) {
      const r = makeRange(facts.topics, new Set(), random);
      expect(r.text).toMatch(/\?/);
      expect(r.topic.facts).toContain(r.fact);
      expect(factsIn(r.ref)).toEqual([refOf(r.topic, r.fact)]);
    }
  });
  it('leaves out what was asked lately and what was reported', () => {
    const past = [log('doubt', { ref: 'river:Q3392' }), log('claim', { ref: 'river:Q584/Q1653', p: 0.5, right: 1 })];
    const avoid = toAvoid(past);
    expect([...avoid].sort()).toEqual(['river:Q1653', 'river:Q3392', 'river:Q584']);
    const rivers = facts.topics.filter((t) => t.id === 'river');
    const random = dice(5);
    for (let i = 0; i < 500; i++) for (const f of factsIn(makeClaim(rivers, avoid, random).ref)) expect(avoid.has(f)).toBe(false);
  });
});

describe('scores', () => {
  it('match the lessons', () => {
    expect(brier([{ p: 0.8, right: true }])).toBeCloseTo(0.04);
    expect(brier([{ p: 0.8, right: false }])).toBeCloseTo(0.64);
    expect(brier([{ p: 0.5, right: true }, { p: 0.5, right: false }])).toBeCloseTo(0.25);
    expect(bits([{ p: 0.5, right: true }])).toBeCloseTo(1);
    expect(bits([{ p: 0.75, right: false }])).toBeCloseTo(2);
  });
  it('count “20% true” as “80% false”, which changes no score', () => {
    const [j] = judged([log('claim', { ref: 'river:Q1/Q2', p: 0.2, right: 0 })]);
    expect(j).toMatchObject({ p: 0.8, right: true, from: 'claim' });
    expect(brier([j!])).toBeCloseTo(brier([{ p: 0.2, right: false }]));
  });
  it('group answers by how sure they were', () => {
    const js: Judged[] = Array.from({ length: 40 }, (_, i) => ({ p: i < 20 ? 0.6 : 0.9, right: i % 20 < (i < 20 ? 12 : 18), at: i, from: 'claim' }));
    const [low, high] = bins(js);
    expect(low).toMatchObject({ n: 20, right: 12, share: 0.6 });
    expect(high).toMatchObject({ n: 20, right: 18, share: 0.9 });
    for (const b of [low!, high!]) { expect(b.low).toBeLessThan(b.share); expect(b.high).toBeGreaterThan(b.share); }
    expect(bins([...js, { p: 0.5, right: true, at: 1, from: 'claim' }, { p: 1, right: true, at: 1, from: 'claim' }]).reduce((s, b) => s + b.n, 0)).toBe(42);
    expect(verdict(js)).toMatch(/as close as 40 answers/);
    expect(verdict(js.map((j, i) => ({ ...j, p: 0.99, right: i % 2 === 0 })))).toMatch(/surer than you should be/);
    expect(verdict(js.map((j) => ({ ...j, p: 0.6, right: true })))).toMatch(/more than you give yourself credit/);
    expect(verdict(js.slice(0, 3))).toMatch(/few dozen/);
  });
  it('drop answers about a fact reported as wrong', () => {
    const past = [log('claim', { ref: 'river:Q1/Q2', p: 0.9, right: 0 }), log('claim', { ref: 'river:Q3/>50', p: 0.9, right: 1 }), log('range', { ref: 'river:Q2', p: 0.9, right: 0 }), log('range', { ref: 'river:Q4', p: 0.9, right: 1 })];
    expect(judged(past)).toHaveLength(2);
    expect(rangesHeld(past)).toEqual({ held: 1, asked: 2 });
    const now = [...past, log('doubt', { ref: 'river:Q2' })];
    expect([...doubted(now)]).toEqual(['river:Q2']);
    expect(judged(now)).toHaveLength(1);
    expect(rangesHeld(now)).toEqual({ held: 1, asked: 1 });
  });
});

describe('the forecast journal', () => {
  it('counts a forecast once it is settled, by the latest word on it', () => {
    const f = log('forecast', { text: 'It rains', p: 0.3, due: 1000 });
    expect(forecasts([f])).toEqual([{ id: f.id, text: 'It rains', p: 0.3, due: 1000, at: f.at }]);
    expect(judged([f])).toEqual([]);
    const yes = log('outcome', { ref: f.id, right: 1 });
    expect(forecasts([f, yes])[0]!.came).toBe(true);
    expect(judged([f, yes])).toEqual([{ p: 0.7, right: false, at: f.at, from: 'forecast' }]);
    const no = log('outcome', { ref: f.id, right: 0 });
    for (const past of [[f, yes, no], [no, yes, f]]) expect(forecasts(past)[0]!.came).toBe(false);
    const never = log('outcome', { ref: f.id });
    expect(forecasts([f, yes, no, never])[0]!.came).toBeNull();
    expect(judged([f, yes, no, never])).toEqual([]);
  });
});

describe('on review cards', () => {
  const now = new Date(2027, 0, 5, 12);
  const said = (cardId: string, at = now) => ({ ...log('sure'), ...sureOf(cardId, 0.7, true), at: at.getTime() }) as PracticeRecord;
  it('asks a few times a day, once the lessons have begun, about cards seen before', () => {
    const ask = (over = {}) => asksSure({ practice: [], unit: 5, cardId: 'a', reviewed: true, now, ...over });
    expect(ask()).toBe(true);
    expect(ask({ unit: 4 })).toBe(false);
    expect(ask({ reviewed: false })).toBe(false);
    expect(ask({ practice: [said('a')] })).toBe(false);
    expect(ask({ practice: ['b', 'c', 'd', 'e'].map((c) => said(c)) })).toBe(true);
    expect(ask({ practice: ['b', 'c', 'd', 'e', 'f'].map((c) => said(c)) })).toBe(false);
    expect(ask({ practice: ['b', 'c', 'd', 'e', 'f'].map((c) => said(c, new Date(2027, 0, 4, 12))) })).toBe(true);
  });
  it('makes a record the log accepts', () => expect(isPracticeRecord(said('a'))).toBe(true));
});
