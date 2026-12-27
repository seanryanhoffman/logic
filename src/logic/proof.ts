import { tryParse, type Tongue } from './parse';
import { print } from './print';
import { equal, freeVars, isClosed, namesIn, termEq, type Formula, type Term } from './syntax';

// A Fitch-style proof checker for the natural deduction system of forall x: Calgary
// (chapters 17–21, 34–36 and, for □ and ◇, 43; rules as listed in appendix C). It reports every problem line by line
// in plain language.

export interface ProofLineInput {
  /** 0 for the main proof, 1 for a subproof, 2 for a subproof inside that, and so on. */
  depth: number;
  formula: string;
  /** The justification as written, e.g. "PR", "AS", "→E 1, 2" or "∨E 1, 2–4, 5–7". */
  rule: string;
}

export interface Problem<F = Formula> {
  premises: F[];
  conclusion: F;
}

export interface LineResult {
  ok: boolean;
  messages: string[];
}

export interface ProofResult {
  lines: LineResult[];
  /** Every line is correct. */
  correct: boolean;
  /** Correct, all subproofs closed, and the last line is the goal. */
  complete: boolean;
  /** What's still missing when it isn't complete, if anything. */
  status: string;
}

export const TFL_BASIC = ['R', '∧I', '∧E', '∨I', '∨E', '→I', '→E', '↔I', '↔E', '¬I', '¬E', 'IP', 'X'] as const;
export const TFL_DERIVED = ['DS', 'MT', 'DNE', 'LEM', 'DeM'] as const;
export const FOL_BASIC = ['∀E', '∀I', '∃I', '∃E', '=I', '=E'] as const;
export const FOL_DERIVED = ['CQ'] as const;
export const ALL_RULES = [...TFL_BASIC, ...TFL_DERIVED, ...FOL_BASIC, ...FOL_DERIVED] as const;
/** The rules of higher-order logic besides those of TFL (src/lambda/proof.ts). */
export const HOL_ONLY = ['∀E', '∀I', '∃I', '∃E', '=I', '=E', 'β', 'Ext'] as const;
/** The rules for □ and ◇: K has the first four, T adds RT, S4 adds R4 and S5 adds R5. */
export const MODAL_RULES = ['□I', '□E', 'Def◇', 'MC', 'RT', 'R4', 'R5'] as const;
export type RuleName = (typeof ALL_RULES)[number] | (typeof MODAL_RULES)[number];

// Ways of typing the rule names on a keyboard without the symbols.
const RULE_ALIASES: [RegExp, string][] = [
  [/^(&|\^|and)/i, '∧'],
  [/^(v|\||or)(?=[IE]$)/i, '∨'],
  [/^(<->|<>|iff)/i, '↔'],
  [/^(->|>|imp)/i, '→'],
  [/^(~|!|-|not)(?=[IE]$)/i, '¬'],
  [/^(A|all)(?=[IE]$)/, '∀'],
  [/^(E|ex)(?=[IE]$)/, '∃'],
];

export function normalizeRuleName(raw: string): string {
  let s = raw.trim();
  if (/^def/i.test(s)) return 'Def◇';
  if (/^(β|beta)$/i.test(s)) return 'β';
  if (/^ext$/i.test(s)) return 'Ext';
  s = s.replace(/^\[\]/, '□');
  for (const [re, sym] of RULE_ALIASES) {
    if (re.test(s)) {
      s = s.replace(re, sym);
      break;
    }
  }
  const upper = s.length > 1 ? s[0] + s.slice(1).toUpperCase() : s.toUpperCase();
  if (/^dem$/i.test(s)) return 'DeM';
  if (/^(pr|premise)$/i.test(s)) return 'PR';
  if (/^(as|assumption|hyp)$/i.test(s)) return 'AS';
  if (/^(r|reit)$/i.test(s)) return 'R';
  if (/^(ip|dne|ds|mt|lem|cq|x|mc|rt|r4|r5)$/i.test(s)) return s.toUpperCase();
  return upper;
}

type Citation = { kind: 'line'; n: number } | { kind: 'sub'; i: number; j: number };

export function parseJustification(text: string): { rule: string; cites: Citation[] } | { error: string } {
  // “R4 1” is the rule R4 with line 1; “R4” alone, or “R 4”, repeats line 4.
  const flat = text.replace(/\s+/g, ' ');
  const m = /^\s*(R[45]) (\d.*)$/i.exec(flat) ?? /^\s*(\S+?)\s*((?:\d|$).*)$/.exec(flat);
  if (!m) return { error: 'Write the rule, then the lines it cites, like "→E 1, 2".' };
  const rule = normalizeRuleName(m[1]);
  const rest = m[2].trim();
  const cites: Citation[] = [];
  if (rest) {
    for (const part of rest.split(/\s*,\s*|\s+/)) {
      if (!part) continue;
      const range = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(part);
      if (range) cites.push({ kind: 'sub', i: Number(range[1]), j: Number(range[2]) });
      else if (/^\d+$/.test(part)) cites.push({ kind: 'line', n: Number(part) });
      else return { error: `"${part}" isn't a line number or a range like 2–4.` };
    }
  }
  return { rule, cites };
}

interface Sub {
  start: number;
  end: number;
  depth: number;
  parent: number | null;
}

// ---------- matching helpers ----------

/** If `inst` is `body` with a single term put in for the free variable `x`, returns that term. */
export function instanceTerm(body: Formula, x: string, inst: Formula): { ok: true; term: Term | null } | { ok: false } {
  let found: Term | null = null;
  const term = (a: Term, b: Term, bound: boolean): boolean => {
    if (a.k === 'var' && a.s === x && !bound) {
      if (found && !termEq(found, b)) return false;
      found = b;
      return true;
    }
    if (a.k === 'fn') return b.k === 'fn' && a.s === b.s && a.args.every((t, i) => term(t, b.args[i], bound));
    return termEq(a, b);
  };
  const walk = (a: Formula, b: Formula, bound: boolean): boolean => {
    if (a.k !== b.k) return false;
    switch (a.k) {
      case 'pred': {
        const o = b as typeof a;
        return a.p === o.p && a.args.length === o.args.length && a.args.every((t, i) => term(t, o.args[i], bound));
      }
      case 'eq': { const o = b as typeof a; return term(a.l, o.l, bound) && term(a.r, o.r, bound); }
      case 'bot': return true;
      case 'not': return walk(a.a, (b as typeof a).a, bound);
      case 'mod': return a.op === (b as typeof a).op && walk(a.a, (b as typeof a).a, bound);
      case 'two': { const o = b as typeof a; return a.op === o.op && walk(a.a, o.a, bound) && walk(a.b, o.b, bound); }
      case 'all': case 'ex': { const o = b as typeof a; return a.v === o.v && walk(a.a, o.a, bound || a.v === x); }
      default: { const o = b as typeof a; return walk(a.a, o.a, bound) && walk(a.b, o.b, bound); }
    }
  };
  return walk(body, inst, false) ? { ok: true, term: found } : { ok: false };
}

/** True if `to` is `from` with some occurrences of the term `a` (a name, or a closed term of arithmetic) replaced by `b`. */
function replacesSome(from: Formula, to: Formula, a: Term, b: Term): boolean {
  const term = (x: Term, y: Term): boolean =>
    termEq(x, y) || (termEq(x, a) && termEq(y, b)) || (x.k === 'fn' && y.k === 'fn' && x.s === y.s && x.args.every((t, i) => term(t, y.args[i])));
  const walk = (x: Formula, y: Formula): boolean => {
    if (x.k !== y.k) return false;
    switch (x.k) {
      case 'pred': { const o = y as typeof x; return x.p === o.p && x.args.length === o.args.length && x.args.every((t, i) => term(t, o.args[i])); }
      case 'eq': { const o = y as typeof x; return term(x.l, o.l) && term(x.r, o.r); }
      case 'bot': return true;
      case 'not': return walk(x.a, (y as typeof x).a);
      case 'mod': return x.op === (y as typeof x).op && walk(x.a, (y as typeof x).a);
      case 'two': { const o = y as typeof x; return x.op === o.op && walk(x.a, o.a) && walk(x.b, o.b); }
      case 'all': case 'ex': { const o = y as typeof x; return x.v === o.v && walk(x.a, o.a); }
      default: { const o = y as typeof x; return walk(x.a, o.a) && walk(x.b, o.b); }
    }
  };
  return walk(from, to);
}

const show = (f: Formula) => `“${print(f)}”`;

// ---------- the checker ----------

/** What the checker has to know about the language of the lines. First-order logic's is below; Course 13's is in lambda/proof.ts. */
export interface Speech<F> {
  read: (text: string, line: number) => { ok: true; formula: F } | { ok: false; error: string };
  /** The variables that nothing binds. */
  loose: (f: F) => string[];
  names: (f: F, out: Set<string>) => void;
  equal: (a: F, b: F) => boolean;
  print: (f: F) => string;
  /** How many lines and subproofs each rule cites. */
  shapes: Record<string, [number, number]>;
  rule: (rule: string, f: F, lines: F[], subs: { a: F; z: F }[], openNames: () => Set<string>, extra: string, line: number) => string | null;
  /** Splits off what a rule says after its lines, as in “∀E 1: λx. F(x)”. */
  split?: (rule: string) => [string, string];
  /** Whether a line may be just “□”, to open a strict subproof. */
  boxes?: boolean;
}

const firstOrder = (tongue: Tongue): Speech<Formula> => ({
  read: (text) => tryParse(text, tongue),
  loose: (f) => [...freeVars(f)],
  names: namesIn,
  equal,
  print,
  shapes: SHAPES,
  rule: (rule, f, lines, subs, open) => checkRule(rule as RuleName, f, lines, subs, open),
  boxes: tongue === 'modal',
});

/**
 * `tongue` is the language of the lines. In arithmetic (`true`) a closed term such as 0′ does what a name does in
 * ∀E, ∃I, =I and =E. With `modal`, an assumption that's just “□” starts a strict subproof: lines from outside it
 * can only be used in it through □E, R4 and R5, and only one such subproof deep.
 */
export function checkProof(input: readonly ProofLineInput[], problem?: Problem, allowed: readonly string[] = ALL_RULES, tongue: Tongue = false): ProofResult {
  return checkLines(input, firstOrder(tongue), problem, allowed);
}

export function checkLines<F extends object>(input: readonly ProofLineInput[], speech: Speech<F>, problem?: Problem<F>, allowed: readonly string[] = ALL_RULES): ProofResult {
  const { equal, shapes } = speech;
  const show = (f: F) => `“${speech.print(f)}”`;
  const split = speech.split ?? ((r: string): [string, string] => [r, '']);
  const needsSubs = (r: string) => (shapes[r]?.[1] ?? 0) > 0;
  const needsLines = (r: string) => (shapes[r]?.[0] ?? 0) > 0;
  const n = input.length;
  const results: LineResult[] = input.map(() => ({ ok: true, messages: [] }));
  const fail = (line: number, msg: string) => {
    results[line].ok = false;
    results[line].messages.push(msg);
  };

  // Parse formulas.
  const strict = input.map((l) => !!speech.boxes && /^\s*(□|\[\])\s*$/.test(l.formula));
  const formulas: (F | null)[] = input.map((l, idx) => {
    if (strict[idx]) {
      const j = parseJustification(split(l.rule)[0]);
      if (!('rule' in j) || j.rule !== 'AS') fail(idx, 'A box on its own opens a strict subproof: indent it and give AS as the rule.');
      return null;
    }
    const r = speech.read(l.formula, idx);
    if (!r.ok) {
      fail(idx, l.formula.trim() ? `The formula has a mistake: ${r.error}` : 'This line has no formula.');
      return null;
    }
    const loose = speech.loose(r.formula);
    if (loose.length) fail(idx, `Every line must be a sentence, but ${loose.join(', ')} ${loose.length === 1 ? 'is' : 'are'} free here.`);
    return r.formula;
  });

  // Work out subproof structure.
  const subs: Sub[] = [];
  const scope: number[][] = [];
  const stack: number[] = [];
  let seenNonPremise = false;
  input.forEach((l, idx) => {
    const just = parseJustification(split(l.rule)[0]);
    const isAS = 'rule' in just && just.rule === 'AS';
    const isPR = 'rule' in just && just.rule === 'PR';
    const d = Math.max(0, Math.floor(l.depth));
    if (isPR) {
      if (d !== 0) fail(idx, 'Premises belong in the main proof, not in a subproof.');
      if (seenNonPremise) fail(idx, 'Premises go at the top, before any other line.');
    } else seenNonPremise = true;
    if (isAS) {
      if (d < 1) fail(idx, 'An assumption starts a new subproof, so indent it.');
      while (stack.length >= Math.max(d, 1)) subs[stack.pop()!].end = idx - 1;
      if (stack.length < d - 1) fail(idx, 'A new subproof can only go one level deeper than the line before it.');
      subs.push({ start: idx, end: idx, depth: stack.length + 1, parent: stack.length ? stack[stack.length - 1] : null });
      stack.push(subs.length - 1);
    } else {
      if (d > stack.length) fail(idx, 'Only an assumption (AS) can start a deeper subproof.');
      while (stack.length > d) subs[stack.pop()!].end = idx - 1;
    }
    scope.push([...stack]);
  });
  while (stack.length) subs[stack.pop()!].end = n - 1;
  const depthOf = (idx: number) => scope[idx].length;

  /** How many strict subproofs hold line `at`, but not everything in `outside` that is cited there. */
  const boxesBetween = (outside: readonly number[], at: number) => scope[at].filter((s) => strict[subs[s].start] && !outside.includes(s)).length;

  const lineAvailable = (m: number, at: number, rule: string): string | null => {
    if (m < 0 || m >= n) return `There is no line ${m + 1}.`;
    if (m >= at) return `Line ${m + 1} comes after this one; you can only cite earlier lines.`;
    if (!scope[m].every((s) => scope[at].includes(s))) return `Line ${m + 1} is inside a subproof that has already closed, so it can't be cited here.`;
    if (strict[m]) return `Line ${m + 1} only opens a strict subproof; there's nothing on it to use.`;
    if (!formulas[m]) return `Line ${m + 1} has a formula mistake, so it can't be used yet.`;
    const boxes = boxesBetween(scope[m], at);
    if (['□E', 'R4', 'R5'].includes(rule)) {
      if (!boxes) return `${rule} only works inside a strict subproof (one that opens with □), and line ${m + 1} has to be outside it.`;
      if (boxes > 1) return `${rule} only reaches into the first strict subproof, but this line is ${boxes} strict subproofs deeper than line ${m + 1}.`;
    } else if (boxes) return `Line ${m + 1} is outside this strict subproof, so it can't be used here. Only □E, R4 and R5 may cite it.`;
    return null;
  };

  const subAvailable = (i: number, j: number, at: number): { sub: Sub } | { error: string } => {
    const label = `${i + 1}–${j + 1}`;
    const s = subs.find((x) => x.start === i);
    if (!s) return { error: `Line ${i + 1} doesn't start a subproof (it isn't an assumption), so ${label} isn't a subproof.` };
    if (s.end !== j) return { error: `The subproof starting at line ${i + 1} ends at line ${s.end + 1}, not ${j + 1}.` };
    if (depthOf(j) !== s.depth) return { error: `Line ${j + 1} is inside a further subproof; cite a subproof up to its own last line.` };
    if (j >= at) return { error: `Subproof ${label} must be finished before this line.` };
    if (scope[at].includes(subs.indexOf(s))) return { error: `Subproof ${label} is still open here; close it (go back a level) before using it.` };
    if (s.parent !== null && !scope[at].includes(s.parent)) return { error: `Subproof ${label} is inside a subproof that has already closed.` };
    if (boxesBetween(s.parent === null ? [] : scope[subs[s.parent].start], at)) return { error: `Subproof ${label} is outside this strict subproof, so it can't be used here.` };
    if (i === j && strict[i]) return { error: 'A strict subproof needs at least one line below its □.' };
    if ((!formulas[i] && !strict[i]) || !formulas[j]) return { error: `Subproof ${label} has a formula mistake, so it can't be used yet.` };
    return { sub: s };
  };

  /** Names in assumptions and premises still open at line `at`. */
  const openAssumptionNames = (at: number): Set<string> => {
    const out = new Set<string>();
    input.forEach((l, idx) => {
      const isPR = /^\s*(pr|premise)\b/i.test(l.rule);
      if (idx < at && isPR && formulas[idx]) speech.names(formulas[idx]!, out);
    });
    for (const s of scope[at]) if (formulas[subs[s].start]) speech.names(formulas[subs[s].start]!, out);
    return out;
  };

  input.forEach((l, idx) => {
    const f = formulas[idx];
    const [cited, extra] = split(l.rule);
    const just = parseJustification(cited);
    if ('error' in just) return fail(idx, just.error);
    const { rule, cites } = just;
    if (rule === 'PR') {
      if (cites.length) fail(idx, 'A premise cites no lines.');
      if (problem && f && !problem.premises.some((p) => equal(p, f))) fail(idx, `${show(f)} isn't one of this problem's premises.`);
      return;
    }
    if (rule === 'AS') {
      if (cites.length) fail(idx, 'An assumption cites no lines.');
      return;
    }
    if (!Object.hasOwn(shapes, rule)) return fail(idx, `"${l.rule.trim().split(/\s/)[0]}" isn't a rule of this proof system.`);
    if (!allowed.includes(rule)) return fail(idx, `${rule} isn't allowed in this exercise.`);
    if (!f) return;

    const lines: F[] = [];
    const sps: { a: F; z: F }[] = [];
    const wrongKind = (at: number) => (strict[at] === (rule === '□I') ? null : rule === '□I' ? `□I needs a strict subproof, one that opens with □. The one at line ${at + 1} assumes something.` : `The subproof at line ${at + 1} is strict; only □I can use it.`);
    for (const c of cites) {
      if (c.kind === 'line') {
        // A one-line subproof may be cited by its single line number.
        const one = subs.find((s) => s.start === c.n - 1 && s.end === c.n - 1);
        if (one && needsSubs(rule) && !needsLines(rule)) {
          const r = subAvailable(c.n - 1, c.n - 1, idx);
          if ('error' in r) return fail(idx, r.error);
          sps.push({ a: formulas[c.n - 1]!, z: formulas[c.n - 1]! });
          continue;
        }
        const err = lineAvailable(c.n - 1, idx, rule);
        if (err) return fail(idx, err);
        lines.push(formulas[c.n - 1]!);
      } else {
        const r = subAvailable(c.i - 1, c.j - 1, idx);
        if ('error' in r) return fail(idx, r.error);
        if (needsSubs(rule)) { const kind = wrongKind(c.i - 1); if (kind) return fail(idx, kind); }
        sps.push({ a: formulas[c.i - 1] ?? formulas[c.j - 1]!, z: formulas[c.j - 1]! });
      }
    }
    const shape = shapes[rule];
    if (lines.length !== shape[0] || sps.length !== shape[1]) return fail(idx, `${rule} cites ${describeShape(shape)}.`);
    const msg = speech.rule(rule, f, lines, sps, () => openAssumptionNames(idx), extra, idx);
    if (msg) fail(idx, msg);
  });

  const correct = results.every((r) => r.ok);
  let status = '';
  const last = n - 1;
  if (n === 0) status = 'The proof is empty.';
  else if (depthOf(last) > 0) status = 'Close every subproof: the last line must be back in the main proof.';
  else if (problem && !formulas[last]) status = 'The last line has a formula mistake.';
  else if (problem && !equal(formulas[last]!, problem.conclusion)) status = `The last line should be the conclusion, ${show(problem.conclusion)}.`;
  else if (!correct) status = 'Some lines have mistakes.';
  return { lines: results, correct, complete: correct && status === '', status };
}

// [single lines, subproofs] each rule cites.
export const SHAPES: Record<RuleName, [number, number]> = {
  R: [1, 0], '∧I': [2, 0], '∧E': [1, 0], '∨I': [1, 0], '∨E': [1, 2], '→I': [0, 1], '→E': [2, 0],
  '↔I': [0, 2], '↔E': [2, 0], '¬I': [0, 1], '¬E': [2, 0], IP: [0, 1], X: [1, 0],
  DS: [2, 0], MT: [2, 0], DNE: [1, 0], LEM: [0, 2], DeM: [1, 0],
  '∀E': [1, 0], '∀I': [1, 0], '∃I': [1, 0], '∃E': [1, 1], '=I': [0, 0], '=E': [2, 0], CQ: [1, 0],
  '□I': [0, 1], '□E': [1, 0], 'Def◇': [1, 0], MC: [1, 0], RT: [1, 0], R4: [1, 0], R5: [1, 0],
};

function describeShape([l, s]: [number, number]): string {
  const parts: string[] = [];
  if (l) parts.push(l === 1 ? 'one line' : `${l} lines`);
  if (s) parts.push(s === 1 ? 'one subproof (like 2–4)' : `${s} subproofs (like 2–4, 5–7)`);
  return parts.length ? parts.join(' and ') : 'no lines';
}

const isK = <K extends Formula['k']>(f: Formula, k: K): f is Formula & { k: K } => f.k === k;
const neg = (a: Formula): Formula => ({ k: 'not', a });
const box = (a: Formula): Formula => ({ k: 'mod', op: '□', a });
const dia = (a: Formula): Formula => ({ k: 'mod', op: '◇', a });
const isBox = (f: Formula): f is Formula & { k: 'mod' } => f.k === 'mod' && f.op === '□';

/** The rules for the connectives, for any language that builds its sentences with not, and, or, imp, iff and bot. */
export function connectiveRule(rule: string, f: Formula, L: Formula[], S: { a: Formula; z: Formula }[], equal: (a: Formula, b: Formula) => boolean, show: (f: Formula) => string): string | null | undefined {
  const [m, k] = L;
  switch (rule) {
    case 'R':
      return equal(m, f) ? null : `R repeats a line exactly, but this isn't the same as ${show(m)}.`;
    case '∧I':
      return isK(f, 'and') && ((equal(f.a, m) && equal(f.b, k)) || (equal(f.a, k) && equal(f.b, m)))
        ? null : `∧I joins the two cited lines with ∧: expected ${show({ k: 'and', a: m, b: k })}.`;
    case '∧E':
      if (!isK(m, 'and')) return `∧E needs a conjunction, but the cited line is ${show(m)}.`;
      return equal(f, m.a) || equal(f, m.b) ? null : `∧E gives one side of ${show(m)}: ${show(m.a)} or ${show(m.b)}.`;
    case '∨I':
      return isK(f, 'or') && (equal(f.a, m) || equal(f.b, m)) ? null : `∨I makes a disjunction with ${show(m)} as one side.`;
    case '∨E': {
      if (!isK(m, 'or')) return `∨E needs a disjunction, but the cited line is ${show(m)}.`;
      const [s1, s2] = S;
      const fits = (x: typeof s1, y: typeof s1) => equal(x.a, m.a) && equal(y.a, m.b);
      if (!fits(s1, s2) && !fits(s2, s1)) return `∨E needs one subproof assuming ${show(m.a)} and one assuming ${show(m.b)}.`;
      return equal(s1.z, f) && equal(s2.z, f) ? null : `Both subproofs must end with this line's formula, ${show(f)}.`;
    }
    case '→I': {
      const [s] = S;
      return isK(f, 'imp') && equal(f.a, s.a) && equal(f.b, s.z) ? null : `→I gives ${show({ k: 'imp', a: s.a, b: s.z })} from that subproof.`;
    }
    case '→E': {
      const tryOrder = (c: Formula, a: Formula) => isK(c, 'imp') && equal(c.a, a) && equal(c.b, f);
      if (tryOrder(m, k) || tryOrder(k, m)) return null;
      if (!isK(m, 'imp') && !isK(k, 'imp')) return '→E needs a conditional among the cited lines.';
      return '→E needs a conditional and its antecedent, and gives the consequent.';
    }
    case '↔I': {
      if (!isK(f, 'iff')) return `↔I gives a biconditional, but this line is ${show(f)}.`;
      const [s1, s2] = S;
      const fits = (x: typeof s1, y: typeof s1) => equal(x.a, f.a) && equal(x.z, f.b) && equal(y.a, f.b) && equal(y.z, f.a);
      return fits(s1, s2) || fits(s2, s1) ? null : `↔I needs a subproof from ${show(f.a)} to ${show(f.b)} and one from ${show(f.b)} to ${show(f.a)}.`;
    }
    case '↔E': {
      const tryOrder = (b: Formula, side: Formula) => isK(b, 'iff') && ((equal(b.a, side) && equal(b.b, f)) || (equal(b.b, side) && equal(b.a, f)));
      return tryOrder(m, k) || tryOrder(k, m) ? null : '↔E needs a biconditional and one of its sides, and gives the other side.';
    }
    case '¬I': {
      const [s] = S;
      if (!isK(s.z, 'bot')) return 'For ¬I the subproof must end with ⊥.';
      return equal(f, neg(s.a)) ? null : `¬I gives the negation of the assumption: ${show(neg(s.a))}.`;
    }
    case '¬E':
      if (!isK(f, 'bot')) return '¬E gives ⊥.';
      return equal(m, neg(k)) || equal(k, neg(m)) ? null : '¬E needs a sentence and its negation.';
    case 'IP': {
      const [s] = S;
      if (!isK(s.z, 'bot')) return 'For IP the subproof must end with ⊥.';
      return equal(s.a, neg(f)) ? null : `IP needs the subproof to assume ${show(neg(f))}.`;
    }
    case 'X':
      return isK(m, 'bot') ? null : 'X (explosion) needs ⊥.';
    case 'DS': {
      const tryOrder = (d: Formula, n: Formula) =>
        isK(d, 'or') && ((equal(n, neg(d.a)) && equal(f, d.b)) || (equal(n, neg(d.b)) && equal(f, d.a)));
      return tryOrder(m, k) || tryOrder(k, m) ? null : 'DS needs a disjunction and the negation of one side, and gives the other side.';
    }
    case 'MT': {
      const tryOrder = (c: Formula, n: Formula) => isK(c, 'imp') && equal(n, neg(c.b)) && equal(f, neg(c.a));
      return tryOrder(m, k) || tryOrder(k, m) ? null : 'MT needs A → B and ¬B, and gives ¬A.';
    }
    case 'DNE':
      return equal(m, neg(neg(f))) ? null : `DNE removes a double negation: from ${show(neg(neg(f)))} you get ${show(f)}.`;
    case 'LEM': {
      const [s1, s2] = S;
      if (!equal(s1.z, f) || !equal(s2.z, f)) return `Both subproofs must end with ${show(f)}.`;
      return equal(s2.a, neg(s1.a)) || equal(s1.a, neg(s2.a)) ? null : 'LEM needs one subproof assuming a sentence and the other assuming its negation.';
    }
    case 'DeM': {
      const ok = (x: Formula, y: Formula) =>
        (isK(x, 'not') && isK(x.a, 'or') && isK(y, 'and') && equal(y.a, neg(x.a.a)) && equal(y.b, neg(x.a.b))) ||
        (isK(x, 'not') && isK(x.a, 'and') && isK(y, 'or') && equal(y.a, neg(x.a.a)) && equal(y.b, neg(x.a.b)));
      return ok(m, f) || ok(f, m) ? null : 'DeM turns ¬(A ∨ B) into ¬A ∧ ¬B, or ¬(A ∧ B) into ¬A ∨ ¬B, and back.';
    }
  }
  return undefined;
}

function checkRule(rule: RuleName, f: Formula, L: Formula[], S: { a: Formula; z: Formula }[], openNames: () => Set<string>): string | null {
  const done = connectiveRule(rule, f, L, S, equal, show);
  if (done !== undefined) return done;
  const [m, k] = L;
  switch (rule) {
    case '∀E': {
      if (!isK(m, 'all')) return `∀E needs a universal, but the cited line is ${show(m)}.`;
      const r = instanceTerm(m.a, m.v, f);
      if (!r.ok) return `∀E replaces every ${m.v} bound by the ∀ with the same name; this line isn't an instance of ${show(m)}.`;
      return r.term && !isClosed(r.term) ? `Instantiate with a name (a to r), not a variable.` : null;
    }
    case '∀I': {
      if (!isK(f, 'all')) return `∀I gives a universal, but this line is ${show(f)}.`;
      const r = instanceTerm(f.a, f.v, m);
      if (!r.ok || (r.term && r.term.k !== 'name')) return `∀I generalizes on a name: the cited line should be ${show(f)} with a name in place of ${f.v}.`;
      if (!r.term) return null;
      const c = r.term.s;
      if (namesIn(f).has(c)) return `∀I must replace every ${c} with ${f.v}; ${c} still appears in ${show(f)}.`;
      if (openNames().has(c)) return `${c} appears in a premise or an assumption that is still open, so you can't generalize on it.`;
      return null;
    }
    case '∃I': {
      if (!isK(f, 'ex')) return `∃I gives an existential, but this line is ${show(f)}.`;
      const r = instanceTerm(f.a, f.v, m);
      if (!r.ok || (r.term && !isClosed(r.term))) return `∃I replaces some occurrences of a name with ${f.v}; the cited line should be ${show(f)} with a name in place of ${f.v}.`;
      return null;
    }
    case '∃E': {
      if (!isK(m, 'ex')) return `∃E needs an existential, but the cited line is ${show(m)}.`;
      const [s] = S;
      const r = instanceTerm(m.a, m.v, s.a);
      if (!r.ok || !r.term || r.term.k !== 'name') return `The subproof for ∃E must assume ${show(m)} with a new name in place of ${m.v}.`;
      if (!equal(s.z, f)) return `This line must repeat the subproof's last line, ${show(s.z)}.`;
      const c = r.term.s;
      if (namesIn(m).has(c)) return `The name ${c} must be new: it already appears in ${show(m)}.`;
      if (namesIn(f).has(c)) return `The name ${c} must not appear in the conclusion ${show(f)}.`;
      if (openNames().has(c)) return `The name ${c} must be new: it appears in a premise or an assumption that is still open.`;
      return null;
    }
    case '=I':
      return isK(f, 'eq') && isClosed(f.l) && termEq(f.l, f.r) ? null : '=I gives a sentence like c = c, with the same name on both sides.';
    case '=E': {
      const tryOrder = (id: Formula, src: Formula) => {
        if (!isK(id, 'eq') || !isClosed(id.l) || !isClosed(id.r)) return false;
        return replacesSome(src, f, id.l, id.r) || replacesSome(src, f, id.r, id.l);
      };
      if (!isK(m, 'eq') && !isK(k, 'eq')) return '=E needs an identity, like a = b, among the cited lines.';
      return tryOrder(m, k) || tryOrder(k, m) ? null : '=E replaces some occurrences of one name with the other, using the identity.';
    }
    case '□I':
      return equal(f, box(S[0].z)) ? null : `□I puts a box in front of the strict subproof's last line: ${show(box(S[0].z))}.`;
    case '□E':
    case 'RT':
      if (!isBox(m)) return `${rule} needs a line that begins with □ for the whole of it, but the cited line is ${show(m)}.`;
      return equal(f, m.a) ? null : `${rule} takes the box off: from ${show(m)} you get ${show(m.a)}.`;
    case 'R4':
      if (!isBox(m)) return `R4 needs a line that begins with □ for the whole of it, but the cited line is ${show(m)}.`;
      return equal(f, m) ? null : `R4 brings ${show(m)} into the strict subproof just as it is, box and all.`;
    case 'R5':
      if (!isK(m, 'not') || !isBox(m.a)) return `R5 needs a line that begins with ¬□ for the whole of it, but the cited line is ${show(m)}.`;
      return equal(f, m) ? null : `R5 brings ${show(m)} into the strict subproof just as it is.`;
    case 'Def◇': {
      const ok = (x: Formula, y: Formula) => x.k === 'mod' && x.op === '◇' && equal(y, neg(box(neg(x.a))));
      return ok(m, f) || ok(f, m) ? null : 'Def◇ turns ◇A into ¬□¬A, and back, for a whole line.';
    }
    case 'MC': {
      const ok = (x: Formula, y: Formula) => isK(x, 'not') && x.a.k === 'mod' && equal(y, x.a.op === '□' ? dia(neg(x.a.a)) : box(neg(x.a.a))) && /^[□◇]$/.test(x.a.op);
      return ok(m, f) || ok(f, m) ? null : 'MC turns ¬□A into ◇¬A, or ¬◇A into □¬A, and back, for a whole line.';
    }
    case 'CQ': {
      const ok = (x: Formula, y: Formula) =>
        (isK(x, 'all') && isK(x.a, 'not') && isK(y, 'not') && isK(y.a, 'ex') && x.v === y.a.v && equal(x.a.a, y.a.a)) ||
        (isK(x, 'ex') && isK(x.a, 'not') && isK(y, 'not') && isK(y.a, 'all') && x.v === y.a.v && equal(x.a.a, y.a.a));
      return ok(m, f) || ok(f, m) ? null : 'CQ swaps ∀x¬A with ¬∃xA, or ∃x¬A with ¬∀xA.';
    }
    default: return `“${rule}” isn't a rule of this proof system.`;
  }
}
