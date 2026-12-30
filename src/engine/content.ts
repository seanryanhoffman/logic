import { parseBarProof } from '../logic/barproof';
import { parse, tryParse, type Tongue } from '../logic/parse';
import { checkProof } from '../logic/proof';
import { isTFL, signatureOf } from '../logic/syntax';
import { lettersOf } from '../logic/truth';
import { envOf, holErrors, holProofErrors, lambdaErrors, reduceErrors, startOf, typeofAnswer } from '../lambda/cards';
import { prepare } from '../lambda/models';
import { parseTerm } from '../lambda/parse';
import { reduce } from '../lambda/reduce';
import { kripkeErrors, read, treeErrors, valuesErrors, valueTable, worldsCardErrors } from '../modal/cards';
import { TREE_SYSTEMS } from '../modal/tree';
import { tongueOf, trueAt, worldsErrors } from '../modal/worlds';
import { allowedRules, counterModelProblem, evaluateAnswer, fixProofAnswer, modelToInterpretation, outsideKey, proofProblem, proofTongue, ruleQuestion, symbolizeTongue, tflQuestion } from './cards';
import { boardProblems, fitGrowth, GROWTHS, idsOf, stateProblems } from '../algo/board';
import { ask as askNet, networkProblems, pathsBetween, query, type Network } from '../prob/network';
import { evaluate } from '../prob/num';
import { chancesProblem, numberAnswer } from '../prob/cards';
import { splitCondition } from '../prob/worlds';
import { argumentClauses, buildErrors, expressErrors, isSetFact, namedSets, refutation, resolveErrors, setErrors, stepsErrors } from '../meta/cards';
import { evaluate as setValue, wrong as setWrong } from '../meta/sets';
import { trueOf } from '../logic/arithmetic';
import { bracketsErrors, heapErrors, liveErrors, shareErrors, sprigBlockErrors, sprigErrors, stackErrors, stemErrors } from '../sprig/cards';
import { parseExpr } from '../sprig/read';
import { readStem } from '../sprig/stem';
import { readThree } from '../sprig/three';
import { crateBlockErrors, rattleErrors, runsErrors } from '../rattle/cards';
import { promiseErrors } from '../rattle/promise';
import { spotsErrors } from '../rattle/spots';
import { forwardProblems, isNetBlock, mishapErrors, netBlockErrors, packetErrors, protocolCardErrors, roundsErrors, talkErrors, windowErrors } from '../net/cards';
import { crackErrors, defendErrors, fillErrors, intruderErrors, isSecBlock, secBlockErrors, secureErrors, wallErrors } from '../sec/cards';
import { diskErrors, evictErrors, raceErrors, scheduleErrors, syncErrors, translateErrors, wrongRun } from '../os/cards';
import { copyOf, format, halfway, perform } from '../os/disk';
import { translate, visits } from '../os/pages';
import { run as runPlan } from '../os/sched';
import { explore, program as threadProgram } from '../os/threads';
import { askedErrors, belongsErrors, deriveErrors, exampleErrors, langErrors, pumpErrors, walkErrors } from '../automata/langs';
import type { SqlTable } from '../sql/engine';
import { isPlace } from '../chips/judge';
import { clipName } from '../lang/audio';
import { CARD_KINDS, type BitField, type CardDef, type CourseDef, type LessonBlock, type PlacedCard, type PythonTest, type TwigGiven } from './types';

// Course content lives as JSON under content/. This checks it before anything ships.

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function validateCourses(courses: readonly unknown[]): string[] {
  const errors: string[] = [];
  const courseIds = new Set<string>();
  const cardIds = new Set<string>();
  const orders = new Set<number>();
  courses.forEach((raw, ci) => {
    const c = raw as Partial<CourseDef>;
    const where = `course ${typeof c?.id === 'string' ? c.id : `#${ci + 1}`}`;
    if (typeof c?.id !== 'string' || !ID.test(c.id)) errors.push(`${where}: id must be lowercase words joined by hyphens`);
    else if (courseIds.has(c.id)) errors.push(`${where}: duplicate course id`);
    else courseIds.add(c.id);
    if (typeof c?.title !== 'string' || !c.title.trim()) errors.push(`${where}: missing title`);
    if (typeof c?.order !== 'number') errors.push(`${where}: missing order`);
    else if (orders.has(c.order)) errors.push(`${where}: another course has order ${c.order}`);
    else orders.add(c.order);
    const unitNs = new Set((Array.isArray(c?.units) ? c.units : []).map((u) => u?.n));
    if (!Array.isArray(c?.decks) || c.decks.length === 0) {
      errors.push(`${where}: needs at least one deck`);
      return;
    }
    const deckIds = new Set<string>();
    c.decks.forEach((d, di) => {
      const dw = `${where}, deck ${typeof d?.id === 'string' ? d.id : `#${di + 1}`}`;
      if (typeof d?.id !== 'string' || !ID.test(d.id)) errors.push(`${dw}: bad id`);
      else if (deckIds.has(d.id)) errors.push(`${dw}: duplicate deck id`);
      else deckIds.add(d.id);
      if (typeof d?.title !== 'string' || !d.title.trim()) errors.push(`${dw}: missing title`);
      if (d?.unit !== undefined && !unitNs.has(d.unit)) errors.push(`${dw}: unit ${String(d.unit)} isn't in the course's units`);
      if (d?.lesson !== undefined) {
        if (!Array.isArray(d.lesson) || d.lesson.length === 0) errors.push(`${dw}: lesson must be a list of blocks`);
        else d.lesson.forEach((b, bi) => errors.push(...checkBlock(b, `${dw}, lesson block ${bi + 1}`)));
      }
      if (!Array.isArray(d?.cards) || d.cards.length === 0) {
        errors.push(`${dw}: needs at least one card`);
        return;
      }
      const prefix = `${c.id}/${d.id}/`;
      d.cards.forEach((card, k) => {
        const kw = `${dw}, card ${typeof card?.id === 'string' ? card.id : `#${k + 1}`}`;
        if (typeof card?.id !== 'string' || !card.id.startsWith(prefix) || !ID.test(card.id.slice(prefix.length))) {
          errors.push(`${kw}: id must be "${prefix}<name>"`);
        } else if (cardIds.has(card.id)) errors.push(`${kw}: duplicate card id`);
        else cardIds.add(card.id);
        if (!(CARD_KINDS as readonly string[]).includes(card?.kind)) errors.push(`${kw}: unknown kind "${String(card?.kind)}"`);
        else errors.push(...checkCard(card).map((e) => `${kw}: ${e}`));
        if (card?.notes !== undefined && typeof card.notes !== 'string') errors.push(`${kw}: notes must be text`);
        if (card?.kicker !== undefined && (typeof card.kicker !== 'string' || !card.kicker || card.kicker.length > 40)) errors.push(`${kw}: kicker must be a short text`);
      });
    });
  });
  return errors;
}

const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
const fileList = (f: unknown) => !!f && typeof f === 'object' && Object.entries(f).every(([k, v]) => /^[\w.-]+$/.test(k) && typeof v === 'string');
const lines = (l: unknown) => Array.isArray(l) && l.length > 0 && l.every((x) => typeof x === 'string');
const MAX_TABLE_LETTERS = 3;
const noGuillemets = (s: unknown) => typeof s === 'string' && !/[«»]/.test(s);
const bareLojban = (s: unknown, what: string): string[] => (!text(s) ? [`${what} is missing`] : noGuillemets(s) ? [] : [`${what} is written without «»`]);

function formulaErrors(s: unknown, what: string, opts: { tfl?: boolean; numbers?: boolean; tongue?: Tongue } = {}): string[] {
  if (typeof s !== 'string') return [`${what} is missing`];
  const r = tryParse(s, opts.numbers ?? opts.tongue);
  if (!r.ok) return [`${what} "${s}" doesn't parse: ${r.error}`];
  if (opts.tfl && !isTFL(r.formula)) return [`${what} "${s}" must be a TFL sentence`];
  return [];
}

function proofErrors(lines: unknown, what: string): string[] {
  if (!Array.isArray(lines) || lines.length === 0) return [`${what} needs proof lines`];
  try {
    parseBarProof(lines as string[]);
    return [];
  } catch (e) {
    return [`${what}: ${(e as Error).message}`];
  }
}

function pythonTests(tests: unknown): string[] {
  if (!Array.isArray(tests) || !tests.length) return ['needs tests'];
  return (tests as PythonTest[]).flatMap((t, i) => {
    const e: string[] = [];
    if (!t || (t.gives === undefined && t.prints === undefined && t.raises === undefined && t.leaves === undefined)) e.push(`test ${i + 1} needs gives, prints, raises or leaves`);
    else if (t.gives !== undefined && !text(t.ask)) e.push(`test ${i + 1}: gives needs something to ask`);
    if (t?.with !== undefined && !lines(t.with)) e.push(`test ${i + 1}: with must be lines of program`);
    for (const k of ['files', 'leaves'] as const) if (t?.[k] !== undefined && !fileList(t[k])) e.push(`test ${i + 1}: ${k} must be names with their text`);
    return e;
  });
}

const netErrors = (n: unknown): string[] => {
  const vars = (n as Network | undefined)?.vars;
  return Array.isArray(vars) && vars.every((v) => v && typeof v.id === 'string' && lines(v.p)) ? networkProblems(n as Network) : ['the network needs vars, each with an id and its chances'];
};
const gridErrors = (g: unknown): string[] => (Array.isArray(g) && g.length > 1 && g.every((r) => Array.isArray(r) && r.length === (g[0] as unknown[]).length && r.every((c) => typeof c === 'string')) ? [] : ['a table needs a row of headings and rows as long as it']);
function givesErrors(g: unknown, what: string): string[] {
  if (!g || typeof g !== 'object' || !Object.keys(g).length) return [`${what} needs gives: each answer with its chance`];
  return Object.entries(g).flatMap(([k, v]) => {
    try {
      const x = evaluate(String(v)).x;
      return x >= 0 && x <= 1 ? [] : [`${what}: ${k} has chance ${v}`];
    } catch (e) {
      return [`${what}: ${k}: ${(e as Error).message}`];
    }
  });
}

const dbErrors = (c: { db?: unknown; with?: unknown }): string[] => [
  ...(c.db === undefined || text(c.db) || lines(c.db) ? [] : ['db must be a name, or lines of SQL']),
  ...(c.with === undefined || lines(c.with) ? [] : ['with must be lines of SQL']),
];
const PAGE_PARTS = ['html', 'css', 'js'];
const BITS_AS = ['plain', 'signed', 'hex', 'letter', 'twig'];
function bitErrors(value: number, width: number, as?: readonly string[], fields?: readonly BitField[]): string[] {
  return [
    ...(Number.isInteger(width) && width >= 1 && width <= 16 ? [] : ['width must be from 1 to 16']),
    ...(Number.isInteger(value) && value >= 0 && value < 2 ** width ? [] : ['the number must fit in the bits']),
    ...(as === undefined || as.every((a) => BITS_AS.includes(a)) ? [] : [`as must be some of ${BITS_AS.join(', ')}`]),
    ...(fields === undefined || fields.reduce((n, f) => n + f[1], 0) === width ? [] : ['the fields must add up to the width']),
  ];
}
const givenErrors = (g: TwigGiven | undefined): string[] => [
  ...Object.entries(g?.regs ?? {}).flatMap(([r, v]) => (/^r[1-7]$/.test(r) && Number.isInteger(v) ? [] : [`given: ${r} must be a register with a number`])),
  ...Object.entries(g?.mem ?? {}).flatMap(([at, vs]) => (/^\d+$/.test(at) && Array.isArray(vs) && vs.length && vs.every(Number.isInteger) ? [] : [`given: memory ${at} must be a list of numbers`])),
];
const sqlTable = (t: SqlTable | undefined): boolean => !!t && lines(t.columns) && Array.isArray(t.rows) && t.rows.every((r) => Array.isArray(r) && r.length === t.columns.length && r.every((c) => c === null || typeof c === 'number' || typeof c === 'string'));

function checkBlock(b: LessonBlock, where: string): string[] {
  const at = (e: string[]) => e.map((x) => `${where}: ${x}`);
  if (typeof b === 'string') return b.trim() ? [] : [`${where}: empty paragraph`];
  if (b && typeof b === 'object') {
    if ('h' in b) return text(b.h) ? [] : [`${where}: empty heading`];
    if ('list' in b) return Array.isArray(b.list) && b.list.length && b.list.every(text) ? [] : [`${where}: bad list`];
    if ('jbo' in b) return text(b.jbo) && text(b.en) && noGuillemets(b.jbo) ? [] : [`${where}: a Lojban example needs plain jbo and en`];
    if ('code' in b) return Array.isArray(b.code) && b.code.length && b.code.every((l) => typeof l === 'string') ? [] : [`${where}: a code block needs lines`];
    if ('example' in b) return [...(text(b.example) ? [] : [`${where}: empty example`]), ...formulaErrors(b.formula, `${where}: formula`, { tongue: b.tongue ?? tongueOf([b.formula]) })];
    if ('formula' in b) return formulaErrors(b.formula, `${where}: formula`, { numbers: b.numbers, tongue: b.tongue ?? tongueOf([b.formula]) });
    if ('worlds' in b) return at([...worldsErrors(b.worlds), ...(b.ask === undefined ? [] : tried(() => trueAt(read(b.ask!, b.tongue), b.worlds)))]);
    if ('tree' in b) return at(!lines(b.tree) || !TREE_SYSTEMS.includes(b.system ?? 'K') ? ['needs an argument and a system that has trees'] : tried(() => treeErrors({ id: '', kind: 'tree', argument: b.tree, system: b.system }).filter((x) => !x.startsWith('there’s too little')).forEach((x) => { throw new Error(x); })));
    if ('values' in b) return at(!lines(b.values) ? ['needs sentences'] : tried(() => valueTable({ logic: b.logic, formulas: b.values, only: b.only })));
    if ('lambda' in b) return at(!text(b.lambda) ? ['needs a term'] : tried(() => { const r = reduce(startOf({ term: b.lambda, uses: b.uses }), b.order === 'inner' ? 'value' : 'normal', b.only ?? 400); if (!r.done && !b.only) throw new Error('it never comes to an end: say how many steps to show with only'); }));
    if ('term' in b) return at(tried(() => { parseTerm(b.term); envOf(b.env); }));
    if ('holproof' in b) return at(!lines(b.holproof) ? ['needs a proof'] : tried(() => { for (const x of holProofErrors(b.holproof, undefined, b.types)) throw new Error(x); }));
    if ('hol' in b) return at(tried(() => { prepare([parseTerm(b.hol, true)], envOf(b.types)); }));
    if ('antt' in b) return at([...(lines(b.antt) ? [] : ['needs lines of AnTT']), ...(b.folded === undefined || lines(b.folded) ? [] : ['folded must be lines of AnTT']), ...(b.says === undefined || lines(b.says) ? [] : ['says must be a list'])]);
    // Course 14. What C programs print, and pictures of their memory, are tried in tests/os-course-*.test.ts.
    if ('c' in b) return at([...(lines(b.c) ? [] : ['needs lines of C']), ...(b.folded === undefined || lines(b.folded) ? [] : ['folded must be lines of C']), ...(b.files && !fileList(b.files) ? ['files must be names with their text'] : []), ...(b.out === undefined && !b.varies && !b.bad ? ['say what it prints (out), or that it varies'] : [])]);
    if ('memory' in b) return at(lines(b.memory) && Array.isArray(b.boxes) && b.boxes.length ? [] : ['needs lines of C with a //@ line, and the boxes it makes']);
    if ('plan' in b) return at(tried(() => { for (const rule of b.rules ?? [b.plan.rule]) if (runPlan({ ...b.plan, rule }).length > 30) throw new Error('takes more than 30 units'); }));
    if ('space' in b) return at(tried(() => { translate(b.space, b.address, b.access); }));
    if ('visits' in b) return at(!lines(b.visits) ? ['needs the pages that are used'] : tried(() => { for (const r of b.rules ?? [b.rule]) visits(b.visits, b.frames, r); }));
    if ('threads' in b) return at(tried(() => { const t = explore(threadProgram({ shared: b.shared, threads: b.threads }), { ends: b.ends, always: b.always }).trouble; if (t?.k === 'error' || t?.k === 'toomany') throw new Error(t.k === 'error' ? t.message : 'too many orders to try'); }));
    if ('disk' in b) return at(tried(() => { const d = format(b.disk); for (const w of b.works) { const c = copyOf(d); perform(c, w); } if (b.arrived) halfway(d, b.works[0]!, b.arrived); }));
    if ('crate' in b) return at(crateBlockErrors(b));
    // Course 16.
    if ('sprig' in b) return at(sprigBlockErrors(b));
    if ('stem' in b) return at(readStem(b.stem.join('\n')).errors.map((x) => x.message));
    if ('parsed' in b) return at(tried(() => { parseExpr(b.parsed); }));
    if ('three' in b) return at(readThree(b.three.join('\n')).bad.map((n) => `can’t read line ${n}`));
    if ('heap' in b) return at(tried(() => { for (const x of heapErrors({ id: '', kind: 'heap', prompt: '', heap: b.heap, ask: b.show === 'moved' ? 'moved' : 'swept' })) if (b.show === 'moved' || b.show === 'swept' || x !== 'nothing is to be tapped') throw new Error(x); }));
    // Course 18.
    if (isSecBlock(b)) return at(tried(() => { for (const x of secBlockErrors(b)) throw new Error(x); }));
    // Course 17.
    if (isNetBlock(b)) return at(tried(() => { for (const x of netBlockErrors(b)) throw new Error(x); }));
    if ('table' in b) {
      const e = formulaErrors(b.table, `${where}: table`, { tfl: true });
      if (e.length) return e;
      return lettersOf([tryParseOk(b.table)]).length > 4 ? [`${where}: a table with more than 4 letters is too big for a phone`] : [];
    }
    if ('prolog' in b) {
      if (!lines(b.prolog) && !(Array.isArray(b.prolog) && !b.prolog.length && b.asks?.length)) return [`${where}: a prolog block needs a program, or questions`];
      return (b.asks ?? []).every((a) => text(a.ask) && text(a.gives)) ? [] : [`${where}: every question needs ask and gives`];
    }
    if ('watch' in b) {
      const e = boardProblems(b.watch);
      if (!e.length) {
        if (!Array.isArray(b.states) || b.states.length < 2) e.push('needs at least two steps');
        else b.states.forEach((s, i) => e.push(...stateProblems(b.watch, s).map((x) => `step ${i + 1}: ${x}`), ...(text(s.say) ? [] : [`step ${i + 1} doesn’t say what happens`])));
      }
      if (!lines(b.by)) e.push('needs the Python that makes its steps (by)');
      return e.map((x) => `${where}: ${x}`);
    }
    if ('page' in b) {
      const parts = Object.entries(b.page ?? {});
      if (!parts.length || !parts.every(([k, v]) => PAGE_PARTS.includes(k) && lines(v))) return [`${where}: a page needs lines of html, css or js`];
      return b.show?.some((k) => !b.page[k]) ? [`${where}: show names a part the page hasn’t got`] : [];
    }
    if ('typed' in b) return lines(b.typed) && (b.error === undefined || /^\d+: TS\d+$/.test(b.error)) ? [] : [`${where}: typed needs lines, and an error is written like "2: TS2322"`];
    if ('js' in b) {
      if (!lines(b.js) && !(Array.isArray(b.js) && !b.js.length && b.asks?.length)) return [`${where}: a js block needs a program, or lines to ask`];
      if (b.folded !== undefined && !lines(b.folded)) return [`${where}: folded must be lines of program`];
      return (b.asks ?? []).every((a) => text(a.ask) && text(a.gives)) ? [] : [`${where}: every question needs ask and gives`];
    }
    if ('python' in b) {
      if (!lines(b.python) && !(Array.isArray(b.python) && !b.python.length && b.asks?.length)) return [`${where}: a python block needs a program, or lines to ask`];
      if (b.folded !== undefined && !lines(b.folded)) return [`${where}: folded must be lines of program`];
      if (b.files && !fileList(b.files)) return [`${where}: files must be names with their text`];
      return (b.asks ?? []).every((a) => text(a.ask) && text(a.gives)) ? [] : [`${where}: every ask needs what it gives`];
    }
    if ('lang' in b) {
      const errors = langErrors({ form: b.lang, text: b.text });
      return at(errors.length || b.word === undefined || text(b.word) ? errors : ['the word is empty: write ε']);
    }
    if ('chip' in b) return at(lines(b.chip) ? [] : ['needs a chip']);
    if ('twig' in b) return at([...(lines(b.twig) ? [] : ['needs a program']), ...givenErrors(b.given), ...((b.show ?? []).every(isPlace) ? [] : ['show must be places'])]);
    if ('bits' in b) return at(bitErrors(b.bits, b.width, b.as, b.fields));
    if ('sql' in b) return at([...(lines(b.sql) ? [] : ['needs SQL']), ...dbErrors(b), ...((b.out ?? []).every(sqlTable) ? [] : ['out must be tables']), ...(b.error === undefined || text(b.error) ? [] : ['error must be text'])]);
    if ('database' in b) return at([...dbErrors({ db: b.database }), ...(b.show === undefined || lines(b.show) ? [] : ['show must be names of tables'])]);
    if ('net' in b) {
      const e = netErrors(b.net);
      return at(e.length ? e : (b.asks ?? []).flatMap((q) => { try { return askNet(b.net, q) ? [] : [`${q}: what’s given can’t happen`]; } catch (x) { return [`${q}: ${(x as Error).message}`]; } }));
    }
    if ('sets' in b) return at(!lines(b.sets) ? ['needs sets or statements'] : tried(() => { const names = namedSets(b.given); b.sets.forEach((s) => isSetFact(s) ? setWrong(s, names) : setValue(s, names)); }));
    if ('about' in b) return at([...formulaErrors(b.about, 'formula', { numbers: true }), ...(b.coded ? [] : tried(() => trueOf(parse(b.about, true), ['x'], b.upto ?? 30)))]);
    if ('refute' in b) return at(!lines(b.refute) ? ['needs premises and a conclusion'] : tried(() => { if (!refutation(argumentClauses(b.refute)).found) throw new Error('the prover finds no refutation'); }));
    if ('model' in b) return at(tried(() => { const fs = (b.asks ?? []).map((s) => parse(s)); modelToInterpretation(b.model, fs); }));
    if ('grid' in b) return at(gridErrors(b.grid));
    if ('sum' in b) { try { evaluate(b.sum); return []; } catch (x) { return at([`${b.sum}: ${(x as Error).message}`]); } }
    if ('problog' in b) return at([...(lines(b.problog) ? [] : ['needs a program']), ...givesErrors(b.gives, 'the program')]);
    if ('webppl' in b) return at([...(lines(b.webppl) ? [] : ['needs a program']), ...givesErrors(b.gives, 'the program')]);
    if ('proof' in b) {
      const e = proofErrors(b.proof, `${where}: proof`);
      if (e.length) return e;
      const tongue = b.numbers ?? tongueOf(b.proof);
      const res = checkProof(parseBarProof(b.proof), undefined, allowedRules(b.rules ?? (tongue === 'modal' ? 'S5' : 'all')), tongue);
      return res.complete ? [] : [`${where}: the worked proof doesn't check: ${describe(res)}`];
    }
  }
  return [`${where}: unknown block`];
}

/** What goes wrong, if anything does. */
const tried = (f: () => void): string[] => { try { f(); return []; } catch (x) { return [(x as Error).message]; } };
function tryParseOk(s: string) {
  const r = tryParse(s);
  if (!r.ok) throw new Error(r.error);
  return r.formula;
}

function describe(res: ReturnType<typeof checkProof>): string {
  const bad = res.lines.flatMap((r, i) => r.messages.map((m) => `line ${i + 1}: ${m}`));
  return bad.length ? bad.join('; ') : res.status;
}

/** Checks one card of a known kind, running the logic checkers where the kind has them. */
function checkCard(card: CardDef): string[] {
  const e: string[] = [];
  try {
    switch (card.kind) {
      case 'basic':
        if (!text(card.front)) e.push('empty front');
        if (!text(card.back)) e.push('empty back');
        break;
      case 'choice':
        if (!text(card.prompt)) e.push('empty prompt');
        if (!Array.isArray(card.choices) || card.choices.length < 2 || !card.choices.every(text)) e.push('needs at least two choices');
        else if (new Set(card.choices).size !== card.choices.length) e.push('choices repeat');
        else if (!Number.isInteger(card.answer) || card.answer < 0 || card.answer >= card.choices.length) e.push('answer must be the index of a choice');
        if (card.show !== undefined && (!Array.isArray(card.show) || !card.show.every(text))) e.push('show must be a list of lines');
        break;
      case 'symbolize': {
        if (!text(card.prompt)) e.push('empty prompt');
        if (!card.key || typeof card.key !== 'object' || !Object.keys(card.key).length) e.push('needs a key');
        if (card.domain !== undefined && !text(card.domain)) e.push('domain must be text');
        const tongue = symbolizeTongue(card);
        const fe = formulaErrors(card.answer, 'answer', { tongue });
        e.push(...fe);
        if (!fe.length && card.key) {
          const extra = outsideKey(parse(card.answer, tongue), card.key);
          if (extra.length) e.push(`answer uses ${extra.join(', ')}, which the key doesn't define`);
          const sig = signatureOf([parse(card.answer, tongue)]);
          for (const k of Object.keys(card.key)) {
            const sym = k.replace(/\(.*$/, '').trim();
            if (!sig.preds.has(sym) && !sig.names.has(sym) && !(tongue && /^([□◇]|[KB][a-r])$/.test(sym) && card.answer.includes(sym))) e.push(`key letter ${k} isn't used in the answer`);
          }
        }
        break;
      }
      case 'truthtable': {
        const fe = formulaErrors(card.formula, 'formula', { tfl: true });
        e.push(...fe);
        if (!fe.length && lettersOf([tryParseOk(card.formula)]).length > MAX_TABLE_LETTERS) e.push(`truth-table cards use at most ${MAX_TABLE_LETTERS} letters`);
        if (card.columns !== undefined && card.columns !== 'all' && card.columns !== 'main') e.push('columns must be "all" or "main"');
        break;
      }
      case 'tfl': {
        const need = { classify: [1, 1], valid: [2, 6], equivalent: [2, 2], consistent: [1, 6] }[card.ask];
        if (!need) {
          e.push(`unknown question "${String(card.ask)}"`);
          break;
        }
        if (!Array.isArray(card.sentences) || card.sentences.length < need[0] || card.sentences.length > need[1]) e.push(`"${card.ask}" takes ${need[0] === need[1] ? need[0] : `${need[0]} to ${need[1]}`} sentences`);
        else {
          card.sentences.forEach((s, i) => e.push(...formulaErrors(s, `sentence ${i + 1}`, { tfl: true })));
          if (!e.length) tflQuestion(card);
        }
        break;
      }
      case 'rule': {
        const pe = proofErrors(card.proof, 'proof');
        if (pe.length) return pe;
        const lines = parseBarProof(card.proof);
        const res = checkProof(lines, undefined, allowedRules(tongueOf(card.proof) ? 'S5' : 'all'), tongueOf(card.proof));
        if (!res.correct) e.push(`the proof must be correct: ${describe(res)}`);
        if (!Number.isInteger(card.line) || card.line < 1 || card.line > lines.length) e.push('line is out of range');
        else if (/^\s*(pr|as)\b/i.test(lines[card.line - 1].rule)) e.push('pick a line justified by a rule, not a premise or assumption');
        else ruleQuestion(card);
        break;
      }
      case 'fixproof': {
        const pe = proofErrors(card.proof, 'proof');
        if (pe.length) return pe;
        if (!text(card.explain)) e.push('needs an explanation');
        fixProofAnswer(card);
        break;
      }
      case 'proof': {
        if (!Array.isArray(card.premises)) e.push('premises must be a list');
        else card.premises.forEach((p, i) => e.push(...formulaErrors(p, `premise ${i + 1}`, { tongue: proofTongue(card) })));
        e.push(...formulaErrors(card.conclusion, 'conclusion', { tongue: proofTongue(card) }));
        if (!['tfl-basic', 'tfl', 'fol-basic', 'all', 'K', 'T', 'S4', 'S5', 'int'].includes(card.rules)) e.push('rules must be tfl-basic, tfl, fol-basic, all, K, T, S4, S5 or int');
        const pe = proofErrors(card.solution, 'solution');
        e.push(...pe);
        if (!e.length) {
          const res = checkProof(parseBarProof(card.solution), proofProblem(card), allowedRules(card.rules), proofTongue(card));
          if (!res.complete) e.push(`the solution doesn't check: ${describe(res)}`);
          const prs = parseBarProof(card.solution).filter((l) => /^\s*pr\b/i.test(l.rule)).map((l) => l.formula);
          if (prs.length !== card.premises.length) e.push('the solution must list every premise, in order, as PR lines');
        }
        break;
      }
      case 'task': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!text(card.check)) e.push('needs a check script');
        if (card.setup !== undefined && typeof card.setup !== 'string') e.push('setup must be a script');
        if (!Array.isArray(card.solution) || !card.solution.length || card.solution.some((l) => typeof l !== 'string' || !l.trim())) e.push('needs a solution: one or more commands');
        // Whether the check really passes on the solution and fails before it is proved by
        // tests/sandbox.test.ts, which runs every task in the real sandbox.
        break;
      }
      case 'evaluate': {
        e.push(...formulaErrors(card.sentence, 'sentence'));
        if (!card.model || typeof card.model !== 'object') e.push('needs a model');
        if (!e.length) evaluateAnswer(card); // throws, with a reason, if the model doesn't fit the sentence
        break;
      }
      case 'countermodel': {
        if (!Array.isArray(card.premises)) e.push('premises must be a list');
        else card.premises.forEach((p, i) => e.push(...formulaErrors(p, `premise ${i + 1}`)));
        e.push(...formulaErrors(card.conclusion, 'conclusion'));
        if (!e.length) counterModelProblem(card); // throws if the argument has no small counter-model
        break;
      }
      // Prolog cards. Whether the programs pass and the replies are what Prolog really says is proved
      // by tests/prolog-course.test.ts, which runs them all.
      case 'program': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('needs a solution');
        for (const k of ['given', 'starter'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines of program`);
        if (!Array.isArray(card.tests) || !card.tests.length) e.push('needs tests');
        else card.tests.forEach((t, i) => {
          if (!text(t?.ask) || !Array.isArray(t.gives) || !t.gives.every(text)) e.push(`test ${i + 1} needs ask, and gives (a list of answers)`);
          else if (t.first && !t.gives.length) e.push(`test ${i + 1}: first needs at least one answer`);
          if (t?.with !== undefined && !lines(t.with)) e.push(`test ${i + 1}: with must be lines of program`);
        });
        break;
      }
      case 'query':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.program)) e.push('needs a program');
        if (!text(card.answer)) e.push('needs an answer: the question to ask');
        else if (card.about && !card.about.every((v) => card.answer.includes(v) && card.prompt.includes(v))) e.push('about must name variables of the prompt and the answer');
        break;
      case 'predict':
        if (!text(card.ask)) e.push('needs a question to ask');
        if (card.program !== undefined && !lines(card.program)) e.push('program must be lines of program');
        if (!Array.isArray(card.choices) || card.choices.length < 2 || !card.choices.every(text)) e.push('needs at least two choices');
        else if (new Set(card.choices).size !== card.choices.length) e.push('choices repeat');
        else if (!Number.isInteger(card.answer) || !card.choices[card.answer]) e.push('answer must be the number of a choice');
        break;
      // Python cards. Whether the programs pass and print what's written is proved by
      // tests/python-course-*.test.ts, which run them all.
      case 'code':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('needs a solution');
        for (const k of ['given', 'starter'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines of program`);
        if (card.files !== undefined && !fileList(card.files)) e.push('files must be names with their text');
        if (card.without !== undefined && !lines(card.without)) e.push('without must be names');
        if (card.lang !== undefined && card.lang !== 'js') e.push('lang must be js, or left out for Python');
        if (card.file !== undefined && (card.lang !== 'js' || !lines(card.given))) e.push('file is for JavaScript, with the program that uses it as given');
        e.push(...pythonTests(card.tests));
        break;
      case 'output':
        if (!lines(card.program)) e.push('needs a program');
        if (!text(card.answer)) e.push('needs an answer');
        if (card.choices && (card.choices.length < 2 || !card.choices.every(text) || new Set(card.choices).size !== card.choices.length || !card.choices.includes(card.answer))) e.push('choices must differ and include the answer');
        break;
      case 'arrange': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.lines) || card.lines.length < 3) e.push('needs at least three lines');
        else if (card.extra !== undefined && (!lines(card.extra) || card.extra.some((l) => card.lines.includes(l)))) e.push('extra must be lines that aren’t in the program');
        e.push(...pythonTests(card.tests));
        break;
      }
      // Whether the pages do what's asked is proved by tests/javascript-course-*.test.ts, in a browser.
      case 'page': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.edit) || !card.edit.every((k) => PAGE_PARTS.includes(k))) { e.push('edit must name the parts to write: html, css, js'); break; }
        for (const k of ['html', 'css', 'js'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines`);
        if (!card.solution || Object.keys(card.solution).sort().join() !== [...card.edit].sort().join() || !Object.values(card.solution).every(lines)) e.push('the solution must have lines for exactly the parts in edit');
        if (card.files !== undefined && !fileList(card.files)) e.push('files must be names with their text');
        if (!Array.isArray(card.tests) || !card.tests.length || !card.tests.every((t) => text(t?.that) && lines(t.js))) e.push('needs tests, each with that (in words) and js');
        break;
      }
      // Whether the answers and measurements are right is proved by tests/algorithms-course-*.test.ts.
      case 'tap': {
        if (!text(card.prompt)) e.push('needs a prompt');
        const bad = boardProblems(card.board);
        e.push(...bad);
        if (bad.length) break;
        e.push(...stateProblems(card.board, card.state ?? {}));
        const ids = idsOf(card.board, card.state);
        if (!Array.isArray(card.answers) || !card.answers.length || !card.answers.every((a) => Array.isArray(a) && a.length > 0 && a.length === card.answers[0]!.length)) e.push('needs answers, all of the same length');
        else for (const a of card.answers) for (const x of a) if (!ids.includes(x)) e.push(`the answer ${x} isn’t in the drawing`);
        if (!lines(card.by)) e.push('needs the Python that works its answers out (by)');
        break;
      }
      case 'growth':
        if (!lines(card.program)) e.push('needs a program');
        if (!text(card.call) || !/\bn\b/.test(card.call)) e.push('call must use n');
        if (!text(card.size)) e.push('must say what n is');
        if (!Array.isArray(card.choices) || card.choices.length < 3 || new Set(card.choices).size !== card.choices.length || !card.choices.every((g) => GROWTHS.includes(g)) || !card.choices.includes(card.answer)) e.push('choices must be three or more different growths, with the answer among them');
        if (!Array.isArray(card.measured) || card.measured.length < 4) e.push('needs measurements at four sizes or more');
        else if (fitGrowth(card.measured) !== card.answer) e.push(`the measurements fit ${fitGrowth(card.measured)} better than ${card.answer}`);
        break;
      // Probability cards. tests/probability-course.test.ts works out every network and every counted
      // answer again by another road, and runs the programs.
      case 'number': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (card.net !== undefined) e.push(...netErrors(card.net));
        if (card.grid !== undefined) e.push(...gridErrors(card.grid));
        if (!text(card.answer)) { e.push('needs an answer'); break; }
        const x = e.length ? 0 : numberAnswer(card).x;
        if ((card.as ?? 'chance') === 'chance' && (x < 0 || x > 1)) e.push(`its answer is ${x}, which isn’t a chance (is it as: "number"?)`);
        if (card.within !== undefined && !(card.within > 0)) e.push('within must be more than 0');
        if (card.check !== undefined && !lines(card.check)) e.push('check must be lines of Python');
        break;
      }
      case 'chances': {
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!Array.isArray(card.letters) || !card.letters.length || card.letters.length > MAX_TABLE_LETTERS || !card.letters.every((l) => /^[A-Z]$/.test(l))) { e.push(`needs one to ${MAX_TABLE_LETTERS} letters`); break; }
        if (!lines(card.conditions)) { e.push('needs conditions'); break; }
        for (const c of card.conditions) splitCondition(c);
        if (!lines(card.solution) || card.solution.length !== 2 ** card.letters.length) { e.push(`the solution needs ${2 ** card.letters.length} chances`); break; }
        const p = chancesProblem(card, card.solution);
        if (p) e.push(`the solution doesn’t work: ${p.text}`);
        if (!chancesProblem(card, card.solution.map(() => `1/${card.solution.length}`))) e.push('giving every row the same chance would already do');
        break;
      }
      case 'network':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...netErrors(card.answer));
        if (!e.length) for (const v of card.answer.vars) if (!card.prompt.includes(`\`${v.id}\``)) e.push(`the prompt doesn’t mention \`${v.id}\``);
        break;
      case 'independent': {
        e.push(...netErrors(card.net));
        if (e.length) break;
        const ids = card.net.vars.map((v) => v.id);
        const given = card.given ?? [];
        if (!Array.isArray(card.about) || card.about.length !== 2 || card.about[0] === card.about[1] || ![...card.about, ...given].every((v) => ids.includes(v)) || given.some((g) => card.about.includes(g))) { e.push('about needs two different things of the network, and given others'); break; }
        const [a, b] = card.about;
        // The numbers have to show what the drawing says, or the feedback would puzzle.
        const open = pathsBetween(card.net, a, b, new Set(given)).some((p) => !p.blockedBy);
        const known = Array.from({ length: 2 ** given.length }, (_, r) => given.map((g, i) => ((r >> i) & 1 ? `!${g}` : g)));
        const moves = known.some((k) => { const [x, y] = [query(card.net, b, k.join(',')), query(card.net, b, [...k, a].join(','))]; return x && y && Math.abs(x.x - y.x) > 1e-12; });
        if (open !== moves) e.push(open ? 'the drawing has an open path, but the numbers don’t move' : 'the numbers move without an open path');
        break;
      }
      case 'model':
        if (card.lang !== 'problog' && card.lang !== 'webppl') e.push('lang must be problog or webppl');
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('needs a solution');
        for (const k of ['given', 'starter'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines of program`);
        if (!Array.isArray(card.tests) || !card.tests.length) e.push('needs tests');
        else card.tests.forEach((t, i) => {
          e.push(...givesErrors(t?.gives, `test ${i + 1}`));
          for (const k of ['with', 'then'] as const) if (t?.[k] !== undefined && !lines(t[k])) e.push(`test ${i + 1}: ${k} must be lines of program`);
        });
        break;
      // SQL cards. Whether the solutions pass and the tables are what SQLite gives is proved by
      // tests/sql-course.test.ts, which runs them all.
      case 'sql':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('needs a solution');
        e.push(...dbErrors(card));
        if (card.starter !== undefined && !lines(card.starter)) e.push('starter must be lines of SQL');
        if (card.others !== undefined && (!Array.isArray(card.others) || !card.others.length || !card.others.every(lines))) e.push('others must be lists of lines of SQL');
        for (const k of ['show', 'without', 'uses'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be a list of names`);
        if (card.checks !== undefined && (!Array.isArray(card.checks) || !card.checks.length || !card.checks.every((c) => text(c?.do)))) e.push('every check needs something to do');
        if (card.twin !== undefined && !text(card.twin.ask)) e.push('twin needs a question to ask');
        break;
      // Cards about chips and Twig. That the solutions pass, and what a program leaves, is proved by
      // tests/computers-course.test.ts, which builds and runs them all.
      case 'chip':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution) || !card.solution.some((l) => l.startsWith('chip '))) e.push('needs a solution that begins with `chip`');
        if (!lines(card.parts)) e.push('needs parts: the chips it may be made of');
        if (card.starter !== undefined && !lines(card.starter)) e.push('starter must be lines');
        if (card.tries !== undefined && (!Array.isArray(card.tries) || !card.tries.every((t) => t && Object.values(t).every((v) => Number.isInteger(v) && v >= 0)))) e.push('tries must be lists of inputs with their numbers');
        break;
      case 'wires':
        if (!lines(card.chip)) e.push('needs a chip');
        if (!card.set || !Object.values(card.set).every((v) => v === 0 || v === 1)) e.push('needs set: a 0 or 1 for every input');
        break;
      case 'bits':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...bitErrors(card.value, card.width, card.as, card.fields));
        if (card.gives !== undefined && !text(card.gives)) e.push('gives must be text');
        break;
      case 'asm':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('needs a solution');
        if (!lines(card.look) || !card.look.every(isPlace)) e.push('needs look: places such as "r1", "20", "100..104", "text" or "screen"');
        if (card.starter !== undefined && !lines(card.starter)) e.push('starter must be lines');
        (card.given ?? []).forEach((g) => e.push(...givenErrors(g)));
        break;
      case 'trace':
        if (!lines(card.program)) e.push('needs a program');
        if (!text(card.ask) || !isPlace(card.ask) || card.ask === 'screen') e.push('needs ask: a place such as "r1" or "20"');
        e.push(...givenErrors(card.given));
        if (!text(card.answer)) e.push('needs an answer');
        if (card.choices && (card.choices.length < 2 || !card.choices.every(text) || new Set(card.choices).size !== card.choices.length || !card.choices.includes(card.answer))) e.push('choices must differ and include the answer');
        break;
      // Cards about machines and grammars: everything they ask is worked out here again.
      case 'language':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...askedErrors(card), ...(card.show ?? []).flatMap(langErrors));
        break;
      case 'walk': e.push(...walkErrors(card)); break;
      case 'belongs':
        if (card.hidden && !text(card.prompt)) e.push('a hidden language needs a prompt that describes it');
        e.push(...belongsErrors(card));
        break;
      case 'derive': e.push(...deriveErrors(card)); break;
      case 'example':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...exampleErrors(card));
        break;
      case 'pump':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...pumpErrors(card));
        break;
      // Metalogic: sets, models, formulas, clauses and proofs in words, judged as in the study screens.
      case 'set':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...setErrors(card));
        break;
      case 'build': e.push(...buildErrors(card)); break;
      case 'express':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...expressErrors(card));
        break;
      case 'resolve': e.push(...resolveErrors(card)); break;
      // Course 13: terms, types and proofs are judged here; what AnTT says is tried in tests/hol-course-*.test.ts.
      case 'reduce': e.push(...tried(() => { for (const x of reduceErrors(card)) throw new Error(x); })); break;
      case 'lambda':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of lambdaErrors(card)) throw new Error(x); }));
        break;
      case 'typeof': e.push(...tried(() => { typeofAnswer(card); })); break;
      case 'hol':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of holErrors(card)) throw new Error(x); }));
        break;
      case 'holproof': e.push(...tried(() => { for (const x of holProofErrors(card.solution, card)) throw new Error(x); })); break;
      case 'antt':
        if (!text(card.prompt)) e.push('needs a prompt');
        for (const k of ['start', 'solution'] as const) if (!lines(card[k])) e.push(`${k} must be lines of AnTT`);
        if (card.given !== undefined && !lines(card.given)) e.push('given must be lines of AnTT');
        if (!lines(card.wants) || !card.wants.every((w) => /^\S+ : \S/.test(w))) e.push('wants must be names with their types, such as "f : ℕ → ℕ"');
        if (card.without !== undefined && !lines(card.without)) e.push('without must be words');
        break;
      // Course 14: C is compiled and run in tests/os-course-*.test.ts; the rest is worked out here.
      case 'c':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!lines(card.solution)) e.push('the solution must be lines of C');
        for (const k of ['given', 'after', 'starter'] as const) if (card[k] !== undefined && !lines(card[k])) e.push(`${k} must be lines of C`);
        if (!Array.isArray(card.tests) || !card.tests.length) { e.push('needs tests'); break; }
        card.tests.forEach((t, i) => {
          if (t.prints === undefined && t.exits === undefined && !t.leaves) e.push(`test ${i + 1} needs prints, exits or leaves`);
          for (const k of ['files', 'leaves'] as const) if (t[k] !== undefined && !Object.entries(t[k]).every(([n, v]) => text(n) && (typeof v === 'string' || (k === 'leaves' && v === null)))) e.push(`test ${i + 1}: ${k} must be names with their text`);
        });
        if (card.tests.every((t) => wrongRun(t, { out: '', err: '', code: 0, files: {} }) === null)) e.push('a program that does nothing passes');
        break;
      case 'cout':
        if (!lines(card.program)) e.push('needs lines of C');
        if (typeof card.answer !== 'string' || !card.answer.trim()) e.push('needs an answer');
        if (card.choices && (card.choices.length < 2 || !card.choices.every(text) || new Set(card.choices).size !== card.choices.length || !card.choices.includes(card.answer))) e.push('choices must differ and include the answer');
        break;
      case 'schedule': e.push(...tried(() => { for (const x of scheduleErrors(card)) throw new Error(x); })); break;
      case 'translate': e.push(...tried(() => { for (const x of translateErrors(card)) throw new Error(x); })); break;
      case 'evict': e.push(...tried(() => { for (const x of evictErrors(card)) throw new Error(x); })); break;
      case 'race':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of raceErrors(card)) throw new Error(x); }));
        break;
      case 'sync':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of syncErrors(card)) throw new Error(x); }));
        break;
      case 'disk': e.push(...tried(() => { for (const x of diskErrors(card)) throw new Error(x); })); break;
      // Course 15. The proofs are run in tests/rattle-course.test.ts.
      case 'promise': e.push(...promiseErrors(card)); break;
      case 'spots': e.push(...spotsErrors(card)); break;
      case 'runs': e.push(...runsErrors(card)); break;
      case 'rattle': e.push(...rattleErrors(card)); break;
      // Course 16. Everything is worked out by src/sprig/, solutions and wrong answers included.
      case 'sprig': case 'stem': case 'heap':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of card.kind === 'sprig' ? sprigErrors(card) : card.kind === 'stem' ? stemErrors(card) : heapErrors(card)) throw new Error(x); }));
        break;
      case 'stack': e.push(...tried(() => { for (const x of stackErrors(card)) throw new Error(x); })); break;
      case 'brackets': e.push(...tried(() => { for (const x of bracketsErrors(card)) throw new Error(x); })); break;
      case 'live': e.push(...tried(() => { for (const x of liveErrors(card)) throw new Error(x); })); break;
      case 'share': e.push(...tried(() => { for (const x of shareErrors(card)) throw new Error(x); })); break;
      // Course 17. Everything is worked out by src/net/.
      case 'packet': case 'mishap': case 'protocol':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of card.kind === 'packet' ? packetErrors(card) : card.kind === 'mishap' ? mishapErrors(card) : protocolCardErrors(card)) throw new Error(x); }));
        break;
      case 'forward': e.push(...tried(() => { for (const x of forwardProblems(card)) throw new Error(x); })); break;
      case 'rounds': e.push(...tried(() => { for (const x of roundsErrors(card)) throw new Error(x); })); break;
      case 'talk': e.push(...tried(() => { for (const x of talkErrors(card)) throw new Error(x); })); break;
      case 'window': e.push(...tried(() => { for (const x of windowErrors(card)) throw new Error(x); })); break;
      // Course 18. Everything but `crack` is worked out by src/sec/; what's to be broken into is run by the course's own tests.
      case 'crack': case 'fill': case 'intruder': case 'secure': case 'wall': case 'defend':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...tried(() => { for (const x of card.kind === 'crack' ? crackErrors(card) : card.kind === 'fill' ? fillErrors(card) : card.kind === 'intruder' ? intruderErrors(card) : card.kind === 'secure' ? secureErrors(card) : card.kind === 'wall' ? wallErrors(card) : defendErrors(card)) throw new Error(x); }));
        break;
      case 'worlds':
        e.push(...worldsCardErrors(card));
        break;
      case 'kripke':
        e.push(...kripkeErrors(card));
        break;
      case 'tree':
        e.push(...treeErrors(card));
        break;
      case 'values':
        e.push(...valuesErrors(card));
        break;
      case 'steps':
        if (!text(card.prompt)) e.push('needs a prompt');
        e.push(...stepsErrors(card));
        break;
      case 'rows':
        if (!lines(card.sql)) e.push('needs SQL');
        if (!text(card.from)) e.push('needs from: the query that gives the rows to tap');
        e.push(...dbErrors(card));
        if (!sqlTable(card.data) || !card.data.rows.length) { e.push('needs data: the rows to tap'); break; }
        if (new Set(card.data.rows.map((r) => r[0])).size !== card.data.rows.length) e.push('the first column has to tell the rows apart');
        if (!Array.isArray(card.answer) || !card.answer.every((i) => Number.isInteger(i) && card.data.rows[i])) e.push('answer must be places of rows');
        break;
      case 'result':
        if (!lines(card.sql)) e.push('needs SQL');
        e.push(...dbErrors(card));
        if (!text(card.answer)) e.push('needs an answer');
        if (card.choices && (card.choices.length < 2 || !card.choices.every(text) || new Set(card.choices).size !== card.choices.length || !card.choices.includes(card.answer))) e.push('choices must differ and include the answer');
        break;
      // Language cards. Whether the Lojban parses, is in the dictionary and has audio is proved by
      // tests/lojban-course.test.ts, because the parser and dictionary are too large to load here.
      case 'word':
        e.push(...bareLojban(card.word, 'word'));
        if (!text(card.meaning)) e.push('needs a meaning');
        if (card.ask !== 'meaning' && card.ask !== 'word') e.push('ask must be "meaning" or "word"');
        if (card.example !== undefined && (!text(card.example?.en) || bareLojban(card.example?.jbo, 'example').length)) e.push('an example needs plain jbo and en');
        break;
      case 'places':
        e.push(...bareLojban(card.word, 'word'));
        if (!Array.isArray(card.places) || card.places.length < 2 || card.places.length > 5 || !card.places.every(text)) e.push('needs two to five places');
        else if (new Set(card.places).size !== card.places.length) e.push('places repeat');
        break;
      case 'listen':
        e.push(...bareLojban(card.text, 'text'));
        if (card.hear !== undefined) {
          if (!Array.isArray(card.hear) || card.hear.length < 2 || !card.hear.every(text)) e.push('hear needs at least two choices');
          else if (!card.hear.includes(card.text)) e.push('the choices must include the text that is played');
          else if (new Set(card.hear.map(clipName)).size !== card.hear.length) e.push('two choices sound the same');
        }
        break;
      case 'say':
        e.push(...bareLojban(card.text, 'text'));
        if (!text(card.en)) e.push('needs its English');
        break;
      case 'write':
      case 'think':
        if (card.kind === 'think' && card.show === undefined && card.ask === undefined) e.push('needs a picture or a question');
        if (card.kind === 'think' && card.show !== undefined && (!text(card.show) || !/\p{Extended_Pictographic}/u.test(card.show) || /\p{L}/u.test(card.show))) e.push('show must be a picture in emoji, without words');
        if (card.kind === 'think' && card.ask !== undefined) e.push(...bareLojban(card.ask, 'ask'));
        if (!text(card.en)) e.push('needs its English');
        e.push(...bareLojban(card.answer, 'answer'));
        if (card.also !== undefined && (!Array.isArray(card.also) || !card.also.every((a) => !bareLojban(a, 'also').length))) e.push('also must be a list of plain Lojban');
        if (card.kind === 'write' && card.lang !== undefined && card.lang !== 'lojprob') e.push('lang can only be "lojprob"');
        break;
      case 'update':
        if (!text(card.prompt)) e.push('needs a prompt');
        if (!Array.isArray(card.solution) || card.solution.length < 3 || card.solution.some((s) => bareLojban(s, 'solution').length || /^\.?i(\s|$)/.test(s))) e.push('the solution needs at least three sentences of plain Lojprob, without «.i»');
        if (card.own !== undefined && !(Number.isInteger(card.own) && card.own > 0)) e.push('own is how many clues the learner has to use');
        break;
    }
  } catch (err) {
    e.push((err as Error).message);
  }
  return e;
}

/** Flattens courses into cards in study order. */
export function placeCards(courses: readonly CourseDef[]): PlacedCard[] {
  const out: PlacedCard[] = [];
  for (const course of [...courses].sort((a, b) => a.order - b.order)) {
    for (const deck of course.decks) {
      for (const card of deck.cards) out.push({ card, courseId: course.id, deckId: deck.id, lane: course.lane ?? 'main', position: out.length });
    }
  }
  return out;
}
