import { parseBarProof, ruleWord } from '../logic/barproof';
import { compare, findCounterModel, isTrue, type Interpretation } from '../logic/models';
import { tryParse, type Tongue } from '../logic/parse';
import { tellApart, tongueOf, type Found } from '../modal/worlds';
import { ALL_RULES, checkProof, FOL_BASIC, MODAL_RULES, normalizeRuleName, TFL_BASIC, TFL_DERIVED, type ProofLineInput } from '../logic/proof';
import { isSentence, isTFL, signatureOf, type Formula } from '../logic/syntax';
import { classify, entailsTFL, equivalentTFL, jointlyConsistentTFL, type Valuation } from '../logic/truth';
import type { CounterModelCard, EvaluateCard, FixProofCard, ModelDef, ProofCard, RuleCard, RuleSet, SymbolizeCard, TflCard } from './types';

// The logic behind each checked card kind: computing answers from the question, and grading.
// The content validator and the study screens both use these, so what is checked before shipping
// is exactly what grades the learner.

export function parseOrThrow(s: string, tongue: Tongue = false): Formula {
  const r = tryParse(s, tongue);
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
  const fs = card.sentences.map((s) => parseOrThrow(s));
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
  const pool = ((MODAL_RULES as readonly string[]).includes(rule) ? [...MODAL_RULES, 'R'] : RULE_POOL.includes(rule) ? RULE_POOL : [...ALL_RULES]).filter((r) => r !== rule);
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
  const res = checkProof(lines, undefined, allowedRules(card.rules ?? (tongueOf(card.proof) ? 'S5' : 'all')), tongueOf(card.proof));
  const bad = res.lines.flatMap((r, i) => (r.ok ? [] : [i]));
  if (bad.length !== 1) throw new Error(`a find-the-mistake proof needs exactly one wrong line; the checker flags ${bad.length ? bad.map((i) => i + 1).join(', ') : 'none'}`);
  return { lines, wrong: bad[0], message: res.lines[bad[0]].messages.join(' ') };
}

// ---------- write the proof ----------

/** Rules that lean on every sentence being true or false, which intuitionistic logic doesn't take for granted. */
const CLASSICAL = ['IP', 'DNE', 'LEM', 'DeM'];

export function allowedRules(r: RuleSet): readonly string[] {
  if (r === 'K' || r === 'T' || r === 'S4' || r === 'S5') return [...ALL_RULES, ...MODAL_RULES.slice(0, { K: 4, T: 5, S4: 6, S5: 7 }[r])];
  if (r === 'int') return [...TFL_BASIC, ...TFL_DERIVED, ...FOL_BASIC].filter((x) => !CLASSICAL.includes(x));
  if (r === 'tfl-basic') return TFL_BASIC;
  if (r === 'tfl') return [...TFL_BASIC, ...TFL_DERIVED];
  if (r === 'fol-basic') return [...TFL_BASIC, ...TFL_DERIVED, ...FOL_BASIC];
  return ALL_RULES;
}

/** The language that a proof is written in. */
export const proofTongue = (card: Pick<ProofCard, 'numbers' | 'rules'>): Tongue => card.numbers ?? /^(K|T|S4|S5)$/.test(card.rules) ? card.numbers ?? 'modal' : false;

export function proofProblem(card: ProofCard) {
  const tongue = proofTongue(card);
  return { premises: card.premises.map((s) => parseOrThrow(s, tongue)), conclusion: parseOrThrow(card.conclusion, tongue) };
}

export function startingLines(card: ProofCard): ProofLineInput[] {
  return card.premises.length ? card.premises.map((p) => ({ depth: 0, formula: p, rule: 'PR' })) : [{ depth: 0, formula: '', rule: '' }];
}

// ---------- symbolize ----------

export type SymbolizeGrade =
  | { kind: 'unreadable'; message: string }
  | { kind: 'right' }
  | { kind: 'wrong'; answer: string; why: string; row?: Valuation; model?: Interpretation; worlds?: Found };

export const symbolizeTongue = (card: SymbolizeCard): Tongue => card.tongue ?? tongueOf([card.answer]);

/** Letters, predicates and names a formula uses that the key doesn't define. */
export function outsideKey(f: Formula, key: Record<string, string>): string[] {
  const allowed = new Set(Object.keys(key).map((k) => k.replace(/\(.*$/, '').trim()));
  const sig = signatureOf([f]);
  return [...sig.preds.keys(), ...sig.names].filter((p) => !allowed.has(p));
}

export function gradeSymbolize(card: SymbolizeCard, input: string): SymbolizeGrade {
  const tongue = symbolizeTongue(card);
  const r = tryParse(input, tongue);
  if (!input.trim()) return { kind: 'unreadable', message: 'Write a formula first.' };
  if (!r.ok) return { kind: 'unreadable', message: r.error };
  const extra = outsideKey(r.formula, card.key);
  if (extra.length) return { kind: 'unreadable', message: `${extra.join(', ')} ${extra.length === 1 ? "isn't" : "aren't"} in the key. Use only the letters it gives.` };
  const answer = parseOrThrow(card.answer, tongue);
  if (tongue) {
    const found = tellApart(r.formula, answer, { system: card.system });
    return found ? { kind: 'wrong', answer: card.answer, why: `Yours and the answer differ at world ${found.at} of this model`, worlds: found } : { kind: 'right' };
  }
  const c = compare(r.formula, answer);
  if (c.verdict === 'same') return { kind: 'right' };
  const why = c.firstTrue ? 'Yours is true and the answer false' : 'Yours is false and the answer true';
  return 'row' in c ? { kind: 'wrong', answer: card.answer, why, row: c.row } : { kind: 'wrong', answer: card.answer, why, model: c.model };
}

export const isTflFormula = (s: string) => {
  const r = tryParse(s);
  return r.ok && isTFL(r.formula);
};

// ---------- models: evaluate a sentence, build a counter-model ----------

/** Turns a model written with object names into an interpretation over 0..n-1, or explains what is wrong. */
export function modelToInterpretation(m: ModelDef, forSentences: readonly Formula[] = []): Interpretation {
  if (!Array.isArray(m.domain) || m.domain.length === 0) throw new Error('the model needs a domain with at least one object');
  if (new Set(m.domain).size !== m.domain.length) throw new Error('the domain lists an object twice');
  const index = (o: string, where: string) => {
    const i = m.domain.indexOf(o);
    if (i < 0) throw new Error(`${where} mentions "${o}", which isn't in the domain`);
    return i;
  };
  const names: Record<string, number> = {};
  for (const [n, o] of Object.entries(m.names ?? {})) names[n] = index(o, `the name ${n}`);
  const { preds: arities, names: used } = signatureOf(forSentences);
  const preds: Record<string, number[][]> = {};
  for (const [p, ext] of Object.entries(m.preds ?? {})) {
    const arity = arities.get(p);
    if (typeof ext === 'boolean') {
      if (arity !== undefined && arity !== 0) throw new Error(`${p} is used with ${arity} places but the model gives it a truth value`);
      preds[p] = ext ? [[]] : [];
      continue;
    }
    if (!Array.isArray(ext)) throw new Error(`${p}'s extension must be a list`);
    const tuples = ext.map((t) => (Array.isArray(t) ? t : [t]));
    for (const t of tuples) if (arity !== undefined && t.length !== arity) throw new Error(`${p} takes ${arity} places, but its extension has ${t.length}`);
    preds[p] = tuples.map((t) => t.map((o) => index(o, `${p}'s extension`)));
  }
  for (const n of used) if (!(n in names)) throw new Error(`the model doesn't say what ${n} refers to`);
  for (const p of arities.keys()) if (!(p in preds)) throw new Error(`the model doesn't give ${p} an extension`);
  return { size: m.domain.length, names, preds };
}

/** The model in plain lines: domain, names, then each predicate's extension. */
export function describeModelDef(m: ModelDef): string[] {
  const out = [`Domain: ${m.domain.join(', ')}`];
  for (const [n, o] of Object.entries(m.names ?? {})) out.push(`${n}: ${o}`);
  for (const [p, ext] of Object.entries(m.preds)) {
    const meaning = m.key?.[p] ? ` (${m.key[p]})` : '';
    if (typeof ext === 'boolean') out.push(`${p}${meaning} is ${ext ? 'true' : 'false'}`);
    else {
      const items = ext.map((t) => (Array.isArray(t) ? `⟨${t.join(', ')}⟩` : t));
      out.push(`${p}${meaning}: ${items.length ? items.join(', ') : 'nothing'}`);
    }
  }
  return out;
}

export function evaluateAnswer(card: EvaluateCard): boolean {
  const f = parseOrThrow(card.sentence);
  if (!isSentence(f)) throw new Error(`"${card.sentence}" has a free variable, so it has no truth value`);
  return isTrue(f, modelToInterpretation(card.model, [f]));
}

/** The counter-model problem, with one model the app found, shown when the learner gives up. */
export function counterModelProblem(card: CounterModelCard): { premises: Formula[]; conclusion: Formula; example: Interpretation } {
  const premises = card.premises.map((s) => parseOrThrow(s));
  const conclusion = parseOrThrow(card.conclusion);
  for (const f of [...premises, conclusion]) if (!isSentence(f)) throw new Error('every premise and the conclusion must be sentences');
  for (const [p, a] of signatureOf([...premises, conclusion]).preds) if (a > 2) throw new Error(`${p} has ${a} places; the model builder handles at most 2`);
  const example = findCounterModel(premises, conclusion, 4, 2_000_000);
  if (!example) throw new Error('no counter-model with up to 4 objects: the argument may be valid');
  return { premises, conclusion, example };
}
