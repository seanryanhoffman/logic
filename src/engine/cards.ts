import { parseBarProof, ruleWord } from '../logic/barproof';
import { compare, type Interpretation } from '../logic/models';
import { tryParse } from '../logic/parse';
import { ALL_RULES, checkProof, normalizeRuleName, TFL_BASIC, TFL_DERIVED, type ProofLineInput } from '../logic/proof';
import { isTFL, signatureOf, type Formula } from '../logic/syntax';
import { classify, entailsTFL, equivalentTFL, jointlyConsistentTFL, type Valuation } from '../logic/truth';
import type { FixProofCard, ProofCard, RuleCard, SymbolizeCard, TflCard } from './types';

// The logic behind each checked card kind: computing answers from the question, and grading.
// The content validator and the study screens both use these, so what is checked before shipping
// is exactly what grades the learner.

export function parseOrThrow(s: string): Formula {
  const r = tryParse(s);
  if (!r.ok) throw new Error(`"${s}" doesn't parse: ${r.error}`);
  return r.formula;
}

// ---------- tfl questions ----------

export interface TflQuestion {
  /** The options shown, in order. */
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** A row that shows why, when there is one. */
  row?: Valuation;
  question: string;
}

export function tflQuestion(card: TflCard): TflQuestion {
  const fs = card.sentences.map(parseOrThrow);
  const list = card.sentences.map((s) => `“${s}”`).join(', ');
  switch (card.ask) {
    case 'classify': {
      const c = classify(fs[0]);
      const options = ['A tautology', 'A contradiction', 'Contingent'];
      return {
        question: card.prompt ?? `Is ${list} a tautology, a contradiction, or contingent?`,
        options,
        answer: c.kind === 'tautology' ? 0 : c.kind === 'contradiction' ? 1 : 2,
        row: c.kind === 'contingent' ? c.falseRow : undefined,
      };
    }
    case 'valid': {
      const premises = fs.slice(0, -1);
      const r = entailsTFL(premises, fs[fs.length - 1]);
      return {
        question: card.prompt ?? `Premises ${card.sentences.slice(0, -1).map((s) => `“${s}”`).join(', ')}. Conclusion “${card.sentences[card.sentences.length - 1]}”. Is the argument valid?`,
        options: ['Valid', 'Invalid'],
        answer: r.valid ? 0 : 1,
        row: r.valid ? undefined : r.row,
      };
    }
    case 'equivalent': {
      const r = equivalentTFL(fs[0], fs[1]);
      return {
        question: card.prompt ?? `Are ${list} equivalent?`,
        options: ['Equivalent', 'Not equivalent'],
        answer: r.equivalent ? 0 : 1,
        row: r.equivalent ? undefined : r.row,
      };
    }
    case 'consistent': {
      const r = jointlyConsistentTFL(fs);
      return {
        question: card.prompt ?? `Are ${list} jointly consistent?`,
        options: ['Jointly consistent', 'Jointly inconsistent'],
        answer: r.consistent ? 0 : 1,
        row: r.consistent ? r.row : undefined,
      };
    }
  }
}

// ---------- name the rule ----------

const RULE_POOL = [...TFL_BASIC, ...TFL_DERIVED] as string[];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The rule on the asked line, and four choices: it plus three others picked from the card id. */
export function ruleQuestion(card: RuleCard): { lines: ProofLineInput[]; rule: string; choices: string[] } {
  const lines = parseBarProof(card.proof);
  const rule = normalizeRuleName(ruleWord(lines[card.line - 1].rule));
  const pool = (RULE_POOL.includes(rule) ? RULE_POOL : [...ALL_RULES]).filter((r) => r !== rule);
  const others: string[] = [];
  let h = hash(card.id);
  while (others.length < 3) {
    const pick = pool[h % pool.length];
    if (!others.includes(pick)) others.push(pick);
    h = hash(`${h}`);
  }
  const choices = [...others];
  choices.splice(hash(card.id + '/pos') % 4, 0, rule);
  return { lines, rule, choices };
}

// ---------- find the mistake ----------

/** The proof's lines and the index of its one wrong line, or an error if it doesn't have exactly one. */
export function fixProofAnswer(card: FixProofCard): { lines: ProofLineInput[]; wrong: number; message: string } {
  const lines = parseBarProof(card.proof);
  const res = checkProof(lines);
  const bad = res.lines.flatMap((r, i) => (r.ok ? [] : [i]));
  if (bad.length !== 1) throw new Error(`a find-the-mistake proof needs exactly one wrong line; the checker flags ${bad.length ? bad.map((i) => i + 1).join(', ') : 'none'}`);
  return { lines, wrong: bad[0], message: res.lines[bad[0]].messages.join(' ') };
}

// ---------- write the proof ----------

export function allowedRules(r: ProofCard['rules']): readonly string[] {
  return r === 'tfl-basic' ? TFL_BASIC : r === 'tfl' ? [...TFL_BASIC, ...TFL_DERIVED] : ALL_RULES;
}

export function proofProblem(card: ProofCard) {
  return { premises: card.premises.map(parseOrThrow), conclusion: parseOrThrow(card.conclusion) };
}

export function startingLines(card: ProofCard): ProofLineInput[] {
  return card.premises.length ? card.premises.map((p) => ({ depth: 0, formula: p, rule: 'PR' })) : [{ depth: 0, formula: '', rule: '' }];
}

// ---------- symbolize ----------

export type SymbolizeGrade =
  | { kind: 'unreadable'; message: string }
  | { kind: 'right' }
  | { kind: 'wrong'; answer: string; why: string; row?: Valuation; model?: Interpretation };

/** Letters and predicates a formula uses that the key doesn't define. */
export function outsideKey(f: Formula, key: Record<string, string>): string[] {
  const allowed = new Set(Object.keys(key).map((k) => k.replace(/\(.*$/, '')));
  return [...signatureOf([f]).preds.keys()].filter((p) => !allowed.has(p));
}

export function gradeSymbolize(card: SymbolizeCard, input: string): SymbolizeGrade {
  const r = tryParse(input);
  if (!input.trim()) return { kind: 'unreadable', message: 'Write a formula first.' };
  if (!r.ok) return { kind: 'unreadable', message: r.error };
  const extra = outsideKey(r.formula, card.key);
  if (extra.length) return { kind: 'unreadable', message: `${extra.join(', ')} ${extra.length === 1 ? "isn't" : "aren't"} in the key. Use only the letters it gives.` };
  const answer = parseOrThrow(card.answer);
  const c = compare(r.formula, answer);
  if (c.verdict === 'same') return { kind: 'right' };
  const why = c.firstTrue ? 'Yours is true and the answer false' : 'Yours is false and the answer true';
  return 'row' in c ? { kind: 'wrong', answer: card.answer, why, row: c.row } : { kind: 'wrong', answer: card.answer, why, model: c.model };
}

export const isTflFormula = (s: string) => {
  const r = tryParse(s);
  return r.ok && isTFL(r.formula);
};
