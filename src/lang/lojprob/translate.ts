import type { Tree } from '../tree';
import { compact, type Compact } from './compact';

// What a Lojprob sentence claims, as formulas of probability logic. This is a port of
// semantics/translate.py in the Lojprob repository, which defines the rules (semantics/RULES.md);
// tests/lojprob.test.ts holds it to that repository's own answers for every sentence.
//
//   ASSERT φ    the speaker claims φ
//   ATT φ       the speaker shows a belief (la'a'o or la'a) without claiming φ
//   EVID k: φ   the speaker says how they know φ
//   ASK φ       a question; "= ?" marks the number asked for
//
// Anything outside this core throws Unsupported; a sentence that contradicts itself throws Slip.

export class Unsupported extends Error {}
export class Slip extends Error {}

/** A rough word on the la'a scale and the decibans it covers; from packs/lojprob/scale.json. */
export interface ScaleWord {
  form: string;
  gloss: string;
  db: number;
  about: boolean;
  odds: string | null;
  percent: number | null;
  min: number | null;
  max: number | null;
}

export type Term =
  | { t: 'name'; name: string }
  | { t: 'lo'; pred: string; count?: number }
  | { t: 'event'; phi: Formula };

export type Value = number | '?';
export type ClaimKind = 'dB' | 'P' | 'W' | 'OV';

/** A comparison between a probability term and a number. dB and P: `phi` given `cond`. W: clue `e` for `h`
 *  over `rival`, given `bg`. OV: the overlap of clues `e1` and `e2` for `h` over `rival`. */
export interface Claim {
  f: 'claim';
  kind: ClaimKind;
  holder: Term;
  time?: string;
  args: Partial<Record<'phi' | 'cond' | 'e' | 'h' | 'rival' | 'bg' | 'e1' | 'e2', Formula>>;
  op: string;
  value: Value;
}

export type Formula =
  | { f: 'atom'; pred: string; args: (Term | null)[] }
  | { f: 'tense'; op: string; phi: Formula }
  | { f: 'not'; phi: Formula }
  | { f: 'and'; parts: Formula[] }
  | { f: 'quant'; q: string; domain: Term; body: Formula }
  | { f: 'freq'; q: string; phi: Formula }
  | Claim
  | { f: 'band'; holder: Term; phi: Formula; lo: number | null; hi: number | null };

export interface Clause {
  kind: 'ASSERT' | 'ATT' | 'EVID' | 'ASK';
  formula: Formula;
  evid?: string;
  focus?: string;
}

// Writing formulas out

export function number(x: Value): string {
  if (x === '?') return '?';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '-∞';
  return String(Number(x.toFixed(4)));
}

const ATOMIC = new Set(['atom', 'tense', 'not']);
const wrapped = (f: Formula): string => (ATOMIC.has(f.f) ? show(f) : `(${show(f)})`);

export function showTerm(t: Term): string {
  if (t.t === 'name') return t.name;
  if (t.t === 'event') return `[${show(t.phi)}]`;
  return t.count === undefined ? `lo ${t.pred}` : `lo[${number(t.count)}] ${t.pred}`;
}

export function show(f: Formula): string {
  switch (f.f) {
    case 'atom': {
      const args = [...f.args];
      while (args.length && args.at(-1) === null) args.pop();
      return args.length ? `${f.pred}(${args.map((a) => (a ? showTerm(a) : '_')).join(', ')})` : f.pred;
    }
    case 'tense': return `${f.op} ${wrapped(f.phi)}`;
    case 'not': return `¬${wrapped(f.phi)}`;
    case 'and': return f.parts.map(wrapped).join(' ∧ ');
    case 'quant': return `${f.q} x ∈ ${showTerm(f.domain)}: ${show(f.body)}`;
    case 'freq': return `${f.q} TIMES: ${show(f.phi)}`;
    case 'claim': {
      const a = f.args;
      const part = (before: string, x?: Formula) => (x ? `${before}${show(x)}` : '');
      const inner = f.kind === 'dB' || f.kind === 'P' ? show(a.phi!) + part(' | ', a.cond)
        : f.kind === 'W' ? `${show(a.e!)} ⇒ ${show(a.h!)}${part(' vs ', a.rival)}${part(' | ', a.bg)}`
          : `${show(a.e1!)}, ${show(a.e2!)} ⇒ ${show(a.h!)}${part(' vs ', a.rival)}`;
      return `${f.kind}[${showTerm(f.holder)}${f.time ? `@${f.time}` : ''}](${inner}) ${f.op} ${number(f.value)}`;
    }
    case 'band': {
      const t = `dB[${showTerm(f.holder)}](${show(f.phi)})`;
      if (f.lo !== null && f.hi !== null) return `${t} ∈ (${number(f.lo)}, ${number(f.hi)})`;
      return f.lo !== null ? `${t} > ${number(f.lo)}` : `${t} < ${number(f.hi!)}`;
    }
  }
}

export const showClause = (c: Clause): string =>
  (c.kind === 'EVID' ? `EVID ${c.evid}: ${show(c.formula)}` : `${c.kind} ${show(c.formula)}${c.focus ? ` {focus: ${c.focus}}` : ''}`);

// Reading the tree

export interface Leaf { cls: string; word: string }
export interface Node { label: string; kids: Part[] }
export type Part = Leaf | Node | Part[];

export const isLeaf = (x: unknown): x is Leaf => typeof x === 'object' && x !== null && 'cls' in x;
export const isNode = (x: unknown, label?: string): x is Node => typeof x === 'object' && x !== null && 'label' in x && (!label || (x as Node).label === label);
const leafOf = (x: unknown, ...cls: string[]): x is Leaf => isLeaf(x) && cls.includes(x.cls);

export function build(t: Compact): Part {
  if (typeof t === 'string') {
    const at = t.indexOf(':');
    return at < 0 ? { cls: t, word: '' } : { cls: t.slice(0, at), word: t.slice(at + 1) };
  }
  const first = t[0];
  if (typeof first === 'string' && /^[A-Z]+:?$/.test(first)) return { label: first.replace(':', ''), kids: t.slice(1).map(build) };
  return t.map(build);
}

/** Opens nameless groups; keeps words and named phrases. */
export const flat = (x: Part): (Leaf | Node)[] => (Array.isArray(x) ? x.flatMap(flat) : [x]);

const DIGITS: Record<string, number> = { no: 0, pa: 1, re: 2, ci: 3, vo: 4, mu: 5, xa: 6, ze: 7, bi: 8, so: 9 };
const COMPARE: Record<string, string> = { "su'o": '≥', "su'e": '≤', "za'u": '>', "me'i": '<', "ji'i": '≈' };
const QUANT: Record<string, string> = { ro: 'ALL', "so'a": 'ALMOST-ALL', "so'e": 'MOST', "so'i": 'MANY', "so'o": 'SEVERAL', "so'u": 'FEW' };
const EVIDENTIALS: Record<string, string> = {
  "za'a": 'observe', "ja'o": 'conclude', "pe'i": 'opine', "ba'a": 'expect', "su'a": 'generalize', "ti'e": 'hearsay',
  "ka'u": 'cultural', "se'o": 'internal', "ru'a": 'postulate', "ju'a": 'state', "ca'e": 'define',
};
const IGNORED = new Set(["ku'i", "ji'a"]); // but, also
const SPEAKER: Term = { t: 'name', name: 'speaker' };
const LISTENER: Term = { t: 'name', name: 'listener' };
const TENSES: Record<string, string> = { pu: 'PAST', ca: 'NOW', ba: 'FUT' };
const BELIEF_TIME: Record<string, string | undefined> = { pu: 'past', ca: undefined, ba: 'future' };
const PLACES: Record<string, number> = { fa: 0, fe: 1, fi: 2, fo: 3, fu: 4 };

type Num = { op: string; value: Value } | { op: 'Q'; name: string };

function readNumber(all: readonly string[]): Num {
  const words = [...all];
  let op = '=';
  if (words[0] !== undefined && COMPARE[words[0]]) {
    op = COMPARE[words.shift()!]!;
    if (!words.length && op === '≥') return { op: 'Q', name: 'AT-LEAST 1' };
  }
  if (words.length === 1 && words[0] === 'xo') return { op, value: '?' };
  if (words.length === 1 && QUANT[words[0]!] && op === '=') return { op: 'Q', name: QUANT[words[0]!]! };
  let [sign, whole, part, inPart] = [1, '', '', false];
  for (const w of words) {
    if (w === "ni'u") sign = -1;
    else if (w === 'pi') inPart = true;
    else if (w in DIGITS) inPart ? (part += DIGITS[w]) : (whole += DIGITS[w]);
    else throw new Unsupported(`number word ${w}`);
  }
  if (!whole && !part) throw new Unsupported('empty number');
  return { op, value: sign * Number(`${whole || 0}.${part || 0}`) + 0 };
}

const exact = (n: Num): { op: string; value: Value } => {
  if (n.op === 'Q') throw new Unsupported('a vague number here');
  return n as { op: string; value: Value };
};

/** How many of the first items are number words. */
function numberRun(items: readonly unknown[], from: number): number {
  let j = from;
  while (leafOf(items[j], 'PA')) j++;
  return j;
}

interface Indicators {
  exact: { op: string; value: Value }[];
  scale: ScaleWord[];
  evid: string[];
  xu: boolean;
  certain: boolean;
}

interface Ctx {
  question: boolean;
  focus: { ind: Indicators; label: string }[];
}

type Place = { term: Term } | { quant: string; domain: Term };

interface Selbri {
  neg: boolean;
  tense?: string;
  freq?: string;
  main?: { brivla: string } | { moi: string; op: string; value: Value };
}

export class Translator {
  private readonly scale: Map<string, ScaleWord>;

  constructor(scale: readonly ScaleWord[]) {
    this.scale = new Map(scale.map((s) => [s.form, s]));
  }

  /** Each clause of a parsed text. */
  clauses(tree: Tree): Clause[] {
    const top = build(compact(tree) ?? []);
    const items = flat(top);
    const leadingI = leafOf(items[0], 'I');
    const out: Clause[] = [];
    let prevailing: string[] = [];
    this.sentences(items).forEach(({ leaves, bridi }, n) => {
      // A word for how you know at the very start of a text covers all of it; how sure you are covers one sentence.
      if (n === 0 && !leadingI) prevailing = leaves.flatMap((l) => (l.cls === 'UI' && EVIDENTIALS[l.word] ? [EVIDENTIALS[l.word]!] : []));
      const ind = this.indicators(leaves);
      if (n > 0) ind.evid = [...prevailing.filter((k) => !ind.evid.includes(k)), ...ind.evid];
      const ctx: Ctx = { question: ind.xu, focus: [] };
      const phi = this.bridi(bridi, ctx);
      if (ctx.focus.length) {
        if (ind.exact.length || ind.scale.length || ind.xu) throw new Unsupported('indicators both on the sentence and on a word');
        for (const { ind: fi, label } of ctx.focus) out.push(...this.sentence(phi, { ...fi, evid: ind.evid }, label));
      } else out.push(...this.sentence(phi, ind));
    });
    return out;
  }

  private sentences(items: (Leaf | Node)[]): { leaves: Leaf[]; bridi: Node }[] {
    const groups: (Leaf | Node)[][] = [];
    let cur: (Leaf | Node)[] = [];
    for (const x of items) {
      if (leafOf(x, 'I')) {
        if (cur.length) groups.push(cur);
        cur = [];
      } else if (leafOf(x, 'JA') && !cur.length) {
        if (x.word !== 'je') throw new Unsupported(`sentence connective i${x.word}`);
      } else cur.push(x);
    }
    if (cur.length) groups.push(cur);
    return groups.map((s) => {
      const bridi = s.at(-1);
      const leaves = s.slice(0, -1);
      if (!isNode(bridi, 'BRIDI') || !leaves.every(isLeaf)) throw new Unsupported('sentence that is not one bridi with indicators before it');
      return { leaves: leaves as Leaf[], bridi };
    });
  }

  private indicators(leaves: readonly (Leaf | Node)[]): Indicators {
    const ind: Indicators = { exact: [], scale: [], evid: [], xu: false, certain: false };
    for (let i = 0; i < leaves.length; ) {
      const x = leaves[i]!;
      if (leafOf(x, 'PA')) {
        const j = numberRun(leaves, i);
        const end = leaves[j];
        if (!leafOf(end, 'MAI') || end.word !== "la'a'o") throw new Unsupported('a number among the indicators');
        ind.exact.push(exact(readNumber(leaves.slice(i, j).map((l) => (l as Leaf).word))));
        i = j + 1;
      } else if (leafOf(x, 'UI')) {
        let j = i + 1;
        while (leafOf(leaves[j], 'NAI', 'CAI')) j++;
        const mods = leaves.slice(i + 1, j).map((l) => (l as Leaf).word);
        const form = [x.word, ...mods].join('');
        if (x.word === "la'a") {
          const s = this.scale.get(form);
          if (!s) throw new Unsupported(`scale form ${form}`);
          ind.scale.push(s);
        } else if (mods.length) throw new Unsupported(`indicator ${form}`);
        else if (x.word === 'xu') ind.xu = true;
        else if (x.word === "ju'o") ind.certain = true;
        else if (EVIDENTIALS[x.word]) ind.evid.push(EVIDENTIALS[x.word]!);
        else if (!IGNORED.has(x.word)) throw new Unsupported(`indicator ${form}`);
        i = j;
      } else throw new Unsupported('something else among the indicators');
    }
    return ind;
  }

  private sentence(phi: Formula, ind: Indicators, focus?: string): Clause[] {
    const out: Clause[] = [];
    const att = (formula: Formula) => out.push({ kind: 'ATT', formula, focus });
    const db = (holder: Term, op: string, value: Value): Claim => ({ f: 'claim', kind: 'dB', holder, args: { phi }, op, value });
    if (new Set(ind.exact.filter((e) => e.op === '=').map((e) => e.value)).size > 1) throw new Slip('two different exact numbers on one claim');
    for (const s of ind.scale) {
      for (const { op, value } of ind.exact) {
        if (op === '=' && value !== '?' && !((s.min === null || s.min < value) && (s.max === null || value < s.max))) throw new Slip(`${s.form} and ${number(value)} la'a'o disagree`);
      }
    }
    if (ind.exact.some((e) => e.value === '?')) out.push({ kind: 'ASK', formula: db(LISTENER, '=', '?') });
    else if (ind.xu) out.push({ kind: 'ASK', formula: phi });
    else if (ind.exact.length) for (const { op, value } of ind.exact) att(db(SPEAKER, op, value)); // a rough word beside a number only adds emphasis
    else if (ind.scale.length) for (const s of ind.scale) att({ f: 'band', holder: SPEAKER, phi, lo: s.min, hi: s.max });
    else out.push({ kind: claimsIn(phi).some((c) => c.value === '?') ? 'ASK' : 'ASSERT', formula: phi });
    if (ind.certain) out.push({ kind: 'ATT', formula: db(SPEAKER, '=', Infinity) });
    return [...out, ...ind.evid.map((evid): Clause => ({ kind: 'EVID', formula: phi, evid }))];
  }

  private bridi(node: Node, ctx: Ctx): Formula {
    const head: (Leaf | Node)[] = [];
    const tails: { selbri: Node; after: (Leaf | Node)[] }[] = [];
    let cur: (typeof tails)[number] | null = null;
    for (const x of flat(node.kids)) {
      if (isNode(x, 'SELBRI')) tails.push((cur = { selbri: x, after: [] }));
      else if (leafOf(x, 'GIhA')) {
        if (x.word !== "gi'e") throw new Unsupported(`connective ${x.word}`);
        cur = null;
      } else (cur ? cur.after : head).push(x);
    }
    if (!tails.length) throw new Unsupported('bridi without a selbri');
    const out = tails.map(({ selbri, after }) => {
      const s = this.selbri(selbri, ctx);
      return this.claim(s, this.places([...head, ...after], ctx), ctx);
    });
    return out.length === 1 ? out[0]! : { f: 'and', parts: out };
  }

  private selbri(node: Node, ctx: Ctx): Selbri {
    const out: Selbri = { neg: false };
    const label = () => (!out.main ? '?' : 'brivla' in out.main ? out.main.brivla : out.main.moi);
    const setMain = (m: Selbri['main']) => {
      if (out.main) throw new Unsupported('tanru');
      out.main = m;
    };
    const walk = (items: (Leaf | Node)[]) => {
      for (let i = 0; i < items.length; ) {
        const x = items[i]!;
        if (isNode(x)) {
          if (x.label !== 'SELBRI') throw new Unsupported(`${x.label} in selbri`);
          walk(flat(x.kids));
          i++;
        } else if (x.cls === 'PA') {
          const j = numberRun(items, i);
          const next = items[j];
          const words = items.slice(i, j).map((l) => (l as Leaf).word);
          if (leafOf(next, 'MOI')) setMain({ moi: next.word, ...exact(readNumber(words)) });
          else if (leafOf(next, 'ROI')) {
            const n = readNumber(words);
            out.freq = n.op === 'Q' ? (n as { name: string }).name : `${{ '=': 'EXACTLY', '≥': 'AT-LEAST', '≤': 'AT-MOST' }[n.op] ?? n.op} ${number((n as { value: Value }).value)}`;
          } else if (leafOf(next, 'MAI')) ctx.focus.push({ ind: this.indicators(items.slice(i, j + 1)), label: label() });
          else throw new Unsupported('a number in the selbri');
          i = j + 1;
        } else if (['UI', 'CAI', 'NAI'].includes(x.cls)) {
          let j = i;
          while (leafOf(items[j], 'UI', 'CAI', 'NAI')) j++;
          ctx.focus.push({ ind: this.indicators(items.slice(i, j)), label: label() });
          i = j;
        } else {
          if (x.cls === 'NA') out.neg = !out.neg;
          else if (x.cls === 'PU') out.tense = x.word;
          else if (x.cls === 'G' || x.cls === 'L') setMain({ brivla: x.word });
          else throw new Unsupported(`${x.word || x.cls} in selbri`);
          i++;
        }
      }
    };
    walk(flat(node.kids));
    if (!out.main) throw new Unsupported('selbri without a main word');
    return out;
  }

  private places(items: (Leaf | Node)[], ctx: Ctx): (Place | null)[] {
    const out: (Place | null)[] = [null, null, null, null, null];
    let pos = 0;
    for (const x of items) {
      if (leafOf(x, 'FA') && x.word in PLACES) pos = PLACES[x.word]!;
      else if (isNode(x, 'SUMTI')) {
        if (pos > 4 || out[pos]) throw new Unsupported('two sumti in one place');
        out[pos++] = this.sumti(flat(x.kids), ctx);
      } else if (!leafOf(x, 'CU', 'VAU')) throw new Unsupported('something else among the sumti');
    }
    return out;
  }

  private sumti(all: (Leaf | Node)[], ctx: Ctx): Place {
    const items = [...all];
    // An indicator after a sumti is about that sumti alone.
    const trail: Leaf[] = [];
    while (leafOf(items.at(-1), 'UI', 'CAI', 'NAI', 'MAI') || (trail[0]?.cls === 'MAI' || (trail.length && trail[0]!.cls === 'PA') ? leafOf(items.at(-1), 'PA') : false)) trail.unshift(items.pop() as Leaf);
    if (trail.length) {
      const res = this.sumti(items, ctx);
      ctx.focus.push({ ind: this.indicators(trail), label: showTerm('term' in res ? res.term : res.domain) });
      return res;
    }
    const first = items[0];
    if (leafOf(first, 'KOhA') && items.length === 1) return { term: first.word === 'mi' ? SPEAKER : first.word === 'do' ? LISTENER : { t: 'name', name: first.word } };
    if (leafOf(first, 'LA')) return { term: { t: 'name', name: items.slice(1).filter((x) => leafOf(x, 'C')).map((x) => (x as Leaf).word).join('') } };
    if (leafOf(first, 'PA')) {
      const j = numberRun(items, 0);
      const n = readNumber(items.slice(0, j).map((l) => (l as Leaf).word));
      const rest = this.sumti(items.slice(j), ctx);
      if (!('term' in rest) || rest.term.t !== 'lo') throw new Unsupported('quantifier on a sumti that is not a lo description');
      const q = n.op === 'Q' ? (n as { name: string }).name : `${{ '=': 'EXACTLY', '≥': 'AT-LEAST', '≤': 'AT-MOST', '>': 'MORE-THAN', '<': 'FEWER-THAN', '≈': 'ABOUT' }[n.op]} ${number((n as { value: Value }).value)}`;
      return { quant: q, domain: rest.term };
    }
    if (leafOf(first, 'LE') && first.word === 'lo') {
      const j = numberRun(items, 1);
      let count: number | undefined;
      if (j > 1) {
        const n = exact(readNumber(items.slice(1, j).map((l) => (l as Leaf).word)));
        if (n.op !== '=' || n.value === '?') throw new Unsupported('inner quantifier with a comparison');
        count = n.value;
      }
      const rest = items.slice(j);
      const sel = rest[0];
      if (rest.length !== 1 || !isNode(sel, 'SELBRI')) throw new Unsupported('lo with something other than one selbri');
      const inside = flat(sel.kids);
      if (leafOf(inside[0], 'NU')) {
        if (!['nu', "du'u"].includes(inside[0].word)) throw new Unsupported(`abstraction ${inside[0].word}`);
        const body = inside.slice(1).filter((x) => !leafOf(x, 'KEI'));
        if (body.length !== 1 || !isNode(body[0], 'BRIDI')) throw new Unsupported('abstraction without one bridi');
        return { term: { t: 'event', phi: this.bridi(body[0], { question: false, focus: [] }) } };
      }
      if (inside.length === 1 && leafOf(inside[0], 'G', 'L')) return { term: { t: 'lo', pred: inside[0].word, count } };
      throw new Unsupported('lo with a complex selbri');
    }
    throw new Unsupported('this kind of sumti');
  }

  private claim(sel: Selbri, places: (Place | null)[], ctx: Ctx): Formula {
    const main = sel.main!;
    if ('moi' in main) {
      const { moi, op, value } = main;
      const event = (i: number): Formula | undefined => {
        const p = places[i];
        if (!p) return undefined;
        if (!('term' in p) || p.term.t !== 'event') throw new Unsupported("a probability word needs an abstraction (lo nu or lo du'u) here");
        return p.term.phi;
      };
      const held = (i?: number): Term => {
        const p = i === undefined ? null : places[i];
        if (p && !('term' in p)) throw new Unsupported('quantified holder');
        return p ? (p as { term: Term }).term : ctx.question || value === '?' ? LISTENER : SPEAKER;
      };
      let kind: ClaimKind;
      let args: Claim['args'];
      let need: (keyof Claim['args'])[];
      let holder: Term;
      if (moi === "cu'o'o" || moi === "cu'o") {
        if (moi === "cu'o" && value !== '?' && !(value >= 0 && value <= 1)) throw new Slip(`probability ${number(value)} with cu'o is impossible (dropped 'o of cu'o'o?)`);
        [kind, holder, args, need] = [moi === "cu'o" ? 'P' : 'dB', held(2), { phi: event(0), cond: event(1) }, ['phi']];
      } else if (moi === "ja'o'o") [kind, holder, args, need] = ['W', held(), { e: event(0), h: event(1), rival: event(2), bg: event(3) }, ['e', 'h']];
      else if (moi === "ku'a'o") [kind, holder, args, need] = ['OV', held(), { e1: event(0), e2: event(1), h: event(2), rival: event(3) }, ['e1', 'e2', 'h']];
      else throw new Unsupported(`MOI word ${moi}`);
      if (need.some((k) => !args[k])) throw new Unsupported(`${moi} with a required place empty`);
      const f: Formula = { f: 'claim', kind, holder, time: sel.tense && BELIEF_TIME[sel.tense], args, op, value };
      return sel.neg ? { f: 'not', phi: f } : f;
    }
    const quants = places.filter((p) => p && 'quant' in p) as { quant: string; domain: Term }[];
    if (quants.length > 1) throw new Unsupported('more than one quantified sumti');
    let f: Formula = { f: 'atom', pred: main.brivla, args: places.map((p) => (!p ? null : 'quant' in p ? { t: 'name', name: 'x' } : p.term)) };
    if (sel.neg) f = { f: 'not', phi: f };
    if (sel.tense) f = { f: 'tense', op: TENSES[sel.tense] ?? sel.tense, phi: f };
    if (sel.freq) f = { f: 'freq', q: sel.freq, phi: f };
    return quants[0] ? { f: 'quant', q: quants[0].quant, domain: quants[0].domain, body: f } : f;
  }
}

function claimsIn(f: Formula): Claim[] {
  if (f.f === 'claim') return [f];
  if (f.f === 'not') return claimsIn(f.phi);
  if (f.f === 'and') return f.parts.flatMap(claimsIn);
  return [];
}
