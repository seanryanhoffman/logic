import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brackets } from '../src/lang/lojprob/compact';
import { decibansOf, inWords, odds, percent } from '../src/lang/lojprob/decibans';
import { TrapChecker } from '../src/lang/lojprob/traps';
import { showClause, Slip, Translator, Unsupported, type ScaleWord } from '../src/lang/lojprob/translate';
import { followUpdate } from '../src/lang/lojprob/update';
import { readSuite } from '../src/lang/suite';
import { loadLanguage } from './packs';

// Holds this app's reading of Lojprob to the Lojprob repository's own records: the tree and the
// meaning of every sentence, which trap each trap sentence is, and the sums of every update.

interface Sentence {
  id: string;
  kind: 'good' | 'bad' | 'trap';
  text: string;
  category?: string;
  formal?: string[];
  expect_tree?: string;
}
const json = <T,>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
const cases = json<Sentence[]>('packs/lojprob/source/cases.json');
const corpus = json<{ sentences: Sentence[] }>('packs/lojprob/source/corpus.json').sentences;
const sentences = [...cases, ...corpus];
const scale = json<ScaleWord[]>('packs/lojprob/scale.json');
const [lojprob, lojban] = await Promise.all([loadLanguage('packs/lojprob'), loadLanguage('packs/lojban')]);
const translator = new Translator(scale);
const traps = new TrapChecker(lojprob, translator);
const NEW = /(^|\s)\.?(la'a'o|cu'o'o|ja'o'o|ku'a'o)(?=\s|$)/;

const tree = (text: string) => {
  const r = lojprob.parse(text);
  if (!r.ok) throw new Error(`does not parse: ${text}`);
  return r.tree;
};
const lines = (text: string) => translator.clauses(tree(text)).map(showClause);

describe('Lojprob sentences', () => {
  it('parse with the recorded tree, and the bad ones don’t parse', () => {
    expect(sentences.length).toBe(207);
    for (const s of sentences) {
      const r = lojprob.parse(s.text);
      expect(r.ok, s.id).toBe(s.kind !== 'bad');
      if (r.ok) expect(brackets(r.tree), s.id).toBe(s.expect_tree);
    }
  });

  it('are read by standard camxes exactly the same way when they use no new word, and rejected when they do', () => {
    let plain = 0;
    for (const s of sentences.filter((x) => x.kind !== 'bad')) {
      const std = lojban.parse(s.text);
      expect(std.ok, s.id).toBe(!NEW.test(s.text));
      if (!std.ok) continue;
      plain++;
      expect(JSON.stringify(std.tree) === JSON.stringify(tree(s.text)), s.id).toBe(true);
    }
    expect(plain).toBe(39);
  });

  it('leave every Lojban sentence in the Lojban pack’s own suite as it was', () => {
    for (const { text } of readSuite(readFileSync('packs/lojban/suite/good.txt', 'utf8'))) {
      const std = lojban.parse(text);
      expect(std.ok && JSON.stringify(std.tree) === JSON.stringify(tree(text)), text).toBe(true);
    }
  });

  it('mean what the repository says they mean', () => {
    const formal = corpus.filter((s) => s.kind === 'good');
    expect(formal.length).toBe(111);
    for (const s of formal) expect(lines(s.text), s.id).toEqual(s.formal);
  });

  it('mean what the repository’s translator tests say', () => {
    const expected: Record<string, string[]> = {
      'lahaho-negative': ['ATT dB[speaker](¬klama(listener)) = -3'],
      'lahaho-decimal': ['ATT dB[speaker](FUT carvi) = 3.5'],
      'lahaho-question': ['ASK dB[listener](FUT carvi) = ?'],
      'lahaho-after-sumti': ['ATT dB[speaker](klama(speaker, lo zarci)) = 3 {focus: speaker}'],
      'lahaho-after-selbri': ['ATT dB[speaker](klama(speaker, lo zarci)) = 3 {focus: klama}'],
      'lahaho-with-laha': ['ATT dB[speaker](FUT carvi) = 10'],
      'lahaho-range': ['ATT dB[speaker](FUT carvi) ≥ 3', 'ATT dB[speaker](FUT carvi) ≤ 10'],
      'lahaho-first-sentence': ['ATT dB[speaker](bilma(alis)) = 3', 'ASSERT bilma(bob)'],
      'laha-rain': ['ATT dB[speaker](FUT carvi) > 0'],
      'laha-nai-cai-rain': ['ATT dB[speaker](FUT carvi) < -15.5'],
      'laha-cuhi-coin': ["ATT dB[speaker](sedja'o(lo sicni)) ∈ (-1.5, 1.5)"],
      'cuhoho-yes-no': ['ASK dB[listener](FUT carvi) = 3'],
      'cuhoho-tense': ['ASSERT dB[speaker@past](FUT carvi) = 3'],
      'cuhoho-range': ['ASSERT (dB[speaker](FUT carvi) ≥ 3) ∧ (dB[speaker](FUT carvi) ≤ 10)'],
      'cuhoho-connected': ['ASSERT dB[speaker](carvi) = 3', 'ASSERT dB[speaker](snime) = -10'],
      'cuhoho-nested': ['ASSERT jinvi(speaker, [dB[speaker](FUT carvi) = 3])'],
      'cuho-percent': ['ASSERT P[speaker](FUT carvi) = 0.5'],
      'jahoho-rival': ['ASSERT W[speaker](kafke(alis) ⇒ bilma(alis) vs ¬bilma(alis)) = 7'],
      'jahoho-question': ['ASK W[listener](kafke(alis) ⇒ bilma(alis)) = ?'],
      'kuhaho-rival': ['ASSERT OV[speaker](kafke(alis), tatpi(alis) ⇒ bilma(alis) vs ¬bilma(alis)) = 3'],
      'update-chain-three': [
        'ATT dB[speaker](bilma(alis)) = -2',
        'ASSERT W[speaker](glare(alis) ⇒ bilma(alis)) = 6',
        'ASSERT OV[speaker](glare(alis), kafke(alis) ∧ tatpi(alis) ⇒ bilma(alis)) = 2',
        'ATT dB[speaker](bilma(alis)) = 2',
        'EVID conclude: bilma(alis)',
      ],
      'quant-most': ['ASSERT MOST x ∈ lo cipni: vofli(x)'],
    };
    for (const [id, want] of Object.entries(expected)) expect(lines(cases.find((c) => c.id === id)!.text), id).toEqual(want);
    for (const id of ['trap-lahaho-two-numbers', 'trap-dropped-o-cuhoo', 'trap-laha-mismatch']) expect(() => lines(cases.find((c) => c.id === id)!.text), id).toThrow(Slip);
    // Everything else is translated or said to be outside the core; nothing crashes.
    for (const c of cases.filter((x) => x.kind === 'good')) {
      try { lines(c.text); } catch (e) { expect(e, c.id).toBeInstanceOf(Unsupported); }
    }
  });
});

describe('the trap checker', () => {
  const rules = (text: string) => traps.check(text).map((f) => f.rule);
  const TRAPS: Record<string, string> = {
    'trap-jahoho-rival-no-kei': 'missing-kei', 'trap-jahoho-background-no-kei': 'missing-kei', 'trap-cuhoho-holder-no-kei': 'missing-kei', 'trap-overlap-no-kei': 'missing-kei',
    'trap-lahaho-at-end': 'end-indicator', 'trap-end-indicator': 'end-indicator',
    'trap-dropped-o-lahao': 'dropped-o', 'trap-dropped-o-cuhoo': 'dropped-o', 'trap-dropped-o-bob': 'dropped-o',
    'trap-kuhaho-chain-e': 'overlap-with-e', 'trap-chain-with-e': 'overlap-with-e',
    'trap-lahaho-two-numbers': 'slip', 'trap-two-numbers-bob': 'slip', 'trap-laha-mismatch': 'slip', 'trap-rough-mismatch': 'slip',
    'trap-sei-no-sehu': 'sei-no-sehu', 'trap-cuho-for-cuhoho': 'fraction-decibans', 'trap-zo-for-zero': 'zo-in-number',
  };

  it('is silent on every good sentence', () => {
    for (const s of sentences.filter((x) => x.kind === 'good')) expect(rules(s.text), s.id).toEqual([]);
  });

  it('finds the right trap in every trap sentence', () => {
    const all = sentences.filter((s) => s.kind === 'trap');
    expect(all.map((s) => s.id).sort()).toEqual(Object.keys(TRAPS).sort());
    for (const s of all) expect(rules(s.text), s.id).toContain(TRAPS[s.id]);
  });

  it('says when a sentence doesn’t parse, with hints', () => {
    for (const s of sentences.filter((x) => x.kind === 'bad')) expect(rules(s.text)[0], s.id).toBe('no-parse');
    expect(rules("ci la'a'u ba carvi")).toContain('spelling');
    expect(rules("ci lei'a ba carvi")).toContain('placeholder');
    expect(rules("ci cu'o'o ba carvi")).toContain('wrong-role');
    expect(rules('re lo sozo gerku cu xagji')).toContain('zo-in-number');
    expect(rules("ci la'a'o la .bob. ba klama")).toEqual([]);
  });

  it('look at the whole number, however its digits are written', () => {
    for (const n of ['pibi', 'pi bi', 'nopibi', 'no pi bi']) {
      expect(rules(`lo nu do ba klama cu ${n} cu'o`), n).toEqual([]);
      expect(rules(`lo nu do ba klama cu ${n} cu'o'o`), n).toEqual(['fraction-decibans']);
    }
    expect(rules("lo nu do ba klama cu bi pi mu cu'o")).toContain('dropped-o');
  });
  it('takes numbers apart', () => {
    expect(['pano', "ni'uze", 'sozo', 'klama'].map((w) => traps.numberParts(w))).toEqual([['pa', 'no'], ["ni'u", 'ze'], null, null]);
  });
});

describe('following an update', () => {
  const follow = (text: string) => followUpdate(translator.clauses(tree(text)));
  const passage = (id: string) => sentences.find((s) => s.id === id)!.text;

  it('adds up every updating passage in the corpus', () => {
    let checked = 0;
    for (const s of corpus.filter((x) => x.category === 'updating')) {
      const u = follow(s.text);
      if (!u || s.id === 'question-then-update') continue;
      checked++;
      expect(u.addsUp, `${s.id}: ${JSON.stringify(u)}`).toBe(true);
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('shows the running total', () => {
    const u = follow(passage('three-clue-chain-update'))!;
    expect(u.steps.map((s) => [s.kind, s.says, s.total])).toEqual([
      ['start', '−10', -10], ['clue', '+7', -3], ['clue', '+4', 1], ['overlap', '−3', -2], ['clue', '+6', 4], ['overlap', '−2', 2], ['belief', '+2', 2],
    ]);
    expect([u.clues, u.overlapsUnsaid, u.claim]).toEqual([3, false, 'bilma(bob)']);
  });

  it('catches a wrong sum, a missing ending, a clue about something else and an overlap nobody asked about', () => {
    const start = "no la'a'o ba carvi .i lo nu lo tsani cu grusi cu ci ja'o'o lo nu ba carvi";
    expect(follow(`${start} .i ja'o vo la'a'o ba carvi`)!.addsUp).toBe(false);
    expect(follow(`${start} .i ja'o la'aru'e ba carvi`)!.addsUp).toBe(true);
    expect(follow(start)).toMatchObject({ addsUp: false, problem: expect.stringMatching(/ends up/) as string });
    expect(follow("no la'a'o ba snime .i lo nu lo tsani cu grusi cu ci ja'o'o lo nu ba carvi .i ja'o ci la'a'o ba snime")).toMatchObject({ addsUp: false, problem: expect.stringMatching(/another claim/) as string });
    expect(follow(`${start} .i lo nu lo tsani cu manku cu vo ja'o'o lo nu ba carvi .i ja'o ze la'a'o ba carvi`)).toMatchObject({ addsUp: true, overlapsUnsaid: true });
    expect(follow('mi klama')).toBeNull();
  });
});

describe('decibans in words', () => {
  it('agree with the lexicon’s anchors and with the arithmetic', () => {
    for (const s of scale.filter((x) => x.about)) {
      expect(odds(s.db).replace(' to ', ' : ')).toBe(s.odds);
      expect(percent(s.db)).toBe(`${s.percent}%`);
    }
    for (let db = -30; db <= 30; db++) {
      const [a, b] = odds(db).replace(/,/g, '').split(' to ').map(Number);
      expect(Math.abs(decibansOf(a!, b!) - db), `${db}: ${odds(db)}`).toBeLessThan(0.3);
    }
    expect([inWords(3), inWords(0), inWords(-10), inWords(-3.5), inWords(30)]).toEqual(['+3 dB, 2 to 1 (67%)', '0 dB, even odds (50%)', '−10 dB, 1 to 10 (9%)', '−3.5 dB, 1 to 2.2 (31%)', '+30 dB, 1,000 to 1 (99.9%)']);
  });
});
