import type { Language } from '../pack';
import { TrapChecker, type Finding } from './traps';
import { showClause, Slip, Translator, Unsupported, type Clause, type ScaleWord } from './translate';
import { followUpdate, updateClaims, type Update } from './update';

// Everything the app says about a Lojprob text, in one place: whether it parses, the traps in it,
// what it claims, and whether a change of mind in it adds up.

export interface Reading {
  ok: boolean;
  findings: Finding[];
  /** What it claims, or null when that's outside what the translator covers. */
  clauses: Clause[] | null;
  update: Update | null;
}

export interface UpdateGrade {
  verdict: 'right' | 'different' | 'wrong';
  reading: Reading;
  /** What stands in the way, in the learner's terms. */
  problems: string[];
}

export interface Reader {
  read(text: string): Reading;
  /** Whether two texts make the same claims in the same order. */
  same(a: string, b: string): boolean;
  /** A passage against the card's own: `different` when it adds up but tells another story. */
  gradeUpdate(text: string, solution: readonly string[], own?: number): UpdateGrade;
}

/** Sentences as one text. */
export const passage = (sentences: readonly string[]): string => sentences.join(' .i ');

export function readerOf(lang: Language, scale: readonly ScaleWord[]): Reader {
  const translator = new Translator(scale);
  const traps = new TrapChecker(lang, translator);
  const clausesOf = (text: string): Clause[] | null => {
    const r = lang.parse(text);
    if (!r.ok) return null;
    try {
      return translator.clauses(r.tree);
    } catch (e) {
      if (e instanceof Slip || e instanceof Unsupported) return null;
      throw e;
    }
  };
  const read = (text: string): Reading => {
    const findings = traps.check(text);
    const clauses = clausesOf(text);
    return { ok: findings[0]?.rule !== 'no-parse', findings, clauses, update: clauses && followUpdate(clauses) };
  };
  const lines = (text: string) => clausesOf(text)?.map(showClause).join('\n');
  return {
    read,
    same: (a, b) => {
      const x = lines(a);
      return x !== undefined && x === lines(b);
    },
    gradeUpdate(text, solution, own) {
      const reading = read(text);
      const { update } = reading;
      const problems = reading.findings.map((f) => f.message);
      if (reading.ok && !problems.length) {
        if (!reading.clauses) problems.push('It’s grammatical, but it uses something that the app can’t turn into claims. Keep to the patterns from the lessons.');
        else if (!update) problems.push('A change of mind needs a belief to start from and at least one clue (a sentence with «ja\'o\'o»).');
        else if (update.problem) problems.push(update.problem);
        else if (!update.addsUp) problems.push('The sum doesn’t come to what you say. Follow the total below.');
        else if (own !== undefined && update.clues < own) problems.push(`Use at least ${own} clues. This has ${update.clues}.`);
        else if (own !== undefined && update.overlapsUnsaid) problems.push('Two clues are weighed on their own, and nothing says how far they overlap. Say it with «ku\'a\'o», even if it’s zero.');
      }
      if (problems.length) return { verdict: 'wrong', reading, problems };
      if (own !== undefined) return { verdict: 'right', reading, problems };
      // The same start, clues and overlaps. It adds up already, so the end may be a number or a rough word.
      const claims = (c: Clause[] | null) => updateClaims(c ?? []).sort().join('\n');
      return { verdict: claims(reading.clauses) === claims(clausesOf(passage(solution))) ? 'right' : 'different', reading, problems };
    },
  };
}
