import type { BracketsCard, HeapCard, LiveCard, ShareCard, SprigCard, StackCard, StemCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { understand, type Tongue } from './index';
import { counts, freed, moved, swept, type Heap } from './heap';
import { bracketed, parseExpr, SprigError, wordsOf } from './read';
import { piecesOf } from './spati';
import { run, shown, type Value } from './run';
import { readStem, Stem } from './stem';
import { clashes, needed, readThree, share, show, type Three } from './three';

// What the cards of Course 16 ask, worked out rather than written down. Any answer that does the right thing is right.

const no = (says: string): Judged => ({ ok: false, says });
const unread = (says: string): Judged => ({ ok: null, says });
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const tick = (xs: readonly string[]) => list(xs.map((x) => `\`${x}\``));

// ---------- writing Sprig ----------

export interface SprigTry { out: string; screen: number[]; error: string | null }
/** The whole program of one test: what's given, what the learner wrote, and what the test puts below it. */
export const wholeOf = (card: Pick<SprigCard, 'given'>, text: string, test: SprigCard['tests'][number] = {}): string => [...(card.given ?? []), text, ...(test.with ?? [])].join('\n');
export function trySprig(text: string, key = 0, tongue?: Tongue): SprigTry {
  const u = understand(text, tongue);
  if (!u.program) return { out: '', screen: [], error: u.errors[0]!.message };
  const r = run(u.program, 400_000, key);
  return { out: r.out, screen: r.screen, error: r.error?.message ?? null };
}
export interface JudgedSprig { verdict: Judged; errors: SprigError[]; /** The test that failed. */ test?: SprigCard['tests'][number]; got?: SprigTry; want?: SprigTry }
export function judgeSprig(card: SprigCard, text: string): JudgedSprig {
  const top = (card.given ?? []).join('\n').split('\n').length * (card.given?.length ? 1 : 0);
  const mine = text.split('\n').length;
  // Mistakes in the learner's own lines, counted from their first line.
  const u = understand(wholeOf(card, text), card.tongue);
  const own = u.errors.map((e) => new SprigError(e.message, { ...e.at, line: e.at.line - top })).filter((e) => e.at.line >= 1);
  if (own.length) return { verdict: unread(own[0]!.message), errors: own };
  const used = new Set((card.tongue ? piecesOf(text) : wordsOf(text)).map((w) => w.text));
  for (const w of card.uses ?? []) if (!used.has(w)) return { verdict: no(`This card asks for \`${w}\`.`), errors: [] };
  for (const w of card.without ?? []) if (used.has(w)) return { verdict: no(`Here it has to go without \`${w}\`.`), errors: [] };
  for (const test of card.tests) {
    const whole = wholeOf(card, text, test);
    const bad = understand(whole, card.tongue).errors[0];
    if (bad) return { verdict: no(bad.at.line > top + mine || bad.at.line <= top ? `Your part doesn’t fit what’s below it. ${bad.message}` : bad.message), errors: [] };
    const got = trySprig(whole, test.key, card.tongue);
    const want = trySprig(wholeOf(card, card.solution.join('\n'), test), test.key, card.tongue);
    if (got.error !== want.error || got.out.trimEnd() !== want.out.trimEnd() || got.screen.join() !== want.screen.join()) return { verdict: no(got.error ?? 'It does something else than it should.'), errors: [], test, got, want };
  }
  return { verdict: { ok: true }, errors: [] };
}
export function sprigErrors(card: SprigCard): string[] {
  const e: string[] = [];
  const j = judgeSprig(card, card.solution.join('\n'));
  if (j.verdict.ok !== true) e.push(`the solution fails: ${(j.verdict as { says: string }).says}`);
  if (judgeSprig(card, card.start.join('\n')).verdict.ok) e.push('the start is already right');
  for (const o of card.others ?? []) { const v = judgeSprig(card, o.join('\n')); if (v.verdict.ok !== false) e.push(`this wrong answer isn’t refused by a test: ${o.join(' / ')}${v.verdict.ok === null ? ` (${v.verdict.says})` : ''}`); }
  if (card.tests.some((t) => { const w = trySprig(wholeOf(card, card.solution.join('\n'), t), t.key, card.tongue); return !w.out && !w.screen.some(Boolean) && !w.error; })) e.push('a test shows nothing');
  return e;
}

/** A program in a lesson has to do what the lesson says. */
export function sprigBlockErrors(b: { sprig: string[]; tongue?: 'spati'; out?: string; error?: string; show?: string[]; key?: number }): string[] {
  const u = understand(b.sprig.join('\n'), b.tongue);
  const r = trySprig(b.sprig.join('\n'), b.key, b.tongue);
  if (r.error !== (b.error ?? null)) return [r.error === null ? 'it runs without trouble' : `it says: ${r.error}`];
  if (!u.program) return [];
  return b.out === undefined ? (r.out || (!r.error && !r.screen.some(Boolean)) ? [`say what it prints (out): ${JSON.stringify(r.out.trimEnd())}`] : []) : r.out.trimEnd() === b.out.trimEnd() ? [] : [`it prints ${JSON.stringify(r.out.trimEnd())}`];
}

// ---------- the stack machine ----------

/** The machine right before its first instruction, with what a test puts in its slots. */
export function stemWith(lines: readonly string[] | string, slots: readonly number[] = []): Stem {
  const { code } = readStem(typeof lines === 'string' ? lines : lines.join('\n'));
  const m = new Stem(code);
  slots.forEach((v, i) => { if (i < m.frames[0]!.slots.length) m.frames[0]!.slots[i] = v; });
  return m;
}
const stackOf = (v: readonly Value[]) => v.map(shown).join(' ');
export interface JudgedStem { verdict: Judged; errors: SprigError[]; test?: StemCard['tests'][number]; says?: string[] }
export function judgeStem(card: StemCard, text: string): JudgedStem {
  const { code, errors } = readStem(text);
  if (errors.length) return { verdict: unread(errors[0]!.message), errors };
  if (!code.some((i) => i.op !== 'fn' && i.op !== 'label')) return { verdict: unread('There’s no instruction yet.'), errors };
  const size = code.filter((i) => i.op !== 'fn' && i.op !== 'label').length;
  for (const test of card.tests) {
    const got = stemWith(text, test.slots).run(20_000);
    const want = stemWith(card.solution, test.slots).run(20_000);
    const end = (m: Stem) => [m.out.trimEnd(), stackOf(m.stack), ...(card.look ?? []).map((k) => shown(m.frames[0]!.slots[k] ?? 0))];
    const what = [got.error?.message];
    const [a, b] = [end(got), end(want)];
    if (what[0] || a.join('|') !== b.join('|')) {
      const says = what[0] ? [what[0]] : a.flatMap((x, i) => (x === b[i] ? [] : [i === 0 ? `It prints ${x ? `\`${x.replace(/\n/g, ' ')}\`` : 'nothing'} instead of ${b[i] ? `\`${b[i]!.replace(/\n/g, ' ')}\`` : 'nothing'}.` : i === 1 ? `At the end the stack holds ${x ? `\`${x}\`` : 'nothing'}, not ${b[i] ? `\`${b[i]}\`` : 'nothing'}.` : `At the end slot ${card.look![i - 2]} holds \`${x}\`, not \`${b[i]}\`.`]));
      return { verdict: no(says.join(' ')), errors, test, says };
    }
  }
  if (card.most !== undefined && size > card.most) return { verdict: no(`It works, with ${size} instructions. ${card.most} are enough.`), errors };
  return { verdict: { ok: true }, errors };
}
export function stemErrors(card: StemCard): string[] {
  const e: string[] = [];
  const j = judgeStem(card, card.solution.join('\n'));
  if (j.verdict.ok !== true) e.push(`the solution fails: ${(j.verdict as { says: string }).says}`);
  if (judgeStem(card, card.start.join('\n')).verdict.ok) e.push('the start is already right');
  for (const o of card.others ?? []) if (judgeStem(card, o.join('\n')).verdict.ok !== false) e.push(`this wrong answer isn’t refused: ${o.join(' / ')}`);
  return e;
}

/** The stack after every instruction, for as long as the program runs: line of the code, and what's on it, top last. */
export function traceStem(lines: readonly string[], slots: readonly number[] = [], most = 200): { line: number; stack: string[] }[] {
  const m = stemWith(lines, slots);
  const out: { line: number; stack: string[] }[] = [];
  while (!m.halted && out.length < most) {
    const line = m.code[m.pc]!.at!.line;
    m.step();
    if (!m.error) out.push({ line, stack: m.stack.map(shown) });
  }
  return out;
}
/** What the learner fills in: the stack after each asked line, the first time it's run. */
export const askedStacks = (card: Pick<StackCard, 'code' | 'slots' | 'ask'>): string[][] => { const t = traceStem(card.code, card.slots); return card.ask.map((l) => t.find((x) => x.line === l)?.stack ?? []); };
const words = (s: string) => s.trim().split(/[\s,]+/).filter(Boolean);
export function judgeStack(card: StackCard, answer: readonly string[]): Judged {
  const want = askedStacks(card);
  const wrong = card.ask.flatMap((l, i) => (words(answer[i] ?? '').join(' ') === want[i]!.join(' ') ? [] : [{ l, i }]));
  if (!wrong.length) return { ok: true };
  const { l, i } = wrong[0]!;
  const mine = words(answer[i] ?? '');
  if (mine.length > 1 && [...mine].reverse().join(' ') === want[i]!.join(' ')) return no(`After \`${card.code[l - 1]!.trim()}\` the right things are there, but the other way round. The top stands last.`);
  return no(`After \`${card.code[l - 1]!.trim()}\` something else is on the stack.${wrong.length > 1 ? ` ${wrong.length} lines aren’t right yet.` : ''}`);
}
export function stackErrors(card: StackCard): string[] {
  const { errors } = readStem(card.code.join('\n'));
  if (errors.length) return errors.map((x) => `line ${x.at.line}: ${x.message}`);
  const t = traceStem(card.code, card.slots);
  const last = stemWith(card.code, card.slots).run(500);
  return [
    ...(last.error ? [`it stops with: ${last.error.message}`] : []),
    ...(card.ask.length ? [] : ['asks for nothing']),
    ...card.ask.filter((l) => !t.some((x) => x.line === l)).map((l) => `line ${l} is never run`),
  ];
}

// ---------- brackets ----------

/** Do these brackets show the shape that the grammar gives, and all of it? */
export function judgeBrackets(card: BracketsCard, text: string): Judged {
  const plain = (s: string) => wordsOf(s, []).filter((w) => w.kind !== 'end');
  const bare = (s: string) => plain(s).map((w) => w.text).filter((w) => w !== '(' && w !== ')').join(' ');
  if (bare(text) !== bare(card.expr)) return unread('Only brackets may be added. The rest has to stay as it is.');
  try {
    const want = bracketed(parseExpr(card.expr));
    const mine = bracketed(parseExpr(text));
    if (mine !== want) return no('With these brackets it means something else.');
    const pairs = (s: string) => plain(s).filter((w) => w.text === '(').length;
    // Written with all the brackets it needs, an expression has as many as its shape; the outermost pair may be there or not.
    const [n, m] = [pairs(text), pairs(want)];
    return n >= m ? { ok: true } : no(`So far they’re right, but ${m - n === 1 ? 'one pair is' : `${m - n} pairs are`} still missing.`);
  } catch (e) {
    if (e instanceof SprigError) return unread(e.message);
    throw e;
  }
}
export const bracketsOf = (expr: string): string => bracketed(parseExpr(expr));
export function bracketsErrors(card: BracketsCard): string[] {
  try {
    const all = bracketsOf(card.expr);
    return [...(judgeBrackets(card, card.expr).ok ? ['no brackets are missing'] : []), ...(judgeBrackets(card, all).ok ? [] : ['the app’s own answer is refused'])];
  } catch (e) { return [(e as Error).message]; }
}

// ---------- which names are still needed, and which registers they get ----------

const three = (lines: readonly string[]): Three[] => readThree(lines.join('\n')).code;
/** Names in the order they come up. */
export const namesOf = (lines: readonly string[]): string[] => [...clashes(three(lines)).keys()];
/** What's needed right after the instruction on a line. */
export function neededAfter(lines: readonly string[], line: number): string[] {
  const code = three(lines);
  const at = lines.slice(0, line).filter((l) => l.trim()).length - 1;
  const n = needed(code)[at];
  return namesOf(lines).filter((x) => n?.has(x));
}
export function judgeLive(card: LiveCard, answer: readonly (readonly string[])[]): Judged {
  for (const [i, line] of card.after.entries()) {
    const want = neededAfter(card.code, line);
    const mine = answer[i] ?? [];
    const extra = mine.filter((x) => !want.includes(x));
    const less = want.filter((x) => !mine.includes(x));
    const where = card.after.length > 1 ? `After line ${line}: ` : '';
    if (extra.length) return no(`${where}${tick(extra)} ${extra.length > 1 ? 'aren’t' : 'isn’t'} needed any more there: before anything reads ${extra.length > 1 ? 'them' : 'it'}, ${extra.length > 1 ? 'they get new values' : 'it gets a new value'}, or nothing ever does.`);
    if (less.length) return no(`${where}something that’s still needed is missing. Follow every way on from there.`);
  }
  return { ok: true };
}
export function liveErrors(card: LiveCard): string[] {
  const { bad } = readThree(card.code.join('\n'));
  if (bad.length) return [`can’t read line ${bad[0]}`];
  return [...(card.after.length ? [] : ['asks for nothing']), ...card.after.filter((l) => !card.code[l - 1]?.trim()).map((l) => `there’s no line ${l}`), ...(card.after.every((l) => { const n = neededAfter(card.code, l); return !n.length || n.length === namesOf(card.code).length; }) ? ['everything or nothing is needed: too easy'] : [])];
}

/** `answer` gives every name a register (0 for the first), or -1 for memory. */
export function judgeShare(card: ShareCard, answer: Record<string, number | undefined>): Judged {
  const names = namesOf(card.code);
  const g = clashes(three(card.code));
  const none = names.filter((n) => answer[n] === undefined);
  for (const x of names) for (const y of g.get(x)!) if (answer[x] !== undefined && answer[x]! >= 0 && answer[x] === answer[y]) return no(`\`${x}\` and \`${y}\` can’t share a register: there’s a place where both are still needed.`);
  if (none.length) return unread(`${tick(none)} ${none.length > 1 ? 'have' : 'has'} no place yet.`);
  const out = names.filter((n) => answer[n]! < 0);
  if (out.length > (card.memory ?? 0)) return no(card.memory ? `Only ${card.memory === 1 ? 'one name has' : `${card.memory} names have`} to go to memory.` : 'All of them fit into registers.');
  return { ok: true };
}
/** The app's own way of sharing them out. */
export function shareOf(card: Pick<ShareCard, 'code' | 'registers'>): Record<string, number> {
  const colours = Array.from({ length: card.registers }, (_, i) => String(i));
  return Object.fromEntries([...share(three(card.code), [], colours)].map(([x, c]) => [x, c === null ? -1 : Number(c)]));
}
export function shareErrors(card: ShareCard): string[] {
  const { bad } = readThree(card.code.join('\n'));
  if (bad.length) return [`can’t read line ${bad[0]}`];
  const names = namesOf(card.code);
  // Is it possible at all, and not with fewer in memory?
  const g = clashes(three(card.code));
  const least = (i: number, got: Map<string, number>, out: number): number => {
    if (i === names.length) return out;
    let best = Infinity;
    for (let c = 0; c < card.registers; c++) if (![...g.get(names[i]!)!].some((y) => got.get(y) === c)) best = Math.min(best, least(i + 1, new Map([...got, [names[i]!, c]]), out));
    return best === out ? best : Math.min(best, least(i + 1, got, out + 1));
  };
  const n = least(0, new Map(), 0);
  return [...(names.length > 8 ? ['too many names'] : n === (card.memory ?? 0) ? [] : [`${n} have to go to memory, not ${card.memory ?? 0}`]), ...(names.length > card.registers ? [] : ['there’s a register for every name'])];
}
export const showThree = (lines: readonly string[]): string => three(lines).map(show).join('\n');

// ---------- memory that cleans up ----------

export const heapAnswer = (card: Pick<HeapCard, 'heap' | 'ask' | 'dropped'>): string[] => (card.ask === 'swept' ? swept(card.heap) : card.ask === 'freed' ? freed(card.heap, card.dropped ?? []) : moved(card.heap));
/** The same memory after some names have let go. */
export const dropOf = (h: Heap, dropped: readonly string[] = []): Heap => ({ ...h, roots: h.roots.map((r) => (dropped.includes(r.name) ? { ...r, to: null } : r)) });
export function judgeHeap(card: HeapCard, picked: readonly string[]): Judged {
  const want = heapAnswer(card);
  if (card.ask === 'moved') {
    const k = picked.findIndex((x, i) => x !== want[i]);
    if (k >= 0) return no(want.includes(picked[k]!) ? `The first ${k ? `${k} ${k === 1 ? 'is' : 'are'} right, but` : 'isn’t'} \`${picked[k]}\`${k ? ' doesn’t come next' : ''}.` : `\`${picked[k]}\` is never found: nothing that’s still used holds on to it.`);
    return picked.length === want.length ? { ok: true } : no('Not everything that’s still used has been moved.');
  }
  const extra = picked.filter((x) => !want.includes(x));
  if (extra.length) return no(card.ask === 'swept' ? `The program can still get at \`${extra[0]}\`.` : swept(dropOf(card.heap, card.dropped)).includes(extra[0]!) ? `Nobody can get at \`${extra[0]}\` any more, but its count doesn’t drop to nought.` : `Something still holds on to \`${extra[0]}\`.`);
  return picked.length === want.length ? { ok: true } : no('There’s more that goes.');
}
export function heapErrors(card: HeapCard): string[] {
  const ids = card.heap.things.map((t) => t.id);
  const all = [...card.heap.roots.flatMap((r) => (r.to ? [r.to] : [])), ...card.heap.things.flatMap((t) => t.holds)];
  return [
    ...(new Set(ids).size === ids.length ? [] : ['two things have the same name']),
    ...all.filter((x) => !ids.includes(x)).map((x) => `there’s no ${x}`),
    ...(card.ask === 'freed' ? (card.dropped?.length ? card.dropped.filter((d) => !card.heap.roots.some((r) => r.name === d)).map((d) => `there’s no name ${d}`) : ['says nothing about who lets go']) : []),
    ...(all.every((x) => ids.includes(x)) && !heapAnswer(card).length ? ['nothing is to be tapped'] : []),
    ...(card.ask === 'freed' && all.every((x) => ids.includes(x)) && [...counts(card.heap)].some(([x, n]) => n === 0 && !heapAnswer(card).includes(x)) ? ['something has nobody holding on to it from the start'] : []),
  ];
}
